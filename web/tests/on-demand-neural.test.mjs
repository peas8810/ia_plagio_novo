import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {analyzeOnDemand} from '../experimental/on-demand/pipeline.mjs';
import {localEncoder} from '../experimental/on-demand/local-encoder.mjs';
const cases=JSON.parse(fs.readFileSync(new URL('../experimental/on-demand/neural/benchmark_cases.json',import.meta.url),'utf8'));
const modelDir=process.env.PLAGIA_TEST_MODEL_DIR;
const python=process.env.PLAGIA_TEST_PYTHON;
const testText=cases[0].en;
const works=cases.slice(0,4).flatMap((c,i)=>[{doi:'10.1234/source'+i,title:c.id,abstract:c.source,textScope:'abstract'},{doi:'10.1234/hard'+i,title:c.id+' different claim',abstract:c.hard,textScope:'abstract'}]).map(x=>({...x,provider:'authored synthetic control'}));
test('neural review is separate from literal coverage, window is explicit',async()=>{
 const r=await analyzeOnDemand({text:testText},{localSearch:async()=>({works}),embedBatch:async x=>x.map(()=>[1,0])});
 assert.equal(r.semanticReview.length,8);assert.equal(r.semanticReview[0].classification,'candidate_for_human_review');
 assert.ok(r.semanticReview[0].window.document.startWord>=1);assert.equal(r.similarity.percent,0);assert.equal(r.embedding.dimensions,2);
});
test('zero neural vectors trigger lexical fallback and no semantic review',async()=>{
 const r=await analyzeOnDemand({text:testText},{localSearch:async()=>({works}),embedBatch:async x=>x.map(()=>[0,0])});
 assert.equal(r.embedding.neural,false);assert.equal(r.semanticReview.length,0);
});
test('real verified E5 worker and multilingual on-demand pipeline',{skip:!modelDir},async()=>{
 const embedBatch=localEncoder({modelDir,python:python||'python3',timeoutMs:120000});
 const r=await analyzeOnDemand({text:testText},{localSearch:async()=>({works}),embedBatch,encoderName:'intfloat/multilingual-e5-small ONNX INT8'});
 assert.equal(r.embedding.neural,true);assert.equal(r.embedding.dimensions,384);
 assert.equal(r.coverage.compared,8);assert.equal(r.external,'not_authorized');
 assert.ok(r.candidateRanking.slice(0,3).some(c=>c.doi==='10.1234/source0'));
 assert.equal(r.similarity.percent,0);assert.equal(r.semanticReview[0].classification,'candidate_for_human_review');
});
