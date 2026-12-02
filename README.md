# Arena Wars

Jogo web Arena Wars. O pacote original recebido contém:
- `index.html`
- `style.css`
- `game.js`

## Estrutura online (fase 1)
- Supabase Auth: contas de jogadores.
- `profiles`: perfil e progresso da conta.
- `game_rooms` e `room_players`: salas e participantes.
- Supabase Realtime: atualização dos participantes e estado das salas.

## Configuração
1. Envie os três arquivos originais do jogo para a raiz deste repositório (ou mantenha-os juntos na mesma pasta e ajuste os caminhos).
2. No Supabase Dashboard, abra **SQL Editor** e execute `supabase/schema.sql`.
3. Em **Authentication > URL Configuration**, configure a URL pública do jogo e as URLs de redirecionamento.
4. Use somente a chave `sb_publishable_...` no navegador. Nunca coloque `sb_secret_...` ou `service_role` no frontend.

## Estado do desenvolvimento
O esquema SQL desta fase prepara autenticação, perfil persistente e salas. A lógica atual do jogo ainda usa salas locais/bots e precisa ser ligada às RPCs e ao Realtime antes de ser considerada multiplayer. Não anunciar partidas como online até essa integração estar concluída e testada com dois navegadores/contas.

## Segurança
Todas as tabelas expostas usam Row Level Security. Leia e revise as políticas antes de adicionar permissões novas.
