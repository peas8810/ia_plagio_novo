alter table public.orders add column terms_version text, add column terms_accepted_at timestamptz;
alter table public.orders add constraint plagia_order_terms_pair check ((terms_version is null)=(terms_accepted_at is null));
create function public.plagia_open_order_with_terms(p_report uuid,p_user uuid,p_accepted boolean,p_version text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare existing uuid; result jsonb; accepted boolean;
begin
 if not exists(select 1 from public.reports where id=p_report and user_id=p_user and state='completed') then raise exception 'report unavailable';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_report::text),734);
 select id into existing from public.orders where report_id=p_report;
 accepted:=coalesce(p_accepted,false) and coalesce(p_version='2026-11-30-v1',false);
 if existing is null and not accepted then raise exception 'terms_required';end if;
 result:=public.plagia_open_order(p_report,p_user);
 if accepted then
 update public.orders set terms_version='2026-11-30-v1',terms_accepted_at=now() where id=(result->>'id')::uuid and terms_version is null;
 end if;
 return result;
end $$;
revoke all on function public.plagia_open_order_with_terms(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.plagia_open_order_with_terms(uuid,uuid,boolean,text) to service_role;