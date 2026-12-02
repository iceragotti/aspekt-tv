import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sanitizePostImage} from './validate-post-image.mjs';
const dir=await mkdtemp(join(tmpdir(),'aspekt-image-test-'));
try{
 const path=join(dir,'fixture.jpg');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=black:s=64x64','-frames:v','1','-threads','1',path]);
 const jpeg=await readFile(path);
 const metadata=Buffer.from('Exif\0\0ASPEKT_PRIVATE_FIXTURE');
 const header=Buffer.alloc(4);header[0]=255;header[1]=225;header.writeUInt16BE(metadata.length+2,2);
 const tagged=Buffer.concat([jpeg.subarray(0,2),header,metadata,jpeg.subarray(2)]);
 const clean=await sanitizePostImage(tagged);
 assert.equal(clean.includes(metadata),false);
 assert.equal(clean[0],255);assert.equal(clean[1],216);
 await sanitizePostImage(clean);
 await assert.rejects(()=>sanitizePostImage(Buffer.from('not jpeg')));
 await assert.rejects(()=>sanitizePostImage(Buffer.alloc(5242881)));
 await assert.rejects(()=>sanitizePostImage(jpeg.subarray(0,20)));
 const oversized=Buffer.from(jpeg);
 const frame=oversized.indexOf(Buffer.from([255,192]));
 assert.ok(frame>=0);oversized.writeUInt16BE(5000,frame+7);
 await assert.rejects(()=>sanitizePostImage(oversized));
 console.log('JPEG validation checks passed');
}finally{await rm(dir,{recursive:true,force:true});}
