# ASPEKT NEXT — Phase 6.9.3: Expo beta registration evidence (NO BUILD GO)

Recorded 2026-11-30 from user-supplied authenticated dashboard screenshots and subsequent GitHub read-only API inspection.

## Confirmed Expo registration
- Organization owner: `aspekttv` (ASPEKT.TV)
- Expo project display name: `ASPEKT.TV Beta`
- Expo project slug: `aspekt-tv-beta`
- Expo project UUID: `20dd1f2b-c089-4fda-b5b8-df568e9c6ca7`
- The Expo project is associated with GitHub repository `iceragotti/aspekt-tv`; base directory shown as `/`.
- User demonstrated 2FA enabled with an authenticator. Recovery codes were visibly exposed in earlier screenshots; user was advised to regenerate and securely save the replacement codes. Do not store or reproduce codes.
- The project dashboard showed no builds or submissions at the time of the screenshots; Expo Workflows were unconfigured.
- Unauthenticated access to internal distribution build URLs was toggled off in project settings.
- User states ASPEKT.TV has **never been released in an app store**. This is a user declaration, not a verified Apple Developer/Google Play ownership or native ID inventory.

## GitHub main protection evidence
- GitHub API: repository ruleset `28391633` named `ASPEKT.TV`, enforcement `active`, target exactly `refs/heads/main`, no bypass actors.
- Rules: deletion and force-push prevention; pull request required with 0 approving reviews; required `app`, `trust`, `media` checks sourced from GitHub Actions (integration ID 15368).
- This ruleset does not target `aspekt-next`. Effective enforcement may depend on repository plan; no destructive probe was run.
- `main` and `aspekt-next` commits were inspected read-only; no production branch modification was undertaken.

## Binding readiness and remaining blocks
- `aspekt-next/app.json` still has Expo slug `aspekt-tv` and scheme `aspekt-next-beta`; no Expo owner, `extra.eas.projectId`, Android package or iOS bundle identifier is configured yet.
- The registered remote project slug is `aspekt-tv-beta`; these are **not yet linked**, even though the Expo dashboard has GitHub repository access.
- Existing tests `scripts/test-beta-build-config.mjs`, `scripts/test-native-identity-isolation-691.mjs` and `scripts/check-beta-device-preflight-69.mjs` deliberately reject early EAS binding. Updating them requires a reviewed phase transition, not deleting guardrails.
- Before native app identifiers/builds: independently inspect Apple/Google ownership and IDs, select distinct beta reverse-DNS IDs, perform staging/security review, update guards to allow only the verified beta owner/project, run quality checks and grant separate approval for EAS registration, native signing and builds.
- No `eas init`, `eas build`, Expo Workflows, signing, OTA deployment, Supabase migration, hosted staging or store submission was executed by this phase.

**Decision: PARTIAL GO for evidence recording only; NO-GO for modifying Expo/native identities, linking app config, builds, distributing to testers or production operations.**
