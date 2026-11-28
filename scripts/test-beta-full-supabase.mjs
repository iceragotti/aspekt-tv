/**
 * Full-stack isolation test. Operates ONLY on disposable Supabase localhost.
 * Does not send email, trigger remote migrations or contact hosted projects.
 */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';

const url=process.env.SUPABASE_URL??'';
const anon=process.env.SUPABASE_ANON_KEY??'';
const service=process.env.SUPABASE_SERVICE_ROLE_KEY??'';
const dbUrl=process.env.SUPABASE_DB_URL??'';
assert.match(url,/^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/,'Supabase API MUST be local');
const sqlConnection=new URL(dbUrl);
assert.ok(['localhost','127.0.0.1'].includes(sqlConnection.hostname) &&
  sqlConnection.port==='54322','Postgres MUST be disposable local Supabase');
assert.ok(anon&&service,'Missing disposable Supabase keys');
const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
const client=()=>createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
const password='beta-test-'+randomUUID()+'Aa!';
const verifiedUser=async label=>{
 const email=`test-${label}-${randomUUID()}@example.invalid`;
 const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});
 if(error||!data.user) throw error??Error('Dummy auth user missing');
 const c=client();
 const login=await c.auth.signInWithPassword({email,password});
 assert.equal(login.error,null,'Auth login failed for '+label);
 assert.ok(login.data.session?.access_token,'Real Supabase JWT missing');
 return {id:data.user.id,c};
};
function sql(query){
 // Never interpolate untrusted input: all user IDs below are validated UUIDs.
 return execFileSync('psql',[dbUrl,'-X','-q','-v','ON_ERROR_STOP=1','-c',query],{
   encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe']});
}
const uuid=id=>{assert.match(id,/^[0-9a-f-]{36}$/i);return id;};
const mustFail=async(fn,label)=>{
 let denied=false;
 try{const result=await fn();denied=Boolean(result?.error);}
 catch{denied=true;}
 assert.ok(denied,'Expected denial: '+label);
};
const mustEmpty=async(fn,label)=>{
 const {data,error}=await fn();
 assert.equal(error,null,label+': query failed unexpectedly');
 assert.deepEqual(data,[],label+': private rows leaked');
};

const invited=await verifiedUser('invited');
const setup=await verifiedUser('password-set');
const owner=await verifiedUser('approved');
const unrelated=await verifiedUser('other');
const revoked=await verifiedUser('revoked');
const reviewers=[invited,setup,owner,unrelated,revoked];
for(const user of reviewers)uuid(user.id);
sql(`insert into beta_security.members(user_id,state,approved_at,approved_by) values
 ('${invited.id}','invited',null,null),
 ('${setup.id}','password_set',null,null),
 ('${owner.id}','approved',now(),'${unrelated.id}'),
 ('${revoked.id}','revoked',null,null);`);
const isApproved=async(user,expected)=>{
 const {data,error}=await user.c.rpc('beta_is_onboarded');
 assert.equal(error,null,'Onboarding RPC unavailable');
 assert.equal(data,expected,'Incorrect approved status');
};
for(const user of [invited,setup,unrelated,revoked])await isApproved(user,false);
await isApproved(owner,true);
for(const u of [invited,setup,unrelated,revoked]){
 await mustFail(()=>u.c.from('video_drafts').insert({title:'Denied',format:'video'}),'blocked draft insert');
 await mustFail(()=>u.c.from('video_creator_profiles').insert({display_name:'Denied'}),'blocked creator profile');
 await mustFail(()=>u.c.from('video_channels').insert({handle:'x'+randomUUID().slice(0,7),display_name:'Denied'}),'blocked channel insert');
 await mustFail(()=>u.c.rpc('video_my_library'),'privileged owner library RPC');
 await mustFail(()=>u.c.rpc('video_register_upload',{p_path:u.id+'/'+randomUUID()+'.mp4'}),'quarantine registration RPC');
 await mustFail(()=>u.c.rpc('video_save_metadata',{p_review_id:randomUUID(),p_title:'Denied',p_description:'',p_kind:'video'}),'metadata RPC');
 await mustFail(()=>u.c.rpc('video_publish',{p_review_id:randomUUID()}),'publish RPC');
 await mustFail(()=>u.c.rpc('video_public_catalog'),'catalog RPC in closed beta');
 await mustFail(()=>u.c.rpc('video_search',{p_term:'',p_handle:null,p_kind:null}),'search RPC in closed beta');
 await mustFail(()=>u.c.from('beta_security.members').select('user_id'),'private approval schema');
}
const guest=client();
await mustFail(()=>guest.rpc('video_public_catalog'),'anonymous catalog');
await mustFail(()=>guest.rpc('video_search',{p_term:'',p_handle:null,p_kind:null}),'anonymous search');
const bucket='aspekt-video-private';
const processed='aspekt-video-processed';
for(const b of [bucket,processed]){
 const {data,error}=await admin.storage.getBucket(b);
 assert.equal(error,null,'Missing bucket '+b);
 assert.equal(data.public,false,'Bucket unexpectedly public');
}
const path=owner.id+'/'+randomUUID()+'.mp4';
const bytes=new Uint8Array([0,0,0,28,102,116,121,112,105,115,111,109,0,0,0,0,105,115,111,109,109,112,52,50,0,0,0,0]);
const uploaded=await owner.c.storage.from(bucket).upload(path,bytes,{contentType:'video/mp4',upsert:false});
assert.equal(uploaded.error,null,'Approved owner cannot upload private quarantine media');
await mustFail(()=>owner.c.storage.from(bucket).upload(path,bytes,{contentType:'video/mp4',upsert:false}),'no owner overwrite');
for(const u of [invited,setup,revoked,unrelated]){
 await mustFail(()=>u.c.storage.from(bucket).upload(u.id+'/'+randomUUID()+'.mp4',bytes,{contentType:'video/mp4',upsert:false}),'unapproved upload');
 await mustFail(()=>u.c.storage.from(bucket).download(path),'cross-user/unapproved download');
 await mustFail(()=>u.c.storage.from(bucket).createSignedUrl(path,60),'cross-user/unapproved signing');
 await mustEmpty(()=>u.c.from('video_drafts').select('id'),'unapproved draft visibility');
}
const created=await owner.c.from('video_drafts').insert({title:'Private',format:'video'}).select('id').single();
assert.equal(created.error,null,'Approved user cannot write own draft');
await mustEmpty(()=>unrelated.c.from('video_drafts').select('id'),'cross-account draft');
await mustFail(()=>owner.c.rpc('video_register_upload',{p_path:path}),'onboarding migration locks elevated quarantine RPC');
// Unlike a user RPC, the service role can still insert quarantine records.
const quarantined=await admin.from('video_review').insert({owner_id:owner.id,object_path:path}).select('state').single();
assert.equal(quarantined.error,null,'Service-role quarantine insert failed');
assert.equal(quarantined.data.state,'quarantine','Upload auto-published unexpectedly');
const {data:approvedPrivate}=await owner.c.from('video_review').select('state');
assert.equal(approvedPrivate?.length,1,'Approved owner cannot see own quarantined record');
sql(`update beta_security.members set state='revoked',approved_at=null,approved_by=null where user_id='${owner.id}'`);
await isApproved(owner,false);
await mustEmpty(()=>owner.c.from('video_drafts').select('id'),'revoked user retained draft access');
await mustEmpty(()=>owner.c.from('video_review').select('id'),'revoked user retained review access');
await mustFail(()=>owner.c.storage.from(bucket).download(path),'revoked user retained download');
await mustFail(()=>owner.c.storage.from(bucket).createSignedUrl(path,60),'revoked user minted signed URL');
// Public read must not work, even though underlying object was uploaded.
const publicRes=await fetch(url+'/storage/v1/object/public/'+bucket+'/'+path);
assert.equal(publicRes.ok,false,'Private Storage object publicly available');
console.log('PASS: disposable full-stack Auth JWT, onboarding, RLS, Storage, quarantine, RPC and revocation checks');
console.log('NO-GO: hosted staging, invite email delivery and device testing not exercised');
