import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const exec=promisify(execFile);
const limit=5*1024*1024;
export async function sanitizePostImage(bytes){
 const b=Buffer.from(bytes);
 if(b.length<4||b.length>limit||b[0]!==255||b[1]!==216||b[2]!==255||b[b.length-2]!==255||b[b.length-1]!==217)throw Error('Invalid JPEG');
 // Read frame dimensions before invoking a decoder.
 let pos=2,dimensions=null;
 while(pos<b.length-4){
  if(b[pos++]!==255)throw Error('Invalid marker');
  while(b[pos]===255)pos++;
  const marker=b[pos++];
  if(marker===218)break;
  if(pos+2>b.length)throw Error('Invalid segment');
  const n=b.readUInt16BE(pos);
  if(n<2||pos+n>b.length)throw Error('Invalid segment');
  if([192,193,194].includes(marker)){
   if(n<8||dimensions)throw Error('Invalid frame');
   dimensions=[b.readUInt16BE(pos+5),b.readUInt16BE(pos+3)];
  }
  pos+=n;
 }
 if(!dimensions||dimensions.some(x=>x<1||x>4096)||dimensions[0]*dimensions[1]>16000000)throw Error('Image resolution limit');
 const temp=await mkdtemp(join(tmpdir(),'aspekt-image-'));
 try{
  const input=join(temp,'input.jpg'),output=join(temp,'output.jpg');
  await writeFile(input,b,{flag:'wx',mode:0o600});
  await exec('ffmpeg',['-hide_banner','-loglevel','error','-xerror','-nostdin','-protocol_whitelist','file','-max_pixels','16000000','-threads','1','-f','image2','-pattern_type','none','-c:v','mjpeg','-i',input,'-map','0:v:0','-map_metadata','-1','-map_chapters','-1','-an','-sn','-dn','-frames:v','1','-c:v','mjpeg','-q:v','4','-threads','1','-f','image2',output],{timeout:20000,maxBuffer:65536,windowsHide:true});
  const info=await stat(output);
  if(!info.isFile()||info.size<4||info.size>limit)throw Error('Output size');
  const clean=await readFile(output);
  // Remove all APP and comment segments before the scan, including encoder comments.
  const chunks=[clean.subarray(0,2)];
  let p=2;
  while(p<clean.length-2){
   if(clean[p]!==255)throw Error('Invalid output');
   const marker=clean[p+1];
   if(marker===218){chunks.push(clean.subarray(p));p=clean.length;break;}
   const n=clean.readUInt16BE(p+2);
   if(n<2||p+2+n>clean.length)throw Error('Invalid output segment');
   if(!(marker>=224&&marker<=239)&&marker!==254)chunks.push(clean.subarray(p,p+2+n));
   p+=2+n;
  }
  if(p!==clean.length)throw Error('Missing output scan');
  return Buffer.concat(chunks);
 }finally{await rm(temp,{recursive:true,force:true});}
}
