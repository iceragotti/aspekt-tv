\set ON_ERROR_STOP on
begin;
create function public.test_group_denied(target uuid) returns void language plpgsql security invoker as $$
begin
  perform public.create_chat_group('blocked',array[target]);
  raise exception 'Unexpected group creation';
exception when raise_exception then
  if sqlerrm <> 'A selected member is unavailable or blocked' then raise; end if;
end $$;
create function public.test_invite_denied(g uuid,target uuid) returns void language plpgsql security invoker as $$
begin
  insert into public.chat_group_members(group_id,user_id) values(g,target);
  raise exception 'Unexpected membership';
exception when insufficient_privilege then null;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.create_chat_group('allowed',array['00000000-0000-4000-8000-000000000003'::uuid,'00000000-0000-4000-8000-000000000003'::uuid]) as gid \gset
select set_config('test.group_id', :'gid',true);
do $$ begin
 if (select count(*) from public.chat_group_members where group_id=current_setting('test.group_id')::uuid) <> 2 then raise exception 'Incorrect group membership'; end if;
end $$;
reset role;
insert into identity_graph.blocks values('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001');
set local role authenticated;
select public.test_group_denied('00000000-0000-4000-8000-000000000002');
select public.test_invite_denied(:'gid','00000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.test_group_denied('00000000-0000-4000-8000-000000000001');
reset role;
delete from identity_graph.blocks;
insert into public.blocked_users(blocker_id,blocked_id) values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set local role authenticated;
select public.test_group_denied('00000000-0000-4000-8000-000000000001');
reset role;
delete from public.blocked_users;
set local role authenticated;
select public.create_chat_group('unblocked',array['00000000-0000-4000-8000-000000000001'::uuid]);
select public.test_invite_denied(:'gid',auth.uid());
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.chat_group_members(group_id,user_id) values(:'gid','00000000-0000-4000-8000-000000000002');
reset role;
do $$ begin
 if has_function_privilege('anon','public.create_chat_group(text,uuid[])','execute') then raise exception 'Anonymous group creation allowed'; end if;
end $$;
rollback;
