# ASPEKT NEXT Phase 6.9.1 — Native App Identity & EAS Project Isolation

**Date: 2026-11-29. Outcome: NO-GO.** Development code only, on `aspekt-next`.

## Evidence reviewed
1. `main/app.json`: no `ios.bundleIdentifier`, no `android.package`, no Expo `extra.eas.projectId`, and no owner. There is no `main/eas.json` in this repository. **Production native identifiers cannot be inferred from the source tree.** They might already exist in external Apple/Google/Expo accounts. Do not assume an identifier is available merely because it is absent in Git.
2. `aspekt-next/app.json`: same absent native identifiers and EAS project UUID; dedicated deep-link scheme `aspekt-next-beta` is already configured.
3. `aspekt-next/eas.json`: development and beta-preview have `distribution: internal`, isolated update channels, disabled staging flags, Android beta APK, iOS nonsimulator profile. No store submission profile is present.
4. The prior owner's staging and production Supabase dashboard project IDs were different; this demonstrates distinct project references in screenshots, not independently verified remote isolation, signing rights, or live permissions.
5. Previous evidence: GitHub Quality #186 displayed green on commit `eab9b2995362fdfbcb57e080dc5cd907d427d928`; local disposable Supabase integration #72 succeeded on `fb1c034014ebf59011e4741cf1f15b3ecdd9f26a`. They are **not evidence of the new Phase 6.9.1 commit** and no hosted staging security test was executed.

## Phase 6.9.1 changes
- Added `scripts/test-native-identity-isolation-691.mjs` and wired it to the `app` Quality CI job for development-branch pushes.
- Negative tests fail if anyone binds unreviewed iOS/Android native IDs, Expo owner or EAS project UUID, changes isolated update channels, enables staging, creates production/public submission profile, or injects backend keys into EAS profile configuration.
- Both existing internal EAS profiles are unchanged. They describe possible internal packages; **they do not indicate that an Android APK, an iOS IPA, or a separate Expo EAS project has been created**.
- The `docs/BETA-STAGING-68.example.json` example retains blank identity fields. The earlier offline `scripts/check-beta-device-preflight-69.mjs` can validate private, nonsecret identity proposals, but it is not a release authorization.

## Human verification and staged approval gates (future only)
1. An authorized owner checks Apple Developer **Identifiers** (actual iOS production bundle ID and beta availability), Google Play Console/app inventory (production Android application ID and beta availability), and any already-registered Expo/EAS projects. Do not share account credentials or signing certificates.
2. Propose a beta-only iOS bundle identifier and Android package identifier in a **private nonsecret review file**, distinct from confirmed production identifiers, with written approval from the responsible owners.
3. Verify or create a separately owned and isolated Expo EAS project **only with explicit authorization for that specific external action**. Confirm its project UUID, organization, permissions, update channels, and signing/provisioning boundary. Do not reuse production keys, EAS credentials or profile.
4. Review Apple provisioning/test-device eligibility, Android signing keys and internal APK/IPA installation plan; approve controlled signing as a separate step. Verify that no public store submission is configured.
5. Independent hosted Supabase HTTPS staging identity, secret boundaries, migrations, Auth callback allowlists, RLS/Storage, and cross-account tests remain pending. The native beta must not be pointed at hosted staging before independent server-side approval.
6. Before any device build, review matching **current** Quality and isolated Storage CI SHAs, complete the offline preflight and obtain written approval for build generation and install distribution.

## Go/No-Go
**NO-GO:** Production/native app identifiers and ownership are unverified; EAS UUID and signing/provisioning are not set; HTTPS staging is not independently certified; no physical device testing or distribution authorization exists.

**No changes** to `main`, production database, hosted Supabase staging, Auth redirect configuration, Apple/Google/Expo accounts; no EAS builds, signing, deployments or tester invitations were initiated in this phase.
