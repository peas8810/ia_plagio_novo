create table public.reports (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 filename text not null,
 document_sha256 text not null check(document_sha256 ~ '^[a-f0-9]{64}$'),
 state text not null default 'queued' check(state in ('queued','running','completed','failed')),
 methodology_version text not null default '3.0',
 metrics jsonb not null default '{}',
 evidence jsonb not null default '[]',
 opinion text,
 created_at timestamptz not null default now(),
 completed_at timestamptz
);
create table public.orders (
 id uuid primary key default gen_random_uuid(),
 report_id uuid not null unique references public.reports(id) on delete cascade,
 amount_cents integer not null default 2000 check(amount_cents=2000),
 status text not null default 'pending' check(status in ('pending','review','paid','cancelled','refunded')),
 txid text not null unique default replace(gen_random_uuid()::text,'-',''),
 payment_reference text unique,
 created_at timestamptz not null default now(),
 paid_at timestamptz,
 check(status <> 'paid' or (paid_at is not null and payment_reference is not null))
);
create table public.report_exports (
 report_id uuid primary key references public.reports(id) on delete cascade,
 object_path text not null unique,
 pdf_sha256 text not null check(pdf_sha256 ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now()
);
create table public.payment_events (
 id bigint generated always as identity primary key,
 order_id uuid not null references public.orders(id),
 event_type text not null,
 external_reference text,
 created_at timestamptz not null default now(),
 details jsonb not null default '{}'
);
create index reports_user_idx on public.reports(user_id,created_at desc);
create index orders_status_idx on public.orders(status,created_at);
create index payment_events_order_idx on public.payment_events(order_id);
alter table public.reports enable row level security;
alter table public.orders enable row level security;
alter table public.report_exports enable row level security;
alter table public.payment_events enable row level security;
revoke all on public.reports,public.orders,public.report_exports,public.payment_events from anon,authenticated;
grant select on public.reports,public.orders to authenticated;
grant all on public.reports,public.orders,public.report_exports,public.payment_events to service_role;
grant usage,select on sequence public.payment_events_id_seq to service_role;
create policy report_owner_read on public.reports for select to authenticated using(user_id=(select auth.uid()));
create policy order_owner_read on public.orders for select to authenticated using(exists(select 1 from public.reports r where r.id=report_id and r.user_id=(select auth.uid())));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('plagia-reports','plagia-reports',false,20971520,array['application/pdf']);
