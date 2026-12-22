import 'server-only';
import {createDiscoveryEngine} from './discovery-engine.mjs';
import {deepDiscovery,mergeDeep} from './deep-discovery.mjs';
import {getDocumentProxy,extractText} from 'unpdf';
const live=createDiscoveryEngine();
async function parsePDF(bytes:Uint8Array,maxPages:number){const pdf=await getDocumentProxy(bytes,{isEvalSupported:false});try{if(pdf.numPages<1||pdf.numPages>maxPages)return null;const {text}=await extractText(pdf,{mergePages:true});return {text,complete:true}}finally{await pdf.destroy()}}
export async function searchWorks(query:string,identity?:unknown){const [base,deep]=await Promise.all([live(query),deepDiscovery(identity,{parsePDF,unpaywallEmail:'contato@ujn.ojsbr.com'})]);return mergeDeep(base,deep)}
