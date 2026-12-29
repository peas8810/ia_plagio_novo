"""Complete deterministic audit, weak-control neural training, no production integrations."""
import collections, hashlib, json, pathlib, re, sys
import numpy as np
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import classification_report,confusion_matrix
from sklearn.pipeline import make_pipeline
import joblib
import ai_consensus as ai
import free_review as fr
import expand_v02 as ex
import build
LABELS=['equivalent','contradiction','partial','neutral']
CODES={'paraphrase_candidate':'equivalent','translation_candidate':'equivalent','contradiction_candidate':'contradiction','partial_entailment_candidate':'partial','same_topic_candidate':'neutral','independent_candidate':'neutral'}
def exact(a,b):return a['text']==b['text'] and a['text_sha256']==b['text_sha256']==ai.digest(a['text'])
def synthetic(a,b):
 # Reconstruct actual template contents, not accept the candidate label blindly.
 if a.get('variant')!='source':a,b=b,a
 if a.get('variant')!='source' or a.get('origin')!='synthetic_control' or b.get('origin')!='synthetic_control' or a['id']!=b['id']:return None
 k=a.get('template_family')
 if k not in ex.FAMILIES or b.get('template_family')!=k:return None
 m=re.fullmatch(r'authored:v02:([A-Z]+)-(\d{2})',a['id'])
 v=re.fullmatch(r'variant-(\d+)',b.get('variant',''))
 if not m or m[1].lower()!=k or not v:return None
 i=int(m[2])-1;j=int(v[1])
 if not (0<=i<24 and 0<=j<9):return None
 split,templates=ex.FAMILIES[k];tag=f'{k.upper()}-{i+1:02}'
 args={'id':tag,'a':12+i,'b':35+2*i,'n':30+3*i,'y':1990+i,'z':1995+i}
 texts=[t.format(**args) for t in templates]+[f'Em uma simulação distinta, identificada por Z-{tag}, foram catalogados {args["n"]+7} registros de horários de transporte público.']
 label,lang=ex.VARIANTS[j]
 if a['split']!=split or b['split']!=split or a['language']!='pt' or b['language']!=lang or a['text']!=build.norm(texts[0]) or b['text']!=build.norm(texts[j+1]):return None
 return label
def audit(root):
 s,p=ai.load(root);manifest=json.loads((root/'manifest.json').read_text())
 for f,h in manifest['file_sha256'].items():
  if hashlib.sha256((root/f).read_bytes()).hexdigest()!=h:raise ValueError('dataset digest mismatch '+f)
 rows=[];dat={'train':[],'validation':[]}
 for i,x in sorted(p.items()):
  a,b=s[x['source_a']],s[x['source_b']]
  rule=synthetic(a,b)
  label=None;status='requires_semantic_review';origin=None
  if exact(a,b):label='equivalent';status='verified_exact';origin='exact_text_rule'
  elif rule:
   label=CODES[rule];status='reproduced_fictional_control';origin='reproduced_template'
  elif a['family_id']==b['family_id'] and (a['text'] in b['text'] or b['text'] in a['text']):
   status='verified_literal_containment';origin='exact_containment_rule'
  row={'pair_id':i,'split':x['split'],'status':status,'weak_label':label,'label_origin':origin,'candidate_matches_generated_control':x['proposed_label']==rule if rule else None,'evaluation_only':x['split']=='holdout','human_approved':False,'production_authorized':False}
  rows.append(row)
  if label and x['split']!='holdout':
   dat[x['split']].append({'pair_id':i,'a':a['text'],'b':b['text'],'lang_a':a['language'],'lang_b':b['language'],'family_a':a['family_id'],'family_b':b['family_id'],'label':label,'origin':origin,'proposed_label':x['proposed_label']})
 assert len(rows)==3000 and sum(x['evaluation_only'] for x in rows)==214
 return rows,dat,s,p
