create table public.plagia_report_verifications (
 report_id uuid primary key references public.reports(id) on delete cascade,
 code uuid not null unique default gen_random_uuid(),
 issued_at timestamptz not null default now(),
 revoked_at timestamptz
);
alter table public.plagia_report_verifications enable row level security;
revoke all on public.plagia_report_verifications from public,anon,authenticated;
grant select,insert,update on public.plagia_report_verifications to service_role;
create function public.plagia_issue_verification(p_report uuid,p_user uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare v public.plagia_report_verifications%rowtype;
begin
 if not exists(select 1 from public.reports r join public.orders o on o.report_id=r.id join public.plagia_runtime_settings s on s.singleton where r.id=p_report and r.user_id=p_user and r.state='completed' and (o.status='paid' or (s.payments_enabled and s.receipt_auto_release_enabled and o.status='review' and o.receipt_release_at is not null and exists(select 1 from auth.users u where u.id=p_user and lower(u.email)=lower(s.admin_email) and u.email_confirmed_at is not null)))) then raise exception 'not authorized';end if;
 insert into public.plagia_report_verifications(report_id) values(p_report) on conflict(report_id) do nothing;
 select * into v from public.plagia_report_verifications where report_id=p_report and revoked_at is null;
 if not found then raise exception 'verification revoked';end if;
 return jsonb_build_object('code',v.code,'issued_at',v.issued_at);
end $$;
revoke all on function public.plagia_issue_verification(uuid,uuid) from public,anon,authenticated;
grant execute on function public.plagia_issue_verification(uuid,uuid) to service_role;
create function public.plagia_verify_report(p_code uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('valid',true,'code',v.code,'issued_at',v.issued_at,'analysis_at',r.completed_at,'methodology',r.methodology_version,'similarity',r.metrics->'comparison'->'percent','words',r.metrics->'comparison'->'words','matched',r.metrics->'comparison'->'matched','sources',r.metrics->'comparison'->'sourcesCompared') from public.plagia_report_verifications v join public.reports r on r.id=v.report_id join public.orders o on o.report_id=r.id where v.code=p_code and v.revoked_at is null and r.state='completed' and (o.status='paid' or (o.status='review' and o.receipt_release_at is not null))),'{"valid":false}'::jsonb)
$$;
revoke all on function public.plagia_verify_report(uuid) from public;
grant execute on function public.plagia_verify_report(uuid) to anon,authenticated,service_role;