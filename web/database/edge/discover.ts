import {createDiscoveryEngine,planQueries,lexicalRelevance} from './discovery-engine.mjs';
import {createPublicCatalog} from './discovery-cache.mjs';
const live=createDiscoveryEngine();
const catalog=createPublicCatalog({url:Deno.env.get('SUPABASE_URL'),key:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')});
export async function searchWorks(query:string){
 const primary=planQueries(query).primary;
 const [result,cached]=await Promise.all([live(query),catalog&&primary.length>=3?catalog.find(primary).catch(()=>[]):[]]);
 if(!catalog)return result;
 await catalog.put(result.works).catch(()=>{console.warn('PLAGIA_PUBLIC_CATALOG_WRITE_FAILED')});
 const known=new Set(result.works.map(w=>w.doi.toLowerCase()));
 const extras=(Array.isArray(cached)?cached:[]).filter(w=>!known.has(w.doi.toLowerCase())&&lexicalRelevance(primary,{title:w.title,abstract:''})>=0.25).slice(0,Math.max(0,180-result.works.length)).map(w=>({...w,provider:w.provider+' (cache público)',abstract:'',textScope:'metadata'}));
 return {...result,works:[...result.works,...extras]};
}
