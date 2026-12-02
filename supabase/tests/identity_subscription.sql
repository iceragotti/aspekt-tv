begin;
insert into auth.users(id,email) values ('40000000-0000-4000-8000-000000000001','billing-test@example.invalid');
select set_config('test.billing_oid','identity_billing.entitlements'::regclass::oid::text,true);
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$ begin
 if public.identity_subscription_status() is distinct from 'free' then raise exception 'Default must be free'; end if;
 if has_schema_privilege(current_user,'identity_billing','USAGE') or has_table_privilege(current_user,current_setting('test.billing_oid')::oid,'INSERT,UPDATE,DELETE') then raise exception 'Billing exposed'; end if;
end $$;
reset role;
insert into identity_billing.entitlements(user_id,plan_code,valid_until) values ('40000000-0000-4000-8000-000000000001','verified',now()+interval '1 day');
set local role authenticated;
do $$ begin
 if public.identity_subscription_status() is distinct from 'free' then raise exception 'Disabled plan must deny'; end if;
end $$;
reset role;
update identity_billing.plans set available=true where code='verified';
set local role authenticated;
do $$ begin
 if public.identity_subscription_status() is distinct from 'verified' then raise exception 'Valid entitlement missing'; end if;
end $$;
reset role;
update identity_billing.entitlements set valid_until=now()-interval '1 day';
set local role authenticated;
do $$ begin
 if public.identity_subscription_status() is distinct from 'free' then raise exception 'Expired entitlement exposed'; end if;
end $$;
reset role;
update identity_billing.entitlements set valid_until=now()+interval '1 day',revoked_at=now();
set local role authenticated;
do $$ begin
 if public.identity_subscription_status() is distinct from 'free' then raise exception 'Revoked entitlement exposed'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 if has_function_privilege(current_user,'public.identity_subscription_status()','EXECUTE') then raise exception 'Anonymous billing RPC exposed'; end if;
end $$;
rollback;
