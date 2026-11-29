// Phase 6.9: offline, non-mutating guard before an operator sets native IDs.
// It is NOT a signing, build or staging security approval.
import {readFileSync} from 'node:fs';
import {inspectStagingPlan} from './check-beta-staging-plan.mjs';

export function inspectDevicePreparation(plan, app, eas, allowedOrigins) {
  const failures=inspectStagingPlan(plan);
  if(app?.expo?.scheme!=='aspekt-next-beta')failures.push('Dedicated beta URL scheme missing');
  if(app?.expo?.extra?.eas?.projectId)failures.push('EAS project already bound before owner approval');
  if(app?.expo?.ios?.bundleIdentifier || app?.expo?.android?.package)
    failures.push('Native app IDs were applied before release authorization');
  for(const name of ['development','beta-preview']){
    const p=eas?.build?.[name];
    if(!p || p.distribution!=='internal')failures.push(name+' must remain internal');
    if(p?.channel!==('aspekt-next-'+(name==='development'?'development':'beta')))
      failures.push(name+' has an unexpected update channel');
    if(p?.env?.EXPO_PUBLIC_VIDEO_STAGING!=='false' ||
       p?.env?.EXPO_PUBLIC_TRUST_STAGING!=='false')
      failures.push(name+' must remain fail-closed');
    if(p?.env?.EXPO_PUBLIC_SUPABASE_URL || p?.env?.EXPO_PUBLIC_SUPABASE_ANON_KEY)
      failures.push(name+' must not commit backend configuration');
  }
  if(eas?.build?.['beta-preview']?.android?.buildType!=='apk')
    failures.push('Android internal beta must remain APK');
  if(eas?.build?.['beta-preview']?.ios?.simulator!==false)
    failures.push('iOS internal beta must target real devices');
  if(!Array.isArray(allowedOrigins)||allowedOrigins.length)
    failures.push('Hosted staging origin allowlist must stay empty before approval');
  if(plan?.iosBundleIdentifier===plan?.androidApplicationId) {
    // Identical IDs across different OS platforms are technically possible,
    // but require a conscious review rather than being treated as a mistake.
    // No automatic error here.
  }
  return failures;
}

const invoked=process.argv[1] && new URL(import.meta.url).pathname===process.argv[1];
if(invoked){
  if(process.argv.length!==3){console.error('Usage: node scripts/check-beta-device-preflight-69.mjs PRIVATE_NONSECRET_PLAN.json');process.exitCode=2;}
  else{
    try{
      const plan=JSON.parse(readFileSync(process.argv[2],'utf8'));
      const app=JSON.parse(readFileSync('app.json','utf8'));
      const eas=JSON.parse(readFileSync('eas.json','utf8'));
      const gate=readFileSync('src/lib/videoStagingGate.ts','utf8');
      const empty=/APPROVED_VIDEO_STAGING_ORIGINS:\s*readonly string\[\]\s*=\s*\[\s*\]/.test(gate);
      const issues=inspectDevicePreparation(plan,app,eas,empty?[]:['not reviewed']);
      if(issues.length){for(const x of issues)console.error('BLOCKED: '+x);process.exitCode=1;}
      else console.log('PASS: nonsecret identity proposal is internally consistent and build remains disabled. NOT a GO or build approval.');
      console.log('No GitHub, EAS, Supabase or production connection was made.');
    }catch(e){console.error('BLOCKED: could not validate private nonsecret proposal: '+e.message);process.exitCode=1;}
  }
}
