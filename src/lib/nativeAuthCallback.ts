/**
 * Native PKCE callback validation for the isolated ASPEKT NEXT beta only.
 * This module never accepts tokens in a redirect URL.
 */
export const BETA_AUTH_CALLBACK_URL = 'aspekt-next-beta://auth/callback';

export type ParsedNativeAuthCallback =
  | {kind:'code';code:string}
  | {kind:'error'}
  | {kind:'reject'};

export function parseNativeAuthCallback(value: unknown): ParsedNativeAuthCallback {
  if(typeof value !== 'string' || value.length > 4096) return {kind:'reject'};
  try {
    const url = new URL(value);
    if(url.protocol !== 'aspekt-next-beta:' || url.hostname !== 'auth' ||
      url.pathname !== '/callback' || url.port || url.username || url.password ||
      value.includes('#') || !value.startsWith(BETA_AUTH_CALLBACK_URL+'?')) return {kind:'reject'};
    const query = url.searchParams;
    if(query.has('access_token') || query.has('refresh_token') ||
      query.has('token_hash') || query.has('token') || query.has('provider_token')) return {kind:'reject'};
    const keys = [...query.keys()];
    if(keys.length === 1 && keys[0] === 'code') {
      const values = query.getAll('code');
      const code = values[0];
      if(values.length === 1 && /^[a-zA-Z0-9._~-]{8,2048}$/.test(code)) return {kind:'code',code};
    }
    if(keys.length >= 1 && keys.every(k=>['error','error_code','error_description'].includes(k)) &&
      query.has('error') && keys.every(k=>query.getAll(k).length === 1) &&
      Boolean(query.get('error')?.trim())) return {kind:'error'};
  } catch {}
  return {kind:'reject'};
}

export type ExchangeCode = (code:string)=>Promise<{error:unknown|null}>;

/**
 * Only one code exchange at a time. Duplicate events cannot exchange twice;
 * expired or invalid codes stay rejected. A new link requires a new PKCE flow.
 */
export function createNativeAuthCallbackHandler(
  exchange:ExchangeCode, isStagingApproved:()=>boolean,
  report:(outcome:'success'|'error'|'blocked')=>void
){
  let busy=false;
  const used=new Set<string>();
  return async (incoming:unknown):Promise<void>=>{
    const parsed=parseNativeAuthCallback(incoming);
    if(parsed.kind==='reject')return;
    if(!isStagingApproved()){report('blocked');return;}
    if(parsed.kind==='error'){report('error');return;}
    if(busy || used.has(parsed.code)){report('blocked');return;}
    busy=true;
    used.add(parsed.code);
    try{
      const result=await exchange(parsed.code);
      report(result.error?'error':'success');
    }catch{report('error');}
    finally{busy=false;}
  };
}
