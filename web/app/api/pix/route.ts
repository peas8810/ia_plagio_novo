import {NextResponse} from 'next/server';
import QRCode from 'qrcode';
import {pix} from '../../../lib/pix.mjs';
import {edge,edgeError} from '../../../lib/server-auth';
export const runtime='nodejs';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 try{
 if(process.env.PLAGIA_PAYMENTS_ENABLED!=='true')return reply({error:'Pagamentos temporariamente indisponíveis.'},503);
 const {reportId,termsAccepted,termsVersion}=await req.json();
 if(typeof reportId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reportId))return reply({error:'Relatório inválido.'},400);
 const {order}=await edge(req,'order',{reportId,termsAccepted,termsVersion});
 if(!order||!['pending','review'].includes(order.status)||Number(order.amount_cents)!==2000)return reply({error:'Pedido indisponível ou já pago. Atualize o histórico.'},409);
 const payload=pix(order.txid);
 let image:string|null=null;
 try{image=await QRCode.toDataURL(payload,{width:320,margin:4,errorCorrectionLevel:'M'});}catch{console.warn('PLAGIA_PIX_IMAGE_FAILED')}
 console.info('PLAGIA_PIX_PAYLOAD_READY',image?'image_ready':'copy_only');
 return reply({payload,image,txid:order.txid,amount:2000,status:order.status});
 }catch(e){const a=edgeError(e);console.warn('PLAGIA_PIX_REQUEST_FAILED',a.status);return reply({error:a.status===401?'Sessão expirada. Entre novamente.':a.message},a.status)}
}