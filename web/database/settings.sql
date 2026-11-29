create table public.plagia_runtime_settings(
 singleton boolean primary key default true check(singleton),
 payments_enabled boolean not null default false,
 admin_email text,
 updated_at timestamptz not null default now()
);
alter table public.plagia_runtime_settings enable row level security;
revoke all on public.plagia_runtime_settings from anon,authenticated;
grant all on public.plagia_runtime_settings to service_role;
insert into public.plagia_runtime_settings(singleton,payments_enabled) values(true,false);