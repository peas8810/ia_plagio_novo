import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDiscoveryEngine,planQueries,lexicalRelevance} from '../lib/discovery-engine.mjs';
const query='adsorção metais pesados água resíduos';
function mock({fail=false}={}){
 const calls=[];
 const fetchImpl=async raw=>{
  const u=new URL(raw);calls.push(u);const host=u.hostname;
  if(host==='api.crossref.org'&&u.searchParams.get('filter').startsWith('prefix:'))return fail?new Response('',{status:503}):Response.json({message:{items:[]}});
  if(host==='api.openaire.eu')return Response.json({results:[{id:'doi_dedup___::123',mainTitle:'OpenAIRE test',pids:[{scheme:'doi',value:'10.1234/oa'}],descriptions:['Abstract text']}]});
  if(host==='bdtd.ibict.br')return Response.json({records:[{id:'UERJ_123',title:'Tese brasileira',authors:{secondary:{'test@example.com':[]}}}]});
  if(host==='api.crossref.org')return fail?new Response('',{status:503}):Response.json({message:{items:[{DOI:'10.1234/ABC',title:['Crossref paper'],abstract:'Text available for comparison'}]}});
  if(host==='api.openalex.org')return Response.json({results:[{doi:'https://doi.org/10.1234/abc',display_name:'OpenAlex paper',abstract_inverted_index:{Text:[0],available:[1]}}]});
  if(host==='www.ebi.ac.uk')return Response.json({resultList:{result:[]}});
  if(host==='doaj.org')return Response.json({results:[]});
  if(host==='api.datacite.org')return Response.json({data:[{id:'10.1234/def',attributes:{titles:[{title:'Thesis'}],publisher:'University',publicationYear:2024,descriptions:[{descriptionType:'Abstract',description:'Thesis abstract for comparison'}]}},{id:'10.1234/meta',attributes:{titles:[{title:'Metadata only'}]}}]});
  throw Error('Unexpected endpoint '+host);
 };return {calls,fetchImpl}
}
test('query variants only use supplied tokens and are bounded',()=>{
 const p=planQueries(query);assert.equal(p.focused.length,2);assert.ok(p.focused.every(q=>q.split(' ').every(w=>p.primary.split(' ').includes(w))));
 assert.equal(planQueries('!!!').primary,'');assert.equal(planQueries('alpha beta').focused.length,0);
});
test('eight sources, bounded parallel queries, DOI normalization and metadata-only result',async()=>{
 const {calls,fetchImpl}=mock();const engine=createDiscoveryEngine({fetchImpl});const result=await engine(query);
 assert.equal(calls.length,10);assert.equal(result.providers.length,8);assert.ok(result.providers.every(p=>p.status==='ok'));
 assert.equal(result.works.length,5);assert.equal(result.works[0].doi,'10.1234/abc');assert.equal(result.works[0].provider,'Crossref + OpenAlex');
 assert.equal(result.works.find(w=>w.doi==='10.1234/meta').abstract,'');assert.equal(result.works.find(w=>w.doi==='BDTD:UERJ_123').textScope,'metadata');assert.ok(!JSON.stringify(result).includes('test@example.com'));assert.equal(result.works.find(w=>w.doi==='10.1234/def').provider,'DataCite');
});
test('successful responses reused, failures retried, expiry respected',async()=>{
 let now=0;const {calls,fetchImpl}=mock({fail:true});const engine=createDiscoveryEngine({fetchImpl,now:()=>now});
 const r=await engine(query);assert.equal(r.providers.find(p=>p.name==='Crossref').status,'unavailable');assert.equal(calls.length,10);
 await engine(query);assert.equal(calls.length,13);
 now=300001;await engine(query);assert.equal(calls.length,23);
});
test('parallel identical requests remain valid; completed cache is reused',async()=>{
 const {calls,fetchImpl}=mock();const engine=createDiscoveryEngine({fetchImpl});const [a,b]=await Promise.all([engine(query),engine(query)]);assert.deepEqual(a,b);const count=calls.length;await engine(query);assert.equal(calls.length,count);
});
test('empty input makes no upstream requests',async()=>{const {calls,fetchImpl}=mock();await createDiscoveryEngine({fetchImpl})('!!!');assert.equal(calls.length,0)});

test('lexical vector boosts relevant titles and accent variants; unrelated texts score zero',()=>{const q='adsorção metais';assert.ok(lexicalRelevance(q,{title:'Adsorcao de metais',abstract:''})>lexicalRelevance(q,{title:'Metais',abstract:''}));assert.equal(lexicalRelevance(q,{title:'Quantum mechanics',abstract:'unrelated'}),0)});

