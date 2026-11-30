create function public.revendi_delete_lot(lot_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
begin
  if owner is null then
    raise exception 'Inicia sesión para eliminar un lote.' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 0));
  if not exists (
    select 1 from public.movements where owner_id = owner and id = lot_id and type in ('purchase', 'own')
  ) then
    raise exception 'No se encontró el lote.' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.movements where owner_id = owner and ref = lot_id and type = 'sale'
  ) then
    raise exception 'Este lote tiene ventas registradas y no se puede eliminar.' using errcode = '23514';
  end if;

  delete from public.movements where owner_id = owner and ref = lot_id and type = 'expense';
  delete from public.movements where owner_id = owner and id = lot_id;
end;
$$;
revoke all on function public.revendi_delete_lot(uuid) from public, anon, authenticated;
grant execute on function public.revendi_delete_lot(uuid) to authenticated;
