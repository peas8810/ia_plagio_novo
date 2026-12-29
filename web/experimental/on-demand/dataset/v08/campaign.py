"""Resumable full diagnostic campaign, blockwise paired votes; never auto-promotes labels."""
import argparse, collections, hashlib, json, os, pathlib, sqlite3, time
import ai_consensus as ai
from calibrate_ollama import infer, RUBRIC, LABELS
from audit_train import audit
import calibration_checks as cc
MODELS=['qwen3:4b','granite3.3:8b']
def export(d,eligible,hashes,out):
 rows=[]
 for r in eligible:
  i=r['pair_id'];v=dict(d.execute('select model,code from votes where pair_id=?',(i,)))
  agree=len(v)==2 and len(set(v.values()))==1 and 'U' not in v.values()
  rows.append({'pair_id':i,'split':r['split'],'votes':v,'diagnostic_consensus':LABELS[next(iter(v.values()))] if agree else None,'status':'diagnostic_agreement' if agree else 'diagnostic_disagreement' if len(v)==2 else 'pending','distillation_candidate':False,'production_authorized':False})
 report={'eligible':len(rows),'votes':sum(len(r['votes']) for r in rows),'paired':sum(len(r['votes'])==2 for r in rows),'statuses':dict(collections.Counter(x['status'] for x in rows)),'model_digests':hashes,'runtime_seconds':d.execute('select coalesce(sum(secs),0) from votes').fetchone()[0],'complete':all(len(r['votes'])==2 for r in rows),'production_authorized':False,'scientific_validation':False}
 out.mkdir(exist_ok=True,parents=True)
 for name,contents in [('ledger.jsonl',''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in rows)),('summary.json',json.dumps(report,indent=2)+'\n')]:
  tmp=out/(name+'.tmp');tmp.write_text(contents);os.replace(tmp,out/name)
 return report
def run(root,dbpath,out,base,block):
 ledger,_,s,p=audit(root);eligible=[r for r in ledger if r['status']=='requires_semantic_review'];assert len(eligible)==1209
 hashes=ai.local_model_info(base,MODELS);d=sqlite3.connect(dbpath);d.execute('pragma journal_mode=WAL');d.execute('pragma synchronous=FULL');d.execute('create table if not exists meta(key text primary key,value text)');d.execute('create table if not exists votes(pair_id text,model text,code text,secs real,primary key(pair_id,model))');d.execute('create table if not exists failures(pair_id text,model text,error text,created real)')
 for key,val in {'manifest':hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest(),'rubric':hashlib.sha256(RUBRIC.encode()).hexdigest(),'models':hashes}.items():
  value=json.dumps(val,sort_keys=True);old=d.execute('select value from meta where key=?',(key,)).fetchone()
  if old and old[0]!=value:raise ValueError('checkpoint mismatch '+key)
  d.execute('insert or ignore into meta values (?,?)',(key,value))
 d.commit()
 valid_ids={r['pair_id'] for r in eligible}
 for i,m,c in d.execute('select pair_id,model,code from votes'):
  if i not in valid_ids or m not in MODELS or c not in LABELS:raise ValueError('invalid checkpoint entry')
 # Group by split; train/validation first, holdout only for diagnosis. Diverse categories per block.
 order=[]
 for sp in ('train','validation','holdout'):
  buckets=collections.defaultdict(list)
  for r in sorted((r for r in eligible if r['split']==sp),key=lambda r:hashlib.sha256(('pending-v07'+r['pair_id']).encode()).hexdigest()):buckets[p[r['pair_id']]['proposed_label']].append(r)
  while buckets:
   for k in sorted(list(buckets)):
    order.append(buckets[k].pop(0))
    if not buckets[k]:del buckets[k]
 caldb,controls=cc.setup(root,dbpath.with_name('calibration.sqlite'),s,p,hashes)
 print(json.dumps({'calibration':cc.summary(caldb,controls,out/'calibration.json',hashes)}),flush=True)
 pending=[r for r in order if d.execute('select count(*) from votes where pair_id=?',(r['pair_id'],)).fetchone()[0]<2]
 print(json.dumps({'start':export(d,eligible,hashes,out),'blocks':(len(pending)+block-1)//block}),flush=True)
 for offset in range(0,len(pending),block):
  group=pending[offset:offset+block]
  for j,m in enumerate(MODELS):
   cc.advance(caldb,controls,s,m,j,base,2)
   cc.summary(caldb,controls,out/'calibration.json',hashes)
   consecutive=0
   for r in group:
    i=r['pair_id']
    if d.execute('select 1 from votes where pair_id=? and model=?',(i,m)).fetchone():continue
    x=p[i];a,b=s[x['source_a']]['text'],s[x['source_b']]['text']
    try:
     if len(a.encode())+len(b.encode())>5800:raise ValueError('input too long')
     code,secs=infer(m,*((b,a) if j else (a,b)),base,ctx=4096)
     d.execute('insert into votes values(?,?,?,?)',(i,m,code,secs));d.commit();consecutive=0
     print(json.dumps({'pair_id':i,'model':m,'code':code,'seconds':secs}),flush=True)
    except Exception as e:
     d.execute('insert into failures values(?,?,?,?)',(i,m,type(e).__name__,time.time()));d.commit();consecutive+=1
     print(json.dumps({'pair_id':i,'model':m,'error':type(e).__name__}),flush=True)
     if consecutive>=3:
      export(d,eligible,hashes,out);raise RuntimeError('three sequential failures; safe stop')
   try:ai.request_local(base,'/api/generate',{'model':m,'prompt':'','stream':False,'keep_alive':0})
   except Exception:pass
   print(json.dumps({'progress':export(d,eligible,hashes,out),'block':offset//block+1}),flush=True)
 for j,m in enumerate(MODELS):
  cc.advance(caldb,controls,s,m,j,base,60)
  cc.summary(caldb,controls,out/'calibration.json',hashes)
  try:ai.request_local(base,'/api/generate',{'model':m,'prompt':'','stream':False,'keep_alive':0})
  except Exception:pass
 caldb.close();report=export(d,eligible,hashes,out);d.close();return report
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--dataset',type=pathlib.Path,required=True);ap.add_argument('--db',type=pathlib.Path,required=True);ap.add_argument('--out',type=pathlib.Path,required=True);ap.add_argument('--base',default='http://127.0.0.1:11434');ap.add_argument('--block-size',type=int,default=32);a=ap.parse_args();assert 1<=a.block_size<=256;print(json.dumps(run(a.dataset,a.db,a.out,a.base,a.block_size)),flush=True)
