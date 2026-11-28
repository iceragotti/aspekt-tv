# ASPEKT NEXT 6.8.6 — Beta Authorization and Onboarding Security

## Decision: NO-GO (2026-11-28)

This is a **development branch migration and automated test**, not a deployed hosted
staging protection. DO NOT run `supabase db push`, `supabase link`, `supabase migration up`,
any remote SQL, EAS build or redirects without distinct authorized approval.

### Existing risk and mitigation
Supabase Auth invite `verifyOtp({type:'invite'})` can establish a session *before*
`updateUser({password})` completes. An Auth session is **not** evidence of completed
onboarding or authorization for beta content.

`supabase/migrations/20261128190000_beta_onboarding_gate.sql` defines a separate
`beta_security.members` table: invited, password_set, approved, revoked. This table
is not exposed to authenticated or anon; only the independently reviewed privileged
backend/operator can set `state='approved'` along with `approved_by/approved_at`.
`public.beta_is_onboarded()` checks the current authenticated user against that
server-side table. The lack of a membership row is **DENY**, not automatically approved.

Added restrictive RLS policies (AND semantics) to existing draft/creator/review/trust
tables, private Storage and, if those tables are installed, creator channels and video
metadata. Existing ownership/staff policies still apply; approval never overrides them.

Unreviewed client-exposed `SECURITY DEFINER` mutation and library RPC entry points
have their authenticated/anon execute rights revoked in this migration. This is an
intentional fail-closed availability change, not the final enablement design.
The published public catalog/search remains intentionally public; private video
Storage and private owner metadata do not.

Native invitation completion now states that administrative approval is pending;
it does **not** silently grant beta access merely because the password was set.
No app UI check is treated as a server security boundary.

### Negative tests in disposable PostgreSQL CI
`supabase/tests/beta_onboarding_gate.sql` checks:
- Invited and password_set users are denied protected data and private Storage reads.
- Invited users cannot insert drafts or private media objects and cannot invoke the
  quarantined elevated `video_register_upload` RPC.
- Users cannot self-approve `beta_security.members`.
- A deliberately privileged test fixture can mark a dummy user approved and the
  pre-existing ownership policies still allow only that user's draft/storage access.
- Revocation blocks reads again even while the original dummy Auth JWT stays valid.

GitHub workflow `.github/workflows/quality.yml` applies the **new migration
only against disposable local CI PostgreSQL**, after the existing fixture tests, and
then executes the negative suite. This is NOT a remote Supabase project.

### Limitations before ANY release or invitation
1. Confirm the CI trust job succeeds on the exact final commit and inspect logs.
   No run result is asserted in this document.
2. Run full SQL review against **all** production-independent staging schema objects:
   Edge Functions, service-role processing workers, signed URL issuance, auth.uid
   assumptions, publication RPCs, permissions, Storage policies, Auth hooks,
   and any public paths. The isolated CI fixture does not include every migration.
3. Review a narrowly scoped **server-side post-password-setup attestation** and
   an independent administrative approval process (plus audit records and re-invite
   / revoked-user recovery) before opening previously revoked RPCs.
4. Perform hosted staging security testing only after separate permission; confirm
   target project identity again, create dummy accounts, test invite token replay,
   incomplete onboarding, RLS reads/writes, file upload, cross-account access, signed
   links, rollback and real device sign-in. Never copy production user data.
5. Preserve explicit human release gate: NO customer invitations, no iOS/Android
   distribution, no Supabase Auth redirect allowlist modification, no migrations,
   no main merge and no production DB access.

**GO/NO-GO: NO-GO** until all independent security evidence and owner sign-off exist.
