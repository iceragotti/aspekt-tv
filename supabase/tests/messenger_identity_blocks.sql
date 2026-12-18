\set ON_ERROR_STOP on
begin;
-- Helpers run as invoker, never bypass RLS.
create function public.test_messenger_denied(s uuid,r uuid,g uuid,img text) returns void language plpgsql security invoker as $$
begin
  insert into public.messages(sender_id,receiver_id,group_id,body,image_path) values(s,r,g,'test',img);
  raise exception 'Unexpected message permission';
exception when insufficient_privilege then null;
end $$;
grant execute on function public.test_messenger_denied(uuid,uuid,uuid,text) to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.messages(id,sender_id,receiver_id,body) values('10000000-0000-4000-8000-000000000001',auth.uid(),'00000000-0000-4000-8000-000000000002','allowed');
select public.test_messenger_denied('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002',null,null);
select public.test_messenger_denied(auth.uid(),'00000000-0000-4000-8000-000000000002',null,'foreign/image.png');
insert into public.messages(sender_id,receiver_id,body,image_path) values(auth.uid(),'00000000-0000-4000-8000-000000000002','image',auth.uid()::text || '/image.png');
reset role;
insert into identity_graph.blocks values('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001');
set local role authenticated;
select public.test_messenger_denied(auth.uid(),'00000000-0000-4000-8000-000000000002',null,null);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.test_messenger_denied(auth.uid(),'00000000-0000-4000-8000-000000000001',null,null);
insert into public.message_reads(message_id,user_id) values('10000000-0000-4000-8000-000000000001',auth.uid());
reset role;
delete from identity_graph.blocks;
insert into public.blocked_users(blocker_id,blocked_id) values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set local role authenticated;
select public.test_messenger_denied(auth.uid(),'00000000-0000-4000-8000-000000000001',null,null);
reset role;
delete from public.blocked_users;
insert into public.chat_groups(id,name,created_by) values('20000000-0000-4000-8000-000000000001','test','00000000-0000-4000-8000-000000000001');
insert into public.chat_group_members(group_id,user_id,role) values('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','owner');
set local role authenticated;
insert into public.messages(sender_id,receiver_id,body) values(auth.uid(),'00000000-0000-4000-8000-000000000001','unblocked');
select public.test_messenger_denied(auth.uid(),null,'20000000-0000-4000-8000-000000000001',null);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.messages(sender_id,group_id,body) values(auth.uid(),'20000000-0000-4000-8000-000000000001','group');
reset role;
do $$ begin
 if has_function_privilege('anon','public.messenger_contact_allowed(uuid)','execute') or has_table_privilege('authenticated','public.blocked_users','select') or has_table_privilege('authenticated','identity_graph.blocks','select') then raise exception 'Unexpected private access'; end if;
end $$;
set local role anon;
select public.test_messenger_denied('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',null,null);
reset role;
rollback;
