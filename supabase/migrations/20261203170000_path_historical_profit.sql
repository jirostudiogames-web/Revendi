begin;

-- Impide que una venta ingresada durante el recálculo quede con la regla anterior.
lock table public.movements in share row exclusive mode;

create or replace function revendi_private.refresh_path_achievements(account_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  net_profit numeric;
  has_sale boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));

  select coalesce(sum(sale.total - pg_catalog.round(lot.amount::numeric * sale.pieces / lot.qty)), 0),
    count(*) > 0
  into net_profit, has_sale
  from public.movements lot
  join (
    select ref, sum(amount) as total, sum(qty) as pieces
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

do $$
declare account_id uuid;
begin
  for account_id in
    select distinct owner_id from public.movements where type = 'sale' order by owner_id
  loop
    perform revendi_private.refresh_path_achievements(account_id);
  end loop;
end;
$$;

commit;
