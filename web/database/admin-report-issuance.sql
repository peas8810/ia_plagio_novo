alter table public.plagia_report_verifications add column if not exists admin_issued_by uuid;
create or replace function public.plagia_admin_issue_report(p_actor uuid,p_report uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.reports%rowtype; v public.plagia_report_verifications%rowtype; inserted boolean;
begin
 if not public.plagia_general_admin(p_actor) then raise exception 'admin denied' using errcode='42501'; end if;
 select * into r from public.reports where id=p_report and state='completed' for update;
 if not found then return null; end if;
 insert into public.plagia_report_verifications(report_id,admin_issued_by) values(p_report,p_actor) on conflict(report_id) do nothing;
 inserted:=found;
 select * into v from public.plagia_report_verifications where report_id=p_report and revoked_at is null;
 if not found then return null; end if;
 if inserted then insert into public.plagia_admin_audit(actor_id,action,target_id) values(p_actor,'administrative_report_issued',p_report);
 else insert into public.plagia_admin_audit(actor_id,action,target_id) values(p_actor,'issued_report_access',p_report); end if;
 return to_jsonb(r)||jsonb_build_object('verification',jsonb_build_object('code',v.code,'issued_at',v.issued_at));
end $$;
revoke all on function public.plagia_admin_issue_report(uuid,uuid) from public,anon,authenticated;
grant execute on function public.plagia_admin_issue_report(uuid,uuid) to service_role;
create or replace function public.plagia_verify_report(p_code uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('valid',true,'code',v.code,'issued_at',v.issued_at,'analysis_at',r.completed_at,'methodology',r.methodology_version,'similarity',r.metrics->'comparison'->'percent','words',r.metrics->'comparison'->'words','matched',r.metrics->'comparison'->'matched','sources',r.metrics->'comparison'->'sourcesCompared') from public.plagia_report_verifications v join public.reports r on r.id=v.report_id left join public.orders o on o.report_id=r.id where v.code=p_code and v.revoked_at is null and r.state='completed' and (v.admin_issued_by is not null or o.status='paid' or (o.status='review' and o.receipt_release_at is not null))), '{"valid":false}'::jsonb)
$$;
revoke all on function public.plagia_verify_report(uuid) from public;
grant execute on function public.plagia_verify_report(uuid) to anon,authenticated,service_role;