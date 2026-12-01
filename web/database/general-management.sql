create table if not exists public.plagia_admin_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null,
 action text not null,
 target_id uuid,
 created_at timestamptz not null default now()
);
alter table public.plagia_admin_audit enable row level security;
revoke all on public.plagia_admin_audit from public,anon,authenticated;
grant select,insert on public.plagia_admin_audit to service_role;
grant usage,select on sequence public.plagia_admin_audit_id_seq to service_role;
create or replace function public.plagia_general_admin(p_actor uuid) returns boolean language sql stable security invoker set search_path='' as $$
select exists(select 1 from auth.users u cross join public.plagia_runtime_settings s where s.singleton and u.id=p_actor and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and lower(u.email)=lower(s.registry_admin_email));
$$;
create or replace function public.plagia_management(p_actor uuid,p_offset integer default 0,p_search text default '',p_filter text default 'all') returns jsonb language plpgsql security invoker set search_path='' as $$
declare totals jsonb; rows jsonb; n bigint; needle text; begin
 if not public.plagia_general_admin(p_actor) then raise exception 'admin denied'; end if;
 if p_offset is null or p_offset<0 or p_offset>1000000 or p_search is null or length(p_search)>150 or p_filter not in ('all','issued','paid','pending','no_order') then raise exception 'invalid filter'; end if;
 needle:=lower(trim(p_search));
 select jsonb_build_object(
 'users',(select count(*) from auth.users where not coalesce(is_anonymous,false)),
 'confirmed',(select count(*) from auth.users where email_confirmed_at is not null and not coalesce(is_anonymous,false)),
 'reports',(select count(*) from public.reports),
 'issued',(select count(*) from public.plagia_report_verifications where revoked_at is null),
 'paid',(select count(*) from public.orders where status='paid'),
 'pending',(select count(*) from public.orders where status in ('pending','review')),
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
 v.code as verification_code,v.issued_at,v.revoked_at
 from public.reports r left join auth.users u on u.id=r.user_id left join public.orders o on o.report_id=r.id left join public.plagia_report_verifications v on v.report_id=r.id
 where (needle='' or strpos(lower(coalesce(u.email,'')),needle)>0 or strpos(lower(r.filename),needle)>0 or strpos(coalesce(u.raw_user_meta_data->>'plagia_whatsapp',''),needle)>0 or strpos(r.id::text,needle)>0 or strpos(coalesce(o.txid,''),needle)>0)
 and (p_filter='all' or (p_filter='issued' and v.issued_at is not null and v.revoked_at is null) or (p_filter='paid' and o.status='paid') or (p_filter='pending' and o.status in ('pending','review')) or (p_filter='no_order' and o.id is null))
 ), page as (select * from filtered order by created_at desc,id desc limit 50 offset p_offset)
 select (select count(*) from filtered),coalesce((select jsonb_agg(to_jsonb(page) order by created_at desc,id desc) from page),'[]'::jsonb) into n,rows;
 return jsonb_build_object('summary',totals,'total',n,'offset',p_offset,'limit',50,'reports',rows);
end $$;
create or replace function public.plagia_admin_existing_report(p_actor uuid,p_report uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; begin
 if not public.plagia_general_admin(p_actor) then raise exception 'admin denied'; end if;
 select to_jsonb(r)||jsonb_build_object('verification',jsonb_build_object('code',v.code,'issued_at',v.issued_at)) into result from public.reports r join public.plagia_report_verifications v on v.report_id=r.id where r.id=p_report and r.state='completed' and v.revoked_at is null;
 if result is null then return null; end if;
 insert into public.plagia_admin_audit(actor_id,action,target_id) values(p_actor,'issued_report_access',p_report);
 return result;
end $$;
create or replace function public.plagia_admin_confirm_payment(p_actor uuid,p_order uuid,p_reference text,p_amount integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare changed boolean; begin
 if not (public.plagia_general_admin(p_actor) or exists(select 1 from auth.users u cross join public.plagia_runtime_settings s where s.singleton and u.id=p_actor and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and lower(u.email)=lower(s.admin_email))) then raise exception 'admin denied'; end if;
 changed:=public.confirm_plagia_payment(p_order,p_reference,p_amount);
 insert into public.plagia_admin_audit(actor_id,action,target_id) values(p_actor,case when changed then 'bank_payment_confirmed' else 'bank_payment_already_confirmed' end,p_order);
 return changed;
end $$;
revoke all on function public.plagia_general_admin(uuid),public.plagia_management(uuid,integer,text,text),public.plagia_admin_existing_report(uuid,uuid),public.plagia_admin_confirm_payment(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.plagia_general_admin(uuid),public.plagia_management(uuid,integer,text,text),public.plagia_admin_existing_report(uuid,uuid),public.plagia_admin_confirm_payment(uuid,uuid,text,integer) to service_role;