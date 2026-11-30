create table public.revendi_friendships (
  requester_id uuid not null references public.revendi_profiles(user_id) on delete cascade,
  recipient_id uuid not null references public.revendi_profiles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  requested_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester_id, recipient_id),
  check (requester_id <> recipient_id),
  check ((status = 'accepted') = (accepted_at is not null))
);

create unique index revendi_friendships_pair_idx
  on public.revendi_friendships (least(requester_id, recipient_id), greatest(requester_id, recipient_id));
create index revendi_friendships_recipient_idx on public.revendi_friendships (recipient_id, status);

alter table public.revendi_friendships enable row level security;
revoke all on public.revendi_friendships from public, anon, authenticated;
grant select on public.revendi_friendships to authenticated;
create policy revendi_friendships_read_participants on public.revendi_friendships for select to authenticated
using ((select auth.uid()) in (requester_id, recipient_id));

create function public.revendi_find_wizards(search_name text)
returns table(wizard_id uuid, wizard_name text, relationship text)
language sql stable security definer set search_path = '' as $$
  with search as (
    select auth.uid() as account_id, lower(btrim(normalize(coalesce(search_name, ''), NFKC))) as term
  )
  select p.user_id, p.wizard_name,
    case when f.status = 'accepted' then 'friends'
      when f.requester_id = s.account_id then 'sent'
      when f.recipient_id = s.account_id then 'received'
      else 'none'
    end
  from search s
  join public.revendi_profiles p on p.user_id <> s.account_id
  left join public.revendi_friendships f
    on least(f.requester_id, f.recipient_id) = least(s.account_id, p.user_id)
    and greatest(f.requester_id, f.recipient_id) = greatest(s.account_id, p.user_id)
  where s.account_id is not null and char_length(s.term) between 2 and 24
    and strpos(lower(btrim(normalize(p.wizard_name, NFKC))), s.term) > 0
  order by (lower(btrim(normalize(p.wizard_name, NFKC))) = s.term) desc, lower(p.wizard_name), p.user_id
  limit 20;
$$;

create function public.revendi_manage_friend(target_id uuid, action text)
returns void
language plpgsql security definer set search_path = '' as $$
declare account_id uuid := auth.uid();
begin
  if account_id is null or target_id is null or account_id = target_id then
    raise exception 'Selecciona otro mago.' using errcode = '22023';
  end if;

  case action
    when 'send' then
      if not exists(select 1 from public.revendi_profiles where user_id = account_id)
        or not exists(select 1 from public.revendi_profiles where user_id = target_id) then
        raise exception 'Ambos magos necesitan un perfil.' using errcode = '22023';
      end if;
      insert into public.revendi_friendships (requester_id, recipient_id)
      values (account_id, target_id) on conflict do nothing;
    when 'accept' then
      update public.revendi_friendships set status = 'accepted', accepted_at = now()
      where requester_id = target_id and recipient_id = account_id and status = 'pending';
    when 'decline' then
      delete from public.revendi_friendships
      where requester_id = target_id and recipient_id = account_id and status = 'pending';
    when 'cancel' then
      delete from public.revendi_friendships
      where requester_id = account_id and recipient_id = target_id and status = 'pending';
    when 'remove' then
      delete from public.revendi_friendships where status = 'accepted'
        and ((requester_id = account_id and recipient_id = target_id)
          or (requester_id = target_id and recipient_id = account_id));
    else raise exception 'Acción de amistad inválida.' using errcode = '22023';
  end case;
end;
$$;

create function public.revendi_friends_overview()
returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as account_id),
  connections as (
    select case when f.requester_id = m.account_id then f.recipient_id else f.requester_id end as wizard_id,
      f.status, f.requester_id = m.account_id as outgoing, f.requested_at
    from me m
    join public.revendi_friendships f on m.account_id in (f.requester_id, f.recipient_id)
  ),
  competitors as (
    select account_id as wizard_id from me where account_id is not null
    union all
    select wizard_id from connections where status = 'accepted'
  ),
  summaries as (
    select p.user_id as wizard_id, p.wizard_name, p.user_id = m.account_id as is_me,
      progress.level, progress.trophy_count, progress.trophies
    from competitors c
    join public.revendi_profiles p on p.user_id = c.wizard_id
    cross join me m
    cross join lateral (
      select coalesce(max(a.level), 1) as level, count(r.id) as trophy_count,
        coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'icon', r.icon, 'description', r.description)
          order by a.level, r.id) filter (where r.id is not null), '[]'::jsonb) as trophies
      from public.revendi_path_achievements a
      left join public.revendi_path_rewards r on r.path_id = a.path_id and r.level = a.level and r.kind = 'trophy'
      where a.user_id = c.wizard_id and a.path_id = 'mago-0-100k'
    ) progress
  ),
  board as (
    select summaries.*, dense_rank() over (order by level desc, trophy_count desc) as rank from summaries
  )
  select jsonb_build_object(
    'board', coalesce((select jsonb_agg(to_jsonb(b) order by b.rank, lower(b.wizard_name), b.wizard_id) from board b), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('wizard_id', p.user_id, 'wizard_name', p.wizard_name, 'outgoing', c.outgoing)
        order by c.requested_at desc, p.user_id)
      from connections c join public.revendi_profiles p on p.user_id = c.wizard_id
      where c.status = 'pending'
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.revendi_find_wizards(text) from public, anon, authenticated;
revoke all on function public.revendi_manage_friend(uuid, text) from public, anon, authenticated;
revoke all on function public.revendi_friends_overview() from public, anon, authenticated;
grant execute on function public.revendi_find_wizards(text) to authenticated;
grant execute on function public.revendi_manage_friend(uuid, text) to authenticated;
grant execute on function public.revendi_friends_overview() to authenticated;
