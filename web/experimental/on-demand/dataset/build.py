"""Build a private, versioned review dataset from licensed OAI abstracts and authored controls.
No user manuscripts, external API calls, or automatic editorial approvals."""
import argparse,collections,csv,hashlib,itertools,json,math,pathlib,re,unicodedata,xml.etree.ElementTree as ET
from difflib import SequenceMatcher
ROOT=pathlib.Path(__file__).parent
DC='{http://purl.org/dc/elements/1.1/}';OAI='{http://www.openarchives.org/OAI/2.0/}';LANG='{http://www.w3.org/XML/1998/namespace}lang'
LICENSES={'https://creativecommons.org/licenses/by/4.0/','https://creativecommons.org/publicdomain/zero/1.0/'}
JOURNALS=['REMUNOM','RJNM','RSV','JIRRS']
SEED='plagia-integrity-v0.1-2026-12-28'
def sha(s):return hashlib.sha256(s.encode('utf-8')).hexdigest()
def norm(s):return re.sub(r'\s+',' ',unicodedata.normalize('NFC',s).replace('\x00','')).strip()
def tokens(s):return re.findall(r'[^\W_]+',unicodedata.normalize('NFKD',s).casefold(),re.UNICODE)
def shingles(s,n=5):
 t=tokens(s);return set(tuple(t[i:i+n]) for i in range(len(t)-n+1))
def jaccard(a,b):return len(a&b)/len(a|b) if a and b else 0
def licensed(values):
 vals=[v.lower().strip() for v in values]
 if any(re.search(r'non[\s-]*commercial|non[\s-]*deriv|by-(?:nc|nd|sa)|não comercial|no comercial|sem fins comerciais',v) for v in vals):return None
 valid={v.replace('http://','https://',1).rstrip('/')+'/' for v in vals}&LICENSES
 return next(iter(valid)) if len(valid)==1 else None
def language(s):
 v=s.lower().split('-')[0];return v if v in {'pt','en','es'} else None
def load_oai(path,catalog):
 docs={};snapshot_hashes={}
 for journal in JOURNALS:
  f=path/(journal+'.xml');raw=f.read_bytes()
  if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('unsafe XML')
  snapshot_hashes[journal]=hashlib.sha256(raw).hexdigest()
  for rec in ET.fromstring(raw).findall('.//'+OAI+'record'):
   h=rec.find(OAI+'header');d=rec.find(OAI+'metadata')
   if h is None or h.get('status')=='deleted' or d is None:continue
   vals=lambda k:[norm(x.text or '') for x in d.findall('.//'+DC+k)]
   rights=licensed(vals('rights'))
   doi=next((re.sub(r'^https?://(?:dx\.)?doi\.org/','',x,flags=re.I).lower() for x in vals('identifier') if re.match(r'^(?:https?://(?:dx\.)?doi\.org/)?10\.\d{4,9}/',x,re.I)),None)
   if not doi or doi not in catalog:continue
   c=catalog[doi]
   if rights not in LICENSES or rights!=c['license_url'] or journal!=c['journal'] or h.findtext(OAI+'identifier')!=c['oai_record_id']:raise ValueError('source identity or license mismatch')
   abstracts=[]
   for x in d.findall('.//'+DC+'description'):
    text=norm(x.text or '');lang=language(x.get(LANG,''))
    if lang and 200<=len(text)<=4000 and text in c['abstracts'] and not any(a['text']==text for a in abstracts):abstracts.append({'lang':lang,'text':text})
   if abstracts:docs[doi]={'id':doi,'title':c['title'],'journal':journal,'authors':c['authors'],'url':c['source_url'],'license':rights,'license_evidence':c['license_evidence'],'oai_id':c['oai_record_id'],'datestamp':c['datestamp'],'snapshot_sha256':snapshot_hashes[journal],'origin':'published_abstract','abstracts':abstracts}
 return docs,snapshot_hashes
def family_groups(docs):
 # Union DOI families with exact/near-duplicate abstracts or title. Cross-language semantic duplicate detection remains a review task.
 parent={d:d for d in docs}
 def find(x):
  while parent[x]!=x:parent[x]=parent[parent[x]];x=parent[x]
  return x
 def union(a,b):
  a,b=find(a),find(b)
  if a!=b:parent[max(a,b)]=min(a,b)
 entries=[(i,' '.join(tokens(d['title'])),[(a['lang'],sha(a['text']),shingles(a['text'])) for a in d['abstracts']]) for i,d in docs.items()]
 for (a,ta,aa),(b,tb,bb) in itertools.combinations(entries,2):
  if ta==tb or (min(len(ta),len(tb))>=30 and SequenceMatcher(None,ta,tb,autojunk=False).ratio()>=.94) or any(x[1]==y[1] or x[0]==y[0] and jaccard(x[2],y[2])>=.8 for x in aa for y in bb):union(a,b)
 return {i:find(i) for i in docs}
