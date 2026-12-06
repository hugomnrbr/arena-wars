# Arena Wars — servidor dedicado

Este serviço Node.js mantém conexões WebSocket autenticadas e sessões 1v1 simuladas no servidor. O Supabase continua responsável por autenticação, perfis, salas e persistência.

## Variáveis de ambiente

- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_ANON_KEY`: chave publicável/anon do Supabase. Nunca use a chave service_role no navegador ou neste serviço.

## Executar localmente

```bash
cd server
npm install
SUPABASE_URL="https://SEU-PROJETO.supabase.co" SUPABASE_ANON_KEY="SUA_CHAVE_PUBLICA" npm start
```

Health check: `http://localhost:3001/health`

WebSocket: `ws://localhost:3001/ws?roomId=ID_DA_SALA&token=TOKEN_SUPABASE`

## Estado da migração autoritativa

O servidor agora cria e executa a simulação 1v1 em ciclo fixo de 30 Hz:
- valida no Supabase os dois membros reais da sala antes de criar a batalha;
- associa cada entrada ao usuário autenticado, não ao papel de anfitrião;
- controla movimento, pulo, dash, cooldowns, disparos, projéteis, colisões, explosões, dano, escudos, cura e habilidades ativas permitidas;
- aceita a barra de habilidades e atributos informados por cada cliente, mas limita valores e tipos no servidor;
- calcula o vencedor no servidor e envia snapshots aos dois clientes;
- sincroniza vento e eventos de destruição do terreno;
- ignora entradas antigas após 500 ms sem atualização;
- rejeita snapshots enviados pelo anfitrião depois que a sessão autoritativa começa;
- mantém a sessão ativa quando o criador desconecta, permitindo ao adversário continuar.

Os clientes enviam comandos a cada 50 ms e, depois do evento `authoritative_started`, deixam de executar física/combate local: ambos aplicam os estados oficiais do Render. O terreno inicial é gerado com os mesmos perfis de mapa nos dois lados, e as crateras são replicadas pelos eventos do servidor.

## Testes

```bash
npm test
```

O workflow `.github/workflows/server-tests.yml` verifica sintaxe dos scripts do servidor e do navegador e executa os testes automatizados. Não considere a partida validada em produção até testar duas contas em dois dispositivos contra o Render.

## Limitações que ainda precisam de validação

Os atributos e equipamentos ainda são enviados pelo cliente que controla aquele personagem; o servidor limita os valores permitidos, mas essa etapa não substitui a leitura confiável do inventário no banco e ainda não é proteção completa contra trapaças. A física, colisões, dano, habilidades, vento e destruição do terreno são calculados no servidor. A fidelidade fina de animações/efeitos e o equilíbrio de atributos precisam ser ajustados após teste real em PC e celular.
