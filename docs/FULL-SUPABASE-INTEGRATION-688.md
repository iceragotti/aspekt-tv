# ASPEKT NEXT Phase 6.8.8 — Full Supabase Isolation & Integration Testing

**Decision: NO-GO until verified test evidence and independent release approval.**
**Scope: `aspekt-next` only.** No remote migrations, Supabase staging updates,
production contact, Auth redirects, tester emails or deployments are authorized.

## Design: disposable local Supabase only

`.github/workflows/video-storage-integration.yml` is restricted to the development
branch and runs temporary Supabase Auth, Postgres, Storage and the locally served
`video-playback` Edge Function. Keys come exclusively from ephemeral
`supabase status -o env`; all integration clients reject any URL other than
`http://localhost:54321` or `http://127.0.0.1:54321`.

**Stage A:** Start a disposable local instance using the original first ten
migrations and execute `scripts/test-video-storage.mjs`. This preserves the
existing positive video quarantine, FFmpeg, review, publication and recall
integration assertions before the new onboarding lockdown deliberately revokes
formerly allowed RPC calls.

**Stage B:** Copy the **eleven ordered video/trust/onboarding SQL files** from `supabase/migrations/` into the same
throwaway project's migration folder, then run `supabase db reset --local`.
This wipes only the temporary local CI instance and creates the complete **video/trust/beta subsystem** schema including `20261128190000_beta_onboarding_gate.sql`.
After reset, run `scripts/test-beta-onboarding-integration.mjs`.
This standalone suite connects only to loopback Supabase Auth/Storage and
loopback Postgres `127.0.0.1:54322` using the standard disposable-local
postgres credentials. The SQL connection is solely for simulating backend
administrator approvals; it MUST NEVER be repointed to a hosted database.
The workflow's `if: always()` cleanup stops Supabase without a backup.

## Negative test matrix (new Stage B)

- Generate isolated dummy Auth users with a temporary local service-role key;
  sign in using the public local anon key and real Supabase-issued JWTs.
- `invited`, `password_set`, and missing-membership users must have
  `beta_is_onboarded=false` and cannot insert drafts, create channels,
  perform the privileged quarantine upload RPC, read gated data, upload to
  private Storage or reach private/library/catalog/search RPC endpoints.
- Anonymous clients cannot invoke closed catalog/search RPCs.
- Both private and processed Storage buckets must report `public=false`.
- An approved dummy account can insert/read its own draft and upload only
  to its own private Storage path; other accounts must not read it.
- A revoked owner is denied draft reads, object downloads and signing a
  fresh private playback URL **even using the old Auth session**.
- Client access to beta approval metadata is denied. Server approval is
  simulated only via loopback Postgres, never via an exposed client RPC.

## Important limitations

- The Stage B suite validates actual Auth sessions, RLS and Storage API behavior,
  but does **not** send invitation emails, verify real invitation OTP delivery,
  confirm remote HTTPS, test iOS/Android link handlers, or test live provider
  and password-recovery flows.
- Stage A's video publication workflow runs **before** the new lockdown;
  Stage B asserts the lockdown state but deliberately does not publish a
  video while its privileged RPCs are revoked. The later reopening of
  content and creator APIs needs its own independently reviewed design.
- Existing signed URLs may remain valid after authorization revocation until
  expiration. Test those residual capabilities and playback caching in a
  separate authorized stage.
- The integration script's local admin SQL connection uses the disposable
  Supabase CLI default port/password. A custom CLI config can change those
  values and must not be used without reviewing these safeguards.
- Automated CI passing is **not** independent security certification nor
  permission to distribute a beta.

## CI finding — isolated storage run #66 (failure)

- GitHub run: https://github.com/iceragotti/aspekt-tv/actions/runs/46189453335/attempts/1
- Commit: `0f604574bac2317050d063b55e3ae90c52dba5cb`.
- The `supabase-storage` job failed at **Run actual Supabase API isolation, validation and review tests** after repeated Edge readiness requests; the test expected HTTP 400 for `?id=invalid` but did not observe it within 40 attempts. The workflow exited with code 1. **Stage A assertions did not execute**, and the full-migration Stage B job step was **skipped**. The log did not record the returned HTTP status, so the precise root cause is **not independently proven**.
- Probable issue: the local Supabase CLI Edge runtime uses its internal gateway URL `http://kong:8000`, which the earlier strictly loopback-only enablement gate would not recognize. The development fix accepts only that exact gateway plus explicit `ASPEKT_DISPOSABLE_LOCAL_CI=true` and the pre-existing `VIDEO_PUBLIC_DELIVERY_ENABLED=true` switch. Host HTTPS URLs remain blocked.
- CI now records the last readiness response status on failure, without dumping credentials. Static audit checks the revised exact local-gateway restrictions.
- **Fix remains unverified** until the new commit's isolated Storage workflow has completed successfully, including both stages. No change was made to hosted Supabase or production.

## CI finding — run #70 and corrected migration scope

- Actual [run #70](https://github.com/iceragotti/aspekt-tv/actions/runs/46191569361/attempts/1) failed at the **second, fresh reset stage**. Stage A (`Run actual Supabase API isolation, validation and review tests`) succeeded, including the local Edge readiness check.
- The reset attempted to apply `20261124_social_chat_mvp.sql` and failed with PostgreSQL `42P01`: `relation "public.profiles" does not exist`. The social/chat migration references a pre-existing application baseline (`profiles`, `messages`, `blocked_users`) that is NOT defined in the isolated video/trust test schema. This is a verified migration dependency, **not** evidence that beta RLS tests ran or failed.
- **Correction:** Stage B now copies and resets exactly the eleven ordered video/trust/onboarding SQL migrations. The legacy social/chat files are intentionally excluded and remain unchanged. The stage is now a **full video/trust/beta subsystem migration test**, *not* a full-app migration rebuild.
- **Residual risk:** A complete, reproducible migration baseline for social/chat application tables is not part of this test. A genuine full-app clean-room migration remains blocked until its original schema baseline is identified and versioned. This limitation must not be described as fully resolved.
- The beta-onboarding HTTP/Auth/Storage negative tests still require a successful new GitHub run at the exact final commit. Current release status: **NO-GO**.

## CI evidence and GO/NO-GO

For the **exact final commit**, inspect the Quality app/trust/media run and
the separate isolated video integration `supabase-storage` run. Check
the per-step logs for both Stage A and Stage B. Do not infer results from
previous green commits. If either fails, record the precise error and
remain **NO-GO**. No CI result is asserted by this document at creation.

**Release decision: NO-GO**. Separate written owner/security approval is
required before connecting or migrating the independently created hosted
`ASPEKT-NEXT-STAGING` project, changing allowed Auth redirect URLs,
inviting real testers, generating signed beta builds, or deploying any server.
