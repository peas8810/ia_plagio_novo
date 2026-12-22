import {createDiscoveryEngine,planQueries,lexicalRelevance} from './discovery-engine.mjs';
import {deepDiscovery,mergeDeep} from './deep-discovery.mjs';
import {getDocumentProxy,extractText} from 'npm:unpdf@1.6.2';
async function parsePDF(bytes:Uint8Array,maxPages:number){const pdf=await getDocumentProxy(bytes,{isEvalSupported:false});try{if(pdf.numPages<1||pdf.numPages>maxPages)return null;const {text}=await extractText(pdf,{mergePages:true});return {text,complete:true}}finally{await pdf.destroy()}}
import {createPublicCatalog} from './discovery-cache.mjs';
const live=createDiscoveryEngine();
const catalog=createPublicCatalog({url:Deno.env.get('SUPABASE_URL'),key:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')});
export async function searchWorks(query:string,identity?:unknown){
 const primary=planQueries(query).primary;
 const [base,deep,cached]=await Promise.all([live(query),deepDiscovery(identity,{parsePDF,unpaywallEmail:"contato@ujn.ojsbr.com"}),catalog&&primary.length>=3?catalog.find(primary).catch(()=>[]):[]]);
 const result=mergeDeep(base,deep);
 if(!catalog)return result;
 await catalog.put(result.works).catch(()=>{console.warn('PLAGIA_PUBLIC_CATALOG_WRITE_FAILED')});
 const known=new Set(result.works.map(w=>w.doi.toLowerCase()));
 const extras=(Array.isArray(cached)?cached:[]).filter(w=>!known.has(w.doi.toLowerCase())&&lexicalRelevance(primary,{title:w.title,abstract:''})>=0.25).slice(0,Math.max(0,180-result.works.length)).map(w=>({...w,provider:w.provider+' (cache público)',abstract:'',textScope:'metadata'}));
 return {...result,works:[...result.works,...extras]};
}

