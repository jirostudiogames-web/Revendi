create function public.revendi_quote_for_day(quote_day date)
returns table (id bigint, body text, author text, source_url text)
language sql stable security invoker set search_path = '' as $$
  with pool as (
    select q.*, row_number() over (order by q.id) - 1 as position, count(*) over () as pool_size
    from public.revendi_quotes q
  )
  select p.id, p.body, p.author, p.source_url from pool p
  where p.position = mod(mod((quote_day - date '2026-11-30')::bigint, p.pool_size) + p.pool_size, p.pool_size);
$$;
revoke all on function public.revendi_quote_for_day(date) from public, anon, authenticated;
grant execute on function public.revendi_quote_for_day(date) to authenticated;

grant select (local_day) on public.revendi_inbox to authenticated;

create function public.revendi_daily_quote(client_zone text default 'America/Mexico_City')
returns table (id bigint, body text, author text, source_url text)
language sql stable security invoker set search_path = '' as $$
  with calendar as (
    select (now() at time zone coalesce(
      (select p.time_zone from public.revendi_notification_preferences p where p.owner_id = auth.uid()),
      (select z.name from pg_catalog.pg_timezone_names z where z.name = client_zone),
      'America/Mexico_City'
    ))::date as day
  ), delivered as (
    select q.id, q.body, q.author, q.source_url
    from public.revendi_inbox i
    join public.revendi_quotes q on q.id = i.quote_id
    join calendar c on c.day = i.local_day
    where i.owner_id = auth.uid() and i.kind = 'daily'
  )
  select d.id, d.body, d.author, d.source_url from delivered d
  union all
  select q.id, q.body, q.author, q.source_url
  from calendar c cross join lateral public.revendi_quote_for_day(c.day) q
  where not exists (select 1 from delivered);
$$;
revoke all on function public.revendi_daily_quote(text) from public, anon, authenticated;
grant execute on function public.revendi_daily_quote(text) to authenticated;

create or replace function public.revendi_queue_daily() returns void
language sql set search_path = '' as $$
  insert into public.revendi_inbox (owner_id,kind,title,body,quote_id,local_day)
  select p.owner_id,'daily','Tu frase de hoy',q.body,q.id,t.local_now::date
  from public.revendi_notification_preferences p
  cross join lateral (select pg_catalog.now() at time zone p.time_zone as local_now) t
  cross join lateral public.revendi_quote_for_day(t.local_now::date) q
  where p.enabled and t.local_now::time >= p.daily_time
    and p.updated_at at time zone p.time_zone <= t.local_now::date + p.daily_time
    and not exists (select 1 from public.revendi_inbox i where i.owner_id=p.owner_id and i.local_day=t.local_now::date)
  on conflict (owner_id,local_day) do nothing;
$$;
