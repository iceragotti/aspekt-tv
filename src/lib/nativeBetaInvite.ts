/**
 * ASPEKT NEXT ONLY. Parse an administrator-issued Supabase invite token hash.
 * No access/refresh tokens, arbitrary redirects, or broad OTP types allowed.
 * Do not print full URLs or token hashes in analytics or logs.
 */
export const BETA_INVITE_CALLBACK_URL = 'aspekt-next-beta://auth/invite';
export type BetaInviteLink = { kind: 'invite'; tokenHash: string };
export function parseBetaInviteLink(value: unknown): BetaInviteLink | null {
  if (typeof value !== 'string' || value.length > 4096 ||
      !value.startsWith(BETA_INVITE_CALLBACK_URL+'?') || value.includes('#')) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== 'aspekt-next-beta:' || u.hostname !== 'auth' ||
        u.pathname !== '/invite' || u.username || u.password || u.port) return null;
    const entries = [...u.searchParams.entries()];
    if (entries.length !== 2 ||
      u.searchParams.getAll('token_hash').length !== 1 ||
      u.searchParams.getAll('type').length !== 1 ||
      u.searchParams.get('type') !== 'invite') return null;
    const tokenHash=u.searchParams.get('token_hash')??'';
    // Supabase email TokenHash is a SHA-256 hex digest; do not accept OTPs or URL tokens.
    if (!/^[0-9a-f]{64}$/i.test(tokenHash)) return null;
    return {kind:'invite',tokenHash};
  } catch { return null; }
}

/** Protect duplicate initial/foreground events and repeated confirmation taps. */
export function createBetaInviteVerifier(
  verify:(tokenHash:string)=>Promise<{error:unknown|null}>,
  isAllowed:()=>boolean,
  report:(outcome:'verified'|'failed'|'blocked')=>void
) {
  let inFlight=false;
  const attempted=new Set<string>();
  return async (invite: BetaInviteLink):Promise<void>=>{
    if(!isAllowed() || inFlight || attempted.has(invite.tokenHash)){
      report('blocked');return;
    }
    attempted.add(invite.tokenHash);
    inFlight=true;
    try {
      const result=await verify(invite.tokenHash);
      report(result.error?'failed':'verified');
    } catch { report('failed'); }
    finally { inFlight=false; }
  };
}

/** Invitation acceptance still requires a separately entered account password. */
export function isValidBetaPassword(password:unknown):password is string {
  return typeof password==='string' &&
    password.length>=12 && password.length<=128 &&
    !/\s/.test(password);
}
