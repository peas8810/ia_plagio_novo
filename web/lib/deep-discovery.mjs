// DeepScan 6: explicit public identity hints, no manuscript or customer identifier sent to providers.
const MAX_TEXT=100000, MAX_PDF=2*1024*1024, MAX_PAGES=35;
const UJN=new Set(['ujn.ojsbr.com','remunom.ojsbr.com','jrnm.ojsbr.com','rsv.ojsbr.com','publisherujn.com','jirrs.org.uk','www.jirrs.org.uk']);
const PUBLIC_PDF=new Set([...UJN,'www.scielo.br','scielo.br','www.scielo.org','scielo.org','acervomais.com.br','periodicosbrasil.emnuvens.com.br','ojs.revistacontribuciones.com']);
const normalize=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const doi=s=>{const d=String(s||'').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').replace(/^doi:\s*/i,'').replace(/[.,;]+$/,'');return /^10\.\d{4,9}\/[a-z0-9._;()/:-]{1,200}$/i.test(d)?d.toLowerCase():''};
const doiURL=d=>'https://doi.org/'+encodeURIComponent(d).replace(/%2F/g,'/');
const clean=(s,n)=>typeof s==='string'?s.replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
function textHTML(s){return String(s||'').replace(/<!--[^]*?-->/g,' ').replace(/<(script|style|nav|footer|header)\b[^>]*>[^]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[0-9a-f]+);/gi,m=>{const n=m.startsWith('&#x')?parseInt(m.slice(3,-1),16):m.startsWith('&#')?parseInt(m.slice(2,-1),10):0;return n>0&&n<=0x10ffff?String.fromCodePoint(n):({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '}[m]||' ')}).replace(/\s+/g,' ').trim()}
export function identityHints(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||value.consent!==true)return {};
 const title=clean(value.title,300),phrase=clean(value.phrase,180),d=doi(value.doi);
 return {title:normalize(title).length>=4?title:'',doi:d,phrase:normalize(phrase).length>=6?phrase:''};
}
export function suggestIdentity(text){
 const head=String(text||'').slice(0,3000).split(/\n+/).map(v=>v.trim()).filter(Boolean);
 const title=head.slice(0,8).find(v=>v.length>=24&&v.length<=300&&normalize(v).length>=4&&!/^(?:resumo|abstract|introdução|introduction|keywords|palavras.chave|revista|journal|doi|issn|https?:)/i.test(v)&&!/@|orcid|\b(et al|universidade|faculdade)\b/i.test(v))||'';
 // Only DOI above the first abstract heading, never citations in the bibliography.
 const front=String(text||'').slice(0,2500).split(/(?:^|\n)\s*(?:resumo|abstract|introdução|introduction)\b/i)[0];
 return {title,doi:doi(front.match(/(?:https?:\/\/doi\.org\/|\bdoi\s*:\s*)(10\.\d{4,9}\/[a-z0-9._;()/:-]+)/i)?.[1]),phrase:''};
}
export function titleMatch(a,b){const x=normalize(a),y=normalize(b);if(x.length<4||y.length<4)return 0;if(x.join(' ')===y.join(' '))return 1;const A=new Set(x),B=new Set(y);let n=0;for(const t of A)if(B.has(t))n++;return 2*n/(A.size+B.size)}
function publicURL(raw,hosts=PUBLIC_PDF){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!hosts.has(u.hostname)||u.hash||u.search||!/^\/(?:[^/]+\/)*(?:article\/(?:view|download)\/\d+(?:\/\d+){0,3}\/?|[a-zA-Z0-9_.-]+\.pdf)$/.test(u.pathname))return null;return u.href}catch{return null}}
export const safePublicPDF=publicURL;
const cc=s=>/^(?:cc[- ]?(?:by(?:[- ]?(?:sa|nd))?|0)(?:[- ]?\d(?:\.\d)?)?|https?:\/\/creativecommons\.org\/(?:licenses\/by(?:-sa|-nd)?\/|publicdomain\/zero\/)\d(?:\.\d)?\/?(?:legalcode|deed(?:\.[a-z-]+)?)?)(?:\s*)$/i.test(String(s||''));
async function bounded(url,fetchImpl,{max=1500000,ms=6000,kind='text'}={}){
 // No redirects (especially to internal services); fixed API URLs and exact public allowlist.
 const r=await fetchImpl(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(ms)});
 if(!r.ok||!r.body||Number(r.headers.get('content-length')||0)>max)throw Error('unavailable');
 const chunks=[];let n=0;const reader=r.body.getReader();try{while(true){const c=await reader.read();if(c.done)break;n+=c.value.length;if(n>max){await reader.cancel();throw Error('size limit')}chunks.push(c.value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 if(kind==='bytes')return bytes;
 const s=new TextDecoder().decode(bytes);return kind==='json'?JSON.parse(s):s;
}
const api=(url,params)=>url+'?'+new URLSearchParams(params);
const crossref=(d)=>({doi:doi(d.DOI),title:clean(d.title?.[0],500),journal:clean(d['container-title']?.[0],500),year:d.issued?.['date-parts']?.[0]?.[0]||null,abstract:textHTML(d.abstract).slice(0,20000),url:doiURL(doi(d.DOI)),provider:'Crossref · identidade',textScope:d.abstract?'abstract':'metadata',links:[...(Array.isArray(d.link)?d.link.map(x=>x.URL):[]),d.resource?.primary?.URL,d.URL].filter(Boolean),licensed:(Array.isArray(d.license)?d.license:[]).some(x=>cc(x.URL))});
const epmc=m=>({doi:doi(m.doi)||'EPMC:'+String(m.source)+':'+String(m.id),title:clean(m.title,500),journal:clean(m.journalTitle||m.journalInfo?.journal?.title,500),year:Number(m.pubYear)||null,abstract:textHTML(m.abstractText).slice(0,20000),url:doi(m.doi)?doiURL(doi(m.doi)):'https://europepmc.org/article/'+encodeURIComponent(m.source)+'/'+encodeURIComponent(m.id),provider:'Europe PMC · identidade',textScope:m.abstractText?'abstract':'metadata',pmcid:/^PMC\d+$/.test(m.pmcid||'')?m.pmcid:undefined,openAccess:m.isOpenAccess==='Y'&&m.inEPMC==='Y'});
const valid=w=>w.doi&&w.title;
async function xmlFull(w,fetchImpl){if(!w.openAccess||!/^PMC\d+$/.test(w.pmcid||''))return null;const xml=await bounded('https://www.ebi.ac.uk/europepmc/webservices/rest/'+w.pmcid+'/fullTextXML',fetchImpl);
 const licenses=xml.match(/<license\b[^>]*>[^]*?<\/license>/gi)||[];
 if(!licenses.some(l=>(l.match(/https?:\/\/creativecommons\.org\/[^\s"'<>]+/gi)||[]).some(cc)))return null;
 const body=xml.match(/<body\b[^>]*>([^]*?)<\/body>/i)?.[1];if(!body)return null;
 const front=xml.match(/<front\b[^>]*>([^]*?)<\/front>/i)?.[1]||'',back=xml.match(/<back\b[^>]*>([^]*?)<\/back>/i)?.[1]||'';
 const text=textHTML(front+' '+body+' '+back);if(normalize(text).length<150)return null;
 return {text:text.slice(0,MAX_TEXT),scope:text.length>MAX_TEXT?'body_excerpt':'full_text',url:'https://europepmc.org/articles/'+w.pmcid};
}
function attr(tag,name){return tag.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*["\']([^"\']+)["\']','i'))?.[1]?.replace(/&amp;/gi,'&')||''}
function meta(html,name){for(const tag of html.match(/<meta\b[^>]{0,1500}>/gi)||[])if(attr(tag,'name').toLowerCase()===name)return attr(tag,'content');return ''}
function pdfMeta(html,base){try{const raw=meta(html,'citation_pdf_url');return raw?publicURL(new URL(raw,base).href):null}catch{return null}}
function articlePath(url){try{const u=new URL(url),m=u.pathname.match(/^(.*\/article)\/(?:view|download)\/(\d+)(?:\/\d+){0,3}\/?$/);return m?u.origin+m[1].replace(/\/(?:en|pt_BR|es|pt|en_US|es_ES)\/article$/,'/article')+'/'+m[2]:null}catch{return null}}
function sameArticle(raw,base){try{const url=publicURL(new URL(raw,base).href,UJN);return url&&articlePath(url)===articlePath(base)?url:null}catch{return null}}
function linksIn(html,base){return (html.match(/<a\b[^>]{0,2000}>[^]*?<\/a>/gi)||[]).flatMap(a=>{const u=sameArticle(attr(a.split('>')[0],'href'),base);return u?[{url:u,label:textHTML(a)}]:[]})}
function articleLicense(html){return (html.match(/<(?:a|link)\b[^>]{0,1500}>/gi)||[]).some(tag=>attr(tag,'rel').toLowerCase().split(/\s+/).includes('license')&&cc(attr(tag,'href')))}
async function ujnLanding(w,fetchImpl){
 const landing=(w.links||[]).map(x=>publicURL(x,UJN)).find(x=>x&&/\/article\/view\/\d+\/?$/.test(new URL(x).pathname));
 if(landing)return landing;
 if(!doi(w.doi)||!/^10\.(?:61164|66104)\//.test(w.doi))return null;
 // Resolve only a known UJN DOI; never follow arbitrary redirects.
 const r=await fetchImpl(doiURL(w.doi),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(3500)});
 const target=r.status>=300&&r.status<400?publicURL(r.headers.get('location')||'',UJN):null;
 return target&&/\/article\/view\/\d+\/?$/.test(new URL(target).pathname)?target:null;
}
async function ujnPDF(w,fetchImpl,parsePDF){
 if(!parsePDF)return null;
 const base=await ujnLanding(w,fetchImpl);if(!base)return null;
 const html=await bounded(base,fetchImpl,{max:700000,ms:5000});
 if(doi(meta(html,'citation_doi'))!==doi(w.doi)||!(w.licensed||articleLicense(html)))return null;
 const direct=pdfMeta(html,base),links=linksIn(html,base).filter(x=>/\bpdf\b/i.test(x.label));
 const candidates=[direct&&sameArticle(direct,base),...links.map(x=>x.url)].filter(Boolean);
 for(const candidate of [...new Set(candidates)].slice(0,2))try{
  let url=candidate,bytes=await bounded(url,fetchImpl,{max:MAX_PDF,ms:5000,kind:'bytes'});
  if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-'){
   const galley=new TextDecoder().decode(bytes),download=linksIn(galley,base).find(x=>/\/article\/download\//.test(x.url)&&/download|baixar/i.test(x.label));
   if(!download)continue;url=download.url;bytes=await bounded(url,fetchImpl,{max:MAX_PDF,ms:5000,kind:'bytes'});
  }
  if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')continue;
  const out=await parsePDF(bytes,MAX_PAGES);if(!out||typeof out.text!=='string'||normalize(out.text).length<150)continue;
  return {text:out.text.slice(0,MAX_TEXT),scope:out.complete&&out.text.length<=MAX_TEXT?'full_text':'body_excerpt',url};
 }catch{}
 return null;
}
async function fetchPDF(w,fetchImpl,parsePDF,email){
 if(parsePDF&&(/^10\.(?:61164|66104)\//.test(w.doi)||(w.links||[]).some(x=>publicURL(x,UJN)&&/\/article\/view\/\d+\/?$/.test(new URL(x).pathname))))try{const full=await ujnPDF(w,fetchImpl,parsePDF);if(full)return full}catch{}
 let links=w.licensed===true?(w.links||[]).filter(x=>publicURL(x)):[];let licensed=w.licensed===true;
 // Unpaywall is DOI-only; no private title/phrase or personal address sent.
 if(doi(w.doi)&&email)try{const oa=await bounded(api('https://api.unpaywall.org/v2/'+encodeURIComponent(w.doi).replace(/%2F/g,'/'),{email}),fetchImpl,{kind:'json',ms:4500,max:350000});if(oa.is_oa){const locations=[oa.best_oa_location,...(Array.isArray(oa.oa_locations)?oa.oa_locations:[])].filter(x=>x&&cc(x.license));for(const l of locations){if(publicURL(l.url_for_pdf))links.unshift(l.url_for_pdf);if(publicURL(l.url_for_landing_page))links.push(l.url_for_landing_page)}licensed=licensed||locations.length>0}}catch{}
 // UJN journals must also have a reuse license (Crossref or Unpaywall); otherwise do not download.
 if(!licensed||!parsePDF)return null;
 for(const candidate of [...new Set(links)].slice(0,2))try{
  const url=publicURL(candidate);if(!url)continue;let pdfUrl=url;
  if(/\/article\/view\/\d+\/?$/.test(new URL(url).pathname)){const html=await bounded(url,fetchImpl,{max:500000,ms:3500});pdfUrl=pdfMeta(html,url);if(!pdfUrl)continue}
  const bytes=await bounded(pdfUrl,fetchImpl,{max:MAX_PDF,ms:5000,kind:'bytes'});
  if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')continue;
  const out=await parsePDF(bytes,MAX_PAGES);if(!out||typeof out.text!=='string'||normalize(out.text).length<150)continue;
  return {text:out.text.slice(0,MAX_TEXT),scope:out.complete&&out.text.length<=MAX_TEXT?'full_text':'body_excerpt',url:pdfUrl};
 }catch{}
 return null;
}
export async function deepDiscovery(identity,{fetchImpl=fetch,parsePDF,unpaywallEmail=''}={}){
 const h=identityHints(identity);if(!h.title&&!h.doi&&!h.phrase)return {works:[],providers:[],attempted:false};
 const jobs=[];
 if(h.doi)jobs.push(['DOI direto',async()=>{const d=await bounded('https://api.crossref.org/works/'+encodeURIComponent(h.doi).replace(/%2F/g,'/'),fetchImpl,{kind:'json'});return [crossref(d.message)]}]);
 if(h.title){
  jobs.push(['Título Crossref',async()=>{const d=await bounded(api('https://api.crossref.org/works',{'query.title':h.title,rows:'5',select:'DOI,title,abstract,container-title,issued,link,resource,URL,license'}),fetchImpl,{kind:'json'});return d.message.items.map(crossref)}]);
  jobs.push(['Acervo UJN (Crossref)',async()=>{const d=await bounded(api('https://api.crossref.org/works',{'query.title':h.title,rows:'5',filter:'prefix:'+(h.doi.startsWith('10.66104/')?'10.66104':'10.61164'),select:'DOI,title,abstract,container-title,issued,link,resource,URL,license'}),fetchImpl,{kind:'json'});return d.message.items.map(crossref)}]);
 }
 if(h.title||h.doi||h.phrase)jobs.push(['Europe PMC · identidade',async()=>{const q=h.doi?'DOI:"'+h.doi+'"':h.phrase?'"'+h.phrase.replace(/["\\]/g,'')+'"':'TITLE:"'+h.title.replace(/["\\]/g,'')+'"';const d=await bounded(api('https://www.ebi.ac.uk/europepmc/webservices/rest/search',{query:q,resultType:'core',format:'json',pageSize:'5'}),fetchImpl,{kind:'json'});return d.resultList.result.map(epmc)}]);
 const rs=await Promise.allSettled(jobs.map(x=>x[1]()));const providers=rs.map((r,i)=>({name:jobs[i][0],status:r.status==='fulfilled'?'ok':'unavailable'}));
 const candidates=new Map();
 for(const r of rs)if(r.status==='fulfilled')for(const w of r.value.filter(valid)){
  const exact=!!h.doi&&doi(w.doi)===h.doi,similar=titleMatch(h.title,w.title),score=exact?2:similar;
  // Phrase-only evidence remains a candidate rather than a confirmed identity.
  if(!exact&&similar<.78&&!(h.phrase&&w.provider.startsWith('Europe PMC')))continue;
  const key=w.doi.toLowerCase(),old=candidates.get(key);
  if(!old)candidates.set(key,{...w,identityMatch:exact?'doi':similar===1?'title_exact':similar>=.78?'title_candidate':'phrase_candidate',score});
  else candidates.set(key,{...old,links:[...(old.links||[]),...(w.links||[])],licensed:old.licensed||w.licensed,openAccess:old.openAccess||w.openAccess,pmcid:old.pmcid||w.pmcid,abstract:old.abstract.length>=w.abstract.length?old.abstract:w.abstract});
 }
 const rows=[...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,5);
 // At most one licensed PDF and two XML sources. Bound workload and prevent arbitrary fetching.
 const selected=rows.filter(w=>w.score>=.78||w.openAccess).slice(0,2);
 await Promise.allSettled(selected.map(async(w,i)=>{let full=null;if(w.openAccess)try{full=await xmlFull(w,fetchImpl)}catch{}if(!full&&i===0)full=await fetchPDF(w,fetchImpl,parsePDF,unpaywallEmail);if(full){w.abstract=full.text;w.textScope=full.scope;w.fullTextUrl=full.url}}));
 const works=rows.map(({links,licensed,score,...w})=>w);
 providers.push({name:'Texto integral aberto',status:works.some(w=>w.textScope==='full_text'||w.textScope==='body_excerpt')?'ok':'unavailable'});
 return {works,providers,attempted:true};
}
export function mergeDeep(base,deep){
 if(!deep.attempted)return base;
 const seen=new Set(deep.works.map(w=>w.doi.toLowerCase()));
 const byId=new Map(base.works.map(w=>[w.doi.toLowerCase(),w]));
 const enhanced=deep.works.map(w=>{const prior=byId.get(w.doi.toLowerCase());return prior&&prior.abstract.length>w.abstract.length&&w.textScope!=='full_text'&&w.textScope!=='body_excerpt'?{...w,abstract:prior.abstract,textScope:prior.textScope}:w});
 const works=[...enhanced,...base.works.filter(w=>!seen.has(w.doi.toLowerCase()))].slice(0,180);
 return {...base,works,providers:[...base.providers,...deep.providers],scope:'identity_and_available_open_access_full_text',identity:{candidates:deep.works.length,fullTexts:deep.works.filter(w=>w.textScope==='full_text').length,partialTexts:deep.works.filter(w=>w.textScope==='body_excerpt').length}};
}
