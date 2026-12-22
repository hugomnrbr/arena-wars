/* Arena Wars — suporte a controles USB/Bluetooth via Gamepad API.
 * Integração isolada: não altera o layout nem substitui teclado, mouse ou HUD touch.
 */
(() => {
  'use strict';

  let activePad = null;
  let previous = [];
  let navAt = 0;
  let lastMoveX = 0;
  let lastMoveY = 0;
  let lastOfflineShotAt = 0;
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

  function moveFocus(direction) {
    const targets = lobbyTargets();
    if (!targets.length) return;
    let index = targets.indexOf(document.activeElement);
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
    if (!open) return false;
    const close = open.querySelector('[data-close-modal]');
    if (close) close.click();
    else open.classList.add('hidden');
    return true;
  }

  function arenaAction(name) {
    if (typeof inArena === 'undefined' || !inArena || (typeof gameOver !== 'undefined' && gameOver)) return;
    try {
      if (name === 'jump' && typeof jump === 'function') jump();
      if (name === 'dash' && typeof dash === 'function') dash();
      if (name === 'shoot') {
        if (typeof onlineMatch !== 'undefined' && onlineMatch) {
          onlinePendingActions.shootOnce = true;
        } else if (typeof fire === 'function' && typeof getLocalCombatant === 'function') {
          fire(getLocalCombatant());
        }
      }
      if (name === 'skill1' || name === 'skill2') {
        const slot = name === 'skill1' ? 0 : 1;
        if (typeof onlineMatch !== 'undefined' && onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative)) {
          onlinePendingActions.skillSlot = slot;
        } else if (typeof castSkillSlot === 'function' && typeof getLocalCombatant === 'function') {
          castSkillSlot(getLocalCombatant(), slot);
        }
      }
      if (name === 'potion' && typeof usePotionSlot === 'function') usePotionSlot(0);
    } catch (err) {
      console.warn('[Gamepad] ação não disponível neste estado:', name, err);
    }
  }

  function updateArenaAxes(pad) {
    const lx = pad.axes[0] || 0;
    const ly = pad.axes[1] || 0;

    // O motor do Arena Wars lê estas teclas para movimento local e envio online.
    if (typeof keys !== 'undefined') {
      keys.KeyA = lx < -DEAD;
      keys.KeyD = lx > DEAD;
      keys.ArrowLeft = lx < -DEAD;
      keys.ArrowRight = lx > DEAD;
      keys.ArrowUp = ly < -DEAD;
      keys.ArrowDown = ly > DEAD;
    }

    // A mira do jogo é calculada por dragAim.angle (não pelo objeto mouse).
    // Atualizar diretamente o ângulo corrige a mira que antes não acompanhava o analógico.
    const rx = pad.axes[2] || 0;
    const ry = pad.axes[3] || 0;
    const magnitude = Math.hypot(rx, ry);
    if (magnitude > DEAD && typeof dragAim !== 'undefined') {
      dragAim.angle = Math.atan2(-ry, rx);
      dragAim.power = Math.max(22, Math.min(100, 22 + Math.min(1, magnitude) * 78));
      if (typeof awVirtualAimActive !== 'undefined') awVirtualAimActive = true;
    } else if (typeof awVirtualAimActive !== 'undefined') {
      awVirtualAimActive = false;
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

      const arena = typeof inArena !== 'undefined' && inArena &&
        !(typeof gameOver !== 'undefined' && gameOver);

      if (arena) {
        updateArenaAxes(pad);
        if (edge(pad, 0)) arenaAction('jump');    // A / Cross
        if (edge(pad, 1)) arenaAction('dash');    // B / Circle
        if (edge(pad, 2)) arenaAction('shoot');   // X / Square
        if (edge(pad, 3)) arenaAction('skill1');  // Y / Triangle
        if (edge(pad, 4)) arenaAction('skill2');  // LB
        if (edge(pad, 5)) arenaAction('potion');   // RB
        if (edge(pad, 7)) arenaAction('shoot');    // RT
      } else {
        const now = performance.now();
        const x = Math.abs(pad.axes[0] || 0) > DEAD
          ? Math.sign(pad.axes[0])
          : (pressed(pad, 14) ? -1 : pressed(pad, 15) ? 1 : 0);
        const y = Math.abs(pad.axes[1] || 0) > DEAD
          ? Math.sign(pad.axes[1])
          : (pressed(pad, 12) ? -1 : pressed(pad, 13) ? 1 : 0);

        if ((x && x !== lastMoveX) || (y && y !== lastMoveY) ||
            ((x || y) && now - navAt > 260)) {
          if (x) moveFocus(x > 0 ? 1 : -1);
          else if (y) moveFocus(y > 0 ? 1 : -1);
          navAt = now;
        }
        lastMoveX = x;
        lastMoveY = y;

        if (edge(pad, 0) || edge(pad, 9)) activateFocused(); // A / Start
        if (edge(pad, 1) || edge(pad, 8)) closeTopModal();   // B / Back
        if (edge(pad, 4)) changeTab(-1);                     // LB
        if (edge(pad, 5)) changeTab(1);                      // RB
        if (edge(pad, 12) || edge(pad, 14)) moveFocus(-1);
        if (edge(pad, 13) || edge(pad, 15)) moveFocus(1);
      }
      previous = pad.buttons.map(b => !!b.pressed);
    } else {
      if (activePad !== null) {
        console.info('[Gamepad] controle desconectado');
        activePad = null;
        previous = [];
      }
      if (typeof keys !== 'undefined') {
        keys.KeyA = false; keys.KeyD = false;
        keys.ArrowLeft = false; keys.ArrowRight = false;
        keys.ArrowUp = false; keys.ArrowDown = false;
      }
      if (typeof awVirtualAimActive !== 'undefined') awVirtualAimActive = false;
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
    }
  });
  window.addEventListener('blur', () => {
    if (typeof keys !== 'undefined') {
      keys.KeyA = false; keys.KeyD = false;
      keys.ArrowLeft = false; keys.ArrowRight = false;
      keys.ArrowUp = false; keys.ArrowDown = false;
    }
    if (typeof awVirtualAimActive !== 'undefined') awVirtualAimActive = false;
  });

  requestAnimationFrame(poll);
})();
