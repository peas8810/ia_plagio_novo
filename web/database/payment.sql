create or replace function public.confirm_plagia_payment(p_order uuid,p_reference text,p_amount integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare o public.orders%rowtype;
begin
 if p_amount is distinct from 2000 or p_reference is null or length(trim(p_reference))<8 or length(p_reference)>120 then raise exception 'invalid payment'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found then raise exception 'order not found'; end if;
 if o.status='paid' then if o.payment_reference=p_reference then return false; else raise exception 'already paid'; end if; end if;
 if o.status not in ('pending','review') then raise exception 'invalid status'; end if;
 if not exists(select 1 from public.reports where id=o.report_id and state='completed') then raise exception 'report not ready'; end if;
 update public.orders set status='paid',payment_reference=p_reference,paid_at=now() where id=p_order;
 insert into public.payment_events(order_id,event_type,external_reference,details) values(p_order,'confirmed',p_reference,jsonb_build_object('amount_cents',p_amount));
 return true;
end $$;
revoke all on function public.confirm_plagia_payment(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.confirm_plagia_payment(uuid,text,integer) to service_role;
create or replace function public.plagia_download_path(p_report uuid,p_user uuid) returns text language sql stable security invoker set search_path='' as $$
 select e.object_path from public.report_exports e join public.reports r on r.id=e.report_id join public.orders o on o.report_id=r.id where r.id=p_report and r.user_id=p_user and r.state='completed' and o.status='paid'
$$;
revoke all on function public.plagia_download_path(uuid,uuid) from public,anon,authenticated;
grant execute on function public.plagia_download_path(uuid,uuid) to service_role;