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
-- Catalog/profile tables are installed by later migrations in full hosted Supabase.
-- CI's minimal PostgreSQL fixture omits them, so guard policy creation by presence.
do $beta$
declare t text;
begin
 foreach t in array array['video_channels','video_metadata'] loop
  if to_regclass('public.'||t) is not null then
   execute format('create policy %I on public.%I as restrictive for all to authenticated using ((select public.beta_is_onboarded())) with check ((select public.beta_is_onboarded()))',
    'beta_'||t||'_onboarded',t);
  end if;
 end loop;
end $beta$;
-- Security-definer routines bypass table RLS: disable *every client-owned
-- mutation/library RPC discovered in this development schema.
do $beta$
declare signature text;
begin
 foreach signature in array array[
  'public.video_save_metadata(uuid,text,text,text)',
  'public.video_my_library()',
  'public.video_creator_unpublish(uuid)',
  'public.video_publish(uuid)',
  'public.video_revoke(uuid)'
 ] loop
  if to_regprocedure(signature) is not null then
   execute 'revoke execute on function '||signature||' from public, anon, authenticated';
  end if;
 end loop;
end $beta$;
-- A closed beta must not expose unpublished OR published beta content
-- to anonymous/unapproved accounts through SECURITY DEFINER catalog/search RPCs.
-- These functions deliberately stop working for all clients until separate
-- reviewed, onboarding-aware replacements are implemented.
do $beta$
declare signature text;
begin
 foreach signature in array array[
  'public.video_public_catalog()',
  'public.video_search(text,text,text)'
 ] loop
  if to_regprocedure(signature) is not null then
   execute 'revoke execute on function '||signature||' from public, anon, authenticated';
  end if;
 end loop;
end $beta$;
-- Explicit failure of catalog availability is intentional: NO-GO for staged
-- publication until anonymous discovery and signed-link issuance are reviewed.
-- Existing service-role processing endpoints are not granted to clients.
-- No hosted staging deployment or release is authorized.
commit;
