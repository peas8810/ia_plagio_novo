"""Prepare machine-annotated NLI data for experimental knowledge distillation only."""
import argparse,collections,json,pathlib
import ai_consensus as ai
LABELS={'verbatim':'entailment','paraphrase':'entailment','translation':'entailment','contradiction':'contradiction','same_topic':'neutral','independent':'neutral'}
def prepare(root,ledgers):
 s,p=ai.load(root);eligible={};counts=collections.Counter();unique=set()
 for ledger in ledgers:
  for r in map(json.loads,ledger.read_text().splitlines()):
   i=r['pair_id'];x=p[i];a,b=s[x['source_a']],s[x['source_b']]
   if x['split']=='holdout' or r.get('split')!=x['split']:raise ValueError('holdout or split mismatch')
   if r.get('human_approved') is not False:raise ValueError('machine labels must not claim human review')
   if not r.get('distillation_candidate'):counts['pending_or_abstained']+=1;continue
   if r.get('sha_a')!=a['text_sha256'] or r.get('sha_b')!=b['text_sha256']:raise ValueError('source mismatch')
   if i in unique:raise ValueError('duplicate eligible label')
   unique.add(i)
   if r['status']=='verified_literal_rule':
    if r['label']!='verbatim' or a['text']!=b['text']:raise ValueError('invalid literal label')
   elif r['status']=='machine_consensus':
    models=r['model_digests']
    if len(models)<2 or not all(models.values()) or len(set(models.values()))!=len(models):raise ValueError('distinct model provenance required')
    ids=list(models)
    result=ai.combine(r['review_a'],r['review_b'],a['text'],b['text'],ids[0],ids[1])
    if not result['distillation_candidate'] or result['label']!=r['label']:raise ValueError('invalid consensus')
   else:raise ValueError('unrecognized eligible source')
   if r['label'] not in LABELS:counts['directional_or_excluded']+=1;continue
   eligible[i]={'pair_id':i,'split':x['split'],'text_a':a['text'],'text_b':b['text'],'label':LABELS[r['label']],'source_label':r['label'],'label_origin':r['label_origin'],'synthetic':a['origin']=='synthetic_control' or b['origin']=='synthetic_control','family_a':a['family_id'],'family_b':b['family_id'],'human_approved':False,'purpose':'experimental_distillation_only'}
 report={'eligible':len(eligible),'pending_or_abstained':counts['pending_or_abstained'],'train':{},'validation':{},'production_authorized':False}
 for split,minimum in [('train',30),('validation',10)]:
  rows=[r for r in eligible.values() if r['split']==split];cls=collections.Counter(r['label'] for r in rows)
  fam={k:{f for r in rows if r['label']==k for f in (r['family_a'],r['family_b'])} for k in ['entailment','neutral','contradiction']}
  real=collections.Counter(r['label'] for r in rows if not r['synthetic'])
  report[split]={'eligible':len(rows),'classes':dict(cls),'families':{k:len(v) for k,v in fam.items()},'non_synthetic':dict(real),'ready':all(cls[k]>=minimum and len(fam[k])>=(8 if split=='train' else 3) and real[k]>=max(3,minimum//3) for k in fam)}
 report['ready_for_experimental_distillation']=all(report[k]['ready'] for k in ['train','validation'])
 return list(eligible.values()),report
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',required=True,type=pathlib.Path);p.add_argument('--ledgers',required=True,nargs='+',type=pathlib.Path);p.add_argument('--out',type=pathlib.Path);a=p.parse_args()
 rows,r=prepare(a.dataset,a.ledgers);print(json.dumps(r,indent=2))
 if not r['ready_for_experimental_distillation']:raise SystemExit(2)
 if a.out:ai.write(a.out,rows)
