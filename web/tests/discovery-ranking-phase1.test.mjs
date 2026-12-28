import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankCandidates} from '../lib/discovery-engine.mjs';
// Independent reference of production v31 scoring; no network or client data.
const terms=text=>String(text).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
function legacy(query,corpus){
 const q=[...new Set(terms(query))],idf=new Map();
 for(const x of q){let df=0;for(const v of corpus)if(new Set(terms(v.work.title+' '+v.work.abstract)).has(x))df++;idf.set(x,1+Math.log((corpus.length+1)/(df+1)))}
 return corpus.map(v=>{
  const title=terms(v.work.title),body=terms(v.work.abstract),t=new Set(title),b=new Set(body);
  let dot=0,norm=0,sum=0,matched=0;
  for(const x of q){const n=(t.has(x)?2:0)+(b.has(x)?1:0),w=idf.get(x)||1;dot+=n;norm+=n*n;sum+=w;matched+=w*(t.has(x)?1:b.has(x)?0.65:0)}
  const adjacent=new Set([...title.map((x,i)=>x+' '+title[i+1]),...body.map((x,i)=>x+' '+body[i+1])]);
  const pairs=q.slice(0,-1).filter((x,i)=>adjacent.has(x+' '+q[i+1])).length;
  const lexical=norm?dot*dot/(q.length*norm):0;
  const rerank=q.length?Math.min(1,0.8*matched/sum+0.2*pairs/Math.max(1,q.length-1)):0;
  return {...v,rank:v.score+0.008*lexical+0.012*rerank};
 });
}
test('scores match production formula across languages and candidate sizes',()=>{
 const words=['adsorção','águas','metais','water','metal','cáncer','salud','quantum','undefined','research','science','dados'];
 for(let k=0;k<50;k++){
  const corpus=Array.from({length:30},(_,i)=>({score:(i+1)/100,work:{title:words.slice(i%10,i%10+3).join(' '),abstract:Array.from({length:30+i},(_,j)=>words[(i*7+j*(k+1)+k)%words.length]).join(' ')}}));
  const q=k%7===0?'':words.slice(k%7,k%7+5).join(' ');
  assert.deepEqual(rankCandidates(q,corpus),legacy(q,corpus));
 }
});
test('web and deployed-edge source files remain identical',()=>{
 assert.equal(readFileSync(new URL('../lib/discovery-engine.mjs',import.meta.url),'utf8'),readFileSync(new URL('../database/edge/discovery-engine.mjs',import.meta.url),'utf8'));
});
// Opt-in microbenchmark: local CPU, synthetic candidates, never calls providers.
if(process.env.PLAGIA_BENCHMARK==='1')test('microbenchmark of ranking only (no timing assertion)',()=>{
 const words=['adsorção','águas','metais','water','metal','cáncer','salud','quantum','research','science','dados','material'];
 const query=words.join(' ');
 const corpus=Array.from({length:160},(_,i)=>({score:(i+1)/200,work:{title:words.slice(i%8,i%8+3).join(' '),abstract:Array.from({length:1500},(_,j)=>words[(i*7+j+Math.floor(j/11))%words.length]).join(' ')}}));
 const times={reference:[],optimized:[]};
 assert.deepEqual(rankCandidates(query,corpus),legacy(query,corpus));
 for(let i=0;i<7;i++)for(const [name,fn] of (i%2?[['optimized',rankCandidates],['reference',legacy]]:[['reference',legacy],['optimized',rankCandidates]])){
  const start=performance.now();fn(query,corpus);times[name].push(performance.now()-start);
 }
 const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
 console.log(JSON.stringify({candidates:corpus.length,tokensPerAbstract:1500,referenceMs:median(times.reference),optimizedMs:median(times.optimized)}));
});
