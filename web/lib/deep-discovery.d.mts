import type {DiscoveryResult} from './discovery-engine.mjs';
export type IdentityHints={consent?:boolean;title?:string;doi?:string;phrase?:string};
export function identityHints(value:unknown):IdentityHints;
export function suggestIdentity(text:string):{title:string;doi:string;phrase:string};
export function titleMatch(a:string,b:string):number;
export function deepDiscovery(identity:unknown,options?:{fetchImpl?:typeof fetch;parsePDF?:(bytes:Uint8Array,maxPages:number)=>Promise<{text:string;complete:boolean}|null>;unpaywallEmail?:string}):Promise<DiscoveryResult&{attempted:boolean}>;
export function mergeDeep(base:DiscoveryResult,deep:DiscoveryResult&{attempted:boolean}):DiscoveryResult;
