import {test} from 'node:test';import assert from 'node:assert/strict';
import {reviewRelation,reviewCandidates} from '../experimental/on-demand/nli/review.mjs';
import {localNLI} from '../experimental/on-demand/nli/local-nli.mjs';
import {localEncoder} from '../experimental/on-demand/local-encoder.mjs';
import {analyzeOnDemand} from '../experimental/on-demand/pipeline.mjs';
const dist=(e,n,c)=>({entailment:e,neutral:n,contradiction:c});
const row=(a,b=a)=>({status:'ok',forward:a,reverse:b});
const eq=row(dist(.95,.03,.02)),contra=row(dist(.01,.03,.96)),neutral=row(dist(.03,.95,.02));
const doc='Os módulos fotovoltaicos com cobertura ventilada apresentaram temperatura operacional menor durante o meio-dia.';
const works=Array.from({length:12},(_,i)=>({doi:'10.1234/nli'+i,title:'Synthetic control '+i,textScope:'abstract',abstract:'A cobertura ventilada reduziu a temperatura operacional dos módulos fotovoltaicos durante o meio-dia.',provider:'synthetic'}));
test('bidirectional agreement and abstention, not plagiarism decision',()=>{
 assert.equal(reviewRelation(eq).relation,'possible_equivalence');assert.equal(reviewRelation(contra).relation,'possible_contradiction');assert.equal(reviewRelation(neutral).relation,'neutral_relation');
 assert.equal(reviewRelation(row(dist(.95,.03,.02),dist(.15,.8,.05))).relation,'inconclusive');
 assert.equal(reviewRelation(row(dist(.40,.35,.25))).relation,'inconclusive');
 assert.equal(reviewRelation({status:'too_long'}).relation,'inconclusive');
 assert.throws(()=>reviewRelation(row(dist(NaN,0,0))));
 assert.throws(()=>reviewRelation(row(dist(.5,.5,.5))));
});
test('NLI reviews at most eight candidates, leaves literal coverage unchanged',async()=>{
 const opts={localSearch:async()=>({works}),embedBatch:async x=>x.map(()=>[1,0])};
 const base=await analyzeOnDemand({text:doc},opts);
 const out=await analyzeOnDemand({text:doc},{...opts,nliBatch:async pairs=>{assert.equal(pairs.length,8);assert.ok(pairs.every(p=>p.length===2&&p[0]===doc));return pairs.map(()=>contra)}});
 assert.equal(out.nliReview.reviewed,8);assert.equal(out.nliReview.eligible,12);assert.equal(out.nliReview.findings[0].relation,'possible_contradiction');
 assert.deepEqual(out.similarity,base.similarity);assert.ok(!JSON.stringify(out.nliReview).includes(doc));
});
test('malformed output and unavailable first stage fail closed',async()=>{
 const opts={localSearch:async()=>({works:works.slice(0,2)}),embedBatch:async x=>x.map(()=>[1,0])};
 assert.equal((await analyzeOnDemand({text:doc},{...opts,nliBatch:async()=>[]})).nliReview.status,'unavailable');
 const r=await analyzeOnDemand({text:doc},{...opts,embedBatch:async()=>{throw Error()},nliBatch:async()=>{throw Error('must not call')}});
 assert.equal(r.nliReview.status,'embedding_unavailable');
});
test('overlength pair is marked and never silently truncated',async()=>{
 const candidate={doi:'10.1234/a',title:'a',scope:'abstract',priority:.9,nliPair:['a','b'],semanticWindow:{document:{startWord:1,endWord:1},source:{startWord:1,endWord:1}}};
 const r=await reviewCandidates([candidate],async()=>[{status:'too_long'}],true);assert.equal(r.status,'abstained');assert.equal(r.findings[0].relation,'inconclusive');
});
const modelDir=process.env.PLAGIA_TEST_NLI_DIR, e5Dir=process.env.PLAGIA_TEST_MODEL_DIR, python=process.env.PLAGIA_TEST_PYTHON||'python3';
test('actual verified NLI, contradictions, cross-lingual and overlength',{skip:!modelDir},async()=>{
 const nli=localNLI({modelDir,python});
 const rows=await nli([['O tratamento reduziu a pressão arterial.','O tratamento aumentou a pressão arterial.'],['O tratamento reduziu a pressão arterial.','The treatment decreased blood pressure.'],['palavra '.repeat(480), 'palavra '.repeat(480)]]);
 assert.equal(reviewRelation(rows[0]).relation,'possible_contradiction');assert.equal(reviewRelation(rows[1]).relation,'possible_equivalence');assert.equal(rows[2].status,'too_long');
});
test('actual two-network pipeline keeps contradiction separate from literal matches',{skip:!modelDir||!e5Dir},async()=>{
 const text='O tratamento experimental reduziu a pressão arterial dos participantes durante o período de observação.';
 const w=[{doi:'10.1234/contradiction',title:'synthetic contradictory result',abstract:'O tratamento experimental aumentou a pressão arterial dos participantes durante o período de observação.',textScope:'abstract',provider:'authored'}];
 const result=await analyzeOnDemand({text},{localSearch:async()=>({works:w}),embedBatch:localEncoder({modelDir:e5Dir,python}),nliBatch:localNLI({modelDir,python})});
 assert.equal(result.embedding.neural,true);assert.equal(result.nliReview.status,'completed');assert.equal(result.nliReview.findings[0].relation,'possible_contradiction');
 assert.ok(result.similarity.percent>0);assert.equal(result.external,'not_authorized');
});
