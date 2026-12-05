# Arena Wars

Jogo Arena Wars em HTML, CSS e JavaScript, com preparação para aplicativo Android usando Capacitor.

## Aplicativo Android (APK)

O projeto usa Capacitor para empacotar o jogo web como aplicativo Android. O código original continua na raiz do repositório; a pasta `www/` é criada automaticamente durante o build e não precisa ser enviada ao Git.

### Gerar APK automaticamente pelo GitHub

1. Abra a aba **Actions** deste repositório.
2. Selecione **Build Arena Wars APK**.
3. Clique em **Run workflow** e confirme em **Run workflow**.
4. Aguarde o processo terminar com status verde.
5. Abra a execução concluída, vá em **Artifacts** e baixe `arena-wars-debug-apk`.
6. Extraia o ZIP. O arquivo `app-debug.apk` poderá ser instalado em um aparelho Android para testes.

Também haverá uma nova execução automática quando arquivos centrais do jogo ou da configuração do aplicativo forem atualizados na branch `main`.

### Gerar localmente no Windows

Requisitos: Node.js 20 ou superior, Android Studio e Android SDK instalados.

No terminal, dentro da pasta do projeto:

```bash
npm install
npm run build
npx cap add android
node scripts/set-android-landscape.mjs
npx cap sync android
npx cap open android
```

No Android Studio, aguarde a sincronização do Gradle e use **Build > Build Bundle(s) / APK(s) > Build APK(s)**. O APK de depuração fica em `android/app/build/outputs/apk/debug/app-debug.apk`.

Nas próximas atualizações do jogo, execute:

```bash
npm run android:sync
```

### Observações importantes

- O aplicativo abre o jogo localmente dentro do Android; não depende de abrir o navegador.
- Login, salas e recursos online continuam dependendo de conexão com a internet e da configuração do Supabase.
- A orientação da partida é configurada em paisagem (horizontal).
- O APK gerado pelo fluxo atual é de **depuração**, indicado para testes e instalação manual. Para distribuição pública, será necessário gerar uma versão de lançamento assinada com uma chave de assinatura própria.
- O identificador Android definido para o aplicativo é `com.arenawars.game`.

## Estrutura online

O projeto contém arquivos de autenticação, salas e sincronização com Supabase. A presença desses módulos não significa, por si só, que toda a simulação da batalha já esteja sincronizada. Teste com duas contas/dispositivos antes de considerar o multiplayer pronto.

## Segurança do Supabase

Use somente a chave pública `sb_publishable_...` no cliente. Nunca coloque `sb_secret_...` ou `service_role` no frontend. As tabelas expostas devem manter Row Level Security (RLS) habilitado e políticas revisadas.
