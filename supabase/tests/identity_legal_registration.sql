-- Disposable database only. All fixtures are rolled back.
begin;
insert into auth.users(id,email_confirmed_at) values
 ('a2000000-0000-4000-8000-000000000001',now()),
 ('a2000000-0000-4000-8000-000000000002',null),
 ('a2000000-0000-4000-8000-000000000003',now());
insert into public.identity_legal_documents(id,kind,version,body,published_at) values
 ('b2000000-0000-4000-8000-000000000001','terms','old','Test only',now()-interval '2 days'),
 ('b2000000-0000-4000-8000-000000000002','terms','current','Test only',now()-interval '1 day'),
 ('b2000000-0000-4000-8000-000000000003','privacy','current','Test only',now()-interval '1 day'),
 ('b2000000-0000-4000-8000-000000000004','community','draft','Test only',null);
set local role supabase_auth_admin;
do $$ begin
 if public.identity_before_user_created('{}') #>> '{error,http_code}' is distinct from '403' then raise exception 'Default gate open'; end if;
end $$;
reset role;
update identity_security.registration_settings set enabled=true;
set local role supabase_auth_admin;
do $$ begin
 if public.identity_before_user_created('{}') #>> '{error,http_code}' is distinct from '403' then raise exception 'Missing legal documents accepted'; end if;
end $$;
reset role;
update public.identity_legal_documents set published_at=now() where id='b2000000-0000-4000-8000-000000000004';
set local role supabase_auth_admin;
do $$ begin
 if public.identity_before_user_created('{}') is distinct from '{}'::jsonb then raise exception 'Complete test configuration rejected'; end if;
end $$;
reset role;
update identity_security.registration_settings set enabled=false;
set local role anon;
do $$ begin
 if has_function_privilege(current_user,'public.identity_record_current_legal(uuid[])','EXECUTE') then raise exception 'Anonymous receipt RPC exposed'; end if;
 if has_function_privilege(current_user,'public.identity_before_user_created(jsonb)','EXECUTE') then raise exception 'Anonymous hook exposed'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin
 perform public.identity_record_current_legal(array['b2000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000004']::uuid[]);
 raise exception 'Unverified user accepted';
 exception when insufficient_privilege then null;
 end;
end $$;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000001',true);
do $$ begin
 begin
 perform public.identity_record_current_legal(array['b2000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000004']::uuid[]);
 raise exception 'Obsolete version accepted';
 exception when invalid_parameter_value then null;
 end;
 if exists(select 1 from public.identity_legal_receipts) then raise exception 'Partial receipt write'; end if;
end $$;
select public.identity_record_current_legal(array['b2000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000004']::uuid[]);
select public.identity_record_current_legal(array['b2000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000004']::uuid[]);
do $$ begin
 if (select count(*) from public.identity_legal_receipts) <> 3 then raise exception 'Receipt count incorrect'; end if;
end $$;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from public.identity_legal_receipts) then raise exception 'Cross-account receipts exposed'; end if;
end $$;
reset role;
rollback;