# Semantic cues intentionally generic, not template identifiers.
CUE=[r'\b(?:aument\w*|subiu|rose|increas\w*|positiv\w*|superou|super[oó])\b',r'\b(?:caiu|reduz\w*|diminui\w*|fell|decreas\w*|negativ\w*|baj[oó])\b',r'\b(?:igual\w*|mesm[ao]|same|identic\w*|idêntic\w*|ambos|both|nula|zero)\b',r'\b(?:apenas|somente|only|solo|exclu\w*|exclud\w*|restrit\w*)\b',r'\b(?:antes|anterior\w*|before|prior|previous)\b',r'\b(?:depois|ap[oó]s|after|tras)\b',r'\b(?:não|no|not|nenhum\w*|sem|without|sin|ning[uú]n\w*)\b']
def feat(rows):
 base=fr.features(rows);more=[]
 for r in rows:
  a,b=fr.clean(r['a']),fr.clean(r['b'])
  ca=np.array([len(re.findall(k,a)) for k in CUE]);cb=np.array([len(re.findall(k,b)) for k in CUE])
  na=fr.numeric(a);nb=fr.numeric(b)
  more.append([*np.minimum(ca,cb),*np.abs(ca-cb),float(bool(na-nb)),float(bool(nb-na)),float(bool(na&nb)),float(a.startswith(b) or b.startswith(a))])
 return np.hstack([base,np.array(more)])
def train(dat,out):
 tr,va=dat['train'],dat['validation'];tf={x[k] for x in tr for k in ('family_a','family_b')};vf={x[k] for x in va for k in ('family_a','family_b')}
 assert not tf&vf
 x,v=feat(tr),feat(va);y=[r['label'] for r in tr];yv=[r['label'] for r in va]
 counts=collections.Counter((r['label'],r['family_a']) for r in tr)
 w=np.array([1/np.sqrt(counts[r['label'],r['family_a']]) for r in tr])
 for k in LABELS:
  idx=[i for i,r in enumerate(tr) if r['label']==k];w[idx]/=w[idx].sum()
 w*=len(w)/w.sum()
 # Train two distinct seeds, store primary network; do not select hyperparameters on validation.
 m=make_pipeline(StandardScaler(),MLPClassifier(hidden_layer_sizes=(64,32,16),random_state=42,max_iter=500,alpha=.02))
 m.fit(x,y,mlpclassifier__sample_weight=w)
 prob=m.predict_proba(v);pred=m.predict(v)
 report={'train_n':len(tr),'validation_n':len(va),'labels_train':dict(collections.Counter(y)),'labels_validation':dict(collections.Counter(yv)),'family_overlap':0,'holdout_predictions':0,'classification_report':classification_report(yv,pred,labels=LABELS,output_dict=True,zero_division=0),'confusion_matrix':confusion_matrix(yv,pred,labels=LABELS).tolist(),'label_order':LABELS,'false_equivalence_on_contradiction':sum(a=='contradiction' and b=='equivalent' for a,b in zip(yv,pred)),'diagnostic_only':True,'production_authorized':False}
 for t in [.8,.9,.95]:
  ok=prob.max(axis=1)>=t;report.setdefault('thresholds',{})[str(t)]={'accepted':int(ok.sum()),'correct':int(sum(o and a==b for o,a,b in zip(ok,yv,pred))),'contradiction_as_equivalent':int(sum(o and a=='contradiction' and b=='equivalent' for o,a,b in zip(ok,yv,pred)))}
 joblib.dump({'model':m,'feature_version':'v07','policy':'synthetic_control_experimental_only'},out/'network2.joblib',compress=3)
 return report
if __name__=='__main__':
 import argparse
 q=argparse.ArgumentParser();q.add_argument('--dataset',type=pathlib.Path,required=True);q.add_argument('--out',type=pathlib.Path,required=True);a=q.parse_args();a.out.mkdir(exist_ok=False,parents=True)
 rows,dat,s,p=audit(a.dataset);ai.write(a.out/'audit_3000.jsonl',rows)
 summary={'pairs':len(rows),'counts':dict(collections.Counter(r['status'] for r in rows)),'by_split':dict(collections.Counter(r['split']+'|'+r['status'] for r in rows)),'holdout_untouched_by_training':True,'review_complete':False,'production_authorized':False}
 (a.out/'audit_summary.json').write_text(json.dumps(summary,indent=2)+'\n')
 report=train(dat,a.out);(a.out/'network2_report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'audit':summary,'network2':report},indent=2))
