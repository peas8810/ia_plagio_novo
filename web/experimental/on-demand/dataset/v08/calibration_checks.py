"""Expanded blind calibration with a separate database and explicit no-release gate."""
import collections, hashlib, json, pathlib, sqlite3, os
from calibrate_ollama import select,infer,KNOWN,RUBRIC
MODELS=['qwen3:4b','granite3.3:8b']
def setup(root,dbpath,s,p,hashes):
 d=sqlite3.connect(dbpath);d.execute('pragma journal_mode=WAL');d.execute('pragma synchronous=FULL')
 d.execute('create table if not exists meta(key text primary key,value text)');d.execute('create table if not exists votes(pair_id text,model text,code text,secs real,primary key(pair_id,model))')
 for key,val in {'dataset':hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest(),'rubric':hashlib.sha256(RUBRIC.encode()).hexdigest(),'models':hashes}.items():
  value=json.dumps(val,sort_keys=True);old=d.execute('select value from meta where key=?',(key,)).fetchone()
  if old and old[0]!=value:raise ValueError('calibration checkpoint mismatch '+key)
  d.execute('insert or ignore into meta values (?,?)',(key,value))
 d.commit()
 rows=select(s,p,60)
 assert len(rows)==60 and len(set(r['pair_id'] for r in rows))==60 and all(r['split']=='validation' for r in rows)
 return d,rows
def summary(d,rows,out,hashes):
 by_model={};paired=agree=both_correct=0
 for m in MODELS:
  counts=collections.Counter();by_label=collections.defaultdict(collections.Counter)
  for r in rows:
   v=d.execute('select code from votes where pair_id=? and model=?',(r['pair_id'],m)).fetchone()
   if v:
    gold=KNOWN[r['proposed_label']];counts['valid']+=1;counts['correct']+=v[0]==gold;counts['false_equivalence_on_contradiction']+=gold=='C' and v[0]=='E'
    by_label[gold]['valid']+=1;by_label[gold]['correct']+=v[0]==gold
  by_model[m]={**counts,'by_label':{k:dict(v) for k,v in by_label.items()}}
 for r in rows:
  v=[x[0] for x in d.execute('select code from votes where pair_id=?',(r['pair_id'],))]
  if len(v)==2:paired+=1;agree+=v[0]==v[1];both_correct+=v[0]==v[1]==KNOWN[r['proposed_label']]
 # Predeclared exploratory control criteria, never authorize official training from categorical votes.
 complete=paired==len(rows)
 passes=complete and all(x.get('correct',0)>=54 and x.get('false_equivalence_on_contradiction',0)==0 for x in by_model.values()) and both_correct>=54
 result={'selected':len(rows),'paired':paired,'agreements':agree,'both_correct':both_correct,'by_model':by_model,'model_digests':hashes,'holdout_used':False,'complete':complete,'exploratory_quality_gate':bool(passes),'distillation_authorized':False,'production_authorized':False,'reason':'Categorical votes lack independently verified evidence; even a passing control gate does not authorize official training.'}
 out.parent.mkdir(parents=True,exist_ok=True);tmp=out.with_suffix('.tmp');tmp.write_text(json.dumps(result,indent=2)+'\n');os.replace(tmp,out)
 return result
def advance(d,rows,s,model,j,base,n):
 count=0
 for r in rows:
  i=r['pair_id']
  if d.execute('select 1 from votes where pair_id=? and model=?',(i,model)).fetchone():continue
  a,b=s[r['source_a']]['text'],s[r['source_b']]['text']
  try:
   code,secs=infer(model,*((b,a) if j else (a,b)),base,ctx=2048)
   d.execute('insert into votes values(?,?,?,?)',(i,model,code,secs));d.commit()
   print(json.dumps({'calibration_pair_id':i,'model':model,'code':code,'seconds':secs}),flush=True)
  except Exception as e:print(json.dumps({'calibration_pair_id':i,'model':model,'error':type(e).__name__}),flush=True)
  count+=1
  if count>=n:break
