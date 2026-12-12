-- Arena Wars: desativa os caminhos antigos de salas manuais.
-- O fluxo online passa a usar somente a fila privada de matchmaking.
-- Esta migração não apaga salas já existentes.

do $$
begin
  if to_regprocedure('public.create_arena_room(text,text,text,text,text,text)') is not null then
    execute 'revoke all on function public.create_arena_room(text, text, text, text, text, text) from public, anon, authenticated';
  end if;

  if to_regprocedure('public.join_arena_room(text,text)') is not null then
    execute 'revoke all on function public.join_arena_room(text, text) from public, anon, authenticated';
  end if;

  -- Função antiga que criava salas públicas para o matchmaking.
  if to_regprocedure('public.find_or_create_arena_match(text,text,text,text)') is not null then
    execute 'revoke all on function public.find_or_create_arena_match(text, text, text, text) from public, anon, authenticated';
  end if;
end
$$;

-- Remove apenas as salas antigas de matchmaking que ainda estavam aguardando.
delete from public.game_rooms
where name = 'Matchmaking 1v1'
  and status = 'waiting';
