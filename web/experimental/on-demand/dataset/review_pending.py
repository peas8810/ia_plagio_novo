"""Resumable diagnostic classification of unresolved pairs by both local Ollama models."""
import argparse, collections, hashlib, json, pathlib, sqlite3, time
import ai_consensus as ai
from calibrate_ollama import infer, RUBRIC, LABELS
from audit_train import audit
MODELS=['qwen3:4b','granite3.3:8b']
def run(root,dbpath,limit,base,split):
 ledger,_,s,p=audit(root);eligible=[r for r in ledger if (r['split']==split or split=='all') and r['status']=='requires_semantic_review']
 # Diverse candidates first, blind to the models; no holdout promotion.
 buckets=collections.defaultdict(list)
 for r in sorted(eligible,key=lambda r:hashlib.sha256(('pending-v07'+r['pair_id']).encode()).hexdigest()):buckets[p[r['pair_id']]['proposed_label']].append(r)
 order=[]
 while buckets:
  for k in sorted(list(buckets)):
   order.append(buckets[k].pop(0))
   if not buckets[k]:del buckets[k]
 if limit:order=order[:limit]
 hashes=ai.local_model_info(base,MODELS)
 d=sqlite3.connect(dbpath);d.execute('create table if not exists meta(key text primary key,value text)');d.execute('create table if not exists votes(pair_id text,model text,code text,secs real,primary key(pair_id,model))')
 for key,val in {'manifest':hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest(),'rubric':hashlib.sha256(RUBRIC.encode()).hexdigest(),'models':hashes}.items():
  value=json.dumps(val,sort_keys=True);old=d.execute('select value from meta where key=?',(key,)).fetchone()
  if old and old[0]!=value:raise ValueError('checkpoint mismatch '+key)
  d.execute('insert or ignore into meta values (?,?)',(key,value))
 d.commit()
 for j,m in enumerate(MODELS):
  for r in order:
   i=r['pair_id']
   if d.execute('select 1 from votes where pair_id=? and model=?',(i,m)).fetchone():continue
   x=p[i];a,b=s[x['source_a']]['text'],s[x['source_b']]['text']
   # Context budget increased by infer option if needed, never silently truncate.
   if len(a.encode())+len(b.encode())>5800:print(json.dumps({'id':i,'pending':'input too long'}),flush=True);continue
   try:
    code,secs=infer(m,*((b,a) if j else (a,b)),base,ctx=4096);d.execute('insert into votes values(?,?,?,?)',(i,m,code,secs));d.commit();print(json.dumps({'id':i,'model':m,'code':code,'seconds':secs}),flush=True)
   except Exception as e:print(json.dumps({'id':i,'model':m,'error':type(e).__name__}),flush=True)
  try:ai.request_local(base,'/api/generate',{'model':m,'prompt':'','stream':False,'keep_alive':0})
  except Exception:pass
 rows=[]
 for r in eligible:
  i=r['pair_id'];v=dict(d.execute('select model,code from votes where pair_id=?',(i,)))
  agree=len(v)==2 and len(set(v.values()))==1 and 'U' not in v.values()
  rows.append({'pair_id':i,'split':r['split'],'votes':v,'diagnostic_consensus':LABELS[next(iter(v.values()))] if agree else None,'status':'diagnostic_agreement' if agree else 'diagnostic_disagreement' if len(v)==2 else 'pending','distillation_candidate':False,'production_authorized':False})
 result={'eligible':len(eligible),'selected':len(order),'votes':sum(len(x['votes']) for x in rows),'paired':sum(len(x['votes'])==2 for x in rows),'statuses':dict(collections.Counter(x['status'] for x in rows)),'model_digests':hashes,'runtime_seconds':d.execute('select coalesce(sum(secs),0) from votes').fetchone()[0]}
 d.close();return rows,result
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--db',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--base',default='http://127.0.0.1:11434');p.add_argument('--limit',type=int,default=8);p.add_argument('--split',choices=['train','validation','holdout','all'],default='train');a=p.parse_args();rows,report=run(a.dataset,a.db,a.limit,a.base,a.split);a.out.mkdir(parents=True,exist_ok=False);ai.write(a.out/'ledger.jsonl',rows);(a.out/'summary.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report),flush=True)
