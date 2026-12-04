begin;

alter table public.movements
  add column minimum_sale_price bigint,
  add constraint movements_minimum_sale_price_valid check (
    minimum_sale_price is null or
    (type in ('purchase', 'own') and minimum_sale_price between 1 and price)
  );

grant insert (minimum_sale_price) on public.movements to authenticated;
grant update (price, minimum_sale_price) on public.movements to authenticated;

create policy movements_update_lot_prices on public.movements for update to authenticated
  using (owner_id = (select auth.uid()) and type in ('purchase', 'own'))
  with check (owner_id = (select auth.uid()) and type in ('purchase', 'own'));

commit;
