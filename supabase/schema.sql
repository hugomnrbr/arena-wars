-- Arena Wars - Supabase schema (fase 1)
-- Execute no SQL Editor do projeto Supabase.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 20),
  avatar_url text,
  account_level integer not null default 1 check (account_level between 1 and 100),
  account_xp integer not null default 0 check (account_xp >= 0),
  gold integer not null default 450 check (gold >= 0),
  rank_points integer not null default 0 check (rank_points >= 0),
  game_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 1 and 40),
  host_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('1v1','2v2','3v3','4v4')),
  match_type text not null default 'normal' check (match_type in ('normal','ranked')),
  balance_mode text not null default 'standard' check (balance_mode in ('standard','balanced')),
  map_type text not null default 'classic',
  status text not null default 'waiting' check (status in ('waiting','playing','finished','cancelled')),
  max_players integer not null check (max_players in (2,4,6,8)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.room_players (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  team smallint not null default 0 check (team in (0,1)),
  class_id text not null default 'assassin',
  is_ready boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (room_id,user_id)
);

create table if not exists public.match_results (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.game_rooms(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null,
  result text not null check (result in ('win','loss','draw')),
  rank_delta integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists game_rooms_status_created_idx on public.game_rooms(status,created_at desc);
create index if not exists room_players_user_idx on public.room_players(user_id);
create index if not exists match_results_user_created_idx on public.match_results(user_id,created_at desc);

alter table public.profiles enable row level security;
alter table public.game_rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.match_results enable row level security;

-- Perfis: todos podem ler nomes públicos; cada jogador só altera o próprio perfil.
drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable" on public.profiles for select to authenticated using (true);
drop policy if exists "Players insert own profile" on public.profiles;
create policy "Players insert own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Players update own profile" on public.profiles;
create policy "Players update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Salas abertas podem ser listadas por jogadores autenticados.
drop policy if exists "Authenticated can view waiting rooms" on public.game_rooms;
create policy "Authenticated can view waiting rooms" on public.game_rooms for select to authenticated using (status = 'waiting' or host_id = auth.uid() or exists (select 1 from public.room_players rp where rp.room_id = id and rp.user_id = auth.uid()));
drop policy if exists "Players create own rooms" on public.game_rooms;
create policy "Players create own rooms" on public.game_rooms for insert to authenticated with check (host_id = auth.uid());
drop policy if exists "Host updates own room" on public.game_rooms;
create policy "Host updates own room" on public.game_rooms for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());
drop policy if exists "Host deletes own room" on public.game_rooms;
create policy "Host deletes own room" on public.game_rooms for delete to authenticated using (host_id = auth.uid());

-- Participantes veem os membros da sala em que estão. Cada usuário entra/sai por si.
create or replace function public.is_arena_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.room_players
    where room_id = p_room_id and user_id = auth.uid()
  );
$$;
grant execute on function public.is_arena_room_member(uuid) to authenticated;

drop policy if exists "Room members view players" on public.room_players;
drop policy if exists "Authenticated can view room participants" on public.room_players;
create policy "Authenticated can view room participants" on public.room_players for select to authenticated using (true);
drop policy if exists "Players join as themselves" on public.room_players;
create policy "Players join as themselves" on public.room_players for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Players update own membership" on public.room_players;
create policy "Players update own membership" on public.room_players for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Players leave own membership" on public.room_players;
create policy "Players leave own membership" on public.room_players for delete to authenticated using (user_id = auth.uid());

-- Histórico individual: somente o dono consulta; gravação ficará restrita ao backend/RPC na fase de resultados.
drop policy if exists "Players read own match history" on public.match_results;
create policy "Players read own match history" on public.match_results for select to authenticated using (user_id = auth.uid());

grant select, insert on public.profiles to authenticated;
grant update (username, avatar_url) on public.profiles to authenticated;
grant select, delete on public.game_rooms to authenticated;
grant select, delete on public.room_players to authenticated;
grant select on public.match_results to authenticated;

-- Cria automaticamente um perfil ao registrar uma conta.
create or replace function public.handle_new_arena_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_name text;
begin
  chosen_name := coalesce(nullif(new.raw_user_meta_data ->> 'username',''), 'Guerreiro_' || substr(new.id::text,1,6));
  insert into public.profiles (id, username)
  values (new.id, chosen_name)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_arena_user_created on auth.users;
create trigger on_arena_user_created
after insert on auth.users
for each row execute procedure public.handle_new_arena_user();

-- Criação de sala com código único e entrada do anfitrião numa única transação.
create or replace function public.create_arena_room(
  p_name text,
  p_mode text,
  p_match_type text default 'normal',
  p_balance_mode text default 'standard',
  p_map_type text default 'classic',
  p_class_id text default 'assassin'
)
returns public.game_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  new_room public.game_rooms;
  room_code text;
  cap integer;
begin
  if auth.uid() is null then raise exception 'É necessário entrar na conta.'; end if;
  if p_mode not in ('1v1','2v2','3v3','4v4') then raise exception 'Modo inválido.'; end if;
  cap := (substring(p_mode from 1 for 1)::integer) * 2;
  room_code := 'AW-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.game_rooms(code,name,host_id,mode,match_type,balance_mode,map_type,max_players)
  values (room_code,left(coalesce(nullif(trim(p_name),''),'Sala Arena'),40),auth.uid(),p_mode,p_match_type,p_balance_mode,p_map_type,cap)
  returning * into new_room;
  insert into public.room_players(room_id,user_id,team,class_id)
  values (new_room.id,auth.uid(),0,coalesce(nullif(p_class_id,''),'assassin'));
  return new_room;
end;
$$;

-- Entrada atômica: impede exceder o limite da sala.
create or replace function public.join_arena_room(p_code text, p_class_id text default 'assassin')
returns public.game_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.game_rooms;
  current_count integer;
  chosen_team smallint;
begin
  if auth.uid() is null then raise exception 'É necessário entrar na conta.'; end if;
  select * into target from public.game_rooms where code = upper(trim(p_code)) and status = 'waiting' for update;
  if not found then raise exception 'Sala não encontrada ou partida já iniciada.'; end if;
  if exists(select 1 from public.room_players where room_id = target.id and user_id = auth.uid()) then return target; end if;
  select count(*) into current_count from public.room_players where room_id = target.id;
  if current_count >= target.max_players then raise exception 'Sala cheia.'; end if;
  select case when count(*) filter (where team=0) <= count(*) filter (where team=1) then 0 else 1 end
    into chosen_team from public.room_players where room_id = target.id;
  insert into public.room_players(room_id,user_id,team,class_id)
  values(target.id,auth.uid(),chosen_team,coalesce(nullif(p_class_id,''),'assassin'));
  return target;
end;
$$;

grant execute on function public.create_arena_room(text,text,text,text,text,text) to authenticated;
grant execute on function public.join_arena_room(text,text) to authenticated;

-- Habilita eventos Postgres Changes para as duas tabelas, sem duplicar publicação.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_rooms'
  ) then alter publication supabase_realtime add table public.game_rooms; end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_players'
  ) then alter publication supabase_realtime add table public.room_players; end if;
