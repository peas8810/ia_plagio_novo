import {reportPDF} from './report-pdf.ts';
import {createPdfExports} from './pdf-export.mjs';
declare const EdgeRuntime:{waitUntil(promise:Promise<unknown>):void};
export function configureExports(url:string,key:string,db:any){
 const headers={apikey:key,Authorization:'Bearer '+key};
 const storage={
  async get(path:string){const res=await fetch(url+'/storage/v1/object/authenticated/plagia-reports/'+path,{headers});if(res.status===404||res.status===400)return null;if(!res.ok)throw Error('PDF_STORAGE_READ');return new Uint8Array(await res.arrayBuffer())},
  async put(path:string,bytes:Uint8Array){const res=await fetch(url+'/storage/v1/object/plagia-reports/'+path,{method:'POST',headers:{...headers,'Content-Type':'application/pdf','x-upsert':'true'},body:new Uint8Array(bytes)});if(!res.ok)throw Error('PDF_STORAGE_WRITE')}
 };
 const exports=createPdfExports({db,render:reportPDF,storage,log:console.warn});
 function queue(id:string,user:string){EdgeRuntime.waitUntil(exports.ensure(id,user).catch(()=>console.error('PLAGIA_PDF_EXPORT_FAILED',id)))}
 function queueMany(items:Array<{id:string,user:string}>){if(!items.length)return;EdgeRuntime.waitUntil((async()=>{for(const item of items)try{await exports.ensure(item.id,item.user)}catch{console.error('PLAGIA_PDF_EXPORT_FAILED',item.id)}})())}
 return {...exports,queue,queueMany};
}
