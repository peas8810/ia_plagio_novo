-- Phase 2: additive, private corpus. No public table or existing function is modified.
create schema plagia_corpus;
revoke all on schema plagia_corpus from public, anon, authenticated, service_role;
grant usage on schema plagia_corpus to service_role;

create table plagia_corpus.contents (
 content_sha256 text primary key check (content_sha256 ~ '^[0-9a-f]{64}$'),
 body text not null check (char_length(body) between 500 and 400000),
 created_at timestamptz not null default now(),
 check (content_sha256 = encode(sha256(convert_to(body,'UTF8')),'hex'))
);
create table plagia_corpus.documents (
 doi text primary key check (doi ~ '^10\.[0-9]{4,9}/[-._;()/:a-z0-9]+$'),
 title text not null check (char_length(title) between 1 and 1500),
 journal text not null check (char_length(journal) between 1 and 500),
 authors jsonb not null check (jsonb_typeof(authors)='array' and jsonb_array_length(authors)>0),
 publication_year integer check (publication_year between 1400 and 2100),
 language text not null check (char_length(language) between 1 and 32),
 provider text not null check (provider in ('UJN/OJS','Europe PMC','PMC OAI')),
 source_url text not null check (source_url like 'https://%'),
 fulltext_url text not null check (fulltext_url like 'https://%'),
 license_url text not null check (license_url in ('https://creativecommons.org/licenses/by/4.0/','https://creativecommons.org/publicdomain/zero/1.0/')),
 license_evidence text not null check (char_length(license_evidence) between 1 and 4000),
 raw_sha256 text check (raw_sha256 ~ '^[0-9a-f]{64}$'),
 scope text not null check (scope in ('pdf_text','pdf_partial','jats_body')),
 check (raw_sha256 is not null or provider='PMC OAI'),
 content_sha256 text not null references plagia_corpus.contents(content_sha256),
 ingested_at timestamptz not null default now()
);
create index corpus_documents_content_idx on plagia_corpus.documents(content_sha256);
create index corpus_documents_provider_journal_idx on plagia_corpus.documents(provider,journal);
create table plagia_corpus.chunks (
 content_sha256 text not null references plagia_corpus.contents(content_sha256),
 ordinal integer not null check (ordinal>=0),
 start_char integer not null check (start_char>=0),
 end_char integer not null check (end_char>start_char),
 passage text not null check (char_length(passage) between 1 and 20000),
 passage_sha256 text not null check (passage_sha256=encode(sha256(convert_to(passage,'UTF8')),'hex')),
 lexical tsvector generated always as (to_tsvector('simple'::regconfig,passage)) stored,
 primary key(content_sha256,ordinal),
 check (end_char-start_char=char_length(passage))
);
create index corpus_chunks_lexical_idx on plagia_corpus.chunks using gin(lexical);

alter table plagia_corpus.documents enable row level security;
alter table plagia_corpus.contents enable row level security;
alter table plagia_corpus.chunks enable row level security;
revoke all on all tables in schema plagia_corpus from public, anon, authenticated, service_role;
grant select on all tables in schema plagia_corpus to service_role;

-- Writes are admin-only, transactional, idempotent. Same DOI with changed content requires review.
create function plagia_corpus.ingest_document(p jsonb) returns text
language plpgsql security invoker set search_path='' as $$
declare
 existing text; h text:=p->>'content_sha256'; b text:=p->>'text';
 ch jsonb; n integer:=0; a integer; z integer; previous_end integer:=0; previous_start integer:=-1;
