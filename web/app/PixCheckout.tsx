'use client';
import {useLanguage,LanguageSelect,ReportLanguage} from './LanguageProvider';
import {type Language} from '../lib/language';
import {useEffect,useState} from 'react';
import QRCode from 'qrcode';
import ReceiptUpload from './ReceiptUpload';

export default function PixCheckout({reportId,accessToken}:{reportId:string;accessToken:string}){
const {lang,t,locale}=useLanguage();
 const [payload,setPayload]=useState(''),[image,setImage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(true),[attempt,setAttempt]=useState(0),[copied,setCopied]=useState(false),[termsAccepted,setTermsAccepted]=useState(false);
 useEffect(()=>{if(!termsAccepted)return;let active=true;const controller=new AbortController();setBusy(true);setError('');setPayload('');setImage('');setCopied(false);
 (async()=>{try{const r=await fetch('/plagio/api/pix',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify({reportId,termsAccepted:true,termsVersion:'2026-11-30-v1'}),signal:controller.signal});const d=await r.json();if(!r.ok)throw Error(d.error||'Não foi possível preparar o PIX.');if(typeof d.payload!=='string'||!d.payload)throw Error('Código PIX não recebido.');if(!active)return;setPayload(d.payload);if(typeof d.image==='string'&&d.image.startsWith('data:image/png;base64,')){setImage(d.image)}else{try{const qr=await QRCode.toDataURL(d.payload,{width:280,margin:4,errorCorrectionLevel:'M'});if(active)setImage(qr)}catch{if(active)setError('Imagem indisponível. Use o código PIX copia e cola abaixo.')}}}catch(e){if(active)setError(e instanceof Error?e.message:'Falha ao gerar PIX.')}finally{if(active)setBusy(false)}})();
 return()=>{active=false;controller.abort()};},[reportId,accessToken,attempt,termsAccepted]);
 async function copy(){try{await navigator.clipboard.writeText(payload);setCopied(true)}catch{setError('Copie manualmente o código na caixa abaixo.')}} 
 return <section className="pix-panel"><div className="pix-heading"><div><p className="eyebrow">{t("PASSO 1 · PAGAMENTO")}</p><h3>{t("Pague com PIX")}</h3></div><strong className="pix-amount">R$ 20,00</strong></div>
 <p className="fine">System UJN International · CNPJ 53.275.018/0001-62</p>
 {!termsAccepted&&<><p>{t("O PDF custa R$ 20,00, em pagamento único. Será liberado após a conferência do recebimento.")}</p><label className="receipt-consent"><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)}/><span>{t("Li e aceito os ")}<a href="/plagio/termos" target="_blank" rel="noreferrer">{t("Termos de Uso e a Política de Privacidade")}</a>{t(" e desejo emitir este relatório.")}</span></label></>}{termsAccepted&&busy&&<p role="status" className="pix-status">{t("Preparando seu QR Code…")}</p>}
 {error&&<div className="pix-error" role="alert"><p>{t(error)}</p>{!payload&&<button className="secondary" disabled={busy} onClick={()=>setAttempt(n=>n+1)}>{t("Tentar novamente")}</button>}</div>}
 {termsAccepted&&payload&&<><div className="pix-content">{image?<img src={image} alt={t("QR Code PIX de R$ 20,00")} width={280} height={280}/>:<p>{t("Use o PIX copia e cola.")}</p>}<div><h4>{t("Escaneie ou copie o código")}</h4><p>{t("Abra o aplicativo do seu banco e escolha pagar com PIX. Confira o valor e o titular da chave antes de pagar.")}</p><button onClick={copy}>{copied?t("Código copiado"):t("Copiar código PIX")}</button><details open={!image}><summary>{t("Mostrar código copia e cola")}</summary><textarea readOnly value={payload} aria-label={t("PIX copia e cola")} onFocus={e=>e.target.select()}/></details></div></div><ReceiptUpload reportId={reportId} accessToken={accessToken}/></>}
 </section>
}