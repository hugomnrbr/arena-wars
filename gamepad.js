/* =====================================================================
   ARENA WARS — SUPORTE A CONTROLE (Gamepad API)
   Funciona com Xbox, PlayStation, Switch Pro e a maioria dos controles USB/Bluetooth
   (navegador com "mapeamento padrão").  Conecte o controle e aperte qualquer botão.

   NOS MENUS
     Direcional / analógico esquerdo ... mover o foco (botões, abas, listas)
     A (✕) ............................. selecionar / clicar   (em listas: troca a opção)
     B (○) ............................. voltar / fechar janela
     LB / RB (L1 / R1) ................. aba anterior / próxima
     Analógico direito ................. rolar a tela
     Start ............................. ir para o botão JOGAR

   NA PARTIDA
     Analógico esquerdo ................ andar            A (✕) / LT ... pular
     Analógico direito ................. mirar; ao soltar, atira   (inclinar mais = mais força)
     RT (R2) ........................... atirar agora    B (○) / RB ... dash
     X (□) / Y (△) ..................... poção Q / poção E
     Direcional ↑ → ↓ ← ................ habilidades 1, 2, 3, 4      LB (L1) ... habilidade 5
     Start ............................. menu da partida
   ===================================================================== */
(() => {
  'use strict';
  const DEAD = 0.28;
  const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

  let prev = [];
  let prevAxes = [0, 0, 0, 0];
  let focusEl = null;
  let usingPad = false;
  let wasInMatch = false;
  let lastScope = null;
  let toastEl = null;
  const rep = { dir: null, next: 0 };

  const bridge = () => window.ArenaGamepadBridge || null;

  /* ---------------- leitura do controle ---------------- */
  function getPad() {
    const pads = (navigator.getGamepads ? navigator.getGamepads() : []) || [];
    let fallback = null;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      if (p.mapping === 'standard') return p;
      if (!fallback && p.buttons && p.buttons.length >= 10) fallback = p;
    }
    return fallback;
  }
  const isDown = (pad, i) => !!(pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5));
  const justPressed = (pad, i) => isDown(pad, i) && !prev[i];

  /* ---------------- aviso de conexão ---------------- */
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:10040;padding:9px 16px;' +
        'border-radius:8px;border:1px solid #f5b73b;background:rgba(10,22,44,.96);color:#ffd36b;' +
        'font:700 14px/1.2 system-ui,sans-serif;letter-spacing:.4px;box-shadow:0 6px 20px rgba(0,0,0,.45);' +
        'transition:opacity .3s;pointer-events:none;opacity:0';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.style.opacity = '0'; }, 3200);
  }
  window.addEventListener('gamepadconnected', e => toast('🎮 Controle conectado: ' + String(e.gamepad.id).replace(/\(.*$/, '').trim().slice(0, 40)));
  window.addEventListener('gamepaddisconnected', () => { toast('🎮 Controle desconectado'); bridge() && bridge().reset(); });

  /* ---------------- foco visual ---------------- */
  function setFocus(el) {
    if (focusEl && focusEl !== el) focusEl.classList.remove('gp-focus');
    focusEl = el || null;
    if (!el) return;
    el.classList.add('gp-focus');
    try { el.focus({ preventScroll: true }); } catch (_) {}
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); } catch (_) {}
  }
  function clearFocusVisual() {
    if (focusEl) focusEl.classList.remove('gp-focus');
    usingPad = false;
  }
  ['pointerdown', 'mousemove', 'keydown', 'touchstart'].forEach(ev =>
    window.addEventListener(ev, () => { if (usingPad) clearFocusVisual(); }, { passive: true }));

  /* ---------------- escopo (janela aberta ou tela inteira) ---------------- */
  function visibleScope() {
    const auth = document.getElementById('arena-auth-overlay');
    if (auth && document.documentElement.classList.contains('auth-required') && getComputedStyle(auth).display !== 'none') return auth;
    const lm = [...document.querySelectorAll('.lobby-modal-backdrop:not(.hidden)')].pop();
    if (lm) return lm;
    const end = document.getElementById('end-modal');
    if (end && !end.classList.contains('hidden')) return end;
    const menu = document.getElementById('arena-settings-menu');
    if (menu && !menu.classList.contains('hidden')) return menu;
    return null;
  }
  const FOCUSABLE = 'button, a[href], select, input:not([type=hidden]), textarea, summary, [tabindex]:not([tabindex="-1"])';
  function usable(el) {
    if (el.disabled || el.closest('.aw-hud-item, .hotbar-overlay, #rotate-overlay')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.pointerEvents !== 'none';
  }
  function candidates(scope) {
    return [...(scope || document).querySelectorAll(FOCUSABLE)].filter(usable);
  }
  function initialTarget(list, scope) {
    if (!scope) {
      const tab = document.querySelector('.tab-btn.active');
      if (tab && usable(tab)) return tab;
    }
    return list[0] || null;
  }

  /* ---------------- navegação espacial ---------------- */
  function navigate(dir, scope) {
    const list = candidates(scope);
    if (!list.length) return;
    const cur = focusEl && document.contains(focusEl) && usable(focusEl) && (!scope || scope.contains(focusEl)) ? focusEl : null;
    if (!cur) { setFocus(initialTarget(list, scope)); return; }

    // Lista (select) e barra deslizante: esquerda/direita trocam o valor.
    if ((dir === 'left' || dir === 'right') && cur.tagName === 'SELECT') { cycleSelect(cur, dir === 'right' ? 1 : -1); return; }
    if ((dir === 'left' || dir === 'right') && cur.tagName === 'INPUT' && cur.type === 'range') {
      const step = Number(cur.step) || 1;
      cur.value = String(Number(cur.value) + (dir === 'right' ? step : -step));
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      cur.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    const cr = cur.getBoundingClientRect();
    const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      let primary, secondary;
      if (dir === 'right') { if (dx <= 4) continue; primary = dx; secondary = Math.abs(dy); }
      else if (dir === 'left') { if (dx >= -4) continue; primary = -dx; secondary = Math.abs(dy); }
      else if (dir === 'down') { if (dy <= 4) continue; primary = dy; secondary = Math.abs(dx); }
      else { if (dy >= -4) continue; primary = -dy; secondary = Math.abs(dx); }
      const score = primary + secondary * 2.4;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) setFocus(best);
    else if (dir === 'up' || dir === 'down') scrollBy(dir === 'down' ? 140 : -140, scope);
  }

  function cycleSelect(sel, delta) {
    const n = sel.options.length;
    if (!n) return;
    let i = sel.selectedIndex + delta;
    if (i < 0) i = n - 1; if (i >= n) i = 0;
    sel.selectedIndex = i;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function scrollContainer(scope) {
    let el = focusEl && document.contains(focusEl) ? focusEl.parentElement : null;
    while (el && el !== document.body) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 4) return el;
      el = el.parentElement;
    }
    const panel = (scope || document).querySelector('.tab-panel.active');
    return panel && panel.scrollHeight > panel.clientHeight + 4 ? panel : (document.scrollingElement || document.documentElement);
  }
  function scrollBy(px, scope) { scrollContainer(scope).scrollBy({ top: px, behavior: 'smooth' }); }

  /* ---------------- ações do menu ---------------- */
  function activate(el) {
    if (!el) return;
    if (el.tagName === 'SELECT') { cycleSelect(el, 1); return; }
    if (el.tagName === 'INPUT' && (el.type === 'text' || el.type === 'email' || el.type === 'password' || el.type === 'search' || el.type === 'number')) { el.focus(); return; }
    if (el.tagName === 'INPUT' && el.type === 'range') return;
    el.click();
  }

  function switchTab(delta) {
    const tabs = [...document.querySelectorAll('.tab-btn')].filter(t => t.getBoundingClientRect().width > 6);
    if (!tabs.length) return;
    let i = tabs.findIndex(t => t.classList.contains('active'));
    i = i < 0 ? 0 : (i + delta + tabs.length) % tabs.length;
    tabs[i].click();
    setFocus(tabs[i]);
  }

  function back(scope) {
    const bg = bridge();
    if (scope) {
      if (scope.id === 'arena-settings-menu') { bg && bg.toggleMenu(); return; }
      if (scope.id === 'end-modal' || scope.id === 'arena-auth-overlay') return;
      const close = scope.querySelector('[data-close-modal], [data-modal-close], .lobby-modal-close, .modal-close, [aria-label*="echar"], [aria-label*="lose"]') ||
        [...scope.querySelectorAll('button')].find(b => /^[✕✖×xX]$|fechar|cancelar|voltar/i.test((b.textContent || '').trim()));
      if (close) close.click();
      return;
    }
    const tab = document.querySelector('.tab-btn.active');
    if (tab && usable(tab)) setFocus(tab);
  }

  function menuFrame(pad, now) {
    const scope = visibleScope();
    if (focusEl && !document.contains(focusEl)) focusEl = null;
    // Janela nova (menu da partida, fim de jogo, etc.): já coloca o foco no primeiro botão.
    if (scope !== lastScope) {
      lastScope = scope;
      if (scope) { const first = candidates(scope)[0]; if (first) { usingPad = true; setFocus(first); } }
    }

    // direção (analógico esquerdo ou direcional), com repetição ao segurar
    let dir = null;
    const lx = pad.axes[0] || 0, ly = pad.axes[1] || 0;
    if (isDown(pad, B.LEFT) || lx < -0.55) dir = 'left';
    else if (isDown(pad, B.RIGHT) || lx > 0.55) dir = 'right';
    else if (isDown(pad, B.UP) || ly < -0.55) dir = 'up';
    else if (isDown(pad, B.DOWN) || ly > 0.55) dir = 'down';
    if (!dir) { rep.dir = null; }
    else if (dir !== rep.dir) { rep.dir = dir; rep.next = now + 380; usingPad = true; navigate(dir, scope); }
    else if (now >= rep.next) { rep.next = now + 120; navigate(dir, scope); }

    if (justPressed(pad, B.A)) {
      usingPad = true;
      if (!focusEl || !document.contains(focusEl) || !usable(focusEl)) setFocus(initialTarget(candidates(scope), scope));
      else activate(focusEl);
    }
    if (justPressed(pad, B.B)) { usingPad = true; back(scope); }
    if (!scope && justPressed(pad, B.LB)) { usingPad = true; switchTab(-1); }
    if (!scope && justPressed(pad, B.RB)) { usingPad = true; switchTab(1); }
    if (justPressed(pad, B.START) && !scope) {
      const play = document.getElementById('btn-find-match');
      if (play && usable(play)) { usingPad = true; setFocus(play); }
    }
    const ry = pad.axes[3] || 0;
    if (Math.abs(ry) > 0.25) scrollContainer(scope).scrollTop += ry * 16;
  }

  /* ---------------- partida ---------------- */
  function matchFrame(pad) {
    const bg = bridge();
    if (!bg) return;
    clearFocusVisual();
    const lx = pad.axes[0] || 0, ly = pad.axes[1] || 0;
    const rx = pad.axes[2] || 0, ry = pad.axes[3] || 0;

    bg.move(Math.abs(lx) > DEAD ? lx : 0);
    bg.aim(Math.hypot(rx, ry) > DEAD ? rx : 0, Math.hypot(rx, ry) > DEAD ? ry : 0);

    if (justPressed(pad, B.A) || justPressed(pad, B.LT) || (ly < -0.8 && prevAxes[1] >= -0.8)) bg.jump();
    if (justPressed(pad, B.B) || justPressed(pad, B.RB)) bg.dash();
    if (justPressed(pad, B.RT)) bg.fire();
    if (justPressed(pad, B.X)) bg.potion(0);
    if (justPressed(pad, B.Y)) bg.potion(1);
    if (justPressed(pad, B.UP)) bg.skill(0);
    if (justPressed(pad, B.RIGHT)) bg.skill(1);
    if (justPressed(pad, B.DOWN)) bg.skill(2);
    if (justPressed(pad, B.LEFT)) bg.skill(3);
    if (justPressed(pad, B.LB)) bg.skill(4);
    if (justPressed(pad, B.START)) bg.toggleMenu();
  }

  /* ---------------- laço principal ---------------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const pad = getPad();
    if (!pad) { prev = []; return; }
    const bg = bridge();
    const inMatch = !!(bg && bg.inMatch() && !bg.menuOpen() && !visibleScope());

    if (inMatch) {
      matchFrame(pad);
    } else {
      if (wasInMatch && bg) bg.reset();
      // A janela da partida (menu ⚙ / fim de jogo) usa a navegação de menu.
      menuFrame(pad, now);
    }
    wasInMatch = inMatch;
    prev = pad.buttons.map((_, i) => isDown(pad, i));
    prevAxes = [pad.axes[0] || 0, pad.axes[1] || 0, pad.axes[2] || 0, pad.axes[3] || 0];
  }
  requestAnimationFrame(frame);

  window.ArenaGamepad = { version: 1, focus: () => focusEl };
})();
