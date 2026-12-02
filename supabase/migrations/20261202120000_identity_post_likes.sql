begin;
create table identity_publishing.likes (
 post_id uuid not null references identity_publishing.posts(id) on delete cascade,
 user_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(post_id,user_id)
);
alter table identity_publishing.likes enable row level security;
revoke all on identity_publishing.likes from public,anon,authenticated;
create function identity_publishing.post_visible(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.beta_is_onboarded() and exists(
 select 1 from identity_publishing.posts p join public.identity_profiles i on i.owner_id=p.owner_id
 where p.id=p_id and p.state='published' and identity_graph.approved(p.owner_id)
 and not identity_graph.blocked(auth.uid(),p.owner_id)
 and (p.owner_id=auth.uid() or (p.visibility='beta' and i.visibility='beta') or
 (p.visibility in ('followers','beta') and exists(select 1 from identity_graph.follows f where f.follower=auth.uid() and f.target=p.owner_id and f.state='accepted'))))
$$;
revoke all on function identity_publishing.post_visible(uuid) from public,anon,authenticated;
create function public.identity_post_like(p_post uuid,p_liked boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_liked is null or identity_publishing.post_visible(p_post) is not true or not exists(select 1 from public.identity_profiles where owner_id=auth.uid()) then
 raise exception 'Action unavailable' using errcode='42501';
 end if;
 if p_liked then
 insert into identity_publishing.likes(post_id,user_id) values(p_post,auth.uid()) on conflict do nothing;
 else
 delete from identity_publishing.likes where post_id=p_post and user_id=auth.uid();
 end if;
end $$;
create function public.identity_post_like_summary(p_post uuid) returns table(like_count bigint,liked_by_me boolean)
language sql stable security definer set search_path='' as $$
 select count(l.user_id),coalesce(bool_or(l.user_id=auth.uid()),false)
 from identity_publishing.likes l
 where l.post_id=p_post and identity_graph.approved(l.user_id)
 and not identity_graph.blocked(auth.uid(),l.user_id)
 having identity_publishing.post_visible(p_post) is true
$$;
revoke all on function public.identity_post_like(uuid,boolean),public.identity_post_like_summary(uuid) from public,anon,authenticated;
grant execute on function public.identity_post_like(uuid,boolean),public.identity_post_like_summary(uuid) to authenticated;
commit;
