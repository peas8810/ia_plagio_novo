CREATE OR REPLACE FUNCTION public.plagia_management_page(p_actor uuid, p_offset integer, p_search text, p_filter text, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare totals jsonb; rows jsonb; n bigint; needle text; begin
 if not public.plagia_general_admin(p_actor) then raise exception 'admin denied'; end if;
 if p_limit is null or p_limit not in (10,25,50,100) or p_offset is null or p_offset<0 or p_offset>1000000 or p_search is null or length(p_search)>150 or p_filter not in ('all','issued','paid','pending','no_order') then raise exception 'invalid filter'; end if;
 needle:=lower(trim(p_search));
 select jsonb_build_object(
 'users',(select count(*) from auth.users where not coalesce(is_anonymous,false)),
 'confirmed',(select count(*) from auth.users where email_confirmed_at is not null and not coalesce(is_anonymous,false)),
 'reports',(select count(*) from public.reports),
 'issued',(select count(*) from public.plagia_report_verifications where revoked_at is null),
 'paid',(select count(*) from public.orders where status='paid'),
 'pending',(select count(*) from public.orders where status='pending' or (status='review' and receipt_release_at is null)),
 'document_approved',(select count(*) from public.orders where status='review' and receipt_release_at is not null),
 'document_approved_cents',(select coalesce(sum(amount_cents),0) from public.orders where status='review' and receipt_release_at is not null),
 'document_approved_month_cents',(select coalesce(sum(amount_cents),0) from public.orders where status='review' and receipt_release_at>=date_trunc('month',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
 'pending_cents',(select coalesce(sum(amount_cents),0) from public.orders where status='pending' or (status='review' and receipt_release_at is null)),
 'paid_cents',(select coalesce(sum(amount_cents),0) from public.orders where status='paid' and paid_at is not null),
 'paid_month_cents',(select coalesce(sum(amount_cents),0) from public.orders where status='paid' and paid_at>=date_trunc('month',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
 'receipt_review',(select count(*) from public.orders where status='review'),
 'ai_today',(select coalesce(sum(requests),0) from public.plagia_ai_usage where day=(now() at time zone 'UTC')::date),
 'payments_enabled',s.payments_enabled,'public_checkout_enabled',s.public_checkout_enabled
 ) into totals from public.plagia_runtime_settings s where singleton;
 with filtered as (
 select r.id,r.filename,r.created_at,r.completed_at,r.state,r.methodology_version,u.email,
 case when u.raw_user_meta_data->>'plagia_whatsapp' ~ '^\+[1-9][0-9]{7,14}$' then u.raw_user_meta_data->>'plagia_whatsapp' end as whatsapp,
 r.metrics->'comparison'->'percent' as similarity,
 o.id as order_id,o.status as payment_status,o.amount_cents,o.paid_at,o.receipt_release_at,o.txid,
 v.code as verification_code,v.issued_at,v.revoked_at,
 pr.status as receipt_status,pr.validation->>'automatic_disposition' as receipt_disposition,case when pr.validation->>'document_consistent' in ('true','false') then (pr.validation->>'document_consistent')::boolean end as receipt_consistent,e.created_at as pdf_generated_at
 from public.reports r left join auth.users u on u.id=r.user_id left join public.orders o on o.report_id=r.id left join public.plagia_report_verifications v on v.report_id=r.id
 left join lateral (select status,validation from public.payment_receipts where order_id=o.id order by created_at desc,id desc limit 1) pr on true
 left join public.report_exports e on e.report_id=r.id
 where (needle='' or strpos(lower(coalesce(u.email,'')),needle)>0 or strpos(lower(r.filename),needle)>0 or strpos(coalesce(u.raw_user_meta_data->>'plagia_whatsapp',''),needle)>0 or strpos(r.id::text,needle)>0 or strpos(coalesce(o.txid,''),needle)>0)
 and (p_filter='all' or (p_filter='issued' and v.issued_at is not null and v.revoked_at is null) or (p_filter='paid' and o.status='paid') or (p_filter='pending' and (o.status='pending' or (o.status='review' and o.receipt_release_at is null))) or (p_filter='no_order' and o.id is null))
 ), page as (select * from filtered order by created_at desc,id desc limit p_limit offset p_offset)
 select (select count(*) from filtered),coalesce((select jsonb_agg(to_jsonb(page) order by created_at desc,id desc) from page),'[]'::jsonb) into n,rows;
 return jsonb_build_object('summary',totals,'total',n,'offset',p_offset,'limit',p_limit,'reports',rows,'as_of',clock_timestamp());
end $function$
;
