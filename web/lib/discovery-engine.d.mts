export type Work={doi:string;title:string;journal:string;year:number|null;abstract:string;url:string;provider:string;pmcid?:string;openAccess?:boolean;textScope:'abstract'|'body_excerpt'|'metadata'|'full_text';identityMatch?:string;fullTextUrl?:string};
export type DiscoveryResult={works:Work[];providers:{name:string;status:string}[];scope:string;identity?:{candidates:number;fullTexts:number;partialTexts:number}};
export function planQueries(query:string):{primary:string;focused:string[]};
export function createDiscoveryEngine(options?:{fetchImpl?:typeof fetch;now?:()=>number}):(query:string)=>Promise<DiscoveryResult>;

export function lexicalRelevance(query:string,work:Pick<Work,'title'|'abstract'>):number;


