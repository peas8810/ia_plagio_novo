"""Third network scaffold: evidence integration, never a plagiarism verdict.
Train only on separately curated document-level cases, not extrapolated pair labels."""
import argparse,collections,json,math,pathlib
FEATURES=('literal_coverage','semantic_candidate_coverage','retrieval_coverage','source_verification_rate','nli_equivalence_rate','nli_contradiction_rate','nli_abstention_rate','citation_context_coverage')
LABELS=('evidence_supported','insufficient_evidence','evidence_not_supported')
def validate_features(row):
 vals=[]
 for key in FEATURES:
  v=row.get(key)
  if isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) or not 0<=v<=1:raise ValueError('invalid feature: '+key)
  vals.append(float(v))
 return vals
def readiness(rows):
 ids=set();families={};splits={}
 for row in rows:
  i=row['case_id'];f=row['family_id'];split=row['split']
  if i in ids or split not in {'train','validation'} or row['label'] not in LABELS:raise ValueError('invalid case or split')
  if row['label_origin'] not in {'objective_document_control','independent_document_review'}:raise ValueError('pair pseudo-label not sufficient')
  if f in families and families[f]!=split:raise ValueError('document family leakage')
  validate_features(row['features']);ids.add(i);families[f]=split;splits.setdefault(split,[]).append(row)
 report={}
 for split,min_n in [('train',30),('validation',10)]:
  rr=splits.get(split,[]);classes=collections.Counter(r['label'] for r in rr);fam={k:len({r['family_id'] for r in rr if r['label']==k}) for k in LABELS}
  report[split]={'n':len(rr),'classes':dict(classes),'families':fam,'ready':all(classes[k]>=min_n and fam[k]>=(8 if split=='train' else 3) for k in LABELS)}
 report['ready']=all(report[s]['ready'] for s in ('train','validation'));report['production_authorized']=False
 return splits,report
def train(rows,out):
 splits,report=readiness(rows)
 if not report['ready']:raise ValueError('document-level data insufficient')
 if out.exists():raise ValueError('refuse overwrite')
 import numpy as np,joblib
 from sklearn.pipeline import make_pipeline
 from sklearn.preprocessing import StandardScaler
 from sklearn.neural_network import MLPClassifier
 from sklearn.metrics import classification_report
 def xy(split):return np.asarray([validate_features(x['features']) for x in splits[split]]),[x['label'] for x in splits[split]]
 x,y=xy('train');v,yv=xy('validation')
 m=make_pipeline(StandardScaler(),MLPClassifier(hidden_layer_sizes=(16,8),random_state=42,max_iter=500))
 m.fit(x,y);report['diagnostic']=classification_report(yv,m.predict(v),labels=list(LABELS),output_dict=True,zero_division=0)
 out.mkdir(parents=True)
 joblib.dump({'model':m,'features':FEATURES,'policy':'document_evidence_diagnostic_only'},out/'fusion.joblib')
 (out/'report.json').write_text(json.dumps(report,indent=2)+'\n');return report
def conservative_result(features,signal=None):
 validate_features(features)
 # No network can override missing reliable source evidence or literal percentage.
 if features['retrieval_coverage']==0 or features['source_verification_rate']==0 or features['nli_abstention_rate']>.5:return 'insufficient_evidence'
 if signal not in LABELS:return 'insufficient_evidence'
 return signal # evidence routing, never adjudication of misconduct
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--cases',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path);a=p.parse_args()
 rows=[json.loads(x) for x in a.cases.read_text().splitlines()];_,r=readiness(rows);print(json.dumps(r,indent=2))
 if not r['ready']:raise SystemExit(2)
 if a.out:print(json.dumps(train(rows,a.out),indent=2))