def partition(family,journal):
 h=int(sha(SEED+'|'+family+'|'+journal)[:12],16)/16**12
 return 'train' if h<.70 else 'validation' if h<.85 else 'holdout'
def records(docs,controls,derivatives=()):
 groups=family_groups(docs);sources={};pairs={};seen=set()
 def add_source(doc,lang,text,variant):
  sid=sha(doc['id']+'|'+lang+'|'+variant+'|'+text)[:32]
  family=groups.get(doc['id'],doc['id']);group_doc=docs.get(family,doc)
  sources[sid]={**{k:v for k,v in doc.items() if k!='abstracts'},'source_id':sid,'family_id':family,'split':partition(family,group_doc['journal']),'language':lang,'variant':variant,'text':text,'text_sha256':sha(text)}
  return sid
 def pair(a,b,kind,method,mechanical=False):
  sa,sb=sources[a],sources[b]
  if sa['split']!=sb['split']:raise ValueError('split leak')
  key=tuple(sorted((a,b)))
  if key in seen:return
  seen.add(key);pid=sha('|'.join(key))[:32]
  pairs[pid]={'pair_id':pid,'source_a':a,'source_b':b,'split':sa['split'],'proposed_label':kind,'generation_method':method,'mechanically_verified':mechanical,'review_status':'pending_editorial_review','training_eligible':False}
 published=[]
 for doc in sorted(docs.values(),key=lambda d:d['id']):
  ids=[]
  for n,a in enumerate(doc['abstracts']):
   sid=add_source(doc,a['lang'],a['text'],'abstract-'+str(n));ids.append(sid);published.append(sid)
   # One literal control per unique published abstract, not a claim of misconduct.
   pair(sid,sid,'verbatim','identical_text',True)
  for a,b in itertools.combinations(ids,2):
   if sources[a]['language']!=sources[b]['language']:
    pair(a,b,'parallel_abstract_candidate','publisher_same_doi_different_language')
 for d in derivatives:
  doc=docs[d['doi']];excerpt=norm(d['excerpt']);paraphrase=norm(d['paraphrase'])
  if not any(a['lang']=='pt' and excerpt in a['text'] for a in doc['abstracts']) or excerpt==paraphrase:raise ValueError('invalid derivative')
  original=next(i for i in published if sources[i]['id']==doc['id'] and sources[i]['language']=='pt' and excerpt in sources[i]['text'])
  a=add_source({**doc,'origin':'licensed_abstract_excerpt','derivative_of':original,'modifications':'excerpt from published abstract'},'pt',excerpt,'excerpt')
  b=add_source({**doc,'origin':'licensed_abstract_derivative','derivative_of':a,'modifications':'AI-authored paraphrase, editorial review pending'},'pt',paraphrase,'paraphrase')
  pair(a,b,'paraphrase_candidate','AI_authored_licensed_excerpt_paraphrase')
 # Same-language difficult candidates; no assumption of independence from different DOI.
 tf={i:collections.Counter(tokens(sources[i]['text'])) for i in published};df=collections.Counter(t for i in published for t in tf[i])
 vectors={}
 for i,c in tf.items():
  v={t:(1+math.log(n))*math.log(1+len(published)/(1+df[t])) for t,n in c.items()};length=math.sqrt(sum(a*a for a in v.values()));vectors[i]={k:x/length for k,x in v.items()} if length else {}
 for a in published:
  u=sources[a];v=vectors[a];candidates=[]
  for b in published:
   w=sources[b]
   if a==b or u['split']!=w['split'] or u['family_id']==w['family_id'] or u['language']!=w['language']:continue
   z=vectors[b];score=sum(x*z.get(t,0) for t,x in v.items());candidates.append((score,b))
  for score,b in sorted(candidates,key=lambda x:(-x[0],x[1]))[:2]:
   if score>0:pair(a,b,'different_source_candidate','within_split_tfidf_neighbor')
 for c in controls:
  doc={'id':'authored:'+c['id'],'title':'Synthetic scientific control '+c['id'],'journal':'synthetic','authors':['PlagIA authored control (AI-generated)'],'url':None,'license':'original_synthetic_control','license_evidence':'new fictional example authored for this dataset; no real study claim','origin':'synthetic_control'}
  a=add_source(doc,'pt',c['source'],'source')
  for key,lang,label in [('paraphrase','pt','paraphrase_candidate'),('en','en','translation_candidate'),('es','es','translation_candidate'),('contradiction','pt','contradiction_candidate'),('same_topic','pt','same_topic_candidate'),('partial','pt','partial_entailment_candidate')]:
   b=add_source(doc,lang,c[key],key);pair(a,b,label,'authored_synthetic_pair')
 return sources,pairs,groups
