create table public.payment_receipts (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'), mime text not null check(mime in ('application/pdf','image/png','image/jpeg')),
 file_base64 text not null check(length(file_base64) between 4 and 2800000),
 status text not null default 'processing' check(status in ('processing','read','unreadable')),
 extracted jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
 unique(order_id,sha256)
);
alter table public.payment_receipts enable row level security;
revoke all on public.payment_receipts from public,anon,authenticated;
grant select,insert,update on public.payment_receipts to service_role;
create index on public.payment_receipts(order_id,created_at desc);
create function public.plagia_receipt_submit(p_report uuid,p_user uuid,p_sha text,p_mime text,p_file text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.orders%rowtype; r public.payment_receipts%rowtype;
begin
 select ord.* into o from public.orders ord join public.reports rep on rep.id=ord.report_id where ord.report_id=p_report and rep.user_id=p_user and rep.state='completed' for update of ord;
 if not found or o.status not in ('pending','review') then raise exception 'receipt_order_unavailable'; end if;
 select * into r from public.payment_receipts where order_id=o.id and sha256=p_sha;
 if found then return jsonb_build_object('id',r.id,'status',r.status,'new',false); end if;
 if (select count(*) from public.payment_receipts where order_id=o.id)>=3 then raise exception 'receipt_limit'; end if;
 insert into public.payment_receipts(order_id,sha256,mime,file_base64) values(o.id,p_sha,p_mime,p_file) returning * into r;
 update public.orders set status='review' where id=o.id;
 return jsonb_build_object('id',r.id,'status',r.status,'new',true);
end $$;
revoke all on function public.plagia_receipt_submit(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.plagia_receipt_submit(uuid,uuid,text,text,text) to service_role;