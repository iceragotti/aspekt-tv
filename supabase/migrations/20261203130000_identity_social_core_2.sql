begin;

alter table identity_publishing.posts
 add column video_id uuid references public.video_review(id) on delete set null;
create index identity_posts_video on identity_publishing.posts(video_id) where video_id is not null;
create index identity_posts_following on identity_publishing.posts(owner_id,published_at desc,id desc)
 where state='published';

-- Publishing validates media inside the write transaction. The old RPC remains
-- available for existing clients and preserves the existing attachment.
create function identity_publishing.released_video(p_video uuid,p_owner uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(
  select 1 from public.video_review r join public.video_publications v on v.review_id=r.id
  where r.id=p_video and r.owner_id=p_owner and r.state='approved'
   and r.processed_path is not null and v.revoked_at is null
 )
$$;
revoke all on function identity_publishing.released_video(uuid,uuid) from public,anon,authenticated;

-- The existing last check also required text on every published row.
alter table identity_publishing.posts drop constraint posts_check;
alter table identity_publishing.posts add constraint posts_publication_state
 check ((state='published') = (published_at is not null));

create function public.identity_social_post_save(
 p_id uuid,p_body text,p_visibility text,p_publish boolean,p_video uuid
) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); result_id uuid; existing_video uuid;
begin
 if me is null or public.beta_is_onboarded() is not true
 or not exists(select 1 from public.identity_profiles where owner_id=me) then
  raise exception 'Action unavailable' using errcode='42501';
 end if;
 if p_body is null or char_length(p_body)>5000 or p_visibility is null
 or p_visibility not in ('private','followers','beta') or p_publish is null then
  raise exception 'Invalid post' using errcode='22023';
 end if;
 if p_id is not null then
  select p.video_id into existing_video from identity_publishing.posts p
   where p.id=p_id and p.owner_id=me for update;
  if not found then raise exception 'Action unavailable' using errcode='42501'; end if;
 end if;
 if p_video is not null and p_video is distinct from existing_video
 and not identity_publishing.released_video(p_video,me) then
  raise exception 'Video unavailable' using errcode='42501';
 end if;
 if p_publish and p_body !~ '[^[:space:]]'
 and not identity_publishing.released_video(p_video,me)
 and not exists(select 1 from identity_publishing.images i
  where i.post_id=p_id and i.validated and public.identity_clean_image_allowed(i.object_path)) then
  raise exception 'Post requires text or approved media' using errcode='22023';
 end if;
 if p_id is null then
  insert into identity_publishing.posts(owner_id,body,visibility,state,published_at,video_id)
   values(me,p_body,p_visibility,case when p_publish then 'published' else 'draft' end,
    case when p_publish then now() else null end,p_video) returning id into result_id;
 else
  update identity_publishing.posts set body=p_body,visibility=p_visibility,updated_at=now(),
   state=case when p_publish then 'published' else 'draft' end,
   published_at=case when p_publish then coalesce(published_at,now()) else null end,
   video_id=p_video
  where id=p_id and owner_id=me returning id into result_id;
 end if;
 return result_id;
end
$$;

create or replace function public.identity_post_save(p_id uuid,p_body text,p_visibility text,p_publish boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare existing_video uuid;
begin
 select p.video_id into existing_video from identity_publishing.posts p
 where p.id=p_id and p.owner_id=auth.uid() for update;
 return public.identity_social_post_save(p_id,p_body,p_visibility,p_publish,existing_video);
end
$$;

create function public.identity_social_post_mine()
returns table(id uuid,body text,visibility text,state text,published_at timestamptz,video_id uuid,has_image boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.visibility,p.state,p.published_at,p.video_id,
  public.identity_post_image_path(p.id) is not null
 from identity_publishing.posts p
 where p.owner_id=auth.uid() and public.beta_is_onboarded()
 order by p.updated_at desc,p.id desc limit 100
$$;

create function public.identity_social_post_details(p_posts uuid[])
returns table(id uuid,badge text,has_image boolean,video_id uuid,like_count bigint,liked_by_me boolean,
 comment_count bigint,repost_count bigint,reposted_by_me boolean,saved boolean)
language sql stable security definer set search_path='' as $$
 select p.id,public.identity_verified_badge(p.owner_id),public.identity_post_image_path(p.id) is not null,
  case when identity_publishing.released_video(p.video_id,p.owner_id) then p.video_id end,
  l.like_count,l.liked_by_me,c.comment_count,r.repost_count,r.reposted_by_me,
  public.identity_bookmark_status(p.id)
 from (select distinct post_id from unnest(p_posts[1:50]) as ids(post_id)) ids
 join identity_publishing.posts p on p.id=ids.post_id
 left join lateral public.identity_post_like_summary(p.id) l on true
 left join lateral public.identity_comment_summary(p.id) c on true
 left join lateral public.identity_repost_summary(p.id) r on true
 where identity_publishing.post_visible(p.id)
$$;

create function public.identity_social_feed(
 p_mode text,p_before timestamptz default null,p_before_id uuid default null,p_limit integer default 30
) returns table(id uuid,owner_id uuid,username text,display_name text,body text,published_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.owner_id,i.username,i.display_name,p.body,p.published_at
 from identity_publishing.posts p join public.identity_profiles i on i.owner_id=p.owner_id
 where p.state='published'
 and (p_mode='for_you' or (p_mode='following' and exists(
  select 1 from identity_graph.follows f
  where f.follower=auth.uid() and f.target=p.owner_id and f.state='accepted'
 )))
 and ((p_before is null and p_before_id is null) or (p.published_at,p.id)<(p_before,p_before_id))
 and identity_publishing.post_visible(p.id)
 order by p.published_at desc,p.id desc limit greatest(1,least(coalesce(p_limit,30),50))
$$;

revoke all on function public.identity_social_post_save(uuid,text,text,boolean,uuid),
 public.identity_social_post_mine(),public.identity_social_post_details(uuid[]),
 public.identity_social_feed(text,timestamptz,uuid,integer) from public,anon,authenticated;
grant execute on function public.identity_social_post_save(uuid,text,text,boolean,uuid),
 public.identity_social_post_mine(),public.identity_social_post_details(uuid[]),
 public.identity_social_feed(text,timestamptz,uuid,integer) to authenticated;
commit;
