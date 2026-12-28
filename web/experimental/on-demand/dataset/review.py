"""Export reviewed semantic pairs only after agreement by two authorized editors."""
import argparse,csv,hashlib,json,pathlib,collections,sys
LABELS={'verbatim','paraphrase','translation','contradiction','same_topic','partial_entailment','independent'}
def read_inputs(root):
 manifest=json.loads((root/'manifest.json').read_text())
 def read(name,key):
  raw=(root/name).read_bytes()
  if hashlib.sha256(raw).hexdigest()!=manifest['file_sha256'][name]:raise ValueError('immutable file hash mismatch: '+name)
  rows=[json.loads(l) for l in raw.splitlines()]
  out={r[key]:r for r in rows}
  if len(out)!=len(rows):raise ValueError('duplicate ID')
  return out
 return read('sources.jsonl','source_id'),read('pairs.jsonl','pair_id')
def approved(root,review_csv,reviewers,split):
 if split not in {'train','validation'}:raise ValueError('holdout cannot enter training export')
 sources,pairs=read_inputs(root);seen=set();out=[];counts=collections.Counter()
 def safe(s):return "'"+s if s[:1] in ('=','+','-','@','\t','\r','\n') else s
 with review_csv.open(encoding='utf-8-sig',newline='') as f:
  for r in csv.DictReader(f):
   pid=r['pair_id']
   if pid in seen or pid not in pairs:raise ValueError('invalid or duplicate review row')
   seen.add(pid);p=pairs[pid];a,b=sources[p['source_a']],sources[p['source_b']]
   for key,expected in {**{k:p[k] for k in ['split','proposed_label','review_status','source_a','source_b']},'sha256_a':a['text_sha256'],'sha256_b':b['text_sha256'],'text_a':safe(a['text']),'text_b':safe(b['text']),'language_a':a['language'],'language_b':b['language'],'doi_a':a['id'],'doi_b':b['id'],'license_a':a['license'],'license_b':b['license']}.items():
    if r[key]!=expected:raise ValueError('altered immutable review field: '+key)
   if p['split']!=split:continue
   u,v=r['reviewer_1'].strip(),r['reviewer_2'].strip();l,m=r['label_1'].strip(),r['label_2'].strip()
   if not u or not v or not l or not m:counts['pending']+=1;continue
   if u==v or u not in reviewers or v not in reviewers:counts['unauthorized_or_same_reviewer']+=1;continue
   if l!=m or l not in LABELS:counts['disagreement_or_excluded']+=1;continue
   out.append({'pair_id':pid,'split':split,'text_a':a['text'],'text_b':b['text'],'label':l,'source_a':a['source_id'],'source_b':b['source_id'],'family_a':a['family_id'],'family_b':b['family_id'],'reviewers':[u,v]});counts['approved']+=1
 counts['approved']=len(out)
 return out,dict(counts)
def main():
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--review-csv',type=pathlib.Path,required=True);p.add_argument('--reviewers',type=pathlib.Path);p.add_argument('--split',choices=['train','validation'],default='train');p.add_argument('--out',type=pathlib.Path);a=p.parse_args()
 reviewers=set(json.loads(a.reviewers.read_text())) if a.reviewers else set()
 rows,counts=approved(a.dataset,a.review_csv,reviewers,a.split);print(json.dumps(counts))
 if not rows:return 2
 if not a.out:return 0
 if a.out.exists():raise ValueError('refusing to overwrite export')
 a.out.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
 return 0
if __name__=='__main__':sys.exit(main())
