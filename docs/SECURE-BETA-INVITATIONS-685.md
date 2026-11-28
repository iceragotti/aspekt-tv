# ASPEKT NEXT Phase 6.8.5 — Secure Beta Invitations (implementation; NO-GO)

**Scope:** `aspekt-next` only. No production access, remote Supabase migrations,
emails, SMTP setup, Auth redirect changes, EAS builds or deploys are authorized.

## Evidence and actual environment
- Owner created separate `ASPEKT-NEXT-STAGING` project and compared its project ID with existing `aspekt-tv`: the IDs differ (dashboard screenshots). This verifies distinct project identities, **not** complete privilege/RLS isolation.
- Owner turned **Allow new users to sign up** OFF; anonymous sign-in and manual linking remain OFF, email confirmation ON. These observations are not proof of working invitation delivery.
- Staging Auth URL configuration observed: `http://localhost:3000` Site URL, empty redirect list. Keep both unchanged until explicit review.
- A separate hosted video origin is still **blocked** by `APPROVED_VIDEO_STAGING_ORIGINS=[]` and EAS staging flags `false`. The new invite handler shares this fail-closed switch.

## Code implemented
- `src/lib/nativeBetaInvite.ts`: exact beta deep-link route `aspekt-next-beta://auth/invite`; allows ONLY `type=invite` and a 64-hex-character `token_hash`, rejects extra parameters, fragments, URL credentials, arbitrary redirects and bearer tokens.
- `src/lib/NativeAuthCallbackBridge.tsx`: parses native initial/foreground invite URLs, requests user consent to accept, calls `supabase.auth.verifyOtp({token_hash,type:'invite'})` only after consent and a staging gate check, then prompts for a password (12-128 characters without whitespace) and calls `supabase.auth.updateUser({password})`. No tokens/passwords are logged or hardcoded in source; password fields are masked.
- PKCE code callbacks still use a separate `/callback` route and `exchangeCodeForSession`; invite token hashes MUST NOT be submitted to the PKCE exchange function.
- Hosted beta signup is disabled in `VideoCenter` while disposable localhost signup remains available. Client-side hiding is NOT a substitute for a server-side signup restriction.
- `scripts/test-native-beta-invite.mjs` includes invalid URL/type, replay, concurrency, gate, password-boundary cases and is wired into Quality CI. **CI result is pending until a GitHub Actions run for this final commit is reviewed.**

## Email invitation delivery — future owner-approved configuration only
1. An administrator, using **server-side** Supabase Auth Admin / dashboard Users invitation, invites only allowlisted dummy/tester addresses. Never put an admin/service-role key in an Expo client, public build, repository or chat.
2. The **Invite user** email template must be reviewed to use `{{ .TokenHash }}` and precisely route to the app's dedicated invitation callback `aspekt-next-beta://auth/invite?token_hash={{ .TokenHash }}&type=invite`. **This is a *proposed future template*, NOT approved for use yet.** Link must be tested on both physical platforms and with email security scanners; consider a trusted HTTPS intermediate page if required.
3. A native deep-link callback in a real installed and signed beta app must be validated against actual Supabase Auth, including expiry and reused tokens, recipient consent and confirmation, session storage and password recovery.
4. `verifyOtp(type:'invite')` **creates an authenticated session before the password is set**. Until there is a reviewed server-side authorization/onboarding gate that prevents any sensitive application reads/writes before onboarding completion, the invite flow is **not approved for tester use**. The UI's password prompt is not a security boundary.
5. Before allowing any redirect, test short-link / email scanning behavior; confirm mail delivery using a controlled sender, anti-abuse limits and explicit redirect allowlist. Do not send an invitation before the callback and server policies are independently reviewed.
6. Test invalid/expired/replayed token, account substitution, wrong project, uninstalled-app behavior, explicit cancellation, interrupted password setup, app restart, logout, revocation, lost device, and cross-account access on iOS and Android.
7. Enforce closed enrollment and beta authorization **on the server**; do not rely solely on the mobile UI. No users should receive invitations until staging SQL/RLS access has been reviewed and deployed to the **verified staging-only** project with separate explicit approval.

## Go/no-go
**NO-GO.** Code implementation + mocked unit tests do not prove physical-device opening, genuine Auth invite verification, onboarding authorization, TLS configuration, mail delivery, or complete staging isolation. No redirect allowlist or Site URL modifications are authorized.

Official Supabase reference:
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/users
- https://supabase.com/docs/reference/javascript/auth-verifyotp
