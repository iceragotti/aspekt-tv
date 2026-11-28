import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=readFileSync('src/lib/nativeBetaInvite.ts','utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={module:{exports:{}},URL,Set};
ctx.exports=ctx.module.exports;
vm.runInNewContext(js,ctx,{timeout:1000,filename:'nativeBetaInvite.ts'});
const {parseBetaInviteLink:parse,createBetaInviteVerifier:create,isValidBetaPassword:validPassword}=ctx.module.exports;
const hash='a'.repeat(64);
const valid='aspekt-next-beta://auth/invite?token_hash='+hash+'&type=invite';
assert.equal(parse(valid)?.kind,'invite');
assert.equal(parse(valid)?.tokenHash,hash);
for(const url of [
 'https://attacker.example/auth/invite?token_hash='+hash+'&type=invite',
 'aspekt-next-beta://evil.example/auth/invite?token_hash='+hash+'&type=invite',
 'aspekt-next-beta://auth/callback?token_hash='+hash+'&type=invite',
 'aspekt-next-beta://auth/invite?token_hash='+hash+'&type=recovery',
 'aspekt-next-beta://auth/invite?token_hash='+hash+'&type=signup',
 'aspekt-next-beta://auth/invite?token_hash='+hash+'&type=invite&next=https://example.com',
 'aspekt-next-beta://auth/invite?token_hash='+hash+'&token_hash='+hash+'&type=invite',
 'aspekt-next-beta://auth/invite?token_hash='+hash+'&type=invite#',
 'aspekt-next-beta://auth/invite?token_hash='+hash+'&type=invite&access_token=abc',
 'aspekt-next-beta://auth/invite?token_hash=short&type=invite',
 'aspekt-next-beta://auth/invite?type=invite',
 'aspekt-next-beta://auth/invite?token_hash='+hash+'&type=invite&refresh_token=secret'
])assert.equal(parse(url),null,url);
assert.equal(parse(undefined),null);
assert.equal(parse('a'.repeat(4097)),null);
assert.ok(validPassword('secure-password-123'));
for(const bad of ['short','contains spaces 123','\t'.repeat(14),'a'.repeat(129),null])assert.ok(!validPassword(bad));
let calls=0,allowed=false;
const results=[];
const verify=create(async h=>{calls++;assert.equal(h,hash);return {error:null};},()=>allowed,x=>results.push(x));
const invite=parse(valid);
await verify(invite);assert.equal(calls,0);assert.equal(results.at(-1),'blocked');
allowed=true;await verify(invite);assert.equal(calls,1);assert.equal(results.at(-1),'verified');
await verify(invite);assert.equal(calls,1);assert.equal(results.at(-1),'blocked');
const failed=create(async()=>({error:new Error('invalid token')}),()=>true,x=>results.push(x));
await failed(invite);assert.equal(results.at(-1),'failed');
let complete;
let concurrentCalls=0;
const slow=create(async()=>{concurrentCalls++;return await new Promise(r=>{complete=r;});},()=>true,x=>results.push(x));
const pending=slow(invite);
await slow({kind:'invite',tokenHash:'b'.repeat(64)});
assert.equal(concurrentCalls,1);
complete({error:null});await pending;
console.log('PASS: closed beta invite parser, OTP type isolation, no token redirects, gating, replay, password validation');