end $$;


-- Atomic 1v1 matchmaking. Run once in Supabase SQL Editor.
create or replace function public.find_or_create_arena_match(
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
  target public.game_rooms;
  created boolean := false;
  queue_key text;
begin
  if auth.uid() is null then
    raise exception 'É necessário entrar na conta.';
  end if;

  queue_key := concat_ws('|', '1v1', coalesce(p_match_type,'normal'),
    coalesce(p_balance_mode,'standard'), coalesce(p_map_type,'classic'));

  -- Serializa a operação por fila: dois jogadores simultâneos nunca criam
  -- duas salas vazias para a mesma combinação de modo e mapa.
  perform pg_advisory_xact_lock(hashtextextended(queue_key, 0));

  select gr.* into target
  from public.game_rooms gr
  where gr.name = 'Matchmaking 1v1'
    and gr.status = 'waiting'
    and gr.mode = '1v1'
    and gr.match_type = coalesce(p_match_type,'normal')
    and gr.balance_mode = coalesce(p_balance_mode,'standard')
    and gr.map_type = coalesce(p_map_type,'classic')
    and gr.host_id <> auth.uid()
    and gr.max_players = 2
    and (select count(*) from public.room_players rp where rp.room_id = gr.id) = 1
  order by gr.created_at asc
  limit 1
  for update of gr;

  if found then
    target := public.join_arena_room(target.code, coalesce(nullif(p_class_id,''),'assassin'));
  else
    target := public.create_arena_room(
      'Matchmaking 1v1', '1v1',
      coalesce(p_match_type,'normal'),
      coalesce(p_balance_mode,'standard'),
      coalesce(p_map_type,'classic'),
      coalesce(nullif(p_class_id,''),'assassin')
    );
    created := true;
  end if;

  return jsonb_build_object('room', to_jsonb(target), 'is_host', created);
end;
$$;

grant execute on function public.find_or_create_arena_match(text,text,text,text) to authenticated;
