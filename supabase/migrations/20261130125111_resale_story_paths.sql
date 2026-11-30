create table public.revendi_paths (
  id text primary key,
  title text not null,
  start_profit bigint not null check (start_profit >= 0),
  end_profit bigint not null check (end_profit > start_profit),
  previous_path_id text references public.revendi_paths(id)
);

create table public.revendi_path_chapters (
  path_id text not null references public.revendi_paths(id),
  id text not null,
  position smallint not null check (position > 0),
  title text not null,
  primary key (path_id, id),
  unique (path_id, position)
);

create table public.revendi_path_levels (
  path_id text not null,
  level smallint not null check (level > 0),
  chapter_id text not null,
  title text not null,
  description text not null,
  reward_text text not null,
  profit_cents bigint check (profit_cents >= 0),
  has_chest boolean not null,
  primary key (path_id, level),
  foreign key (path_id, chapter_id) references public.revendi_path_chapters(path_id, id)
);

create table public.revendi_path_rewards (
  path_id text not null,
  id text not null,
  level smallint not null,
  kind text not null check (kind in ('trophy', 'wallpaper')),
  title text not null,
  description text,
  icon text,
  storage_prefix text unique,
  primary key (path_id, id),
  foreign key (path_id, level) references public.revendi_path_levels(path_id, level),
  check ((kind = 'wallpaper') = (storage_prefix is not null))
);

create table public.revendi_path_achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  path_id text not null,
  level smallint not null,
  reached_at timestamptz not null default now(),
  chest_seen_at timestamptz,
  primary key (user_id, path_id, level),
  foreign key (path_id, level) references public.revendi_path_levels(path_id, level)
);

create table public.revendi_path_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  path_id text not null,
  reward_id text not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, path_id, reward_id),
  foreign key (path_id, reward_id) references public.revendi_path_rewards(path_id, id)
);

do $$
declare table_name text;
begin
  foreach table_name in array array['revendi_paths','revendi_path_chapters','revendi_path_levels',
      'revendi_path_rewards','revendi_path_achievements','revendi_path_claims'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all privileges on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select on table public.%I to authenticated', table_name);
    if table_name in ('revendi_path_achievements', 'revendi_path_claims') then
      execute format('create policy "%s_read_own" on public.%I for select to authenticated using (user_id = (select auth.uid()))', table_name, table_name);
    else
      execute format('create policy "%s_read_catalog" on public.%I for select to authenticated using (true)', table_name, table_name);
    end if;
  end loop;
end;
$$;

create function revendi_private.refresh_path_achievements(account_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  net_profit numeric;
  has_resale boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));

  select coalesce(sum(sale.total - pg_catalog.round(lot.amount::numeric * sale.pieces / lot.qty)), 0),
    count(*) > 0
  into net_profit, has_resale
  from public.movements lot
  join (
    select ref, sum(amount) as total, sum(qty) as pieces
    from public.movements where owner_id = account_id and type = 'sale' group by ref
  ) sale on sale.ref = lot.id
  where lot.owner_id = account_id and lot.type = 'purchase';

  net_profit := net_profit - coalesce((
    select sum(amount) from public.movements where owner_id = account_id and type = 'expense'
  ), 0);

  insert into public.revendi_path_achievements (user_id, path_id, level)
    select account_id, level.path_id, level.level
    from public.revendi_path_levels level
    join public.revendi_paths path on path.id = level.path_id
    where has_resale and net_profit >= path.start_profit
      and (
        level.profit_cents is null or net_profit >= level.profit_cents
      )
  on conflict (user_id, path_id, level) do nothing;

  -- La primera reventa cuenta aunque el resultado inicial sea negativo.
  if has_resale then
    insert into public.revendi_path_achievements (user_id, path_id, level)
      select account_id, level.path_id, level.level
      from public.revendi_path_levels level
      join public.revendi_paths path on path.id = level.path_id
      where path.start_profit = 0 and level.profit_cents is null
    on conflict (user_id, path_id, level) do nothing;
  end if;
end;
$$;

create function revendi_private.refresh_path_after_movements() returns trigger
language plpgsql security definer set search_path = '' as $$
declare account_id uuid;
begin
  for account_id in select distinct owner_id from changed_movements
    where type in ('sale', 'expense') order by owner_id
  loop
    perform revendi_private.refresh_path_achievements(account_id);
  end loop;
  return null;
end;
$$;

