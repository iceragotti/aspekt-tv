begin;
create table identity_publishing.reposts (
 post_id uuid not null references identity_publishing.posts(id) on delete cascade,
 user_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 quote_body text not null default '' check(char_length(quote_body)<=2000),
 created_at timestamptz not null default now(),
 primary key(post_id,user_id)
);
alter table identity_publishing.reposts enable row level security;
revoke all on identity_publishing.reposts from public,anon,authenticated;
create function public.identity_repost_save(p_post uuid,p_quote text default '') returns void
language plpgsql security definer set search_path='' as $$
begin
 if identity_publishing.post_visible(p_post) is not true or not exists(select 1 from public.identity_profiles where owner_id=auth.uid()) then
 raise exception 'Action unavailable' using errcode='42501'; end if;
 if p_quote is null or char_length(p_quote)>2000 then raise exception 'Invalid quote' using errcode='22023'; end if;
 insert into identity_publishing.reposts(post_id,user_id,quote_body) values(p_post,auth.uid(),btrim(p_quote))
 on conflict(post_id,user_id) do update set quote_body=excluded.quote_body;
end $$;
create function public.identity_repost_remove(p_post uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.beta_is_onboarded() is not true then raise exception 'Action unavailable' using errcode='42501'; end if;
 delete from identity_publishing.reposts where post_id=p_post and user_id=auth.uid();
end $$;
create function public.identity_repost_summary(p_post uuid) returns table(repost_count bigint,reposted_by_me boolean)
language sql stable security definer set search_path='' as $$
 select count(*),coalesce(bool_or(r.user_id=auth.uid()),false)
 from identity_publishing.reposts r join public.identity_profiles i on i.owner_id=r.user_id
 where r.post_id=p_post and identity_graph.approved(r.user_id) and not identity_graph.blocked(auth.uid(),r.user_id)
 and (r.user_id=auth.uid() or i.visibility='beta' or exists(select 1 from identity_graph.follows f where f.follower=auth.uid() and f.target=r.user_id and f.state='accepted'))
 having identity_publishing.post_visible(p_post) is true
$$;
revoke all on function public.identity_repost_save(uuid,text),public.identity_repost_remove(uuid),public.identity_repost_summary(uuid) from public,anon,authenticated;
grant execute on function public.identity_repost_save(uuid,text),public.identity_repost_remove(uuid),public.identity_repost_summary(uuid) to authenticated;
commit;
