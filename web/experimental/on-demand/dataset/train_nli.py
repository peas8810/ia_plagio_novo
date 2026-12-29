"""Offline NLI fine-tuning. Requires two real authorized reviewers and local trainable weights.
The ONNX inference checkpoint is not trainable. No source/label data leaves this process."""
import argparse,collections,hashlib,json,math,pathlib,random
import review
LABELS={'verbatim':'entailment','paraphrase':'entailment','translation':'entailment','contradiction':'contradiction','same_topic':'neutral','independent':'neutral'}
REPO='MoritzLaurer/mDeBERTa-v3-base-mnli-xnli'
REV='8adb042d524ecd5c26d3e3ba0e3fbcf7e2d0864c'
# Proposed pilot readiness criteria, not guarantees of production quality.
MIN={'train':(30,8),'validation':(10,3)}
def prepare(root,queue,reviewers):
 sources,pairs=review.read_inputs(root);data={};report={}
 for split in ('train','validation'):
  rows,counts=review.approved(root,queue,reviewers,split);usable=[]
  for r in rows:
   if r['label'] not in LABELS:continue # partial relation is directional; no artificial target
   p=pairs[r['pair_id']];a,b=sources[p['source_a']],sources[p['source_b']]
   usable.append(dict(pair_id=r['pair_id'],a=a['text'],b=b['text'],label=LABELS[r['label']],family_a=a['family_id'],family_b=b['family_id'],original_label=r['label'],synthetic=a['origin']=='synthetic_control' or b['origin']=='synthetic_control'))
  classes=collections.Counter(x['label'] for x in usable)
  families={k:{v for x in usable if x['label']==k for v in (x['family_a'],x['family_b'])} for k in ('entailment','neutral','contradiction')}
  non_synth=collections.Counter(x['label'] for x in usable if not x['synthetic'])
  n,f=MIN[split];ready=all(classes[k]>=n and len(families[k])>=f and non_synth[k]>=max(3,n//3) for k in families)
  report[split]={'review_counts':counts,'eligible':len(usable),'classes':dict(classes),'families':{k:len(v) for k,v in families.items()},'non_synthetic_classes':dict(non_synth),'ready':ready}
  data[split]=usable
 report['ready']=all(report[x]['ready'] for x in ('train','validation'))
 return data,report
def verified_checkpoint(root,manifest_path):
 m=json.loads(manifest_path.read_text())
 if m.get('repository')!=REPO or m.get('revision')!=REV:raise ValueError('checkpoint revision mismatch')
 root=root.resolve(strict=True);listed=set()
 for item in m['files']:
  name=item['name'];f=root/name
  if pathlib.Path(name).name!=name or name in listed or f.is_symlink() or not f.is_file():raise ValueError('invalid model manifest path')
  listed.add(name)
  with f.open('rb') as fd:
   if hashlib.file_digest(fd,'sha256').hexdigest()!=item['sha256']:raise ValueError('checkpoint hash mismatch')
 if not {'config.json','tokenizer.json','model.safetensors'}<=listed:raise ValueError('trainable safetensors checkpoint required')
 if {f.name for f in root.iterdir()}!=listed:raise ValueError('unmanifested checkpoint file')
 return root
def run(data,report,checkpoint,checkpoint_manifest,out,epochs=1,batch_size=2,device='cpu'):
 if not report['ready']:raise ValueError('human-review readiness gate not passed')
 if not 1<=epochs<=5 or not 1<=batch_size<=16:raise ValueError('bounded training configuration')
 root=verified_checkpoint(checkpoint,checkpoint_manifest)
 import torch
 from transformers import AutoTokenizer,AutoModelForSequenceClassification
 random.seed(42);torch.manual_seed(42)
 if device=='cuda' and not torch.cuda.is_available():raise ValueError('CUDA unavailable')
 tokenizer=AutoTokenizer.from_pretrained(str(root),local_files_only=True,trust_remote_code=False)
 model=AutoModelForSequenceClassification.from_pretrained(str(root),local_files_only=True,trust_remote_code=False,use_safetensors=True).to(device)
 ids={str(v).lower():int(k) for k,v in model.config.id2label.items()}
 if set(ids)!=set(LABELS.values()):raise ValueError('model label mapping mismatch')
 def encode(rows):
  examples=[];dropped=collections.Counter();families=collections.Counter((r['label'],r['family_a']) for r in rows)
  for r in rows:
   enc=[tokenizer(a,b,add_special_tokens=True,truncation=False) for a,b in ((r['a'],r['b']),(r['b'],r['a']))]
   if any(len(e['input_ids'])>512 for e in enc):dropped[r['label']]+=1;continue
   # Lower repeated template contribution; no artificial independence.
   weight=1/math.sqrt(families[(r['label'],r['family_a'])]) if r['synthetic'] else 1.0
   examples.append((r,enc,ids[r['label']],weight))
  return examples,dict(dropped)
 train,dt=encode(data['train']);val,dv=encode(data['validation'])
 for split,rows in [('train',train),('validation',val)]:
  n,f=MIN[split]
  for k in ids:
   selected=[r for r,e,i,w in rows if i==ids[k]]
   families={v for r in selected for v in (r['family_a'],r['family_b'])}
   if len(selected)<n or len(families)<f or sum(not r['synthetic'] for r in selected)<max(3,n//3):raise ValueError('insufficient examples after token-length filtering')
 if out.exists():raise ValueError('output already exists')
 opt=torch.optim.AdamW(model.parameters(),lr=2e-5)
 def forward(items):
  encs=[e for _,enc,_,_ in items for e in enc];labels=[i for _,_,i,_ in items for _ in range(2)];weights=[w for _,_,_,w in items for _ in range(2)]
  batch=tokenizer.pad(encs,padding=True,return_tensors='pt');batch={k:v.to(device) for k,v in batch.items()}
  y=torch.tensor(labels,device=device);w=torch.tensor(weights,device=device)
  logits=model(**batch).logits;loss=torch.nn.functional.cross_entropy(logits,y,reduction='none')
  return (loss*w).sum()/w.sum(),logits,y
 history=[]
 for epoch in range(epochs):
  model.train();random.shuffle(train);losses=[]
  for i in range(0,len(train),batch_size):
   opt.zero_grad();loss,_,_=forward(train[i:i+batch_size]);loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.0);opt.step();losses.append(float(loss.detach().cpu()))
  model.eval();correct=total=0
  with torch.no_grad():
   for i in range(0,len(val),batch_size):
    _,logits,y=forward(val[i:i+batch_size]);correct+=int((logits.argmax(-1)==y).sum());total+=len(y)
  history.append({'epoch':epoch+1,'train_weighted_loss':sum(losses)/len(losses),'validation_direction_accuracy':correct/total})
 out.mkdir(parents=True,exist_ok=False);model.save_pretrained(out,safe_serialization=True);tokenizer.save_pretrained(out)
 (out/'training_report.json').write_text(json.dumps({'policy':'experimental_not_release_approved','readiness':report,'history':history,'token_length_exclusions':{'train':dt,'validation':dv},'base_revision':REV,'seed':42},indent=2)+'\n')
def main():
 p=argparse.ArgumentParser()
 for k in ('dataset','review-csv','reviewers'):p.add_argument('--'+k,type=pathlib.Path,required=True)
 p.add_argument('--checkpoint',type=pathlib.Path);p.add_argument('--checkpoint-manifest',type=pathlib.Path);p.add_argument('--out',type=pathlib.Path);p.add_argument('--epochs',type=int,default=1);p.add_argument('--batch-size',type=int,default=2);p.add_argument('--device',choices=['cpu','cuda'],default='cpu')
 a=p.parse_args();data,report=prepare(a.dataset,a.review_csv,json.loads(a.reviewers.read_text()));print(json.dumps(report,indent=2))
 if not report['ready']:return 2
 if a.out:
  if not a.checkpoint or not a.checkpoint_manifest:p.error('checkpoint and manifest required')
  run(data,report,a.checkpoint,a.checkpoint_manifest,a.out,a.epochs,a.batch_size,a.device)
 return 0
if __name__=='__main__':raise SystemExit(main())
