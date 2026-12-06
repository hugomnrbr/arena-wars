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
    #arena-auth-overlay{position:fixed;inset:0;z-index:10020;background:rgba(3,10,28,.82);display:none;align-items:center;justify-content:center;padding:16px}
    #arena-auth-overlay.open{display:flex}
    #arena-auth-card{width:min(430px,100%);background:linear-gradient(180deg,#21458f,#102454);border:3px solid #0d1526;border-radius:18px;padding:20px;box-shadow:0 8px 0 #0d1526;color:#fff;font-family:'Trebuchet MS','Segoe UI',Arial,sans-serif}
    #arena-auth-card h2{margin:0 0 6px;color:#ffd43b}
    #arena-auth-card p{font-size:12px;color:#c5dcff;line-height:1.45}
    #arena-auth-card label{display:block;font-size:11px;font-weight:900;margin:10px 0 4px}
    #arena-auth-card input{width:100%;padding:11px;border:2px solid #0d1526;border-radius:9px;background:#f4f7ff;color:#15213b;font-size:14px}
    #arena-auth-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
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
      <h2 id="arena-auth-title">⚔️ Conta Arena Wars</h2>
      <p>Entre ou crie sua conta para identificar seu jogador no sistema online.</p>
      <div id="arena-account-status">Você ainda não entrou.</div>
      <label for="arena-auth-username">Nome de jogador (para cadastro)</label>
      <input id="arena-auth-username" maxlength="20" autocomplete="nickname" placeholder="Ex.: Guerreiro123">
      <label for="arena-auth-email">E-mail</label>
      <input id="arena-auth-email" type="email" autocomplete="email" placeholder="voce@email.com">
      <label for="arena-auth-password">Senha</label>
      <input id="arena-auth-password" type="password" autocomplete="current-password" minlength="6" placeholder="Mínimo de 6 caracteres">
      <div id="arena-auth-actions">
        <button id="arena-auth-login" class="cartoon-btn blue-btn" type="button">Entrar</button>
        <button id="arena-auth-signup" class="cartoon-btn play-btn" type="button">Criar conta</button>
        <button id="arena-auth-logout" class="cartoon-btn danger-btn" type="button" style="display:none">Sair da conta</button>
      </div>
      <div id="arena-auth-message" role="status" aria-live="polite"></div>
    </section>`;
  document.body.appendChild(overlay);

  const $ = id => document.getElementById(id);
  const message = (text, isError = false) => {
    $("arena-auth-message").textContent = text;
    $("arena-auth-message").style.color = isError ? "#ff8787" : "#63e6be";
  };
  const open = () => overlay.classList.add("open");
  const close = () => overlay.classList.remove("open");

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
  overlay.addEventListener("click", event => { if (event.target === overlay) close(); });

  function showUser(user, profile) {
    window.arenaOnlineUser = user || null;
    const accountButton = $("arena-account-button");
    if (accountButton) accountButton.textContent = user ? "👤 " + (profile?.username || user.email || "Minha conta") : "👤 Conta online";
    $("arena-account-status").textContent = user
      ? "Conectado: " + (profile?.username || user.email) + (profile ? " · Nível " + profile.account_level + " · " + profile.gold + " ouro" : "")
      : "Você ainda não entrou.";
    $("arena-auth-logout").style.display = user ? "inline-block" : "none";
    $("arena-auth-login").style.display = user ? "none" : "inline-block";
    $("arena-auth-signup").style.display = user ? "none" : "inline-block";
    $("arena-auth-username").disabled = !!user;
    $("arena-auth-email").disabled = !!user;
    $("arena-auth-password").style.display = user ? "none" : "block";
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

  $("arena-auth-login").addEventListener("click", async () => {
    const email = $("arena-auth-email").value.trim();
    const password = $("arena-auth-password").value;
    if (!email || !password) return message("Informe e-mail e senha.", true);
    message("Entrando...");
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) return message(error.message, true);
    await refreshProfile(data.user);
    message("Login realizado com sucesso!");
  });

  $("arena-auth-signup").addEventListener("click", async () => {
    const email = $("arena-auth-email").value.trim();
    const password = $("arena-auth-password").value;
    const username = $("arena-auth-username").value.trim();
    if (!email || !password) return message("Informe e-mail e senha.", true);
    if (password.length < 6) return message("A senha precisa ter pelo menos 6 caracteres.", true);
    if (username && (username.length < 3 || username.length > 20)) return message("O nome deve ter entre 3 e 20 caracteres.", true);
    message("Criando sua conta...");
    const options = { email, password };
    if (username) options.options = { data: { username } };
    const { data, error } = await client.auth.signUp(options);
    if (error) return message(error.message, true);
    if (data.session && data.user) {
      await refreshProfile(data.user);
      message("Conta criada! Bem-vindo ao Arena Wars.");
    } else {
      message("Cadastro recebido! Confira seu e-mail para confirmar a conta e depois faça login.");
    }
  });

  $("arena-auth-logout").addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) return message(error.message, true);
    showUser(null, null);
    message("Você saiu da sua conta.");
  });

  client.auth.getSession().then(({ data, error }) => {
    if (error) return message(error.message, true);
    refreshProfile(data.session?.user || null);
  });
  client.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => refreshProfile(session?.user || null), 0);
  });
})(); 