create trigger revendi_path_after_insert after insert on public.movements
  referencing new table as changed_movements
  for each statement execute function revendi_private.refresh_path_after_movements();
create trigger revendi_path_after_delete after delete on public.movements
  referencing old table as changed_movements
  for each statement execute function revendi_private.refresh_path_after_movements();

create function public.revendi_see_chests(requested_path text, seen_levels smallint[]) returns void
language sql security definer set search_path = '' as $$
  update public.revendi_path_achievements a set chest_seen_at = now()
  from public.revendi_path_levels l
  where a.user_id = (select auth.uid()) and a.path_id = requested_path and a.level = any(seen_levels)
    and l.path_id = a.path_id and l.level = a.level and l.has_chest and a.chest_seen_at is null;
$$;

create function public.revendi_claim_wallpaper(requested_path text, requested_reward text) returns void
language plpgsql security definer set search_path = '' as $$
declare account_id uuid := auth.uid();
begin
  if not exists (
    select 1 from public.revendi_path_rewards r
    join public.revendi_path_achievements a on a.path_id = r.path_id and a.level = r.level
    where r.path_id = requested_path and r.id = requested_reward and r.kind = 'wallpaper' and a.user_id = account_id
  ) then
    raise exception 'Todavía no has desbloqueado este fondo.' using errcode = '42501';
  end if;

  insert into public.revendi_path_claims (user_id, path_id, reward_id)
    values (account_id, requested_path, requested_reward) on conflict do nothing;
end;
$$;

revoke all on function revendi_private.refresh_path_achievements(uuid) from public, anon, authenticated;
revoke all on function revendi_private.refresh_path_after_movements() from public, anon, authenticated;
revoke all on function public.revendi_see_chests(text, smallint[]) from public, anon, authenticated;
revoke all on function public.revendi_claim_wallpaper(text, text) from public, anon, authenticated;
grant execute on function public.revendi_see_chests(text, smallint[]) to authenticated;
grant execute on function public.revendi_claim_wallpaper(text, text) to authenticated;

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('revendi-wallpapers', 'revendi-wallpapers', false, array['image/png']);

create policy "revendi_wallpapers_read_claimed" on storage.objects for select to authenticated
using (
  bucket_id = 'revendi-wallpapers' and exists (
    select 1 from public.revendi_path_claims c
    join public.revendi_path_rewards r on r.path_id = c.path_id and r.id = c.reward_id
    where c.user_id = (select auth.uid())
      and storage.objects.name in (r.storage_prefix || '/pc.png', r.storage_prefix || '/tablet.png', r.storage_prefix || '/movil.png')
  )
);

insert into public.revendi_paths (id, title, start_profit, end_profit)
values ('mago-0-100k', 'Camino del Mago Revendedor', 0, 10000000);

insert into public.revendi_path_chapters (path_id, id, position, title) values
  ('mago-0-100k', 'granja', 1, 'La granja'),
  ('mago-0-100k', 'pueblo', 2, 'Mercado del pueblo'),
  ('mago-0-100k', 'puertas', 3, 'A las puertas de la ciudad'),
  ('mago-0-100k', 'barrio', 4, 'Mercado de barrio'),
  ('mago-0-100k', 'premium', 5, 'Mercado premium'),
  ('mago-0-100k', 'guild', 6, 'Salón del gremio'),
  ('mago-0-100k', 'port', 7, 'Puerto de los faroles'),
  ('mago-0-100k', 'auction', 8, 'Galería de la subasta real'),
  ('mago-0-100k', 'tower', 9, 'Observatorio de los tratos'),
  ('mago-0-100k', 'keep', 10, 'Ciudadela del Mago Revendedor');

