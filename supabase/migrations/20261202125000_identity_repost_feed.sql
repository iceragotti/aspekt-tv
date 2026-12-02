begin;
create function public.identity_repost_feed(p_before timestamptz default null,p_before_post uuid default null,p_before_user uuid default null,p_limit integer default 30)
returns table(post_id uuid,reposter_id uuid,reposter_username text,reposter_display_name text,quote_body text,reposted_at timestamptz,original_username text,original_display_name text,original_body text,original_published_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.post_id,r.user_id,i.username,i.display_name,r.quote_body,r.created_at,a.username,a.display_name,p.body,p.published_at
 from identity_publishing.reposts r
 join identity_publishing.posts p on p.id=r.post_id
 join public.identity_profiles i on i.owner_id=r.user_id
 join public.identity_profiles a on a.owner_id=p.owner_id
 where identity_publishing.post_visible(r.post_id)
 and identity_graph.approved(r.user_id)
 and not identity_graph.blocked(auth.uid(),r.user_id)
 and not identity_graph.blocked(r.user_id,p.owner_id)
 and (r.user_id=auth.uid() or i.visibility='beta' or exists(select 1 from identity_graph.follows f where f.follower=auth.uid() and f.target=r.user_id and f.state='accepted'))
 and ((p_before is null and p_before_post is null and p_before_user is null) or (r.created_at,r.post_id,r.user_id)<(p_before,p_before_post,p_before_user))
 order by r.created_at desc,r.post_id desc,r.user_id desc
 limit greatest(1,least(coalesce(p_limit,30),50))
$$;
revoke all on function public.identity_repost_feed(timestamptz,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.identity_repost_feed(timestamptz,uuid,uuid,integer) to authenticated;
commit;
