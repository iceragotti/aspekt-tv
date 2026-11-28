import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';

// This integration suite must NEVER accept a hosted Supabase URL or database.
const url=process.env.SUPABASE_URL;
assert.match(url??'',/^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/,'Only disposable local Auth/Storage allowed');
const anon=process.env.SUPABASE_ANON_KEY;
const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(anon&&service,'Missing local Supabase CI keys');
const dbUrl='postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
const fresh=()=>createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
const pass='local-beta-'+randomUUID()+'!Aa';

function localSql(sql) {
  // This port is the documented local Supabase Postgres port; not a secret.
  return execFileSync('psql',[dbUrl,'-v','ON_ERROR_STOP=1','-At','-c',sql],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000
  }).trim();
}
function uuid(id) {assert.match(id,/^[0-9a-f-]{36}$/);return id;}
function setState(user,state,approver) {
  assert.ok(['invited','password_set','approved','revoked'].includes(state));
  const audit=state==='approved'
    ? `,approved_at=now(),approved_by='${uuid(approver)}'`
    : ',approved_at=null,approved_by=null';
  localSql(`insert into beta_security.members(user_id,state,approved_at,approved_by)
    values ('${uuid(user)}','${state}',${state==='approved'?'now()':'null'},
      ${state==='approved'?"'"+uuid(approver)+"'":'null'})
    on conflict(user_id) do update set state=excluded.state,
      approved_at=excluded.approved_at,approved_by=excluded.approved_by;`);
}
async function account(label) {
  const email=`beta-${label}-${randomUUID()}@example.invalid`;
  const created=await admin.auth.admin.createUser({email,password:pass,email_confirm:true});
  if(created.error||!created.data.user)throw created.error??Error('Could not create local user');
  const db=fresh();
  const signed=await db.auth.signInWithPassword({email,password:pass});
  if(signed.error)throw signed.error;
  return {id:created.data.user.id,db};
}
async function denied(promise,message) {
  let response;
  try {response=await promise;}catch{return;}
  assert.ok(response?.error,message);
}
const owner=await account('owner');
const other=await account('other');
const reviewer=await account('reviewer');
const stranger=await account('stranger');
setState(owner.id,'invited');
setState(other.id,'password_set');
// No row for stranger: default DENY.
for(const person of [owner,other,stranger]){
  const gate=await person.db.rpc('beta_is_onboarded');
  assert.equal(gate.error,null);
  assert.equal(gate.data,false,'Unapproved invite got beta access');
  const drafts=await person.db.from('video_drafts').select('id');
  assert.equal(drafts.error,null);
  assert.equal(drafts.data.length,0);
  await denied(person.db.from('video_drafts').insert({title:'Forbidden',format:'video'}),'Unapproved draft insert');
  await denied(person.db.from('video_channels').insert({handle:'bad'+randomUUID().slice(0,8),display_name:'Forbidden'}),'Unapproved channel insert');
  await denied(person.db.rpc('video_my_library'),'Unapproved user invoked privileged library RPC');
  await denied(person.db.rpc('video_public_catalog'),'Unapproved user invoked public catalog RPC');
  await denied(person.db.rpc('video_search',{p_term:'',p_handle:null,p_kind:null}),'Unapproved user searched closed catalog');
  await denied(person.db.rpc('video_register_upload',{p_path:`${person.id}/${randomUUID()}.mp4`}), 'Unapproved user registered upload');
  await denied(person.db.storage.from('aspekt-video-private').upload(`${person.id}/${randomUUID()}.mp4`,new Uint8Array([1,2,3]),{contentType:'video/mp4'}),'Unapproved user uploaded private object');
  const download=await person.db.storage.from('aspekt-video-private').list(person.id);
  assert.equal(download.data?.length??0,0,'Unapproved user listed private storage');
}
await denied(fresh().rpc('video_public_catalog'),'Anon catalog RPC must be unavailable');
await denied(fresh().rpc('video_search',{p_term:'',p_handle:null,p_kind:null}),'Anon search RPC must be unavailable');
const buckets=await Promise.all(['aspekt-video-private','aspekt-video-processed'].map(id=>admin.storage.getBucket(id)));
buckets.forEach((b,i)=>{if(b.error)throw b.error;assert.equal(b.data.public,false,'Bucket unexpectedly public');});
await denied(owner.db.from('beta_security.members').select('*'),'Beta admin table leaked via REST');
await denied(owner.db.rpc('video_publish',{p_review_id:randomUUID()}),'Unapproved user invoked publish');
await denied(owner.db.rpc('video_creator_unpublish',{p_review_id:randomUUID()}),'Unapproved user invoked unpublish');
// Explicitly fake an admin decision only inside local Postgres; never expose an admin RPC.
setState(reviewer.id,'approved',reviewer.id);
setState(owner.id,'approved',reviewer.id);
assert.equal((await owner.db.rpc('beta_is_onboarded')).data,true,'Approved beta user not recognized');
const draft=await owner.db.from('video_drafts').insert({title:'Local approved draft',format:'video'}).select('id').single();
if(draft.error||!draft.data)throw draft.error??Error('Approved owner could not save draft');
const own=await owner.db.from('video_drafts').select('id').eq('id',draft.data.id);
assert.equal(own.data?.length,1);
const outsider=await other.db.from('video_drafts').select('id').eq('id',draft.data.id);
assert.equal(outsider.data?.length,0,'Other user read approved owner draft');
const privatePath=`${owner.id}/${randomUUID()}.mp4`;
const upload=await owner.db.storage.from('aspekt-video-private').upload(privatePath,new Uint8Array([0,0,0,1,2,3,4,5,6,7,8,9]),{contentType:'video/mp4',upsert:false});
if(upload.error)throw upload.error;
await denied(other.db.storage.from('aspekt-video-private').download(privatePath),'Foreign unapproved user downloaded owner object');
await denied(other.db.storage.from('aspekt-video-private').createSignedUrl(privatePath,60),'Foreign unapproved user signed owner object');
// revocation takes effect while the old JWT/session remains available.
setState(owner.id,'revoked');
assert.equal((await owner.db.rpc('beta_is_onboarded')).data,false);
const revokedDraft=await owner.db.from('video_drafts').select('id').eq('id',draft.data.id);
assert.equal(revokedDraft.data?.length,0,'Revoked account read draft using old session');
await denied(owner.db.storage.from('aspekt-video-private').download(privatePath),'Revoked account read private video using old session');
await denied(owner.db.storage.from('aspekt-video-private').createSignedUrl(privatePath,60),'Revoked account issued signed URL');
console.log('PASS: disposable real Supabase Auth JWTs, gated RLS, Storage upload and download, closed RPCs, cross-account isolation, revocation.');
console.log('NOTE: invite email delivery, invite OTP consumption and real iOS/Android linking remain untested.');
