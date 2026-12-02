import {createClient} from '@supabase/supabase-js';
import {sanitizePostImage} from './validate-post-image.mjs';
const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!/^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/.test(url??'')||!key)throw Error('Image worker restricted to isolated local Supabase');
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
async function rpc(name,args={}){
 const r=await db.rpc(name,args);if(r.error)throw Error(name+' failed');return r.data;
}
async function processJob(job){
 const args={p_post:job.post_id,p_lease:job.lease};
 try{
  if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/image\.jpg$/.test(job.source_path))throw Error('Invalid path');
  const r=await db.storage.from('aspekt-post-images').download(job.source_path);
  if(r.error||!r.data||r.data.size>5242880)throw Error('Invalid source');
  const clean=await sanitizePostImage(await r.data.arrayBuffer());
  const path=job.post_id+'/'+job.lease+'.jpg';
  const uploaded=await db.storage.from('aspekt-post-images-clean').upload(path,new Uint8Array(clean),{contentType:'image/jpeg',upsert:false,cacheControl:'0'});
  if(uploaded.error)throw Error('Output upload failed');
  await rpc('identity_image_finish',{...args,p_success:true});
 }catch{
  try{await rpc('identity_image_finish',{...args,p_success:false});}catch{console.warn('Image lease no longer available');}
 }
}
try{
 for(let i=0;i<100;i++){
  const jobs=await rpc('identity_image_claim');
  if(!jobs?.length)break;
  await processJob(jobs[0]);
 }
 const orphans=await rpc('identity_image_orphans');
 for(const item of orphans??[]){
  if(!['aspekt-post-images','aspekt-post-images-clean'].includes(item.bucket_id))throw Error('Unexpected bucket');
  const r=await db.storage.from(item.bucket_id).remove([item.name]);
  if(r.error)throw Error('Cleanup failed');
 }
}catch{console.error('Image worker failed');process.exitCode=1;}
