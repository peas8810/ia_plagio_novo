import {unzipSync} from 'fflate';
const LIMIT=100000;
function validate(s:string){if(s.trim().length<30)throw Error('Não foi encontrado texto suficiente. PDFs digitalizados precisam de OCR.');if(s.length>LIMIT)throw Error('O texto excede 100 mil caracteres. Divida o documento em partes.');return s}
export async function extractDocument(file:File):Promise<string>{
 if(file.size>5*1024*1024)throw Error('Limite de arquivo: 5 MB.');
 const ext=file.name.split('.').pop()?.toLowerCase();
 if(ext==='txt')return validate(await file.text());
 if(ext==='docx'){
 const zip=new Uint8Array(await file.arrayBuffer());
 let size=0;const parts=unzipSync(zip,{filter(f){if(f.name!=='word/document.xml')return false;size+=f.originalSize;if(size>5*1024*1024)throw Error('Documento interno muito grande.');return true}});
 const raw=parts['word/document.xml'];if(!raw)throw Error('DOCX inválido.');
 const doc=new DOMParser().parseFromString(new TextDecoder().decode(raw),'application/xml');if(doc.querySelector('parsererror'))throw Error('XML inválido.');
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 return validate(Array.from(doc.getElementsByTagNameNS(ns,'p')).map(p=>Array.from(p.getElementsByTagNameNS(ns,'t')).map(t=>t.textContent||'').join('')).join('\n\n'));
 }
 if(ext==='pdf'){
 const pdfjs=await import('pdfjs-dist');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 try{const doc=await task.promise;if(doc.numPages>100)throw Error('Limite de 100 páginas.');const pages:string[]=[];let length=0;for(let n=1;n<=doc.numPages;n++){const page=await doc.getPage(n);const data=await page.getTextContent();const s=data.items.map(i=>'str' in i?i.str+(i.hasEOL?'\n':' '):'').join('');length+=s.length;if(length>LIMIT)throw Error('O texto excede 100 mil caracteres.');pages.push(s);page.cleanup()}return validate(pages.join('\n\n'))}finally{await task.destroy()}
 }
 throw Error('Formato não suportado. Use PDF, DOCX ou TXT.');
}