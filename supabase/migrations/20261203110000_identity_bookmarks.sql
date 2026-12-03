begin;
create table identity_publishing.bookmarks (
 user_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 post_id uuid not null references identity_publishing.posts(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_id,post_id)
);
alter table identity_publishing.bookmarks enable row level security;
revoke all on identity_publishing.bookmarks from public,anon,authenticated;
create index bookmarks_owner_cursor on identity_publishing.bookmarks(user_id,created_at desc,post_id desc);
create function public.identity_bookmark_set(p_post uuid,p_saved boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.beta_is_onboarded() is not true or p_saved is null then
 raise exception 'Action unavailable' using errcode='42501';
 end if;
 if p_saved then
 if identity_publishing.post_visible(p_post) is not true or not exists(select 1 from public.identity_profiles where owner_id=auth.uid()) then
 raise exception 'Action unavailable' using errcode='42501';
 end if;
 insert into identity_publishing.bookmarks(user_id,post_id) values(auth.uid(),p_post) on conflict do nothing;
 else
 delete from identity_publishing.bookmarks where user_id=auth.uid() and post_id=p_post;
 end if;
end $$;
create function public.identity_bookmark_status(p_post uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select case when identity_publishing.post_visible(p_post) is true then exists(select 1 from identity_publishing.bookmarks b where b.user_id=auth.uid() and b.post_id=p_post) else null end
$$;
create function public.identity_bookmark_feed(p_before timestamptz default null,p_before_post uuid default null,p_limit integer default 30)
returns table(post_id uuid,owner_id uuid,username text,display_name text,body text,published_at timestamptz,saved_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.owner_id,i.username,i.display_name,p.body,p.published_at,b.created_at
 from identity_publishing.bookmarks b
 join identity_publishing.posts p on p.id=b.post_id
 join public.identity_profiles i on i.owner_id=p.owner_id
 where b.user_id=auth.uid() and identity_publishing.post_visible(p.id) is true
 and ((p_before is null and p_before_post is null) or (b.created_at,b.post_id)<(p_before,p_before_post))
 order by b.created_at desc,b.post_id desc
 limit greatest(1,least(coalesce(p_limit,30),50))
$$;
revoke all on function public.identity_bookmark_set(uuid,boolean),public.identity_bookmark_status(uuid),public.identity_bookmark_feed(timestamptz,uuid,integer) from public,anon,authenticated;
grant execute on function public.identity_bookmark_set(uuid,boolean),public.identity_bookmark_status(uuid),public.identity_bookmark_feed(timestamptz,uuid,integer) to authenticated;
commit;
