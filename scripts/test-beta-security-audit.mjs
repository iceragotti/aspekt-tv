import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const directory='supabase/migrations';
const files=readdirSync(directory).filter(x=>x.endsWith('.sql')).sort();
const migrations=files.map(f=>({name:f,text:readFileSync(directory+'/'+f,'utf8')}));
const gate=migrations.find(x=>x.name==='20261128190000_beta_onboarding_gate.sql');
assert.ok(gate,'Beta onboarding migration missing');
const before=migrations.filter(x=>x.name<gate.name);
const defs=new Set();
const pattern=/create\s+(?:or\s+replace\s+)?function\s+(public\.[a-z0-9_]+)\s*\(/gi;
for(const f of before){for(const m of f.text.matchAll(pattern)) defs.add(m[1]);}
for(const name of [
 'public.video_register_upload','public.video_review_approve','public.video_publish',
 'public.video_revoke','public.video_save_metadata','public.video_my_library',
 'public.video_creator_unpublish','public.video_public_catalog','public.video_search',
 'public.trust_create_decision','public.trust_submit_appeal','public.trust_resolve_appeal'
])assert.ok(defs.has(name),'Expected registered RPC missing: '+name);

// This is a conservative review gate, not a SQL interpreter or RLS proof.
const sql=gate.text.toLowerCase();
for(const id of [
 'video_register_upload','video_review_approve','video_publish','video_revoke',
 'video_save_metadata','video_my_library','video_creator_unpublish',
 'video_public_catalog','video_search','trust_create_decision',
 'trust_submit_appeal','trust_resolve_appeal'
])assert.ok(sql.includes('public.'+id+'('),'Potential privileged RPC missing from beta gate: '+id);
for(const table of [
 'video_drafts','video_creator_profiles','video_review',
 'trust_decisions','trust_appeals','video_channels','video_metadata'
])assert.ok(sql.includes(table),'Protected table not explicitly audited: '+table);
assert.match(sql,/as restrictive for all to authenticated/);
assert.match(sql,/beta_security\.members/);
assert.match(sql,/grant execute on function public\.beta_is_onboarded\(\) to authenticated/);
assert.doesNotMatch(sql,/grant\s+execute\s+on\s+function\s+public\.video_(?:publish|register_upload|my_library|search|public_catalog)\(/);
const edge=readFileSync('supabase/functions/video-playback/index.ts','utf8');
// Normalize whitespace only; check literal security conditions without fragile regex escaping.
const edgeNormalized=edge.replace(/\s+/g,'');
assert.ok(edgeNormalized.includes("constLOCAL_CLI_GATEWAY=baseUrl==='http://kong:8000'&&"),
  'Only the exact disposable CLI gateway is supported');
assert.ok(edgeNormalized.includes("Deno.env.get('ASPEKT_DISPOSABLE_LOCAL_CI')==='true'"),
  'Local Edge requires explicit CI opt-in');
assert.ok(edgeNormalized.includes("Deno.env.get('VIDEO_PUBLIC_DELIVERY_ENABLED')==='true'&&"),
  'Local Edge requires public delivery feature flag');
assert.ok(edgeNormalized.includes("(LOCAL_CI.test(baseUrl)||LOCAL_CLI_GATEWAY)"),
  'Hosted Edge playback must remain fail-closed');
const gateTests=readFileSync('supabase/tests/beta_onboarding_gate.sql','utf8');
for(const text of ['Invited account','Password-set','Approved','Revoked','Self approval'])
 assert.ok(gateTests.includes(text),'Expected negative test missing: '+text);
console.log('PASS: all known elevated beta RPCs accounted for, protected table coverage, hosted playback fail-closed');
console.log('NOTE: This is a static guard. Full Supabase Auth/Storage migration review still required.');