insert into public.revendi_path_levels (path_id, level, chapter_id, title, description, reward_text, profit_cents, has_chest) values
  ('mago-0-100k', 1, 'granja', 'El granero', 'Tu aventura empieza con un puesto junto al camino y algo que vender.', 'Avatar de granjero', 0, false),
  ('mago-0-100k', 2, 'granja', 'Mi primera venta', 'Tu primer comprador se marcha con su pedido y tú te quedas con tu primera moneda.', 'Camisa nueva y trofeo Mi primera moneda', null, true),
  ('mago-0-100k', 3, 'granja', 'La encrucijada', 'Los viajeros que pasan junto a la granja ya conocen tu puesto.', 'Morral de viajero', 25000, true),
  ('mago-0-100k', 4, 'granja', 'El puente del trueque', 'Cruza el río y pon a prueba lo que has aprendido sobre negociar.', 'Insignia Buen trato', 50000, false),
  ('mago-0-100k', 5, 'pueblo', 'Tu lugar en la feria', 'La feria del pueblo te reserva un rincón bajo un toldo de tela.', 'Chaleco de feriante', 100000, true),
  ('mago-0-100k', 6, 'pueblo', 'La mesa de madera', 'Ya puedes montar un puesto con espacio para mostrar todos tus productos.', 'Broche del pueblo', 200000, false),
  ('mago-0-100k', 7, 'pueblo', 'Un nombre en la plaza', 'Los vecinos empiezan a buscarte cuando vuelven a la feria.', 'Fondo Mercado del pueblo', 350000, true),
  ('mago-0-100k', 8, 'pueblo', 'La caravana', 'Una caravana se ofrece a llevarte por el camino hacia la ciudad amurallada.', 'Morral de mercader', 450000, false),
  ('mago-0-100k', 9, 'puertas', 'El camino a la muralla', 'La muralla aparece en el horizonte. Por ahora, tu puesto sigue del lado de afuera.', 'Capa de viajero', 500000, true),
  ('mago-0-100k', 10, 'puertas', 'La fila de mercaderes', 'Mientras esperas fuera de la ciudad, conoces a otros viajeros que traen mercancía.', 'Insignia de la caravana', 650000, false),
  ('mago-0-100k', 11, 'puertas', 'El puente levadizo', 'El guardia revisa tus cajas junto al puente. Aún te falta el permiso para entrar.', 'Fondo A las puertas de la ciudad', 800000, true),
  ('mago-0-100k', 12, 'puertas', 'El sello de entrada', 'Con el sello en mano te preparas para cruzar la puerta rumbo al barrio comerciante.', 'Sello de entrada', 900000, false),
  ('mago-0-100k', 13, 'barrio', 'Primer puesto en la ciudad', 'Cruzas la puerta y consigues un puesto entre los talleres y las tiendas de segunda mano.', 'Chaleco de comerciante', 1000000, true),
  ('mago-0-100k', 14, 'barrio', 'El callejón de los hallazgos', 'Aprendes a reconocer piezas con potencial entre las cajas del mercado.', 'Lupa de mercader', 1250000, false),
  ('mago-0-100k', 15, 'barrio', 'La feria de segunda mano', 'Tu puesto destaca en el barrio por el cuidado con el que presentas cada artículo.', 'Fondo Mercado de barrio', 1500000, true),
  ('mago-0-100k', 16, 'barrio', 'La recomendación del gremio', 'Una comerciante del barrio te recomienda para entrar al mercado premium.', 'Insignia del gremio', 1750000, false),
  ('mago-0-100k', 17, 'premium', 'Bajo los faroles morados', 'Se abre el mercado premium y encuentras tu puesto bajo los faroles del paseo.', 'Capa del mercado premium', 2000000, true),
  ('mago-0-100k', 18, 'premium', 'La galería de los maestros', 'Ya presentas tu mercancía en la galería donde exponen los mejores comerciantes.', 'Fondo Mercado premium', 2500000, false),
  ('mago-0-100k', 19, 'premium', 'La torre de los tratos', 'Desde el observatorio puedes ver el camino que recorriste desde la granja.', 'Bastón de aprendiz', 3000000, true),
  ('mago-0-100k', 20, 'premium', 'El permiso del gremio', 'Los comerciantes del paseo te recomiendan ante el gremio del reino.', 'Carta de recomendación del mercado premium', 3300000, false),
  ('mago-0-100k', 21, 'guild', 'El sello del gremio', 'Los mercaderes del reino te reciben en su salón y te entregan un asiento en la mesa.', 'Traje del gremio y sello de bronce', 3500000, true),
  ('mago-0-100k', 22, 'guild', 'La mesa de acuerdos', 'Negocias tu primer trato con un proveedor del gremio.', 'Broche de la balanza', 3750000, false),
  ('mago-0-100k', 23, 'guild', 'El libro de cuentas', 'Llevas tus cuentas al día y ya sabes qué tratos valen el viaje.', 'Fondo Salón del gremio', 4000000, true),
  ('mago-0-100k', 24, 'guild', 'La carta del puerto', 'Te encomiendan un cargamento para el puerto del río.', 'Carta de embarque', 4250000, false),
  ('mago-0-100k', 25, 'port', 'El primer embarque', 'Tu mercancía toma el río rumbo a otros mercados.', 'Abrigo de comerciante fluvial', 4500000, true),
  ('mago-0-100k', 26, 'port', 'El almacén del muelle', 'Consigues espacio para recibir lotes sin llenar tu puesto.', 'Llave del almacén', 4750000, true),
  ('mago-0-100k', 27, 'port', 'La ruta del río', 'Un capitán te reserva espacio para llevar tus mejores piezas a la capital.', 'Fondo Puerto de los faroles', 5000000, true),
  ('mago-0-100k', 28, 'port', 'El envío de la corte', 'Una caja bien preparada llega a manos del encargado de la subasta real.', 'Pase de la subasta', 5250000, false),
  ('mago-0-100k', 29, 'auction', 'El estrado de la subasta', 'Presentas un lote ante los compradores de la corte.', 'Chaqueta de subastador', 5500000, true),
  ('mago-0-100k', 30, 'auction', 'La primera puja', 'La sala levanta sus paletas y tu primer lote encuentra comprador.', 'Paleta de cobre', 6000000, false),
  ('mago-0-100k', 31, 'auction', 'El lote de honor', 'Tu selección ocupa el lugar principal de la galería.', 'Fondo Galería de la subasta real', 6500000, true),
  ('mago-0-100k', 32, 'auction', 'Invitación al observatorio', 'El observatorio quiere conocer tu forma de elegir y valorar los lotes.', 'Invitación de latón', 6750000, false),
  ('mago-0-100k', 33, 'tower', 'La biblioteca del observatorio', 'En la torre encuentras registros de rutas y tratos de todo el reino.', 'Capa corta de aprendiz del observatorio', 7000000, true),
  ('mago-0-100k', 34, 'tower', 'El mapa de las rutas', 'Dibujas tus propias rutas entre mercados y aprendes cuándo conviene volver.', 'Mapa de las rutas comerciales', 7500000, false),
  ('mago-0-100k', 35, 'tower', 'El anillo de latón', 'El observador te deja usar su mesa para planear el siguiente intercambio.', 'Fondo Observatorio de los tratos', 8000000, true),
  ('mago-0-100k', 36, 'tower', 'La puerta de la cima', 'Con tu mapa listo, subes la última escalera hacia la ciudadela.', 'Llave de la cima', 8250000, false),
  ('mago-0-100k', 37, 'keep', 'La terraza del reino', 'Desde la terraza alcanzas a ver los mercados que quedaron atrás.', 'Insignia de la ciudadela', 8500000, true),
  ('mago-0-100k', 38, 'keep', 'El gran intercambio', 'Mercaderes de todas las rutas se reúnen para cerrar el mejor trato de la temporada.', 'Fondo Ciudadela del Mago Revendedor', 9000000, true),
  ('mago-0-100k', 39, 'keep', 'El último sello', 'Tu libro de cuentas recibe el último sello antes de presentarse ante el consejo.', 'Sello de la cima', 9500000, false),
  ('mago-0-100k', 40, 'keep', 'Mago Revendedor', 'El consejo reconoce el camino que empezó con tu primera venta. El título y su bastón ya son tuyos.', 'Túnica, bastón de moneda y trofeo Mago Revendedor', 10000000, true);

