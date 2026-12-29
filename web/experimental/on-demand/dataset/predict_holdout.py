"""Compare frozen baseline and experimental candidate on independently approved holdout.
No source texts or logits are sent externally. Output contains pair IDs and signals only."""
import argparse,json,pathlib,sys
import review,release_gate
def decide(probs,labels,margin=.15):
 ranks=sorted(zip(labels,probs),key=lambda x:x[1],reverse=True)
 return ranks[0][0] if ranks[0][1]-ranks[1][1]>=margin else None
def pair_signal(a,b,labels):
 f,r=decide(a,labels),decide(b,labels)
 return release_gate.SIGNALS[f] if f and f==r else 'inconclusive'
def predict(root,queue,authorized,baseline_dir,candidate_dir,out):
 t=release_gate.truth(root,queue,set(authorized))
 if not t:raise ValueError('no approved holdout pairs')
 s,p=review.read_inputs(root)
 # sibling nli/ is the verified ONNX implementation already committed in PR22
 sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/'nli'))
 from encoder import NLIEncoder,review as baseline_review
 import torch
 from transformers import AutoTokenizer,AutoModelForSequenceClassification
 baseline=NLIEncoder(baseline_dir)
 tokenizer=AutoTokenizer.from_pretrained(str(candidate_dir),local_files_only=True,trust_remote_code=False)
 model=AutoModelForSequenceClassification.from_pretrained(str(candidate_dir),local_files_only=True,trust_remote_code=False,use_safetensors=True).eval()
 labels=[str(model.config.id2label[i]).lower() for i in range(3)]
 if set(labels)!=set(release_gate.SIGNALS):raise ValueError('invalid candidate label map')
 results_a={};results_b={}
 ids=sorted(t)
 for start in range(0,len(ids),8):
  group=ids[start:start+8];pairs=[[s[p[i]['source_a']]['text'],s[p[i]['source_b']]['text']] for i in group]
  for i,row in zip(group,baseline.compare(pairs)):results_a[i]=baseline_review(row)
  for i,(a,b) in zip(group,pairs):
   with torch.no_grad():
    enc=tokenizer([a,b],[b,a],truncation=False,padding=True,return_tensors='pt')
    if enc['input_ids'].shape[1]>512:results_b[i]='inconclusive';continue
    probs=torch.softmax(model(**enc).logits,dim=-1).tolist()
    results_b[i]=pair_signal(*probs,labels)
 if out.exists():raise ValueError('refuse overwrite')
 out.mkdir(parents=True)
 for n,r in [('baseline',results_a),('candidate',results_b)]: (out/(n+'.json')).write_text(json.dumps(r,indent=2)+'\n')
 report=release_gate.gate(t,results_a,results_b);(out/'comparison.json').write_text(json.dumps(report,indent=2)+'\n')
 return report
if __name__=='__main__':
 p=argparse.ArgumentParser()
 for k in ('dataset','review-csv','reviewers','baseline-dir','candidate-dir','out'):p.add_argument('--'+k,type=pathlib.Path,required=True)
 a=p.parse_args();print(json.dumps(predict(a.dataset,a.review_csv,json.loads(a.reviewers.read_text()),a.baseline_dir,a.candidate_dir,a.out),indent=2))
