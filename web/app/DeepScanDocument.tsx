'use client';
import {useState} from 'react';
import type {Evidence} from '../lib/similarity.mjs';
import {useLanguage} from './LanguageProvider';
// Work from the same NFKC/lowercase token stream as the engine. This preserves
// normalized punctuation and whitespace, but does not imply physical PDF coordinates.
export default function DeepScanDocument({text,evidence}:{text:string;evidence:Evidence}){
 const {lang}=useLanguage();
 const [open,setOpen]=useState(false);
 const msg=(pt:string,en:string,es:string)=>lang==='en'?en:lang==='es'?es:pt;
 if(!open)return <button type="button" className="secondary" onClick={()=>setOpen(true)}>{msg('Ver documento completo marcado','View full highlighted document','Ver documento completo marcado')}</button>;
 const normalized=text.normalize('NFKC').toLocaleLowerCase('pt-BR');
 const words=Array.from(normalized.matchAll(/[\p{L}\p{N}]+/gu));
 const spans=evidence.coverageSpans||[];
 const pieces=[];let cursor=0;
 for(const span of spans){const start=words[span.position-1],end=words[span.end-1];if(!start||!end)continue;
  const a=start.index!,b=end.index!+end[0].length;
  if(a<cursor)continue;
  if(a>cursor)pieces.push(<span key={'plain'+a}>{normalized.slice(cursor,a)}</span>);
  pieces.push(<mark key={'match'+a} style={{background:span.kind==='literal'?'#ffd9d9':'#fff1b8',color:'#17232b'}}>{normalized.slice(a,b)}</mark>);cursor=b;
 }
 pieces.push(<span key="tail">{normalized.slice(cursor)}</span>);
 return <section><button type="button" className="secondary" onClick={()=>setOpen(false)}>{msg('Fechar documento','Close document','Cerrar documento')}</button>
 <p className="fine">{msg('Visualização local do texto normalizado. Vermelho: literal; amarelo: quase literal. Não representa a paginação do PDF original.','Local normalized text view. Red: exact; yellow: near-exact. Not original PDF pagination.','Vista local del texto normalizado. Rojo: literal; amarillo: casi literal. No representa las páginas del PDF original.')}</p>
 <div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:650,overflowY:'auto',lineHeight:1.8,border:'1px solid #dce4ea',padding:16,borderRadius:8}}>{pieces}</div></section>;
}
