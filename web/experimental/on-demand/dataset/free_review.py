"""Zero-API CPU pilot: two distinct statistical learners, weak synthetic labels only.
Not a replacement for cross-encoder NLI or a scientific validation / plagiarism verdict."""
import argparse,collections,hashlib,json,math,pathlib,re,time,unicodedata
import numpy as np
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import classification_report,confusion_matrix
import joblib
import review,build
CLASSES=['contradiction','entailment','neutral']
MAP={'verbatim':'entailment','paraphrase_candidate':'entailment','translation_candidate':'entailment','contradiction_candidate':'contradiction','same_topic_candidate':'neutral','independent_candidate':'neutral'}
NEG=r'\b(?:não|nao|no|not|never|nunca|nenhum|ningún|ninguno|sem|without|sin|neither|nor|zero)\b'
def clean(t):
 t=unicodedata.normalize('NFKC',t).casefold()
 # Remove scenario identifiers that could let models memorize template categories.
 t=re.sub(r'\b(?:z-)?(?:increase|null|ranking|condition|correlation|scope)-\d+\b',' scenario_id ',t)
 return re.sub(r'\s+',' ',t).strip()
def tokens(t):return set(re.findall(r'\w+',t))
def grams(t,n=3):return {t[i:i+n] for i in range(max(0,len(t)-n+1))}
def ratio(a,b):return min(a,b)/max(1,max(a,b))
def overlap(a,b):
 return len(a&b)/max(1,len(a|b)),len(a&b)/max(1,min(len(a),len(b)))
def numeric(t):return set(re.findall(r'(?<!\w)[+-]?\d+(?:[.,]\d+)?',t))
def features(rows):
 out=[]
 for r in rows:
  a,b=clean(r['a']),clean(r['b']);ta,tb=tokens(a),tokens(b);ga,gb=grams(a),grams(b);na,nb=numeric(a),numeric(b)
  n1,n2=len(re.findall(NEG,a)),len(re.findall(NEG,b))
  out.append([*overlap(ta,tb),*overlap(ga,gb),ratio(len(a),len(b)),ratio(len(ta),len(tb)),float(a==b),float(a in b or b in a),*overlap(na,nb),float(na!=nb),float(bool(na) and bool(nb)),ratio(len(na),len(nb)),float(n1!=n2),float(bool(n1)!=bool(n2)),ratio(n1,n2),float(r['lang_a']==r['lang_b']),ratio(a.count('.'),b.count('.')),math.log1p(min(len(a),len(b))),math.log1p(max(len(a),len(b)))])
 return np.asarray(out,dtype=np.float64)
def load(root):
 s,p=review.read_inputs(root);build.validate(s,p);data={'train':[],'validation':[]};candidates=[]
 for i,x in sorted(p.items()):
  if x['split']=='holdout':continue
  a,b=s[x['source_a']],s[x['source_b']]
  row=dict(pair_id=i,split=x['split'],a=a['text'],b=b['text'],lang_a=a['language'],lang_b=b['language'],family_a=a['family_id'],family_b=b['family_id'],proposed_label=x['proposed_label'],synthetic=a['origin']=='synthetic_control' and b['origin']=='synthetic_control')
  if a['text']==b['text'] and a['text_sha256']==b['text_sha256']:
   row.update(label='entailment',label_origin='verified_exact_text');data[x['split']].append(row)
  elif row['synthetic'] and x['proposed_label'] in MAP:
   row.update(label=MAP[x['proposed_label']],label_origin='authored_synthetic_candidate');data[x['split']].append(row)
  else:candidates.append(row)
 return data,candidates
def weights(rows):
 counts=collections.Counter((r['label'],r['family_a']) for r in rows)
 w=np.asarray([1/math.sqrt(counts[(r['label'],r['family_a'])]) for r in rows])
 for k in CLASSES:
  inds=[i for i,r in enumerate(rows) if r['label']==k];w[inds]/=w[inds].sum()
 return w*len(rows)/w.sum()
def tf_pair(vectorizer,rows,scaled):
 a=vectorizer.transform([clean(r['a']) for r in rows]);b=vectorizer.transform([clean(r['b']) for r in rows])
 # Symmetric features: absolute difference and overlap, with structural features.
 diff=a-b;diff.data=np.abs(diff.data)
 return sparse.hstack([a.minimum(b),diff,sparse.csr_matrix(scaled)],format='csr')
def metrics(y,probs,classes):
 pred=[str(classes[i]) for i in probs.argmax(axis=1)]
 return {'classification_report':classification_report(y,pred,labels=CLASSES,output_dict=True,zero_division=0),'confusion_matrix':confusion_matrix(y,pred,labels=CLASSES).tolist(),'labels':CLASSES,'false_equivalence_on_contradiction':sum(a=='contradiction' and b=='entailment' for a,b in zip(y,pred))/max(1,sum(a=='contradiction' for a in y))}
def decision(pa,pb,ca,cb,threshold=.80):
 a,b=ca[int(pa.argmax())],cb[int(pb.argmax())]
 return str(a) if a==b and min(float(pa.max()),float(pb.max()))>=threshold else None
