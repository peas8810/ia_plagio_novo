create table public.ujn_plagia_contacts (
 plagia_user_id uuid primary key,
 email text not null check (length(email)<=254),
 phone_e164 text not null check(phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
 source text not null default 'plagia' check(source='plagia'),
 email_confirmed_at timestamptz not null,
 phone_verified boolean not null default false check(not phone_verified),
 first_seen_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.ujn_plagia_contacts enable row level security;
revoke all on public.ujn_plagia_contacts from public,anon,authenticated;
grant select,insert,update on public.ujn_plagia_contacts to service_role;
create index ujn_plagia_contacts_phone_idx on public.ujn_plagia_contacts(phone_e164);
comment on table public.ujn_plagia_contacts is 'PlagIA operational contacts, not marketing consent. No automatic message sending.';