begin;
insert into auth.users(id,email) values
 ('20000000-0000-4000-8000-000000000001','graph-a@example.invalid'),
 ('20000000-0000-4000-8000-000000000002','graph-b@example.invalid'),
 ('20000000-0000-4000-8000-000000000003','graph-c@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by) values
 ('20000000-0000-4000-8000-000000000001','approved',now(),'20000000-0000-4000-8000-000000000001'),
 ('20000000-0000-4000-8000-000000000002','approved',now(),'20000000-0000-4000-8000-000000000001');
insert into public.identity_profiles(owner_id,username,display_name,visibility) values
 ('20000000-0000-4000-8000-000000000001','graph_a','A','beta'),
 ('20000000-0000-4000-8000-000000000002','graph_b','B','private'),
 ('20000000-0000-4000-8000-000000000003','graph_c','C','beta');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.identity_graph_action('20000000-0000-4000-8000-000000000002','follow');
do $$ begin
 if (select relationship from public.identity_graph_search('graph_b')) is distinct from 'pending' then raise exception 'private request failed'; end if;
 if (select following from public.identity_graph_counts())<>0 then raise exception 'pending counted'; end if;
 if exists(select 1 from public.identity_profiles where username='graph_b') then raise exception 'private leak'; end if;
 if exists(select 1 from public.identity_graph_search('graph_c')) then raise exception 'unapproved search leak'; end if;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select count(*) from public.identity_graph_requests())<>1 then raise exception 'missing request'; end if;
end $$;
select public.identity_graph_action('20000000-0000-4000-8000-000000000001','reject');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$ begin
 if (select relationship from public.identity_graph_search('graph_b')) is distinct from 'none' then raise exception 'reject failed'; end if;
end $$;
select public.identity_graph_action('20000000-0000-4000-8000-000000000002','follow');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.identity_graph_action('20000000-0000-4000-8000-000000000001','accept');
select public.identity_graph_action('20000000-0000-4000-8000-000000000001','follow');
do $$ begin
 if not exists(select 1 from public.identity_graph_counts() where followers=1 and following=1) then raise exception 'counts failed'; end if;
end $$;
select public.identity_graph_action('20000000-0000-4000-8000-000000000001','unfollow');
do $$ begin
 if not exists(select 1 from public.identity_graph_counts() where followers=1 and following=0) then raise exception 'unfollow failed'; end if;
end $$;
select public.identity_graph_action('20000000-0000-4000-8000-000000000001','block');
do $$ begin
 if exists(select 1 from public.identity_profiles where username='graph_a') or exists(select 1 from public.identity_graph_search('graph_a')) then raise exception 'block leak'; end if;
 if (select count(*) from public.identity_graph_blocks())<>1 then raise exception 'block list failed'; end if;
 if not exists(select 1 from public.identity_graph_counts() where followers=0 and following=0) then raise exception 'block count failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$ begin
 if exists(select 1 from public.identity_graph_search('graph_b')) then raise exception 'reciprocal search leak'; end if;
 begin
  perform public.identity_graph_action('20000000-0000-4000-8000-000000000002','follow');
  raise exception 'blocked follow permitted';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.identity_graph_action('20000000-0000-4000-8000-000000000001','unblock');
do $$ begin
 if not exists(select 1 from public.identity_profiles where username='graph_a') then raise exception 'unblock visibility failed'; end if;
 if not exists(select 1 from public.identity_graph_counts() where followers=0 and following=0) then raise exception 'unblock resurrected follows'; end if;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from public.identity_graph_search('graph_a')) then raise exception 'unapproved search'; end if;
 begin
  perform public.identity_graph_action('20000000-0000-4000-8000-000000000001','follow');
  raise exception 'unapproved follow permitted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform public.identity_graph_search('graph_a');
  raise exception 'anonymous RPC permitted';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
