begin;

create table public.movements (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type text not null check (type in ('contribution', 'purchase', 'own', 'sale', 'expense', 'withdrawal')),
  date date not null,
  created_at timestamptz not null default clock_timestamp(),
  amount bigint not null check (amount between 0 and 1000000000000),
  qty integer check (qty > 0),
  name text check (char_length(btrim(name)) between 1 and 100),
  price bigint check (price between 1 and 1000000000000),
  note text not null default '' check (char_length(note) <= 200),
  ref uuid,
  unique (owner_id, id),
  foreign key (owner_id, ref) references public.movements(owner_id, id),
  check ((type = 'own' and amount = 0) or (type <> 'own' and amount > 0)),
  check ((qty is not null) = (type in ('purchase', 'own', 'sale'))),
  check ((name is not null) = (type in ('purchase', 'own'))),
  check ((price is not null) = (type in ('purchase', 'own'))),
  check ((type <> 'sale' or ref is not null) and (ref is null or type in ('sale', 'expense'))),
  check (type <> 'sale' or amount % qty = 0)
);

create index movements_owner_history_idx on public.movements(owner_id, created_at, id);
create index movements_owner_ref_idx on public.movements(owner_id, ref);

alter table public.movements enable row level security;
revoke all on public.movements from public, anon, authenticated;
grant select on public.movements to authenticated;
grant insert (id, type, date, amount, qty, name, price, note, ref) on public.movements to authenticated;

create policy movements_read_own on public.movements for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy movements_insert_own on public.movements for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create schema if not exists revendi_private;
revoke all on schema revendi_private from public, anon, authenticated;

create function revendi_private.validate_movement() returns trigger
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

  if new.type in ('purchase', 'expense', 'withdrawal') then
    select coalesce(sum(case when type in ('contribution', 'sale') then amount else -amount end), 0)
    into cash from public.movements where owner_id = new.owner_id;
    if new.amount > cash then
      raise exception 'El importe supera el saldo en caja.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function revendi_private.validate_movement() from public, anon, authenticated;
create trigger validate_movement before insert on public.movements
  for each row execute function revendi_private.validate_movement();

commit;
