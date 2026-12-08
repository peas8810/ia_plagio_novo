import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compare} from '../lib/similarity.mjs';
const sum=spans=>spans.reduce((n,s)=>n+s.end-s.position+1,0);
test('document highlighting covers exactly the measured matching positions',()=>{
 const text='pesquisadores avaliaram propriedades mecânicas mediante ensaios laboratoriais controlados utilizando materiais poliméricos reciclados';
 const r=compare(text,[{title:'literal',text},{title:'near',text:text.replace('mediante','através')}]);
 for(const e of r.evidence){assert.equal(sum(e.coverageSpans),e.matchedWords);assert.equal(sum(e.coverageSpans.filter(s=>s.kind==='literal')),e.literalWords)}
 assert.ok(r.evidence[1].coverageSpans.every(s=>s.end<5||s.position>5));
});
test('100 deterministic synthetic coverage cases: exact, disjoint, unrelated, scattered and edited',()=>{
 for(let k=0;k<100;k++){
  const words=Array.from({length:120},(_,i)=>'term'+k+'item'+i);
  const text=words.join(' '),kind=k%5;
  let sources,expected;
  if(kind===0){const i=k%70,n=8+k%30;sources=[{title:'A',text:words.slice(i,i+n).join(' ')}];expected=n}
  else if(kind===1){sources=[{title:'A',text:words.slice(10,30).join(' ')},{title:'B',text:words.slice(20,45).join(' ')}];expected=35}
  else if(kind===2){sources=[{title:'A',text:Array.from({length:50},(_,i)=>'unrelated'+k+'word'+i).join(' ')}];expected=0}
  else if(kind===3){sources=[{title:'A',text:[...words].reverse().join(' ')}];expected=0}
  else{const part=words.slice(20,32);part[5]='replacement'+k;sources=[{title:'A',text:part.join(' ')}];expected=11}
  const r=compare(text,sources);assert.equal(r.matched,expected,'case '+k);
  for(const e of r.evidence)assert.equal(sum(e.coverageSpans),e.matchedWords,'coverage spans '+k);
 }
});
