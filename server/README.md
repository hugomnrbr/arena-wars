# Arena Wars — servidor dedicado

Este serviço Node.js mantém conexões WebSocket autenticadas e sessões de simulação do Arena Wars. O Supabase continua responsável por autenticação, perfis, salas e persistência.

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

O módulo `src/battle-engine.js` foi conectado ao processo do servidor:
- ao receber o comando de início do anfitrião, o servidor consulta os membros reais da sala via RLS do Supabase e confere os dois IDs;
- o servidor cria uma sessão 1v1 própria, sem aceitar atributos de combate enviados pelo navegador;
- os comandos de entrada recebidos são associados ao usuário autenticado;
- o servidor executa a simulação em ciclo fixo de 30 atualizações por segundo;
- snapshots são emitidos como `authoritative_state`, e o resultado como `authoritative_result`;
- comandos antigos são neutralizados após 500 ms sem atualização, e pulo/dash/habilidade usam detecção de novo pressionamento.

O motor básico inclui terreno para seis mapas, física inicial, projéteis, explosões, dano, destruição de terreno e condição de vitória. Os testes ficam em `src/battle-engine.test.js` e são executados por `npm test`; o workflow `.github/workflows/server-tests.yml` também executa essa suíte no GitHub Actions.

**A migração ainda não está concluída no cliente:** o jogo atual continua usando o anfitrião para a simulação visual/combatente e os snapshots antigos continuam temporariamente aceitos. O motor do servidor está em execução paralela (shadow mode), e o cliente já recebe os eventos novos, mas ainda não aplica esses snapshots como fonte oficial. Também faltam carregar atributos reais de classe/equipamentos/habilidades e sincronizar o terreno destrutível completo. Não desative o caminho antigo antes da próxima etapa de integração e do teste com dois dispositivos.
