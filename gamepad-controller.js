/* Arena Wars — suporte a controles USB/Bluetooth (Gamepad API).
 * A comunicação com o motor ocorre somente por window.arenaGame.gamepad.
 * Não altera HTML/CSS nem substitui teclado, mouse ou HUD de toque.
 */
(() => {
  'use strict';
  if (window.__arenaGamepadStarted) return;
  window.__arenaGamepadStarted = true;

  let activeIndex = null;
  let previous = [];
  let navAt = 0;
  let lastX = 0, lastY = 0;
  const DEAD = 0.28;
  const pressed = (pad, index) => !!pad.buttons[index]?.pressed;
  const edge = (pad, index) => pressed(pad, index) && !previous[index];
  const visible = el => !!(el && el.getClientRects().length &&
    getComputedStyle(el).visibility !== 'hidden' &&
    !el.closest('.hidden,[hidden],[aria-hidden="true"]'));

  function lobbyTargets() {
    const panel = document.querySelector('.tab-panel.active');
    const root = panel || document.getElementById('lobby-view');
    if (!root) return [];
    return [...root.querySelectorAll(
      'button:not(:disabled),[role="button"],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])'
    )].filter(el => visible(el) && !el.disabled);
  }

  function moveFocus(direction) {
    const targets = lobbyTargets();
    if (!targets.length) return;
    let index = targets.indexOf(document.activeElement);
    if (index < 0) index = direction > 0 ? -1 : 0;
    const next = (index + direction + targets.length) % targets.length;
    targets[next].focus({ preventScroll: false });
    targets[next].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function changeTab(direction) {
    const tabs = [...document.querySelectorAll('.lobby-tabs .tab-btn')].filter(visible);
    if (!tabs.length) return;
    let index = tabs.findIndex(el => el.classList.contains('active'));
    index = (Math.max(0, index) + direction + tabs.length) % tabs.length;
    tabs[index].click();
    tabs[index].focus();
  }

  function activateFocused() {
    const el = document.activeElement;
    if (el && el !== document.body && visible(el)) {
      if (!el.matches('input,textarea')) el.click();
    } else {
      lobbyTargets()[0]?.focus();
    }
  }

  function closeTopModal() {
    const open = [...document.querySelectorAll('.lobby-modal-backdrop:not(.hidden)')].pop();
    if (!open) return;
    const close = open.querySelector('[data-close-modal]');
    if (close) close.click();
    else open.classList.add('hidden');
  }

  function poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = activeIndex !== null ? pads[activeIndex] : null;
    if (!pad || !pad.connected) pad = Array.from(pads).find(p => p && p.connected) || null;

    if (pad) {
      if (activeIndex !== pad.index) {
        activeIndex = pad.index;
        previous = [];
        console.info('[Arena Wars] Controle conectado:', pad.id);
        window.dispatchEvent(new CustomEvent('arena:gamepadconnected', { detail: { id: pad.id } }));
      }

      const gamepadApi = window.arenaGame?.gamepad;
      const inArena = !!gamepadApi?.isArenaActive?.();
      if (inArena && gamepadApi) {
        const lx = Math.abs(pad.axes[0] || 0) > DEAD ? pad.axes[0] : 0;
        const rx = Math.abs(pad.axes[2] || 0) > DEAD ? pad.axes[2] : 0;
        const ry = Math.abs(pad.axes[3] || 0) > DEAD ? pad.axes[3] : 0;
        gamepadApi.setMove(lx);
        if (Math.hypot(rx, ry) > DEAD) gamepadApi.setAim(rx, ry);
        if (edge(pad, 0)) gamepadApi.jump();       // A / Cross
        if (edge(pad, 1)) gamepadApi.dash();       // B / Circle
        if (edge(pad, 2) || edge(pad, 7)) gamepadApi.shoot(); // X / Square ou RT
        if (edge(pad, 3)) gamepadApi.skill(0);     // Y / Triangle
        if (edge(pad, 4)) gamepadApi.skill(1);     // LB
        if (edge(pad, 5)) gamepadApi.potion(0);    // RB
      } else {
        gamepadApi?.release?.();
        const now = performance.now();
        const x = Math.abs(pad.axes[0] || 0) > DEAD ? Math.sign(pad.axes[0]) :
          (pressed(pad, 14) ? -1 : pressed(pad, 15) ? 1 : 0);
        const y = Math.abs(pad.axes[1] || 0) > DEAD ? Math.sign(pad.axes[1]) :
          (pressed(pad, 12) ? -1 : pressed(pad, 13) ? 1 : 0);
        if ((x && x !== lastX) || (y && y !== lastY) || ((x || y) && now - navAt > 260)) {
          if (x) moveFocus(x);
          else if (y) moveFocus(y);
          navAt = now;
        }
        lastX = x; lastY = y;
        if (edge(pad, 0) || edge(pad, 9)) activateFocused();
        if (edge(pad, 1) || edge(pad, 8)) closeTopModal();
        if (edge(pad, 4)) changeTab(-1);
        if (edge(pad, 5)) changeTab(1);
        if (edge(pad, 12)) moveFocus(-1);
        if (edge(pad, 13)) moveFocus(1);
        if (edge(pad, 14)) moveFocus(-1);
        if (edge(pad, 15)) moveFocus(1);
      }
      previous = pad.buttons.map(b => !!b.pressed);
    } else {
      if (activeIndex !== null) {
        window.arenaGame?.gamepad?.release?.();
        activeIndex = null;
        previous = [];
        lastX = 0; lastY = 0;
      }
    }
    requestAnimationFrame(poll);
  }

  window.addEventListener('gamepaddisconnected', event => {
    if (activeIndex === event.gamepad.index) {
      window.arenaGame?.gamepad?.release?.();
      activeIndex = null;
      previous = [];
    }
  });
  window.addEventListener('blur', () => window.arenaGame?.gamepad?.release?.());
  requestAnimationFrame(poll);
})();