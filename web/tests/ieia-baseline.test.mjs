import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FEATURES,fitBaseline,scoreBaseline,vector} from '../scripts/ieia-baseline.mjs';
const x=n=>FEATURES.map((_,i)=>n+i*.01);
const train=[{x:x(0),label:'human'},{x:x(.1),label:'human'},{x:x(2),label:'ai'},{x:x(2.1),label:'ai'}];
test('baseline fits a synthetic separable fixture, not scientific validity',()=>{const m=fitBaseline(train);assert.ok(scoreBaseline(m,x(.05))<.5);assert.ok(scoreBaseline(m,x(2.05))>.5);assert.deepEqual(m.trainingCounts,{human:2,ai:2});assert.deepEqual(m,fitBaseline(train))});
test('baseline abstains on invalid vectors and missing profiles',()=>{const m=fitBaseline(train);assert.equal(scoreBaseline(m,null),null);assert.equal(scoreBaseline(m,[1]),null);assert.equal(scoreBaseline(m,x(1).map(()=>NaN)),null);assert.equal(vector({features:null}),null)});
test('hybrids are not treated as binary labels',()=>{assert.deepEqual(fitBaseline([...train,{x:x(999),label:'hybrid'}]),fitBaseline(train))});
test('cannot train on only one class',()=>assert.throws(()=>fitBaseline(train.filter(r=>r.label==='human'))));
