'use client';
import {useEffect,useState,useRef} from 'react';
import {useLanguage,ReportLanguage} from './LanguageProvider';
import {type Language} from '../lib/language';
import RegistryPanel from './RegistryPanel';
import {paymentLabel,emissionLabel,isOperationallyReleased} from '../lib/payment-display.mjs';
import {managementFinance} from '../lib/management-finance.mjs';
type Summary={users:number;confirmed:number;reports:number;issued:number;paid:number;pending:number;paid_cents:number;paid_month_cents:number;receipt_review:number;document_approved:number;document_approved_cents:number;document_approved_month_cents:number;pending_cents:number;ai_today:number;payments_enabled:boolean;public_checkout_enabled:boolean};
type Row={id:string;filename:string;created_at:string;email:string|null;whatsapp:string|null;similarity:number|null;state:string;methodology_version:string;payment_status:string|null;amount_cents:number|null;paid_at:string|null;receipt_release_at:string|null;txid:string|null;verification_code:string|null;issued_at:string|null;revoked_at:string|null;receipt_status?:string|null;receipt_consistent?:boolean|null;receipt_disposition?:string|null;pdf_generated_at?:string|null};
type Page={as_of?:string;summary:Summary;reports:Row[];total:number;offset:number;limit:number};

type Query={offset:number;search:string;filter:string;limit:number};
const initialQuery:Query={offset:0,search:'',filter:'all',limit:10};
export default function ManagementPanel({token,onPayments}:{token:string;onPayments:()=>void}){
 const {lang,t,locale}=useLanguage();
 const [data,setData]=useState<Page|null>(null),[loading,setLoading]=useState(true),[downloading,setDownloading]=useState<string|null>(null),[error,setError]=useState(''),[downloadError,setDownloadError]=useState(''),[search,setSearch]=useState(''),[query,setQuery]=useState<Query>(initialQuery),[view,setView]=useState<'reports'|'users'>('reports'),[pdfLang,setPdfLang]=useState<Language|null>(null),[refresh,setRefresh]=useState(0),[lastUpdated,setLastUpdated]=useState<string|null>(null);
 const downloadRef=useRef(false);
 const currency=(n:number|null|undefined)=>n==null?'—':(n/100).toLocaleString(locale,{style:'currency',currency:'BRL'});
 const fmt=(n:number)=>n.toLocaleString(locale,{maximumFractionDigits:2});
 const date=(v:string|null|undefined)=>v?new Date(v).toLocaleString(locale,{timeZone:'America/Sao_Paulo'}):'—';
 const monthName=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'America/Sao_Paulo'}).format(lastUpdated?new Date(lastUpdated):new Date());
 useEffect(()=>{setData(null);setLastUpdated(null);setQuery(initialQuery);setSearch('')},[token]);
 useEffect(()=>{
  if(!token)return;
  let active=true,inFlight=false;let controller:AbortController|null=null;
  async function load(interactive=false){
   if(!active||inFlight||(!interactive&&downloadRef.current))return;
   inFlight=true;controller=new AbortController();const timeout=setTimeout(()=>controller?.abort(),25000);
   if(interactive)setLoading(true);
   try{
    const params=new URLSearchParams({offset:String(query.offset),search:query.search,filter:query.filter,limit:String(query.limit)});
    const r=await fetch('/plagio/api/management?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal});
    const d=await r.json();if(!r.ok||!d.summary||!Array.isArray(d.reports))throw Error(d.error||'Serviço indisponível.');
    if(active){setData(d);setLastUpdated(d.as_of||new Date().toISOString());setError('');if(query.offset>0&&query.offset>=d.total)setQuery(q=>({...q,offset:Math.max(0,Math.floor((Math.max(d.total,1)-1)/q.limit)*q.limit)}))}
   }catch(e){if(active)setError(e instanceof Error?e.message:'Serviço indisponível.')}
   finally{clearTimeout(timeout);inFlight=false;if(active)setLoading(false)}
  }
  void load(true);
  const poll=()=>{if(document.visibilityState==='visible')void load()};
  const interval=setInterval(poll,30000);document.addEventListener('visibilitychange',poll);
  return()=>{active=false;controller?.abort();clearInterval(interval);document.removeEventListener('visibilitychange',poll)};
 },[token,query,refresh]);
 async function download(id:string,issue=false){
  if(issue&&!window.confirm(t('Emitir este relatório administrativamente, sem confirmar pagamento?')))return;
  downloadRef.current=true;setDownloading(id);setDownloadError('');
  try{const l=pdfLang||lang;const r=await fetch(issue?'/plagio/api/management':'/plagio/api/management?reportId='+encodeURIComponent(id)+'&lang='+l,{method:issue?'POST':'GET',headers:{Authorization:'Bearer '+token,...(issue?{'Content-Type':'application/json'}:{})},...(issue?{body:JSON.stringify({reportId:id,lang:l,confirm:true})}:{}),cache:'no-store'});if(!r.ok){const d=await r.json();throw Error(d.error||'Falha ao baixar.')}const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download='PlagIA-'+id+'-'+l+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);if(issue)setRefresh(n=>n+1)}
  catch(e){if(issue)setRefresh(n=>n+1);setDownloadError(e instanceof Error?e.message:'Falha ao baixar.')}finally{downloadRef.current=false;setDownloading(null)}
 }
 const s=data?.summary,f=managementFinance(s),busy=loading||downloading!==null;
 return <section className="panel management-panel management-v2" id="gestao-geral">
  <header className="mg-header"><div><p className="eyebrow">{t('ADMINISTRAÇÃO · PLAGIA')}</p><h2>{t('Gestão geral do PlagIA')}</h2><div className="mg-freshness" role="status"><span className={'mg-dot '+(error?'is-stale':lastUpdated?'is-live':'')}/>{lastUpdated?<>{t('Atualizado em')} {date(lastUpdated)} · {t('horário de Brasília')}</>:t('Consultando dados…')}{error&&lastUpdated&&<> · {t('Dados anteriores')}</>}</div></div><div className="mg-header-actions"><button className="secondary" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>{loading?t('Atualizando…'):t('Atualizar painel')}</button><button className="secondary" onClick={onPayments}>{t('Conciliação de pagamentos')}</button></div></header>
  {error&&<div className="mg-alert" role="alert">{t('Não foi possível atualizar os dados.')}{lastUpdated&&<> {t('Os últimos valores consultados continuam visíveis.')}</>} <button className="secondary" disabled={loading} onClick={()=>setRefresh(n=>n+1)}>{t('Tentar novamente')}</button></div>}
  {s&&<>
   <div className="mg-section-heading"><h3>{t('Financeiro')}</h3><span>{monthName}</span></div>
   <div className="mg-financial-grid">
    <article className="mg-total-card"><span className="mg-kpi-label">{t('Total de pedidos aprovados')}</span><strong className="mg-value">{currency(f.total)}</strong><span className="mg-total-caption">{fmt(s.paid+(s.document_approved??0))} {t('pedidos')}</span><div className="mg-composition" role="img" aria-label={t('Composição do total')+': '+currency(f.confirmed)+' / '+currency(f.approved)}><span style={{width:f.confirmedShare+'%'}}/><span style={{width:(f.total&&f.approved!==null?100-f.confirmedShare:0)+'%'}}/></div><div className="mg-legend"><span><i className="mg-key confirmed"/>{t('Conciliado')}</span><span><i className="mg-key approved"/>{t('Aprovado documentalmente')}</span></div></article>
    <article className="mg-money-card mg-confirmed"><span className="mg-kpi-label">{t('Receita conciliada')}</span><strong className="mg-value">{currency(f.confirmed)}</strong><span>{fmt(s.paid)} {t('recebimentos confirmados')}</span><div className="mg-subvalue"><span>{t('Neste mês')}</span><strong>{currency(f.confirmedMonth)}</strong></div></article>
    <article className="mg-money-card mg-approved"><span className="mg-kpi-label">{t('Comprovantes aprovados automaticamente')}</span><strong className="mg-value">{currency(f.approved)}</strong><span>{fmt(s.document_approved??0)} {t('pedidos')} · {t('Sem conciliação no banco')}</span><div className="mg-subvalue"><span>{t('Neste mês')}</span><strong>{currency(f.approvedMonth)}</strong></div></article>
    <article className="mg-money-card"><span className="mg-kpi-label">{t('Total aprovado neste mês')}</span><strong className="mg-value">{currency(f.month)}</strong><span>{t('Pagamento ou aprovação registrada no mês')}</span><div className="mg-subvalue"><span>{t('Pendentes de liberação')}</span><strong>{currency(f.pending)}</strong></div></article>
   </div>
   <p className="mg-financial-note">{t('O total aprovado soma recebimentos conciliados e comprovantes aprovados ainda não conciliados, sem duplicidade. Não representa saldo bancário.')}</p>
   <div className="mg-section-heading"><h3>{t('Operação')}</h3><div className="mg-service-status"><span className={'mg-service '+(s.payments_enabled?'ok':'off')}>{t('Pagamentos')}: {t(s.payments_enabled?'Ativo':'Inativo')}</span><span className={'mg-service '+(s.public_checkout_enabled?'ok':'off')}>{t('Emissão comercial')}: {t(s.public_checkout_enabled?'Ativo':'Inativo')}</span></div></div>
   <div className="mg-ops-grid">{[['Total de cadastros',s.users],['E-mails confirmados',s.confirmed],['Análises salvas',s.reports],['Registros de emissão ativos',s.issued],['Pedidos pendentes de liberação',s.pending],['Consultas avançadas hoje (UTC)',s.ai_today]].map(([k,v])=><article className="mg-op" key={String(k)}><span>{t(String(k))}</span><strong>{fmt(Number(v))}</strong></article>)}</div>
  </>}
  <div className="mg-tabs" role="group" aria-label={t('Gestão geral do PlagIA')}><button type="button" aria-pressed={view==='reports'} onClick={()=>setView('reports')}>{t('Relatórios e pedidos')}</button><button type="button" aria-pressed={view==='users'} onClick={()=>setView('users')}>{t('Usuários e contatos')}</button></div>
  {view==='users'?<RegistryPanel token={token}/>:<div className="mg-list">
   <form onSubmit={e=>{e.preventDefault();setQuery(q=>({...q,offset:0,search:search.trim()}))}} className="mg-filters"><label className="field mg-search">{t('Pesquisar em todos os relatórios')}<input value={search} maxLength={150} onChange={e=>setSearch(e.target.value)} placeholder={t('E-mail, WhatsApp, documento ou TXID')}/></label><label className="field">{t('Situação')}<select value={query.filter} onChange={e=>setQuery(q=>({...q,offset:0,filter:e.target.value}))}>{[['all','Todos'],['issued','Emitidos'],['paid','Pagos'],['pending','Pendentes de liberação'],['no_order','Sem pedido']].map(([k,v])=><option value={k} key={k}>{t(v)}</option>)}</select></label><button disabled={loading} type="submit">{t('Pesquisar')}</button></form>
   <div className="mg-list-toolbar"><strong>{data?fmt(data.total)+' '+t('relatórios'):'—'}</strong><div><ReportLanguage value={pdfLang||lang} onChange={setPdfLang}/><label className="field mg-page-size">{t('Relatórios por página')}<select value={query.limit} disabled={loading} onChange={e=>setQuery(q=>({...q,offset:0,limit:Number(e.target.value)}))}>{[10,25,50,100].map(n=><option key={n} value={n}>{n}</option>)}</select></label></div></div>
   {downloadError&&<p className="mg-alert" role="alert">{t(downloadError)}</p>}
   {data&&<><div className="tablewrap mg-table-wrap" aria-busy={loading}><table className="mg-table"><thead><tr>{['Documento','Pesquisador','Análise','Pagamento','Emissão','Ações'].map(k=><th key={k}>{t(k)}</th>)}</tr></thead><tbody>{data.reports.map(r=>{const payment=paymentLabel({status:r.payment_status,releasedAt:r.receipt_release_at,receiptStatus:r.receipt_status,consistent:r.receipt_consistent,disposition:r.receipt_disposition}),emission=emissionLabel({issuedAt:r.issued_at,revokedAt:r.revoked_at,status:r.payment_status,releasedAt:r.receipt_release_at});const payClass=payment==='Pagamento confirmado'?'green':payment==='Comprovante aprovado'?'blue':payment==='Comprovante inconsistente'||payment==='Comprovante já utilizado'?'red':'neutral';return <tr key={r.id}><td><strong className="mg-document">{r.filename}</strong><details className="mg-details"><summary>{t('ID do relatório')}</summary><small className="management-id">{r.id}</small></details></td><td><span className="mg-contact">{r.email||'—'}</span><small className="mg-secondary">{r.whatsapp||'—'}</small></td><td><strong>{typeof r.similarity==='number'?fmt(r.similarity)+'%':'—'}</strong><small className="mg-secondary">{date(r.created_at)}</small></td><td><span className={'mg-badge '+payClass}>{t(payment)}</span>{r.amount_cents!==null&&<strong className="mg-cell-amount">{currency(r.amount_cents)}</strong>}{r.paid_at&&<small className="mg-secondary">{date(r.paid_at)}</small>}{r.txid&&<details className="mg-details"><summary>TXID</summary><small className="management-id">{r.txid}</small></details>}</td><td><span className={'mg-badge '+(r.revoked_at?'red':r.issued_at?'green':isOperationallyReleased(r.payment_status,r.receipt_release_at)?'blue':'neutral')}>{t(emission)}</span>{r.issued_at&&!r.revoked_at&&<small className="mg-secondary">{date(r.issued_at)}</small>}{r.verification_code&&!r.revoked_at&&<details className="mg-details"><summary>{t('Código de validação')}</summary><small className="management-id">{r.verification_code}</small></details>}</td><td>{r.issued_at&&!r.revoked_at?<button disabled={busy} className="secondary mg-download" onClick={()=>download(r.id)}>{downloading===r.id?t('Processando…'):t('Baixar relatório PDF')}</button>:isOperationallyReleased(r.payment_status,r.receipt_release_at)&&!r.revoked_at?<span className="mg-secondary">{t('Gerando PDF automaticamente')}</span>:r.state==='completed'&&!r.revoked_at?<button disabled={busy} className="mg-download" onClick={()=>download(r.id,true)}>{t('Emitir relatório PDF')}</button>:<span>—</span>}</td></tr>})}</tbody></table>{!data.reports.length&&<p className="mg-empty">{t('Nenhum relatório localizado.')}</p>}</div><div className="mg-pagination"><span>{data.total?data.offset+1:0}–{Math.min(data.offset+data.limit,data.total)} / {data.total}</span><div><button className="secondary" disabled={loading||data.offset===0} onClick={()=>setQuery(q=>({...q,offset:Math.max(0,data.offset-data.limit)}))}>{t('Anterior')}</button><button className="secondary" disabled={loading||data.offset+data.limit>=data.total} onClick={()=>setQuery(q=>({...q,offset:data.offset+data.limit}))}>{t('Próxima')}</button></div></div></>}
   {loading&&!data&&<p role="status" className="mg-empty">{t('Consultando dados…')}</p>}
  </div>}
 </section>
}
