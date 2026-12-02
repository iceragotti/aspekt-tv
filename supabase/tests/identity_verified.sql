begin;
insert into auth.users(id,email) values
 ('60000000-0000-4000-8000-000000000001','badge-a@example.invalid'),
 ('60000000-0000-4000-8000-000000000002','badge-b@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by)
select id,'approved',now(),id from auth.users where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002');
insert into public.identity_profiles(owner_id,username,display_name,visibility) values
 ('60000000-0000-4000-8000-000000000001','badge_a','A','beta'),
 ('60000000-0000-4000-8000-000000000002','badge_b','B','beta');
insert into identity_verified.accounts(owner_id,kind,verified_at,expires_at) values
 ('60000000-0000-4000-8000-000000000001','person',now()-interval '1 day',now()+interval '1 day');
set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000002',true);
do $test$ begin
 if public.identity_verified_badge('60000000-0000-4000-8000-000000000001') is distinct from 'person' then raise exception 'Valid badge missing'; end if;
 if public.identity_verified_badge('60000000-0000-4000-8000-000000000002') is not null then raise exception 'Unverified badge'; end if;
end $test$;
reset role;
update public.identity_profiles set visibility='private' where username='badge_a';
set local role authenticated;
do $test$ begin
 if public.identity_verified_badge('60000000-0000-4000-8000-000000000001') is not null then raise exception 'Private badge exposed'; end if;
end $test$;
reset role;
update public.identity_profiles set visibility='beta' where username='badge_a';
update identity_verified.accounts set revoked_at=now();
set local role authenticated;
do $test$ begin
 if public.identity_verified_badge('60000000-0000-4000-8000-000000000001') is not null then raise exception 'Revoked badge exposed'; end if;
end $test$;
reset role;
update identity_verified.accounts set revoked_at=null,verified_at=now()-interval '2 days',expires_at=now()-interval '1 day';
set local role authenticated;
do $test$ begin
 if public.identity_verified_badge('60000000-0000-4000-8000-000000000001') is not null then raise exception 'Expired badge exposed'; end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if has_function_privilege(current_user,'public.identity_verified_badge(uuid)','EXECUTE') then raise exception 'Anonymous badge access'; end if;
end $test$;
rollback;
