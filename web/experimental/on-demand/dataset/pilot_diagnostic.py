"""Summarize experimental model votes without exposing private pair text."""
import argparse,collections,json,pathlib,sqlite3
import review
def diagnostic(root,checkpoint):
 s,p=review.read_inputs(root);db=sqlite3.connect(checkpoint);meta=dict(db.execute('select k,v from meta'))
 votes=collections.defaultdict(dict)
 for i,role,raw,status in db.execute('select pair_id,role,result,status from votes'):
  if status=='ok':votes[i][role]=json.loads(raw)
 result={'models':json.loads(meta['model_digests']),'valid_a':0,'valid_b':0,'paired':0,'agreed':0,'disagreed':0,'uncertain_agreement':0,'synthetic_candidate_check':{'n':0,'both_match':0,'contradictions':0,'false_equivalence':0},'labels_a':{},'labels_b':{}}
 labels={'A':collections.Counter(),'B':collections.Counter()}
 m={'paraphrase_candidate':'paraphrase','translation_candidate':'translation','contradiction_candidate':'contradiction','same_topic_candidate':'same_topic','partial_entailment_candidate':'partial_entailment','independent_candidate':'independent'}
 for i,v in votes.items():
  x=p[i]
  if x['split']=='holdout':continue
  for role,r in v.items():result['valid_'+role.lower()]+=1;labels[role][r['label']]+=1
  if set(v)=={'A','B'}:
   result['paired']+=1;a,b=v['A']['label'],v['B']['label']
   if a==b and a not in {'uncertain','exclude'}:result['agreed']+=1
   elif a==b:result['uncertain_agreement']+=1
   else:result['disagreed']+=1
   syn=s[x['source_a']]['origin']=='synthetic_control' and s[x['source_b']]['origin']=='synthetic_control'
   if syn and x['proposed_label'] in m:
    expected=m[x['proposed_label']];q=result['synthetic_candidate_check'];q['n']+=1;q['both_match']+=int(a==b==expected)
    if expected=='contradiction':
     q['contradictions']+=1;q['false_equivalence']+=int(a==b and a in {'verbatim','translation','paraphrase'})
 result['labels_a']=dict(labels['A']);result['labels_b']=dict(labels['B'])
 result['note']='Generated candidate labels only; no independent scientific accuracy claimed.'
 db.close();return result
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--checkpoint',type=pathlib.Path,required=True);a=p.parse_args();print(json.dumps(diagnostic(a.dataset,a.checkpoint),indent=2))
