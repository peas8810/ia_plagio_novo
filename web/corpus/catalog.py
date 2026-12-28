"""Import explicit CC BY/CC0 OAI metadata and abstracts, independently of full text."""
import argparse,json,pathlib
from collect import *
def catalog_records(raw, journal,base,issn):
 if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('unsafe_xml')
 rows=[]
 for rec in E.fromstring(raw).findall('.//'+OAI+'record'):
  h=rec.find(OAI+'header');d=rec.find(OAI+'metadata')
  if h is None or h.get('status')=='deleted' or d is None:continue
  vals=lambda k:[x.text or '' for x in d.findall('.//'+DC+k)]
  doi=next((norm_doi(x) for x in vals('identifier') if norm_doi(x)),None)
  url=next((x for x in vals('identifier') if article_path(x) and U.urlsplit(x).hostname==U.urlsplit(base).hostname),None)
  license=confirmed_license(vals('rights'))
  abstract=list(dict.fromkeys(normalized(x) for x in vals('description') if len(normalized(x))>=200))
  titles=vals('title');authors=vals('creator')
  if not (doi and url and license and issn in vals('source') and abstract and titles and authors):continue
  rows.append(dict(doi=doi,title=normalized(titles[0]),journal=journal,authors=authors,source_url=url,license_url=license,license_evidence='OAI-PMH dc:rights; per-record; abstracts only',abstracts=abstract,oai_record_id=h.findtext(OAI+'identifier'),datestamp=h.findtext(OAI+'datestamp')))
 return rows
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--snapshot-dir');p.add_argument('--from-date',default='2026-12-01');a=p.parse_args()
 rows={}
 for journal,(base,issn) in JOURNALS.items():
  raw=(pathlib.Path(a.snapshot_dir)/f'{journal}.xml').read_bytes() if a.snapshot_dir else fetch(urlparams(base,{'verb':'ListRecords','metadataPrefix':'oai_dc','from':a.from_date}),5_000_000)
  rs=catalog_records(raw,journal,base,issn);print(journal,len(rs));rows.update({r['doi']:r for r in rs})
 pathlib.Path(a.output).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows.values()))
 print('unique',len(rows))
