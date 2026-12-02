import {NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';
import {readReceipt} from '../../../lib/receipt-ocr';
import {edge,edgeError} from '../../../lib/server-auth';
export const runtime='nodejs';
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){try{return reply(await edge(req,'receipt-status',{reportId:new URL(req.url).searchParams.get('reportId')}))}catch(e){const a=edgeError(e);return reply({error:a.message},a.status)}}
export async function POST(req:Request){try{
if(Number(req.headers.get('content-length')||0)>3000000)return reply({error:'Arquivo muito grande. Use um arquivo de até 2 MB.'},413);
const raw=await req.text();if(raw.length>3000000)return reply({error:'Arquivo muito grande.'},413);
const {reportId,mime,file,consent}=JSON.parse(raw);
if(consent!==true||typeof file!=='string'||file.length>2800000||! /^[A-Za-z0-9+/]+={0,2}$/.test(file)||!['application/pdf','image/png','image/jpeg'].includes(mime))return reply({error:'Selecione um comprovante em PDF, PNG ou JPG e autorize a leitura.'},400);
const bytes=Buffer.from(file,'base64');if(bytes.length>2*1024*1024||bytes.length<20)return reply({error:'Arquivo inválido ou maior que 2 MB.'},400);
const signature=mime==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':mime==='image/png'?bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a':bytes.subarray(0,3).toString('hex')==='ffd8ff';if(!signature)return reply({error:'O conteúdo do arquivo não corresponde ao formato selecionado.'},400);
if(mime==='application/pdf'){try{const pdf=await PDFDocument.load(bytes);if(pdf.getPageCount()>3)return reply({error:'Envie apenas o comprovante, com até três páginas.'},400)}catch{return reply({error:'PDF inválido ou protegido. Envie uma foto do comprovante.'},400)}}
const sha=createHash('sha256').update(bytes).digest('hex');
const {receipt,serverOcrReady}=await edge(req,'receipt-submit',{reportId,mime,file,sha});
if(!receipt.new){const current=await edge(req,'receipt-status',{reportId});return reply({received:true,status:receipt.status,validation:current.receipt?.validation,released:current.released,message:current.released?'Relatório disponível.':'Este comprovante já foi recebido. Consulte a situação.'})}
let status='unreadable',extracted={};
try{if(!serverOcrReady){extracted=await readReceipt(mime,file);status='read'}}catch{console.warn('PLAGIA_RECEIPT_OCR_UNAVAILABLE')}
const {validation}=await edge(req,'receipt-finish',{id:receipt.id,status,extracted});
return reply({received:true,status:validation?.checks?.readable?'read':status,validation,released:validation?.released===true,message:validation?.automatic_disposition==='already_allocated_payment'?'Este pagamento já foi utilizado em outro pedido. Consulte seu histórico; não faça outro PIX sem verificar.':validation?.automatic_disposition==='different_order'?'O TXID do comprovante corresponde a outro pedido. Confira seu histórico.':validation?.released?'Comprovante aprovado por análise documental. Seu relatório está disponível.':validation?.document_consistent?'Dados compatíveis. Aguardando confirmação bancária.':'Não foi possível validar todos os dados do comprovante. A equipe poderá conferir; não faça outro PIX.'});
}catch(e){const a=edgeError(e);return reply({error:a.message},a.status)}}