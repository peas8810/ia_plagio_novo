#!/usr/bin/env python3
"""Bounded public-document collector. No customer uploads. Output JSONL is private.
Requires Python 3.11+ and pdftotext/pdfinfo for OJS. Only explicit CC BY 4.0/CC0 accepted.
"""
import argparse, concurrent.futures, hashlib, html.parser, json, pathlib, re, subprocess
import tempfile, time, unicodedata, urllib.parse as U, urllib.request as R
import xml.etree.ElementTree as E

CCBY='https://creativecommons.org/licenses/by/4.0/'
CC0='https://creativecommons.org/publicdomain/zero/1.0/'
JOURNALS={
 'REMUNOM':('https://remunom.ojsbr.com/multidisciplinar/oai','2178-6925'),
 'RSV':('https://rsv.ojsbr.com/rsv/oai','2674-8584'),
 'RJNM':('https://jrnm.ojsbr.com/juridica/oai','2675-4312'),
 'JIRRS':('https://jirrs.org.uk/index.php/jirrs/oai','3086-3600'),
}
HOSTS={U.urlsplit(v[0]).hostname for v in JOURNALS.values()}|{'www.ebi.ac.uk','www.jirrs.org.uk'}
DC='{http://purl.org/dc/elements/1.1/}'
OAI='{http://www.openarchives.org/OAI/2.0/}'
XLINK='{http://www.w3.org/1999/xlink}href'
RESTRICT=re.compile(r'non[\s-]*commercial|non[\s-]*deriv|by-(?:nc|nd|sa)|não comercial|no comercial|sem fins comerciais',re.I)
DOI=re.compile(r'^10\.\d{4,9}/[-._;()/:a-z0-9]+$',re.I)
class NoRedirect(R.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
def sha(text):return hashlib.sha256(text.encode('utf-8')).hexdigest()
def allowed_url(url):
 p=U.urlsplit(url)
 return p.scheme=='https' and p.hostname in HOSTS and not (p.username or p.password or p.port or p.fragment)
def fetch(url,max_bytes=8_000_000, pdf_article=None):
 if not allowed_url(url):raise ValueError('host_not_allowed')
 req=R.Request(url,headers={'User-Agent':'PlagIA-Corpus/2.0 (contact: contato@ujn.ojsbr.com)','Accept':'*/*'})
 # Manual redirect restricted to the same authorized host. No arbitrary publisher links.
 opener=R.build_opener(NoRedirect()); original=U.urlsplit(url).hostname
 for _ in range(3):
  try:
   with opener.open(req,timeout=20) as res:
    data=res.read(max_bytes+1)
    if len(data)>max_bytes:raise ValueError('response_too_large')
    return data
  except R.HTTPError as exc:
   if exc.code not in (301,302,303,307,308):raise
   target=U.urljoin(req.full_url,exc.headers.get('Location',''))
   tp=U.urlsplit(target)
   # UJN OJS uses a signed R2 object URL for the verified article PDF.
   r2=bool(pdf_article and original in {U.urlsplit(v[0]).hostname for v in JOURNALS.values()} and tp.scheme=='https' and tp.hostname=='a44eaf18ee36d2d76eb549619148446b.r2.cloudflarestorage.com' and not (tp.username or tp.password or tp.port or tp.fragment) and re.fullmatch(r'/ojsbr-files-ujn/journals/\d+/articles/'+re.escape(pdf_article)+r'/[A-Za-z0-9._-]+\.pdf',tp.path))
   if not r2 and (not allowed_url(target) or tp.hostname!=original):raise ValueError('redirect_not_allowed')
   req=R.Request(target,headers=dict(req.header_items()))
 raise ValueError('too_many_redirects')
def urlparams(base,params):return base+'?'+U.urlencode(params)
def norm_doi(value):
 value=re.sub(r'^https?://(?:dx\.)?doi\.org/','',str(value or '').strip(),flags=re.I).lower()
 return value if DOI.fullmatch(value) else ''
def license_url(value):
 v=str(value or '').strip().lower().replace('http://','https://',1).rstrip('/')+'/'
 return v if v in {CCBY,CC0} else None
def confirmed_license(values):
 values=[str(v) for v in values if v]
 if any(RESTRICT.search(v) or re.search(r'creativecommons\.org/licenses/by-',v,re.I) for v in values):return None
 valid={license_url(v) for v in values if license_url(v)}
 return next(iter(valid)) if len(valid)==1 else None
def normalized(text):
 text=unicodedata.normalize('NFC',text).replace('\x00','')
 return re.sub(r'\s+',' ',text).strip()
def chunks(text,window=180,overlap=35):
 words=list(re.finditer(r'\S+',text)); out=[]
 for i in range(0,len(words),window-overlap):
  a=words[i].start();b=words[min(i+window,len(words))-1].end()
  out.append({'ordinal':len(out),'start_char':a,'end_char':b,'text':text[a:b],'sha256':sha(text[a:b])})
  if i+window>=len(words):break
 return out
def make_record(*,doi,title,journal,authors,year,language,provider,source_url,fulltext_url,license,license_evidence,text,scope,raw):
 text=normalized(text);doi=norm_doi(doi)
 if not doi or not title or not journal or not authors or not license_url(license):raise ValueError('incomplete_metadata')
 if len(text.split())<150 or len(text)>400_000:raise ValueError('text_length')
 if scope not in ('pdf_text','jats_body','pdf_partial'):raise ValueError('scope')
 return dict(doi=doi,title=normalized(title),journal=normalized(journal),authors=[normalized(x) for x in authors if x.strip()],year=year,language=language or 'und',provider=provider,source_url=source_url,fulltext_url=fulltext_url,license=license_url(license),license_evidence=license_evidence,content_sha256=sha(text),raw_sha256=hashlib.sha256(raw).hexdigest(),scope=scope,text=text,chunks=chunks(text))
class Meta(html.parser.HTMLParser):
 def __init__(self):super().__init__();self.data={}
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='meta' and a.get('name') and a.get('content'):self.data.setdefault(a['name'].lower(),[]).append(a['content'])
 def first(self,key):return (self.data.get(key) or [''])[0]
def article_path(url):
 p=U.urlsplit(url)
 m=re.search(r'/article/(?:view|download)/(\d+)(?:/\d+)*/*$',p.path)
 return (p.hostname,m.group(1)) if allowed_url(url) and m and not p.query else None
def pdf_text(raw):
 if not raw.startswith(b'%PDF-'):raise ValueError('not_pdf')
 with tempfile.TemporaryDirectory() as tmp:
  f=pathlib.Path(tmp)/'input.pdf';f.write_bytes(raw)
  p=subprocess.run(['pdfinfo',str(f)],capture_output=True,text=True,timeout=20,check=True)
  num=int(re.search(r'^Pages:\s+(\d+)',p.stdout,re.M).group(1))
  if not 1<=num<=70:raise ValueError('page_limit')
  out=subprocess.run(['pdftotext','-enc','UTF-8',str(f),'-'],capture_output=True,timeout=30,check=True).stdout.decode('utf-8','replace')
  pages=out.split('\f');nonempty=sum(len(x.split())>=15 for x in pages[:num])
  return out,'pdf_text' if nonempty==num else 'pdf_partial'
def ojs_article(url,provider,expected_doi='',expected_license=None):
 if not article_path(url):raise ValueError('article_url')
 meta=Meta();meta.feed(fetch(url,1_500_000).decode('utf-8','replace'))
 doi=norm_doi(meta.first('citation_doi'));license=confirmed_license(meta.data.get('dc.rights',[]))
 if not doi or expected_doi and doi!=expected_doi or not license or expected_license and license!=expected_license:raise ValueError('identity_or_license')
 pdf=U.urljoin(url,meta.first('citation_pdf_url'))
 if article_path(pdf)!=article_path(url):raise ValueError('pdf_identity')
 raw=fetch(pdf,pdf_article=article_path(url)[1]);text,scope=pdf_text(raw)
 year=re.search(r'\d{4}',meta.first('citation_date') or meta.first('citation_publication_date'))
 lang=meta.first('dc.language') or meta.first('citation_language') or 'und'
 return make_record(doi=doi,title=meta.first('citation_title'),journal=provider,authors=meta.data.get('citation_author',[]),year=int(year.group()) if year else None,language=lang,provider='UJN/OJS',source_url=url,fulltext_url=pdf,license=license,license_evidence='article DC.Rights; OAI rights matched' if expected_license else 'article DC.Rights',text=text,scope=scope,raw=raw)
def oai_candidates(raw,issn,base):
 if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('unsafe_xml')
 root=E.fromstring(raw);out=[]
 for rec in root.findall('.//'+OAI+'record'):
  if rec.find(OAI+'header') is not None and rec.find(OAI+'header').get('status')=='deleted':continue
  d=rec.find(OAI+'metadata')
  if d is None:continue
  vals=lambda k:[x.text or '' for x in d.findall('.//'+DC+k)]
  ids=vals('identifier');doi=next((norm_doi(x) for x in ids if norm_doi(x)),None)
  link=next((x for x in ids if article_path(x) and U.urlsplit(x).hostname==U.urlsplit(base).hostname),None)
  license=confirmed_license(vals('rights'))
  if doi and link and license and issn in vals('source'):out.append((max(vals('date') or ['']),link,doi,license))
 return sorted(out,reverse=True)
def tag(e):return e.tag.rsplit('}',1)[-1]
def jats_article(raw,candidate):
 if b'<!ENTITY' in raw.upper():raise ValueError('unsafe_xml')
 root=E.fromstring(raw);front=next((x for x in root if tag(x)=='front'),None);body=next((x for x in root if tag(x)=='body'),None)
 if front is None or body is None:raise ValueError('missing_body')
 licenses=[e for e in front.iter() if tag(e)=='license'];values=[]
 for e in licenses:
  values.extend([x.get(XLINK,'') for x in e.iter()]);values.extend(re.findall(r'https?://creativecommons\.org/[^\s"<>]+',' '.join(e.itertext())))
  if RESTRICT.search(' '.join(e.itertext())):raise ValueError('restricted_license')
 license=confirmed_license(values)
 doi=next((norm_doi(e.text) for e in front.iter() if tag(e)=='article-id' and e.get('pub-id-type')=='doi'),None)
 if not license or doi!=norm_doi(candidate.get('doi')):raise ValueError('identity_or_license')
 exclude={'fig','table-wrap','ref-list','supplementary-material','boxed-text'}
 para=[]
 def walk(node):
  if tag(node) in exclude:return
  if tag(node) in ('p','title'):
   para.append(''.join(node.itertext()));return
  for x in node:walk(x)
 walk(body)
 title=next((''.join(e.itertext()) for e in front.iter() if tag(e)=='article-title'),'')
 journal=next((''.join(e.itertext()) for e in front.iter() if tag(e)=='journal-title'),'')
 authors=[]
 for e in front.iter():
  if tag(e)=='contrib' and e.get('contrib-type')=='author':
   name=' '.join(''.join(x.itertext()) for x in e.iter() if tag(x) in ('given-names','surname','collab')).strip()
   if name:authors.append(name)
 pmcid=candidate['pmcid'];url='https://www.ebi.ac.uk/europepmc/webservices/rest/'+pmcid+'/fullTextXML'
 return make_record(doi=doi,title=title,journal=journal,authors=authors,year=int(candidate['pubYear']) if str(candidate.get('pubYear','')).isdigit() else None,language=root.get('{http://www.w3.org/XML/1998/namespace}lang','und'),provider='Europe PMC',source_url='https://europepmc.org/articles/'+pmcid,fulltext_url=url,license=license,license_evidence='article JATS front/license',text=' '.join(para),scope='jats_body',raw=raw)
def collect_ujn(name,limit,from_date):
 base,issn=JOURNALS[name];rows=[];errors=[]
 try:
  raw=fetch(urlparams(base,{'verb':'ListRecords','metadataPrefix':'oai_dc','from':from_date}),5_000_000)
  candidates=oai_candidates(raw,issn,base)
  # Include the known test article without a fabricated DOI: verify its page metadata.
  if name=='REMUNOM':candidates.insert(0,('', 'https://remunom.ojsbr.com/multidisciplinar/en/article/view/8782','',None))
  seen=set()
  for _,url,doi,license in candidates[:limit*2]:
   if len(rows)>=limit:break
   if url in seen:continue
   seen.add(url)
   try:
    row=ojs_article(url,name,doi,license)
    if not any(r['doi']==row['doi'] for r in rows):rows.append(row)
   except Exception as e:
    errors.append({'source':name,'url':url,'error':str(e)[:150]})
    if isinstance(e,R.HTTPError) and e.code in (429,503):break
   time.sleep(.7)
 except Exception as e:errors.append({'source':name,'error':str(e)[:150]})
 return rows,errors
def collect_pmc(limit):
 rows=[];errors=[]
 try:
  raw=fetch(urlparams('https://www.ebi.ac.uk/europepmc/webservices/rest/search',{'query':'OPEN_ACCESS:Y LICENSE:CC-BY HAS_FT:Y','format':'json','pageSize':min(100,limit*3),'resultType':'core'}),4_000_000)
  for x in json.loads(raw)['resultList']['result']:
   if len(rows)>=limit:break
   pmcid=x.get('pmcid','')
   if not re.fullmatch(r'PMC\d+',pmcid) or not norm_doi(x.get('doi')):continue
   try:rows.append(jats_article(fetch('https://www.ebi.ac.uk/europepmc/webservices/rest/'+pmcid+'/fullTextXML',4_000_000),x))
   except Exception as e:
    errors.append({'source':'Europe PMC','id':pmcid,'error':str(e)[:150]})
    if isinstance(e,R.HTTPError) and e.code in (429,503):break
   time.sleep(.7)
 except Exception as e:errors.append({'source':'Europe PMC','error':str(e)[:150]})
 return rows,errors
def main():
 p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--per-journal',type=int,default=5);p.add_argument('--pmc',type=int,default=5);p.add_argument('--from-date',default='2026-12-01');a=p.parse_args()
 if not 0<=a.per_journal<=100 or not 0<=a.pmc<=100: p.error('bounded pilot: 0-100 per source')
 tasks={};results=[];errors=[]
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
  if a.per_journal:
   for name in JOURNALS:tasks[pool.submit(collect_ujn,name,a.per_journal,a.from_date)]=name
  if a.pmc:tasks[pool.submit(collect_pmc,a.pmc)]='Europe PMC'
  for f in concurrent.futures.as_completed(tasks):
   rows,issues=f.result();results.extend(rows);errors.extend(issues);print(tasks[f],len(rows),'accepted',len(issues),'rejected',flush=True)
 records={r['doi']:r for r in results}
 path=pathlib.Path(a.output);path.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in records.values()),encoding='utf-8')
 path.with_suffix('.errors.json').write_text(json.dumps(errors,ensure_ascii=False,indent=2),encoding='utf-8')
 print('unique articles:',len(records),'chunks:',sum(len(r['chunks']) for r in records.values()),flush=True)
if __name__=='__main__':main()
