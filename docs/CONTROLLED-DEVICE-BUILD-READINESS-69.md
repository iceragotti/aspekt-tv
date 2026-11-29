# ASPEKT NEXT – Phase 6.9: Controlled Staging Readiness & First Device Builds

**Decision: NO-GO – 2026-11-29.** No EAS build or distribution was triggered.

## Evidence actually checked
- GitHub Actions [isolated Supabase video integration #72](https://github.com/iceragotti/aspekt-tv/actions/runs/46211346873/attempts/1): `supabase-storage` **success** at commit `fb1c034014ebf59011e4741cf1f15b3ecdd9f26a`. Both the video integration stage and the reset/replay of eleven video/trust/beta SQL migrations with actual disposable local Auth, Storage, RLS and revocation tests completed. The older chat/social schema baseline was not included.
- GitHub Quality #181 was displayed by the owner as green at `b72b2d583ea96c51daf50c43f76de0882dde4711`. The new Phase 6.9 commits require their **own** check results; different SHAs must not be described as one combined release proof.
- Previous screenshots show that `ASPEKT-NEXT-STAGING` and `aspekt-tv` have distinct project references and a staging HTTPS API endpoint, but live ownership, access policy, secret separation, and current remote deployed migration state were **not** independently verified.
- Public signups appeared disabled in staging, with email verification on. Supabase Auth redirect configuration remained unapproved at the previously observed `http://localhost:3000`; no new redirect allowlist changes are authorized.

## Android/iOS identity and EAS configuration
- `app.json` retains the **reserved** `aspekt-next-beta` scheme. No reviewed iOS `bundleIdentifier`, Android `package`, or separate Expo EAS project UUID is bound yet.
- `eas.json` has internal-only `development` and `beta-preview` profiles, Android APK and iOS real-device intent, with `aspekt-next-*` channels.
- Both `EXPO_PUBLIC_VIDEO_STAGING` and `EXPO_PUBLIC_TRUST_STAGING` remain `false`; the code-reviewed HTTPS allowlist in `src/lib/videoStagingGate.ts` is empty.
- **Do not apply candidate beta application IDs directly** until production Android/iOS IDs, publisher account ownership, EAS project identity, Apple signing and provisioning rights, device UDID registration, and rollback plan are independently confirmed. A syntactically valid identifier is *not* proof of ownership.
- There are **no** signed Android APKs, iOS IPA installations, approved tester invitations, or distribution URLs as a result of this phase.

## New development-only offline checks
- `scripts/check-beta-device-preflight-69.mjs` validates a **nonsecret, private, locally held** staging plan against the existing application and EAS configuration. It verifies distinct Supabase refs, exact HTTPS project URL, separate beta/production app identifiers, matching Quality and Storage commit SHAs, unbound EAS identity, internal-only profiles, disabled staging, and empty approved-origin allowlist.
- `scripts/test-beta-device-preflight-69.mjs` supplies **fictional data only** and checks negative cases: production ID collisions, mismatched CI SHAs, HTTP staging URL, committed service-role secret, unintended public distribution, enabling hosted staging too early, and premature binding of beta app IDs/EAS identity.
- `.github/workflows/quality.yml` invokes these offline tests on the development branch. **Pass/fail is pending on the final exact commit**.

## Operator procedure (NO deployment)
1. Verify the live staging project reference and separately verify the current production project reference with a second authorized reviewer. Never paste database credentials or service-role keys in chat, GitHub, or mobile environment variables.
2. Copy `docs/BETA-STAGING-68.example.json` to a private nonsecret file outside the repo. Record reviewed project refs, exact HTTPS origin, verified beta and production app identifiers, independently verified EAS project UUID, approved reviewer, and matching **current** CI evidence SHAs.
3. Execute locally: `node scripts/check-beta-device-preflight-69.mjs /absolute/path/to/private-nonsecret-plan.json`. A PASS validates *only the shape and internal consistency*, not external ownership or permission to build.
4. Review all server-side staging migrations/RLS/Storage/Auth URLs and signed-link handling; obtain separate written authorization for each remote staging action. Do not assume local CI policies exist in hosted Staging.
5. After independent hosting security approval, prepare signed internal APK/iOS device builds through a **separate** explicit build authorization. No public Play Store or App Store release is in scope.

## Go/No-Go
**NO-GO** until independent staging security review, current exact-SHA CI proofs, verified native identities, Expo EAS account ownership, signing/provisioning, controlled Auth redirect and invite flow, and physical iOS/Android testing are documented. Neither `main` nor the production or hosted staging database was accessed or modified by the Phase 6.9 code changes.
