-- Optional, administrator only: reuse previously licensed PMC OAI research bodies.
-- Journals were not recorded in legacy rows: label unavailable, never infer from DOI.
with eligible as (
 select s.*,regexp_replace(btrim(regexp_replace(s.body_text,'[[:space:]]+',' ','g')),'[[:space:]]+',' ','g') as body,
 (select jsonb_agg(coalesce(nullif(a->>'name',''),nullif(btrim(concat_ws(' ',a->>'given',a->>'family')),''))) from jsonb_array_elements(s.attribution) a) as authors
 from ieia_research.historical_samples s
 where license_url='https://creativecommons.org/licenses/by/4.0/'
 and license_statement ~ 'https?://creativecommons\.org/licenses/by/4\.0/'
 and license_statement !~* 'non-commercial|noncommercial|by-nc|by-nd'
 and body_sha256=encode(sha256(convert_to(body_text,'UTF8')),'hex')
 and pmcid ~ '^PMC[0-9]+$'
), words as (
 select e.doi,w.word,w.pos::integer, sum(length(w.word)+1) over(partition by e.doi order by w.pos)-length(w.word)-1 as start_char
 from eligible e cross join lateral regexp_split_to_table(e.body,' ') with ordinality w(word,pos)
), grouped as (
 select a.doi,((a.pos-1)/145) as ordinal,min(b.start_char)::integer as start_char,max(b.start_char+length(b.word))::integer as end_char
 from words a join words b on a.doi=b.doi and b.pos between a.pos and a.pos+179
 where (a.pos-1)%145=0
 and (a.pos=1 or exists(select 1 from words c where c.doi=a.doi and c.pos=a.pos+35))
 group by a.doi,a.pos
), chunks as (
 select g.doi,jsonb_agg(jsonb_build_object('ordinal',g.ordinal,'start_char',g.start_char,'end_char',g.end_char,
 'text',substring(e.body from g.start_char+1 for g.end_char-g.start_char),
 'sha256',encode(sha256(convert_to(substring(e.body from g.start_char+1 for g.end_char-g.start_char),'UTF8')),'hex')) order by g.ordinal) as chunks
 from grouped g join eligible e using(doi) group by g.doi
)
select e.doi,plagia_corpus.ingest_document(jsonb_build_object(
 'doi',lower(e.doi),'title',e.title,'journal','Não informado no registro histórico PMC','authors',e.authors,
 'year',e.publication_year,'language',coalesce(e.language,'und'),'provider','PMC OAI',
 'source_url','https://pmc.ncbi.nlm.nih.gov/articles/'||e.pmcid||'/','fulltext_url',e.source_url,'license',e.license_url,
 'license_evidence','Legacy PMC OAI JATS license; saved body SHA256: '||e.body_sha256,'raw_sha256',null,
 'scope','jats_body','text',e.body,'content_sha256',encode(sha256(convert_to(e.body,'UTF8')),'hex'),'chunks',c.chunks)) as result
from eligible e join chunks c using(doi)
where jsonb_array_length(e.authors)>0;
