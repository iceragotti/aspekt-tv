-- Run with psql -v ON_ERROR_STOP=1 against a disposable migrated Supabase DB.
begin;
insert into auth.users(id) values ('a1000000-0000-4000-8000-000000000001'),('a1000000-0000-4000-8000-000000000002');
insert into public.identity_legal_documents(id,kind,version,body,published_at) values
 ('b1000000-0000-4000-8000-000000000001','terms','test-old','Fixture only',now()-interval '2 days'),
 ('b1000000-0000-4000-8000-000000000002','terms','test-current','Fixture only',now()-interval '1 day'),
 ('b1000000-0000-4000-8000-000000000003','privacy','test-draft','Fixture only',null);
set local role anon;
do $$ begin
 if exists(select 1 from public.identity_legal_documents where id='b1000000-0000-4000-8000-000000000003') then raise exception 'Draft exposed'; end if;
 if has_function_privilege(current_user,'public.identity_record_legal_receipt(uuid)','EXECUTE') then raise exception 'Anonymous receipt allowed'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
select public.identity_record_legal_receipt('b1000000-0000-4000-8000-000000000002');
select public.identity_record_legal_receipt('b1000000-0000-4000-8000-000000000002');
do $$ begin
 if (select count(*) from public.identity_legal_receipts) <> 1 then raise exception 'Receipt missing or duplicated'; end if;
 if has_table_privilege(current_user,'public.identity_legal_receipts','INSERT,UPDATE,DELETE') then raise exception 'Direct receipt write allowed'; end if;
 begin
  perform public.identity_record_legal_receipt('b1000000-0000-4000-8000-000000000001');
  raise exception 'Obsolete document accepted';
 exception when invalid_parameter_value then null;
 end;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.identity_legal_receipts) then raise exception 'Cross-account receipt exposed'; end if;
end $$;
reset role;
rollback;
