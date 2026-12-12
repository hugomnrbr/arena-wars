-- Arena Wars: desativa permanentemente os caminhos antigos de salas manuais.
-- O fluxo online passa a usar somente a fila privada de matchmaking.
-- Nenhuma tabela ou sala existente é apagada por esta migração.

revoke all on function public.create_arena_room(text, text, text, text, text, text)
  from public, anon, authenticated;

revoke all on function public.join_arena_room(text, text)
  from public, anon, authenticated;

-- Função legada de matchmaking que criava game_rooms públicas.
revoke all on function public.find_or_create_arena_match(text, text, text, text)
  from public, anon, authenticated;

-- Mantém a fila privada de matchmaking disponível para contas autenticadas.
grant execute on function public.join_arena_matchmaking(text, text, text, text)
  to authenticated;
grant execute on function public.get_arena_match_status()
  to authenticated;
grant execute on function public.get_arena_match_session(uuid)
  to authenticated;
grant execute on function public.leave_arena_matchmaking()
  to authenticated;

-- Limpa somente as salas antigas de matchmaking que ficaram aguardando.
delete from public.game_rooms
where name = 'Matchmaking 1v1'
  and status = 'waiting';
