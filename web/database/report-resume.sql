-- Resume the same user's same document during a short checkout retry window.
-- Existing reports and payments are never modified or deleted.
create or replace function public.plagia_resume_report(p_user uuid,p_hash text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',r.id,'reused',true,'payment_status',o.status)
 from public.reports r left join public.orders o on o.report_id=r.id
 left join public.plagia_report_verifications v on v.report_id=r.id
 where r.user_id=p_user and r.document_sha256=p_hash and r.state='completed'
 and r.created_at>=now()-interval '24 hours' and v.revoked_at is null
 and (o.id is null or o.status in ('paid','pending','review'))
 order by case when o.status='paid' then 0 when o.receipt_release_at is not null then 1 when o.status='review' then 2 when o.status='pending' then 3 else 4 end,r.created_at asc,r.id asc limit 1
$$;
revoke all on function public.plagia_resume_report(uuid,text) from public,anon,authenticated;
grant execute on function public.plagia_resume_report(uuid,text) to service_role;
create or replace function public.plagia_save_report_once(p_user uuid,p_hash text,p_filename text,p_metrics jsonb,p_evidence jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb; new_id uuid;
begin
 if p_user is null or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_filename is null or length(p_filename)>250 or jsonb_typeof(p_metrics) is distinct from 'object' or jsonb_typeof(p_evidence) is distinct from 'array' then raise exception 'invalid report'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_user::text||':'||p_hash),83751);
 existing:=public.plagia_resume_report(p_user,p_hash);
 if existing is not null then return existing; end if;
 insert into public.reports(user_id,filename,document_sha256,state,methodology_version,metrics,evidence,completed_at)
 values(p_user,p_filename,p_hash,'completed','5.0-deepscan',p_metrics,p_evidence,now()) returning id into new_id;
 return jsonb_build_object('id',new_id,'reused',false);
end $$;
revoke all on function public.plagia_save_report_once(uuid,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.plagia_save_report_once(uuid,text,text,jsonb,jsonb) to service_role;
