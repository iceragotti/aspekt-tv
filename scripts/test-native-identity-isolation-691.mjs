// Phase 6.9.1 — source-only native identity isolation audit.
// The production native IDs do not exist in main/app.json and CANNOT be inferred.
// Do not create Expo projects, bind EAS UUIDs, or access signing credentials here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(p)=>JSON.parse(readFileSync(p,'utf8'));
const app=read('app.json').expo;
const eas=read('eas.json');
const plan=read('docs/BETA-STAGING-68.example.json');

export function inspectNativeIsolation(app,eas,plan){
 const errors=[];
 if(app?.scheme!=='aspekt-next-beta')errors.push('Beta-only native deep link scheme changed');
 if(app?.ios?.bundleIdentifier || app?.android?.package)
   errors.push('Unreviewed native identifiers bound to app config');
 if(app?.extra?.eas?.projectId || app?.owner)
   errors.push('Unreviewed Expo EAS owner or project binding');
 if(app?.updates?.url)errors.push('Unreviewed OTA updates endpoint');
 if(!app?.name || app?.slug!=='aspekt-tv')errors.push('Unexpected app identity changes');
 for(const name of ['development','beta-preview']){
   const p=eas?.build?.[name];
   if(!p || p.distribution!=='internal')errors.push(name+' cannot distribute publicly');
   if(p?.channel!=='aspekt-next-'+(name==='development'?'development':'beta'))
     errors.push(name+' channel must be isolated');
   if(p?.autoIncrement || p?.developmentClient===false && name==='development')
     errors.push(name+' unexpected native build behavior');
   if(p?.env?.EXPO_PUBLIC_VIDEO_STAGING!=='false' || p?.env?.EXPO_PUBLIC_TRUST_STAGING!=='false')
     errors.push(name+' staging not fail-closed');
   if(p?.env?.EXPO_PUBLIC_SUPABASE_URL || p?.env?.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
      p?.env?.EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY)
     errors.push(name+' backend configuration embedded in EAS profile');
 }
 if(eas?.build?.['beta-preview']?.android?.buildType!=='apk')errors.push('Android must remain installable internal APK');
 if(eas?.build?.['beta-preview']?.ios?.simulator!==false)errors.push('iOS must remain an internal physical-device profile');
 if(eas?.submit && Object.keys(eas.submit).length)errors.push('Store submission configuration not authorized');
 if(eas?.build?.production)errors.push('Production build profile must not be created in this phase');
 const requiredBlank=['easProjectId','iosBundleIdentifier','productionIosBundleIdentifier','androidApplicationId','productionAndroidApplicationId','reviewedBy'];
 for(const k of requiredBlank) if(plan?.[k]!=='')errors.push('No verified identity may be written into public example: '+k);
 if(plan?.environment!=='aspekt-next-beta')errors.push('Staging plan is not the beta environment');
 return errors;
}

assert.deepEqual(inspectNativeIsolation(app,eas,plan),[],'Current branch must remain fail closed');
const fail=(a,e,p,needle)=>{
 assert.ok(inspectNativeIsolation(a,e,p).some(x=>x.includes(needle)),needle);
};
fail({...app,ios:{...app.ios,bundleIdentifier:'at.aspekt.beta'}},eas,plan,'Unreviewed native identifiers');
fail({...app,android:{...app.android,package:'at.aspekt.beta'}},eas,plan,'Unreviewed native identifiers');
fail({...app,extra:{eas:{projectId:'123e4567-e89b-42d3-a456-426614174000'}}},eas,plan,'Unreviewed Expo EAS');
fail({...app,owner:'unknown-publisher'},eas,plan,'Unreviewed Expo EAS');
fail({...app,updates:{url:'https://updates.example.invalid'}},eas,plan,'Unreviewed OTA');
fail(app,{...eas,submit:{production:{}}},plan,'Store submission');
fail(app,{...eas,build:{...eas.build,production:{distribution:'store'}}},plan,'Production build');
fail(app,{...eas,build:{...eas.build,'beta-preview':{...eas.build['beta-preview'],distribution:'store'}}},plan,'distribute publicly');
fail(app,{...eas,build:{...eas.build,'beta-preview':{...eas.build['beta-preview'],channel:'production'}}},plan,'channel must be isolated');
fail(app,{...eas,build:{...eas.build,'beta-preview':{...eas.build['beta-preview'],env:{EXPO_PUBLIC_VIDEO_STAGING:'true',EXPO_PUBLIC_TRUST_STAGING:'false'}}}},plan,'staging not fail-closed');
fail(app,eas,{...plan,easProjectId:'123e4567-e89b-42d3-a456-426614174000'},'No verified identity');
console.log('PASS: beta native identity remains unbound; EAS internal-only, no store/OTA, no staging enablement.');
console.log('NO-GO: actual native IDs, EAS project UUID, signing owners and availability require independent verification.');
