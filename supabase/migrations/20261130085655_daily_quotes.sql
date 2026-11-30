create extension if not exists pg_cron;
create extension if not exists pg_net;

alter table public.push_subscriptions add column app_origin text;

create table public.revendi_quotes (
  id bigint generated always as identity primary key,
  body text not null unique,
  author text not null,
  source_url text
);
alter table public.revendi_quotes enable row level security;
revoke all on public.revendi_quotes from public, anon, authenticated;
grant select on public.revendi_quotes to authenticated, service_role;
create policy quotes_read on public.revendi_quotes for select to authenticated using (true);

create table public.revendi_notification_preferences (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  daily_time time not null default '08:00',
  time_zone text not null default 'America/Mexico_City',
  updated_at timestamptz not null default now()
);
alter table public.revendi_notification_preferences enable row level security;
revoke all on public.revendi_notification_preferences from public, anon, authenticated;
grant select on public.revendi_notification_preferences to authenticated;
grant select, insert on public.revendi_notification_preferences to service_role;
create policy preferences_read on public.revendi_notification_preferences for select to authenticated
  using ((select auth.uid()) = owner_id);

create table public.revendi_inbox (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('daily', 'test')),
  title text not null,
  body text not null,
  quote_id bigint references public.revendi_quotes(id),
  local_day date,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  push_claimed_at timestamptz,
  push_done_at timestamptz,
  unique(owner_id, local_day)
);
create index revendi_inbox_owner_idx on public.revendi_inbox(owner_id, created_at desc);
create index revendi_inbox_unread_idx on public.revendi_inbox(owner_id) where read_at is null;
create index revendi_inbox_pending_idx on public.revendi_inbox(created_at)
  where kind = 'daily' and push_done_at is null;
alter table public.revendi_inbox enable row level security;
revoke all on public.revendi_inbox from public, anon, authenticated;
grant select (id,owner_id,kind,title,body,quote_id,created_at,read_at) on public.revendi_inbox to authenticated;
grant update (read_at) on public.revendi_inbox to authenticated;
grant select, insert, update on public.revendi_inbox to service_role;
create policy inbox_read on public.revendi_inbox for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy inbox_mark_read on public.revendi_inbox for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create function public.revendi_save_reminder(reminder_enabled boolean, reminder_time time, reminder_zone text) returns void
language plpgsql security definer set search_path = '' as $$
declare current_owner uuid := auth.uid();
begin
  if current_owner is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = reminder_zone)
    then raise exception 'Zona horaria inválida.' using errcode = '22023'; end if;
  insert into public.revendi_notification_preferences (owner_id,enabled,daily_time,time_zone)
    values (current_owner,reminder_enabled,reminder_time,reminder_zone)
  on conflict (owner_id) do update set enabled = excluded.enabled, daily_time = excluded.daily_time,
    time_zone = excluded.time_zone, updated_at = pg_catalog.now();
end;
$$;
revoke all on function public.revendi_save_reminder(boolean,time,text) from public, anon, authenticated;
grant execute on function public.revendi_save_reminder(boolean,time,text) to authenticated;

insert into public.revendi_quotes (body, author, source_url) values
  ('La buena suerte suele encontrar a quien trabaja con constancia.', 'Benjamin Franklin', 'https://www.gutenberg.org/files/43855/43855-h/43855-h.htm'),
  ('El tiempo se va igual. Dale una tarea que valga la pena.', 'Benjamin Franklin', 'https://www.gutenberg.org/files/43855/43855-h/43855-h.htm'),
  ('Los gastos pequeños también merecen atención: pueden vaciar una caja grande.', 'Benjamin Franklin', 'https://www.gutenberg.org/files/43855/43855-h/43855-h.htm'),
  ('Puedes elegir cómo responder, aunque no puedas elegir la respuesta del cliente.', 'Epicteto', 'https://www.gutenberg.org/files/45109/45109-h/45109-h.htm'),
  ('Antes de empezar, piensa qué obstáculos podrían aparecer y cómo vas a responder.', 'Epicteto', 'https://www.gutenberg.org/files/45109/45109-h/45109-h.htm'),
  ('Cuando algo se complique, busca qué habilidad puedes practicar con ello.', 'Epicteto', 'https://www.gutenberg.org/files/45109/45109-h/45109-h.htm'),
  ('Avanzar a un ritmo que puedas sostener vale más que salir disparado y detenerte.', 'Esopo', 'https://www.gutenberg.org/cache/epub/11339/pg11339-images.html'),
  ('Hasta la ayuda más pequeña puede resolver un problema enorme.', 'Esopo', 'https://www.gutenberg.org/cache/epub/11339/pg11339-images.html'),
  ('Una oportunidad al alcance vale más que una promesa que se aleja.', 'Esopo', 'https://www.gutenberg.org/cache/epub/11339/pg11339-images.html'),
  ('El mérito está en atreverse a entrar a la arena y hacer el trabajo.', 'Theodore Roosevelt', 'https://www.presidency.ucsb.edu/documents/address-the-sorbonne-paris-france-citizenship-republic'),
  ('Quedarte corto después de intentarlo también cuenta como haber avanzado.', 'Theodore Roosevelt', 'https://www.presidency.ucsb.edu/documents/address-the-sorbonne-paris-france-citizenship-republic'),
  ('Lo que haces con ganas importa más que el comentario de quien mira desde afuera.', 'Theodore Roosevelt', 'https://www.presidency.ucsb.edu/documents/address-the-sorbonne-paris-france-citizenship-republic'),
  ('Una venta empieza cuando le haces fácil al cliente entender qué se lleva.', 'Anónimo', null),
  ('Si no vendiste hoy, todavía puedes mejorar una foto y volver a intentarlo mañana.', 'Anónimo', null),
  ('Tu primera venta enseña más que diez planes guardados.', 'Anónimo', null),
  ('Una buena negociación deja a los dos con ganas de volver.', 'Anónimo', null),
  ('Antes de bajar el precio, revisa si puedes explicar mejor el valor.', 'Anónimo', null),
  ('Que alguien pregunte ya te da una pista sobre qué mejorar en tu publicación.', 'Anónimo', null),
  ('La caja crece cuando cuidas tanto los gastos pequeños como las ventas grandes.', 'Anónimo', null),
  ('Tu siguiente paso puede ser tan pequeño como contestar un mensaje.', 'Anónimo', null),
  ('Una entrega a tiempo puede ser el comienzo de otra venta.', 'Anónimo', null),
  ('Revisa cuánto te dejó la venta. El margen también merece una celebración.', 'Anónimo', null),
  ('Tu negocio aprende cada vez que tú anotas lo que pasó.', 'Anónimo', null),
  ('Publicar algo útil hoy vale más que pulir infinitamente el anuncio perfecto.', 'Anónimo', null),
  ('Da seguimiento con calma. A veces el cliente solo necesita un momento para decidir.', 'Anónimo', null),
  ('Compra con criterio, vende con claridad y cuenta cada peso.', 'Anónimo', null),
  ('Si un producto se queda quieto, prueba un cambio pequeño y observa qué pasa.', 'Anónimo', null),
  ('Guarda una parte de lo que ganas para que mañana tengas opciones.', 'Anónimo', null),
  ('La confianza se construye en cada detalle que cumples.', 'Anónimo', null),
  ('Hoy basta un avance que puedas repetir mañana.', 'Anónimo', null);

