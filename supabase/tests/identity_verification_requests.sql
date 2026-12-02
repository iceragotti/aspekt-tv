begin;
insert into auth.users(id,email) values
 ('50000000-0000-4000-8000-000000000001','verify-a@example.invalid'),
 ('50000000-0000-4000-8000-000000000002','verify-b@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by)
select id,'approved',now(),id from auth.users where id in ('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002');
insert into public.identity_profiles(owner_id,username,display_name,visibility) values
 ('50000000-0000-4000-8000-000000000001','verify_a','A','beta'),
 ('50000000-0000-4000-8000-000000000002','verify_b','B','beta');
set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
select set_config('test.request_id',public.identity_verification_apply('person')::text,true);
do $test$ begin
 if (select count(*) from public.identity_verification_requests())<>1 then raise exception 'Missing own request'; end if;
 begin
  perform public.identity_verification_apply('organization');
  raise exception 'Duplicate request allowed';
 exception when unique_violation then null; end;
 begin
  perform public.identity_verification_review(current_setting('test.request_id')::uuid,'reviewing','review_started');
  raise exception 'Unauthorized review';
 exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002',true);
do $test$ begin
 if exists(select 1 from public.identity_verification_requests()) then raise exception 'Foreign request exposed'; end if;
 begin
  perform public.identity_verification_queue();
  raise exception 'Unauthorized queue access';
 exception when insufficient_privilege then null; end;
 perform public.identity_verification_withdraw(current_setting('test.request_id')::uuid);
end $test$;
reset role;
insert into identity_verified.reviewers(user_id,enabled) values ('50000000-0000-4000-8000-000000000002',true),('50000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
do $test$ begin
 if (select state from public.identity_verification_requests()) is distinct from 'pending' then raise exception 'Foreign withdrawal succeeded'; end if;
 begin
  perform public.identity_verification_review(current_setting('test.request_id')::uuid,'reviewing','review_started');
  raise exception 'Self review allowed';
 exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002',true);
do $test$ begin
 if not exists(select 1 from public.identity_verification_queue() where id=current_setting('test.request_id')::uuid) then raise exception 'Reviewer queue missing request'; end if;
end $test$;
select public.identity_verification_review(current_setting('test.request_id')::uuid,'reviewing','review_started');
select public.identity_verification_review(current_setting('test.request_id')::uuid,'declined','insufficient_evidence');
reset role;
do $test$ begin
 if (select count(*) from identity_verified.review_events where request_id=current_setting('test.request_id')::uuid)<>2 then raise exception 'Audit missing'; end if;
end $test$;
set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
do $test$ begin
 if (select state from public.identity_verification_requests()) is distinct from 'declined' then raise exception 'Decision missing'; end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if has_function_privilege(current_user,'public.identity_verification_apply(text)','EXECUTE') or has_function_privilege(current_user,'public.identity_verification_review(uuid,text,text)','EXECUTE') then raise exception 'Anonymous access'; end if;
end $test$;
rollback;
