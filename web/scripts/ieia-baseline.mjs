// Offline research baseline. No runtime integration or authorship decision.
export const FEATURES=['sentenceMean','sentenceCV','lexicalEntropy','blockTTR','blockTTRSD','repeatedFivegrams','repeatedOpenings'];
const sigmoid=x=>1/(1+Math.exp(-Math.max(-35,Math.min(35,x))));
export const vector=p=>p?.features?FEATURES.map(k=>p.features[k]):null;
export function fitBaseline(samples,{iterations=450,learningRate=.08,l2=.03}={}){
 const rows=samples.filter(r=>r.label==='human'||r.label==='ai').filter(r=>Array.isArray(r.x)&&r.x.length===FEATURES.length&&r.x.every(Number.isFinite));
 const h=rows.filter(r=>r.label==='human').length,a=rows.length-h;
 if(h<2||a<2)throw Error('both classes required');
 const d=FEATURES.length,mean=Array(d).fill(0),scale=Array(d).fill(0);
 for(const r of rows)for(let j=0;j<d;j++)mean[j]+=r.x[j]/rows.length;
 for(const r of rows)for(let j=0;j<d;j++)scale[j]+=(r.x[j]-mean[j])**2/rows.length;
 for(let j=0;j<d;j++)scale[j]=Math.sqrt(scale[j])||1;
 const x=rows.map(r=>({z:r.x.map((v,j)=>(v-mean[j])/scale[j]),y:Number(r.label==='ai'),w:r.label==='ai'?1/(2*a):1/(2*h)}));
 const weights=Array(d).fill(0);let intercept=0;
 for(let epoch=0;epoch<iterations;epoch++){const grad=weights.map(w=>l2*w);let b=0;for(const r of x){const p=sigmoid(intercept+r.z.reduce((v,z,j)=>v+z*weights[j],0)),e=r.w*(p-r.y);b+=e;for(let j=0;j<d;j++)grad[j]+=e*r.z[j]}intercept-=learningRate*b;for(let j=0;j<d;j++)weights[j]-=learningRate*grad[j]}
 return {features:[...FEATURES],mean,scale,weights,intercept,trainingCounts:{human:h,ai:a},type:'balanced-logistic-research-v1'};
}
export function scoreBaseline(model,x){if(!Array.isArray(x)||x.length!==FEATURES.length||!x.every(Number.isFinite))return null;return sigmoid(model.intercept+x.reduce((s,v,j)=>s+((v-model.mean[j])/model.scale[j])*model.weights[j],0))}
