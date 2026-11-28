# ASPEKT NEXT 6.8.1 — Independent HTTPS Staging Setup

**State: PREPARATION / NO-GO.** No project was created, no remote migration or deployment was executed, and no physical device build was produced. Work stays on `aspekt-next`.

## 1. Create the separate project (owner action, not automated)

1. In the Supabase dashboard, **create a NEW project** named clearly as a development/beta staging environment. Do not select the existing ASPEKT.TV project for any destructive or migration action. Review organization, region, billing, ownership and expected cost before creating.
2. In the staging project's settings, record the **nonsecret** staging project reference and HTTPS API URL, which normally looks like `https://<staging-project-ref>.supabase.co`. Compare the project reference against production with an authorized reviewer. They MUST differ.
3. Keep staging's **publishable/anon** client key in an access-controlled beta build environment only. Keep service-role and database credentials in separate server-side secret storage. **Never commit them, paste them into chat or place them in `EXPO_PUBLIC_*`.**
4. Configure staging Auth to use **dummy accounts only**, with verified redirect URLs and restricted beta invites. Disable any unneeded public sign-up mechanisms.
5. Before any migrations, independently review SQL and deployment targets; have a second reviewer verify the selected staging project reference. No `supabase link`, `db push`, `functions deploy` or remote commands are authorized in this phase.

## 2. Security acceptance checklist

- Separate project reference, database, users, storage, Edge Functions and server-worker identity from production.
- TLS/HTTPS certificate and HTTPS API origin verified; no wildcard, IP-based, HTTP or production origin in the app's allowlist.
- Both `aspekt-video-private` and `aspekt-video-processed` buckets must be **private**, with owner-appropriate RLS, no anonymous upload, no cross-user overwrite and no public signed-link minting before release.
- Enforce 20 MiB and MP4/WebM restrictions on the **server/storage**, not only in JavaScript. Reject malformed bytes and unauthorized paths.
- Explicit quarantine + moderation required before publication; review signed-link expiry/withdrawal semantics, rate limits, retention and cleanup of interrupted/orphan uploads.
- Protect all worker/service-role keys and logs. Never reuse production key material or real user accounts. Define staging-only rollback.
- Review migration order, SQL policies, and Edge Function access control against the isolated disposable CI setup **before** any authorized remote deployment.
- Confirm privacy/consent of invited testers, access controls, breach response contact and deletion process.

## 3. Offline identity and CI preflight

Copy `docs/BETA-STAGING-68.example.json` to a **private nonsecret** JSON document outside the repository. Enter staging and production *project references only*, dedicated beta app IDs, EAS project ID, human reviewer ID and exact target/Quality/Storage commit SHAs. Do **not** populate with credentials.

```sh
node scripts/check-beta-staging-plan.mjs /private/path/to/nonsecret-staging-plan.json
```

The checker verifies formatting, distinct identities, exact HTTPS staging-project origin, and same-SHA CI entries. It **does not authenticate project ownership, read CI status, or permit a deployment**. The new GitHub Quality run also tests this checker using fabricated identifiers.

## 4. Internal iOS / Android build prerequisites

- A **separate** Expo/EAS project, dedicated beta iOS bundle identifier and Android application ID, with signing/provisioning reviewed by the owner. The current `app.json` does not specify these.
- Internal Android `beta-preview` targets APK, and iOS targets real devices. Apple signing, device registration or approved internal distribution must be configured by an authorized owner.
- Until staging has been independently verified, both `EXPO_PUBLIC_VIDEO_STAGING` and `EXPO_PUBLIC_TRUST_STAGING` remain `false`, and `APPROVED_VIDEO_STAGING_ORIGINS` stays empty.
- A beta binary built while these flags are false is **not** a functional remote video-upload test build; explicitly reviewed changes are needed later.

## 5. Mandatory CI evidence

After this document and the workflow-trigger change land together, inspect GitHub Actions **ASPEKT NEXT quality** (`app`, `trust`, `media`) and **Isolated Supabase video integration** (`supabase-storage`). The pass/fail results must refer to the **same exact latest commit**; a green Vercel status or a prior successful test is insufficient.

