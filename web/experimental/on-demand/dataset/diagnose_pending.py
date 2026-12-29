"""Score unresolved non-holdout records, without learning from or labeling them."""
import argparse, collections, json, pathlib
import numpy as np,joblib
from audit_train import audit,feat
import ai_consensus as ai
import free_review as fr
def route(row,label,confidence):
 if confidence<.95:return None
 # At this stage no nonidentical pair can be called equivalent by the MLP.
 if label=='equivalent':return None
 return label
def run(root,model,out):
 ledger,_,s,p=audit(root)
 rows=[]
 for r in ledger:
  if r['status']!='requires_semantic_review' or r['evaluation_only']:continue
  x=p[r['pair_id']];a,b=s[x['source_a']],s[x['source_b']]
  rows.append({'pair_id':r['pair_id'],'split':r['split'],'a':a['text'],'b':b['text'],'lang_a':a['language'],'lang_b':b['language']})
 m=joblib.load(model)['model'];prob=m.predict_proba(feat(rows));outrows=[]
 for r,pv in zip(rows,prob):
  lab=str(m.classes_[pv.argmax()]);conf=float(pv.max())
  outrows.append({'pair_id':r['pair_id'],'split':r['split'],'raw_signal':lab,'uncalibrated_score':conf,'routing_signal':route(r,lab,conf),'status':'diagnostic_only','distillation_candidate':False,'production_authorized':False})
 ai.write(out,outrows)
 return {'scored':len(outrows),'routing_signals':dict(collections.Counter(x['routing_signal'] or 'abstain' for x in outrows)),'holdout_scored':0,'production_authorized':False}
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--model',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();r=run(a.dataset,a.model,a.out);a.out.with_suffix('.summary.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r))
