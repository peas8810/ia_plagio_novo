"""Experimental refinement using reproduced authored controls and licensed abstract retrieval cases."""
import argparse,collections,json,pathlib,hashlib,random,re
import numpy as np,joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import classification_report
from audit_train import audit,train as train_relation,CODES,feat
import build
import integrity_fusion as fusion
from retrieval_neural import train as train_retrieval
MAP={'paraphrase':('pt','paraphrase_candidate'),'en':('en','translation_candidate'),'es':('es','translation_candidate'),'contradiction':('pt','contradiction_candidate'),'same_topic':('pt','same_topic_candidate'),'partial':('pt','partial_entailment_candidate')}
def authored_controls(s,p,control_path):
 controls={r['id']:r for r in json.loads(control_path.read_text())};out=[]
 for x in p.values():
  if x['generation_method']!='authored_synthetic_pair' or x['split']=='holdout':continue
  a,b=s[x['source_a']],s[x['source_b']]
  if a.get('variant')!='source':a,b=b,a
  cid=a['id'].removeprefix('authored:');v=b.get('variant')
  if cid not in controls or v not in MAP or a['id']!=b['id']:raise ValueError('control provenance mismatch')
  c=controls[cid];lang,lab=MAP[v]
  if a['text']!=build.norm(c['source']) or b['text']!=build.norm(c[v]) or a['language']!='pt' or b['language']!=lang or x['proposed_label']!=lab:raise ValueError('control content mismatch')
  out.append({'pair_id':x['pair_id'],'split':x['split'],'a':a['text'],'b':b['text'],'lang_a':a['language'],'lang_b':b['language'],'family_a':a['family_id'],'family_b':b['family_id'],'label':CODES[lab],'origin':'reproduced_authored_control','proposed_label':lab})
 return out
def doc_rows(s):
 # Use source corpus excerpts, actual texts, controlled source presence. No claim of document-level plagiarism.
 rows=[]
 for split in ('train','validation'):
  docs=sorted([r for r in s.values() if r['origin']=='published_abstract' and r['split']==split],key=lambda r:r['source_id'])
  for a in docs:
   sentences=[z.strip() for z in re.split(r'(?<=[.!?])\s+',a['text']) if len(z.strip())>=40]
   if not sentences:continue
   query=sentences[:min(3,len(sentences))]
   candidates=[r for r in docs if r['family_id']!=a['family_id'] and r['language']==a['language']]
   if len(candidates)<4:continue
   rng=random.Random(int(hashlib.sha256(a['source_id'].encode()).hexdigest()[:16],16))
   decoys=rng.sample(candidates,4)
   for source_included in (True,False):
    corpus=[d['text'] for d in decoys]+([a['text']] if source_included else [])
    vec=TfidfVectorizer(analyzer='char',ngram_range=(3,5)).fit(query+corpus)
    sim=cosine_similarity(vec.transform(query),vec.transform(corpus));top=sim.max(axis=1)
    literal=np.array([any(q in t for t in corpus) for q in query]);candidate=top>=.25
    verified=float(literal.sum()/max(1,candidate.sum()))
    values={'literal_coverage':float(literal.mean()),'semantic_candidate_coverage':float(candidate.mean()),'retrieval_coverage':float(candidate.mean()),'source_verification_rate':min(1.,verified),'nli_equivalence_rate':float(literal.mean()),'nli_contradiction_rate':0.,'nli_abstention_rate':float((~literal).mean()),'citation_context_coverage':0.}
    # A missing intended source cannot mean no plagiarism; mark no verified evidence.
    label='verified_excerpt_found' if any(literal) else 'insufficient_evidence'
    rows.append({'case_id':a['source_id']+'-'+str(source_included),'family_id':a['family_id'],'split':split,'source_included':source_included,'label':label,'features':values,'origin':'controlled_licensed_abstract_excerpt','production_authorized':False})
 return rows
def train_doc(rows,out):
 tr=[r for r in rows if r['split']=='train'];va=[r for r in rows if r['split']=='validation']
 assert not {r['family_id'] for r in tr}&{r['family_id'] for r in va}
 def xy(recs):return np.array([fusion.validate_features(r['features']) for r in recs]),[r['label'] for r in recs]
 x,y=xy(tr);v,yv=xy(va)
 m=make_pipeline(StandardScaler(),MLPClassifier(hidden_layer_sizes=(16,8),random_state=42,max_iter=500))
 m.fit(x,y);pred=m.predict(v);guarded=['insufficient_evidence' if r['features']['source_verification_rate']==0 else z for r,z in zip(va,pred)]
 report={'train_n':len(tr),'validation_n':len(va),'family_overlap':0,'holdout_n':0,'metrics':classification_report(yv,pred,output_dict=True,zero_division=0),'guarded_metrics':classification_report(yv,guarded,output_dict=True,zero_division=0),'purpose':'document_excerpt_evidence_routing_only','limitation':'The target is exact excerpt retrieval by construction, not semantic plagiarism, misconduct, or editorial judgement.','production_authorized':False}
 joblib.dump({'model':m,'features':fusion.FEATURES,'policy':report['purpose']},out/'network3_excerpt_fusion.joblib',compress=3)
 return report
def main(root,controls,out):
 out.mkdir(exist_ok=False,parents=True)
 ledger,dat,s,p=audit(root);extra=authored_controls(s,p,controls)
 # Only training controls augment the relation model. Original v07 validation kept for comparison.
 for r in extra:
  if r['split']=='train':dat['train'].append(r)
 rel=train_relation(dat,out);rel['added_authored_train_controls']=sum(r['split']=='train' for r in extra);rel['validation_is_previous_v07_set']=True
 dr=doc_rows(s);doc=train_doc(dr,out)
 with (out/'document_controls.jsonl').open('w') as f:
  for r in dr:f.write(json.dumps(r)+'\n')
 report={'relation_refinement':rel,'document_excerpt_fusion':doc,'reproduced_authored_controls_nonholdout':len(extra),'production_authorized':False,'official_transformer_finetuning':False}
 (out/'summary.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--controls',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();main(a.dataset,a.controls,a.out)
