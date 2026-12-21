import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createDiscoveryEngine} from '../lib/discovery-engine.mjs';
const source=readFileSync(new URL('../lib/discover.ts',import.meta.url),'utf8');
const engine=readFileSync(new URL('../lib/discovery-engine.mjs',import.meta.url),'utf8');
test('public-only discovery: no credentials, DOAJ metadata and graceful rate limit',async()=>{
 const called=[];const fetchImpl=async(url,opts)=>{called.push(String(url));assert.ok(!opts.headers?.Authorization);assert.equal(new URL(url).searchParams.has('api_key'),false);if(String(url).includes('api.openalex.org'))return new Response('',{status:429});if(String(url).includes('doaj.org'))return Response.json({results:[{id:'a'.repeat(32),bibjson:{title:'Public article',abstract:'A real test abstract with sufficient words for matching',identifier:[{type:'doi',id:'10.1234/test'}]}}]});return Response.json({message:{items:[]},resultList:{result:[]},data:[]})};
 const r=await createDiscoveryEngine({fetchImpl})('energia solar');assert.equal(called.length,8);assert.equal(r.providers.find(p=>p.name==='OpenAlex').status,'unavailable');assert.equal(r.works[0].provider,'DOAJ');assert.equal(r.works[0].doi,'10.1234/test');assert.equal(r.works[0].textScope,'abstract')
});
test('external paid AI and paid search are disabled in the release code',()=>{const edge=readFileSync(new URL('../database/edge/index.ts',import.meta.url),'utf8');const ai=readFileSync(new URL('../app/api/ai/route.ts',import.meta.url),'utf8');assert.doesNotMatch(edge,/searchPublicWeb|TAVILY_API_KEY|plagia_reserve_web/);assert.doesNotMatch(source+engine,/OPENALEX_API_KEY|Authorization:|api_key/);assert.doesNotMatch(ai,/semantic\(|agents\(|fetch\(/);assert.match(ai,/status:503/);});
test('web and report engine are byte-identical',()=>{const edge=readFileSync(new URL('../database/edge/discovery-engine.mjs',import.meta.url),'utf8');assert.equal(engine,edge);const wrapper=readFileSync(new URL('../database/edge/discover.ts',import.meta.url),'utf8');assert.match(wrapper,/createDiscoveryEngine\(\)/);});

