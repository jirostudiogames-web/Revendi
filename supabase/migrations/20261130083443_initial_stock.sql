alter table public.movements
  add column initial_stock boolean not null default false,
  add constraint movements_initial_stock_purchase check (not initial_stock or type = 'purchase');

grant insert (initial_stock) on public.movements to authenticated;

create or replace function revendi_private.validate_movement() returns trigger
language plpgsql set search_path = '' as $$
declare
  lot record;
  pieces_sold bigint;
  cash numeric;
begin
  -- Serializa las operaciones de la misma cuenta, incluso desde dispositivos distintos.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.owner_id::text, 0));

  if new.ref is not null then
    select type, qty into lot from public.movements
    where owner_id = new.owner_id and id = new.ref and type in ('purchase', 'own');
    if not found then
      raise exception 'El lote seleccionado no existe.' using errcode = '23514';
    end if;
  end if;

  if new.type = 'sale' then
    select coalesce(sum(qty), 0) into pieces_sold from public.movements
    where owner_id = new.owner_id and ref = new.ref and type = 'sale';
    if pieces_sold + new.qty > lot.qty then
      raise exception 'No quedan suficientes piezas para esta venta.' using errcode = '23514';
    end if;
  end if;

  if new.type in ('purchase', 'expense', 'withdrawal') and not new.initial_stock then
    select coalesce(sum(case when type in ('contribution', 'sale') then amount when initial_stock then 0 else -amount end), 0)
    into cash from public.movements where owner_id = new.owner_id;
    if new.amount > cash then
      raise exception 'El importe supera el saldo en caja.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
