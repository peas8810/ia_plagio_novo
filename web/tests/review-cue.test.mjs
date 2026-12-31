import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewCue} from '../lib/review-cue.mjs';
import {compare} from '../lib/similarity.mjs';
for (const [a,b,l,expected] of [
 ['12 pessoas','14 pessoas','pt-BR','os números'],['não reduziu','reduziu','pt','a negação'],
 ['never reached 20','reached 21','en-US','numbers and negation'],
 ['sin cambios','con cambios','es','la negación'],
 ['no laboratório','em laboratório','pt',''],['15 pessoas','15 pacientes','pt','']
]) test(a,()=>{const cue=reviewCue(a,b,l);expected?assert.ok(cue.includes(expected)):assert.equal(cue,'')});
test('near literal evidence preserves score',()=>{
 const a='o grupo experimental apresentou melhora em 15 pacientes durante o primeiro ano';
 const b=a.replace('15','25');
 const result=compare(a,[{text:b,title:'control'}]);
 const range=result.evidence[0].ranges.find(r=>r.kind==='near_literal');
 assert.ok(range);assert.match(reviewCue(range.document,range.source,'pt'),/números/);
 assert.equal(result.matched,11);
});

for (const [a,b,l,key] of [
 ['a taxa aumentou','a taxa diminuiu','pt','variação'],
 ['yield increased','yield decreased','en','direction'],
 ['el índice aumentó','el índice disminuyó','es','sentido'],
 ['p < 0,05','p > 0,05','pt','sinais'],
 ['+12%','−12%','pt','sinais'],
 ['p <= 0.05','p ≤ 0.05','en',''],
 ['-5','−5','pt',''],
 ['rose and fell','fell and rose','en',''],
 ['aumentou','subiu','pt','']
]) test(a+' vs '+b,()=>{const cue=reviewCue(a,b,l);key?assert.ok(cue.includes(key)):assert.equal(cue,'')});
test('negation remains visible with opposite trends',()=>assert.match(reviewCue('não aumentou','diminuiu','pt'),/negação/));
test('near literal change of direction preserves matched tokens',()=>{
 const a='o grupo experimental apresentou melhora em 15 pacientes durante o primeiro ano e a taxa aumentou muito no período seguinte';
 const b=a.replace('aumentou','diminuiu');
 const result=compare(a,[{text:b,title:'control'}]);
 const range=result.evidence[0].ranges.find(r=>r.kind==='near_literal');
 assert.ok(range);assert.match(reviewCue(range.document,range.source,'pt'),/variação/);
});
