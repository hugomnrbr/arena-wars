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

Foi adicionado `src/battle-engine.js`, um primeiro módulo de simulação compatível com Node.js e sem dependência de DOM/Canvas. Ele contém:
- geração do terreno para os seis mapas;
- colisão e física básica de movimento, gravidade, salto e dash;
- projéteis, explosão, dano, destruição de terreno e checagem de vencedor;
- validação de jogador por identidade da sessão e snapshots versionados.

Os testes automatizados ficam em `src/battle-engine.test.js`. Execute com:

```bash
npm test
```

**Importante:** este é o primeiro bloco extraído, ainda não conectado ao WebSocket de produção. O fluxo atual do jogo continua usando o anfitrião como simulador. Antes de ativar o motor novo, ainda precisamos integrar os dados reais de classes/equipamentos/habilidades, sincronizar o terreno e migrar os comandos dos clientes para o servidor. Não considere a migração autoritativa concluída até essa integração ser testada com dois clientes.
