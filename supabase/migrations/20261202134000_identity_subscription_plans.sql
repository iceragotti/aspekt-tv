begin;
create schema identity_billing;
revoke all on schema identity_billing from public,anon,authenticated;
create table identity_billing.plans (
 code text primary key,
 monthly_cents integer not null check(monthly_cents>=0),
 annual_cents integer not null check(annual_cents>=0),
 currency text not null default 'EUR' check(currency='EUR'),
 available boolean not null default false
);
insert into identity_billing.plans(code,monthly_cents,annual_cents) values
 ('free',0,0),('verified',499,4999),('verified_plus',999,9999),('business',2499,24999);
create table identity_billing.entitlements (
 user_id uuid primary key references auth.users(id) on delete cascade,
 plan_code text not null references identity_billing.plans(code),
 valid_until timestamptz not null,
 revoked_at timestamptz
);
alter table identity_billing.plans enable row level security;
alter table identity_billing.entitlements enable row level security;
revoke all on all tables in schema identity_billing from public,anon,authenticated;
create function public.identity_subscription_status()
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select e.plan_code from identity_billing.entitlements e
 join identity_billing.plans p on p.code=e.plan_code
 where e.user_id=auth.uid() and e.valid_until>now() and e.revoked_at is null and p.available),'free')
 where auth.uid() is not null
$$;
revoke all on function public.identity_subscription_status() from public,anon,authenticated;
grant execute on function public.identity_subscription_status() to authenticated;
commit;
