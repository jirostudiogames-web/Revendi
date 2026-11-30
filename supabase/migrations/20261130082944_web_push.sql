create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) between 1 and 2048),
  owner_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) = 87),
  auth text not null check (char_length(auth) = 22),
  created_at timestamptz not null default now(),
  last_test_at timestamptz
);
create index push_subscriptions_owner_idx on public.push_subscriptions(owner_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;

-- The Edge Function initializes a single stable key pair on its first signed-in request.
create function public.revendi_push_keys(candidate jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare keys jsonb;
begin
  select decrypted_secret::jsonb into keys from vault.decrypted_secrets where name = 'revendi_web_push_v1';
  if keys is not null or candidate is null then return keys; end if;
  perform pg_catalog.pg_advisory_xact_lock(643210853621::bigint);
  select decrypted_secret::jsonb into keys from vault.decrypted_secrets where name = 'revendi_web_push_v1';
  if keys is not null then return keys; end if;
  perform vault.create_secret(candidate::text, 'revendi_web_push_v1', 'Revendi Web Push credentials');
  return candidate;
end;
$$;
revoke all on function public.revendi_push_keys(jsonb) from public, anon, authenticated;
grant execute on function public.revendi_push_keys(jsonb) to service_role;
