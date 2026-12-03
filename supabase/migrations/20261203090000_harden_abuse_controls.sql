begin;

create table revendi_private.action_limits (
  owner_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  resets_at timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key (owner_id, action)
);
alter table revendi_private.action_limits enable row level security;
revoke all on revendi_private.action_limits from public, anon, authenticated;

create function revendi_private.consume_action(
  account_id uuid, action_name text, max_attempts integer, window_length interval
) returns boolean
language plpgsql set search_path = '' as $$
declare observed_at timestamptz := pg_catalog.statement_timestamp();
begin
  insert into revendi_private.action_limits as current_limit(owner_id, action, resets_at, attempts)
    values (account_id, action_name, observed_at + window_length, 1)
  on conflict (owner_id, action) do update
  set resets_at = case when current_limit.resets_at <= observed_at
                       then excluded.resets_at else current_limit.resets_at end,
      attempts = case when current_limit.resets_at <= observed_at
                      then 1 else current_limit.attempts + 1 end
  where current_limit.resets_at <= observed_at or current_limit.attempts < max_attempts;
  return found;
end;
$$;
revoke all on function revendi_private.consume_action(uuid,text,integer,interval)
  from public, anon, authenticated;

alter function public.revendi_find_wizards(text) set schema revendi_private;
revoke all on function revendi_private.revendi_find_wizards(text) from public, anon, authenticated;

create function public.revendi_find_wizards(search_name text)
returns table(wizard_id uuid, wizard_name text, relationship text)
language plpgsql security definer set search_path = '' as $$
declare account_id uuid := auth.uid();
begin
  if account_id is null then
    raise exception 'Inicia sesión para buscar magos.' using errcode = '42501';
  end if;
  if search_name is null or pg_catalog.char_length(search_name) not between 2 and 24 then
    return;
  end if;
  if not revendi_private.consume_action(account_id, 'wizard-search', 40, interval '1 minute') then
    raise exception 'Has hecho muchas búsquedas. Espera un minuto.' using errcode = 'PT429';
  end if;
  return query select * from revendi_private.revendi_find_wizards(search_name);
end;
$$;
revoke all on function public.revendi_find_wizards(text) from public, anon, authenticated;
grant execute on function public.revendi_find_wizards(text) to authenticated;

alter function public.revendi_manage_friend(uuid,text) set schema revendi_private;
revoke all on function revendi_private.revendi_manage_friend(uuid,text) from public, anon, authenticated;

create index revendi_friendships_outgoing_pending_idx
  on public.revendi_friendships(requester_id) where status = 'pending';

create function public.revendi_manage_friend(target_id uuid, action text)
returns void
language plpgsql security definer set search_path = '' as $$
declare account_id uuid := auth.uid();
begin
  if account_id is null then
    raise exception 'Inicia sesión para gestionar amistades.' using errcode = '42501';
  end if;
  if action = 'send' then
    if not revendi_private.consume_action(account_id, 'friend-send', 30, interval '1 day') then
      raise exception 'Alcanzaste el límite diario de solicitudes.' using errcode = 'PT429';
    end if;
    if (select count(*) from public.revendi_friendships
        where requester_id = account_id and status = 'pending') >= 50 then
      raise exception 'Tienes 50 solicitudes pendientes. Cancela alguna para enviar otra.' using errcode = 'PT429';
    end if;
  elsif not revendi_private.consume_action(account_id, 'friend-manage', 60, interval '1 minute') then
    raise exception 'Espera un minuto antes de gestionar más solicitudes.' using errcode = 'PT429';
  end if;
  perform revendi_private.revendi_manage_friend(target_id, action);
end;
$$;
revoke all on function public.revendi_manage_friend(uuid,text) from public, anon, authenticated;
grant execute on function public.revendi_manage_friend(uuid,text) to authenticated;

create function public.revendi_register_push(
  account_id uuid, push_endpoint text, push_key text, push_auth text, push_origin text
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('revendi-push:' || account_id::text, 0));
  if not exists (select 1 from public.push_subscriptions
      where owner_id = account_id and endpoint = push_endpoint)
    and (select count(*) from public.push_subscriptions where owner_id = account_id) >= 12 then
    return false;
  end if;

  insert into public.push_subscriptions as existing (owner_id, endpoint, p256dh, auth, app_origin)
    values (account_id, push_endpoint, push_key, push_auth, push_origin)
  on conflict (endpoint) do update
    set owner_id = excluded.owner_id, app_origin = excluded.app_origin,
        p256dh = excluded.p256dh, auth = excluded.auth
    where existing.owner_id = excluded.owner_id
       or (existing.p256dh = excluded.p256dh and existing.auth = excluded.auth);
  return found;
end;
$$;
revoke all on function public.revendi_register_push(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.revendi_register_push(uuid,text,text,text,text) to service_role;

create function public.revendi_allow_push_test(account_id uuid) returns boolean
language sql security definer set search_path = '' as $$
  select revendi_private.consume_action(account_id, 'push-test', 8, interval '1 hour');
$$;
revoke all on function public.revendi_allow_push_test(uuid) from public, anon, authenticated;
grant execute on function public.revendi_allow_push_test(uuid) to service_role;

create index movements_owner_resale_idx on public.movements(owner_id, ref)
  include (amount, qty) where type = 'sale';

commit;
