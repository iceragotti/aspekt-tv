// eslint-disable-next-line import/no-unresolved -- Supabase Edge resolves npm: specifiers in Deno.
import { createClient } from 'npm:@supabase/supabase-js@2';

const base = Deno.env.get('SUPABASE_URL') ?? '';
const local = /^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/.test(base)
  || base === 'http://kong:8000';
const enabled = local && Deno.env.get('ASPEKT_DISPOSABLE_LOCAL_CI') === 'true'
  && Deno.env.get('ASPEKT_LOCAL_LIVEKIT_ENABLED') === 'true';
const publicKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const room = 'aspekt-beta-rehearsal';
const url = 'ws://127.0.0.1:7880';
const encoder = new TextEncoder();
const encode = (buffer: Uint8Array) =>
  btoa(String.fromCharCode(...buffer)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

async function viewerToken(identity: string) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'devkey',
    sub: identity,
    nbf: now,
    exp: now + 300,
    video: {
      room, roomJoin: true, canSubscribe: true, canPublish: false, canPublishData: false,
    },
  };
  const signed = encode(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
    + '.' + encode(encoder.encode(JSON.stringify(claims)));
  // LiveKit's built-in development key, exclusively for this loopback rehearsal.
  const key = await crypto.subtle.importKey('raw', encoder.encode('secret'),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return signed + '.' + encode(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(signed))));
}

Deno.serve(async (request: Request) => {
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': 'http://127.0.0.1:4173',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  };
  if (!enabled) return new Response(null, { status: 404, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers });
  const authorization = request.headers.get('authorization') ?? '';
  const token = /^Bearer (\S+)$/.exec(authorization)?.[1];
  if (!token || !publicKey) return new Response(null, { status: 401, headers });

  try {
    const db = createClient(base, publicKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user) return new Response(null, { status: 401, headers });
    const gate = await db.rpc('beta_is_onboarded');
    if (gate.error || gate.data !== true) return new Response(null, { status: 403, headers });
    return new Response(JSON.stringify({ url, token: await viewerToken(user.id) }), { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
});
