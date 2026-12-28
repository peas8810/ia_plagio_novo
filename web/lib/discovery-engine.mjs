// Portable scientific discovery engine (Next.js and Supabase Edge).
// No metered AI calls. The input is only the previously disclosed search terms.
const MAX_RESULTS=180, TTL=5*60*1000, CACHE_BYTES=4*1024*1024, MAX_ENTRIES=64;
const PROVIDERS=['Crossref','OpenAlex','Europe PMC','DOAJ','DataCite','OpenAIRE','BDTD','SciELO (Crossref)'];
const list=x=>Array.isArray(x)?x:[];
const records=x=>{if(!Array.isArray(x))throw Error("Invalid provider response");return x};
const str=(x,max=500)=>typeof x==='string'?x.trim().slice(0,max):'';
const plain=(x,max=20000,inputMax=80000)=>str(x,inputMax).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const doiOf=x=>{const d=str(x,512).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').replace(/^doi:\s*/i,'');return /^10\.\d{4,9}\/[^\s<>]+$/i.test(d)?d.toLowerCase():''};
const doiUrl=d=>'https://doi.org/'+encodeURIComponent(d).replace(/%2F/gi,'/');
const year=x=>{const n=Number(x);return Number.isInteger(n)&&n>=1400&&n<=2100?n:null};
function inverted(index){if(!index||typeof index!=='object')return '';const words=[];for(const [w,positions] of Object.entries(index))for(const p of list(positions))if(Number.isInteger(p)&&p>=0&&p<5000)words[p]=w;return words.join(' ').slice(0,20000)}
export function planQueries(query){
 const words=Array.from(new Set(String(query).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu)||[])).slice(0,12);
 const primary=words.join(' ').slice(0,180).trim();
 // Two focused subsets; no new terms and no extra document text.
 const focused=words.length>=4?[words.slice(0,3).join(' '),words.slice(-3).join(' ')]:[];
 return {primary,focused:[...new Set(focused)].filter(q=>q&&q!==primary)};
}
function work(doi,title,journal,y,abstract,url,provider,extra={}){
 return {doi,title:str(title)||'Sem título',journal:str(journal),year:year(y),abstract:plain(abstract),url,provider,...extra};
}
function mkURL(base,params){return base+'?'+new URLSearchParams(params)}
async function lookup(name,query,limit,fetchJson){
 const n=String(limit);
 switch(name){
 case 'SciELO (Crossref)':
 case 'Crossref': {
  const d=await fetchJson(mkURL('https://api.crossref.org/works',{query,rows:n,filter:name==='Crossref'?'has-abstract:true':'prefix:10.1590,has-abstract:true',select:'DOI,title,abstract,container-title,issued'}));
  return records(d.message?.items).slice(0,limit).flatMap(m=>{const doi=doiOf(m.DOI);return doi?[work(doi,m.title?.[0],m['container-title']?.[0],m.issued?.['date-parts']?.[0]?.[0],m.abstract,doiUrl(doi),name)]:[]});
 }
 case 'OpenAlex': {
  const p={search:query,per_page:n,filter:'has_abstract:true',select:'id,doi,display_name,publication_year,primary_location,abstract_inverted_index'};
  const d=await fetchJson(mkURL('https://api.openalex.org/works',p));
  return records(d.results).slice(0,limit).flatMap(m=>{const doi=doiOf(m.doi);const id=/^https:\/\/openalex\.org\/W\d+$/.test(m.id||'')?m.id:'';return doi||id?[work(doi||id,m.display_name,m.primary_location?.source?.display_name,m.publication_year,inverted(m.abstract_inverted_index),doi?doiUrl(doi):id,name)]:[]});
 }
 case 'Europe PMC': {
  const d=await fetchJson(mkURL('https://www.ebi.ac.uk/europepmc/webservices/rest/search',{query:query+' HAS_ABSTRACT:Y',resultType:'core',format:'json',pageSize:n}));
  return records(d.resultList?.result).slice(0,limit).flatMap(m=>{const doi=doiOf(m.doi);const id=m.source&&m.id?'EPMC:'+str(m.source,30)+':'+str(m.id,100):'';return doi||id?[work(doi||id,m.title,m.journalTitle||m.journalInfo?.journal?.title,m.pubYear,m.abstractText,doi?doiUrl(doi):'https://europepmc.org/article/'+encodeURIComponent(m.source)+'/'+encodeURIComponent(m.id),name,{pmcid:/^PMC\d+$/.test(m.pmcid||'')?m.pmcid:undefined,openAccess:m.isOpenAccess==='Y'&&m.inEPMC==='Y'})]:[]});
 }
 case 'DOAJ': {
  const d=await fetchJson('https://doaj.org/api/v4/search/articles/'+encodeURIComponent(query)+'?pageSize='+n);
  return records(d.results).slice(0,limit).flatMap(m=>{if(!/^[a-f0-9]{32}$/i.test(m.id||''))return [];const b=m.bibjson||{};const doi=doiOf(list(b.identifier).find(x=>String(x?.type).toLowerCase()==='doi')?.id);return [work(doi||'DOAJ:'+m.id,b.title,b.journal?.title,b.year,b.abstract,doi?doiUrl(doi):'https://doaj.org/article/'+m.id,name)]});
 }
 case 'DataCite': {
  // Public API; plain tokens only; no Lucene query operators from user input.
  const terms=query.split(' ').map(w=>'"'+w+'"').join(' ');
  const d=await fetchJson(mkURL('https://api.datacite.org/dois',{query:terms,'page[size]':n}));
  return records(d.data).slice(0,limit).flatMap(m=>{const a=m.attributes||{},doi=doiOf(a.doi||m.id);if(!doi)return [];const abstract=list(a.descriptions).find(x=>x?.descriptionType==='Abstract')?.description;return [work(doi,a.titles?.[0]?.title,a.container?.title,a.publicationYear,abstract,doiUrl(doi),name)]});
 }
 case 'OpenAIRE': {
  const d=await fetchJson(mkURL('https://api.openaire.eu/graph/v4/research-products',{search:query,filter:'type:publication',select:'id,mainTitle,descriptions,pids,publicationDate,instances',page_size:n}));
  return records(d.results).slice(0,limit).flatMap(m=>{const id=str(m.id,150),title=str(m.mainTitle);if(!/^[a-zA-Z0-9_:.-]+$/.test(id)||!title)return [];const ds=[...new Set(list(m.pids).filter(p=>p?.scheme==='doi').map(p=>doiOf(p.value)).filter(Boolean))];const doi=ds.length===1?ds[0]:'';return [work(doi||'OpenAIRE:'+id,title,list(m.instances)[0]?.hostedBy?.value,String(m.publicationDate||'').slice(0,4),list(m.descriptions).filter(x=>typeof x==='string').sort((a,b)=>b.length-a.length)[0],doi?doiUrl(doi):'https://explore.openaire.eu/search/result?id='+encodeURIComponent(id),name)]});
 }
 case 'BDTD': {
  const d=await fetchJson(mkURL('https://bdtd.ibict.br/vufind/api/v1/search',{lookfor:query,type:'AllFields',limit:n}));
  return records(d.records).slice(0,limit).flatMap(m=>{const id=str(m.id,200),title=str(m.title);return /^[a-zA-Z0-9_.:-]+$/.test(id)&&title?[work('BDTD:'+id,title,'BDTD / IBICT',list(m.publicationDates)[0],typeof m.description==='string'?m.description:'','https://bdtd.ibict.br/vufind/Record/'+encodeURIComponent(id),name)]:[]});
 }
 default: return [];
 }
}
// Sparse lexical vectors: normalized term frequency, no learned semantic embedding.
function terms(text){return String(text).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]}
// Tokenize each candidate once, then retain only compact query-specific features.
function queryFeatures(q,work,includePairs=true){
 const title=terms(work.title),body=terms(work.abstract),t=new Set(title),b=new Set(body);
 const flags=q.map(x=>(t.has(x)?2:0)|(b.has(x)?1:0));
 if(!includePairs)return {flags,pairs:0};
 const wanted=new Set(q.slice(0,-1).map((x,i)=>x+' '+q[i+1])),found=new Set();
 // Include the terminal pair as in v31 to keep scores bit-for-bit compatible.
 for(const seq of [title,body])for(let i=0;i<seq.length;i++){
  const pair=seq[i]+' '+seq[i+1];if(wanted.has(pair))found.add(pair);
 }
 return {flags,pairs:found.size};
}
function lexicalScore(q,flags){
 if(!q.length)return 0;
 let dot=0,norm=0;for(const v of flags){dot+=v;norm+=v*v}
 return norm?dot*dot/(q.length*norm):0;
}
function rerankScore(q,{flags,pairs},idf){
 if(!q.length)return 0;
 let sum=0,matched=0;for(let i=0;i<q.length;i++){const w=idf.get(q[i])||1;sum+=w;matched+=w*(flags[i]&2?1:flags[i]&1?0.65:0)}
 return Math.min(1,0.8*matched/sum+0.2*pairs/Math.max(1,q.length-1));
}
export function lexicalRelevance(query,work){
 const q=[...new Set(terms(query))];return lexicalScore(q,queryFeatures(q,work,false).flags);
}
export function rerankRelevance(query,work,idf=new Map()){
 const q=[...new Set(terms(query))];return rerankScore(q,queryFeatures(q,work),idf);
}
// Same score, tie-breaker and public result shape; no learned embeddings implied.
export function rankCandidates(query,corpus){
 const q=[...new Set(terms(query))],df=Array(q.length).fill(0);
 const features=corpus.map(v=>{const f=queryFeatures(q,v.work);f.flags.forEach((flag,i)=>{if(flag)df[i]++});return f});
 const idf=new Map(q.map((x,i)=>[x,1+Math.log((corpus.length+1)/(df[i]+1))]));
 return corpus.map((v,i)=>({...v,rank:v.score+0.008*lexicalScore(q,features[i].flags)+0.012*rerankScore(q,features[i],idf)}));
}
async function enrich(w,fetchImpl){
 const res=await fetchImpl('https://www.ebi.ac.uk/europepmc/webservices/rest/'+w.pmcid+'/fullTextXML',{signal:AbortSignal.timeout(6500),cache:'no-store'});
 if(!res.ok||!res.body)return;
 const reader=res.body.getReader(),decoder=new TextDecoder();let bytes=0,xml='';
 try{while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.length;if(bytes>1500000){await reader.cancel();return}xml+=decoder.decode(chunk.value,{stream:true})}xml+=decoder.decode()}finally{reader.releaseLock()}
 const body=xml.match(/<body(?:\s[^>]*)?>([\s\S]*?)<\/body>/i)?.[1];if(!body)return;
 const excerpt=plain(body.replace(/<(?:ref-list|table-wrap|fig|supplementary-material)\b[^>]*>[\s\S]*?<\/(?:ref-list|table-wrap|fig|supplementary-material)>/gi,' ').replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,' '),40000);
 if(excerpt.length>=500){w.abstract=(w.abstract+' '+excerpt).slice(0,45000);w.textScope='body_excerpt'}
}
async function hashKey(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
export function createDiscoveryEngine({fetchImpl=fetch,now=()=>Date.now()}={}){
 const cache=new Map(),pending=new Map();let cacheBytes=0;
 const drop=k=>{const old=cache.get(k);if(old){cacheBytes-=old.bytes;cache.delete(k)}};
 async function runJob(name,q,n){
  // Cache only public source results, never manuscripts or cleartext query keys.
  const key=await hashKey(JSON.stringify([name,q,n]));
  const old=cache.get(key);if(old&&old.expires>now()){cache.delete(key);cache.set(key,old);return old.data}if(old)drop(key);
  if(pending.has(key))return pending.get(key);
  const task=(async()=>{
   const fetchJson=async url=>{const res=await fetchImpl(url,{cache:'no-store',signal:AbortSignal.timeout(8500)});if(!res.ok)throw new Error('Provider unavailable: '+res.status);const reader=res.body?.getReader();if(!reader)throw Error('Empty provider response');let size=0,body='';const decoder=new TextDecoder();try{while(true){const c=await reader.read();if(c.done)break;size+=c.value.length;if(size>2500000){await reader.cancel();throw Error('Provider response too large')}body+=decoder.decode(c.value,{stream:true})}body+=decoder.decode()}finally{reader.releaseLock()}return JSON.parse(body)};
   const data=await lookup(name,q,n,fetchJson);const bytes=new TextEncoder().encode(JSON.stringify(data)).length;
   if(bytes<=CACHE_BYTES/2){drop(key);while(cache.size>=MAX_ENTRIES||cacheBytes+bytes>CACHE_BYTES)drop(cache.keys().next().value);cache.set(key,{data,bytes,expires:now()+TTL});cacheBytes+=bytes}
   return data;
  })();pending.set(key,task);try{return await task}finally{pending.delete(key)}
 }
 return async function searchWorks(query){
  const {primary,focused}=planQueries(query);
  if(primary.length<3)return {works:[],providers:PROVIDERS.map(name=>({name,status:'unavailable'})),scope:'metadata_abstracts_and_available_open_access_excerpts'};
  const jobs=PROVIDERS.map(name=>({name,q:primary,n:20}));
  if(focused[0])jobs.push({name:'Crossref',q:focused[0],n:10});
  if(focused[1])jobs.push({name:'Europe PMC',q:focused[1],n:10});
  const results=await Promise.allSettled(jobs.map(j=>runJob(j.name,j.q,j.n)));
  const status=new Map(PROVIDERS.map(n=>[n,'unavailable'])),merged=new Map();
  results.forEach((r,i)=>{
   if(r.status!=='fulfilled')return;status.set(jobs[i].name,'ok');
   r.value.forEach((w,rank)=>{
    const id=w.doi.toLowerCase(),prev=merged.get(id),score=1/(60+rank+1);
    if(!prev){merged.set(id,{work:{...w},providers:new Set([w.provider]),score});return}
    prev.score+=score;prev.providers.add(w.provider);
    const best=prev.work;if(w.abstract.length>best.abstract.length)best.abstract=w.abstract;
    if(!best.journal)best.journal=w.journal;if(!best.year)best.year=w.year;
    if(w.openAccess&&w.pmcid){best.openAccess=true;best.pmcid=w.pmcid}
   });
  });
  const ranked=rankCandidates(primary,[...merged.values()]);
  const works=ranked.sort((a,b)=>b.rank-a.rank||Number(!!b.work.abstract)-Number(!!a.work.abstract)).slice(0,MAX_RESULTS).map(v=>({...v.work,provider:[...v.providers].join(' + ')}));
  await Promise.allSettled(works.filter(w=>w.openAccess&&w.pmcid).slice(0,3).map(w=>enrich(w,fetchImpl)));
  return {works:works.map(w=>({...w,textScope:w.textScope||(w.abstract?'abstract':'metadata')})),providers:[...status].map(([name,status])=>({name,status})),scope:'metadata_abstracts_and_available_open_access_excerpts'};
 };
}

