/* =====================================================================
   ARENA WARS — MODO TESTE (login de teste)
   Libera o jogo sem Supabase para você testar no seu computador/celular
   ANTES de publicar no GitHub.

   Segurança: só funciona quando o jogo é aberto
     • direto do arquivo (file://)
     • em localhost / 127.0.0.1
     • na rede local (192.168.x.x, 10.x.x.x, 172.16–31.x.x) — ex.: celular no mesmo Wi-Fi
   No GitHub Pages (ou qualquer site público) este arquivo não faz NADA.
   Salas e partidas online precisam de login real; contra bots funciona normal.
   ===================================================================== */
(() => {
  'use strict';
  const h = location.hostname;
  const isLocal =
    location.protocol === 'file:' ||
    h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1' ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(h) ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(h);
  if (!isLocal) return;

  const KEY = 'arenaWarsTestMode';
  const root = document.documentElement;

  function enterTestMode() {
    window.arenaTestMode = true;
    window.arenaOnlineUser = { id: 'modo-teste-local', email: 'teste@local', user_metadata: { username: 'TESTE' } };
    try { sessionStorage.setItem(KEY, '1'); } catch (_) {}
    root.classList.remove('auth-required');
    const overlay = document.getElementById('arena-auth-overlay');
    if (overlay) overlay.classList.remove('open');
    const entry = document.getElementById('aw-test-entry');
    if (entry) entry.remove();
    const accountBtn = document.getElementById('arena-account-button');
    if (accountBtn) accountBtn.textContent = '🧪 Modo teste';
    showBadge();
  }

  function exitTestMode() {
    try { sessionStorage.removeItem(KEY); } catch (_) {}
    location.reload();
  }

  function showBadge() {
    if (document.getElementById('aw-test-badge')) return;
    const b = document.createElement('button');
    b.id = 'aw-test-badge';
    b.type = 'button';
    b.textContent = '🧪 MODO TESTE · sair';
    b.title = 'Você está no modo teste (sem login). Clique para sair.';
    b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:10030;padding:4px 10px;border-radius:6px;' +
      'border:1px solid #f5b73b;background:rgba(40,28,4,.92);color:#ffd36b;font:700 11px/1.2 system-ui,sans-serif;' +
      'letter-spacing:.5px;cursor:pointer;opacity:.85';
    b.addEventListener('click', exitTestMode);
    document.body.appendChild(b);
  }

  function addEntryButton() {
    if (document.getElementById('aw-test-entry')) return;
    const b = document.createElement('button');
    b.id = 'aw-test-entry';
    b.type = 'button';
    b.textContent = '🧪 Entrar em MODO TESTE (sem login)';
    b.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10030;padding:12px 20px;' +
      'border-radius:8px;border:2px solid #f5b73b;background:linear-gradient(180deg,#5a4514,#33260a);color:#ffd36b;' +
      'font:800 15px/1.2 system-ui,sans-serif;letter-spacing:.6px;cursor:pointer;box-shadow:0 0 18px rgba(245,183,59,.35)';
    b.addEventListener('click', enterTestMode);
    document.body.appendChild(b);
  }

  function init() {
    let remembered = false;
    try { remembered = sessionStorage.getItem(KEY) === '1'; } catch (_) {}
    if (remembered) {
      enterTestMode();
      // O online.js pode terminar de carregar depois e tentar bloquear de novo: reforça por um instante.
      let tries = 0;
      const t = setInterval(() => { if (++tries > 20) clearInterval(t); else root.classList.remove('auth-required'); }, 150);
    } else {
      // Só mostra o botão enquanto a tela de login estiver bloqueando o jogo.
      const sync = () => {
        const blocked = root.classList.contains('auth-required') && !window.arenaTestMode;
        const el = document.getElementById('aw-test-entry');
        if (blocked && !el) addEntryButton();
        if (!blocked && el) el.remove();
      };
      sync();
      new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
    }
    console.info('[Arena Wars] Modo teste disponível (ambiente local).');
  }

  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
