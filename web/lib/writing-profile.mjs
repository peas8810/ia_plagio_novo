import {tokens,describe} from './stats.mjs';
// Descriptive screening only. No classifier, probability, or authorship conclusion.
export const IEIA_VERSION='0.1-experimental';
export function writingProfile(text){
 const lines=String(text??'').normalize('NFKC').split(/\r?\n/);
 const end=lines.findIndex(line=>/^(?:\d+(?:\.\d+)*[.)]?\s+)?(?:referências(?: bibliográficas)?|references|bibliografía|bibliografia|referencias(?: bibliográficas)?|literature cited)\s*[:.]?$/iu.test(line.trim()));
 const body=(end<0?lines:lines.slice(0,end)).join('\n').replace(/https?:\/\/[^\s]+/gi,' ').replace(/\[\s*\d+(?:\s*[,;–-]\s*\d+)*\s*\]/g,' ');
 const words=tokens(body).filter(w=>/\p{L}/u.test(w));
 const sentences=body.split(/[.!?]+(?:\s|$)/u).map(s=>tokens(s).filter(w=>/\p{L}/u.test(w))).filter(s=>s.length>=3);
 const base={version:IEIA_VERSION,status:'inconclusive',calibrated:false,words:words.length,sentences:sentences.length,referencesExcluded:end>=0};
 if(words.length<300||sentences.length<15)return {...base,reason:'insufficient_sample',features:null};
 const lengths=describe(sentences.map(s=>s.length));
 const counts=new Map(),grams=new Map(),starts=new Map(),blocks=[];
 for(const w of words)counts.set(w,(counts.get(w)||0)+1);
 for(let i=0;i+5<=words.length;i++){const k=words.slice(i,i+5).join(' ');grams.set(k,(grams.get(k)||0)+1)}
 for(const s of sentences){const k=s.slice(0,3).join(' ');starts.set(k,(starts.get(k)||0)+1)}
 for(let i=0;i+100<=words.length;i+=100)blocks.push(new Set(words.slice(i,i+100)).size/100);
 const blockStats=describe(blocks);
 let entropy=0;for(const n of counts.values()){const p=n/words.length;entropy-=p*Math.log2(p)}
 const repeated=m=>[...m.values()].reduce((sum,n)=>sum+Math.max(0,n-1),0);
 return {...base,reason:'not_calibrated',features:{sentenceMean:lengths.mean,sentenceCV:100*lengths.sd/lengths.mean,lexicalEntropy:entropy,blockTTR:100*blockStats.mean,blockTTRSD:100*blockStats.sd,repeatedFivegrams:100*repeated(grams)/(words.length-4),repeatedOpenings:100*repeated(starts)/sentences.length,blocks:blocks.length}};
}
