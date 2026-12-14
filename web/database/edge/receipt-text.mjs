// Conservative parsing of text from the original PDF on the server.
// This is documentary evidence, never a bank confirmation. Incomplete or ambiguous text is not approved.
export function parseReceiptText(raw){
 const text=String(raw).normalize('NFKC').replace(/\s+/g,' ').trim();
 if(text.length<40||text.length>30000||/\b(?:agendad[oa]|cancelad[oa]|estornad[oa]|pendente|falhou|não realizado)\b/i.test(text))return null;
 const completed=/\b(?:pagamento|transferência|pix)\s+(?:pix\s+)?(?:realizad[oa]|efetuad[oa]|concluíd[oa]|confirmad[oa])\b|\b(?:realizad[oa]|efetuad[oa]|concluíd[oa])\s+com\s+sucesso\b/i.test(text);
 if(!completed)return null;
 const unique=arr=>{const v=[...new Set(arr)];return v.length===1?v[0]:null};
 const amount=unique([...text.matchAll(/\bvalor(?:\s+(?:pago|da\s+transa(?:ç|c)[aã]o|transferido|do\s+pix))?\s*:?\s*R\$\s*(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})\b/gi)].map(m=>Number(m[1].replace(/\./g,''))*100+Number(m[2])));
 const e2e=unique([...text.matchAll(/\bE\d{20}[A-Za-z0-9]{11}\b/g)].map(m=>m[0]));
 const recipient=text.match(/(?:dados\s+d[oa]\s+)?(?:recebedor|benefici[aá]rio|destinat[aá]rio|favorecido)\s*:?\s*(.{10,1500}?)(?=(?:dados\s+d[oa]\s+)?(?:pagador|remetente|origem|debitado)\b|$)/i)?.[1];
 if(!recipient)return null;
 const cnpj=unique([...recipient.matchAll(/\b(?:CPF\s*\/\s*)?CNPJ\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/gi)].map(m=>m[1].replace(/\D/g,'')));
 const name=recipient.match(/\b(?:EDITORA\s+UNIFIED\s+JOURNALS\s+NETWORK\s*(?:-\s*)?(?:UJN\s+)?LTDA|EDITORA\s+UJN(?:\s+LTDA)?)\b/i)?.[0];
 const bank=recipient.match(/\b(?:18236120\s*[-–]?\s*)?NU\s+PAGAMENTOS(?:\s+S\.?\s*A\.?)?(?:\s*[-–]?\s*(?:IP|INSTITUIÇÃO\s+DE\s+PAGAMENTO))?\b/i)?.[0];
 const dates=[...text.matchAll(/\b(?:transferido\s+em|data\s+(?:da\s+transa(?:ç|c)[aã]o|do\s+pagamento|e\s+hora)|pagamento\s+realizado\s+em|pix\s+realizado\s+em)\s*:?\s*(\d{2})[\/.-](\d{2})[\/.-](\d{4})\s*(?:[àa]s|,|-)?\s*(\d{2}):(\d{2})(?::(\d{2}))?/gi)].map(m=>m[3]+'-'+m[2]+'-'+m[1]+'T'+m[4]+':'+m[5]+':'+(m[6]||'00')+'-03:00');
 const paidAt=unique(dates);
 const txids=[...text.matchAll(/\b(?:TXID|identificador\s+da\s+cobrança)\s*:?\s*([A-Za-z0-9]{1,35})\b/gi)].map(m=>m[1]);
 const txid=unique(txids);
 if(amount===null||!e2e||!name||!bank||cnpj!=='53275018000162'||!paidAt||!Number.isFinite(Date.parse(paidAt))||(txids.length&&!txid))return null;
 return {amount_cents:amount,recipient_cnpj:cnpj,recipient_name:name,recipient_bank:bank,transaction_id:e2e,txid,paid_at:paidAt,payment_status:'completed'};
}
