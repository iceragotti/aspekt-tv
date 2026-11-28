# ASPEKT NEXT — Phase 6.8.7 Independent Staging Security Audit

**Decision: NO-GO. Review date: 2026-11-28.**
Scope: development branch `aspekt-next` only. No hosted Supabase changes,
remote migrations, redirect allowlist changes, new invitations, signed builds,
production access, main merges or deployments.

## Evidence sources reviewed

- All eleven SQL migrations in `supabase/migrations` from
  `20261128023000_trust_justice.sql` through
  `20261128190000_beta_onboarding_gate.sql`.
- Their RLS, role grants, Storage buckets, `SECURITY DEFINER` functions,
  publication/processing routines and initial CI fixtures.
- Edge route `supabase/functions/video-playback/index.ts`, local worker
  `scripts/video-worker.mjs`, and the existing disposable Storage integration
  workflow plus Quality PostgreSQL fixture.
- Separate Supabase project IDs and closed-registration dashboard evidence
  provided by owner in chat. Full staging schema/project ownership and host
  security were NOT independently authenticated via a remote API.

## High-risk findings and corrective changes (development code only)

1. **Public beta catalog/search read surface**:
   `video_public_catalog()` and `video_search(...)` were deliberately
   callable by `anon` and `authenticated`, even though the beta is meant to
   remain private. Amended review-only `20261128190000_beta_onboarding_gate.sql`
   to revoke both interfaces entirely during closed-beta staging. No client
   release is enabled. Revisit with correctly scoped, server-checked public
   catalog read endpoints only after separate public release approval.
2. **Accidental hosted public signed-video links**:
   `video-playback` formerly trusted `VIDEO_PUBLIC_DELIVERY_ENABLED=true`
   on any configured Supabase host. The route now permits signed link
   issuance only when that flag is enabled AND Supabase is a disposable
   `http://localhost:54321` or `http://127.0.0.1:54321` project. Hosted
   HTTPS instances are fail-closed even with the flag set.
3. **Onboarding bypass via definer functions**:
   The earlier RLS tests used a subset of migrations and missed several
   client-exposed RPCs defined in later scripts. The beta onboarding gate
   explicitly revokes all known client mutation/private-library RPCs, and
   the public catalog/search RPCs too. Because `SECURITY DEFINER` bypasses
   user RLS, leave these disabled until individually rewritten and reviewed.
4. **Partial database test coverage**:
   The Quality `trust` PostgreSQL fixture does **not** execute all eleven
   migrations, whereas the separate local Supabase Storage integration does
   execute the earlier platform migrations but has not yet applied the new
   onboarding migration in a full-stack round-trip. Added
   `scripts/test-beta-security-audit.mjs` to Quality CI as a **static,
   inventory-based regression guard**, with an explicit disclaimer that it
   does not replace full migration execution and real RLS/API tests.
5. **Previously issued signed URLs**: revoking a user does not automatically
   invalidate a signed URL already issued. Limit lifetimes and verify
   withdrawal behavior at the actual Storage API, including replay and
   cached media, before enabling any hosted playback.

## Current reviewed policy intent

- `beta_security.members` has default-deny membership, admin-only
  approval, no client writes. A valid invite OTP/session/password does
  not imply `state='approved'`.
- Restrictive RLS requires beta approval **and** existing owner/staff checks
  for private drafts, creator profiles, review records, channels, metadata,
  trust decisions/appeals and owner-private Storage objects.
- The private and processed video buckets must both remain private; processed
  assets are only reachable via a guarded playback signer.
- Service-role workers must remain server-only. The local worker rejects
  non-loopback Supabase URLs; this deliberately does not supply a hosted
  processing capability.
- This audit does not certify Supabase Auth templates, hooks, individual
  account recovery, invitation revocation, read/write behavior on physical
  devices, or all service-role code paths.

## Added automated controls

- `scripts/test-beta-security-audit.mjs`: static scan of the checked-in SQL
  migration inventory, known privileged function names, restrictive policy
  coverage, protected tables and local-only Edge feature gate.
- `.github/workflows/quality.yml` app job invokes the audit on pushes to
  `aspekt-next`.
- Existing `supabase/tests/beta_onboarding_gate.sql` executes in the
  disposable PostgreSQL `trust` job, with invited/password-set/approved/
  revoked and cross-account scenarios. Its passing status must be verified
  for the final exact commit; do not infer it from previous successful runs.

## Go/No-Go

**NO-GO.** Before authorization:
1. Run the final commit's Quality and separate Storage integration tests,
   inspect *app*, *trust*, *media*, and *supabase-storage* logs and compare
   exact SHA; reconcile differences between reduced and full schemas.
2. Execute the entire ordered SQL migration set in a disposable fresh Supabase
   instance and exercise real Auth, Storage and Edge APIs for invited,
   password-set, approved, revoked, unrelated, unauthenticated and admin users;
   probe every exposed definer RPC, bucket action and signed-link endpoint.
3. Independently review all Edge Functions, service-role scripts, migration
   grants, search_path settings and SQL helper functions for privilege
   escalation and expected private-vs-public policy.
4. Only then, with **explicit written owner/security approval** and an
   independently verified staging-only project reference, plan a separate
   staged migration, rollback, redirect, invite and device-build review.
5. Never send real invitations or release a mobile build while the hosted
   staging backend still lacks tested protections.

**No production database or hosted staging project was accessed or changed
by these development commits.** This report is source-code analysis,
not an independently issued security certification.
