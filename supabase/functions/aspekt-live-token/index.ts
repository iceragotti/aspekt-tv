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
// The local browser uses loopback. The disposable Edge container can only
// reach the same server through its private Docker bridge.
const control = Deno.env.get('ASPEKT_LOCAL_LIVEKIT_CONTROL_URL') ?? 'http://127.0.0.1:7880';
const controlIsLocal = /^http:\/\/(?:127\.0\.0\.1|10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|192\.168(?:\.\d{1,3}){2}):7880$/.test(control);
const userId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const hand = 'aspekt.hand';
const encoder = new TextEncoder();
const encode = (buffer: Uint8Array) =>
  btoa(String.fromCharCode(...buffer)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

async function sign(claims: object, ttl: number) {
  const now = Math.floor(Date.now() / 1000);
  const signed = encode(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
    + '.' + encode(encoder.encode(JSON.stringify({ iss: 'devkey', nbf: now, exp: now + ttl, ...claims })));
  // LiveKit's built-in development key, exclusively for this local rehearsal.
  const key = await crypto.subtle.importKey('raw', encoder.encode('secret'),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return signed + '.' + encode(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(signed))));
}

function controlRequest(method: 'GetParticipant' | 'UpdateParticipant', admin: string, body: object) {
  return fetch(control + '/twirp/livekit.RoomService/' + method, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + admin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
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
    const staff = await db.rpc('trust_is_staff');
    const moderator = !staff.error && staff.data === true;
    const raw = await request.text();
    let command;
    try {
      command = raw ? JSON.parse(raw) : { action: 'join' };
    } catch {
      return new Response(null, { status: 400, headers });
    }
    const action = command?.action;
    if (action === 'join') {
      const profile = await db.from('identity_profiles').select('display_name').eq('owner_id', user.id).maybeSingle();
      const viewer = await sign({
        sub: user.id,
        name: profile.data?.display_name || 'ASPEKT Gast',
        video: { room, roomJoin: true, canSubscribe: true, canPublish: false, canPublishData: false, canUpdateOwnMetadata: true },
      }, 300);
      return new Response(JSON.stringify({ url, token: viewer, moderator }), { headers });
    }
    if (action !== 'invite' && action !== 'revoke') return new Response(null, { status: 400, headers });
    if (!moderator) return new Response(null, { status: 403, headers });
    const identity = command.identity;
    if (typeof identity !== 'string' || !userId.test(identity) || identity === user.id) {
      return new Response(null, { status: 400, headers });
    }
    if (!controlIsLocal) return new Response(null, { status: 503, headers });
    if (action === 'invite') {
      const visible = await db.rpc('identity_profile_visible', { p_owner: identity });
      if (visible.error || visible.data !== true) return new Response(null, { status: 403, headers });
    }
    const admin = await sign({ sub: 'aspekt-local-moderation', video: { roomAdmin: true, room } }, 30);
    if (action === 'invite') {
      const requested = await controlRequest('GetParticipant', admin, { room, identity });
      if (!requested.ok) return new Response(null, { status: 409, headers });
      const participant = await requested.json();
      if (participant.attributes?.[hand] !== 'raised') return new Response(null, { status: 409, headers });
    }
    const canPublish = action === 'invite';
    const result = await controlRequest('UpdateParticipant', admin, {
      room, identity,
      attributes: { [hand]: '' },
      permission: {
        canSubscribe: true, canPublish, canPublishData: false, canUpdateMetadata: true,
        canPublishSources: canPublish ? ['MICROPHONE'] : [],
      },
    });
    return result.ok ? new Response('{ok:true}', { headers }) : new Response(null, { status: 409, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
});
