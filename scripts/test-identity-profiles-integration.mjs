import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const url=process.env.SUPABASE_URL;
assert.match(url??'',/^http:\/\/127\.0\.0\.1:54321\/?$/);
const options={auth:{persistSession:false,autoRefreshToken:false}};
const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,options);
const fresh=()=>createClient(url,process.env.SUPABASE_ANON_KEY,options);
async function account(label){
 const email=label+'@example.invalid',password='Local-profile-fixture-92!';
 const result=await admin.auth.admin.createUser({email,password,email_confirm:true});
 assert.equal(result.error,null);
 const db=fresh();
 assert.equal((await db.auth.signInWithPassword({email,password})).error,null);
 return {id:result.data.user.id,db};
}
function approve(id){
 assert.match(id,/^[a-f0-9-]{36}$/);
 execFileSync('docker',['exec','-i','supabase_db_identity-profile-ci','psql','-X','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1'],{input:"insert into beta_security.members(user_id,state,approved_at,approved_by) values ('"+id+"','approved',now(),'"+id+"');",stdio:['pipe','pipe','pipe']});
}
const owner=await account('profile-owner'),other=await account('profile-other'),pending=await account('profile-pending');
approve(owner.id);approve(other.id);
const bucket=db=>db.storage.from('aspekt-identity-avatars');
const path=owner.id+'/avatar.jpg';
const bytes=readFileSync(process.env.AVATAR_FIXTURE);
assert.equal((await admin.storage.getBucket('aspekt-identity-avatars')).data.public,false);
assert.equal((await owner.db.from('identity_profiles').upsert({username:'owner_test',display_name:'Owner'},{onConflict:'owner_id'})).error,null);
assert.equal((await owner.db.from('identity_profiles').select('visibility').single()).data.visibility,'private');
assert.equal((await other.db.from('identity_profiles').select('username')).data.length,0);
assert.equal((await bucket(owner.db).upload(path,bytes,{contentType:'image/jpeg'})).error,null);
assert.equal((await owner.db.from('identity_profiles').update({avatar_path:path}).eq('owner_id',owner.id).select('avatar_path').single()).error,null);
const downloaded=await bucket(owner.db).download(path);
assert.equal(downloaded.error,null);
assert.deepEqual(Buffer.from(await downloaded.data.arrayBuffer()),bytes);
assert.equal((await bucket(owner.db).createSignedUrl(path,60)).error,null);
for(const db of [other.db,pending.db,fresh()]){
 assert.ok((await bucket(db).download(path)).error);
 assert.ok((await bucket(db).createSignedUrl(path,60)).error);
 assert.ok((await bucket(db).upload(path,bytes,{contentType:'image/jpeg',upsert:true})).error);
}
assert.ok((await bucket(pending.db).upload(pending.id+'/avatar.jpg',bytes,{contentType:'image/jpeg'})).error);
assert.ok((await bucket(owner.db).upload(path,new Uint8Array(2097153),{contentType:'image/jpeg',upsert:true})).error);
assert.ok((await bucket(owner.db).upload(path,bytes,{contentType:'image/png',upsert:true})).error);
assert.equal((await bucket(owner.db).upload(path,bytes,{contentType:'image/jpeg',upsert:true})).error,null);
console.log('PASS: real local profile and private avatar API isolation, upload, download, signing, size and MIME limits');
