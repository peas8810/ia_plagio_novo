"""Read-only held-out model comparison. Never exports held-out training examples."""
import argparse,collections,json,math,pathlib
import review,blind_review
from train_nli import LABELS
SIGNALS={'entailment':'possible_equivalence','neutral':'neutral_relation','contradiction':'possible_contradiction'}
VALID=set(SIGNALS.values())|{'inconclusive'}
def truth(root,queue,authorized):
 s,p=review.read_inputs(root);rows=blind_review.readcsv(queue);seen=set();out={}
 for r in rows:
  i=r['pair_id']
  if i in seen or i not in p:raise ValueError('invalid review row')
  seen.add(i)
  if p[i]['split']!='holdout':continue
  if r['split']!='holdout' or r['proposed_label']!=p[i]['proposed_label'] or any(r.get(k)!=v for k,v in blind_review.expected(p[i],s).items()):raise ValueError('tampered review')
  a,b=r['reviewer_1'].strip(),r['reviewer_2'].strip();label=r['label_1'].strip()
  if not a or not b or a==b or not {a,b}<=authorized or label!=r['label_2'].strip() or label not in LABELS:continue
  sa,sb=s[p[i]['source_a']],s[p[i]['source_b']]
  out[i]={'target':SIGNALS[LABELS[label]],'label':label,'pt':sa['language']==sb['language']=='pt','synthetic':sa['origin']=='synthetic_control' or sb['origin']=='synthetic_control'}
 return out
def wilson(k,n,z=1.96):
 if not n:return None
 p=k/n;den=1+z*z/n;center=(p+z*z/(2*n))/den;half=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
 return [max(0,center-half),min(1,center+half)]
def score(t,p):
 if set(t)!=set(p) or any(v not in VALID for v in p.values()):raise ValueError('predictions must exactly cover approved holdout')
 def measure(sub,condition):
  n=len(sub);k=sum(condition(i) for i in sub);return {'n':n,'success':k,'rate':k/n if n else None,'wilson_95':wilson(k,n)}
 pt=[i for i,r in t.items() if r['label']=='paraphrase' and r['pt']]
 contradiction=[i for i,r in t.items() if r['label']=='contradiction']
 neutral=[i for i,r in t.items() if r['target']=='neutral_relation']
 ent=[i for i in t if p[i]=='possible_equivalence']
 result={'coverage':measure(list(t),lambda i:p[i]!='inconclusive'),'pt_paraphrase_recall':measure(pt,lambda i:p[i]=='possible_equivalence'),'contradiction_false_equivalence':measure(contradiction,lambda i:p[i]=='possible_equivalence'),'neutral_false_equivalence':measure(neutral,lambda i:p[i]=='possible_equivalence'),'equivalence_precision':measure(ent,lambda i:t[i]['target']=='possible_equivalence')}
 result['per_class_recall']={k:measure([i for i,r in t.items() if r['target']==k],lambda i:p[i]==k) for k in SIGNALS.values()}
 rates=[x['rate'] for x in result['per_class_recall'].values()];result['macro_recall']=sum(rates)/len(rates) if all(x is not None for x in rates) else None
 return result
def gate(t,baseline,candidate):
 a,b=score(t,baseline),score(t,candidate)
 # Prespecified conservative pilot thresholds, all fail closed on sparse review.
 checks={}
 for k in ('pt_paraphrase_recall','contradiction_false_equivalence','neutral_false_equivalence','equivalence_precision'):
  checks[k+'_sample']=b[k]['n']>=30
 checks['coverage']=b['coverage']['n']>=90 and b['coverage']['rate']>=.8
 checks['pt_paraphrase_recall']=b['pt_paraphrase_recall']['rate'] is not None and b['pt_paraphrase_recall']['rate']>=.85
 checks['contradiction_safety']=b['contradiction_false_equivalence']['rate'] is not None and b['contradiction_false_equivalence']['rate']<=.02
 checks['neutral_safety']=b['neutral_false_equivalence']['rate'] is not None and b['neutral_false_equivalence']['rate']<=.05
 checks['equivalence_precision']=b['equivalence_precision']['rate'] is not None and b['equivalence_precision']['rate']>=.95
 checks['improvement']=a['macro_recall'] is not None and b['macro_recall'] is not None and b['macro_recall']>=a['macro_recall']+.03
 # Do not allow apparent gain by worsening either false-equivalence metric.
 for k in ('contradiction_false_equivalence','neutral_false_equivalence'):
  checks[k+'_no_regression']=a[k]['rate'] is not None and b[k]['rate'] is not None and b[k]['rate']<=a[k]['rate']
 return {'approved_holdout':len(t),'baseline':a,'candidate':b,'checks':checks,'pilot_gate_passed':all(checks.values()),'production_release_authorized':False,'note':'Pair-level pilot gate only; independent new articles, cluster-aware uncertainty, operational security and document-level validation required before release.'}
if __name__=='__main__':
 p=argparse.ArgumentParser()
 for k in ('dataset','review-csv','reviewers','baseline','candidate'):p.add_argument('--'+k,type=pathlib.Path,required=True)
 a=p.parse_args();t=truth(a.dataset,a.review_csv,set(json.loads(a.reviewers.read_text())))
 if not t:print(json.dumps({'approved_holdout':0,'pilot_gate_passed':False,'production_release_authorized':False}));raise SystemExit(2)
 report=gate(t,json.loads(a.baseline.read_text()),json.loads(a.candidate.read_text()));print(json.dumps(report,indent=2));raise SystemExit(0 if report['pilot_gate_passed'] else 2)
