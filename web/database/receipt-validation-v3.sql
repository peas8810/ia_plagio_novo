create or replace function public.plagia_validate_receipt(p_id uuid,p_user uuid,p_status text,p_extracted jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.payment_receipts%rowtype; o public.orders%rowtype; cfg public.plagia_runtime_settings%rowtype; ts timestamptz; e2e text; checks jsonb; ok boolean; mask text; name_ok boolean; bank_ok boolean; full_ok boolean; mask_ok boolean; e2e_time_ok boolean; txid_ok boolean; supplied_txid text; released boolean:=false; 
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
 mask:=regexp_replace(coalesce(p_extracted->>'recipient_cnpj',''),'[./[:space:]-]','','g');
 full_ok:=mask='53275018000162';
 mask_ok:=length(mask)=14 and mask ~ '^[0-9*]{14}$' and length(replace(mask,'*',''))>=8 and not exists(select 1 from generate_series(1,14) n where substr(mask,n,1)<>'*' and substr(mask,n,1)<>substr('53275018000162',n,1));
 name_ok:=upper(regexp_replace(trim(coalesce(p_extracted->>'recipient_name','')),'[[:space:]]+',' ','g'))='EDITORA UJN';
 bank_ok:=upper(regexp_replace(coalesce(p_extracted->>'recipient_bank',''),'[^A-Za-z0-9]','','g')) in ('NUPAGAMENTOSSA','NUPAGAMENTOS');
 e2e_time_ok:=coalesce(ts is not null and exists(select 1 from generate_series(-5,5) n where substr(e2e,10,12)=to_char((ts+n*interval '1 minute') at time zone 'UTC','YYYYMMDDHH24MI')),false);
 supplied_txid:=nullif(trim(coalesce(p_extracted->>'txid','')),'');
 txid_ok:=case when supplied_txid is not null then supplied_txid=o.txid else (name_ok and bank_ok and (full_ok or mask_ok) and e2e_time_ok and coalesce(ts>=o.created_at and ts<=o.created_at+interval '24 hours',false)) end;
 checks:=jsonb_build_object(
 'readable',p_status='read',
 'amount',coalesce(p_extracted->>'amount_cents'=o.amount_cents::text,false),
 'recipient',full_ok or (mask_ok and name_ok and bank_ok),
 'completed',coalesce(p_extracted->>'payment_status'='completed',false),
 'time',coalesce(ts>=o.created_at-interval '2 minutes' and ts<=now()+interval '2 minutes',false),
 'transaction_id',e2e ~ '^E[0-9]{20}[A-Z0-9]{11}$',
 'order_txid',txid_ok,
 'unique_transaction',not exists(select 1 from public.payment_receipts x where x.order_id<>o.id and x.validated_e2e=e2e) and not exists(select 1 from public.orders x where x.id<>o.id and upper(x.payment_reference)=e2e),
 'unique_file',not exists(
 select 1 from public.payment_receipts x
 join public.orders other_order on other_order.id=x.order_id
 join public.reports other_report on other_report.id=other_order.report_id
 where x.order_id<>o.id and x.sha256=r.sha256
 and not (
   supplied_txid is not null and supplied_txid=o.txid
   and other_report.user_id=p_user
   and other_order.status in ('pending','review')
   and other_order.receipt_release_at is null
   and x.validated_e2e is null
   and not coalesce((x.validation->>'released')::boolean,false)
   and x.status='read'
   and x.extracted->>'txid'=supplied_txid
   and other_order.txid<>supplied_txid
   and upper(coalesce(x.extracted->>'transaction_id',''))=e2e
 )
 )
 );
 select bool_and(value='true'::jsonb) into ok from jsonb_each(checks);
 if ok and cfg.payments_enabled and cfg.receipt_auto_release_enabled and o.status in ('pending','review') and o.receipt_release_at is null then
 update public.orders set receipt_release_at=now(),status='review' where id=o.id;
 released:=true;
 end if;
 checks:=jsonb_build_object('checks',checks,'document_consistent',ok,'released',released,'bank_confirmed',false,'mode','document_pilot','version',3,'recipient_match',case when full_ok then 'full' when mask_ok and name_ok and bank_ok then 'masked_with_name_bank' else 'unmatched' end,'order_match',case when supplied_txid is not null then 'txid' else 'time_e2e_name_bank' end);
 update public.payment_receipts set status=p_status,extracted=p_extracted,validation=checks,validated_e2e=case when released then e2e else null end where id=r.id;
 return checks;
end $$;
revoke all on function public.plagia_validate_receipt(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.plagia_validate_receipt(uuid,uuid,text,jsonb) to service_role;
create or replace function public.plagia_receipt_submit(p_report uuid,p_user uuid,p_sha text,p_mime text,p_file text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.orders%rowtype; r public.payment_receipts%rowtype;
begin
 select ord.* into o from public.orders ord join public.reports rep on rep.id=ord.report_id where ord.report_id=p_report and rep.user_id=p_user and rep.state='completed' for update of ord;
 if not found or o.status not in ('pending','review') then raise exception 'receipt_order_unavailable'; end if;
 select * into r from public.payment_receipts where order_id=o.id and sha256=p_sha;
 if found then
 if r.status in ('read','unreadable') and coalesce(r.validation->>'version','1') in ('1','2') and not coalesce((r.validation->>'released')::boolean,false) then
 update public.payment_receipts set status='processing' where id=r.id;
 return jsonb_build_object('id',r.id,'status','processing','new',true);
 end if;
 return jsonb_build_object('id',r.id,'status',r.status,'new',false); end if;
 if (select count(*) from public.payment_receipts where order_id=o.id)>=3 then raise exception 'receipt_limit'; end if;
 insert into public.payment_receipts(order_id,sha256,mime,file_base64) values(o.id,p_sha,p_mime,p_file) returning * into r;
 update public.orders set status='review' where id=o.id;
 return jsonb_build_object('id',r.id,'status',r.status,'new',true);
end $$;
revoke all on function public.plagia_receipt_submit(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.plagia_receipt_submit(uuid,uuid,text,text,text) to service_role;