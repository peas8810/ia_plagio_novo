export type Source={title:string;text:string;doi?:string;url?:string};
export type Range={position:number;end:number;sourcePosition:number;sourceEnd:number;document:string;source:string;kind:'literal'|'near_literal';matchedOffsets?:number[];truncated:boolean};
export type SourceResult={title:string;doi?:string;url?:string;words:number;status:'compared'|'insufficient_text';commonWords:number;matchedWords:number;literalWords:number;percent:number|null;longestRun:number;grouping:'none'|'low'|'moderate'|'high';rangeCount:number;omittedRanges:number;nearLimited:boolean};
export type Evidence=SourceResult&{ranges:Range[];examples:Range[];coverageSpans:{position:number;end:number;kind:'literal'|'near_literal'}[]};
export function compare(text:string,sources:Source[]):{fingerprint?:{minhashAgreement:number;simhashDistance:number;bits:number}|null;methodology:string;words:number;matched:number;literalMatched:number;nearAdditional:number;percent:number|null;sourcesCompared:number;distribution:import('./stats.mjs').Distribution|null;blocks:{index:number;words:number;matched:number;percent:number}[];evidence:Evidence[];sourceResults:SourceResult[];limited:boolean};

