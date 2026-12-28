// Experimental offline-first orchestrator. No route, persistence, deployment or paid calls.
// The existing comparison remains the only producer of literal/near-literal evidence.
import {researchQuery} from '../../lib/research-query.mjs';
import {compare} from '../../lib/similarity.mjs';
import {tokens} from '../../lib/stats.mjs';
import {reviewCandidates} from './nli/review.mjs';
const MAX_TEXT=100000, MAX_WORKS=180, MAX_SOURCE=100000, MAX_TOTAL=2000000, DIM=512, MAX_VECTOR_WINDOWS=4;
const scopeOrder={metadata:0,abstract:1,body_excerpt:2,full_text:3};
const validScope=x=>Object.hasOwn(scopeOrder,x)?x:'metadata';
export function proposeSearchTerms(text){
 if(typeof text!=='string'||text.length>MAX_TEXT)throw Error('invalid document');
 return researchQuery(text);
}
function approvedTerms(q){
 if(typeof q!=='string'||q.length>180||!/^\p{L}[\p{L}\p{M}]*(?: +\p{L}[\p{L}\p{M}]*){0,4}$/u.test(q.trim()))throw Error('approve 1–5 plain search terms');
 return q.trim();
}
function windows(text){
 const w=text.match(/\S+/gu)||[];
 if(!w.length)return [];
 const width=120, possible=Math.max(0,w.length-width);
 const offsets=[...new Set([0,Math.floor(possible/3),Math.floor(2*possible/3),possible])].slice(0,MAX_VECTOR_WINDOWS);
 return offsets.map(i=>({startWord:i+1,endWord:Math.min(i+width,w.length),text:w.slice(i,i+width).join(' ').slice(0,4000)}));
}
function hash(s){let h=2166136261;for(const c of s){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0}
export function lexicalVectors(texts){
 return texts.map(t=>{
  const w=t.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/\p{L}{3,}/gu)||[],v=new Float32Array(DIM);
  const features=[...w,...w.slice(1).map((x,i)=>w[i]+' '+x)];
  for(const s of features){const h=hash(s);v[h%DIM]+=(hash('sign:'+s)&1)?1:-1}
  const norm=Math.hypot(...v);return Array.from(v,n=>norm?n/norm:0);
 });
}
function normalizedVectors(rows,count,requireNonZero=false){
 if(!Array.isArray(rows)||rows.length!==count)throw Error('invalid vector count');
 const d=rows[0]?.length;
 if(!Number.isInteger(d)||d<2||d>4096)throw Error('invalid vector dimension');
 return rows.map(r=>{if(!Array.isArray(r)||r.length!==d||!r.every(x=>typeof x==='number'&&Number.isFinite(x)))throw Error('invalid vector');const n=Math.hypot(...r);if(!Number.isFinite(n)||requireNonZero&&n===0)throw Error('invalid norm');return r.map(x=>n?x/n:0)});
}
function cosine(a,b){return a.reduce((sum,x,i)=>sum+x*b[i],0)}
function maxCos(a,b){let best=-Infinity,di=-1,si=-1;for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){const c=cosine(a[i],b[j]);if(c>best){best=c;di=i;si=j}}return {priority:Math.max(-1,Math.min(1,best)),di,si}}
function cleanWorks(input){
 const map=new Map();
 for(const w of input.slice(0,MAX_WORKS*2)){
  if(!w||typeof w.doi!=='string'||!w.doi.trim()||typeof w.title!=='string')continue;
  const key=w.doi.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').toLowerCase();
  if(!key||key.length>512)continue;
  const source=typeof w.abstract==='string'?w.abstract:'';
  // No implicit promotion of an abstract or excerpt to full text.
  let scope=validScope(w.textScope);if(!source.trim())scope='metadata';
  const clipped=source.length>MAX_SOURCE;
  if(clipped&&scope==='full_text')scope='body_excerpt';
  const row={doi:key,title:w.title.slice(0,500),url:typeof w.url==='string'?w.url.slice(0,1000):'',provider:typeof w.provider==='string'?w.provider.slice(0,150):'unknown',scope,license:typeof w.license==='string'?w.license:null,bodyScope:typeof w.bodyScope==='string'?w.bodyScope:null,text:scope==='metadata'?'':source.slice(0,MAX_SOURCE),clipped};
  const old=map.get(key);
  if(!old||scopeOrder[row.scope]>scopeOrder[old.scope]||row.scope===old.scope&&row.text.length>old.text.length)map.set(key,row);
 }
 return [...map.values()].slice(0,MAX_WORKS);
}
function eightGramSet(text){
 const w=tokens(text),out=new Set();for(let i=0;i+8<=w.length;i++)out.add(w.slice(i,i+8).join(' '));return out;
}
function literalSeed(text,grams){const w=tokens(text);for(let i=0;i+8<=w.length;i++)if(grams.has(w.slice(i,i+8).join(' ')))return true;return false}
async function safeSearch(fn,q){
 if(typeof fn!=='function')return {works:[],providers:[],state:'not_configured'};
 try{const r=await fn(q);if(!Array.isArray(r?.works))throw Error('invalid result');const providers=Array.isArray(r.providers)?r.providers.map(x=>({name:String(x.name||'').slice(0,100),status:String(x.status||'unknown').slice(0,24)})):[];return {works:r.works,providers,state:providers.length&&providers.every(p=>p.status!=='ok')?'unavailable':'completed'}}catch{return {works:[],providers:[],state:'unavailable'}}
}
export async function analyzeOnDemand({text,approvedQuery,externalConsent=false},{discover,localSearch,hydrateWork,embedBatch,nliBatch,encoderName='configured private encoder'}={}){
 if(typeof text!=='string'||text.length<30||text.length>MAX_TEXT)throw Error('invalid document');
 // Terms sent to external discovery must be exactly the explicitly approved query.
 const query=externalConsent===true?approvedTerms(approvedQuery):null;
 const localQuery=proposeSearchTerms(text);
 const [local,external]=await Promise.all([localQuery?safeSearch(localSearch,localQuery):Promise.resolve({works:[],providers:[],state:'not_configured'}),query?safeSearch(discover,query):Promise.resolve({works:[],providers:[],state:'not_authorized'})]);
 // Only external public work identifiers are sent to the optional fixed-source hydrator.
 const eligible=external.works.filter(w=>w?.openAccess===true&&/^PMC\d+$/.test(w.pmcid||'')&&w.textScope!=='full_text').slice(0,3);
 const hydrated=typeof hydrateWork==='function'?await Promise.allSettled(eligible.map(async w=>{const extra=await hydrateWork(w);return extra&&['full_text','body_excerpt'].includes(extra.textScope)&&typeof extra.abstract==='string'&&extra.abstract.trim()?{...w,...extra,doi:w.doi,title:w.title,provider:w.provider,url:w.url}:null})): [];
 const additions=hydrated.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
 const candidates=cleanWorks([...additions,...local.works,...external.works]);
 const comparable=candidates.filter(c=>c.scope!=='metadata'&&tokens(c.text).length>=8);
 const documentWindows=windows(text), groups=comparable.map(c=>windows(c.text));
 const input=[...documentWindows,...groups.flat()].map(w=>w.text);
 let embedding={method:'lexical_hash_512',neural:false,status:'baseline'};
 let vectors;
 if(input.length&&embedBatch){
  try{vectors=normalizedVectors(await embedBatch(input),input.length,true);embedding={method:encoderName,neural:true,status:'configured_encoder',dimensions:vectors[0].length}}catch{embedding={...embedding,status:'encoder_unavailable_fallback'}}
 }
 if(!vectors&&input.length)vectors=normalizedVectors(lexicalVectors(input),input.length);
 const docVectors=(vectors||[]).slice(0,documentWindows.length);let offset=documentWindows.length;
 const grams=eightGramSet(text);
 const ranked=comparable.map((c,i)=>{
  const v=vectors.slice(offset,offset+groups[i].length);offset+=groups[i].length;
  const match=maxCos(docVectors,v),d=documentWindows[match.di],src=groups[i][match.si];
  return {...c,priority:match.priority,literalSeed:literalSeed(c.text,grams),nliPair:d&&src?[d.text,src.text]:null,semanticWindow:d&&src?{document:{startWord:d.startWord,endWord:d.endWord},source:{startWord:src.startWord,endWord:src.endWord}}:null};
 }).sort((a,b)=>Number(b.literalSeed)-Number(a.literalSeed)||b.priority-a.priority||a.doi.localeCompare(b.doi));
 // All retrieved texts within the fixed total budget are compared; literal evidence is
 // prioritized in the event of budget exhaustion, never thresholded by vector scores.
 const compared=[];let budget=MAX_TOTAL;
 for(const c of ranked){if(c.text.length>budget)continue;compared.push(c);budget-=c.text.length}
 const result=compared.length?compare(text,compared.map(c=>({title:c.title,doi:c.doi,url:c.url,text:c.text}))):null;
 const nliReview=await reviewCandidates(ranked,nliBatch,embedding.neural);
 const lookup=new Map(compared.map(c=>[c.doi,c]));
 const evidence=(result?.evidence||[]).map(e=>({...e,textScope:lookup.get(e.doi)?.scope,provider:lookup.get(e.doi)?.provider,license:lookup.get(e.doi)?.license,bodyScope:lookup.get(e.doi)?.bodyScope,vectorPriority:lookup.get(e.doi)?.priority}));
 return {method:'on_demand_shadow_v1',embedding,external:external.state,local:local.state,providers:[...local.providers,...external.providers],coverage:{fullTextAttempts:hydrated.length,fullTextRecovered:additions.length,retrieved:candidates.length,metadataOnly:candidates.filter(c=>c.scope==='metadata').length,insufficientText:candidates.length-comparable.length-candidates.filter(c=>c.scope==='metadata').length,comparable:comparable.length,compared:compared.length,fullTexts:compared.filter(c=>c.scope==='full_text').length,excerpts:compared.filter(c=>c.scope==='body_excerpt').length,abstracts:compared.filter(c=>c.scope==='abstract').length,clipped:compared.filter(c=>c.clipped).length,truncatedByBudget:ranked.length-compared.length,candidateLimitReached:local.works.length+external.works.length>MAX_WORKS},candidateRanking:ranked.map(({doi,title,provider,scope,priority,literalSeed})=>({doi,title,provider,textScope:scope,priority,literalSeed})),semanticReview:embedding.neural?ranked.filter(c=>c.semanticWindow).slice(0,10).map(c=>({doi:c.doi,title:c.title,textScope:c.scope,cosine:c.priority,window:c.semanticWindow,classification:'candidate_for_human_review'})):[],nliReview,similarity:result?{...result,evidence}:null,limitations:['Not a plagiarism verdict. Vector priority is not a similarity percentage.','Search coverage depends on accessible source texts and provider availability.','No evidence is not evidence of originality.','Semantic similarity may be high for unrelated or contradictory statements; sampled windows do not cover all passages.','NLI relations are uncalibrated review signals, not evidence of plagiarism or factual correctness.']};
}
