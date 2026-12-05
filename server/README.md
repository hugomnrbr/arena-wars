# Arena Wars — servidor dedicado

Este serviço Node.js mantém conexões WebSocket autenticadas para as sessões online do Arena Wars. O Supabase continua responsável por autenticação, perfis, salas e persistência.

## Variáveis de ambiente

- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_ANON_KEY`: chave publicável/anon do Supabase. Nunca use a chave service_role aqui.

## Executar localmente

```bash
cd server
npm install
SUPABASE_URL="https://SEU-PROJETO.supabase.co" SUPABASE_ANON_KEY="SUA_CHAVE_PUBLICA" npm start
```

Health check: `http://localhost:3001/health`

WebSocket: `ws://localhost:3001/ws?roomId=ID_DA_SALA&token=TOKEN_SUPABASE`

## Publicar no Render

O arquivo `render.yaml` na raiz configura o serviço. Crie um Blueprint no Render apontando para este repositório e informe as duas variáveis acima. O Render fornecerá uma URL HTTPS; o WebSocket correspondente usa o mesmo host com o protocolo `wss://`.

## Estado da migração

Esta é a infraestrutura inicial do servidor: autenticação Supabase, validação de participação na sala, conexões persistentes, presença, reconexão e gerenciamento de sessão independente do navegador do anfitrião.

**Ainda não é o motor autoritativo completo do combate.** Nesta etapa, comandos de input/ação são encaminhados entre clientes; física, colisão, terreno destrutível, habilidades, projéteis e dano continuam no motor atual do navegador. A próxima etapa é migrar essas regras para o processo Node.js e só então trocar o fluxo de batalha atual para que nenhum cliente seja autoridade da partida. Não considere o multiplayer migrado até essa etapa ser concluída e testada com dois clientes.
