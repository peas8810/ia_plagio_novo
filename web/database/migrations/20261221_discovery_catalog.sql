-- Public scientific metadata only. Does not store manuscript text, query, user ID or abstract.
create extension if not exists vector with schema extensions;
create table public.plagia_discovery_catalog (
  doi text primary key check (length(doi) between 3 and 512),
  title text not null check (length(title) between 1 and 500),
  journal text not null check (length(journal)<=500),
  year integer check (year between 1400 and 2100),
  url text not null check (url ~ '^https://(doi\.org/|openalex\.org/|europepmc\.org/|doaj\.org/|explore\.openaire\.eu/|bdtd\.ibict\.br/)'),
  provider text not null check (length(provider)<=180),
  embedding extensions.vector(128) not null,
  lexical tsvector generated always as (to_tsvector('simple'::regconfig, title)) stored,
  refreshed_at timestamptz not null default now()
);
alter table public.plagia_discovery_catalog enable row level security;
revoke all on public.plagia_discovery_catalog from public, anon, authenticated;
grant select,insert,update,delete on public.plagia_discovery_catalog to service_role;
create index plagia_catalog_lexical_idx on public.plagia_discovery_catalog using gin(lexical);
create index plagia_catalog_refresh_idx on public.plagia_discovery_catalog(refreshed_at);
-- Exact vector ranking is intentionally used for the small, hard-capped catalog.
create function public.plagia_catalog_put(p_items jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items)>100 then
    raise exception 'Invalid catalog batch';
  end if;
  perform pg_advisory_xact_lock(172910231);
  insert into public.plagia_discovery_catalog(doi,title,journal,year,url,provider,embedding)
  select x.doi,x.title,x.journal,x.year,x.url,x.provider,x.embedding::extensions.vector(128)
  from jsonb_to_recordset(p_items) as x(doi text,title text,journal text,year integer,url text,provider text,embedding text)
  on conflict(doi) do update set title=excluded.title,journal=excluded.journal,year=excluded.year,url=excluded.url,provider=excluded.provider,embedding=excluded.embedding,refreshed_at=now();
  get diagnostics n=row_count;
  delete from public.plagia_discovery_catalog where refreshed_at<now()-interval '7 days';
  delete from public.plagia_discovery_catalog
    where doi in (select doi from public.plagia_discovery_catalog order by refreshed_at desc,doi offset 1500);
  return n;
end $$;
create function public.plagia_catalog_find(p_query text,p_embedding extensions.vector(128)) returns table(doi text,title text,journal text,year integer,url text,provider text)
language sql stable security invoker set search_path = '' as $$
  with eligible as (
    select c.* from public.plagia_discovery_catalog c
    where c.refreshed_at>=now()-interval '7 days' and length(p_query) between 3 and 180
  ), lexical as (
    select e.doi,row_number() over(order by ts_rank_cd(e.lexical,plainto_tsquery('simple'::regconfig,p_query)) desc,e.doi) r
    from eligible e where e.lexical @@ plainto_tsquery('simple'::regconfig,p_query) order by r limit 30
  ), vector_rank as (
    select e.doi,row_number() over(order by e.embedding operator(extensions.<=>) p_embedding,e.doi) r
    from eligible e where (e.embedding operator(extensions.<=>) p_embedding)<0.65 order by r limit 30
  ), fused as (
    select f.doi,sum(f.score) score from (
      select l.doi,1.0/(60+l.r) score from lexical l
      union all select v.doi,1.0/(60+v.r) from vector_rank v
    ) f group by f.doi
  )
  select c.doi,c.title,c.journal,c.year,c.url,c.provider from fused f join eligible c on c.doi=f.doi order by f.score desc,c.doi limit 12;
$$;
revoke execute on function public.plagia_catalog_put(jsonb) from public,anon,authenticated;
revoke execute on function public.plagia_catalog_find(text,extensions.vector) from public,anon,authenticated;
grant execute on function public.plagia_catalog_put(jsonb) to service_role;
grant execute on function public.plagia_catalog_find(text,extensions.vector) to service_role;
