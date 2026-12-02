-- Review-only; no remote deployment.
begin;
create schema identity_graph;
revoke all on schema identity_graph from public,anon,authenticated;
create table identity_graph.follows (
 follower uuid references public.identity_profiles(owner_id) on delete cascade,
 target uuid references public.identity_profiles(owner_id) on delete cascade,
 state text not null check(state in ('pending','accepted')),
 primary key(follower,target),check(follower<>target)
);
create table identity_graph.blocks (
 blocker uuid references public.identity_profiles(owner_id) on delete cascade,
 target uuid references public.identity_profiles(owner_id) on delete cascade,
 primary key(blocker,target),check(blocker<>target)
);
alter table identity_graph.follows enable row level security;
alter table identity_graph.blocks enable row level security;
revoke all on all tables in schema identity_graph from public,anon,authenticated;
create function identity_graph.approved(p uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from beta_security.members where user_id=p and state='approved')
$$;
create function identity_graph.blocked(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from identity_graph.blocks where (blocker=a and target=b) or (blocker=b and target=a))
$$;
create function public.identity_graph_action(p_target uuid,p_action text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); v text;
begin
 if not public.beta_is_onboarded() or me=p_target or p_target is null or not exists(select 1 from public.identity_profiles where owner_id=me) then raise exception 'Action unavailable' using errcode='42501'; end if;
 -- Serialize pair mutations, including blocks, in both directions.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(me,p_target)::text||greatest(me,p_target)::text,0));
 if p_action='unblock' then delete from identity_graph.blocks where blocker=me and target=p_target; return; end if;
 if p_action='unfollow' then delete from identity_graph.follows where follower=me and target=p_target; return; end if;
 if p_action='reject' then delete from identity_graph.follows where follower=p_target and target=me and state='pending'; return; end if;
 if not identity_graph.approved(p_target) then raise exception 'Action unavailable' using errcode='42501'; end if;
 select visibility into v from public.identity_profiles where owner_id=p_target;
 if not found then raise exception 'Action unavailable' using errcode='42501'; end if;
 if p_action='block' then
  insert into identity_graph.blocks values(me,p_target) on conflict do nothing;
  delete from identity_graph.follows where (follower=me and target=p_target) or (follower=p_target and target=me);
  return;
 end if;
 if identity_graph.blocked(me,p_target) then raise exception 'Action unavailable' using errcode='42501'; end if;
 if p_action='follow' then
  insert into identity_graph.follows values(me,p_target,case when v='private' then 'pending' else 'accepted' end) on conflict do nothing;
 elsif p_action='accept' then
  update identity_graph.follows set state='accepted' where follower=p_target and target=me and state='pending';
 else raise exception 'Unknown action' using errcode='22023';
 end if;
end $$;
create function public.identity_graph_search(p_query text) returns table(owner_id uuid,username text,display_name text,visibility text,relationship text)
language sql stable security definer set search_path='' as $$
 select p.owner_id,p.username,p.display_name,p.visibility,coalesce(f.state,'none')
 from public.identity_profiles p left join identity_graph.follows f on f.follower=auth.uid() and f.target=p.owner_id
 where public.beta_is_onboarded() and p.owner_id<>auth.uid() and identity_graph.approved(p.owner_id)
 and not identity_graph.blocked(auth.uid(),p.owner_id)
 and p_query ~ '^[a-z0-9_]{3,30}$' and left(p.username,length(p_query))=p_query
 order by p.username limit 30
$$;
create function public.identity_graph_counts() returns table(followers bigint,following bigint)
language sql stable security definer set search_path='' as $$
 select count(*) filter(where target=auth.uid()),count(*) filter(where follower=auth.uid())
 from identity_graph.follows where public.beta_is_onboarded() and state='accepted'
 and (follower=auth.uid() or target=auth.uid()) and identity_graph.approved(follower) and identity_graph.approved(target)
$$;
create function public.identity_graph_requests() returns table(owner_id uuid,username text,display_name text)
language sql stable security definer set search_path='' as $$
 select p.owner_id,p.username,p.display_name from identity_graph.follows f join public.identity_profiles p on p.owner_id=f.follower
 where public.beta_is_onboarded() and f.target=auth.uid() and f.state='pending' and identity_graph.approved(f.follower)
 order by p.username limit 100
$$;
revoke all on all functions in schema identity_graph from public,anon,authenticated;
revoke all on function public.identity_graph_action(uuid,text),public.identity_graph_search(text),public.identity_graph_counts(),public.identity_graph_requests() from public,anon,authenticated;
grant execute on function public.identity_graph_action(uuid,text),public.identity_graph_search(text),public.identity_graph_counts(),public.identity_graph_requests() to authenticated;
commit;
