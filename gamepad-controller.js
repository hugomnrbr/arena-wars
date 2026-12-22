/* Arena Wars — suporte nativo a controles USB/Bluetooth (Gamepad API).
 * Não substitui teclado, mouse ou HUD touch. Navegação do lobby + ações da arena.
 */
(() => {
  'use strict';
  let activePad = null;
  let previous = [];
  let navAt = 0;
  let lastMoveX = 0;
  let lastMoveY = 0;
  let lastAim = { x: 0, y: 0 };
  const DEAD = 0.28;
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

  function moveFocus(direction) {
    const targets = lobbyTargets();
    if (!targets.length) return;
    const current = document.activeElement;
    let index = targets.indexOf(current);
    if (index < 0) index = 0;
    const next = (index + direction + targets.length) % targets.length;
    targets[next].focus({ preventScroll: false });
    targets[next].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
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
    if (open) {
      const close = open.querySelector('[data-close-modal]');
      if (close) close.click();
      else open.classList.add('hidden');
      return true;
    }
    return false;
  }

  function arenaAction(name) {
    if (!window.inArena && typeof inArena !== 'undefined' && !inArena) return;
    try {
      if (name === 'jump') jump();
      if (name === 'dash') dash();
      if (name === 'shoot') {
        if (typeof onlineMatch !== 'undefined' && onlineMatch) onlinePendingActions.shootOnce = true;
        else if (typeof fire === 'function') fire(getLocalCombatant());
      }
      if (name === 'skill1') {
        if (typeof onlineMatch !== 'undefined' && onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative)) onlinePendingActions.skillSlot = 0;
        else castSkillSlot(getLocalCombatant(), 0);
      }
      if (name === 'skill2') {
        if (typeof onlineMatch !== 'undefined' && onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative)) onlinePendingActions.skillSlot = 1;
        else castSkillSlot(getLocalCombatant(), 1);
      }
      if (name === 'potion') usePotionSlot(0);
    } catch (err) {
      console.warn('[Gamepad] ação não disponível neste estado:', name, err);
    }
  }

  function updateArenaAxes(pad) {
    const lx = pad.axes[0] || 0;
    const ly = pad.axes[1] || 0;
    if (typeof keys !== 'undefined') {
      keys.ArrowLeft = lx < -DEAD;
      keys.ArrowRight = lx > DEAD;
      keys.ArrowUp = ly < -DEAD;
      keys.ArrowDown = ly > DEAD;
    }
    const rx = pad.axes[2] || 0;
    const ry = pad.axes[3] || 0;
    if (Math.abs(rx) > DEAD || Math.abs(ry) > DEAD) {
      try {
        const p = getLocalCombatant();
        if (p) {
          const length = Math.hypot(rx, ry) || 1;
          mouse = { x: p.x + (rx / length) * 520, y: p.y + (ry / length) * 360 };
          lastAim = { x: rx, y: ry };
        }
      } catch (_) {}
    }
  }

  function poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = activePad !== null ? pads[activePad] : [...pads].find(p => p && p.connected);
    if (pad && pad.connected) {
      if (activePad !== pad.index) {
        activePad = pad.index;
        previous = [];
        console.info('[Gamepad] conectado:', pad.id);
        document.dispatchEvent(new CustomEvent('arena:gamepadconnected', { detail: { id: pad.id } }));
      }

      const arena = typeof inArena !== 'undefined' && inArena && !(typeof gameOver !== 'undefined' && gameOver);
      if (arena) {
        updateArenaAxes(pad);
        if (edge(pad, 0)) arenaAction('jump');      // A / Cross
        if (edge(pad, 1)) arenaAction('dash');      // B / Circle
        if (edge(pad, 2)) arenaAction('shoot');     // X / Square
        if (edge(pad, 3)) arenaAction('skill1');    // Y / Triangle
        if (edge(pad, 4)) arenaAction('skill2');    // LB
        if (edge(pad, 5)) arenaAction('potion');    // RB
        if (edge(pad, 7)) arenaAction('shoot');     // RT
      } else {
        const now = performance.now();
        const x = Math.abs(pad.axes[0] || 0) > DEAD ? Math.sign(pad.axes[0]) : (pressed(pad, 14) ? -1 : pressed(pad, 15) ? 1 : 0);
        const y = Math.abs(pad.axes[1] || 0) > DEAD ? Math.sign(pad.axes[1]) : (pressed(pad, 12) ? -1 : pressed(pad, 13) ? 1 : 0);
        if ((x && x !== lastMoveX) || (y && y !== lastMoveY) || ((x || y) && now - navAt > 260)) {
          if (x) moveFocus(x > 0 ? 1 : -1);
          else if (y) moveFocus(y > 0 ? 1 : -1);
          navAt = now;
        }
        lastMoveX = x;
        lastMoveY = y;
        if (edge(pad, 0) || edge(pad, 9)) activateFocused(); // A / Start
        if (edge(pad, 1) || edge(pad, 8)) closeTopModal();   // B / Back
        if (edge(pad, 4)) changeTab(-1);                    // LB
        if (edge(pad, 5)) changeTab(1);                     // RB
        if (edge(pad, 12)) moveFocus(-1);
        if (edge(pad, 13)) moveFocus(1);
        if (edge(pad, 14)) moveFocus(-1);
        if (edge(pad, 15)) moveFocus(1);
      }
      previous = pad.buttons.map(b => !!b.pressed);
    } else {
      if (activePad !== null) {
        console.info('[Gamepad] controle desconectado');
        activePad = null;
        previous = [];
        if (typeof keys !== 'undefined') {
          keys.ArrowLeft = false; keys.ArrowRight = false;
          keys.ArrowUp = false; keys.ArrowDown = false;
        }
      }
    }
    requestAnimationFrame(poll);
  }

  window.addEventListener('gamepadconnected', e => {
    activePad = e.gamepad.index;
    previous = [];
    console.info('[Gamepad] pronto:', e.gamepad.id);
  });
  window.addEventListener('gamepaddisconnected', e => {
    if (activePad === e.gamepad.index) activePad = null;
  });
  window.addEventListener('blur', () => {
    if (typeof keys !== 'undefined') {
      keys.ArrowLeft = false; keys.ArrowRight = false;
      keys.ArrowUp = false; keys.ArrowDown = false;
    }
  });
  requestAnimationFrame(poll);
})();
