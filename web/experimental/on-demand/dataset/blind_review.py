"""Private independent review: export unlabeled batches, merge two completed CSVs."""
import argparse,collections,csv,hashlib,json,pathlib
import review
FIELDS=['pair_id','language_a','language_b','text_a','text_b','sha256_a','sha256_b','label','notes']
ALLOWED=review.LABELS|{'uncertain','exclude'}
def digest(s):return hashlib.sha256(s.encode()).hexdigest()
def safe(s):return "'"+s if s[:1] in ('=','+','-','@','\t','\r','\n') else s
def readcsv(path):
 with path.open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
def writecsv(path,fields,rows):
 with path.open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
def expected(p,sources):
 a,b=sources[p['source_a']],sources[p['source_b']]
 return dict(pair_id=p['pair_id'],language_a=a['language'],language_b=b['language'],text_a=safe(a['text']),text_b=safe(b['text']),sha256_a=a['text_sha256'],sha256_b=b['text_sha256'])
def create(root,out,split,limit):
 if split not in {'train','validation','holdout'} or limit<1:raise ValueError('invalid selection')
 s,p=review.read_inputs(root)
 by=collections.defaultdict(list)
 for pair in p.values():
  if pair['split']==split:by[pair['proposed_label']].append(pair)
 # Interleave distinct families within each proposed category. The reviewing
 # files show no proposed category, generation method, or model score.
 for key,rows in by.items():
  buckets=collections.defaultdict(list)
  for r in sorted(rows,key=lambda r:digest('batch|'+r['pair_id'])):buckets[s[r['source_a']]['family_id']].append(r)
  by[key]=[]
  while buckets:
   for family in sorted(list(buckets),key=lambda x:digest('fam|'+x)):
    by[key].append(buckets[family].pop(0))
    if not buckets[family]:del buckets[family]
 selected=[]
 while by and len(selected)<limit:
  for label in sorted(list(by)):
   if len(selected)>=limit:break
   selected.append(by[label].pop(0))
   if not by[label]:del by[label]
 out.mkdir(parents=True,exist_ok=False)
 for role in ('A','B'):
  ordered=sorted(selected,key=lambda r:digest(role+'|'+r['pair_id']))
  writecsv(out/f'reviewer_{role}.csv',FIELDS,[{**expected(r,s),'label':'','notes':''} for r in ordered])
 manifest={'split':split,'pair_ids':sorted(r['pair_id'] for r in selected),'dataset_manifest_sha256':hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest(),'reviewer_ids_are_assigned_externally':True}
 (out/'batch.json').write_text(json.dumps(manifest,indent=2)+'\n')
 return len(selected)
def merge(root,batch,first,second,reviewer_ids,allowed_reviewers,out):
 if len(reviewer_ids)!=2 or len(set(reviewer_ids))!=2 or not set(reviewer_ids)<=set(allowed_reviewers):raise ValueError('two distinct authorized reviewers required')
 s,p=review.read_inputs(root);m=json.loads(batch.read_text())
 if m['dataset_manifest_sha256']!=hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest():raise ValueError('dataset version mismatch')
 selected=set(m['pair_ids'])
 if len(selected)!=len(m['pair_ids']) or any(x not in p or p[x]['split']!=m['split'] for x in selected):raise ValueError('invalid batch')
 def checked(path):
  rows=readcsv(path);result={}
  for r in rows:
   i=r['pair_id']
   if i in result or i not in selected:raise ValueError('invalid pair id')
   if any(r.get(k)!=v for k,v in expected(p[i],s).items()):raise ValueError('modified review content')
   label=r['label'].strip()
   if label and label not in ALLOWED:raise ValueError('unknown label')
   result[i]=(label,r['notes'])
  if set(result)!=selected:raise ValueError('missing pair')
  return result
 a,b=checked(first),checked(second)
 original=readcsv(root/'review_queue.csv')
 for r in original:
  i=r['pair_id']
  if i not in selected:continue
  r.update(reviewer_1=reviewer_ids[0],label_1=a[i][0],reviewer_2=reviewer_ids[1],label_2=b[i][0],notes=safe('A: '+a[i][1]+' | B: '+b[i][1]))
 if out.exists():raise ValueError('refusing overwrite')
 writecsv(out,list(original[0]),original)
 return {'batch':len(selected),'both_completed':sum(bool(a[i][0] and b[i][0]) for i in selected),'agreement_eligible':sum(a[i][0]==b[i][0] and a[i][0] in review.LABELS for i in selected)}
if __name__=='__main__':
 parser=argparse.ArgumentParser();sub=parser.add_subparsers(dest='command',required=True)
 c=sub.add_parser('create');c.add_argument('--dataset',type=pathlib.Path,required=True);c.add_argument('--out',type=pathlib.Path,required=True);c.add_argument('--split',choices=['train','validation','holdout'],required=True);c.add_argument('--limit',type=int,default=240)
 m=sub.add_parser('merge')
 for key in ('dataset','batch','first','second','authorized','out'):m.add_argument('--'+key,type=pathlib.Path,required=True)
 m.add_argument('--reviewer-ids',nargs=2,required=True)
 a=parser.parse_args()
 if a.command=='create':print(create(a.dataset,a.out,a.split,a.limit))
 else:print(merge(a.dataset,a.batch,a.first,a.second,a.reviewer_ids,json.loads(a.authorized.read_text()),a.out))
