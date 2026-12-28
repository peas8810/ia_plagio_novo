import fs from 'node:fs';import {lexicalVectors} from '../pipeline.mjs';
const cases=JSON.parse(fs.readFileSync(new URL('./benchmark_cases.json',import.meta.url)));
const fields=['source','paraphrase','en','es','hard'],vec=lexicalVectors(cases.flatMap(c=>fields.map(k=>c[k])));
const cand=[...cases.map((_,i)=>i*5),...cases.map((_,i)=>i*5+4)];
const dot=(a,b)=>a.reduce((z,x,i)=>z+x*b[i],0),top1={paraphrase:0,en:0,es:0},top3={...top1};
for(let i=0;i<cases.length;i++)for(let k=1;k<=3;k++){
 const ranked=cand.map((idx,j)=>({j,s:dot(vec[i*5+k],vec[idx])})).sort((a,b)=>b.s-a.s||a.j-b.j);
 const rank=ranked.findIndex(x=>x.j===i)+1;top1[fields[k]]+=rank===1;top3[fields[k]]+=rank<=3;
}
console.log(JSON.stringify({method:'lexical_hash_512',queries:cases.length*3,candidates:cand.length,retrieval_top1:top1,retrieval_top3:top3},null,2));
