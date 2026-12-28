const LABELS=['entailment','neutral','contradiction'];
const MARGIN=.15; // provisional, uncalibrated abstention rule
function distribution(x){
 if(!x||typeof x!=='object'||Object.keys(x).length!==3||!LABELS.every(k=>Number.isFinite(x[k])&&x[k]>=0&&x[k]<=1)||Math.abs(LABELS.reduce((s,k)=>s+x[k],0)-1)>1e-4)throw Error('invalid distribution');
 return Object.fromEntries(LABELS.map(k=>[k,x[k]]));
}
function decide(x){const a=LABELS.slice().sort((a,b)=>x[b]-x[a]);return x[a[0]]-x[a[1]]>=MARGIN?a[0]:null}
export function reviewRelation(row){
 if(row?.status==='too_long')return {status:'too_long',relation:'inconclusive'};
 if(row?.status!=='ok')throw Error('invalid NLI response');
 const forward=distribution(row.forward),reverse=distribution(row.reverse);
 const a=decide(forward),b=decide(reverse);
 const relation=a===b&&a?{entailment:'possible_equivalence',neutral:'neutral_relation',contradiction:'possible_contradiction'}[a]:'inconclusive';
 return {status:'ok',relation,forward,reverse};
}
export async function reviewCandidates(ranked,nliBatch,neural){
 if(typeof nliBatch!=='function')return {status:'not_configured',reviewed:0,findings:[]};
 if(!neural)return {status:'embedding_unavailable',reviewed:0,findings:[]};
 const eligible=ranked.filter(c=>c.nliPair&&c.semanticWindow);
 // NLI follows semantic ranking independently; the literal matcher already retains literal evidence.
 const selected=eligible.slice().sort((a,b)=>b.priority-a.priority||a.doi.localeCompare(b.doi)).slice(0,8);
 if(!selected.length)return {status:'no_candidates',reviewed:0,findings:[]};
 try{
  const rows=await nliBatch(selected.map(c=>c.nliPair));
  if(!Array.isArray(rows)||rows.length!==selected.length)throw Error('invalid NLI response count');
  const findings=rows.map((row,i)=>{const c=selected[i];return {doi:c.doi,title:c.title,textScope:c.scope,cosine:c.priority,window:c.semanticWindow,...reviewRelation(row),classification:'candidate_for_human_review'}});
  const reviewed=findings.filter(f=>f.status==='ok').length;
  return {status:reviewed===selected.length?'completed':reviewed?'partial':'abstained',reviewed,selected:selected.length,eligible:eligible.length,findings};
 }catch{return {status:'unavailable',reviewed:0,findings:[]}}
}
