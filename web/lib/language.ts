export type Language='pt'|'en'|'es';
export const languages=[{id:'pt',name:'Português'},{id:'en',name:'English'},{id:'es',name:'Español'}] as const;
export const language=(value:unknown):Language=>value==='en'||value==='es'?value:'pt';
export const locale=(lang:Language)=>lang==='en'?'en-US':lang==='es'?'es-ES':'pt-BR';
export const choose=(lang:Language,pt:string,en:string,es:string)=>lang==='en'?en:lang==='es'?es:pt;
