"""Evaluate retained reranker against every validation abstract, not sampled negatives."""
import argparse,collections,json,pathlib
import numpy as np,joblib
from audit_train import audit,feat
def run(root,model):
 _,_,s,_=audit(root)
 docs=[r for r in s.values() if r['split']=='validation' and r['origin']=='published_abstract']
 m=joblib.load(model)['model'];ranks=[];recalls=[]
 for a in docs:
  pool=[b for b in docs if a['source_id']!=b['source_id']]
  if not any(b['family_id']==a['family_id'] for b in pool):continue
  rows=[{'a':a['text'],'b':b['text'],'lang_a':a['language'],'lang_b':b['language']} for b in pool]
  scores=m.predict_proba(feat(rows))[:,1]
  ranked=sorted(zip(scores,pool),key=lambda z:(-float(z[0]),z[1]['source_id']))
  positions=[j+1 for j,(_,b) in enumerate(ranked) if b['family_id']==a['family_id']]
  ranks.append(min(positions));recalls.append(sum(x<=5 for x in positions)/len(positions))
 return {'queries':len(ranks),'candidate_count_per_query':len(docs)-1,'hit_at_1':float(np.mean([x<=1 for x in ranks])),'hit_at_5':float(np.mean([x<=5 for x in ranks])),'recall_at_5':float(np.mean(recalls)),'mean_reciprocal_rank':float(np.mean([1/x for x in ranks])),'holdout_used':False,'production_authorized':False,'limitation':'Closed validation-abstract retrieval test; same article family is a retrieval target, not a plagiarism finding.'}
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--model',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();r=run(a.dataset,a.model);a.out.write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r))
