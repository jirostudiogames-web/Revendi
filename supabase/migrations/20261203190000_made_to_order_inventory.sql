begin;

alter table public.movements
  add column unlimited_stock boolean not null default false,
  add column order_cost bigint not null default 0,
  drop constraint movements_check1,
  drop constraint movements_check3,
  add constraint movements_unlimited_stock_valid check (
    not unlimited_stock or (type = 'own' and minimum_sale_price is null)
  ),
  add constraint movements_stock_quantity_valid check (
    (qty is not null) = (type in ('purchase', 'own', 'sale') and not unlimited_stock)
  ),
  add constraint movements_stock_price_valid check (
    (price is not null) = (type in ('purchase', 'own') and not unlimited_stock)
  ),
  add constraint movements_order_cost_valid check (
    order_cost between 0 and 1000000000000 and (order_cost = 0 or type = 'sale')
  );

grant insert (unlimited_stock, order_cost) on public.movements to authenticated;


create or replace function revendi_private.validate_movement() returns trigger
language plpgsql set search_path = '' as $$
declare
  lot public.movements;
  pieces_sold bigint;
  cash numeric;
  cash_required bigint;
begin
  -- Serializa las operaciones de la misma cuenta, incluso desde dispositivos distintos.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.owner_id::text, 0));

  if new.ref is not null then
    select * into lot from public.movements
    where owner_id = new.owner_id and id = new.ref and type in ('purchase', 'own');
    if not found then
      raise exception 'El lote seleccionado no existe.' using errcode = '23514';
    end if;
  end if;

  if new.type = 'sale' and new.order_cost > 0 and not lot.unlimited_stock then
    raise exception 'El costo del encargo solo aplica a artículos por encargo.' using errcode = '23514';
  end if;

  if new.type = 'sale' and not lot.unlimited_stock then
    select coalesce(sum(qty), 0) into pieces_sold from public.movements
    where owner_id = new.owner_id and ref = new.ref and type = 'sale';
    if pieces_sold + new.qty > lot.qty then
      raise exception 'No quedan suficientes piezas para esta venta.' using errcode = '23514';
    end if;
  end if;

  cash_required := case
    when new.type = 'sale' then new.order_cost - new.amount
    when new.type in ('purchase', 'expense', 'withdrawal') and not new.initial_stock then new.amount
    else 0
  end;
  if cash_required > 0 then
    select coalesce(sum(case when type = 'sale' then amount - order_cost when type = 'contribution' then amount when initial_stock then 0 else -amount end), 0)
    into cash from public.movements where owner_id = new.owner_id;
    if cash_required > cash then
      raise exception 'El importe supera el saldo en caja.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function revendi_private.refresh_path_achievements(account_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  net_profit numeric;
  has_sale boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));

  select coalesce(sum(sale.total - case when lot.unlimited_stock then 0 else pg_catalog.round(lot.amount::numeric * sale.pieces / lot.qty) end), 0),
    count(*) > 0
  into net_profit, has_sale
  from public.movements lot
  join (
    select ref, sum(amount - order_cost) as total, sum(qty) as pieces
    from public.movements where owner_id = account_id and type = 'sale' group by ref
  ) sale on sale.ref = lot.id
  where lot.owner_id = account_id and lot.type in ('purchase', 'own');

  net_profit := net_profit - coalesce((
    select sum(amount) from public.movements where owner_id = account_id and type = 'expense'
  ), 0);

  insert into public.revendi_path_achievements (user_id, path_id, level)
    select account_id, level.path_id, level.level
    from public.revendi_path_levels level
    join public.revendi_paths path on path.id = level.path_id
    where has_sale and net_profit >= path.start_profit
      and (
        level.profit_cents is null or net_profit >= level.profit_cents
      )
  on conflict (user_id, path_id, level) do nothing;

  -- La primera venta cuenta aunque la ganancia histórica sea negativa.
  if has_sale then
    insert into public.revendi_path_achievements (user_id, path_id, level)
      select account_id, level.path_id, level.level
      from public.revendi_path_levels level
      join public.revendi_paths path on path.id = level.path_id
      where path.start_profit = 0 and level.profit_cents is null
    on conflict (user_id, path_id, level) do nothing;
  end if;
end;
$$;

create or replace function public.revendi_update_lot(lot_id uuid, expected jsonb, changes jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid := auth.uid();
  previous public.movements;
  proposed public.movements;
  saved public.movements;
  sold bigint;
  first_sale date;
  additional_cash bigint;
  cash numeric;
begin
  if account_id is null then
    raise exception 'Inicia sesión para editar un lote.' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));
  select * into previous from public.movements
    where owner_id = account_id and id = lot_id and type in ('purchase', 'own')
    for update;
  if not found then
    raise exception 'No se encontró el lote.' using errcode = 'P0002';
  end if;

  if not coalesce(
    expected ?& array['name','date','type','initial_stock','qty','amount','price','minimum_sale_price','note']
    and pg_catalog.to_jsonb(previous) @> expected, false
  ) then
    raise exception 'El lote cambió en otra sesión. Recarga el inventario e inténtalo de nuevo.' using errcode = '40001';
  end if;

  proposed := pg_catalog.jsonb_populate_record(previous, changes);
  if proposed.type is null or proposed.type not in ('purchase', 'own') then
    raise exception 'Selecciona un tipo de inventario válido.' using errcode = '23514';
  end if;
  if not previous.unlimited_stock and (proposed.qty is null or proposed.qty < 1) then
    raise exception 'La cantidad debe ser de al menos una pieza.' using errcode = '23514';
  end if;

  select coalesce(sum(qty), 0), min(date) into sold, first_sale from public.movements
    where owner_id = account_id and ref = lot_id and type = 'sale';
  if not previous.unlimited_stock and proposed.qty < sold then
    raise exception 'La cantidad no puede quedar por debajo de las % piezas vendidas.', sold using errcode = '23514';
  end if;
  if proposed.date is distinct from previous.date and proposed.date > first_sale then
    raise exception 'La fecha del lote no puede ser posterior a su primera venta.' using errcode = '23514';
  end if;

  additional_cash :=
    (case when proposed.type = 'purchase' and not proposed.initial_stock then proposed.amount else 0 end)
    - (case when previous.type = 'purchase' and not previous.initial_stock then previous.amount else 0 end);
  if additional_cash > 0 then
    select coalesce(sum(case when type = 'sale' then amount - order_cost when type = 'contribution' then amount when initial_stock then 0 else -amount end), 0)
      into cash from public.movements where owner_id = account_id;
    if additional_cash > cash then
      raise exception 'La diferencia de costo supera el saldo disponible en caja.' using errcode = '23514';
    end if;
  end if;

  update public.movements
    set name = proposed.name, date = proposed.date, type = proposed.type, initial_stock = proposed.initial_stock,
        qty = proposed.qty, amount = proposed.amount, price = proposed.price,
        minimum_sale_price = proposed.minimum_sale_price, note = proposed.note
    where owner_id = account_id and id = lot_id
    returning * into saved;

  if sold > 0 and (previous.qty <> saved.qty or previous.amount <> saved.amount) then
    perform revendi_private.refresh_path_achievements(account_id);
  end if;
  return pg_catalog.jsonb_build_object(
    'name', saved.name, 'date', saved.date, 'type', saved.type, 'initial_stock', saved.initial_stock,
    'qty', saved.qty, 'amount', saved.amount, 'price', saved.price,
    'minimum_sale_price', saved.minimum_sale_price, 'note', saved.note
  );
end;
$$;

commit;
