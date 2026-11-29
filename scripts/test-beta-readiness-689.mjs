import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(p)=>readFileSync(p,'utf8');
const app=JSON.parse(read('app.json')).expo;
const eas=JSON.parse(read('eas.json'));
const gate=read('src/lib/videoStagingGate.ts');
const privateVideo=read('src/lib/privateVideo.ts');
const authBridge=read('src/lib/NativeAuthCallbackBridge.tsx');
const nativeInvite=read('src/lib/nativeBetaInvite.ts');
const integration=read('.github/workflows/video-storage-integration.yml');

assert.equal(app.scheme,'aspekt-next-beta','Beta deep-link scheme must remain dedicated');
assert.equal(app.ios?.bundleIdentifier,undefined,'Do not claim unreviewed iOS bundle identity');
assert.equal(app.android?.package,undefined,'Do not claim unreviewed Android package identity');
assert.equal(app.extra?.eas?.projectId,undefined,'Do not use an unreviewed EAS project');
for(const name of ['development','beta-preview']) {
  const profile=eas.build?.[name];
  assert.ok(profile,'Missing '+name+' build profile');
  assert.equal(profile.distribution,'internal','Never publish from beta profiles');
  assert.equal(profile.env?.EXPO_PUBLIC_VIDEO_STAGING,'false','Video staging must remain disabled');
  assert.equal(profile.env?.EXPO_PUBLIC_TRUST_STAGING,'false','Trust staging must remain disabled');
  assert.equal(profile.env?.EXPO_PUBLIC_SUPABASE_URL,undefined,'Hosted Supabase URL must not be committed in EAS profile');
  assert.equal(profile.env?.EXPO_PUBLIC_SUPABASE_ANON_KEY,undefined,'Supabase keys must be supplied only through reviewed environment');
}
assert.equal(eas.build['beta-preview'].android?.buildType,'apk');
assert.equal(eas.build['beta-preview'].ios?.simulator,false);
assert.match(gate,/APPROVED_VIDEO_STAGING_ORIGINS:\s*readonly string\[\]\s*=\s*\[\s*\]/,'Hosted origins must remain empty');
assert.match(privateVideo,/EXPO_PUBLIC_VIDEO_STAGING === 'true'/);
assert.match(privateVideo,/isApprovedVideoStagingUrl\(stageUrl\)/);
assert.match(authBridge,/verifyOtp\(\{token_hash:tokenHash,type:'invite'\}\)/);
assert.match(nativeInvite,/BETA_INVITE_CALLBACK_URL = 'aspekt-next-beta:\/\/auth\/invite'/);
assert.match(integration,/supabase db reset --local/,'Only local resets permitted');
assert.match(integration,/refs\/heads\/aspekt-next/);
assert.doesNotMatch(integration,/\bsupabase\s+(?:db\s+push|link|functions\s+deploy)\b/);
const plan=JSON.parse(read('docs/BETA-STAGING-68.example.json'));
for(const key of ['stagingSupabaseProjectRef','productionSupabaseProjectRef','easProjectId','iosBundleIdentifier','androidApplicationId','reviewedBy'])
  assert.equal(plan[key],'','No reviewer identity or mobile credentials may be fabricated');
console.log('PASS: fail-closed offline staging readiness, dedicated beta scheme, internal build profiles, no deployment permissions.');
console.log('NO-GO: hosted Supabase origin, RLS deployment, Auth redirects, iOS/Android identities, signing, device tests and approvals are not verified.');
