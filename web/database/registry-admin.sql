alter table public.plagia_runtime_settings add column if not exists registry_admin_email text not null default 'peas8810@gmail.com';
update public.plagia_runtime_settings set registry_admin_email='peas8810@gmail.com' where singleton;
grant select (id,email,email_confirmed_at,created_at,last_sign_in_at,raw_user_meta_data,raw_app_meta_data,is_anonymous) on auth.users to service_role;
create or replace function public.plagia_registry_list(p_actor uuid,p_offset integer default 0)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; begin
 if not exists(select 1 from auth.users u cross join public.plagia_runtime_settings s where s.singleton and u.id=p_actor and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and lower(u.email)=lower(s.registry_admin_email)) then raise exception 'registry access denied'; end if;
 if p_offset is null or p_offset<0 or p_offset>1000000 then raise exception 'invalid offset'; end if;
 select jsonb_build_object('total',count(*),'confirmed',count(*) filter(where email_confirmed_at is not null),'with_whatsapp',count(*) filter(where raw_user_meta_data->>'plagia_whatsapp' ~ '^\+[1-9][0-9]{7,14}$'),'google',count(*) filter(where raw_app_meta_data->>'provider'='google' or raw_app_meta_data->'providers' ? 'google')) into result from auth.users where not coalesce(is_anonymous,false);
 return result||jsonb_build_object('offset',p_offset,'limit',50,'users',coalesce((select jsonb_agg(to_jsonb(r)) from (select id,email,created_at,email_confirmed_at,last_sign_in_at,case when raw_user_meta_data->>'plagia_whatsapp' ~ '^\+[1-9][0-9]{7,14}$' then raw_user_meta_data->>'plagia_whatsapp' else null end as whatsapp,case when raw_app_meta_data->>'provider'='google' or raw_app_meta_data->'providers' ? 'google' then 'google' else 'email' end as provider from auth.users where not coalesce(is_anonymous,false) order by created_at desc,id desc limit 50 offset p_offset) r),'[]'::jsonb));
end $$;
revoke all on function public.plagia_registry_list(uuid,integer) from public,anon,authenticated;
grant execute on function public.plagia_registry_list(uuid,integer) to service_role;