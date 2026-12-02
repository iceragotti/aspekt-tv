-- Review-only migration. Media publication requires a separate reviewed integration.
begin;
create schema identity_publishing;
revoke all on schema identity_publishing from public,anon,authenticated;
create table identity_publishing.posts (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 body text not null check(char_length(body)<=5000),
 visibility text not null check(visibility in ('private','followers','beta')),
 state text not null default 'draft' check(state in ('draft','published')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 published_at timestamptz,
 check((state='draft' and published_at is null) or (state='published' and published_at is not null and char_length(btrim(body))>0))
);
create index identity_posts_feed on identity_publishing.posts(published_at desc,id desc) where state='published';
create index identity_posts_owner on identity_publishing.posts(owner_id,updated_at desc);
alter table identity_publishing.posts enable row level security;
revoke all on all tables in schema identity_publishing from public,anon,authenticated;
create function public.identity_post_save(p_id uuid,p_body text,p_visibility text,p_publish boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); result_id uuid;
begin
 if me is null or public.beta_is_onboarded() is not true or not exists(select 1 from public.identity_profiles where owner_id=me) then raise exception 'Action unavailable' using errcode='42501'; end if;
 if p_body is null or char_length(p_body)>5000 or p_visibility is null or p_visibility not in ('private','followers','beta') or p_publish is null or (p_publish and char_length(btrim(p_body))=0) then raise exception 'Invalid post' using errcode='22023'; end if;
 if p_id is null then
  insert into identity_publishing.posts(owner_id,body,visibility,state,published_at)
  values(me,p_body,p_visibility,case when p_publish then 'published' else 'draft' end,case when p_publish then now() else null end) returning id into result_id;
 else
  update identity_publishing.posts set body=p_body,visibility=p_visibility,updated_at=now(),
   state=case when p_publish then 'published' else 'draft' end,
   published_at=case when p_publish then coalesce(published_at,now()) else null end
  where id=p_id and owner_id=me returning id into result_id;
  if not found then raise exception 'Action unavailable' using errcode='42501'; end if;
 end if;
 return result_id;
end $$;
create function public.identity_post_delete(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.beta_is_onboarded() is not true then raise exception 'Action unavailable' using errcode='42501'; end if;
 delete from identity_publishing.posts where id=p_id and owner_id=auth.uid();
 if not found then raise exception 'Action unavailable' using errcode='42501'; end if;
end $$;
create function public.identity_post_mine() returns table(id uuid,body text,visibility text,state text,updated_at timestamptz,published_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.visibility,p.state,p.updated_at,p.published_at
 from identity_publishing.posts p where public.beta_is_onboarded() and p.owner_id=auth.uid()
 order by p.updated_at desc,p.id desc limit 100
$$;
create function public.identity_post_feed(p_before timestamptz default null,p_before_id uuid default null,p_limit integer default 30)
returns table(id uuid,owner_id uuid,username text,display_name text,body text,published_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.owner_id,i.username,i.display_name,p.body,p.published_at
 from identity_publishing.posts p join public.identity_profiles i on i.owner_id=p.owner_id
 where public.beta_is_onboarded() and p.state='published'
 and identity_graph.approved(p.owner_id) and not identity_graph.blocked(auth.uid(),p.owner_id)
 and (p.owner_id=auth.uid() or (p.visibility='beta' and i.visibility='beta') or
 (p.visibility in ('followers','beta') and exists(select 1 from identity_graph.follows f where f.follower=auth.uid() and f.target=p.owner_id and f.state='accepted')))
 and ((p_before is null and p_before_id is null) or (p.published_at,p.id)<(p_before,p_before_id))
 order by p.published_at desc,p.id desc limit greatest(1,least(coalesce(p_limit,30),50))
$$;
revoke all on function public.identity_post_save(uuid,text,text,boolean),public.identity_post_delete(uuid),public.identity_post_mine(),public.identity_post_feed(timestamptz,uuid,integer) from public,anon,authenticated;
grant execute on function public.identity_post_save(uuid,text,text,boolean),public.identity_post_delete(uuid),public.identity_post_mine(),public.identity_post_feed(timestamptz,uuid,integer) to authenticated;
commit;
