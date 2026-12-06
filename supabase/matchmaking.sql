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
