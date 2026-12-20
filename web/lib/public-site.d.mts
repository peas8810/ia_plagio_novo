export const legacyWorkerUrl:string;
export const legacyEmailUrl:string;
export function publicSiteUrl(configured?:string|null,fallback?:string):string;
export function reportValidationUrl(publicUrl:string|undefined,code:unknown,lang:string):string;
