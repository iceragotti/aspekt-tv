# ASPEKT NEXT Phase 6.8.9 — Staging Security Verification & Beta Readiness

## Decision: NO-GO — 2026-11-29

**Code scope:** `aspekt-next` exclusively. No remote migrations, Supabase project mutations, Auth redirect changes, tester invitations, EAS builds, deployments, or changes to `main` or production were authorized or performed in this phase.

### 1. Confirmed CI evidence from previous phase

GitHub Actions `Isolated Supabase video integration` **run #72**:
https://github.com/iceragotti/aspekt-tv/actions/runs/46211346873/attempts/1

- Branch: `aspekt-next`. Exact commit: `fb1c034014ebf59011e4741cf1f15b3ecdd9f26a`.
- Job: `supabase-storage`, **success**.
- Step `Run actual Supabase API isolation, validation and review tests`: **success**; actual log contains `PASS: real auth, private Storage RLS, video transcoding, leases, retry-safe processing, creator profiles and moderation-gated publication`.
- Step `Apply all migrations on fresh disposable local Supabase and test beta authorization`: **success**; applied all **eleven video/trust/beta subsystem migrations**, including `20261128190000_beta_onboarding_gate.sql`.
- Actual log contains `PASS: disposable real Supabase Auth JWTs, gated RLS, Storage upload and download, closed RPCs, cross-account isolation, revocation.`
- This is temporary local Supabase, **not** independent proof of the hosted staging environment. The older social/chat schema baseline was excluded deliberately; a complete *application-wide* rebuild is unverified.
- The CI result above is for the historical exact SHA, **not** the new readiness commit. Check both current Quality and storage runs on their own matching final SHA before any further review.

### 2. Independent staging identity / HTTPS

- Owner previously showed two different Supabase project identities: an existing `aspekt-tv` and new `ASPEKT-NEXT-STAGING`; their displayed project references were different. This is *dashboard-observed*, **not independently authenticated live by this audit**.
- The staging project dashboard showed healthy availability and an HTTPS Supabase API URL. A secure URL prefix alone does not demonstrate configured/verified auth callback origins, database RLS, endpoint restrictions, ownership, TLS test results, or secret separation.
- The hosted Staging Supabase Auth settings shown by owner had public registrations **disabled**, manual linking and anonymous sign-in disabled, email confirmation enabled. Earlier Auth URL Configuration was `http://localhost:3000` with an empty redirect allowlist. These screenshots do **not** establish live token/OTP/device flow success.
- **No** hosted migration/RLS install, Storage policies, service-role audit or real-email invite has been verified on the newly created project.
- The app's exact HTTPS allowlist remains `APPROVED_VIDEO_STAGING_ORIGINS=[]`. `EXPO_PUBLIC_VIDEO_STAGING=false` and `EXPO_PUBLIC_TRUST_STAGING=false` stay disabled in development/beta EAS profiles. This is deliberate fail-closed behavior.

### 3. Auth / RLS / Storage release boundaries

| Area | Evidence | Unresolved before GO |
| --- | --- | --- |
| Auth and onboarding | Real local JWTs; invited/password_set accounts refused; administrative approval and revocation checked | Real hosted invitation email, `type=invite` OTP, password setup and independent admin review |
| RLS | Eleven subsystem migrations, protected draft and metadata checks in disposable Supabase | Full hosted staging install/independent code review; unversioned legacy social/chat baseline |
| Storage | Private buckets, owner/cross-user restrictions, denied uploads, signed-link denial after revocation of access, local video quarantine | Hosted Storage verification, previously issued signed-link expiry, rate limits, real upload devices |
| RPC & Edge | Closed elevated RPCs; hosted public video playback explicitly disabled | Reviewed onboarding-aware RPC replacements, every privileged route/service-key boundary, real HTTPS endpoint checks |
| Release | Internal build profiles exist, CI checks are enforced | Account-owned separate EAS project, dedicated beta IDs, approved signing, real iOS/Android devices |

### 4. Android and iOS build readiness

`eas.json` defines `development` and `beta-preview` as `distribution: internal`, dedicated `aspekt-next-*` channels, Android `apk`, and `ios.simulator=false`. Both staging flags are **false**.

`app.json` reserves `scheme: aspekt-next-beta`. It **does not** yet specify a reviewed iOS `bundleIdentifier`, Android `package` or separate EAS project ID. No signing/provisioning/registered Apple devices or APK/IPA installation was verified. No internal builds should be generated or distributed without approval.

### 5. Added safety regression test

`scripts/test-beta-readiness-689.mjs` statically checks: native beta scheme, absent unapproved device identifiers/EAS identity, internal-only profiles and install parameters, disabled staging flags, no committed production/hosted environment credentials, empty origin allowlist, native invitation handler, and local-only CI reset. Wired into the `app` job in `.github/workflows/quality.yml`. These are **code-level checks only**, not a remote security scan. Passing status for the latest commit has not been asserted.

### 6. Explicit gate to any deployment or beta

**NO-GO** until an authorized independent reviewer has verified the hosted staging project reference and ownership, secrets, isolation, full schema/RLS, Storage, auth email and callback configuration, and rollback plan. Then require distinct written permission for staging-only migration, test it with dummy accounts, re-run matching-SHA CI, review signing and real Android/iOS device-install tests. Do not touch production or `main` in this process.

No staging URL has been added to the allowlist; no remote migrations, redirects, invitations, physical builds, or deployments occurred in this phase.
