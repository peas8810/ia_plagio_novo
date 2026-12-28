import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyzeOnDemand,proposeSearchTerms,lexicalVectors} from '../experimental/on-demand/pipeline.mjs';
import {localEncoder} from '../experimental/on-demand/local-encoder.mjs';
const query='qualidade água tratamento resíduos';
const text='A precipitação de partículas minerais promoveu a redução da turbidez em condições de laboratório. A investigação descreve resultados quantitativos e parâmetros físico químicos de amostras ambientais.';
const source=(doi,abstract,scope='abstract')=>({doi,title:'Scientific source '+doi,url:'https://doi.org/'+doi,abstract,textScope:scope,provider:'fixture'});
const result=works=>({works,providers:[{name:'fixture',status:'ok'}]});
test('consent gate: private text never sent; only approved terms and no identity',async()=>{
 let calls=0;
 const discover=async(...args)=>{calls++;assert.deepEqual(args,[query]);return result([])};
 const denied=await analyzeOnDemand({text},{discover});assert.equal(calls,0);assert.equal(denied.external,'not_authorized');
 await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover});assert.equal(calls,1);
 await assert.rejects(analyzeOnDemand({text,approvedQuery:'john@example.com',externalConsent:true},{discover}));assert.equal(calls,1);
 await assert.rejects(analyzeOnDemand({text,approvedQuery:'a b c d e f',externalConsent:true},{discover}));
 assert.ok(proposeSearchTerms(text).split(' ').length<=5);
});
test('retrieval, local plus external, DOI dedup, full text scope, exact evidence',async()=>{
 const r=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{localSearch:async()=>result([source('10.1234/a',text,'full_text')]),discover:async()=>result([source('https://doi.org/10.1234/A','short abstract'),source('10.1234/b','Título sem conteúdo','metadata')])});
 assert.equal(r.coverage.retrieved,2);assert.equal(r.coverage.fullTexts,1);assert.equal(r.coverage.metadataOnly,1);assert.equal(r.coverage.compared,1);assert.equal(r.similarity.percent,100);assert.equal(r.similarity.evidence[0].textScope,'full_text');
});
test('neural adapter priority is not a plagiarism score; no-vector-text match still zero',async()=>{
 const unrelated='Estrelas distantes apresentam ciclos de brilho em regiões galácticas e são observadas com instrumentos espectrais especializados.';
 const r=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover:async()=>result([source('10.1234/b',unrelated)]),embedBatch:async inputs=>inputs.map(()=>[1,0]),encoderName:'synthetic test adapter'});
 assert.equal(r.embedding.neural,true);assert.equal(r.candidateRanking[0].priority,1);assert.equal(r.similarity.percent,0);assert.equal(r.similarity.evidence.length,0);
});
test('vector failure falls back, and low-vector literal source is not excluded',async()=>{
 const discover=async()=>result([source('10.1234/a',text),source('10.1234/b','Um texto completamente diferente da pesquisa original envolve astronautas e foguetes espaciais.')]);
 const fallback=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover,embedBatch:async()=>{throw Error('fail')}});
 assert.equal(fallback.embedding.status,'encoder_unavailable_fallback');assert.equal(fallback.similarity.percent,100);
 const bad=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover,embedBatch:async inputs=>inputs.map((_,i)=>i===0?[1,0]:[-1,0])});
 assert.equal(bad.candidateRanking[0].doi,'10.1234/a');assert.equal(bad.similarity.percent,100);assert.equal(bad.coverage.compared,2);
});
test('no matches distinct from unavailable/insufficient coverage',async()=>{
 const r=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover:async()=>{throw Error('429')}});
 assert.equal(r.external,'unavailable');assert.equal(r.similarity,null);
 const m=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover:async()=>result([source('10.1234/m','', 'metadata')])});
 assert.equal(m.similarity,null);assert.equal(m.coverage.metadataOnly,1);
});
test('hash embeddings deterministic, normalized and relevant',()=>{
 const [a,b,c]=lexicalVectors(['adsorção metais pesados água','adsorcao metais pesados agua','galaxias estelares distantes']);
 assert.deepEqual(a,b);assert.ok(Math.abs(Math.hypot(...a)-1)<1e-5);assert.ok(a.reduce((s,v,i)=>s+v*c[i],0)<0.5);
});
test('partial source scope is never called full; bad vectors fall back',async()=>{
 const r=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover:async()=>result([source('10.1234/a',text,'body_excerpt')]),embedBatch:async inputs=>inputs.map(()=>[NaN,2])});
 assert.equal(r.embedding.neural,false);assert.equal(r.coverage.excerpts,1);assert.equal(r.similarity.evidence[0].textScope,'body_excerpt');
});
test('missing actual private model fails safely, without network',async()=>{
 const embedBatch=localEncoder({modelDir:'/nonexistent-plagia-model',timeoutMs:3000});
 await assert.rejects(embedBatch([text]));
});
test('bounded comparison budget retains evidence-first source and records omitted works',async()=>{
 const giant='medicina '.repeat(14000);
 const works=Array.from({length:24},(_,i)=>source('10.1234/x'+i,giant,'full_text'));works.push(source('10.1234/literal',text,'full_text'));
 const r=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover:async()=>result(works)});
 assert.equal(r.similarity.percent,100);assert.ok(r.coverage.truncatedByBudget>0);assert.ok(r.coverage.clipped>0);assert.equal(r.candidateRanking[0].doi,'10.1234/literal');
});
import {parseOpenBody,retrieveOpenBody} from '../experimental/on-demand/open-body.mjs';
test('PMC on-demand body validates DOI, individual license and scope; not stored',async()=>{
 const article='10.1234/a',base='<article><front><article-id pub-id-type="doi">'+article+'</article-id><license xlink:href="https://creativecommons.org/licenses/by/4.0/"><license-p>CC BY</license-p></license></front><body><p>'+('Pesquisa científica de metadados e fontes textuais. '.repeat(32))+text+'</p><fig>ignore figure</fig></body></article>';
 assert.equal(parseOpenBody(base,'10.1234/b'),null);assert.equal(parseOpenBody(base.replace('licenses/by/','licenses/by-nc/'),article),null);
 assert.equal(parseOpenBody(base.replace('<front>','<front><!ENTITY x SYSTEM "file:///etc/passwd">'),article),null);
 let calls=0;const work={...source(article,'abstract'),pmcid:'PMC123',openAccess:true};
 const hydrateWork=w=>retrieveOpenBody(w,{fetchImpl:async url=>{calls++;assert.equal(url,'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC123/fullTextXML');return new Response(base)}});
 const r=await analyzeOnDemand({text,approvedQuery:query,externalConsent:true},{discover:async()=>result([work]),hydrateWork});
 assert.equal(calls,1);assert.equal(r.coverage.fullTextRecovered,1);assert.equal(r.coverage.fullTexts,1);assert.equal(r.similarity.percent,100);assert.equal(r.similarity.evidence[0].license,'https://creativecommons.org/licenses/by/4.0/');assert.equal(r.similarity.evidence[0].bodyScope,'jats_body');
 assert.equal(await retrieveOpenBody({...work,pmcid:'../../private'},{fetchImpl:async()=>{throw Error('never')}}),null);
});
