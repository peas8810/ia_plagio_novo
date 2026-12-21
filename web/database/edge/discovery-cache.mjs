// Sparse feature hashing for title metadata: not a learned/neural embedding.
export function titleVector(text){
 const words=String(text).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[];
 const vector=Array(128).fill(0);
 for(const token of new Set(words)){
  let h=2166136261;for(const c of token){h=Math.imul(h^c.codePointAt(0),16777619)>>>0}
  vector[h%128]+=(h&256)?1:-1;
 }
 const norm=Math.hypot(...vector);return norm?vector.map(x=>+(x/norm).toFixed(7)):vector;
}
export function createPublicCatalog({url,key,fetchImpl=fetch}){
 if(!url||!key)return null;
 async function rpc(name,data){
  const r=await fetchImpl(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(1500)});
  if(!r.ok)throw Error('Catalog unavailable');return r.json();
 }
 return {
  async find(query){const v=titleVector(query);return v.some(Boolean)?rpc('plagia_catalog_find',{p_query:query,p_embedding:JSON.stringify(v)}):[]},
  async put(works){
   const p_items=works.slice(0,100).filter(w=>w.title&&w.title!=='Sem título'&&/^https:\/\/(doi\.org\/|openalex\.org\/|europepmc\.org\/|doaj\.org\/|explore\.openaire\.eu\/|bdtd\.ibict\.br\/)/.test(w.url)).flatMap(w=>{
    const v=titleVector(w.title);return v.some(Boolean)?[{doi:w.doi.toLowerCase(),title:w.title,journal:w.journal||'',year:w.year,url:w.url,provider:w.provider.slice(0,180),embedding:JSON.stringify(v)}]:[];
   });
   const unique=[...new Map(p_items.map(w=>[w.doi,w])).values()];if(unique.length)await rpc('plagia_catalog_put',{p_items:unique});
  }
 };
}