def train(root,out):
 if out.exists():raise ValueError('refuse overwrite')
 start=time.monotonic();d,candidates=load(root);tr,va=d['train'],d['validation']
 tr_f={f for r in tr for f in (r['family_a'],r['family_b'])};va_f={f for r in va for f in (r['family_a'],r['family_b'])}
 if tr_f&va_f:raise ValueError('family leakage')
 y=[r['label'] for r in tr];yv=[r['label'] for r in va];w=weights(tr)
 scaler=StandardScaler().fit(features(tr));xt=scaler.transform(features(tr));xv=scaler.transform(features(va))
 # Neural model over structural features; no pretrained semantics.
 mlp=MLPClassifier(hidden_layer_sizes=(48,24),activation='relu',solver='adam',max_iter=300,random_state=42,alpha=.01,early_stopping=False)
 mlp.fit(xt,y,sample_weight=w)
 # Different algorithm with symmetric character TF-IDF features.
 vec=TfidfVectorizer(analyzer='char',ngram_range=(3,5),min_df=2,max_features=18000,sublinear_tf=True,dtype=np.float32)
 vec.fit([clean(r[k]) for r in tr for k in ('a','b')])
 lr=LogisticRegression(C=1.0,max_iter=600,random_state=42)
 lr.fit(tf_pair(vec,tr,xt),y,sample_weight=w)
 pa,pb=mlp.predict_proba(xv),lr.predict_proba(tf_pair(vec,va,xv))
 ma,mb=metrics(yv,pa,mlp.classes_),metrics(yv,pb,lr.classes_)
 consensus=[decision(a,b,mlp.classes_,lr.classes_) for a,b in zip(pa,pb)]
 agreed=sum(x is not None for x in consensus);correct=sum(x==y for x,y in zip(consensus,yv) if x is not None)
 contrad=sum(x=='entailment' and y=='contradiction' for x,y in zip(consensus,yv));neg=sum(y=='contradiction' for y in yv)
 # Strictly a weak-label diagnostic, never scientific acceptance.
 cov=agreed/len(yv)
 report={'policy':'experimental_weak_label_diagnostic_only','training_samples':len(tr),'validation_samples':len(va),'training_labels':dict(collections.Counter(y)),'validation_labels':dict(collections.Counter(yv)),'training_origin':dict(collections.Counter(r['label_origin'] for r in tr)),'validation_origin':dict(collections.Counter(r['label_origin'] for r in va)),'training_families':len(tr_f),'validation_families':len(va_f),'cross_split_family_overlap':0,'holdout_prediction_count':0,'model_a_mlp':ma,'model_b_logistic':mb,'consensus':{'threshold':.8,'accepted':agreed,'agreement_coverage':cov,'conditional_weak_label_accuracy':correct/agreed if agreed else None,'false_equivalence_on_contradiction':contrad,'contradiction_candidates':neg},'limitations':['Both models share weak synthetic labels and are not two independent semantic judges.','Validation labels are generated or literal controls, not human or independent scientific truth.','Real nonliteral pairs are not labeled for training.','Uncalibrated model probabilities; consensus is not a finding of plagiarism.'],'release_authorized':False,'distillation_authorized':False}
 # Predict only unlabeled train and validation examples, preserve as diagnostics, not labels.
 xc=scaler.transform(features(candidates));aa=mlp.predict_proba(xc);bb=lr.predict_proba(tf_pair(vec,candidates,xc))
 rows=[]
 for r,a,b in zip(candidates,aa,bb):
  result=decision(a,b,mlp.classes_,lr.classes_)
  rows.append({'pair_id':r['pair_id'],'split':r['split'],'mlp_probabilities':dict(zip(mlp.classes_,map(float,a))),'logistic_probabilities':dict(zip(lr.classes_,map(float,b))),'provisional_signal':result,'status':'unvalidated_diagnostic_only','human_approved':False,'distillation_candidate':False})
 report['unlabeled_diagnostics']={'pairs':len(rows),'consensus_signal_count':sum(r['provisional_signal'] is not None for r in rows),'by_signal':dict(collections.Counter(r['provisional_signal'] or 'abstain' for r in rows))}
 report['validation_by_proposed_category']={}
 for category in sorted({r['proposed_label'] for r in va}):
  idx=[i for i,r in enumerate(va) if r['proposed_label']==category]
  ac=sum(consensus[i] is not None for i in idx);ok=sum(consensus[i]==yv[i] for i in idx)
  report['validation_by_proposed_category'][category]={'n':len(idx),'accepted':ac,'correct':ok,'abstained':len(idx)-ac,'conditional_weak_label_accuracy':ok/ac if ac else None,'recall_including_abstention':ok/len(idx)}
 out.mkdir(parents=True,exist_ok=False)
 joblib.dump({'scaler':scaler,'mlp':mlp,'vectorizer':vec,'logistic':lr,'policy':'offline_experimental_only'},out/'models.joblib',compress=3)
 with (out/'diagnostics.jsonl').open('w') as f:
  for r in rows:f.write(json.dumps(r,ensure_ascii=False)+'\n')
 report['elapsed_seconds']=round(time.monotonic()-start,3)
 report['file_sha256']={name:hashlib.sha256((out/name).read_bytes()).hexdigest() for name in ['models.joblib','diagnostics.jsonl']}
 (out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 return report
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
 print(json.dumps(train(a.dataset,a.out),indent=2))
