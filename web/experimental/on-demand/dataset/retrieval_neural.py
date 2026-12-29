"""Experimental neural source-candidate reranker. Provenance retrieval, not plagiarism."""
import argparse, collections, hashlib, json, pathlib, random
import numpy as np
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
import joblib
import ai_consensus as ai
from audit_train import feat
def cases(s,split):
 # Use only public abstract records from distinct article families; exclude holdout.
 docs=[r for r in s.values() if r['split']==split and r['origin']=='published_abstract']
 groups=collections.defaultdict(list)
 for r in docs:groups[r['family_id']].append(r)
 rng=random.Random(12345);out=[]
 for f,rs in sorted(groups.items()):
  if len(rs)<2:continue
  for a in rs:
   positives=[b for b in rs if b['source_id']!=a['source_id']]
   pool=[b for b in docs if b['family_id']!=f]
   if len(pool)<10:continue
   # Same language hard negatives by lexical overlap, and random distinct-source negatives.
   aset=set(a['text'].lower().split())
   def score(b):
    bs=set(b['text'].lower().split());return len(aset&bs)/max(1,len(aset|bs))
   hard=sorted(pool,key=lambda b:(-score(b),b['source_id']))[:5]
   remaining=[b for b in pool if b not in hard];neg=hard+rng.sample(remaining,5)
   candidates=positives+neg
   rng.shuffle(candidates)
   for b in candidates:
    out.append({'query_id':a['source_id'],'candidate_id':b['source_id'],'a':a['text'],'b':b['text'],'lang_a':a['language'],'lang_b':b['language'],'family_a':f,'family_b':b['family_id'],'label':int(b['family_id']==f)})
 return out
def train(root,out):
 s,p=ai.load(root);tr=cases(s,'train');va=cases(s,'validation')
 assert tr and va and not ({r[k] for r in tr for k in ('family_a','family_b')}&{r[k] for r in va for k in ('family_a','family_b')})
 x,y=feat(tr),np.array([r['label'] for r in tr]);v,yv=feat(va),np.array([r['label'] for r in va])
 m=make_pipeline(StandardScaler(),MLPClassifier(hidden_layer_sizes=(32,16),max_iter=300,alpha=.02,random_state=44))
 w=np.where(y==1,len(y)/(2*sum(y==1)),len(y)/(2*sum(y==0)))
 m.fit(x,y,mlpclassifier__sample_weight=w);prob=m.predict_proba(v)[:,1]
 groups=collections.defaultdict(list)
 for r,p in zip(va,prob):groups[r['query_id']].append((float(p),r['label']))
 ranks=[];all_recall=[]
 for group in groups.values():
  ranked=sorted(group,key=lambda z:-z[0]);positions=[i+1 for i,(_,y) in enumerate(ranked) if y]
  ranks.append(min(positions));all_recall.append(sum(i<=5 for i in positions)/len(positions))
 report={'training_pairs':len(tr),'validation_pairs':len(va),'validation_queries':len(groups),'mean_reciprocal_rank':float(np.mean([1/r for r in ranks])),'hit_at_1':float(np.mean([r<=1 for r in ranks])),'hit_at_5':float(np.mean([r<=5 for r in ranks])),'recall_at_5':float(np.mean(all_recall)),'family_overlap':0,'holdout_predictions':0,'policy':'experimental_source_provenance_reranker','limitations':['Same article identifier is a retrieval target, not verified equivalence or plagiarism.','Candidate lists contain sampled negatives, not web-scale retrieval.','Language differences may dominate.'],'production_authorized':False}
 out.mkdir(exist_ok=False,parents=True);joblib.dump({'model':m,'feature_version':'v07','policy':'experimental_retrieval_only'},out/'network1_reranker.joblib',compress=3);(out/'report.json').write_text(json.dumps(report,indent=2)+'\n');return report
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();print(json.dumps(train(a.dataset,a.out),indent=2))