insert into public.revendi_notification_preferences (owner_id)
  select distinct owner_id from public.push_subscriptions on conflict do nothing;

create function public.revendi_queue_daily() returns void
language sql set search_path = '' as $$
  insert into public.revendi_inbox (owner_id,kind,title,body,quote_id,local_day)
  select p.owner_id,'daily','Tu frase de hoy',q.body,q.id,t.local_now::date
  from public.revendi_notification_preferences p
  cross join lateral (select pg_catalog.now() at time zone p.time_zone as local_now) t
  cross join lateral (
    select id,body from public.revendi_quotes q1
    order by exists (select 1 from public.revendi_inbox i where i.owner_id=p.owner_id and i.quote_id=q1.id
                     and i.local_day >= t.local_now::date - 14), pg_catalog.random() limit 1
  ) q
  where p.enabled and t.local_now::time >= p.daily_time
    and p.updated_at at time zone p.time_zone <= t.local_now::date + p.daily_time
    and not exists (select 1 from public.revendi_inbox i where i.owner_id=p.owner_id and i.local_day=t.local_now::date)
  on conflict (owner_id,local_day) do nothing;
$$;
revoke all on function public.revendi_queue_daily() from public, anon, authenticated;

create function public.revendi_claim_push() returns setof public.revendi_inbox
language sql set search_path = '' as $$
  update public.revendi_inbox set push_claimed_at=pg_catalog.now()
  where id in (
    select i.id from public.revendi_inbox i where i.kind='daily' and i.push_done_at is null
    and i.created_at > pg_catalog.now() - interval '1 hour'
    and (i.push_claimed_at is null or i.push_claimed_at < pg_catalog.now() - interval '2 minutes')
    order by i.created_at limit 30 for update skip locked
  )
  returning *;
$$;
revoke all on function public.revendi_claim_push() from public, anon, authenticated;
grant execute on function public.revendi_claim_push() to service_role;

select vault.create_secret(
  pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text,
  'revendi_daily_dispatch_v1', 'Internal Revendi scheduler authentication'
);

create function public.revendi_daily_dispatch_allowed(candidate text) returns boolean
language sql security definer set search_path = '' as $$
  select coalesce((select decrypted_secret = candidate from vault.decrypted_secrets
    where name='revendi_daily_dispatch_v1'), false);
$$;
revoke all on function public.revendi_daily_dispatch_allowed(text) from public, anon, authenticated;
grant execute on function public.revendi_daily_dispatch_allowed(text) to service_role;

create function public.revendi_run_daily(push_url text) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.revendi_queue_daily();
  if exists (select 1 from public.revendi_inbox i where i.kind='daily' and i.push_done_at is null
    and i.created_at > pg_catalog.now() - interval '1 hour'
    and (i.push_claimed_at is null or i.push_claimed_at < pg_catalog.now() - interval '2 minutes')) then
    perform net.http_post(
      url := push_url, body := '{"action":"daily"}'::jsonb, timeout_milliseconds := 30000,
      headers := pg_catalog.jsonb_build_object('Content-Type','application/json','x-revendi-cron',
        (select decrypted_secret from vault.decrypted_secrets where name='revendi_daily_dispatch_v1'))
    );
  end if;
end;
$$;
revoke all on function public.revendi_run_daily(text) from public, anon, authenticated;
