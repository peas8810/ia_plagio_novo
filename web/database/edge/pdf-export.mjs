// Generates one canonical Portuguese PDF per authorized completed report.
export function createPdfExports({db,render,storage,sleep=(ms)=>new Promise(resolve=>setTimeout(resolve,ms)),log=()=>{}}){
 const running=new Map();
 const hex=async(bytes)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const valid=bytes=>bytes.length>=20&&bytes.length<=20*1024*1024&&String.fromCharCode(...bytes.subarray(0,5))==='%PDF-';
 const rows=async(id)=>await db('report_exports?report_id=eq.'+id+'&select=object_path,pdf_sha256');
 async function cached(id){
  const [row]=await rows(id);if(!row)return null;
  if(!/^[a-f0-9]{64}$/.test(row.pdf_sha256)||row.object_path!==id+'/'+row.pdf_sha256+'.pdf')return null;
  const bytes=await storage.get(row.object_path);
  return bytes&&valid(bytes)&&await hex(bytes)===row.pdf_sha256?bytes:null;
 }
 async function build(id,user,provided){
  const [report]=await db('reports?'+new URLSearchParams({id:'eq.'+id,user_id:'eq.'+user,state:'eq.completed',select:'*'}));
  if(!report||await db('rpc/plagia_receipt_access','POST',{p_report:id,p_user:user})!==true)return null;
  const verification=provided?.verification||await db('rpc/plagia_issue_verification','POST',{p_report:id,p_user:user});
  if(!verification?.code)throw Error('PDF_VERIFICATION_MISSING');
  const old=await cached(id);if(old)return old;
  const bytes=new Uint8Array(await render({...report,verification},'pt'));if(!valid(bytes))throw Error('PDF_INVALID');
  const digest=await hex(bytes),path=id+'/'+digest+'.pdf';
  await storage.put(path,bytes);
  await db('report_exports?on_conflict=report_id','POST',{report_id:id,object_path:path,pdf_sha256:digest},'resolution=merge-duplicates,return=representation');
  return bytes;
 }
 function ensure(id,user,provided){
  const k=id+':'+user;if(running.has(k))return running.get(k);
  const task=(async()=>{for(let i=0;i<3;i++){try{return await build(id,user,provided)}catch(e){log('PLAGIA_PDF_EXPORT_RETRY',i+1);if(i===2)throw e;await sleep(500*2**i)}}})().finally(()=>running.delete(k));
  running.set(k,task);return task;
 }
 return {ensure};
}
