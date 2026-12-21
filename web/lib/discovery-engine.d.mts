export type Work={doi:string;title:string;journal:string;year:number|null;abstract:string;url:string;provider:string;pmcid?:string;openAccess?:boolean;textScope:'abstract'|'body_excerpt'};
export type DiscoveryResult={works:Work[];providers:{name:string;status:string}[];scope:string};
export function planQueries(query:string):{primary:string;focused:string[]};
export function createDiscoveryEngine(options?:{fetchImpl?:typeof fetch;openAlexKey?:string;now?:()=>number}):(query:string)=>Promise<DiscoveryResult>;
