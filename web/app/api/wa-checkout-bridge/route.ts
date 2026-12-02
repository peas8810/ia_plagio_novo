import QRCode from 'qrcode';
import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';
import {pix} from '../../../lib/pix.mjs';
import {readReceipt} from '../../../lib/receipt-ocr';
import {reportPDF} from '../../../lib/report-pdf';
export const runtime='nodejs';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
class BridgeError extends Error{constructor(public status:number){super('bridge')}}
export async function POST(req:Request){try{
const key=req.headers.get('x-plagia-notice-bridge')||'';
if(!/^[a-f0-9]{64}$/.test(key)||req.headers.has('origin'))return reply({error:'denied'},403);
if(Number(req.headers.get('content-length')||0)>3000000)return reply({error:'too_large'},413);
const raw=await req.text();if(raw.length>3000000)return reply({error:'too_large'},413);
const b=JSON.parse(raw);const phone=b.phone;if(typeof phone!=='string'||!/^\+[1-9][0-9]{7,14}$/.test(phone))return reply({error:'invalid_phone'},400);
const source=async(action:string,data:Record<string,unknown>={})=>{const r=await fetch('https://cfdikpaezzmxgnenzbep.supabase.co/functions/v1/plagia-notice-bridge',{method:'POST',headers:{'Content-Type':'application/json','x-plagia-notice-bridge':key},body:JSON.stringify({action,phone,...data}),cache:'no-store',signal:AbortSignal.timeout(12000),redirect:'error'});if(!r.ok)throw new BridgeError(r.status);return r.json()};
if(b.action==='link'){const v=await source('wa-redeem',{code:b.code});return reply(v)}
if(b.action==='disconnect')return reply(await source('wa-disconnect'));
const context=await source('wa-context');
if(b.action==='status')return reply({status:context.status,receipt_released:context.receipt_released===true});
if(b.action==='pix'){if(context.receipt_released||!['pending','review'].includes(context.status)||context.amount_cents!==2000)return reply({error:'already_paid'},409);const payload=pix(context.txid);return reply({payload,image:(await QRCode.toDataURL(payload,{width:320,margin:4,errorCorrectionLevel:'M'})).split(',')[1],txid:context.txid,amount_cents:2000,status:context.status})}
if(b.action==='report'){if(!context.receipt_released&&context.status!=='paid')return reply({error:'document_review_required'},409);const {report}=await source('wa-report');const pdf=await reportPDF(report,'pt');return reply({file:Buffer.from(pdf).toString('base64'),mime:'application/pdf',filename:'PlagIA-'+report.id+'.pdf'})}
if(b.action==='receipt'){if(!['pending','review'].includes(context.status)||b.consent!==true||typeof b.file!=='string'||b.file.length>2800000||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.file)||!['application/pdf','image/png','image/jpeg'].includes(b.mime))return reply({error:'invalid_receipt'},400);
const bytes=Buffer.from(b.file,'base64');if(bytes.length<20||bytes.length>2*1024*1024)return reply({error:'invalid_size'},400);
const sig=b.mime==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':b.mime==='image/png'?bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a':bytes.subarray(0,3).toString('hex')==='ffd8ff';if(!sig)return reply({error:'invalid_signature'},400);
if(b.mime==='application/pdf'){try{if((await PDFDocument.load(bytes)).getPageCount()>3)return reply({error:'too_many_pages'},400)}catch{return reply({error:'invalid_pdf'},400)}}
const sha=createHash('sha256').update(bytes).digest('hex');const {receipt,serverOcrReady}=await source('wa-submit',{sha,mime:b.mime,file:b.file});if(!receipt.new)return reply({received:true,duplicate:true});
let status='unreadable',extracted={};try{if(!serverOcrReady){extracted=await readReceipt(b.mime,b.file);status='read'}}catch{}
const {validation}=await source('wa-finish',{id:receipt.id,status,extracted});
return reply({received:true,document_consistent:validation?.document_consistent===true,bank_confirmed:false,released:validation?.released===true});
}
return reply({error:'invalid_action'},400)
}catch(e){return reply({error:'operation_unavailable'},e instanceof BridgeError?e.status:503)}}
