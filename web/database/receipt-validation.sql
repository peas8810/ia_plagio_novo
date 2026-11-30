alter table public.plagia_runtime_settings add column receipt_auto_release_enabled boolean not null default false;
alter table public.orders add column receipt_release_at timestamptz;
alter table public.payment_receipts add column validation jsonb not null default '{}'::jsonb, add column validated_e2e text;
create unique index payment_receipts_validated_e2e_unique on public.payment_receipts(validated_e2e) where validated_e2e is not null;
create function public.plagia_validate_receipt(p_id uuid,p_user uuid,p_status text,p_extracted jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.payment_receipts%rowtype; o public.orders%rowtype; cfg public.plagia_runtime_settings%rowtype; ts timestamptz; e2e text; checks jsonb; ok boolean; released boolean:=false; 
begin
 if p_status not in ('read','unreadable') then raise exception 'invalid status'; end if;
 select * into cfg from public.plagia_runtime_settings where singleton;
 if not exists(select 1 from auth.users u where u.id=p_user and lower(u.email)=lower(cfg.admin_email) and u.email_confirmed_at is not null) then raise exception 'pilot restricted'; end if;
 select rec.* into r from public.payment_receipts rec join public.orders ord on ord.id=rec.order_id join public.reports rep on rep.id=ord.report_id where rec.id=p_id and rep.user_id=p_user for update of rec;
 if not found then raise exception 'not found'; end if;
 if r.status<>'processing' then return r.validation;end if;
 select * into o from public.orders where id=r.order_id for update;
 perform pg_catalog.pg_advisory_xact_lock(83429501);
 e2e:=upper(coalesce(p_extracted->>'transaction_id',''));
 begin
 if coalesce(p_extracted->>'paid_at','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?(Z|[+-][0-9]{2}:[0-9]{2})$' then ts:=(p_extracted->>'paid_at')::timestamptz; end if;
 exception when others then ts:=null;end;
 checks:=jsonb_build_object(
 'readable',p_status='read',
 'amount',coalesce(p_extracted->>'amount_cents'=o.amount_cents::text,false),
 'recipient',coalesce(regexp_replace(p_extracted->>'recipient_cnpj','[^0-9]','','g')='53275018000162',false),
 'completed',coalesce(p_extracted->>'payment_status'='completed',false),
 'time',coalesce(ts>=o.created_at-interval '2 minutes' and ts<=now()+interval '2 minutes',false),
 'transaction_id',e2e ~ '^E[0-9]{20}[A-Z0-9]{11}$',
 'order_txid',coalesce(lower(p_extracted->>'txid')=lower(o.txid),false),
 'unique_transaction',not exists(select 1 from public.payment_receipts x where x.order_id<>o.id and x.validated_e2e=e2e) and not exists(select 1 from public.orders x where x.id<>o.id and upper(x.payment_reference)=e2e),
 'unique_file',not exists(select 1 from public.payment_receipts x where x.order_id<>o.id and x.sha256=r.sha256)
 );
 select bool_and(value='true'::jsonb) into ok from jsonb_each(checks);
 if ok and cfg.payments_enabled and cfg.receipt_auto_release_enabled and o.status in ('pending','review') and o.receipt_release_at is null then
 update public.orders set receipt_release_at=now(),status='review' where id=o.id;
 released:=true;
 end if;
 checks:=jsonb_build_object('checks',checks,'document_consistent',ok,'released',released,'bank_confirmed',false,'mode','document_pilot');
 update public.payment_receipts set status=p_status,extracted=p_extracted,validation=checks,validated_e2e=case when released then e2e else null end where id=r.id;
 return checks;
end $$;
revoke all on function public.plagia_validate_receipt(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.plagia_validate_receipt(uuid,uuid,text,jsonb) to service_role;