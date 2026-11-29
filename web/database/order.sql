alter table public.orders alter column txid set default substr(replace(gen_random_uuid()::text,'-',''),1,25);
alter table public.orders add constraint orders_txid_format check(txid ~ '^[A-Za-z0-9]{1,25}$');
create or replace function public.plagia_open_order(p_report uuid,p_user uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.orders%rowtype;
begin
 if not exists(select 1 from public.reports where id=p_report and user_id=p_user and state='completed') then raise exception 'report unavailable'; end if;
 insert into public.orders(report_id) values(p_report) on conflict(report_id) do nothing;
 select * into o from public.orders where report_id=p_report;
 return jsonb_build_object('id',o.id,'txid',o.txid,'status',o.status,'amount_cents',o.amount_cents);
end $$;
revoke all on function public.plagia_open_order(uuid,uuid) from public,anon,authenticated;
grant execute on function public.plagia_open_order(uuid,uuid) to service_role;