begin
 if jsonb_typeof(p)<>'object' or jsonb_typeof(p->'chunks')<>'array'
    or jsonb_array_length(p->'chunks') not between 1 and 4000
    or char_length(b) not between 500 and 400000
    or h is distinct from encode(sha256(convert_to(b,'UTF8')),'hex')
 then raise exception 'invalid_document'; end if;
 select d.content_sha256 into existing from plagia_corpus.documents d where d.doi=p->>'doi';
 if found then
   if existing<>h then raise exception 'doi_changed_review_required'; end if;
   return 'already_indexed';
 end if;
 for ch in select value from jsonb_array_elements(p->'chunks') loop
   a:=(ch->>'start_char')::integer; z:=(ch->>'end_char')::integer;
   if a is null or z is null or a<=previous_start or a>previous_end or z<=previous_end
     or z>char_length(b) or (ch->>'ordinal')::integer is distinct from n
     or ch->>'text' is distinct from substring(b from a+1 for z-a)
     or ch->>'sha256' is distinct from encode(sha256(convert_to(ch->>'text','UTF8')),'hex')
   then raise exception 'invalid_chunk'; end if;
   previous_start:=a;previous_end:=z;n:=n+1;
 end loop;
 if previous_end<>char_length(b) then raise exception 'incomplete_chunks'; end if;
 insert into plagia_corpus.contents(content_sha256,body) values(h,b) on conflict do nothing;
 insert into plagia_corpus.chunks(content_sha256,ordinal,start_char,end_char,passage,passage_sha256)
 select h,(c->>'ordinal')::integer,(c->>'start_char')::integer,(c->>'end_char')::integer,c->>'text',c->>'sha256'
 from jsonb_array_elements(p->'chunks') c
 on conflict do nothing;
 insert into plagia_corpus.documents(doi,title,journal,authors,publication_year,language,provider,source_url,fulltext_url,license_url,license_evidence,raw_sha256,scope,content_sha256)
 values(p->>'doi',p->>'title',p->>'journal',p->'authors',(p->>'year')::integer,p->>'language',p->>'provider',p->>'source_url',p->>'fulltext_url',p->>'license',p->>'license_evidence',p->>'raw_sha256',p->>'scope',h)
 on conflict(doi) do nothing;
 select d.content_sha256 into existing from plagia_corpus.documents d where d.doi=p->>'doi';
 if existing<>h then raise exception 'doi_changed_review_required'; end if;
 return 'indexed';
end $$;
revoke all on function plagia_corpus.ingest_document(jsonb) from public, anon, authenticated, service_role;

-- Internal retrieval, not a plagiarism score. Dedup content before returning candidate chunk.
create function plagia_corpus.search_chunks(q text, max_results integer default 20)
returns table(doi text,title text,journal text,source_url text,license_url text,scope text,ordinal integer,start_char integer,end_char integer,passage text,rank real)
language sql stable security invoker set search_path='' as $$
 with query as (
  select websearch_to_tsquery('simple'::regconfig,q) as ts
  where length(q) between 3 and 180 and max_results between 1 and 50
 ), candidates as (
  select c.*,ts_rank_cd(c.lexical,query.ts) as score
  from plagia_corpus.chunks c cross join query
  where c.lexical @@ query.ts
  order by score desc,c.content_sha256,c.ordinal limit least(greatest(coalesce(max_results,0),0),50)
 )
 select d.doi,d.title,d.journal,d.source_url,d.license_url,d.scope,c.ordinal,c.start_char,c.end_char,c.passage,c.score
 from candidates c
 cross join lateral (select x.* from plagia_corpus.documents x where x.content_sha256=c.content_sha256 order by (x.provider='UJN/OJS') desc,x.doi limit 1) d
 order by c.score desc,c.content_sha256,c.ordinal
$$;
revoke all on function plagia_corpus.search_chunks(text,integer) from public, anon, authenticated, service_role;
grant execute on function plagia_corpus.search_chunks(text,integer) to service_role;

-- Separate catalog: abstracts are NOT represented as full-text documents.
create table plagia_corpus.catalog (
 doi text primary key check (doi ~ '^10\.[0-9]{4,9}/[-._;()/:a-z0-9]+$'),
 title text not null check (length(title) between 1 and 1500),
 journal text not null,
 authors jsonb not null check (jsonb_typeof(authors)='array' and jsonb_array_length(authors)>0),
 source_url text not null check (source_url like 'https://%'),
 license_url text not null check (license_url in ('https://creativecommons.org/licenses/by/4.0/','https://creativecommons.org/publicdomain/zero/1.0/')),
 license_evidence text not null,
 abstracts jsonb not null check (jsonb_typeof(abstracts)='array' and jsonb_array_length(abstracts)>0),
 oai_record_id text not null,
 datestamp text not null,
 collected_at timestamptz not null default now()
);
alter table plagia_corpus.catalog enable row level security;
revoke all on plagia_corpus.catalog from public,anon,authenticated,service_role;
grant select on plagia_corpus.catalog to service_role;
create index corpus_catalog_journal_idx on plagia_corpus.catalog(journal);
