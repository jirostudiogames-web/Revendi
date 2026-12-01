create table public.revendi_sales_channels (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name = btrim(normalize(name, NFKC)) and char_length(name) between 1 and 60),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);

create unique index revendi_sales_channels_owner_name_idx
  on public.revendi_sales_channels (owner_id, lower(name));

alter table public.revendi_sales_channels enable row level security;
revoke all on public.revendi_sales_channels from public, anon, authenticated;
grant select on public.revendi_sales_channels to authenticated;
grant insert (id, name) on public.revendi_sales_channels to authenticated;
grant update (name, archived) on public.revendi_sales_channels to authenticated;

create policy revendi_sales_channels_read_own on public.revendi_sales_channels for select to authenticated
  using (owner_id = (select auth.uid()));
create policy revendi_sales_channels_insert_own on public.revendi_sales_channels for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy revendi_sales_channels_update_own on public.revendi_sales_channels for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

alter table public.movements
  add column sales_channel_id uuid,
  add constraint movements_channel_only_for_sales check (sales_channel_id is null or type = 'sale'),
  add constraint movements_sales_channel_owner_fk foreign key (owner_id, sales_channel_id)
    references public.revendi_sales_channels (owner_id, id) deferrable initially deferred;
grant insert (sales_channel_id) on public.movements to authenticated;

create index movements_owner_sales_channel_idx
  on public.movements (owner_id, sales_channel_id, date)
  where type = 'sale' and sales_channel_id is not null;

create function revendi_private.validate_sales_channel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.sales_channel_id is not null then
    perform 1 from public.revendi_sales_channels
      where owner_id = new.owner_id and id = new.sales_channel_id and not archived
      for share;
    if not found then
      raise exception 'Ese canal no está disponible. Elige otro canal o Sin especificar.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger revendi_validate_sales_channel before insert on public.movements
  for each row execute function revendi_private.validate_sales_channel();
revoke all on function revendi_private.validate_sales_channel() from public, anon, authenticated;
