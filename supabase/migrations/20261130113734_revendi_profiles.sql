create table public.revendi_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  wizard_name text not null check (char_length(btrim(normalize(wizard_name, NFKC))) between 3 and 24),
  birth_date date check (birth_date is null or (isfinite(birth_date) and birth_date <= current_date)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index revendi_profiles_wizard_name_unique
  on public.revendi_profiles (lower(btrim(normalize(wizard_name, NFKC))));

alter table public.revendi_profiles enable row level security;
revoke all on public.revendi_profiles from public, anon, authenticated;
grant select on public.revendi_profiles to authenticated;
grant insert (user_id, display_name, wizard_name, birth_date) on public.revendi_profiles to authenticated;
grant update (display_name, wizard_name, birth_date, updated_at) on public.revendi_profiles to authenticated;

create policy profiles_read_own on public.revendi_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy profiles_insert_own on public.revendi_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy profiles_update_own on public.revendi_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.revendi_save_profile(profile_name text, profile_wizard_name text, profile_birth_date date default null)
returns public.revendi_profiles
language plpgsql security invoker set search_path = '' as $$
declare
  owner uuid := auth.uid();
  saved public.revendi_profiles;
begin
  if owner is null then raise exception 'Inicia sesión para guardar tu perfil.' using errcode = '42501'; end if;
  insert into public.revendi_profiles (user_id, display_name, wizard_name, birth_date)
    values (owner, pg_catalog.btrim(profile_name), pg_catalog.btrim(normalize(profile_wizard_name, NFKC)), profile_birth_date)
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    wizard_name = excluded.wizard_name,
    birth_date = excluded.birth_date,
    updated_at = pg_catalog.now()
  returning * into saved;
  return saved;
end;
$$;
revoke all on function public.revendi_save_profile(text,text,date) from public, anon, authenticated;
grant execute on function public.revendi_save_profile(text,text,date) to authenticated;
