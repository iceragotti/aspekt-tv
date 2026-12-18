-- Disposable CI only. Models the observed hosted Identity Graph function, not its complete schema.
create schema identity_graph;
create table identity_graph.blocks(blocker uuid not null, target uuid not null, primary key(blocker,target));
alter table identity_graph.blocks enable row level security;
create function identity_graph.blocked(a uuid,b uuid) returns boolean language sql stable set search_path = '' as $$
 select exists(select 1 from identity_graph.blocks where (blocker=a and target=b) or (blocker=b and target=a))
$$;
revoke all on public.blocked_users from authenticated, anon;
insert into public.profiles(id,handle,display_name) select id, 'test_' || right(id::text, 3), 'Test' from auth.users;
