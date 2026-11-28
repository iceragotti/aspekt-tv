-- ASPEKT NEXT 6.8.6. Review-only migration. DO NOT APPLY TO REMOTE WITHOUT APPROVAL.
-- Existing user sessions issued by Auth invite OTP must not gain data access.
-- Keep table and approval status out of anon/authenticated schemas and roles.
begin;
create schema if not exists beta_security;
revoke all on schema beta_security from public, anon, authenticated;
create table beta_security.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state text not null default 'invited'
    check (state in ('invited','password_set','approved','revoked')),
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  check (
    (state='approved' and approved_at is not null and approved_by is not null)
    or (state<>'approved' and approved_at is null and approved_by is null)
  )
);
alter table beta_security.members enable row level security;
revoke all on beta_security.members from public, anon, authenticated;
-- NO authenticated insert/update policy or client-exposed approval RPC.
-- Any state transition requires explicitly reviewed privileged admin/backend action.
create or replace function public.beta_is_onboarded() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from beta_security.members m
    where m.user_id=auth.uid() and m.state='approved'
  );
$$;
revoke all on function public.beta_is_onboarded() from public, anon, authenticated;
grant execute on function public.beta_is_onboarded() to authenticated;
-- Restrictive RLS policies AND with existing own-data/staff policies.
create policy beta_drafts_onboarded on public.video_drafts
  as restrictive for all to authenticated
  using ((select public.beta_is_onboarded()))
  with check ((select public.beta_is_onboarded()));
create policy beta_profiles_onboarded on public.video_creator_profiles
  as restrictive for all to authenticated
  using ((select public.beta_is_onboarded()))
  with check ((select public.beta_is_onboarded()));
create policy beta_reviews_onboarded on public.video_review
  as restrictive for all to authenticated
  using ((select public.beta_is_onboarded()))
  with check ((select public.beta_is_onboarded()));
create policy beta_trust_decisions_onboarded on public.trust_decisions
  as restrictive for all to authenticated
  using ((select public.beta_is_onboarded()))
  with check ((select public.beta_is_onboarded()));
create policy beta_trust_appeals_onboarded on public.trust_appeals
  as restrictive for all to authenticated
  using ((select public.beta_is_onboarded()))
  with check ((select public.beta_is_onboarded()));
-- Storage policy applies only to beta's private bucket; other buckets not changed.
create policy beta_private_storage_onboarded on storage.objects
  as restrictive for all to authenticated
  using (bucket_id <> 'aspekt-video-private' or (select public.beta_is_onboarded()))
  with check (bucket_id <> 'aspekt-video-private' or (select public.beta_is_onboarded()));
-- SECURITY DEFINER functions may bypass RLS. Fail closed until every body is
-- inspected and explicitly modified to enforce beta_is_onboarded().
-- Previously granted functions remain inert to unprivileged users.
revoke execute on function public.video_register_upload(text),
 public.video_review_approve(uuid), public.trust_create_decision(uuid,text,text,text,text,text),
 public.trust_submit_appeal(uuid,text), public.trust_resolve_appeal(uuid,text,text)
 from public, anon, authenticated;
-- NOTE: Other video_* RPCs / processing functions / buckets must be reviewed
-- before hosted staging activation. No approval or release is implied.
commit;
