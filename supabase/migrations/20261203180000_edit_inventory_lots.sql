begin;

create function public.revendi_update_lot(lot_id uuid, expected jsonb, changes jsonb)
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
  if proposed.qty is null or proposed.qty < 1 then
    raise exception 'La cantidad debe ser de al menos una pieza.' using errcode = '23514';
  end if;

  select coalesce(sum(qty), 0), min(date) into sold, first_sale from public.movements
    where owner_id = account_id and ref = lot_id and type = 'sale';
  if proposed.qty < sold then
    raise exception 'La cantidad no puede quedar por debajo de las % piezas vendidas.', sold using errcode = '23514';
  end if;
  if proposed.date is distinct from previous.date and proposed.date > first_sale then
    raise exception 'La fecha del lote no puede ser posterior a su primera venta.' using errcode = '23514';
  end if;

  additional_cash :=
    (case when proposed.type = 'purchase' and not proposed.initial_stock then proposed.amount else 0 end)
    - (case when previous.type = 'purchase' and not previous.initial_stock then previous.amount else 0 end);
  if additional_cash > 0 then
    select coalesce(sum(case when type in ('contribution', 'sale') then amount when initial_stock then 0 else -amount end), 0)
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

revoke all on function public.revendi_update_lot(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.revendi_update_lot(uuid, jsonb, jsonb) to authenticated;

commit;
