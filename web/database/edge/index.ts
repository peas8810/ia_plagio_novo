import {analyzeText} from './stats.mjs';
import {writingProfile} from './writing-profile.mjs';
import {sections} from './sections.mjs';
import {compare} from './similarity.mjs';
import {searchWorks} from './discover.ts';
const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function db(path:string,method='GET',body?:unknown,prefer?:string){const res=await fetch(url+'/rest/v1/'+path,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});if(!res.ok)throw Error('DB_ERROR');return res.status===204?null:res.json()}
Deno.serve(async(req)=>{
 if(req.method!=='POST')return reply({error:'Método inválido.'},405);
 try{
 const token=req.headers.get('Authorization');if(!token?.startsWith('Bearer '))return reply({error:'Autenticação necessária.'},401);
 const auth=await fetch(url+'/auth/v1/user',{headers:{apikey:anon,Authorization:token}});if(!auth.ok)return reply({error:'Sessão inválida.'},401);
 const u=await auth.json();if(!uuid(u.id)||!u.email_confirmed_at)return reply({error:'Confirme seu e-mail.'},403);
 if(Number(req.headers.get('content-length')||0)>3000000)return reply({error:'Solicitação muito grande.'},413);
 const raw=await req.text();if(raw.length>3000000)return reply({error:'Solicitação muito grande.'},413);
 const {op,data}=JSON.parse(raw);const d=data||{};
 const [cfg]=await db('plagia_runtime_settings?singleton=eq.true&select=payments_enabled,admin_email,receipt_auto_release_enabled,public_checkout_enabled,registry_admin_email');
 const isAdmin=!!cfg?.admin_email&&typeof u.email==='string'&&u.email.toLowerCase()===cfg.admin_email.toLowerCase();
 const isRegistryAdmin=typeof u.email==='string'&&!u.is_anonymous&&u.email.toLowerCase()===cfg?.registry_admin_email?.toLowerCase();
 const canManagePayments=isAdmin||isRegistryAdmin;
 const profileComplete=typeof u.user_metadata?.plagia_whatsapp==='string'&&/^\+[1-9][0-9]{7,14}$/.test(u.user_metadata.plagia_whatsapp)&&u.user_metadata?.plagia_contact_notice==='2026-11-30-v1';
 if(op==='registry-list'){if(!isRegistryAdmin)return reply({error:'Acesso administrativo negado.'},403);const offset=d.offset??0;if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return reply({error:'Página inválida.'},400);return reply(await db('rpc/plagia_registry_list','POST',{p_actor:u.id,p_offset:offset}))}
 if(['save','order','ai-reserve'].includes(op)&&!isAdmin&&!isRegistryAdmin&&!profileComplete)return reply({error:'Complete seu cadastro com o WhatsApp.'},403);
 if(op==='management'){if(!isRegistryAdmin)return reply({error:'Acesso administrativo negado.'},403);const offset=d.offset??0,search=d.search??'',filter=d.filter??'all';if(!Number.isSafeInteger(offset)||offset<0||offset>1000000||typeof search!=='string'||search.length>150||!['all','issued','paid','pending','no_order'].includes(filter))return reply({error:'Página inválida.'},400);return reply(await db('rpc/plagia_management','POST',{p_actor:u.id,p_offset:offset,p_search:search,p_filter:filter}))}
 if(op==='admin-issue-report'){if(!isRegistryAdmin)return reply({error:'Acesso administrativo negado.'},403);if(!uuid(d.id))return reply({error:'Identificador inválido.'},400);const report=await db('rpc/plagia_admin_issue_report','POST',{p_actor:u.id,p_report:d.id});return report?reply({report}):reply({error:'Análise não concluída ou relatório revogado.'},409)}
 if(op==='admin-existing-report'){if(!isRegistryAdmin)return reply({error:'Acesso administrativo negado.'},403);if(!uuid(d.id))return reply({error:'Identificador inválido.'},400);const report=await db('rpc/plagia_admin_existing_report','POST',{p_actor:u.id,p_report:d.id});return report?reply({report}):reply({error:'Relatório ainda não emitido ou revogado.'},404)}
 if(op==='notice-preference'){if(u.is_anonymous)return reply({error:'Acesso negado.'},403);const phone=u.user_metadata?.plagia_whatsapp;const enabled=u.user_metadata?.plagia_notice_optin==='v1'&&u.user_metadata?.plagia_notice_optin_phone===phone;if(d.enabled===undefined)return reply({enabled:!!enabled});if(typeof d.enabled!=='boolean'||(d.enabled&&(!profileComplete||typeof phone!=='string')))return reply({error:'Complete seu cadastro com o WhatsApp.'},400);const meta=d.enabled?{plagia_notice_optin:'v1',plagia_notice_optin_phone:phone,plagia_notice_optin_at:enabled?u.user_metadata.plagia_notice_optin_at:new Date().toISOString()}:{plagia_notice_optin:null,plagia_notice_optin_phone:null,plagia_notice_optin_at:null};const resp=await fetch(url+'/auth/v1/user',{method:'PUT',headers:{apikey:anon,Authorization:token,'Content-Type':'application/json'},body:JSON.stringify({data:meta})});return resp.ok?reply({enabled:d.enabled}):reply({error:'Não foi possível salvar a preferência.'},503)}
 if(op==='status')return reply({isAdmin,isRegistryAdmin,canManagePayments,profileComplete,paymentsEnabled:cfg?.payments_enabled===true});
 if(op==='ai-reserve'){if(!isAdmin&&!cfg?.public_checkout_enabled)return reply({error:'Análise avançada temporariamente indisponível.'},403);const permitted=await db('rpc/plagia_reserve_ai','POST',{p_user:u.id});return permitted===true?reply({allowed:true}):reply({error:'Limite de análises avançadas atingido. Tente novamente amanhã.'},429)}
 if(op==='history'){const q=new URLSearchParams({user_id:'eq.'+u.id,select:'id,filename,created_at,state,metrics,orders(status,receipt_release_at)',order:'created_at.desc',limit:'50'});return reply({reports:await db('reports?'+q)})}
 if(op==='save'){
 if(d.consent!==true||typeof d.text!=='string'||d.text.trim().length<30||d.text.length>100000||typeof d.filename!=='string'||d.filename.length>250||typeof d.reference!=='string'||d.reference.length>100000||d.query!==undefined&&(typeof d.query!=='string'||d.query.length>180))return reply({error:'Documento ou autorização inválidos.'},400);
 const day=new Date();day.setUTCHours(0,0,0,0);const recent=await db('reports?'+new URLSearchParams({user_id:'eq.'+u.id,created_at:'gte.'+day.toISOString(),select:'id',limit:'25'}));if(recent.length>=25)return reply({error:'Limite diário de 25 salvamentos atingido.'},429);
 const discovery=d.query?.trim().length>=3?await searchWorks(d.query.trim()):null;const sources=[...(d.reference.trim()?[{title:'Referência fornecida pelo usuário',text:d.reference}]:[]),...(discovery?.works||[]).filter(w=>w.abstract.trim()).map(w=>({title:w.title,text:w.abstract,doi:w.doi,url:w.url}))];const stats=analyzeText(d.text),m=sources.length?compare(d.text,sources):null;
 if(!m||m.sourcesCompared<1||m.percent===null)return reply({error:'Não há fonte textual comparada. Refaça a pesquisa antes de emitir o relatório.'},422);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(d.text));const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 const [r]=await db('reports','POST',{user_id:u.id,filename:d.filename,document_sha256:hash,state:'completed',methodology_version:'4.0',metrics:{stats,writingProfile:writingProfile(d.text),sections:sections(d.text),comparison:m?{words:m.words,matched:m.matched,literalMatched:m.literalMatched,nearAdditional:m.nearAdditional,percent:m.percent,sourcesCompared:m.sourcesCompared}:null,scope:'user_reference_abstracts_and_open_access_excerpts',bibliography:discovery?.works.map(({abstract,...w})=>({...w,compared:!!abstract.trim()}))||[],providers:discovery?.providers||[],query:d.query||null},evidence:m?.evidence||[],completed_at:new Date().toISOString()},'return=representation');return reply({id:r.id})}
 if(op==='report'){if(!uuid(d.id))return reply({error:'Identificador inválido.'},400);const q=new URLSearchParams({id:'eq.'+d.id,user_id:'eq.'+u.id,state:'eq.completed',select:'*,orders!inner(status,receipt_release_at)'});const [r]=await db('reports?'+q);const o=Array.isArray(r?.orders)?r.orders[0]:r?.orders;const allowed=o?.status==='paid'||(isAdmin&&cfg?.payments_enabled===true&&cfg?.receipt_auto_release_enabled===true&&o?.status==='review'&&!!o.receipt_release_at);if(!r||!allowed)return reply({error:'Relatório não encontrado ou pagamento pendente.'},403);const verification=await db('rpc/plagia_issue_verification','POST',{p_report:r.id,p_user:u.id});return reply({report:{...r,verification}})}
 if(op==='order'){if(cfg?.payments_enabled!==true)return reply({error:'Pagamentos temporariamente indisponíveis.'},503);if(!isAdmin&&!cfg?.public_checkout_enabled)return reply({error:'Emissão comercial temporariamente indisponível.'},503);if(!uuid(d.reportId))return reply({error:'Relatório inválido.'},400);try{return reply({order:await db('rpc/plagia_open_order_with_terms','POST',{p_report:d.reportId,p_user:u.id,p_accepted:d.termsAccepted===true,p_version:typeof d.termsVersion==='string'?d.termsVersion:null})})}catch{return reply({error:'Não foi possível preparar o pedido. Confira se aceitou os termos e se o limite diário foi atingido.'},409)}}
 if(op==='receipt-submit'){
 if(cfg?.payments_enabled!==true||(!isAdmin&&!cfg?.public_checkout_enabled))return reply({error:'Envio de comprovante temporariamente indisponível.'},403);
 if(!uuid(d.reportId)||typeof d.sha!=='string'||!/^[a-f0-9]{64}$/.test(d.sha)||!['application/pdf','image/png','image/jpeg'].includes(d.mime)||typeof d.file!=='string'||d.file.length>2800000||! /^[A-Za-z0-9+/]+={0,2}$/.test(d.file))return reply({error:'Arquivo inválido.'},400);
 try{return reply({receipt:await db('rpc/plagia_receipt_submit','POST',{p_report:d.reportId,p_user:u.id,p_sha:d.sha,p_mime:d.mime,p_file:d.file})})}catch{return reply({error:'Pedido indisponível ou limite de três comprovantes atingido. Entre em contato com a equipe.'},409)}
 }
 if(op==='receipt-finish'){
 if((!isAdmin&&!cfg?.public_checkout_enabled)||!uuid(d.id)||!['read','unreadable'].includes(d.status))return reply({error:'Solicitação inválida.'},400);
 const [r]=await db('payment_receipts?'+new URLSearchParams({id:'eq.'+d.id,select:'id,orders!inner(reports!inner(user_id))','orders.reports.user_id':'eq.'+u.id}));
 if(!r)return reply({error:'Comprovante não encontrado.'},404);
 const x=d.extracted||{};const extracted={amount_cents:Number.isSafeInteger(x.amount_cents)&&x.amount_cents>=0&&x.amount_cents<=100000000?x.amount_cents:null,recipient_cnpj:typeof x.recipient_cnpj==='string'?x.recipient_cnpj.slice(0,30):null,recipient_name:typeof x.recipient_name==='string'?x.recipient_name.slice(0,150):null,recipient_bank:typeof x.recipient_bank==='string'?x.recipient_bank.slice(0,150):null,transaction_id:typeof x.transaction_id==='string'?x.transaction_id.slice(0,120):null,paid_at:typeof x.paid_at==='string'?x.paid_at.slice(0,100):null,payment_status:['completed','scheduled','other','unknown'].includes(x.payment_status)?x.payment_status:'unknown',txid:typeof x.txid==='string'?x.txid.slice(0,40):null};
 const validation=await db('rpc/plagia_validate_receipt','POST',{p_id:d.id,p_user:u.id,p_status:d.status,p_extracted:extracted});return reply({ok:true,validation});
 }
 if(op==='receipt-status'){
 if(!uuid(d.reportId))return reply({error:'Relatório inválido.'},400);
 const [r]=await db('orders?'+new URLSearchParams({report_id:'eq.'+d.reportId,select:'id,status,receipt_release_at,reports!inner(user_id),payment_receipts(id,status,created_at,validation)','reports.user_id':'eq.'+u.id}));
 if(!r)return reply({status:'none',receipt:null});
 const latest=(r.payment_receipts||[]).sort((a:any,b:any)=>b.created_at.localeCompare(a.created_at))[0];
 return reply({status:r.status,receipt:latest||null,released:r.status==='paid'||(isAdmin&&cfg?.payments_enabled===true&&cfg?.receipt_auto_release_enabled===true&&r.status==='review'&&!!r.receipt_release_at)});
 }
 if(op==='receipt-file'){
 if(!canManagePayments||!uuid(d.id))return reply({error:'Acesso negado.'},403);
 const [r]=await db('payment_receipts?id=eq.'+d.id+'&select=mime,file_base64');return r?reply(r):reply({error:'Comprovante não encontrado.'},404);
 }
 if(op==='admin-list'){if(!canManagePayments)return reply({error:'Acesso administrativo negado.'},403);const offset=d.offset??0;if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return reply({error:'Página inválida.'},400);const rows=await db('orders?select=id,report_id,txid,status,amount_cents,created_at,paid_at,payment_reference,receipt_release_at,reports(filename),payment_receipts(id,status,extracted,created_at,validation)&order=created_at.desc,id.desc&limit=51&offset='+offset);return reply({orders:rows.slice(0,50),offset,hasMore:rows.length>50})}
 if(op==='admin-confirm'){if(!canManagePayments)return reply({error:'Acesso administrativo negado.'},403);if(cfg?.payments_enabled!==true)return reply({error:'Pagamentos desativados.'},503);if(d.bankVerified!==true||d.amountCents!==2000||!uuid(d.orderId)||typeof d.reference!=='string'||d.reference.trim().length<8||d.reference.trim().length>120)return reply({error:'Confira a transação no extrato.'},400);const changed=await db('rpc/plagia_admin_confirm_payment','POST',{p_actor:u.id,p_order:d.orderId,p_reference:d.reference.trim(),p_amount:2000});return reply({confirmed:true,alreadyConfirmed:changed===false})}
 return reply({error:'Operação inválida.'},400);
 }catch{return reply({error:'Operação indisponível. Verifique os dados e tente novamente.'},503)}
});