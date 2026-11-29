# ASPEKT NEXT — Phase 6.9.2: Expo Account Verification & Beta Registration (PREPARATION ONLY)

**Decision: NO-GO — 2026-11-29.** This document is not permission to register, link, sign, distribute, deploy or publish anything.

## Evidence inspected (read-only)
- `aspekt-next/app.json`: Expo name `ASPEKT.TV`, slug `aspekt-tv`, beta-only URI scheme `aspekt-next-beta`, **no** `expo.owner`, `expo.extra.eas.projectId`, `expo.ios.bundleIdentifier` or `expo.android.package`.
- `aspekt-next/eas.json`: `development` and `beta-preview` are both `distribution: internal`, have separate development/beta update channels, and their `EXPO_PUBLIC_VIDEO_STAGING` and `EXPO_PUBLIC_TRUST_STAGING` flags remain `false`; Android preview requests APK, iOS preview targets real devices.
- Prior Phase 6.9.1 audit found that `main/app.json` has no registered native IDs and no `main/eas.json`. Therefore production IDs and Apple/Google ownership **cannot be established by repository inspection alone**.
- Prior GitHub Quality run #189 at `16dc51909dc5b55eb966c8ad1b9665c8d20d512b` was documented as green in the user-supplied screenshot. Earlier isolated Supabase integration #72 was green for its historical commit. Neither certifies live EAS ownership or hosted HTTPS staging.
- There is **no** read-only authenticated Expo dashboard/account evidence supplied for this phase; no EAS project has been created or linked.

## Operator: verify before you create anything
1. Open `https://expo.dev/` and sign into the Expo account expected to own ASPEKT NEXT. Verify the displayed account/organization identity and existing Projects list. Record *non-secret* project names and owners for review. Do not click `Create project`, `New project`, `eas init`, `eas project:init`, or `eas build` during this phase.
2. For any existing ASPEKT project, inspect project Settings and read the project UUID, owner organization and app slug. Never copy any API access token, Expo login credentials, signing keys, certificates, or Apple team secrets into a chat or repository.
3. Independently inventory actual **production** iOS bundle ID from Apple Developer/App Store Connect and Android application ID from Google Play / production ownership records. The absence of IDs in GitHub does *not* mean they are unused.
4. Propose **unregistered** beta identifiers in a private nonsecret review plan only: `[organization's verified reverse-DNS namespace].aspekt.nextbeta` separately for `iosBundleIdentifier` and `androidApplicationId`. Check both against verified production IDs, existing projects, ownership, and applicable store/developer account rules. Do **not** invent or bind unverified IDs.
5. Keep `app.json`, `eas.json`, staging allowlist, credentials, Auth redirects and database untouched pending further explicit registration/linking/build approval. A separate EAS UUID and app IDs will be applied to `aspekt-next` only **after** account-owner authorization.
6. The private nonsecret `docs/BETA-STAGING-68.example.json` template, together with `scripts/check-beta-device-preflight-69.mjs`, documents the required identities and rejects obvious collisions/mismatches. Passing this local shape check is NOT authorization.

## Go/No-Go
**NO-GO** for Expo project registration, EAS project binding, native bundle/package binding, signing, builds, external redirects, tester invitations and staging operations. Await: authenticated read-only Expo account/project inventory, production Apple/Google native ID inventory, external ownership review, isolated beta identity proposal, independent staging security review, matching CI on the eventual target commit and separate explicit authorization for each mutating step.

Official Expo references:
- https://docs.expo.dev/eas/cli/
- https://docs.expo.dev/tutorial/eas/configure-development-build/
- https://docs.expo.dev/build/internal-distribution/

**Change scope:** This documentation-only commit affects `aspekt-next` exclusively. No production, `main`, hosted staging, Expo organization/project, App Store/Play Console, build, deployment or tester-distribution changes were made.
