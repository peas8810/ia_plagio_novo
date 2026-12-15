// Never reconstruct, pad or infer financial identifiers from the expected order.
const missing=/^(?:null|undefined|n\/a|não informado|nao informado|ausente|não consta|nao consta|-)$/i;
const clean=v=>typeof v==='string'&&v.trim()&&!missing.test(v.trim())?v.trim():null;
const id=v=>{const s=clean(v);return s?s.replace(/\s+/g,''):null};
const canonical=v=>(clean(v)||'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const allowedStatus=['completed','scheduled','other','unknown'];
export function normalizeReceipt(raw={}){
 return {amount_cents:Number.isSafeInteger(raw.amount_cents)&&raw.amount_cents>=0&&raw.amount_cents<=100000000?raw.amount_cents:null,
 recipient_cnpj:clean(raw.recipient_cnpj),recipient_name:clean(raw.recipient_name),recipient_bank:clean(raw.recipient_bank),
 transaction_id:id(raw.transaction_id),txid:id(raw.txid),paid_at:clean(raw.paid_at),
 payment_status:allowedStatus.includes(raw.payment_status)?raw.payment_status:'unknown'};
}
export const validE2E=v=>typeof v==='string'&&/^E[0-9]{20}[A-Z0-9]{11}$/i.test(v);
const validTxid=v=>typeof v==='string'&&/^[A-Za-z0-9]{1,35}$/.test(v);
const timestamp=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
function e2eTimeMatches(v,t){if(!validE2E(v)||t===null)return false;for(let i=-5;i<=5;i++){const minute=new Date(t+i*60000).toISOString().slice(0,16).replace(/\D/g,'');if(v.slice(9,21)===minute)return true}return false}
export function receiptIssues(x,order={}){
 const a=normalizeReceipt(x),issues=[],t=timestamp(a.paid_at);
 if(a.amount_cents===null||(Number.isInteger(order.amount_cents)&&a.amount_cents!==order.amount_cents))issues.push('amount');
 if(!a.recipient_name||!a.recipient_bank||!a.recipient_cnpj)issues.push('recipient_fields');
 const cnpj=canonical(a.recipient_cnpj),name=canonical(a.recipient_name),bank=canonical(a.recipient_bank);
 if(a.recipient_cnpj&&/^\d{14}$/.test(cnpj)&&cnpj!=='53275018000162')issues.push('recipient_cnpj');
 if(a.recipient_name&&!['EDITORAUJN','EDITORAUJNLTDA','EDITORAUNIFIEDJOURNALSNETWORKUJNLTDA','EDITORAUNIFIEDJOURNALSNETWORKLTDA'].includes(name))issues.push('recipient_name');
 if(a.recipient_bank&&!/^(18236120)?NUPAGAMENTOS(SA)?(IP|INSTITUICAODEPAGAMENTO)?$/.test(bank))issues.push('recipient_bank');
 if(!validE2E(a.transaction_id))issues.push('e2e_format');
 if(t===null)issues.push('date');
 else if(!e2eTimeMatches(a.transaction_id,t))issues.push('e2e_time');
 if(a.txid!==null&&(!validTxid(a.txid)||(order.txid&&a.txid!==order.txid)))issues.push('txid');
 const created=Date.parse(order.created_at||'');
 if(t!==null&&Number.isFinite(created)&&(t<created-120000||(a.txid===null&&(t<created||t>created+900000))))issues.push('order_time');
 if(a.payment_status==='unknown')issues.push('status');
 return issues;
}
// A malformed first ID may be replaced by an independently transcribed valid ID.
// Two valid but conflicting readings must never be reconciled by guessing.
export function reconcileReceipts(first,second){
 const a=normalizeReceipt(first),b=normalizeReceipt(second),conflicts=[];
 const out={...a};
 const fields=[
 ['amount_cents',v=>v!==null,v=>v],
 ['recipient_cnpj',v=>!!v&&/^[\d.*\/xX•● -]+$/.test(v),v=>v.replace(/[./\s-]/g,'').replace(/[xX•●]/g,'*')],
 ['recipient_name',v=>!!v,canonical],
 ['recipient_bank',v=>!!v,canonical],
 ['transaction_id',validE2E,v=>v.toUpperCase()],
 ['txid',validTxid,v=>v],
 ['paid_at',v=>timestamp(v)!==null,timestamp],
 ['payment_status',v=>v!=='unknown',v=>v]
 ];
 for(const [key,valid,canon] of fields){
  const av=valid(a[key]),bv=valid(b[key]);
  if(av&&bv&&canon(a[key])!==canon(b[key]))conflicts.push(key);
  else if(!av&&bv)out[key]=b[key];
 }
 // A malformed, nonempty TXID cannot be silently treated as absent.
 // A scheduled, failed or cancelled payment can never become completed by retry.
 return {receipt:out,conflicts};
}