insert into public.revendi_path_rewards (path_id, id, level, kind, title, description, icon, storage_prefix) values
  ('mago-0-100k', 'trofeo-2', 2, 'trophy', 'Mi primera moneda', 'La primera venta de tu aventura.', 'coin', null),
  ('mago-0-100k', 'trofeo-5', 5, 'trophy', 'Feriante del pueblo', 'Conseguiste un rincón para vender en la feria.', 'shield', null),
  ('mago-0-100k', 'trofeo-7', 7, 'trophy', 'Un nombre en la plaza', 'Los vecinos ya saben dónde encontrarte.', 'coin', null),
  ('mago-0-100k', 'trofeo-9', 9, 'trophy', 'Viajero de la muralla', 'Tu puesto llegó hasta las puertas de la ciudad.', 'compass', null),
  ('mago-0-100k', 'trofeo-11', 11, 'trophy', 'Guardián del puente', 'Tu mercancía llegó intacta al puente levadizo.', 'shield', null),
  ('mago-0-100k', 'trofeo-13', 13, 'trophy', 'Un puesto en la ciudad', 'Abriste tu primer puesto dentro de la muralla.', 'coin', null),
  ('mago-0-100k', 'trofeo-15', 15, 'trophy', 'Ojo para los hallazgos', 'Encontraste tesoros entre los puestos de segunda mano.', 'gem', null),
  ('mago-0-100k', 'trofeo-17', 17, 'trophy', 'Bajo los faroles', 'El mercado premium te abrió sus puertas.', 'gem', null),
  ('mago-0-100k', 'trofeo-19', 19, 'trophy', 'Mirada de los maestros', 'Viste el camino recorrido desde el observatorio.', 'scroll', null),
  ('mago-0-100k', 'trofeo-21', 21, 'trophy', 'Sello del gremio', 'Tienes asiento en la mesa de los mercaderes.', 'shield', null),
  ('mago-0-100k', 'trofeo-23', 23, 'trophy', 'Libro al día', 'Tus cuentas te ayudan a elegir qué tratos valen el viaje.', 'scroll', null),
  ('mago-0-100k', 'trofeo-25', 25, 'trophy', 'Primer embarque', 'Tu mercancía tomó el río hacia otros mercados.', 'compass', null),
  ('mago-0-100k', 'trofeo-26', 26, 'trophy', 'Llave del muelle', 'Ahora tienes un almacén junto al puerto.', 'shield', null),
  ('mago-0-100k', 'trofeo-27', 27, 'trophy', 'Ruta del río', 'Tus mejores piezas cruzaron el puerto rumbo a la capital.', 'compass', null),
  ('mago-0-100k', 'trofeo-29', 29, 'trophy', 'Voz de la subasta', 'Presentaste un lote ante los compradores de la corte.', 'cup', null),
  ('mago-0-100k', 'trofeo-31', 31, 'trophy', 'Lote de honor', 'Tu selección consiguió el lugar principal de la galería.', 'gem', null),
  ('mago-0-100k', 'trofeo-33', 33, 'trophy', 'Aprendiz de la torre', 'Llegaste a la biblioteca del observatorio.', 'scroll', null),
  ('mago-0-100k', 'trofeo-35', 35, 'trophy', 'Anillo de latón', 'El observador te prestó sus instrumentos para planear el próximo trato.', 'coin', null),
  ('mago-0-100k', 'trofeo-37', 37, 'trophy', 'Huella en la ciudadela', 'Viste desde la terraza todos los mercados que quedaron atrás.', 'shield', null),
  ('mago-0-100k', 'trofeo-40', 40, 'trophy', 'Mago Revendedor', 'Alcanzaste los $100k y completaste el Camino.', 'cup', null),
  ('mago-0-100k', 'granja', 2, 'wallpaper', 'La granja', null, null, 'mago-0-100k/granja'),
  ('mago-0-100k', 'pueblo', 7, 'wallpaper', 'Mercado del pueblo', null, null, 'mago-0-100k/pueblo'),
  ('mago-0-100k', 'puertas', 11, 'wallpaper', 'A las puertas de la ciudad', null, null, 'mago-0-100k/puertas'),
  ('mago-0-100k', 'barrio', 15, 'wallpaper', 'Mercado de barrio', null, null, 'mago-0-100k/barrio'),
  ('mago-0-100k', 'premium', 19, 'wallpaper', 'Mercado premium', null, null, 'mago-0-100k/premium'),
  ('mago-0-100k', 'guild', 23, 'wallpaper', 'Salón del gremio', null, null, 'mago-0-100k/guild'),
  ('mago-0-100k', 'port', 27, 'wallpaper', 'Puerto de los faroles', null, null, 'mago-0-100k/port'),
  ('mago-0-100k', 'auction', 31, 'wallpaper', 'Galería de la subasta real', null, null, 'mago-0-100k/auction'),
  ('mago-0-100k', 'tower', 35, 'wallpaper', 'Observatorio de los tratos', null, null, 'mago-0-100k/tower'),
  ('mago-0-100k', 'keep', 38, 'wallpaper', 'Ciudadela del Mago Revendedor', null, null, 'mago-0-100k/keep');

-- Inicia el progreso de las cuentas existentes con su ganancia neta al migrar.
select revendi_private.refresh_path_achievements(owner_id)
from (select distinct owner_id from public.movements where type = 'sale') accounts;
