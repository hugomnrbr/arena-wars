-- Arena Wars: descoberta pública e confiável de salas aguardando jogadores.
-- Execute uma vez no Supabase SQL Editor.
create or replace function public.list_arena_rooms()
returns table (
  id uuid,
  code text,
  name text,
  host_id uuid,
  mode text,
  match_type text,
  balance_mode text,
  map_type text,
  max_players integer,
  status text,
  created_at timestamptz,
  player_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Faça login para consultar as salas públicas.';
  end if;

  return query
  select
    r.id, r.code, r.name, r.host_id, r.mode, r.match_type,
    r.balance_mode, r.map_type, r.max_players, r.status, r.created_at,
    count(rp.user_id)::bigint as player_count
  from public.game_rooms r
  left join public.room_players rp on rp.room_id = r.id
  where r.status = 'waiting'
  group by r.id
  order by r.created_at desc
  limit 25;
end;
$$;

revoke all on function public.list_arena_rooms() from public;
grant execute on function public.list_arena_rooms() to authenticated;