This is only the local/disposable CI baseline. Hosted staging, upload RLS, Android and iOS physical-device tests need further independent evidence before changing the current **NO-GO** decision.

## Phase 6.8.3 – Native auth redirect preflight (NOT ACTIVATED)

- Examined the `aspekt-next` Expo app and its Supabase client. Before this change, `app.json` did **not** specify `expo.scheme`; the tested Video Center has password-based sign-in and a sign-up button, but no implemented native email-confirmation deep-link callback handler.
- The beta-only scheme is now reserved in `app.json`: `aspekt-next-beta`. A future callback URI could be `aspekt-next-beta://auth/callback`, but **this is NOT yet a working callback** and must not be entered as an allowed Supabase redirect until a listener, callback parsing, PKCE/session handling and device testing are implemented and reviewed.
- The staging Supabase Auth URL settings observed in the dashboard remain at default `http://localhost:3000`, with no allowed Redirect URLs. Do **not** replace the Site URL with a custom URI or a production domain just to make this screen look finished.
- Closed sign-ups were disabled in the staging project's Auth settings by the owner. New test users should be invited through an approved, controlled method; regular client `signUp` will be rejected while closed sign-ups are off. Before inviting users, plan how confirmation and recovery links reach a reviewed HTTPS test page or a verified deep link.
- Use *exact*, limited test URLs only when they actually exist and are tested. No wildcard redirects, production origins, or live migration/deployment during this phase.
- A dedicated native application ID and EAS signing/provisioning are still prerequisites. An Expo scheme on its own does not prove that a physical device will open auth callbacks.
## Phase 6.8.4 — Native PKCE auth callback implementation (not activated)

- Only `aspekt-next` was changed. `app.json` already reserves the beta scheme `aspekt-next-beta`; the new callback parser accepts only `aspekt-next-beta://auth/callback?code=<opaque-code>` without fragments, embedded tokens, other hosts/paths or extra query keys.
- The app now listens for native cold-start/foreground link events through `NativeAuthCallbackBridge`. It uses `supabase.auth.exchangeCodeForSession(code)` with Supabase `flowType: 'pkce'` and the existing native secure session storage. It does not log auth codes or tokens, and its messages contain no credential material.
- Code exchange is blocked unless the existing staging video gate is enabled for an independently approved Supabase origin. This gate is currently closed for hosted staging. Duplicate or concurrent callbacks are blocked per running app instance; the server must separately enforce single-use and PKCE verifier matching.
- The hosted beta video UI hides `Testkonto erstellen` and refuses self-registration. Only disposable loopback Supabase keeps the local test sign-up button. Supabase dashboard new user sign-ups remain disabled for hosted staging.
- `scripts/test-native-auth-callback.mjs` adds mocked parsing/security/replay/error cases to the Quality workflow; CI execution for this change is not yet attested.
- **Not yet supported end-to-end:** a reviewed beta invitation/confirmation initiation flow that generates an on-device matching PKCE verifier, password recovery handling, real device callback opening, isolated staging tables/RLS/migrations and an explicitly approved Auth redirect allowlist.
- Admin-created invitation or recovery links can use token-hash/OTP flows and may not contain a client PKCE `code` or matching code verifier. Do not claim that the new PKCE callback handles these links until their format and the correct verified onboarding flow are implemented and independently tested.
- **Keep Supabase Auth URL Configuration unchanged.** Do not add the candidate `aspekt-next-beta://auth/callback` or change the Site URL yet. Do not deploy, sign EAS binaries or connect production.
## 6. Release and rollback authority

An authorized owner must explicitly approve the specific staging project, domain, exact beta build identities, signing, non-production data handling and a rollback plan. Until then: **no remote migrations, no hosted deployment, no EAS build/update/submit, no TestFlight distribution, no store release**. Never merge to `main` as part of the beta preparation.
