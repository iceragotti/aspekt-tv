import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=readFileSync('src/lib/nativeAuthCallback.ts','utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={module:{exports:{}},URL,Set};
ctx.exports=ctx.module.exports;
vm.runInNewContext(js,ctx,{timeout:1000,filename:'nativeAuthCallback.ts'});
const {parseNativeAuthCallback:parse,createNativeAuthCallbackHandler:create}=ctx.module.exports;
const valid='aspekt-next-beta://auth/callback?code=abcdeFGH123-_~';
assert.equal(parse(valid).kind,'code');
assert.equal(parse('aspekt-next-beta://auth/callback?error=access_denied').kind,'error');
for(const bad of [
 'https://example.org/auth/callback?code=abcdeFGH123',
 'aspektbeta://auth/callback?code=abcdeFGH123',
 'aspekt-next-beta://evil.example/auth/callback?code=abcdeFGH123',
 'aspekt-next-beta://auth/other?code=abcdeFGH123',
 'aspekt-next-beta://auth/callback#access_token=secret',
 'aspekt-next-beta://auth/callback?access_token=secret&code=abcdeFGH123',
 'aspekt-next-beta://auth/callback?refresh_token=secret&code=abcdeFGH123',
 'aspekt-next-beta://auth/callback?token_hash=secret',
 'aspekt-next-beta://auth/callback?code=abcdeFGH123&code=xyzabc123',
 'aspekt-next-beta://auth/callback?code=abcdeFGH123&next=https://evil.example',
 'aspekt-next-beta://auth/callback?code=',
 'aspekt-next-beta://auth/callback?code=bad',
 'aspekt-next-beta://auth/callback?error_description=only',
 'aspekt-next-beta://auth/callback?error=bad&code=abcdeFGH123',
 'aspekt-next-beta://auth/callback?code=abcdeFGH123#',
 'aspekt-next-beta://auth/callback?code=abcdeFGH123&provider_token=secret'
]) assert.equal(parse(bad).kind,'reject',bad);
let calls=0,approved=false;
const results=[];
const handle=create(async c=>{calls++;assert.equal(c,'abcdeFGH123-_~');return {error:null};},()=>approved,x=>results.push(x));
await handle(valid);assert.equal(calls,0);assert.equal(results.at(-1),'blocked');
approved=true;
await handle(valid);assert.equal(calls,1);assert.equal(results.at(-1),'success');
await handle(valid);assert.equal(calls,1);assert.equal(results.at(-1),'blocked');
await handle('https://evil.example/?code=abcdeFGH123');assert.equal(calls,1);
let resolve;
let pendingCalls=0;
const concurrent=create(async()=>{pendingCalls++;return await new Promise(r=>{resolve=r;});},()=>true,x=>results.push(x));
const p=concurrent(valid);
await concurrent('aspekt-next-beta://auth/callback?code=anotherCODE456');
assert.equal(pendingCalls,1);
resolve({error:null});await p;
let failures=0;
const failing=create(async()=>{failures++;throw Error('private token must never be logged');},()=>true,x=>results.push(x));
await failing(valid);assert.equal(failures,1);assert.equal(results.at(-1),'error');
const errorOutcome=create(async()=>{throw Error('Must not exchange an error callback');},()=>true,x=>results.push(x));
await errorOutcome('aspekt-next-beta://auth/callback?error=access_denied');assert.equal(results.at(-1),'error');
console.log('PASS: native beta PKCE callback validation, gating, replay prevention, concurrency and exchange failures');
