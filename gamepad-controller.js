/* Arena Wars — suporte a controles USB/Bluetooth via Gamepad API.
 * Usa a ponte pública do jogo; não modifica o layout nem substitui teclado, mouse ou HUD touch.
 */
(() => {
  'use strict';

  let activePad = null;
  let previous = [];
  let navAt = 0;
  let lastMoveX = 0;
  let lastMoveY = 0;
  const DEAD = 0.24;
  const pressed = (pad, index) => !!pad.buttons[index]?.pressed;
  const edge = (pad, index) => pressed(pad, index) && !previous[index];
  const visible = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');

  function lobbyTargets() {
    const panel = document.querySelector('.tab-panel.active');
    const root = panel || document.getElementById('lobby-view');
    if (!root) return [];
    return [...root.querySelectorAll(
      'button:not(:disabled), [role="button"], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
    )].filter(el => visible(el) && !el.closest('.hidden') && !el.hasAttribute('disabled'));
  }

  function moveFocus(dx, dy = 0) {
    const targets = lobbyTargets();
    if (!targets.length) return;

    const current = document.activeElement;
    if (!targets.includes(current)) {
      targets[0].focus({ preventScroll: false });
      targets[0].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      return;
    }

    const center = el => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const origin = center(current);
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;

    let best = null;
    let bestScore = Infinity;
    for (const candidate of targets) {
      if (candidate === current) continue;
      const point = center(candidate);
      const vx = point.x - origin.x;
      const vy = point.y - origin.y;
      const forward = vx * ux + vy * uy;
      if (forward <= 2) continue;

      // Prioriza opções na direção pressionada e penaliza distância lateral.
      const lateral = Math.abs(vx * uy - vy * ux);
      const score = forward + lateral * 1.7 + (lateral * lateral) / Math.max(forward, 1) * 0.15;
      if (score < bestScore) {
        best = candidate;
        bestScore = score;
      }
    }

    // Se não houver opção nessa direção, não salta para outra linha/coluna.
    if (!best) return;
    best.focus({ preventScroll: false });
    best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function changeTab(direction) {
    const tabs = [...document.querySelectorAll('.lobby-tabs .tab-btn')].filter(visible);
    if (!tabs.length) return;
    let index = tabs.findIndex(el => el.classList.contains('active'));
    index = (index + direction + tabs.length) % tabs.length;
    tabs[index].click();
    tabs[index].focus();
  }

  function activateFocused() {
    const el = document.activeElement;
    if (el && el !== document.body && visible(el)) {
      if (el.matches('input, textarea')) return;
      el.click();
    } else {
      lobbyTargets()[0]?.focus();
    }
  }

  function closeTopModal() {
    const open = [...document.querySelectorAll('.lobby-modal-backdrop:not(.hidden)')].pop();
    if (!open) return false;
    const close = open.querySelector('[data-close-modal]');
    if (close) close.click();
    else open.classList.add('hidden');
    return true;
  }

  function gamepadBridge() {
    return window.arenaGame?.gamepad || null;
  }

  function arenaAction(name) {
    const api = gamepadBridge();
    if (!api?.isArenaActive?.()) return;
    try {
      if (name === 'jump') api.jump();
      if (name === 'dash') api.dash();
      if (name === 'shoot') api.shoot();
      if (name === 'skill1') api.skill(0);
      if (name === 'skill2') api.skill(1);
      if (name === 'potion') api.potion(0);
    } catch (err) {
      console.warn('[Gamepad] ação não disponível neste estado:', name, err);
    }
  }

  function poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = activePad !== null ? pads[activePad] : null;
    if (!pad || !pad.connected) pad = [...pads].find(p => p && p.connected) || null;

    if (pad && pad.connected) {
      if (activePad !== pad.index) {
        activePad = pad.index;
        previous = [];
        console.info('[Gamepad] conectado:', pad.id);
        document.dispatchEvent(new CustomEvent('arena:gamepadconnected', { detail: { id: pad.id } }));
      }

      const api = gamepadBridge();
      const arena = !!api?.isArenaActive?.();

      if (arena) {
        // Deixa a trajetória sempre desenhada; o ângulo permanece salvo ao soltar o analógico.
        api.showAim?.();
        const lx = pad.axes[0] || 0;
        const ly = pad.axes[1] || 0;
        const rx = pad.axes[2] || 0;
        const ry = pad.axes[3] || 0;
        const moveX = Math.abs(lx) > DEAD ? Math.max(-1, Math.min(1, lx)) : 0;
        api.setMove(moveX);
        if (Math.hypot(rx, ry) > DEAD) api.setAim(rx, ry);

        if (edge(pad, 0)) arenaAction('jump');    // A / Cross
        if (edge(pad, 1)) arenaAction('dash');    // B / Circle
        if (edge(pad, 2) || edge(pad, 7)) arenaAction('shoot'); // X / Square ou RT
        if (edge(pad, 3)) arenaAction('skill1');  // Y / Triangle
        if (edge(pad, 4)) arenaAction('skill2');  // LB
        if (edge(pad, 5)) arenaAction('potion');  // RB
      } else {
        api?.release?.();
        const now = performance.now();
        const x = Math.abs(pad.axes[0] || 0) > DEAD
          ? Math.sign(pad.axes[0])
          : (pressed(pad, 14) ? -1 : pressed(pad, 15) ? 1 : 0);
        const y = Math.abs(pad.axes[1] || 0) > DEAD
          ? Math.sign(pad.axes[1])
          : (pressed(pad, 12) ? -1 : pressed(pad, 13) ? 1 : 0);

        if ((x && x !== lastMoveX) || (y && y !== lastMoveY) ||
            ((x || y) && now - navAt > 260)) {
          if (x || y) moveFocus(x, y);
          navAt = now;
        }
        lastMoveX = x;
        lastMoveY = y;

        if (edge(pad, 0) || edge(pad, 9)) activateFocused(); // A / Start
        if (edge(pad, 1) || edge(pad, 8)) closeTopModal();   // B / Back
        if (edge(pad, 4)) changeTab(-1);                     // LB
        if (edge(pad, 5)) changeTab(1);                      // RB
        if (edge(pad, 12)) moveFocus(0, -1);
        if (edge(pad, 13)) moveFocus(0, 1);
        if (edge(pad, 14)) moveFocus(-1, 0);
        if (edge(pad, 15)) moveFocus(1, 0);
      }
      previous = pad.buttons.map(b => !!b.pressed);
    } else {
      if (activePad !== null) {
        console.info('[Gamepad] controle desconectado');
        activePad = null;
        previous = [];
      }
      gamepadBridge()?.release?.();
      lastMoveX = 0;
      lastMoveY = 0;
    }

    requestAnimationFrame(poll);
  }

  window.addEventListener('gamepadconnected', event => {
    activePad = event.gamepad.index;
    previous = [];
    console.info('[Gamepad] pronto:', event.gamepad.id);
  });
  window.addEventListener('gamepaddisconnected', event => {
    if (activePad === event.gamepad.index) {
      activePad = null;
      previous = [];
      gamepadBridge()?.release?.();
    }
  });
  window.addEventListener('blur', () => {
    gamepadBridge()?.release?.();
  });

  requestAnimationFrame(poll);
})();
