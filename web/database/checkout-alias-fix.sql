CREATE OR REPLACE FUNCTION public.plagia_open_order(p_report uuid, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype;
begin
 if not exists(select 1 from public.plagia_runtime_settings s cross join auth.users u where s.singleton and s.payments_enabled and (s.public_checkout_enabled or lower(u.email)=lower(s.admin_email)) and u.id=p_user and u.email_confirmed_at is not null) then raise exception 'checkout unavailable'; end if;
 if not exists(select 1 from public.reports where id=p_report and user_id=p_user and state='completed') then raise exception 'report unavailable'; end if;
 perform pg_catalog.pg_advisory_xact_lock(hashtext(p_user::text),731);
 if not exists(select 1 from public.orders where report_id=p_report) and not exists(select 1 from auth.users u join public.plagia_runtime_settings s on lower(u.email)=lower(s.admin_email) where u.id=p_user) and (select count(*) from public.orders ord join public.reports r on r.id=ord.report_id where r.user_id=p_user and ord.created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=3 then raise exception 'daily order limit';end if;
 insert into public.orders(report_id) values(p_report) on conflict(report_id) do nothing;
 select * into o from public.orders where report_id=p_report;
 return jsonb_build_object('id',o.id,'txid',o.txid,'status',o.status,'amount_cents',o.amount_cents);
end $function$;

