// Deterministic local sketches, no external service. Not a plagiarism percentage.
const words=s=>String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0};
function mix(x){x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0}
export function fingerprint(text){
 const w=words(text),set=new Set(),mins=Array(32).fill(0xffffffff),bits=new Int32Array(32);
 for(let i=0;i+5<=w.length;i++)set.add(hash(w.slice(i,i+5).join(' ')));
 for(const x of set){for(let i=0;i<32;i++){mins[i]=Math.min(mins[i],mix(x^Math.imul(i+1,0x9e3779b1)));bits[i]+=(x>>>i)&1?1:-1}}
 let sim=0;for(let i=0;i<32;i++)if(bits[i]>0)sim=(sim|(1<<i))>>>0;
 return {minhash:mins,simhash:sim,shingles:set.size};
}
export function fingerprintComparison(a,b){const x=fingerprint(a),y=fingerprint(b);if(!x.shingles||!y.shingles)return null;let distance=0,v=(x.simhash^y.simhash)>>>0;while(v){v=(v&(v-1))>>>0;distance++}return {minhashAgreement:x.minhash.filter((n,i)=>n===y.minhash[i]).length/32,simhashDistance:distance,bits:32}}
