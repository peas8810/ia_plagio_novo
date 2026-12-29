"""Versioned, disjoint blind editorial batches; no labels ever auto-approved."""
import argparse,collections,csv,hashlib,json,pathlib,sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
import blind_review,review
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def create(root,initial,out,size=240):
 s,p=review.read_inputs(root)
 m=json.loads((initial/'batch.json').read_text())
 if m['split']!='train' or m['dataset_manifest_sha256']!=sha(root/'manifest.json'):raise ValueError('invalid initial batch')
 ids=set(m['pair_ids'])
 if len(ids)!=len(m['pair_ids']) or any(i not in p or p[i]['split']!='train' for i in ids):raise ValueError('initial batch invalid')
 out.mkdir(parents=True,exist_ok=False)
 registry={'version':'0.3-review-campaign','dataset_manifest_sha256':sha(root/'manifest.json'),'batches':[]}
 def batch(split,i,selected):
  bid=f'{split}-{i:02}';folder=out/bid;folder.mkdir()
  for role in ('A','B'):
   rows=sorted((p[x] for x in selected),key=lambda r:blind_review.digest(role+'|'+r['pair_id']))
   blind_review.writecsv(folder/f'reviewer_{role}.csv',blind_review.FIELDS,[{**blind_review.expected(r,s),'label':'','notes':''} for r in rows])
  registry['batches'].append({'batch_id':bid,'split':split,'pair_ids':sorted(selected)})
 batch('train',1,ids)
 for split in ('train','validation','holdout'):
  groups=collections.defaultdict(list)
  for i,row in p.items():
   if row['split']==split and i not in ids:groups[row['proposed_label']].append(i)
  for label in groups:groups[label].sort(key=lambda i:blind_review.digest('campaign|'+i))
  ordered=[]
  while groups:
   for label in sorted(list(groups)):
    ordered.append(groups[label].pop())
    if not groups[label]:del groups[label]
  offset=2 if split=='train' else 1
  for i in range(0,len(ordered),size):batch(split,offset+i//size,ordered[i:i+size])
 allids=[i for b in registry['batches'] for i in b['pair_ids']]
 if len(allids)!=len(set(allids)) or set(allids)!=set(p):raise ValueError('campaign coverage or duplicate')
 (out/'registry.json').write_text(json.dumps(registry,indent=2)+'\n')
 return {'batches':len(registry['batches']),'pairs':len(allids),'by_split':dict(collections.Counter(b['split'] for b in registry['batches']))}
def consolidate(root,registry_path,submissions,authorized,out):
 s,p=review.read_inputs(root);r=json.loads(registry_path.read_text())
 if r['dataset_manifest_sha256']!=sha(root/'manifest.json'):raise ValueError('wrong dataset')
 by={b['batch_id']:b for b in r['batches']}
 flat=[i for b in by.values() for i in b['pair_ids']]
 if len(flat)!=len(set(flat)) or set(flat)!=set(p) or any(p[i]['split']!=b['split'] for b in by.values() for i in b['pair_ids']):raise ValueError('invalid registry')
 orig=blind_review.readcsv(root/'review_queue.csv');merged={row['pair_id']:row for row in orig};seen=set()
 for item in submissions:
  bid=item['batch_id'];b=by[bid]
  if bid in seen:raise ValueError('duplicated submission')
  seen.add(bid);uids=item['reviewer_ids']
  if len(uids)!=2 or len(set(uids))!=2 or not set(uids)<=set(authorized):raise ValueError('unauthorized reviewers')
  selected=set(b['pair_ids'])
  def verified(path):
   rows=blind_review.readcsv(pathlib.Path(path));data={}
   for row in rows:
    i=row['pair_id']
    if i in data or i not in selected:raise ValueError('unexpected pair')
    if any(row.get(k)!=v for k,v in blind_review.expected(p[i],s).items()):raise ValueError('tampered row')
    label=row['label'].strip()
    if label and label not in blind_review.ALLOWED:raise ValueError('invalid label')
    data[i]=(label,row['notes'])
   if set(data)!=selected:raise ValueError('incomplete batch file')
   return data
  a,bdata=verified(item['first']),verified(item['second'])
  for i in selected:merged[i].update(reviewer_1=uids[0],reviewer_2=uids[1],label_1=a[i][0],label_2=bdata[i][0],notes=blind_review.safe('A: '+a[i][1]+' | B: '+bdata[i][1]))
 if out.exists():raise ValueError('refuse overwrite')
 blind_review.writecsv(out,list(orig[0]),list(merged.values()))
 counts=collections.Counter()
 for row in merged.values():
  if row['reviewer_1'] and row['reviewer_2'] and row['label_1']==row['label_2'] and row['label_1'] in review.LABELS:counts[row['split']]+=1
 return {'submitted_batches':len(seen),'agreed_by_split':dict(counts)}
if __name__=='__main__':
 cli=argparse.ArgumentParser();subs=cli.add_subparsers(dest='action',required=True)
 c=subs.add_parser('create')
 for a in ('dataset','initial','out'):c.add_argument('--'+a,type=pathlib.Path,required=True)
 c.add_argument('--size',type=int,default=240)
 c=subs.add_parser('consolidate')
 for a in ('dataset','registry','submissions','authorized','out'):c.add_argument('--'+a,type=pathlib.Path,required=True)
 a=cli.parse_args()
 print(json.dumps(create(a.dataset,a.initial,a.out,a.size) if a.action=='create' else consolidate(a.dataset,a.registry,json.loads(a.submissions.read_text()),json.loads(a.authorized.read_text()),a.out)))
