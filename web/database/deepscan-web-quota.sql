-- Opt-in web search: fixed global monthly ceiling and per-user daily ceiling.
-- The service role is the only caller; no document contents or query terms are stored.
create table if not exists public.plagia_web_usage (
 scope text not null, period date not null, requests integer not null check(requests>=0),
 primary key(scope,period)
);
alter table public.plagia_web_usage enable row level security;
revoke all on public.plagia_web_usage from public,anon,authenticated;
grant select,insert,update on public.plagia_web_usage to service_role;
create or replace function public.plagia_reserve_web(p_user uuid,p_monthly_limit integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare today date := (now() at time zone 'UTC')::date;
 month_start date := date_trunc('month',today::timestamp)::date;
 global_used integer; user_used integer;
begin
 if p_user is null or p_monthly_limit is null or p_monthly_limit not between 1 and 1000 then return false; end if;
 -- p_user is resolved and verified by the authenticated Edge Function.
 -- service_role does not have SELECT on auth.users; do not broaden its privileges.
 -- Serialize reservations, including the initial creation of each period.
 perform pg_catalog.pg_advisory_xact_lock(715029815);
 select requests into global_used from public.plagia_web_usage where scope='global' and period=month_start;
 select requests into user_used from public.plagia_web_usage where scope='user:'||p_user::text and period=today;
 if coalesce(global_used,0)>=p_monthly_limit or coalesce(user_used,0)>=2 then return false; end if;
 insert into public.plagia_web_usage(scope,period,requests) values('global',month_start,1),('user:'||p_user::text,today,1)
 on conflict(scope,period) do update set requests=public.plagia_web_usage.requests+1;
 return true;
end $$;
revoke all on function public.plagia_reserve_web(uuid,integer) from public,anon,authenticated;
grant execute on function public.plagia_reserve_web(uuid,integer) to service_role;
