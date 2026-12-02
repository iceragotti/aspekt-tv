begin;
create schema identity_age;
revoke all on schema identity_age from public,anon,authenticated;
create table identity_age.assurance (
 user_id uuid primary key references auth.users(id) on delete cascade,
 verified_at timestamptz not null,
 expires_at timestamptz not null,
 revoked_at timestamptz,
 check(expires_at>verified_at)
);
create table identity_age.preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 restricted_content_enabled boolean not null default false
);
alter table identity_age.assurance enable row level security;
alter table identity_age.preferences enable row level security;
revoke all on all tables in schema identity_age from public,anon,authenticated;
create function public.identity_age_access() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(public.beta_is_onboarded(),false) and exists(
 select 1 from identity_age.assurance a join identity_age.preferences p using(user_id)
 where a.user_id=auth.uid() and a.verified_at<=now() and a.expires_at>now()
 and a.revoked_at is null and p.restricted_content_enabled)
$$;
create function public.identity_age_disable_restricted() returns void
language sql security definer set search_path='' as $$
 update identity_age.preferences set restricted_content_enabled=false where user_id=auth.uid()
$$;
revoke all on function public.identity_age_access(),public.identity_age_disable_restricted() from public,anon,authenticated;
grant execute on function public.identity_age_access(),public.identity_age_disable_restricted() to authenticated;
commit;
