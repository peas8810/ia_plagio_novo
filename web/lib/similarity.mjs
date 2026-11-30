import {tokens,describe} from './stats.mjs';
// A literal match covers eight consecutive normalized tokens. Near-literal matches
// require 11/12 identical tokens in order and count only actually matching positions.
export function compare(text,sources){
 const w=tokens(text),covered=new Uint8Array(w.length),literal=new Uint8Array(w.length),evidence=[];
 const indexes=new Map(),seeds=new Map();const add=(m,k,i)=>{let a=m.get(k);if(!a)m.set(k,a=[]);a.push(i)};
 for(let i=0;i+8<=w.length;i++)add(indexes,w.slice(i,i+8).join(' '),i);
 for(let i=0;i+6<=w.length;i++)add(seeds,w.slice(i,i+6).join(' '),i);
 for(const s of sources){
  const sw=tokens(s.text),hit=new Uint8Array(w.length),examples=[];
  const record=(i,j,n,kind)=>{for(let k=0;k<n;k++)if(w[i+k]===sw[j+k]){hit[i+k]=1;covered[i+k]=1;if(kind==='literal')literal[i+k]=1}if(examples.length<5&&!examples.some(e=>Math.abs(e.position-i-1)<8))examples.push({position:i+1,document:w.slice(i,i+n).join(' '),source:sw.slice(j,j+n).join(' '),kind})};
  const seen=new Set();
  for(let j=0;j+8<=sw.length;j++){const k=sw.slice(j,j+8).join(' ');if(seen.has(k))continue;seen.add(k);for(const i of indexes.get(k)||[])record(i,j,8,'literal')}
  const tested=new Set();let budget=12000;
  for(let j=0;j+6<=sw.length&&budget>0;j++){const candidates=seeds.get(sw.slice(j,j+6).join(' '));if(!candidates||candidates.length>32)continue;for(const k of candidates){for(const off of [0,6]){const i=k-off,l=j-off;if(i<0||l<0||i+12>w.length||l+12>sw.length)continue;if(covered[i]&&covered[i+11])continue;const pair=i+':'+l;if(tested.has(pair))continue;tested.add(pair);if(--budget<0)break;let identical=0;for(let t=0;t<12;t++)if(w[i+t]===sw[l+t])identical++;if(identical===11&&new Set(w.slice(i,i+12).filter(t=>t.length>=4)).size>=5)record(i,l,12,'near_literal')}}}
  const matchedWords=hit.reduce((a,b)=>a+b,0);if(matchedWords)evidence.push({title:s.title,doi:s.doi,url:s.url,matchedWords,examples});
 }
 const blocks=[];for(let i=0;i<w.length;i+=100){const b=covered.slice(i,i+100),matched=b.reduce((a,c)=>a+c,0);blocks.push({index:i/100+1,words:b.length,matched,percent:100*matched/b.length})}
 const matched=covered.reduce((a,c)=>a+c,0),literalMatched=literal.reduce((a,c)=>a+c,0);
 return {words:w.length,matched,literalMatched,nearAdditional:matched-literalMatched,percent:w.length?100*matched/w.length:null,sourcesCompared:sources.filter(s=>tokens(s.text).length>=8).length,distribution:describe(blocks.map(b=>b.percent)),blocks,evidence:evidence.sort((a,b)=>b.matchedWords-a.matchedWords)};
}
