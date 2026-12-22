import {tokens,describe} from './stats.mjs';
import {fingerprintComparison} from './fingerprint.mjs';
// A literal match covers eight consecutive normalized tokens. Near-literal matches
// require 11/12 identical tokens in order and count only actually matching positions.
function coverageSpans(hit,exact){const spans=[];let start=0;while(start<hit.length){if(!hit[start]){start++;continue}const kind=exact[start]?'literal':'near_literal';let end=start+1;while(end<hit.length&&hit[end]&&!!exact[end]===!!exact[start])end++;spans.push({position:start+1,end,kind});start=end}return spans}
export function compare(text,sources){
 const w=tokens(text),covered=new Uint8Array(w.length),literal=new Uint8Array(w.length),evidence=[];
 let remaining=1200,limited=false;const sourceResults=[];const indexes=new Map(),seeds=new Map(),windows8=[],wordCounts=new Map();for(const t of w)wordCounts.set(t,(wordCounts.get(t)||0)+1);const add=(m,k,i)=>{let a=m.get(k);if(!a)m.set(k,a=[]);a.push(i)};
 for(let i=0;i+8<=w.length;i++){const k=w.slice(i,i+8).join(' ');windows8.push(k);add(indexes,k,i)}
 for(let i=0;i+6<=w.length;i++)add(seeds,w.slice(i,i+6).join(' '),i);
 for(const s of sources){
  const sw=tokens(s.text),hit=new Uint8Array(w.length),localLiteral=new Uint8Array(w.length),examples=[],ranges=[];let longestRun=0,rangeCount=0,nearLimited=false;const frequencies=new Map();for(const t of sw)frequencies.set(t,(frequencies.get(t)||0)+1);let commonWords=0;for(const [t,n] of frequencies)commonWords+=Math.min(n,wordCounts.get(t)||0);
  const record=(i,j,n,kind)=>{const offsets=[];for(let k=0;k<n;k++)if(w[i+k]===sw[j+k]){hit[i+k]=1;covered[i+k]=1;offsets.push(k);if(kind==='literal')localLiteral[i+k]=literal[i+k]=1}
   if(kind==='literal')longestRun=Math.max(longestRun,n);
   rangeCount++;if(ranges.length<120&&remaining>0){remaining--;const len=Math.min(n,48);ranges.push({position:i+1,end:i+n,sourcePosition:j+1,sourceEnd:j+n,document:w.slice(i,i+len).join(' '),source:sw.slice(j,j+len).join(' '),kind,matchedOffsets:kind==='near_literal'?offsets:undefined,truncated:n>len})}
  };
  const first=new Map();for(let j=0;j+8<=sw.length;j++){const k=sw.slice(j,j+8).join(' ');if(indexes.has(k)&&!first.has(k))first.set(k,j)}
  for(let i=0;i+8<=w.length;i++){if(localLiteral[i+7])continue;const j=first.get(windows8[i]);if(j===undefined)continue;let n=8;while(i+n<w.length&&j+n<sw.length&&w[i+n]===sw[j+n])n++;record(i,j,n,'literal')}
  const tested=new Set();let budget=12000;
  for(let j=0;j+6<=sw.length&&budget>0;j++){const candidates=seeds.get(sw.slice(j,j+6).join(' '));if(!candidates)continue;if(candidates.length>32){nearLimited=true;continue}for(const k of candidates){for(const off of [0,6]){const i=k-off,l=j-off;if(i<0||l<0||i+12>w.length||l+12>sw.length)continue;if(hit.subarray(i,i+12).every(Boolean))continue;const pair=i+':'+l;if(tested.has(pair))continue;tested.add(pair);if(--budget<0){nearLimited=true;break;}let identical=0,newMatches=0;for(let t=0;t<12;t++)if(w[i+t]===sw[l+t]){identical++;if(!hit[i+t])newMatches++}if(newMatches&&identical===11&&new Set(w.slice(i,i+12).filter(t=>t.length>=4)).size>=5)record(i,l,12,'near_literal')}}}
  const matchedWords=hit.reduce((a,b)=>a+b,0);const omittedRanges=rangeCount-ranges.length;nearLimited=nearLimited||budget<=0;limited=limited||nearLimited||omittedRanges>0;const meta={title:s.title,doi:s.doi,url:s.url,words:sw.length,status:sw.length>=8?'compared':'insufficient_text',commonWords,matchedWords,literalWords:localLiteral.reduce((a,b)=>a+b,0),percent:sw.length>=8&&w.length?100*matchedWords/w.length:null,longestRun,grouping:longestRun>=24?'high':longestRun>=12?'moderate':matchedWords?'low':'none',rangeCount,omittedRanges,nearLimited};sourceResults.push(meta);if(matchedWords){ranges.sort((a,b)=>a.position-b.position||a.sourcePosition-b.sourcePosition);evidence.push({...meta,ranges,examples:ranges.slice(0,5),coverageSpans:coverageSpans(hit,localLiteral)})}
 }
 const blocks=[];for(let i=0;i<w.length;i+=100){const b=covered.slice(i,i+100),matched=b.reduce((a,c)=>a+c,0);blocks.push({index:i/100+1,words:b.length,matched,percent:100*matched/b.length})}
 const matched=covered.reduce((a,c)=>a+c,0),literalMatched=literal.reduce((a,c)=>a+c,0);
 const top=evidence.slice().sort((a,b)=>b.matchedWords-a.matchedWords)[0],source=top&&sources.find(s=>s.doi?top.doi===s.doi:s.title===top.title);
 const fingerprint=source&&top.matchedWords>=30?fingerprintComparison(text,source.text):null;
 return {fingerprint,methodology:'5.0-deepscan',sourceResults,limited,words:w.length,matched,literalMatched,nearAdditional:matched-literalMatched,percent:w.length&&sourceResults.some(s=>s.status==='compared')?100*matched/w.length:null,sourcesCompared:sourceResults.filter(s=>s.status==='compared').length,distribution:describe(blocks.map(b=>b.percent)),blocks,evidence:evidence.sort((a,b)=>b.matchedWords-a.matchedWords)};
}

