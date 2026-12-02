begin;
insert into auth.users(id,email) values ('30000000-0000-4000-8000-000000000001','age-test@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by) values ('30000000-0000-4000-8000-000000000001','approved',now(),'30000000-0000-4000-8000-000000000001');
select set_config('test.age_assurance_oid','identity_age.assurance'::regclass::oid::text,true);
select set_config('test.age_preferences_oid','identity_age.preferences'::regclass::oid::text,true);
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000001',true);
do $$ begin
 if public.identity_age_access() is distinct from false then raise exception 'Missing assurance must deny'; end if;
 if has_schema_privilege(current_user,'identity_age','USAGE') then raise exception 'Private age schema exposed'; end if;
 if has_table_privilege(current_user,current_setting('test.age_assurance_oid')::oid,'INSERT,UPDATE,DELETE') then raise exception 'Assurance writable'; end if;
 if has_table_privilege(current_user,current_setting('test.age_preferences_oid')::oid,'INSERT,UPDATE,DELETE') then raise exception 'Preferences directly writable'; end if;
 perform public.identity_age_disable_restricted();
 if public.identity_age_access() is distinct from false then raise exception 'Disable must not grant access'; end if;
end $$;
reset role;
insert into identity_age.assurance(user_id,verified_at,expires_at) values ('30000000-0000-4000-8000-000000000001',now()-interval '2 days',now()-interval '1 day');
insert into identity_age.preferences(user_id,restricted_content_enabled) values ('30000000-0000-4000-8000-000000000001',true) on conflict(user_id) do update set restricted_content_enabled=excluded.restricted_content_enabled;
set local role authenticated;
do $age_test$ begin
 if public.identity_age_access() is distinct from false then raise exception 'Expired assurance must deny'; end if;
end $age_test$;
reset role;
update identity_age.assurance set expires_at=now()+interval '1 day',revoked_at=now();
set local role authenticated;
do $age_test$ begin
 if public.identity_age_access() is distinct from false then raise exception 'Revoked assurance must deny'; end if;
end $age_test$;
reset role;
update identity_age.assurance set revoked_at=null,verified_at=now()+interval '1 hour';
set local role authenticated;
do $age_test$ begin
 if public.identity_age_access() is distinct from false then raise exception 'Future assurance must deny'; end if;
end $age_test$;
reset role;
set local role anon;
do $$ begin
 if has_function_privilege(current_user,'public.identity_age_access()','EXECUTE') then raise exception 'Anonymous access RPC exposed'; end if;
end $$;
rollback;
