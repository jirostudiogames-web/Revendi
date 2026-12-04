begin;

alter table public.movements
  add column counts_as_profit boolean not null default false,
  add constraint movements_profit_contribution_only check (not counts_as_profit or type = 'contribution');

grant insert (counts_as_profit) on public.movements to authenticated;


create or replace function revendi_private.validate_movement() returns trigger
language plpgsql set search_path = '' as $$
declare
  lot public.movements;
  pieces_sold bigint;
  cash numeric;
  cash_required numeric;
  prior_id uuid;
begin
  -- Serializa las operaciones de la misma cuenta, incluso desde dispositivos distintos.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.owner_id::text, 0));

  if tg_op = 'UPDATE' then prior_id := old.id; end if;

  if new.ref is not null then
    select * into lot from public.movements
    where owner_id = new.owner_id and id = new.ref and type in ('purchase', 'own');
    if not found then
      raise exception 'El lote seleccionado no existe.' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'UPDATE' and new.type = 'sale' and new.date < lot.date
     and (new.date is distinct from old.date or new.ref is distinct from old.ref) then
    raise exception 'La fecha de la venta no puede ser anterior al lote.' using errcode = '23514';
  end if;

  if new.type = 'sale' and new.order_cost > 0 and not lot.unlimited_stock then
    raise exception 'El costo del encargo solo aplica a artículos por encargo.' using errcode = '23514';
  end if;

  if new.type = 'sale' and not lot.unlimited_stock then
    select coalesce(sum(qty), 0) into pieces_sold from public.movements
    where owner_id = new.owner_id and ref = new.ref and type = 'sale' and id is distinct from prior_id;
    if pieces_sold + new.qty > lot.qty then
      raise exception 'No quedan suficientes piezas para esta venta.' using errcode = '23514';
    end if;
  end if;

  cash_required := case
    when new.type = 'sale' then new.order_cost::numeric - new.amount
    when new.type = 'contribution' then -new.amount::numeric
    when new.type in ('purchase', 'expense', 'withdrawal') and not new.initial_stock then new.amount
    else 0
  end;
  if tg_op = 'UPDATE' then
    cash_required := cash_required + case
      when old.type = 'sale' then old.amount - old.order_cost
      when old.type = 'contribution' then old.amount
      else -old.amount
    end;
  end if;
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

  net_profit := net_profit + coalesce((
    select sum(case when type = 'expense' then -amount else amount end)
    from public.movements where owner_id = account_id and (type = 'expense' or counts_as_profit)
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

create or replace function revendi_private.refresh_path_after_movements() returns trigger
language plpgsql security definer set search_path = '' as $$
declare account_id uuid;
begin
  for account_id in select distinct owner_id from changed_movements
    where type in ('sale', 'expense') or counts_as_profit order by owner_id
  loop
    perform revendi_private.refresh_path_achievements(account_id);
  end loop;
  return null;
end;
$$;

create trigger validate_movement_edit before update on public.movements
  for each row when (old.type in ('sale', 'expense', 'withdrawal', 'contribution'))
  execute function revendi_private.validate_movement();

create function public.revendi_update_movement(movement_id uuid, expected jsonb, changes jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid := auth.uid();
  previous public.movements;
  proposed public.movements;
  saved public.movements;
begin
  if account_id is null then
    raise exception 'Inicia sesión para editar un movimiento.' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));

  select * into previous from public.movements
    where owner_id = account_id and id = movement_id and type in ('sale', 'expense', 'withdrawal', 'contribution')
    for update;
  if not found then
    raise exception 'No se encontró el movimiento.' using errcode = 'P0002';
  end if;
  if not coalesce(
    expected ?& array['date','amount','qty','note','ref','sales_channel_id','order_cost','counts_as_profit']
    and pg_catalog.to_jsonb(previous) @> expected, false
  ) then
    raise exception 'El movimiento cambió en otra sesión. Recarga el historial e inténtalo de nuevo.' using errcode = '40001';
  end if;

  proposed := pg_catalog.jsonb_populate_record(previous, changes);
  if proposed.sales_channel_id is distinct from previous.sales_channel_id
    and proposed.sales_channel_id is not null
    and not exists (
      select 1 from public.revendi_sales_channels
      where owner_id = account_id and id = proposed.sales_channel_id and not archived
    )
  then
    raise exception 'Selecciona un canal de venta activo.' using errcode = '23514';
  end if;

  update public.movements
    set date = proposed.date, amount = proposed.amount, qty = proposed.qty, note = proposed.note,
        ref = proposed.ref, sales_channel_id = proposed.sales_channel_id,
        order_cost = proposed.order_cost, counts_as_profit = proposed.counts_as_profit
    where owner_id = account_id and id = movement_id
    returning * into saved;

  if saved.type in ('sale', 'expense') or previous.counts_as_profit or saved.counts_as_profit then
    perform revendi_private.refresh_path_achievements(account_id);
  end if;
  return pg_catalog.jsonb_build_object(
    'date', saved.date, 'amount', saved.amount, 'qty', saved.qty, 'note', saved.note, 'ref', saved.ref,
    'sales_channel_id', saved.sales_channel_id, 'order_cost', saved.order_cost, 'counts_as_profit', saved.counts_as_profit
  );
end;
$$;

revoke all on function public.revendi_update_movement(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.revendi_update_movement(uuid,jsonb,jsonb) to authenticated;

commit;