def validate(sources,pairs):
 family_splits=collections.defaultdict(set);hash_splits=collections.defaultdict(set);seen=set()
 for s in sources.values():
  if s['text_sha256']!=sha(s['text']):raise ValueError('hash mismatch')
  if s['origin']!='synthetic_control' and s['license'] not in LICENSES:raise ValueError('license')
  family_splits[s['family_id']].add(s['split']);hash_splits[s['text_sha256']].add(s['split'])
 if any(len(x)>1 for x in [*family_splits.values(),*hash_splits.values()]):raise ValueError('source/family leakage')
 for p in pairs.values():
  a,b=sources[p['source_a']],sources[p['source_b']]
  if a['split']!=p['split'] or b['split']!=p['split']:raise ValueError('pair leakage')
  k=tuple(sorted((a['source_id'],b['source_id'])))
  if k in seen:raise ValueError('duplicate pair')
  seen.add(k)
  if p['training_eligible'] or p['review_status']!='pending_editorial_review':raise ValueError('automatic approval')
  if p['mechanically_verified'] and a['text_sha256']!=b['text_sha256']:raise ValueError('invalid exact control')
 return {'family_cross_split':0,'exact_content_cross_split':0,'duplicate_pairs':0,'unlicensed_sources':0,'approved_pairs':0}
def export(out,sources,pairs,docs,groups,hashes):
 out.mkdir(parents=True,exist_ok=True)
 for filename,rows in [('sources.jsonl',sources.values()),('pairs.jsonl',pairs.values())]:
  (out/filename).write_text(''.join(json.dumps(r,ensure_ascii=False,sort_keys=True)+'\n' for r in rows),encoding='utf-8')
 # Reviewer CSV includes readable pair, source hashes, blank dual-review columns.
 cols=['pair_id','split','proposed_label','review_status','source_a','source_b','language_a','language_b','doi_a','doi_b','license_a','license_b','text_a','text_b','sha256_a','sha256_b','reviewer_1','label_1','reviewer_2','label_2','notes']
 def safe_cell(s):
  # Protect spreadsheet import from formula injection, preserving original in JSONL.
  return "'"+s if isinstance(s,str) and s[:1] in ('=','+','-','@','\t','\r','\n') else s
 with (out/'review_queue.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=cols);w.writeheader()
  for p in sorted(pairs.values(),key=lambda x:(x['split'],x['proposed_label'],x['pair_id'])):
   a,b=sources[p['source_a']],sources[p['source_b']]
   x={k:p[k] for k in cols if k in p}
   x.update(language_a=a['language'],language_b=b['language'],doi_a=a['id'],doi_b=b['id'],license_a=a['license'],license_b=b['license'],text_a=a['text'],text_b=b['text'],sha256_a=a['text_sha256'],sha256_b=b['text_sha256'])
   w.writerow({k:safe_cell(v) for k,v in x.items()})
 checks=validate(sources,pairs)
 manifest={'version':'0.1.0','created':'2026-12-28','policy':'candidate_dataset_not_training_ready','journal_articles':len(docs),'journal_families':len(set(groups.values())),'published_abstracts':sum(s['origin']=='published_abstract' for s in sources.values()),'synthetic_groups':len({s['id'] for s in sources.values() if s['origin']=='synthetic_control'}),'source_records':len(sources),'pairs':len(pairs),'pairs_by_label':dict(collections.Counter(p['proposed_label'] for p in pairs.values())),'pairs_by_split':dict(collections.Counter(p['split'] for p in pairs.values())),'articles_by_journal':dict(collections.Counter(d['journal'] for d in docs.values())),'published_abstracts_by_language':dict(collections.Counter(s['language'] for s in sources.values() if s['origin']=='published_abstract')),'source_families_by_split':{k:len({s['family_id'] for s in sources.values() if s['split']==k}) for k in ['train','validation','holdout']},'checks':checks,'snapshot_sha256':hashes,'file_sha256':{f:hashlib.sha256((out/f).read_bytes()).hexdigest() for f in ['sources.jsonl','pairs.jsonl','review_queue.csv']}}
 (out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');return manifest
def main():
 p=argparse.ArgumentParser();p.add_argument('--snapshots',type=pathlib.Path,required=True);p.add_argument('--catalog',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--derivatives',type=pathlib.Path);a=p.parse_args()
 catalog={r['doi']:r for r in map(json.loads,a.catalog.read_text(encoding='utf-8').splitlines())}
 docs,hashes=load_oai(a.snapshots,catalog);sources,pairs,groups=records(docs,json.loads((ROOT/'controls.json').read_text()),json.loads(a.derivatives.read_text()) if a.derivatives else ())
 print(json.dumps(export(a.out,sources,pairs,docs,groups,hashes),ensure_ascii=False,indent=2))
if __name__=='__main__':main()
