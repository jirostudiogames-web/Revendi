create function revendi_private.require_recent_account_session() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid := auth.uid();
  session_id_text text := auth.jwt()->>'session_id';
begin
  if account_id is null or session_id_text is null or not exists (
    select 1 from auth.sessions s
    where s.id::text = session_id_text and s.user_id = account_id
      and s.created_at >= pg_catalog.now() - interval '5 minutes'
  ) then
    raise exception 'Confirma tu contraseña para continuar.' using errcode = '42501';
  end if;
  return account_id;
end;
$$;

create function public.revendi_reset_business_data() returns void
language plpgsql security definer set search_path = '' as $$
declare account_id uuid := revendi_private.require_recent_account_session();
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));
  delete from public.movements where owner_id = account_id;
  delete from public.revendi_sales_channels where owner_id = account_id;
  delete from public.revendi_path_claims where user_id = account_id;
  delete from public.revendi_path_achievements where user_id = account_id;
end;
$$;

create function public.revendi_delete_own_account() returns void
language plpgsql security definer set search_path = '' as $$
declare account_id uuid := revendi_private.require_recent_account_session();
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));
  delete from auth.users where id = account_id;
end;
$$;

revoke all on function revendi_private.require_recent_account_session() from public, anon, authenticated;
revoke all on function public.revendi_reset_business_data() from public, anon, authenticated;
revoke all on function public.revendi_delete_own_account() from public, anon, authenticated;
grant execute on function public.revendi_reset_business_data() to authenticated;
grant execute on function public.revendi_delete_own_account() to authenticated;
