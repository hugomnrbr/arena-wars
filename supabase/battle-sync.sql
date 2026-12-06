-- Arena Wars - Fase 2: transporte seguro de estado e comandos de batalha
-- Execute este arquivo no SQL Editor do Supabase após o schema.sql.

create table if not exists public.arena_battle_state (
  room_id uuid primary key references public.game_rooms(id) on delete cascade,
  host_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0),
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.arena_battle_events (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('input','action','ready')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint arena_battle_event_payload_size check (octet_length(payload::text) <= 12000)
);

create index if not exists arena_battle_events_room_id_id_idx
  on public.arena_battle_events(room_id, id);

alter table public.arena_battle_state enable row level security;
alter table public.arena_battle_events enable row level security;

drop policy if exists "Battle members read state" on public.arena_battle_state;
create policy "Battle members read state"
on public.arena_battle_state for select to authenticated
using (exists (
  select 1 from public.room_players rp
  where rp.room_id = arena_battle_state.room_id and rp.user_id = auth.uid()
));

drop policy if exists "Room host creates battle state" on public.arena_battle_state;
create policy "Room host creates battle state"
on public.arena_battle_state for insert to authenticated
with check (
  host_id = auth.uid()
  and exists (
    select 1 from public.game_rooms gr
    where gr.id = arena_battle_state.room_id and gr.host_id = auth.uid()
  )
);

drop policy if exists "Room host updates battle state" on public.arena_battle_state;
create policy "Room host updates battle state"
on public.arena_battle_state for update to authenticated
using (host_id = auth.uid())
with check (
  host_id = auth.uid()
  and exists (
    select 1 from public.game_rooms gr
    where gr.id = arena_battle_state.room_id and gr.host_id = auth.uid()
  )
);

drop policy if exists "Battle members read events" on public.arena_battle_events;
create policy "Battle members read events"
on public.arena_battle_events for select to authenticated
using (exists (
  select 1 from public.room_players rp
  where rp.room_id = arena_battle_events.room_id and rp.user_id = auth.uid()
));

drop policy if exists "Players send own battle events" on public.arena_battle_events;
create policy "Players send own battle events"
on public.arena_battle_events for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.room_players rp
    where rp.room_id = arena_battle_events.room_id and rp.user_id = auth.uid()
  )
);

grant select, insert, update on public.arena_battle_state to authenticated;
grant select, insert on public.arena_battle_events to authenticated;
grant usage, select on sequence public.arena_battle_events_id_seq to authenticated;

-- Supabase Realtime: estado e comandos chegam aos participantes conectados.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arena_battle_state'
  ) then alter publication supabase_realtime add table public.arena_battle_state; end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arena_battle_events'
  ) then alter publication supabase_realtime add table public.arena_battle_events; end if;
end $$;
