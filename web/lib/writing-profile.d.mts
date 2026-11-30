export const IEIA_VERSION:string;
export type WritingProfile={version:string;status:'inconclusive';calibrated:false;words:number;sentences:number;referencesExcluded:boolean;reason:'insufficient_sample'|'not_calibrated';features:null|{sentenceMean:number;sentenceCV:number;lexicalEntropy:number;blockTTR:number;blockTTRSD:number;repeatedFivegrams:number;repeatedOpenings:number;blocks:number}};
export function writingProfile(text:string):WritingProfile;
