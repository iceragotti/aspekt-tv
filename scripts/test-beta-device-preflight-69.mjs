import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectDevicePreparation} from './check-beta-device-preflight-69.mjs';
const app=JSON.parse(readFileSync('app.json','utf8'));
const eas=JSON.parse(readFileSync('eas.json','utf8'));
const example={
 schemaVersion:1,environment:'aspekt-next-beta',
 stagingSupabaseProjectRef:'abcdefghijklmnopqrst',
 productionSupabaseProjectRef:'uvwxyzabcdefghijklmn',
 stagingSupabaseUrl:'https://abcdefghijklmnopqrst.supabase.co',
 easProjectId:'123e4567-e89b-42d3-a456-426614174000',
 iosBundleIdentifier:'at.aspekt.nextbeta',productionIosBundleIdentifier:'at.aspekt.production',
 androidApplicationId:'at.aspekt.nextbeta',productionAndroidApplicationId:'at.aspekt.production',
 targetCommitSha:'a'.repeat(40),qualityCommitSha:'a'.repeat(40),storageCommitSha:'a'.repeat(40),
 reviewedBy:'sample-reviewer'
};
const check=(plan=example,apk=app,profiles=eas,origins=[])=>inspectDevicePreparation(plan,apk,profiles,origins);
assert.deepEqual(check(),[]);
const expectBlocked=(errors,part)=>assert.ok(errors.some(e=>e.includes(part)),JSON.stringify(errors));
expectBlocked(check({...example,stagingSupabaseProjectRef:example.productionSupabaseProjectRef}),'MUST differ');
expectBlocked(check({...example,stagingSupabaseUrl:'http://abcdefghijklmnopqrst.supabase.co'}),'stagingSupabaseUrl');
expectBlocked(check({...example,iosBundleIdentifier:example.productionIosBundleIdentifier}),'Beta iOS');
expectBlocked(check({...example,androidApplicationId:example.productionAndroidApplicationId}),'Beta Android');
expectBlocked(check({...example,qualityCommitSha:'b'.repeat(40)}),'both match target');
expectBlocked(check({...example,serviceRoleKey:'forbidden'}),'Unexpected field');
expectBlocked(check(example,{expo:{...app.expo,ios:{...app.expo.ios,bundleIdentifier:'at.aspekt.nextbeta'}}}),'Native app IDs were applied');
expectBlocked(check(example,{expo:{...app.expo,extra:{eas:{projectId:example.easProjectId}}}}),'EAS project already bound');
expectBlocked(check(example,app,{...eas,build:{...eas.build,'beta-preview':{...eas.build['beta-preview'],distribution:'store'}}}),'must remain internal');
expectBlocked(check(example,app,{...eas,build:{...eas.build,'beta-preview':{...eas.build['beta-preview'],env:{EXPO_PUBLIC_VIDEO_STAGING:'true',EXPO_PUBLIC_TRUST_STAGING:'false'}}}}),'fail-closed');
expectBlocked(check(example,app,eas,['https://unreviewed.example.org']),'allowlist');
console.log('PASS: offline beta identities, separated projects, matching CI SHAs, internal EAS, and no early enablement.');
console.log('NO-GO is still required: sample data does not authorize app IDs, signing, deployments or invitations.');
