-- Matchmaking privado 1v1: não cria registros em game_rooms nem room_players.
create table if not exists public.arena_matchmaking_queue (
  user_id uuid primary key references auth.users(id) on delete cascade,
  queue_key text not null,
  match_type text not null default 'normal',
  balance_mode text not null default 'standard',
  map_type text not null default 'classic',
  class_id text not null default 'assassin',
  created_at timestamptz not null default now()
);

create index if not exists arena_matchmaking_queue_lookup
  on public.arena_matchmaking_queue(queue_key, created_at);

create table if not exists public.arena_match_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid not null references auth.users(id) on delete cascade,
  host_class_id text not null default 'assassin',
  guest_class_id text not null default 'assassin',
  match_type text not null default 'normal',
  balance_mode text not null default 'standard',
  map_type text not null default 'classic',
  status text not null default 'waiting' check (status in ('waiting','active','finished','cancelled')),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists arena_match_sessions_players
  on public.arena_match_sessions(host_id, guest_id, status);

alter table public.arena_matchmaking_queue enable row level security;
alter table public.arena_match_sessions enable row level security;
revoke all on public.arena_matchmaking_queue from anon, authenticated;
revoke all on public.arena_match_sessions from anon, authenticated;

create or replace function public.arena_match_payload(p_session_id uuid)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', s.id,
    'host_id', s.host_id,
    'status', s.status,
    'mode', '1v1',
    'name', 'Arena 1v1',
    'match_type', s.match_type,
    'balance_mode', s.balance_mode,
    'map_type', s.map_type,
    'max_players', 2,
    'players', jsonb_build_array(
      jsonb_build_object('userId', s.host_id, 'team', 0, 'classId', s.host_class_id,
        'name', coalesce(nullif(ph.username,''), 'Jogador 1')),
      jsonb_build_object('userId', s.guest_id, 'team', 1, 'classId', s.guest_class_id,
        'name', coalesce(nullif(pg.username,''), 'Jogador 2'))
    )
  )
  from public.arena_match_sessions s
  left join public.profiles ph on ph.id = s.host_id
  left join public.profiles pg on pg.id = s.guest_id
  where s.id = p_session_id;
$$;

create or replace function public.join_arena_matchmaking(
  p_match_type text default 'normal',
  p_balance_mode text default 'standard',
  p_map_type text default 'classic',
  p_class_id text default 'assassin'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  qkey text;
  opponent public.arena_matchmaking_queue;
  new_session uuid;
begin
  if uid is null then raise exception 'É necessário entrar na conta.'; end if;
  if coalesce(p_match_type,'normal') not in ('normal','ranked') then raise exception 'Tipo de partida inválido.'; end if;
  qkey := concat_ws('|','1v1',coalesce(p_match_type,'normal'),coalesce(p_balance_mode,'standard'),coalesce(p_map_type,'classic'));
  perform pg_advisory_xact_lock(hashtextextended(qkey,0));

  -- Remove uma busca anterior do próprio jogador para impedir entradas duplicadas.
  delete from public.arena_matchmaking_queue where user_id = uid;

  select * into opponent
  from public.arena_matchmaking_queue
  where queue_key = qkey and user_id <> uid
  order by created_at
  limit 1
  for update skip locked;

  if found then
    delete from public.arena_matchmaking_queue where user_id = opponent.user_id;
    insert into public.arena_match_sessions(
      host_id, guest_id, host_class_id, guest_class_id,
      match_type, balance_mode, map_type
    ) values (
      opponent.user_id, uid, opponent.class_id, coalesce(nullif(p_class_id,''),'assassin'),
      coalesce(p_match_type,'normal'), coalesce(p_balance_mode,'standard'), coalesce(p_map_type,'classic')
    ) returning id into new_session;

    return jsonb_build_object('status','matched','match',public.arena_match_payload(new_session));
  end if;

  insert into public.arena_matchmaking_queue(user_id,queue_key,match_type,balance_mode,map_type,class_id)
  values(uid,qkey,coalesce(p_match_type,'normal'),coalesce(p_balance_mode,'standard'),
    coalesce(p_map_type,'classic'),coalesce(nullif(p_class_id,''),'assassin'))
  on conflict(user_id) do update set queue_key=excluded.queue_key,
    match_type=excluded.match_type,balance_mode=excluded.balance_mode,
    map_type=excluded.map_type,class_id=excluded.class_id,created_at=now();

  return jsonb_build_object('status','waiting');
end;
$$;

create or replace function public.get_arena_match_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  found_session uuid;
begin
  if auth.uid() is null then raise exception 'É necessário entrar na conta.'; end if;
  select id into found_session
  from public.arena_match_sessions
  where auth.uid() in (host_id,guest_id) and status in ('waiting','active')
  order by created_at desc limit 1;

  if found_session is not null then
    return jsonb_build_object('status','matched','match',public.arena_match_payload(found_session));
  end if;

  if exists(select 1 from public.arena_matchmaking_queue where user_id=auth.uid()) then
    return jsonb_build_object('status','waiting');
  end if;
  return jsonb_build_object('status','not_found');
end;
$$;

create or replace function public.get_arena_match_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'É necessário entrar na conta.'; end if;
  if not exists(select 1 from public.arena_match_sessions
    where id=p_session_id and auth.uid() in (host_id,guest_id)
      and status in ('waiting','active')) then
    raise exception 'Sessão privada não encontrada ou acesso negado.';
  end if;
  return public.arena_match_payload(p_session_id);
end;
$$;

create or replace function public.leave_arena_matchmaking()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'É necessário entrar na conta.'; end if;
  delete from public.arena_matchmaking_queue where user_id=auth.uid();
  update public.arena_match_sessions
    set status='cancelled', finished_at=now()
    where auth.uid() in (host_id,guest_id) and status='waiting';
end;
$$;

grant execute on function public.join_arena_matchmaking(text,text,text,text) to authenticated;
grant execute on function public.get_arena_match_status() to authenticated;
grant execute on function public.get_arena_match_session(uuid) to authenticated;
grant execute on function public.leave_arena_matchmaking() to authenticated;

-- Remove entradas antigas do matchmaking que foram criadas como salas públicas.
delete from public.game_rooms
where name = 'Matchmaking 1v1' and status = 'waiting';
