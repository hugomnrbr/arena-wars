(() => {
  "use strict";

  const config = window.ARENA_SUPABASE_CONFIG;
  if (!config || !window.supabase || !config.url || !config.anonKey) {
    console.error("[Arena Wars] Supabase não foi carregado. Confira os scripts e supabase-config.js.");
    return;
  }

  const client = window.supabase.createClient(config.url, config.anonKey);
  window.arenaSupabase = client;
  window.arenaOnlineUser = null;

  const style = document.createElement("style");
  style.textContent = `
    #arena-account-button{white-space:nowrap}
    #arena-auth-overlay{position:fixed;inset:0;z-index:10020;background:rgba(3,10,28,.94);display:none;align-items:center;justify-content:center;padding:16px}
    html.auth-required #game-shell{visibility:hidden!important;pointer-events:none!important}
    html.auth-required #arena-auth-overlay{display:flex!important}
    html.auth-required #arena-auth-close{display:none!important}
    #arena-auth-card{max-height:94vh;overflow:auto}
    #arena-auth-card .auth-required-note{font-weight:900;color:#ffd43b;margin:0 0 12px}
    #arena-auth-tabs button[aria-selected="true"]{outline:3px solid #ffd43b;outline-offset:1px}
    #arena-auth-overlay.open{display:flex}
    #arena-auth-card{width:min(430px,100%);background:linear-gradient(180deg,#21458f,#102454);border:3px solid #0d1526;border-radius:18px;padding:20px;box-shadow:0 8px 0 #0d1526;color:#fff;font-family:'Trebuchet MS','Segoe UI',Arial,sans-serif}
    #arena-auth-card h2{margin:0 0 6px;color:#ffd43b}
    #arena-auth-card p{font-size:12px;color:#c5dcff;line-height:1.45}
    #arena-auth-card label{display:block;font-size:11px;font-weight:900;margin:10px 0 4px}
    #arena-auth-card input{width:100%;padding:11px;border:2px solid #0d1526;border-radius:9px;background:#f4f7ff;color:#15213b;font-size:14px}
    #arena-auth-tabs{display:flex;gap:8px;margin:14px 0}
    #arena-auth-tabs button{flex:1}
    #arena-auth-login-panel,#arena-auth-signup-panel{display:flex;flex-direction:column;gap:4px}
    #arena-auth-login-panel[hidden],#arena-auth-signup-panel[hidden]{display:none}
    #arena-auth-login,#arena-auth-signup{margin-top:14px}
    #arena-auth-logout{margin-top:12px}
    #arena-auth-message{min-height:18px;font-size:12px;font-weight:800;margin-top:10px;color:#63e6be}
    #arena-auth-close{float:right}
    #arena-account-status{font-size:12px;background:#0e204a;border:2px solid #0d1526;border-radius:10px;padding:9px;margin-top:10px;overflow-wrap:anywhere}
  `;
  document.head.appendChild(style);

  const overlay = document.createElement("div");
  overlay.id = "arena-auth-overlay";
  overlay.innerHTML = `
    <section id="arena-auth-card" role="dialog" aria-modal="true" aria-labelledby="arena-auth-title">
      <button id="arena-auth-close" class="cartoon-btn small-btn danger-btn" type="button">Fechar</button>
      <h2 id="arena-auth-title">⚔️ Bem-vindo ao Arena Wars</h2>
      <p class="auth-required-note">🔒 Entre ou crie sua conta para liberar o acesso ao jogo.</p>
      <p>Escolha uma opção. O lobby será liberado depois da autenticação.</p>
      <div id="arena-account-status">Você ainda não entrou.</div>
      <div id="arena-auth-tabs">
        <button id="arena-auth-tab-login" class="cartoon-btn blue-btn" type="button" aria-selected="true">Entrar</button>
        <button id="arena-auth-tab-signup" class="cartoon-btn play-btn" type="button" aria-selected="false">Criar conta</button>
      </div>
      <div id="arena-auth-login-panel">
        <label for="arena-auth-login-name">E-mail</label>
        <input id="arena-auth-login-name" type="email" autocomplete="email" placeholder="voce@email.com">
        <label for="arena-auth-login-password">Senha</label>
        <input id="arena-auth-login-password" type="password" autocomplete="current-password" placeholder="Sua senha">
        <button id="arena-auth-login" class="cartoon-btn blue-btn" type="button">Entrar no jogo</button>
      </div>
      <div id="arena-auth-signup-panel" hidden>
        <label for="arena-auth-username">Nome de jogador</label>
        <input id="arena-auth-username" maxlength="20" autocomplete="nickname" placeholder="Ex.: Guerreiro123">
        <label for="arena-auth-email">E-mail</label>
        <input id="arena-auth-email" type="email" autocomplete="email" placeholder="voce@email.com">
        <label for="arena-auth-signup-password">Senha</label>
        <input id="arena-auth-signup-password" type="password" autocomplete="new-password" minlength="6" placeholder="Mínimo de 6 caracteres">
        <label for="arena-auth-confirm-password">Confirmar senha</label>
        <input id="arena-auth-confirm-password" type="password" autocomplete="new-password" minlength="6" placeholder="Digite a senha novamente">
        <button id="arena-auth-signup" class="cartoon-btn play-btn" type="button">Cadastrar conta</button>
      </div>
      <button id="arena-auth-logout" class="cartoon-btn danger-btn" type="button" style="display:none">Sair da conta</button>
      <div id="arena-auth-message" role="status" aria-live="polite"></div>
    </section>`;  document.body.appendChild(overlay);

  const $ = id => document.getElementById(id);
  const message = (text, isError = false) => {
    $("arena-auth-message").textContent = text;
    $("arena-auth-message").style.color = isError ? "#ff8787" : "#63e6be";
  };
  const isAuthenticated = () => !!window.arenaOnlineUser;
  const open = () => overlay.classList.add("open");
  const close = () => {
    if (!isAuthenticated()) {
      open();
      return;
    }
    overlay.classList.remove("open");
  };
  function applyAccess(user) {
    document.documentElement.classList.toggle("auth-required", !user);
    if (user) {
      overlay.classList.remove("open");
    } else {
      open();
    }
  }
  // A página começa bloqueada no próprio HTML. Só uma sessão Supabase válida
  // libera o lobby; não existe acesso como visitante.

  const topActions = document.querySelector(".top-actions");
  if (topActions) {
    const accountButton = document.createElement("button");
    accountButton.id = "arena-account-button";
    accountButton.className = "cartoon-btn small-btn green-btn";
    accountButton.type = "button";
    accountButton.textContent = "👤 Conta online";
    accountButton.addEventListener("click", open);
    topActions.prepend(accountButton);
  }

  $("arena-auth-close").addEventListener("click", close);
  overlay.addEventListener("click", event => {
    if (event.target === overlay) close();
  });

  function showUser(user, profile) {
    window.arenaOnlineUser = user || null;
    // A permissão é vinculada ao e-mail autenticado, nunca ao nome público sozinho.
    const isArenaOwner = !!user && String(user.email || "").trim().toLowerCase() === "hugomiqueas@hotmail.com";
    window.arenaIsAdmin = isArenaOwner;
    if (typeof window.arenaSetAdminAccess === "function") window.arenaSetAdminAccess(isArenaOwner);
    applyAccess(window.arenaOnlineUser);
    const accountButton = $("arena-account-button");
    if (accountButton) accountButton.textContent = user ? "👤 " + (profile?.username || user.email || "Minha conta") : "👤 Conta online";
    $("arena-account-status").textContent = user
      ? "Conectado: " + (profile?.username || user.email) + (profile ? " · Nível " + profile.account_level + " · " + profile.gold + " ouro" : "")
      : "Você ainda não entrou.";
    $("arena-auth-logout").style.display = user ? "inline-block" : "none";
    $("arena-auth-tab-login").style.display = user ? "none" : "inline-block";
    $("arena-auth-tab-signup").style.display = user ? "none" : "inline-block";
    $("arena-auth-login-panel").style.display = user ? "none" : "";
    $("arena-auth-signup-panel").style.display = user ? "none" : "";
    ["arena-auth-login-name","arena-auth-login-password","arena-auth-username","arena-auth-email","arena-auth-signup-password","arena-auth-confirm-password"].forEach(id => { $(id).disabled = !!user; });
  }

  async function refreshProfile(user) {
    if (!user) { showUser(null, null); return; }
    const { data, error } = await client.from("profiles")
      .select("username,account_level,account_xp,gold,rank_points")
      .eq("id", user.id).maybeSingle();
    if (error) {
      showUser(user, null);
      message("Conta conectada, mas não consegui carregar o perfil: " + error.message, true);
      return;
    }
    showUser(user, data);
  }

  function setAuthMode(mode) {
    const isLogin = mode === "login";
    $("arena-auth-login-panel").hidden = !isLogin;
    $("arena-auth-signup-panel").hidden = isLogin;
    $("arena-auth-tab-login").setAttribute("aria-selected", String(isLogin));
    $("arena-auth-tab-signup").setAttribute("aria-selected", String(!isLogin));
    message(isLogin ? "Entre com seu e-mail e senha." : "Para criar sua conta, informe nome, e-mail e senha.");
  }
  $("arena-auth-tab-login").addEventListener("click", () => setAuthMode("login"));
  $("arena-auth-tab-signup").addEventListener("click", () => setAuthMode("signup"));

  $("arena-auth-login").addEventListener("click", async () => {
    const email = $("arena-auth-login-name").value.trim().toLowerCase();
    const password = $("arena-auth-login-password").value;
    if (!email || !password) return message("Informe seu e-mail e senha.", true);
    message("Entrando...");
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      console.error("[Arena Wars] Falha no login por e-mail:", error);
      return message("Não foi possível entrar: " + error.message, true);
    }
    await refreshProfile(data.user);
    message("Login realizado com sucesso!");
  });

  $("arena-auth-signup").addEventListener("click", async () => {
    const email = $("arena-auth-email").value.trim().toLowerCase();
    const password = $("arena-auth-signup-password").value;
    const confirmPassword = $("arena-auth-confirm-password").value;
    const username = $("arena-auth-username").value.trim();
    if (!username || !email || !password || !confirmPassword) return message("Preencha nick, e-mail, senha e confirmação de senha.", true);
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return message("Informe um e-mail válido.", true);
    if (password.length < 6) return message("A senha precisa ter pelo menos 6 caracteres.", true);
    if (password !== confirmPassword) return message("As senhas não coincidem. Confira e tente novamente.", true);
    if (username.length < 3 || username.length > 20) return message("O nick deve ter entre 3 e 20 caracteres.", true);

    message("Verificando disponibilidade do nick...");
    const { data: nickTaken, error: nickCheckError } = await client.rpc("is_arena_username_taken", { p_username: username });
    if (nickCheckError) {
      console.error("[Arena Wars] Não foi possível verificar o nick:", nickCheckError);
      return message("Não foi possível verificar o nick no banco. A configuração de nomes únicos do Supabase precisa ser aplicada.", true);
    }
    if (nickTaken === true) return message("Já existe esse nick, escolha outro.", true);

    message("Criando sua conta...");
    const options = { email, password, options: { data: { username } } };
    const { data, error } = await client.auth.signUp(options);
    if (error) {
      const errText = String(error.message || "").toLowerCase();
      if (error.code === "23505" || errText.includes("profiles_username_lower_unique") || errText.includes("username")) {
        return message("Já existe esse nick, escolha outro.", true);
      }
      if (/already registered|already exists|user already|email.*taken|duplicate/.test(errText)) {
        return message("Este e-mail já está cadastrado. Entre com seu e-mail e senha.", true);
      }
      console.error("[Arena Wars] Falha no cadastro:", error);
      return message(error.message || "Não foi possível criar a conta.", true);
    }
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return message("Este e-mail já está cadastrado. Entre com seu e-mail e senha.", true);
    }
    if (data.session && data.user) {
      await refreshProfile(data.user);
      message("Conta criada! Bem-vindo ao Arena Wars.");
    } else {
      message("Conta criada! Confirme seu e-mail pelo link enviado. Depois entre com o e-mail e a senha cadastrados.");
      setAuthMode("login");
    }
  });

  $("arena-auth-logout").addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) return message(error.message, true);
    showUser(null, null);
    message("Você saiu da sua conta. Faça login novamente para acessar o jogo.");
  });

  client.auth.getSession().then(({ data, error }) => {
    if (error) return message(error.message, true);
    refreshProfile(data.session?.user || null);
  });
  client.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => refreshProfile(session?.user || null), 0);
  });
})(); 
