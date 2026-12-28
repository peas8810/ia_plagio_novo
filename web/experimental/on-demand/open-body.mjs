// Fixed Europe PMC endpoint. Explicit individual CC BY 4.0 or CC0 only.
// This adapter reads article bodies on demand; does not persist them.
const LIMIT=4_000_000, CAP=100000;
const doi=s=>String(s||'').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').toLowerCase();
const unescape=s=>s.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi,m=>{const n=m.startsWith('&#x')?parseInt(m.slice(3,-1),16):m.startsWith('&#')?parseInt(m.slice(2,-1),10):0;return n>0&&n<=0x10ffff?String.fromCodePoint(n):({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '})[m]||' '});
const plain=s=>unescape(s.replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
export function parseOpenBody(xml,expectedDoi){
 if(typeof xml!=='string'||xml.length>LIMIT||/<!ENTITY\b/i.test(xml))return null;
 const front=xml.match(/<front(?:\s[^>]*)?>([\s\S]*?)<\/front>/i)?.[1];
 const body=xml.match(/<body(?:\s[^>]*)?>([\s\S]*?)<\/body>/i)?.[1];
 if(!front||!body||!/^10\.\d{4,9}\/.+/.test(doi(expectedDoi)))return null;
 const ids=[...front.matchAll(/<article-id\b[^>]*\bpub-id-type\s*=\s*["']doi["'][^>]*>([^<]+)<\/article-id>/gi)].map(x=>doi(plain(x[1])));
 if(ids.length!==1||ids[0]!==doi(expectedDoi))return null;
 const licenses=[...front.matchAll(/<license(?:\s[^>]*)?>[\s\S]*?<\/license>/gi)].map(x=>x[0]);
 if(!licenses.length||licenses.some(s=>/non[\s-]*commercial|non[\s-]*deriv|by-(?:nc|nd|sa)|all rights reserved/i.test(s)))return null;
 const links=licenses.flatMap(s=>s.match(/https?:\/\/creativecommons\.org\/(?:licenses\/[^\s"'<>]+|publicdomain\/[^\s"'<>]+)/gi)||[]).map(s=>s.toLowerCase().replace(/^http:/,'https:').replace(/\/+$/,'')+'/');
 const allowed=new Set(['https://creativecommons.org/licenses/by/4.0/','https://creativecommons.org/publicdomain/zero/1.0/']);
 if(!links.length||links.some(x=>!allowed.has(x)))return null;
 const stripped=body.replace(/<(fig|table-wrap|ref-list|supplementary-material|boxed-text)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
 const text=plain(stripped);if(text.split(/\s+/).length<150)return null;
 return {abstract:text.slice(0,CAP),textScope:text.length>CAP?'body_excerpt':'full_text',license:links[0],bodyScope:'jats_body'};
}
export async function retrieveOpenBody(work,{fetchImpl=fetch}={}){
 if(work?.openAccess!==true||!/^PMC\d+$/.test(work.pmcid||'')||!/^10\.\d{4,9}\/.+/.test(doi(work.doi)))return null;
 const endpoint='https://www.ebi.ac.uk/europepmc/webservices/rest/'+work.pmcid+'/fullTextXML';
 try{
  const r=await fetchImpl(endpoint,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!r.ok||!r.body||Number(r.headers.get('content-length')||0)>LIMIT)return null;
  const reader=r.body.getReader(),decoder=new TextDecoder();let bytes=0,xml='';
  try{while(true){const c=await reader.read();if(c.done)break;bytes+=c.value.length;if(bytes>LIMIT){await reader.cancel();return null}xml+=decoder.decode(c.value,{stream:true})}xml+=decoder.decode()}finally{reader.releaseLock()}
  const parsed=parseOpenBody(xml,work.doi);return parsed?{...parsed,fullTextUrl:'https://europepmc.org/articles/'+work.pmcid}:null;
 }catch{return null}
}
