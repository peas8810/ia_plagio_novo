create schema if not exists ieia_research;
revoke all on schema ieia_research from public, anon, authenticated, service_role;
create table if not exists ieia_research.historical_samples (
 doi text primary key, pmcid text not null, language text not null check(language in ('pt','en','es')), publication_year integer not null check(publication_year between 1900 and 2019),
 title text not null, attribution jsonb not null, license_url text not null, license_statement text not null, source_url text not null,
 body_text text not null check(length(body_text) between 1000 and 100000), body_sha256 text not null unique,
 profile jsonb not null, label_status text not null default 'historical_human_candidate' check(label_status in ('historical_human_candidate','human_verified')),
 review_status text not null default 'license_machine_checked' check(review_status in ('license_machine_checked','rights_verified')),
 collected_at timestamptz not null default now()
);
alter table ieia_research.historical_samples enable row level security;
revoke all on ieia_research.historical_samples from public,anon,authenticated,service_role;