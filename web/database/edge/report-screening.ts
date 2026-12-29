import {choose,type Language} from './language.ts';
export function similarityScreen(c:any,lang:Language){
 const p=c?.percent;
 if(typeof p!=='number'||!Number.isFinite(p)||p<0||p>100||!(c?.sourcesCompared>0)||!(c?.words>0))return {band:'unknown',label:choose(lang,'Análise inconclusiva: sem fontes textuais comparáveis','Inconclusive: no comparable text sources','Análisis no concluyente: sin fuentes textuales comparables'),percent:null,showPercent:false};
 const band=p<10?'low':p<25?'moderate':p<50?'high':p<100?'very_high':'total';
 const labels={low:choose(lang,'Baixos indícios de plágio','Low indications of plagiarism','Bajos indicios de plagio'),moderate:choose(lang,'Indícios moderados de plágio','Moderate indications of plagiarism','Indicios moderados de plagio'),high:choose(lang,'Altos indícios de plágio','High indications of plagiarism','Altos indicios de plagio'),very_high:choose(lang,'Indícios muito altos de plágio','Very high indications of plagiarism','Indicios muy altos de plagio'),total:choose(lang,'Correspondência textual total - revisar autoria e citações','Full textual match - review authorship and citations','Coincidencia textual total - revisar autoría y citas')};
 return {band,label:labels[band],percent:p,showPercent:p>=10};
}
export function writingRegularity(wp:any,lang:Language){
 const cv=wp?.features?.sentenceCV;
 if(wp?.version!=='0.1-experimental'||!(wp?.words>=300)||!(wp?.sentences>=15)||typeof cv!=='number'||!Number.isFinite(cv)||cv<0)return null;
 const band=cv<=20?'high':cv<=40?'moderate':'low';
 return {cv,band,label:band==='high'?choose(lang,'Alta regularidade de extensão das frases','High sentence-length regularity','Alta regularidad de extensión de las frases'):band==='moderate'?choose(lang,'Regularidade moderada de extensão das frases','Moderate sentence-length regularity','Regularidad moderada de extensión de las frases'):choose(lang,'Baixa regularidade de extensão das frases','Low sentence-length regularity','Baja regularidad de extensión de las frases')};
}

export function referenceScreening(c:any,bibliography:any[]=[],evidence:any[]=[]){
 const known=(p:unknown):p is number=>typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=100;
 const rows:Array<{title:string;doi?:string;url?:string;percent:number|null;status:string;matchedWords?:number}>=Array.isArray(c?.sourceResults)?c.sourceResults.map((s:any)=>({title:String(s.title||s.doi||s.url||''),doi:s.doi,url:s.url,percent:s.status==='compared'&&known(s.percent)?s.percent:null,status:s.status==='compared'&&known(s.percent)?'compared':s.status==='insufficient_text'?'insufficient_text':'unavailable',matchedWords:s.matchedWords})): [];
 const same=(a:any,b:any)=>a.doi&&b.doi?String(a.doi).toLowerCase()===String(b.doi).toLowerCase():a.url&&b.url?a.url===b.url:!!a.title&&a.title===b.title;
 const authoritative=Array.isArray(c?.sourceResults);
 for(const b of bibliography){if(rows.some(s=>same(s,b)))continue;const hit=!authoritative&&evidence.find(e=>same(e,b));const p=hit&&c?.words>0?100*hit.matchedWords/c.words:null;rows.push({title:String(b.title||b.doi||b.url||''),doi:b.doi,url:b.url,percent:known(p)?p:null,status:known(p)?'compared':b.compared?'unavailable':'not_compared',matchedWords:hit?hit.matchedWords:undefined});}
 if(!authoritative){for(const e of evidence){if(rows.some(s=>same(s,e)))continue;const p=c?.words>0?100*e.matchedWords/c.words:null;rows.push({title:String(e.title||e.doi||e.url||''),doi:e.doi,url:e.url,percent:known(p)?p:null,status:known(p)?'compared':'unavailable',matchedWords:e.matchedWords});}}
 const compared=rows.filter(s=>s.percent!==null),n=compared.length;
 // A partial legacy record cannot establish the mean of all compared references.
 const complete=Number.isInteger(c?.sourcesCompared)&&c.sourcesCompared===n&&n>0;
 return {rows,compared:n,unavailable:rows.length-n,average:complete?compared.reduce((a,s)=>a+s.percent!,0)/n:null,complete};
}
