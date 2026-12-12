(() => {
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;   // 1280 (Viewport)
const H = canvas.height;  // 640  (Viewport)

// MUNDO GIGANTE DA ARENA (2300 x 820) COM CÂMERA DINÂMICA!
const WORLD_W = 2300;
const WORLD_H = 820;
const GROUND = 655;
const $ = id => document.getElementById(id);

// Navegação resiliente das abas do lobby.
document.addEventListener('click', event => {
  const btn = event.target.closest('.tab-btn[data-tab]');
  if (!btn) return;
  if (btn.dataset.tab === 'admin' && window.arenaIsAdmin !== true) {
    event.preventDefault();
    return;
  }
  const panel = document.getElementById('tab-' + btn.dataset.tab);
  if (!panel) return;
  event.preventDefault();
  document.querySelectorAll('.tab-btn[data-tab]').forEach(item => item.classList.toggle('active', item === btn));
  document.querySelectorAll('.tab-panel').forEach(item => item.classList.toggle('active', item === panel));
});

// ================= MOTOR DE EFEITOS SONOROS DINÂMICOS =================
class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  play(type, param = 1) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (type === 'shoot') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(350 * param, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.16);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + 0.17);
    } else if (type === 'explosion') {
      const bufferSize = this.ctx.sampleRate * 0.34;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480 * param, now);
      filter.frequency.exponentialRampToValueAtTime(70, now + 0.33);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      noise.connect(filter); filter.connect(gain); gain.connect(this.ctx.destination);
      noise.start(now);
    } else if (type === 'crit') {
      [587.33, 880, 1174.66].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.03);
        gain.gain.setValueAtTime(0.13, now + idx * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.03 + 0.17);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.03); osc.stop(now + idx * 0.03 + 0.17);
      });
    } else if (type === 'dash') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.14);
      gain.gain.setValueAtTime(0.17, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + 0.15);
    } else if (type === 'jump') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(410, now + 0.12);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + 0.13);
    } else if (type === 'skill') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.2);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + 0.21);
    } else if (type === 'heal') {
      [440, 554.37, 659.25].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + i * 0.06);
        gain.gain.setValueAtTime(0.14, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.24);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now + i * 0.06); osc.stop(now + i * 0.06 + 0.24);
      });
    } else if (type === 'victory') {
      [523.25, 659.25, 783.99, 1046.50].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.11);
        gain.gain.setValueAtTime(0.2, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.4);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now + i * 0.11); osc.stop(now + i * 0.11 + 0.4);
      });
    } else if (type === 'defeat') {
      [392.00, 349.23, 311.13, 261.63].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + i * 0.15);
        gain.gain.setValueAtTime(0.15, now + i * 0.15);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.44);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now + i * 0.15); osc.stop(now + i * 0.15 + 0.44);
      });
    } else if (type === 'click') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(now); osc.stop(now + 0.05);
    }
  }
}
const sfx = new SoundFX();

// ================= TELA CHEIA & ORIENTAÇÃO HORIZONTAL NO CELULAR =================
async function requestLandscapeFullscreen() {
  let enteredFullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement);
  try {
    const arena = $('arena-view');
    const el = arena && inArena ? arena : document.documentElement;
    if (!enteredFullscreen && el.requestFullscreen) {
      await el.requestFullscreen();
      enteredFullscreen = true;
    } else if (!enteredFullscreen && el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
      enteredFullscreen = true;
    } else if (!enteredFullscreen && document.documentElement.webkitRequestFullscreen) {
      await document.documentElement.webkitRequestFullscreen();
      enteredFullscreen = true;
    }
  } catch (e) {
    console.warn('[Arena Wars] O navegador não permitiu tela cheia:', e);
  }
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (e) {
    // Alguns navegadores só permitem girar o aparelho manualmente.
    // iPhone/iPad: a interface é apresentada horizontalmente por CSS desde o login.
  }
  return enteredFullscreen;
}

function exitFullscreenIfNeeded() {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen();
    } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  } catch (e) {}
}

const desktopFullscreenButton = $('btn-fullscreen');
if (desktopFullscreenButton) {
  desktopFullscreenButton.onclick = () => {
    sfx.play('click');
    if (document.fullscreenElement || document.webkitFullscreenElement) exitFullscreenIfNeeded();
    else requestLandscapeFullscreen();
  };
}
async function handleMobileFullscreenRequest() {
  sfx.play('click');
  const entered = await requestLandscapeFullscreen();
  if (!entered && typeof showToast === 'function') {
    showToast('Se a tela não girar sozinha, vire o celular na horizontal.');
  }
}
$('btn-force-landscape').onclick = handleMobileFullscreenRequest;
$('btn-arena-fullscreen')?.addEventListener('click', async () => {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    exitFullscreenIfNeeded();
    return;
  }
  await handleMobileFullscreenRequest();
});
function refreshArenaFullscreenButton() {
  const button = $('btn-arena-fullscreen');
  if (!button) return;
  const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
  button.textContent = active ? '⛶ Tela Cheia ON' : '⛶ Tela Cheia';
}
document.addEventListener('fullscreenchange', refreshArenaFullscreenButton);
document.addEventListener('webkitfullscreenchange', refreshArenaFullscreenButton);
window.addEventListener('orientationchange', () => {
  setTimeout(() => {
    if (!inArena) return;
    // Recalcula a câmera depois que o navegador atualiza o viewport do celular.
    updateCamera(0);
    drawArena();
    refreshArenaFullscreenButton();
  }, 250);
});
window.addEventListener('resize', () => {
  if (!inArena) return;
  requestAnimationFrame(() => {
    updateCamera(0);
    drawArena();
  });
});

// ================= CLASSES & CRESCIMENTO PERCENTUAL POR CLASSE =================
const CLASSES = {
  assassin: {
    id: 'assassin',
    name: 'Assassino',
    icon: '🗡️',
    art: 'assets/classes/assassin.jpg',
    accent: '#b45cff',
    rarity: 'epic',
    shotCdBase: 1.05,
    color: '#38d9a9',
    dark: '#135c47',
    desc: 'Especialista em combate corpo a corpo, aproximação rápida e golpes críticos com adaga.',
    growthLabel: '+2,8% Crítico & +2,2% Mobilidade',
    growthPct: { hp: 0, atk: 0.012, def: 0, fireRate: 0.022, moveSpeed: 0.022, crit: 0.028 },
    base: { hp: 220, atk: 85, def: 45, fireRate: 110, moveSpeed: 120, crit: 95 }
  },
  fighter: {
    id: 'fighter',
    name: 'Guerreiro',
    icon: '⚔️',
    art: 'assets/classes/fighter.jpg',
    accent: '#ff9f43',
    rarity: 'rare',
    shotCdBase: 1.35,
    color: '#4dabf7',
    dark: '#1864ab',
    desc: 'Combatente versátil com excelente ataque e defesa.',
    growthLabel: '+1,8% Ataque, +1,8% Defesa & +1,5% Vida',
    growthPct: { hp: 0.015, atk: 0.018, def: 0.018, fireRate: 0.01, moveSpeed: 0.01, crit: 0.01 },
    base: { hp: 270, atk: 100, def: 85, fireRate: 95, moveSpeed: 100, crit: 70 }
  },
  tank: {
    id: 'tank',
    name: 'Tank',
    icon: '🛡️',
    art: 'assets/classes/tank.jpg',
    accent: '#3fd0ff',
    rarity: 'legendary',
    shotCdBase: 1.85,
    color: '#fcc419',
    dark: '#8f5d00',
    desc: 'Colosso blindado com muita vida e defesa monumental.',
    growthLabel: '+2,3% Defesa & +2,3% Vida sobre atributos',
    growthPct: { hp: 0.023, atk: 0, def: 0.023, fireRate: 0, moveSpeed: 0, crit: 0 },
    base: { hp: 360, atk: 80, def: 135, fireRate: 75, moveSpeed: 78, crit: 45 }
  },
  mage: {
    id: 'mage',
    name: 'Mago',
    icon: '🔮',
    art: 'assets/classes/mage.jpg',
    accent: '#2de2c8',
    rarity: 'epic',
    shotCdBase: 1.60,
    color: '#b197fc',
    dark: '#5f3dc4',
    desc: 'Conjurador arcano com alto ataque explosivo e magias de controle e cura.',
    growthLabel: '+2,6% Ataque & +2,0% Crítico sobre atributos',
    growthPct: { hp: 0.008, atk: 0.026, def: 0, fireRate: 0.014, moveSpeed: 0, crit: 0.02 },
    base: { hp: 235, atk: 120, def: 55, fireRate: 88, moveSpeed: 85, crit: 85 }
  }
};

// ================= 20 HABILIDADES POR CLASSE =================
function buildClass20Skills(cid) {
  const templates = {
    assassin: [
      { lvl: 1,  type: 'active',  name: 'Passo Sombrio',       icon: '💨', cd: 6,  kind: 'blink_crit', desc: 'Avança 145px e garante Crítico no próximo golpe de adaga!' },
      { lvl: 2,  type: 'active',  name: 'Adaga Relâmpago',     icon: '🗡️', cd: 4,  kind: 'instant_shot', mult: 0.85, desc: 'Golpe instantâneo de adaga, sem esperar a recarga do ataque.' },
      { lvl: 3,  type: 'active',  name: 'Cortina de Fumaça',   icon: '🌫️', cd: 8,  kind: 'stealth_speed', desc: 'Fica invulnerável por 1.8s e ganha velocidade extra.' },
      { lvl: 4,  type: 'active',  name: 'Lâmina Envenenada',   icon: '🧪', cd: 7,  kind: 'buff_shot', mult: 1.35, rad: 12, desc: 'Próximo golpe corpo a corpo causa 1.35x de dano.' },
      { lvl: 5,  type: 'active',  name: 'Salto Acrobático',    icon: '🦘', cd: 5,  kind: 'high_jump', desc: 'Impulso vertical alto e zera recarga do Dash.' },
      { lvl: 6,  type: 'active',  name: 'Leque de 3 Lâminas',  icon: '🔱', cd: 9,  kind: 'fan_3', mult: 0.6, desc: 'Executa três cortes rápidos em sequência a curta distância.' },
      { lvl: 7,  type: 'active',  name: 'Marca do Predador',   icon: '🎯', cd: 8,  kind: 'buff_shot', mult: 1.45, rad: 15, desc: 'Próximo golpe de adaga ganha +45% de dano concentrado.' },
      { lvl: 8,  type: 'active',  name: 'Sifão Vital',         icon: '🩸', cd: 9,  kind: 'heal', amount: 45, desc: 'Recupera 45 HP imediatamente.' },
      { lvl: 9,  type: 'active',  name: 'Frenesi Sombrio',     icon: '⚡', cd: 11, kind: 'cdr_burst', desc: 'Reduz 4s de todas as recargas ativas.' },
      { lvl: 10, type: 'active',  name: 'Execução Rápida',     icon: '⚔️', cd: 10, kind: 'buff_shot', mult: 1.65, rad: 20, desc: 'Golpe perfurante corpo a corpo com 1.65x de dano.' },
      { lvl: 11, type: 'active',  name: 'Explosão de Pólvora', icon: '💣', cd: 10, kind: 'buff_shot', mult: 1.4, rad: 40, desc: 'Golpe explosivo de adaga que causa dano ampliado ao inimigo próximo.' },
      { lvl: 12, type: 'active',  name: 'Rajada Dupla',        icon: '🏹', cd: 8,  kind: 'double_shot', mult: 0.85, desc: 'Executa dois golpes de adaga instantâneos.' },
      { lvl: 13, type: 'active',  name: 'Reflexo Fantasma',    icon: '👻', cd: 11, kind: 'shield', dur: 3.5, desc: 'Reduz 70% do dano recebido por 3.5s.' },
      { lvl: 14, type: 'active',  name: 'Chuva de 5 Adagas',   icon: '🌪️', cd: 13, kind: 'fan_5', mult: 0.5, desc: 'Executa uma sequência de cinco cortes em curta distância.' },
      { lvl: 15, type: 'active',  name: 'Golpe nas Costas',    icon: '🌑', cd: 12, kind: 'blink_crit', desc: 'Teleporta 175px com crítico garantido.' },
      { lvl: 16, type: 'active',  name: 'Dança da Morte',      icon: '💥', cd: 16, kind: 'buff_shot', mult: 2.25, rad: 38, desc: 'Combo supremo de adaga com 2.25x de dano!' },
      { lvl: 17, type: 'passive', name: 'Instinto Crítico',    icon: '🎯', kind: 'pas_crit', desc: '+45 Crítico e +25% Dano Crítico permanentes.' },
      { lvl: 18, type: 'passive', name: 'Passos Silenciosos',  icon: '🍃', kind: 'pas_speed', desc: '+30 Velocidade de Movimento e Dash mais rápido.' },
      { lvl: 19, type: 'passive', name: 'Gatilho Ágil',        icon: '⏱️', kind: 'pas_firerate', desc: '+35 Velocidade de Disparo permanente.' },
      { lvl: 20, type: 'passive', name: 'Mestre das Sombras',  icon: '👑', kind: 'pas_master_ass', desc: '+35 Ataque, +35 Crítico e +20 Vel. Disparo.' }
    ],
    fighter: [
      { lvl: 1,  type: 'active',  name: 'Golpe Sísmico',       icon: '🌋', cd: 7,  kind: 'buff_shot', mult: 1.4, rad: 30, desc: 'Tiro pesado com 1.4x de dano e cratera ampla.' },
      { lvl: 2,  type: 'active',  name: 'Tiro de Reação',      icon: '🔫', cd: 4,  kind: 'instant_shot', mult: 0.85, desc: 'Dispara imediatamente sem esperar recarga.' },
      { lvl: 3,  type: 'active',  name: 'Postura Defensiva',   icon: '🛡️', cd: 8,  kind: 'shield', dur: 3.5, desc: 'Escudo que reduz 70% do dano por 3.5s.' },
      { lvl: 4,  type: 'active',  name: 'Investida Heroica',   icon: '🏃', cd: 6,  kind: 'blink_crit', desc: 'Avança 135px e energiza o próximo ataque.' },
      { lvl: 5,  type: 'active',  name: 'Grito de Guerra',     icon: '📯', cd: 9,  kind: 'heal', amount: 55, desc: 'Recupera 55 HP e motiva o guerreiro.' },
      { lvl: 6,  type: 'active',  name: 'Salto Meteoro',       icon: '☄️', cd: 6,  kind: 'high_jump', desc: 'Pulo de alta altitude para reposicionamento.' },
      { lvl: 7,  type: 'active',  name: 'Disparo Duplo',       icon: '⚔️', cd: 8,  kind: 'double_shot', mult: 0.85, desc: 'Dispara 2 tiros pesados em sequência.' },
      { lvl: 8,  type: 'active',  name: 'Fôlego de Batalha',   icon: '⚡', cd: 10, kind: 'cdr_burst', desc: 'Reduz 4s das recargas e restaura Dash.' },
      { lvl: 9,  type: 'active',  name: 'Quebra-Escudos',      icon: '🔨', cd: 9,  kind: 'buff_shot', mult: 1.6, rad: 25, desc: 'Impacto de 1.6x de dano direto.' },
      { lvl: 10, type: 'active',  name: 'Barragem Tripla',     icon: '🔱', cd: 10, kind: 'fan_3', mult: 0.65, desc: 'Dispara 3 projéteis em formação.' },
      { lvl: 11, type: 'active',  name: 'Segundo Fôlego',      icon: '💚', cd: 11, kind: 'heal', amount: 75, desc: 'Cura 75 HP em momentos críticos.' },
      { lvl: 12, type: 'active',  name: 'Impacto de Cratera',  icon: '💣', cd: 10, kind: 'buff_shot', mult: 1.5, rad: 48, desc: 'Destrói grande parte do terreno.' },
      { lvl: 13, type: 'active',  name: 'Égide do Campeão',    icon: '🔰', cd: 12, kind: 'shield', dur: 4.5, desc: 'Proteção de 4.5 segundos (-70% dano).' },
      { lvl: 14, type: 'active',  name: 'Fúria Gladiadora',    icon: '🔥', cd: 12, kind: 'buff_shot', mult: 1.85, rad: 30, desc: 'Ataque devastador de 1.85x de dano.' },
      { lvl: 15, type: 'active',  name: 'Artilharia Pesada',   icon: '🚀', cd: 14, kind: 'fan_5', mult: 0.55, desc: 'Lança 5 projéteis em leque.' },
      { lvl: 16, type: 'active',  name: 'Golpe do Campeão',    icon: '💥', cd: 16, kind: 'buff_shot', mult: 2.3, rad: 44, desc: 'Golpe final de 2.3x de dano!' },
      { lvl: 17, type: 'passive', name: 'Força Marcial',       icon: '💪', kind: 'pas_atk', desc: '+45 Ataque permanente.' },
      { lvl: 18, type: 'passive', name: 'Armadura Veterana',   icon: '🛡️', kind: 'pas_def', desc: '+45 Defesa e regeneração leve de HP.' },
      { lvl: 19, type: 'passive', name: 'Cadência Marcial',    icon: '⏱️', kind: 'pas_firerate', desc: '+35 Velocidade de Disparo permanente.' },
      { lvl: 20, type: 'passive', name: 'Lenda da Arena',      icon: '👑', kind: 'pas_master_fig', desc: '+30 Ataque, +30 Defesa e +30 Vel. Disparo.' }
    ],
    tank: [
      { lvl: 1,  type: 'active',  name: 'Bastião de Ferro',    icon: '🛡️', cd: 8,  kind: 'shield', dur: 4.0, desc: 'Reduz 75% de todo dano recebido por 4s.' },
      { lvl: 2,  type: 'active',  name: 'Reparo Blindado',     icon: '🔧', cd: 8,  kind: 'heal', amount: 65, desc: 'Conserta a armadura e cura 65 HP.' },
      { lvl: 3,  type: 'active',  name: 'Canhão de Cerco',     icon: '💣', cd: 7,  kind: 'buff_shot', mult: 1.45, rad: 42, desc: 'Tiro de cerco que abre cratera massiva.' },
      { lvl: 4,  type: 'active',  name: 'Disparo Auxiliar',    icon: '🔫', cd: 5,  kind: 'instant_shot', mult: 0.85, desc: 'Tiro rápido secundário.' },
      { lvl: 5,  type: 'active',  name: 'Propulsor Pesado',    icon: '🚀', cd: 6,  kind: 'high_jump', desc: 'Propulsores elevam o Tank no ar.' },
      { lvl: 6,  type: 'active',  name: 'Avanço Blindado',     icon: '🚜', cd: 7,  kind: 'blink_crit', desc: 'Avança 130px com impacto garantido.' },
      { lvl: 7,  type: 'active',  name: 'Muralha Inabalável',  icon: '🏰', cd: 10, kind: 'shield', dur: 5.0, desc: 'Escudo de 5 segundos (-75% dano).' },
      { lvl: 8,  type: 'active',  name: 'Sobrecarga Hidráulica',icon: '⚡', cd: 10, kind: 'cdr_burst', desc: 'Reduz 4s das recargas ativas.' },
      { lvl: 9,  type: 'active',  name: 'Morteiro Triplo',     icon: '🔱', cd: 10, kind: 'fan_3', mult: 0.65, desc: 'Dispara 3 projéteis de artilharia.' },
      { lvl: 10, type: 'active',  name: 'Núcleo Regenerativo', icon: '💚', cd: 11, kind: 'heal', amount: 95, desc: 'Restaura 95 HP imediatamente!' },
      { lvl: 11, type: 'active',  name: 'Terremoto',           icon: '🌋', cd: 11, kind: 'buff_shot', mult: 1.65, rad: 55, desc: 'Devasta o chão e causa 1.65x de dano.' },
      { lvl: 12, type: 'active',  name: 'Salva Dupla',         icon: '💥', cd: 9,  kind: 'double_shot', mult: 0.9, desc: 'Dois disparos pesados seguidos.' },
      { lvl: 13, type: 'active',  name: 'Fortaleza Móvel',     icon: '🔰', cd: 12, kind: 'shield', dur: 5.5, desc: 'Blindagem máxima por 5.5s.' },
      { lvl: 14, type: 'active',  name: 'Bombardeio Total',    icon: '☄️', cd: 14, kind: 'fan_5', mult: 0.55, desc: 'Chuva de 5 bombas de cerco.' },
      { lvl: 15, type: 'active',  name: 'Impacto Titânico',    icon: '🔨', cd: 12, kind: 'buff_shot', mult: 1.9, rad: 45, desc: 'Disparo de 1.9x de dano.' },
      { lvl: 16, type: 'active',  name: 'Juízo Final',         icon: '☢️', cd: 17, kind: 'buff_shot', mult: 2.35, rad: 60, desc: 'Ogiva suprema de 2.35x de dano!' },
      { lvl: 17, type: 'passive', name: 'Pele de Titânio',     icon: '🪨', kind: 'pas_def', desc: '+55 Defesa e regenera 3 HP/s.' },
      { lvl: 18, type: 'passive', name: 'Coração de Gigante',  icon: '❤️', kind: 'pas_hp', desc: '+110 HP Máximo permanente.' },
      { lvl: 19, type: 'passive', name: 'Turbinas Leves',      icon: '💨', kind: 'pas_speed', desc: '+30 Velocidade de Movimento.' },
      { lvl: 20, type: 'passive', name: 'Colosso Imortal',     icon: '👑', kind: 'pas_master_tnk', desc: '+80 HP, +45 Defesa e +25 Ataque.' }
    ],
    mage: [
      { lvl: 1,  type: 'active',  name: 'Bola de Fogo',        icon: '🔥', cd: 6,  kind: 'buff_shot', mult: 1.45, rad: 34, desc: 'Próximo tiro explode com 1.45x de dano.' },
      { lvl: 2,  type: 'active',  name: 'Luz Restauradora',    icon: '💚', cd: 8,  kind: 'heal', amount: 70, desc: 'Cura 70 HP com magia luminosa.' },
      { lvl: 3,  type: 'active',  name: 'Teleporte Arcano',    icon: '✨', cd: 7,  kind: 'blink_crit', desc: 'Teleporta 150px e garante Crítico!' },
      { lvl: 4,  type: 'active',  name: 'Faísca Instantânea',  icon: '⚡', cd: 4,  kind: 'instant_shot', mult: 0.85, desc: 'Disparo mágico instantâneo.' },
      { lvl: 5,  type: 'active',  name: 'Barreira Mística',    icon: '🔮', cd: 9,  kind: 'shield', dur: 4.0, desc: 'Escudo mágico que reduz 75% do dano.' },
      { lvl: 6,  type: 'active',  name: 'Levitação',           icon: '🪽', cd: 6,  kind: 'high_jump', desc: 'Flutua alto pelos céus da arena.' },
      { lvl: 7,  type: 'active',  name: 'Tríade Elemental',    icon: '🔱', cd: 9,  kind: 'fan_3', mult: 0.68, desc: 'Dispara 3 orbes arcanos em leque.' },
      { lvl: 8,  type: 'active',  name: 'Fluxo Temporal',      icon: '⏳', cd: 10, kind: 'cdr_burst', desc: 'Reduz 4.5s de todas as recargas.' },
      { lvl: 9,  type: 'active',  name: 'Meteoro Carmesim',    icon: '☄️', cd: 10, kind: 'buff_shot', mult: 1.75, rad: 48, desc: 'Explosão massiva de 1.75x de dano.' },
      { lvl: 10, type: 'active',  name: 'Bênção Suprema',      icon: '🌟', cd: 11, kind: 'heal', amount: 100, desc: 'Restaura 100 HP instantaneamente!' },
      { lvl: 11, type: 'active',  name: 'Raio Duplo',          icon: '🌩️', cd: 8,  kind: 'double_shot', mult: 0.9, desc: 'Dispara 2 raios seguidos.' },
      { lvl: 12, type: 'active',  name: 'Esfera de Aniquilação',icon: '🟣', cd: 11, kind: 'buff_shot', mult: 1.85, rad: 40, desc: 'Orbe concentrado de 1.85x de dano.' },
      { lvl: 13, type: 'active',  name: 'Santuário Arcano',    icon: '💠', cd: 12, kind: 'shield', dur: 4.8, desc: 'Proteção arcana por 4.8 segundos.' },
      { lvl: 14, type: 'active',  name: 'Chuva de Meteoros',   icon: '🌠', cd: 13, kind: 'fan_5', mult: 0.58, desc: 'Conjura 5 meteoros sobre o campo.' },
      { lvl: 15, type: 'active',  name: 'Nova Solar',          icon: '☀️', cd: 13, kind: 'buff_shot', mult: 2.05, rad: 50, desc: 'Explosão solar de 2.05x de dano.' },
      { lvl: 16, type: 'active',  name: 'Cataclismo Arcano',   icon: '💥', cd: 16, kind: 'buff_shot', mult: 2.4, rad: 56, desc: 'Magia proibida de 2.4x de dano!' },
      { lvl: 17, type: 'passive', name: 'Poder Arcano',        icon: '🔥', kind: 'pas_atk', desc: '+50 Ataque permanente.' },
      { lvl: 18, type: 'passive', name: 'Conjuração Acelerada',icon: '⏱️', kind: 'pas_firerate', desc: '+40 Velocidade de Disparo permanente.' },
      { lvl: 19, type: 'passive', name: 'Sabedoria Crítica',   icon: '🎯', kind: 'pas_crit', desc: '+40 Crítico e +25% Dano Crítico.' },
      { lvl: 20, type: 'passive', name: 'Arquimago Supremo',   icon: '👑', kind: 'pas_master_mag', desc: '+40 Ataque, +30 Vel. Disparo e +30 Crítico.' }
    ]
  };
  return templates[cid].map(s => ({ ...s, id: `${cid}_s${s.lvl}`, classId: cid }));
}

const ALL_CLASS_SKILLS = {
  assassin: buildClass20Skills('assassin'),
  fighter:  buildClass20Skills('fighter'),
  tank:     buildClass20Skills('tank'),
  mage:     buildClass20Skills('mage')
};

// ================= ITENS: ARMAS, ARMADURAS, RELÍQUIAS & POÇÕES ESSENCIAIS =================
const ITEMS = [
  // POÇÕES ESSENCIAIS (CONSUMÍVEIS DE BATALHA)
  {
    id: 'p_heal_s', slot: 'potion', potionKind: 'heal', icon: '🧪',
    name: 'Poção de Cura P', rarity: 'potion', price: 45,
    healPct: 0.10, cdSec: 60,
    desc: 'Recupera 10% do HP máximo imediatamente. Recarga na partida: 1m (60s).'
  },
  {
    id: 'p_heal_m', slot: 'potion', potionKind: 'heal', icon: '⚗️',
    name: 'Poção de Cura M', rarity: 'potion', price: 95,
    healPct: 0.25, cdSec: 80,
    desc: 'Recupera 25% do HP máximo imediatamente. Recarga na partida: 1m20s (80s).'
  },
  {
    id: 'p_heal_g', slot: 'potion', potionKind: 'heal', icon: '🏺',
    name: 'Poção de Cura G', rarity: 'potion', price: 160,
    healPct: 0.38, cdSec: 120,
    desc: 'Recupera 38% do HP máximo imediatamente. Recarga na partida: 2m (120s).'
  },
  {
    id: 'p_atk', slot: 'potion', potionKind: 'atk', icon: '🔥',
    name: 'Poção de Ataque', rarity: 'potion', price: 110,
    atkMult: 1.35, durSec: 12, cdSec: 45,
    desc: 'Aumenta o Ataque em +35% por 12 segundos na partida! Recarga: 45s.'
  },
  {
    id: 'p_spd', slot: 'potion', potionKind: 'atk_speed', icon: '⚡',
    name: 'Poção Vel. de Ataque', rarity: 'potion', price: 110,
    fireRateBonus: 65, durSec: 12, cdSec: 45,
    desc: 'Aumenta a Velocidade de Ataque (+65 Vel. Disparo) por 12s na partida! Recarga: 45s.'
  },

  // ARMAS
  { id: 'w_rusty',      slot: 'weapon', visual: 'cannon',   icon: '🔫', name: 'Canhão de Bronze',     rarity: 'common',    price: 0,   atk: 12, def: 0,  fireRate: 5,  moveSpeed: 0,  crit: 5,  radius: 46, color: '#ffe066', desc: 'Canhão leve inicial.' },
  { id: 'w_crossbow',   slot: 'weapon', visual: 'crossbow', icon: '🏹', name: 'Besta Relâmpago',      rarity: 'rare',      price: 180, atk: 20, def: 0,  fireRate: 24, moveSpeed: 6,  crit: 18, radius: 46, color: '#63e6be', desc: 'Aumenta muito a Velocidade de Disparo e Crítico.' },
  { id: 'w_black_pistol', slot: 'weapon', visual: 'black_pistol', icon: '🔫', name: 'Pistola Negra', rarity: 'rare', price: 210, atk: 26, def: 0, fireRate: 28, moveSpeed: 10, crit: 22, radius: 42, color: '#adb5bd', speedMult: 1.18, desc: 'Pistola tática escura na mão: tiro ágil, alta cadência e críticos rápidos.' },
  { id: 'w_snake_rifle', slot: 'weapon', visual: 'snake_rifle', icon: '🐍', name: 'Rifle Cobra', rarity: 'epic', price: 420, atk: 46, def: 2, fireRate: 18, moveSpeed: 5, crit: 25, radius: 58, color: '#20c997', speedMult: 1.28, desc: 'Rifle de precisão com serpente esmeralda e detalhes dourados; projétil veloz e explosivo.' },
  { id: 'w_greatsword', slot: 'weapon', visual: 'blade',    icon: '⚔️', name: 'Lâmina-Canhão Real',   rarity: 'rare',      price: 230, atk: 34, def: 5,  fireRate: 8,  moveSpeed: 0,  crit: 12, radius: 56, color: '#74c0fc', desc: 'Alto Ataque físico e visual de lâmina.' },
  { id: 'w_staff',      slot: 'weapon', visual: 'staff',    icon: '🪄', name: 'Cajado Estelar',       rarity: 'epic',      price: 360, atk: 42, def: 4,  fireRate: 16, moveSpeed: 4,  crit: 22, radius: 64, color: '#d0bfff', desc: 'Cajado arcano com orbe flutuante.' },
  { id: 'w_dragon',     slot: 'weapon', visual: 'dragon',   icon: '🐉', name: 'Bazuca Dracônica',     rarity: 'legendary', price: 620, atk: 58, def: 8,  fireRate: 20, moveSpeed: 0,  crit: 28, radius: 72, color: '#ff6b6b', desc: 'Arma lendária com cabeça de dragão.' },
  { id: 'w_class_assassin', slot: 'weapon', classId: 'assassin', weaponType: 'melee', weaponSprite: 'armas/assassino.png', icon: 'armas/assassino.png', visual: 'blade', name: 'Adaga Sombria', rarity: 'epic', price: 390, atk: 42, def: 0, fireRate: 18, moveSpeed: 18, crit: 30, radius: 0, meleeRange: 88, meleeCooldownMs: 620, color: '#c77dff', desc: 'Adaga do Assassino: ataque corpo a corpo rápido, sem disparos.' },
  { id: 'w_class_fighter', slot: 'weapon', classId: 'fighter', weaponSprite: 'armas/guerreiro.png', icon: 'armas/guerreiro.png', visual: 'blade', name: 'Espada do Guerreiro', rarity: 'epic', price: 390, atk: 38, def: 12, fireRate: 12, moveSpeed: 4, crit: 12, radius: 56, color: '#ff9f43', desc: 'Espada exclusiva do Guerreiro.' },
  { id: 'w_class_tank', slot: 'weapon', classId: 'tank', weaponSprite: 'armas/tank.png', icon: 'armas/tank.png', visual: 'cannon', name: 'Canhão de Cerco do Tank', rarity: 'epic', price: 420, atk: 48, def: 18, fireRate: 6, moveSpeed: -4, crit: 8, radius: 68, color: '#3bc9db', desc: 'Canhão pesado exclusivo do Tank.' },
  { id: 'w_class_mage', slot: 'weapon', classId: 'mage', weaponSprite: 'armas/mago.png', icon: 'armas/mago.png', visual: 'staff', name: 'Cajado Arcano do Mago', rarity: 'epic', price: 410, atk: 46, def: 4, fireRate: 16, moveSpeed: 4, crit: 22, radius: 64, color: '#b197fc', desc: 'Cajado exclusivo do Mago.' },
  { id: 'w_class_healer', slot: 'weapon', classId: 'mage', weaponSprite: 'armas/curandeiro.png', icon: 'armas/curandeiro.png', visual: 'staff', name: 'Cetro do Curandeiro', rarity: 'rare', price: 340, atk: 32, def: 12, fireRate: 14, moveSpeed: 8, crit: 16, radius: 58, color: '#63e6be', desc: 'Cetro alternativo para a classe Mago/Curandeiro.' },

  // ARMADURAS
  { id: 'a_cloth',      slot: 'armor',  visual: 'tunic',    icon: '👕', name: 'Túnica de Aventureiro',rarity: 'common',    price: 0,   atk: 0,  def: 8,  fireRate: 0,  moveSpeed: 4,  crit: 0,  hp: 15, desc: 'Roupa leve inicial.' },
  { id: 'a_ninja',      slot: 'armor',  visual: 'hood',     icon: '🥷', name: 'Capuz das Sombras',    rarity: 'rare',      price: 190, atk: 8,  def: 14, fireRate: 12, moveSpeed: 22, crit: 15, hp: 25, desc: 'Capuz sombrio com cachecol esvoaçante.' },
  { id: 'a_knight',     slot: 'armor',  visual: 'plate',    icon: '🛡️', name: 'Armadura de Paladino', rarity: 'epic',      price: 340, atk: 6,  def: 38, fireRate: 0,  moveSpeed: -4, crit: 4,  hp: 75, desc: 'Elmo com pluma dourada e ombreiras de aço.' },
  { id: 'a_archmage',   slot: 'armor',  visual: 'hat',      icon: '🎩', name: 'Chapéu Arquimago',     rarity: 'legendary', price: 540, atk: 24, def: 24, fireRate: 18, moveSpeed: 10, crit: 20, hp: 55, desc: 'Chapéu pontudo de mago com estrelas.' },

  // CAPACETES
  { id: 'h_leather', slot: 'helmet', visual: 'leather_helmet', icon: '🪖', name: 'Elmo de Couro', rarity: 'common', price: 0, atk: 0, def: 8, fireRate: 0, moveSpeed: 2, crit: 0, hp: 15, desc: 'Capacete leve inicial para proteger a cabeça.' },
  { id: 'h_iron', slot: 'helmet', visual: 'iron_helmet', icon: '⛑️', name: 'Elmo de Ferro', rarity: 'rare', price: 220, atk: 2, def: 20, fireRate: 0, moveSpeed: -2, crit: 0, hp: 35, desc: 'Elmo reforçado que aumenta a defesa e a vida.' },
  { id: 'h_arcane', slot: 'helmet', visual: 'arcane_helmet', icon: '🔮', name: 'Diadema Arcano', rarity: 'epic', price: 390, atk: 12, def: 12, fireRate: 8, moveSpeed: 4, crit: 8, hp: 25, desc: 'Diadema mágico que equilibra poder e proteção.' },

  // RELÍQUIAS
  { id: 'r_ring',       slot: 'relic',  visual: 'orb',      icon: '🔮', name: 'Esfera de Quartzo',    rarity: 'common',    price: 0,   atk: 4,  def: 4,  fireRate: 4,  moveSpeed: 4,  crit: 4,  desc: 'Orbe flutuante básico.' },
  { id: 'r_wings',      slot: 'relic',  visual: 'wings',    icon: '🪽', name: 'Asas Celestiais',      rarity: 'epic',      price: 350, atk: 12, def: 10, fireRate: 18, moveSpeed: 28, crit: 14, desc: 'Asas douradas nas costas do personagem.' },
  { id: 'r_halo',       slot: 'relic',  visual: 'halo',     icon: '👑', name: 'Coroa Solar Suprema',  rarity: 'legendary', price: 580, atk: 28, def: 22, fireRate: 20, moveSpeed: 12, crit: 28, desc: 'Auréola flamejante sobre a cabeça.' }
];

// ================= GERENCIADOR DE ASSETS & ESTATÍSTICAS CUSTOMIZADAS (ÁREA ADMINISTRATIVA) =================
const DEFAULT_ITEM_DATA = {};
ITEMS.forEach(it => {
  DEFAULT_ITEM_DATA[it.id] = JSON.parse(JSON.stringify(it));
});

const DEFAULT_SKILL_DATA = {};
Object.keys(ALL_CLASS_SKILLS).forEach(cid => {
  ALL_CLASS_SKILLS[cid].forEach(sk => {
    DEFAULT_SKILL_DATA[sk.id] = { ...JSON.parse(JSON.stringify(sk)), unlockLevel: sk.lvl };
  });
});

const DEFAULT_CLASS_DATA = {};
Object.keys(CLASSES).forEach(cid => {
  DEFAULT_CLASS_DATA[cid] = JSON.parse(JSON.stringify(CLASSES[cid]));
});

const ITEM_SPRITE_CACHE = {};
function getItemSpriteImage(src) {
  if (!src || typeof src !== 'string') return null;
  const isImg = src.startsWith('data:image') || src.endsWith('.png') || src.endsWith('.jpg') || src.endsWith('.jpeg') || src.endsWith('.webp') || src.endsWith('.svg') || src.includes('/');
  if (!isImg) return null;
  // Assets do jogo ficam na raiz do repositório; usar caminho absoluto evita
  // que páginas internas/telas de lobby procurem a imagem na pasta errada.
  const resolvedSrc = src;
  if (!ITEM_SPRITE_CACHE[resolvedSrc]) {
    const img = new Image();
    img.src = resolvedSrc;
    ITEM_SPRITE_CACHE[resolvedSrc] = img;
  }
  const cached = ITEM_SPRITE_CACHE[resolvedSrc];
  return (cached.complete && cached.naturalWidth > 0) ? cached : null;
}

function loadCustomAdminData() {
  try {
    const rawV2 = localStorage.getItem('arena_wars_admin_config_v2');
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && typeof parsed === 'object') {
        return {
          items: parsed.items || {},
          skills: parsed.skills || {},
          classes: parsed.classes || {}
        };
      }
    }
    const rawV1 = localStorage.getItem('arena_wars_custom_assets_v1');
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1);
      if (parsedV1 && typeof parsedV1 === 'object') {
        return { items: parsedV1, skills: {}, classes: {} };
      }
    }
  } catch (e) {}
  return { items: {}, skills: {}, classes: {} };
}

let customAdminData = loadCustomAdminData();

function applyAllAdminOverrides() {
  // 1. Itens & Produtos
  ITEMS.forEach(it => {
    const def = DEFAULT_ITEM_DATA[it.id];
    const custom = customAdminData.items[it.id] || {};
    // Restaura propriedades numéricas e textuais do padrão primeiro
    Object.keys(it).forEach(k => { delete it[k]; });
    Object.assign(it, JSON.parse(JSON.stringify(def)));

    if (custom.name !== undefined && custom.name !== '') it.name = custom.name;
    if (custom.desc !== undefined && custom.desc !== '') it.desc = custom.desc;
    if (custom.price !== undefined) it.price = Number(custom.price);

    if (custom.stats && typeof custom.stats === 'object') {
      const statKeys = ['atk', 'def', 'fireRate', 'moveSpeed', 'crit', 'hp', 'precision', 'range', 'radius', 'healPct', 'atkMult', 'fireRateBonus', 'durSec', 'cdSec'];
      statKeys.forEach(sk => {
        if (custom.stats[sk] !== undefined && custom.stats[sk] !== null && custom.stats[sk] !== '') {
          it[sk] = Number(custom.stats[sk]);
        }
      });
    }

    if (custom.icon) {
      it.icon = custom.icon;
      it.customSprite = custom.icon;
      it.useCustomInGame = custom.useInGame !== false;
      it.customSpriteScale = Number(custom.spriteScale) || 1.0;
      getItemSpriteImage(custom.icon);
    } else {
      it.customSprite = it.weaponSprite || null;
      it.useCustomInGame = !!it.weaponSprite;
      it.customSpriteScale = 1.0;
      if (it.weaponSprite) getItemSpriteImage(it.weaponSprite);
    }
  });

  // 2. Habilidades
  Object.keys(ALL_CLASS_SKILLS).forEach(cid => {
    ALL_CLASS_SKILLS[cid].forEach(sk => {
      const def = DEFAULT_SKILL_DATA[sk.id];
      const custom = customAdminData.skills[sk.id] || {};
      Object.keys(sk).forEach(k => { delete sk[k]; });
      Object.assign(sk, JSON.parse(JSON.stringify(def)));

      if (custom.icon) {
        sk.icon = custom.icon;
        getItemSpriteImage(custom.icon);
      }
      if (custom.name !== undefined && custom.name !== '') sk.name = custom.name;
       if (custom.unlockLevel !== undefined && custom.unlockLevel !== '') sk.unlockLevel = Math.max(1, Math.min(100, Math.round(Number(custom.unlockLevel) || 1)));
      if (custom.desc !== undefined && custom.desc !== '') sk.desc = custom.desc;
      if (custom.stats && typeof custom.stats === 'object') {
        ['cd', 'mult', 'rad', 'amount', 'dur'].forEach(k => {
          if (custom.stats[k] !== undefined && custom.stats[k] !== null && custom.stats[k] !== '') {
            sk[k] = Number(custom.stats[k]);
          }
        });
      }
    });
  });

  // 3. Classes
  Object.keys(CLASSES).forEach(cid => {
    const cls = CLASSES[cid];
    const def = DEFAULT_CLASS_DATA[cid];
    const custom = customAdminData.classes[cid] || {};
    Object.assign(cls, JSON.parse(JSON.stringify(def)));

    if (custom.icon) {
      cls.icon = custom.icon;
      getItemSpriteImage(custom.icon);
    }
    if (custom.name !== undefined && custom.name !== '') cls.name = custom.name;
    if (custom.desc !== undefined && custom.desc !== '') cls.desc = custom.desc;
    if (custom.shotCdBase !== undefined && custom.shotCdBase !== '') cls.shotCdBase = Math.max(0.2, Number(custom.shotCdBase));
    if (custom.base && typeof custom.base === 'object') {
      ['hp', 'atk', 'def', 'fireRate', 'moveSpeed', 'crit'].forEach(k => {
        if (custom.base[k] !== undefined && custom.base[k] !== null && custom.base[k] !== '') {
          cls.base[k] = Number(custom.base[k]);
        }
      });
    }
  });
}

function saveCustomAdminData() {
  try {
    localStorage.setItem('arena_wars_admin_config_v2', JSON.stringify(customAdminData));
  } catch (e) {
    alert('Aviso: o arquivo de imagem é muito grande para o armazenamento local do navegador. Tente uma imagem menor (ex: até 300 KB).');
  }
  applyAllAdminOverrides();
}

applyAllAdminOverrides();

const MAPS_INFO = {
  classic: { name: '🌳 Vale Verdejante',    sky1: '#228be6', sky2: '#a5d8ff', top: [81, 207, 102],  mid: [186, 123, 72],  deep: [92, 103, 125],  bgStyle: 'hills',    indestructibleStyle: 'stone_pillar' },
  canyon:  { name: '🏜️ Desfiladeiro Rubro', sky1: '#d9480f', sky2: '#ffd8a8', top: [247, 103, 7],   mid: [201, 65, 18],   deep: [110, 38, 18],   bgStyle: 'mesas',    indestructibleStyle: 'sandstone_bunker' },
  islands: { name: '🏝️ Ilhas Celestes',     sky1: '#0c8599', sky2: '#c5f6fa', top: [56, 217, 169],  mid: [230, 179, 108], deep: [70, 95, 120],   bgStyle: 'floating', indestructibleStyle: 'crystal_monolith' },
  volcano: { name: '🌋 Cratera Vulcânica',  sky1: '#2b060a', sky2: '#b02a2a', top: [255, 107, 107], mid: [73, 80, 87],    deep: [33, 37, 41],    bgStyle: 'volcanoes',indestructibleStyle: 'obsidian_anvil' },
  glacier: { name: '❄️ Geleira Polar',      sky1: '#1864ab', sky2: '#e7f5ff', top: [227, 250, 252], mid: [116, 192, 252], deep: [51, 154, 240],  bgStyle: 'peaks',    indestructibleStyle: 'ice_fortress' },
  ruins:   { name: '🏛️ Ruínas Antigas',     sky1: '#343a40', sky2: '#dee2e6', top: [148, 216, 45],  mid: [134, 142, 150], deep: [73, 80, 87],    bgStyle: 'pillars',  indestructibleStyle: 'ancient_gate' },
  citadel: { name: '🏭 Cidadela Industrial', sky1: '#1c2430', sky2: '#435368', top: [138, 134, 128], mid: [96, 92, 88], deep: [52, 56, 64], bgStyle: 'citadel', indestructibleStyle: 'ancient_gate', bgImage: 'mapas/mapa1.jpeg' }
};


const RANK_TIERS = [
  { id: 'bronze',    name: 'Bronze',     icon: '🥉', color: '#cd7f32' },
  { id: 'silver',    name: 'Prata',      icon: '🥈', color: '#ced4da' },
  { id: 'gold',      name: 'Ouro',       icon: '🥇', color: '#ffd43b' },
  { id: 'diamond',   name: 'Diamante',   icon: '💎', color: '#4ce8ff' },
  { id: 'legendary', name: 'Legendário', icon: '👑', color: '#ff6b6b' }
];
const STARS_PER_RANK = 5;
const MAX_RANK_POINTS = RANK_TIERS.length * STARS_PER_RANK; // 25 estrelas no total (5 por elo)

function getRankInfo(rankPoints = 0) {
  const clamped = Math.max(0, Math.min(MAX_RANK_POINTS, Number(rankPoints) || 0));
  if (clamped >= MAX_RANK_POINTS) {
    const topTier = RANK_TIERS[RANK_TIERS.length - 1];
    return {
      ...topTier,
      division: STARS_PER_RANK,
      starsInDivision: STARS_PER_RANK,
      points: clamped,
      maxPoints: MAX_RANK_POINTS,
      isMax: true,
      label: `${topTier.name} ${STARS_PER_RANK} (★ ${STARS_PER_RANK}/${STARS_PER_RANK})`,
      shortLabel: `${topTier.icon} ${topTier.name} ${STARS_PER_RANK} · ★${STARS_PER_RANK}/5`
    };
  }
  const tierIdx = Math.min(RANK_TIERS.length - 1, Math.floor(clamped / STARS_PER_RANK));
  const tier = RANK_TIERS[tierIdx];
  const progressInTier = clamped % STARS_PER_RANK; // 0..4
  const division = Math.min(STARS_PER_RANK, progressInTier + 1); // 1..5
  return {
    ...tier,
    division,
    starsInDivision: progressInTier,
    points: clamped,
    maxPoints: MAX_RANK_POINTS,
    isMax: false,
    label: `${tier.name} ${division} (★ ${progressInTier}/${STARS_PER_RANK})`,
    shortLabel: `${tier.icon} ${tier.name} ${division} · ★${progressInTier}/5`
  };
}

function applyRankedStarDelta(delta) {
  const prev = Math.max(0, Math.min(MAX_RANK_POINTS, Number(playerState.rankPoints) || 0));
  const next = Math.max(0, Math.min(MAX_RANK_POINTS, prev + delta));
  playerState.rankPoints = next;
  const beforeInfo = getRankInfo(prev);
  const afterInfo = getRankInfo(next);
  if (afterInfo.points > beforeInfo.points) {
    if (afterInfo.id !== beforeInfo.id) {
      showToast(`🏆 SUBIU DE ELO! Agora você é ${afterInfo.icon} ${afterInfo.name} ${afterInfo.division}!`);
    } else if (afterInfo.division > beforeInfo.division) {
      showToast(`⭐ Avançou para ${afterInfo.icon} ${afterInfo.name} ${afterInfo.division}!`);
    } else {
      showToast(`⭐ +1 Estrela em ${afterInfo.icon} ${afterInfo.name} ${afterInfo.division} (${afterInfo.starsInDivision}/5)!`);
    }
  } else if (afterInfo.points < beforeInfo.points) {
    if (afterInfo.id !== beforeInfo.id) {
      showToast(`📉 Caiu para ${afterInfo.icon} ${afterInfo.name} ${afterInfo.division}.`);
    } else {
      showToast(`💔 -1 Estrela em ${afterInfo.icon} ${afterInfo.name} ${afterInfo.division} (${afterInfo.starsInDivision}/5).`);
    }
  }
  return { prev, next, delta: next - prev, beforeInfo, afterInfo };
}

const CUSTOM_ROOMS = [
  { code: '#ARENA-101', name: 'Duelo 1x1 Rápido', mode: '1v1', matchType: 'normal', balanceMode: 'standard', map: 'classic', diff: 'normal', host: 'Kael_Pro', password: '' },
  { code: '#ARENA-202', name: 'Duplas Equilibradas', mode: '2v2', matchType: 'normal', balanceMode: 'balanced', map: 'canyon', diff: 'normal', host: 'Lyra_Maga', password: '' },
  { code: '#ARENA-303', name: 'Ranked Esquadrão', mode: '3v3', matchType: 'ranked', balanceMode: 'standard', map: 'volcano', diff: 'hard', host: 'Brutus_BR', password: '123' },
  { code: '#ARENA-404', name: 'Guerra Total 4x4', mode: '4v4', matchType: 'ranked', balanceMode: 'balanced', map: 'glacier', diff: 'hard', host: 'Zed_Arena', password: '' }
];

// ================= ESTADO DO JOGADOR & PERSISTÊNCIA =================
const defaultState = {
  accountLevel: 1,
  accountXp: 0,
  rankPoints: 0,
  gold: 650,
  selectedClass: 'assassin',
  attrAlloc: { atk: 0, def: 0, fireRate: 0, moveSpeed: 0, crit: 0 },
  classProgress: {
    assassin: { level: 1, xp: 0 },
    fighter:  { level: 1, xp: 0 },
    tank:     { level: 1, xp: 0 },
    mage:     { level: 1, xp: 0 }
  },
  ownedItems: ['w_rusty', 'w_class_assassin', 'a_cloth', 'h_leather', 'r_ring'],
  potionsCount: {
    p_heal_s: 2,
    p_heal_m: 1,
    p_heal_g: 0,
    p_atk: 1,
    p_spd: 1
  },
  equippedPotions: ['p_heal_s', 'p_atk'],
  equipped: { weapon: 'w_class_assassin', armor: 'a_cloth', helmet: 'h_leather', relic: 'r_ring' },
  builds: {
    assassin: { actives: ['assassin_s1', null, null, null, null], passive: null },
    fighter:  { actives: ['fighter_s1',  null, null, null, null], passive: null },
    tank:     { actives: ['tank_s1',     null, null, null, null], passive: null },
    mage:     { actives: ['mage_s1',     null, null, null, null], passive: null }
  },
  friends: ['Kael_Pro']
};

let playerState = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem('arena_wars_save_v7');
    if (raw) {
      const p = JSON.parse(raw);
      return {
        ...defaultState,
        ...p,
        ownedItems: [...new Set([...(Array.isArray(p.ownedItems) ? p.ownedItems : defaultState.ownedItems), 'w_class_assassin', 'h_leather'])],
        equipped: {
          ...defaultState.equipped,
          ...(p.equipped || {}),
          weapon: p.selectedClass === 'assassin' && (!p.equipped?.weapon || p.equipped.weapon === 'w_rusty')
            ? 'w_class_assassin' : (p.equipped?.weapon || defaultState.equipped.weapon)
        },
        rankPoints: Math.max(0, Math.min(MAX_RANK_POINTS, Number(p.rankPoints) || 0)),
        attrAlloc: { ...defaultState.attrAlloc, ...(p.attrAlloc || {}) },
        classProgress: { ...defaultState.classProgress, ...(p.classProgress || {}) },
        potionsCount: { ...defaultState.potionsCount, ...(p.potionsCount || {}) },
        equippedPotions: Array.isArray(p.equippedPotions) ? p.equippedPotions : ['p_heal_s', 'p_atk'],
        builds: { ...defaultState.builds, ...(p.builds || {}) },
        friends: p.friends || ['Kael_Pro']
      };
    }
  } catch (e) {}
  return JSON.parse(JSON.stringify(defaultState));
}

function saveState() {
  try { localStorage.setItem('arena_wars_save_v7', JSON.stringify(playerState)); } catch (e) {}
}

function accountXpNeeded(lvl) { return 100 + (lvl - 1) * 35; }
function classXpNeeded(lvl) { return 80 + (lvl - 1) * 25; }

function totalAttrPointsEarned() {
  return 5 + (playerState.accountLevel - 1) * 3;
}
function totalAttrPointsSpent() {
  return Object.values(playerState.attrAlloc).reduce((a, b) => a + (Number(b) || 0), 0);
}
function availableAttrPoints() {
  return Math.max(0, totalAttrPointsEarned() - totalAttrPointsSpent());
}

function grantProgress(accXp, clsXp, goldAmount) {
  playerState.gold += goldAmount;
  const cid = playerState.selectedClass;

  if (playerState.accountLevel < 100) {
    playerState.accountXp += accXp;
    while (playerState.accountLevel < 100 && playerState.accountXp >= accountXpNeeded(playerState.accountLevel)) {
      playerState.accountXp -= accountXpNeeded(playerState.accountLevel);
      playerState.accountLevel++;
      const newlyUnlocked = ALL_CLASS_SKILLS[cid].filter(s => Number(s.unlockLevel || s.lvl) === playerState.accountLevel);
      newlyUnlocked.forEach(skill => autoEquipIfEmptySlot(cid, skill));
      showToast(`🎉 CONTA NÍVEL ${playerState.accountLevel}! (+3 Pontos de Atributo)${newlyUnlocked.length ? ` · ${newlyUnlocked.length} habilidade(s) desbloqueada(s)` : ''}`);
    }
  }

  const cp = playerState.classProgress[cid];
  if (cp.level < 20) {
    cp.xp += clsXp;
    while (cp.level < 20 && cp.xp >= classXpNeeded(cp.level)) {
      cp.xp -= classXpNeeded(cp.level);
      cp.level++;
      sfx.play('victory');
      showToast(`🎭 ${CLASSES[cid].name.toUpperCase()} NV.${cp.level}!`);
    }
  }

  saveState();
  refreshLobbyUI();
}

function autoEquipIfEmptySlot(cid, skill) {
  if (!skill) return;
  const b = playerState.builds[cid];
  if (skill.type === 'passive' && !b.passive) {
    b.passive = skill.id;
  } else if (skill.type === 'active') {
    const emptyIdx = b.actives.findIndex(x => !x);
    if (emptyIdx >= 0 && !b.actives.includes(skill.id)) {
      b.actives[emptyIdx] = skill.id;
    }
  }
}

// ================= CÁLCULO PRECISO DOS ATRIBUTOS + ESCALA DE CLASSE =================
function computeCombatStats(classId = playerState.selectedClass, equippedIds = playerState.equipped, alloc = playerState.attrAlloc, passiveId = null, unitLevel = playerState.accountLevel, opts = {}) {
  if (opts && opts.balancedMode) {
    const cls = CLASSES[classId] || CLASSES.assassin;
    const eq = equippedIds || {};
    const wItem = ITEMS.find(it => it.id === eq.weapon);
    const aItem = ITEMS.find(it => it.id === eq.armor);
    const hItem = ITEMS.find(it => it.id === eq.helmet);
    const rItem = ITEMS.find(it => it.id === eq.relic);
    const pasId = passiveId !== undefined ? passiveId : (playerState.builds[classId] && playerState.builds[classId].passive);
    const pasObj = pasId ? ALL_CLASS_SKILLS[classId].find(s => s.id === pasId) : null;
    const critDmgMult = pasObj && pasObj.kind === 'pas_crit' ? 1.75 : 1.50;
    const hpRegen = pasObj && pasObj.kind === 'pas_def' ? 3 : 0;
    const eqPrec = (wItem && wItem.precision) || (aItem && aItem.precision) || (hItem && hItem.precision) || (rItem && rItem.precision) || 0;
    const eqRange = (wItem && wItem.range) || (aItem && aItem.range) || (hItem && hItem.range) || (rItem && rItem.range) || 0;
    const blastRadius = (wItem && wItem.radius) || 48;
    const projColor = (wItem && wItem.color) || cls.color || '#ffe066';
    const eqStats = {
      hp: 500,
      atk: 100,
      def: 100,
      fireRate: 100,
      moveSpeed: 100,
      crit: 40,
      critDmgMult,
      blastRadius,
      projColor,
      hpRegen,
      precision: eqPrec,
      range: eqRange,
      rangeSpeedMult: Math.max(0.65, 1 + eqRange / 100),
      windResistMult: Math.max(0.15, 1 - Math.min(85, Math.max(0, eqPrec)) / 100),
      breakdown: {}
    };
    for (const k of ['hp', 'atk', 'def', 'fireRate', 'moveSpeed', 'crit']) {
      eqStats.breakdown[k] = { base: eqStats[k], upgraded: 0, equip: 0, passive: 0, growthPct: 0, growthVal: 0, total: eqStats[k] };
    }
    eqStats.actualShotCdMs = 950;
    eqStats.actualPxSpeed = 240;
    eqStats.critChancePct = 10;
    return eqStats;
  }
  const cls = CLASSES[classId];
  const lvl = Math.max(1, Number(unitLevel) || 1);
  const growth = cls.growthPct || { hp: 0, atk: 0, def: 0, fireRate: 0, moveSpeed: 0, crit: 0 };

  const baseVals = {
    hp: cls.base.hp,
    atk: cls.base.atk,
    def: cls.base.def,
    fireRate: cls.base.fireRate,
    moveSpeed: cls.base.moveSpeed,
    crit: cls.base.crit
  };

  // Cada +1 ponto distribuído em um atributo sobe exatamente +1 nesse atributo!
  const playerUpgraded = {
    hp: (lvl - 1) * 10,
    atk: (Number(alloc.atk) || 0) * 1,
    def: (Number(alloc.def) || 0) * 1,
    fireRate: (Number(alloc.fireRate) || 0) * 1,
    moveSpeed: (Number(alloc.moveSpeed) || 0) * 1,
    crit: (Number(alloc.crit) || 0) * 1
  };

  const equipBonus = { hp: 0, atk: 0, def: 0, fireRate: 0, moveSpeed: 0, crit: 0, precision: 0, range: 0 };
  let blastRadius = 48;
  let projColor = '#ffe066';

  if (equippedIds) {
    for (const slot of ['weapon', 'armor', 'helmet', 'relic']) {
      const item = ITEMS.find(it => it.id === equippedIds[slot]);
      if (!item) continue;
      equipBonus.atk += item.atk || 0;
      equipBonus.def += item.def || 0;
      equipBonus.fireRate += item.fireRate || 0;
      equipBonus.moveSpeed += item.moveSpeed || 0;
      equipBonus.crit += item.crit || 0;
      equipBonus.hp += item.hp || 0;
      equipBonus.precision += item.precision || 0;
      equipBonus.range += item.range || 0;
      if (item.radius) blastRadius = item.radius;
      if (item.color) projColor = item.color;
    }
  }

  const passiveBonus = { hp: 0, atk: 0, def: 0, fireRate: 0, moveSpeed: 0, crit: 0 };
  let critDmgMult = 1.50;
  let hpRegen = 0;

  const pasId = passiveId !== undefined ? passiveId : (playerState.builds[classId] && playerState.builds[classId].passive);
  const pasObj = pasId ? ALL_CLASS_SKILLS[classId].find(s => s.id === pasId) : null;
  if (pasObj) {
    if (pasObj.kind === 'pas_crit') { passiveBonus.crit += 45; critDmgMult += 0.25; }
    if (pasObj.kind === 'pas_speed') { passiveBonus.moveSpeed += 30; }
    if (pasObj.kind === 'pas_firerate') { passiveBonus.fireRate += 35; }
    if (pasObj.kind === 'pas_atk') { passiveBonus.atk += 45; }
    if (pasObj.kind === 'pas_def') { passiveBonus.def += 45; hpRegen = 3; }
    if (pasObj.kind === 'pas_hp') { passiveBonus.hp += 110; }
    if (pasObj.kind === 'pas_master_ass') { passiveBonus.atk += 35; passiveBonus.crit += 35; passiveBonus.fireRate += 20; }
    if (pasObj.kind === 'pas_master_fig') { passiveBonus.atk += 30; passiveBonus.def += 30; passiveBonus.fireRate += 30; }
    if (pasObj.kind === 'pas_master_tnk') { passiveBonus.hp += 80; passiveBonus.def += 45; passiveBonus.atk += 25; }
    if (pasObj.kind === 'pas_master_mag') { passiveBonus.atk += 40; passiveBonus.fireRate += 30; passiveBonus.crit += 30; }
  }

  const stats = {
    critDmgMult,
    blastRadius,
    projColor,
    hpRegen,
    precision: equipBonus.precision,
    range: equipBonus.range,
    rangeSpeedMult: Math.max(0.65, 1 + (equipBonus.range || 0) / 100),
    windResistMult: Math.max(0.15, 1 - Math.min(85, Math.max(0, equipBonus.precision || 0)) / 100),
    breakdown: {}
  };

  for (const k of ['hp', 'atk', 'def', 'fireRate', 'moveSpeed', 'crit']) {
    const subtotal = baseVals[k] + playerUpgraded[k] + equipBonus[k] + passiveBonus[k];
    const classScaleBonus = Math.round(subtotal * (growth[k] || 0));
    stats[k] = subtotal + classScaleBonus;
    stats.breakdown[k] = {
      base: baseVals[k],
      upgraded: playerUpgraded[k],
      equip: equipBonus[k],
      passive: passiveBonus[k],
      growthPct: Math.round((growth[k] || 0) * 1000) / 10,
      growthVal: classScaleBonus,
      total: stats[k]
    };
  }

  stats.actualPxSpeed = Math.max(160, Math.round(stats.moveSpeed * 2.2));
  stats.critChancePct = Math.min(65, Math.round(stats.crit * 0.25));

  return stats;
}

// ================= DESENHO CARTOON DO PERSONAGEM =================
function drawCartoonHero(c, x, y, opts) {
  const {
    classColor = '#38d9a9',
    facing = 1,
    aimAngle = 0.4,
    walkAnim = 0,
    idleAnim = 0,
    onGround = true,
    vx = 0,
    squashX = 1,
    squashY = 1,
    tilt = 0,
    recoil = 0,
    hurtFlash = 0,
    equipped = playerState.equipped,
    shieldActive = false,
    teamRing = null,
    atkBuff = false,
    spdBuff = false,
    skipWeapon = false
  } = opts;

  const wpn = ITEMS.find(i => i.id === equipped.weapon) || ITEMS.find(i => i.slot === 'weapon');
  const arm = ITEMS.find(i => i.id === equipped.armor) || ITEMS.find(i => i.slot === 'armor');
  const helmet = ITEMS.find(i => i.id === equipped.helmet) || ITEMS.find(i => i.slot === 'helmet');
  const rel = ITEMS.find(i => i.id === equipped.relic) || ITEMS.find(i => i.slot === 'relic');

  const speed = Math.abs(vx);
  const isRunning = onGround && speed > 18;
  const breath = Math.sin(idleAnim) * 1.8;
  const bob = isRunning ? Math.abs(Math.sin(walkAnim)) * -4.8 : breath;

  c.save();
  c.translate(x, y);

  if (teamRing) {
    c.strokeStyle = teamRing;
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(0, 26, 22, 6, 0, 0, Math.PI * 2);
    c.stroke();
  }

  // Aura de Poção Ativa (Ataque ou Velocidade)
  if (atkBuff || spdBuff) {
    c.strokeStyle = atkBuff ? '#ff6b6b' : '#4ce8ff';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 0, 34 + Math.sin(idleAnim * 3) * 3, 0, Math.PI * 2);
    c.stroke();
  }

  c.translate(0, 25);
  c.scale(squashX, squashY);
  c.translate(0, -25 + bob);
  c.rotate(tilt);
  if (facing < 0) c.scale(-1, 1);

  c.lineWidth = 3;
  c.strokeStyle = '#0d1526';

  const relSprite = (rel && rel.useCustomInGame && rel.customSprite) ? getItemSpriteImage(rel.customSprite) : null;
  if (relSprite) {
    const sc = rel.customSpriteScale || 1.0;
    const sw = 30 * sc;
    const sh = 30 * sc;
    c.save();
    c.translate(-22, -22 + Math.sin(idleAnim * 2.2) * 3);
    c.drawImage(relSprite, -sw / 2, -sh / 2, sw, sh);
    c.restore();
  } else if (rel.visual === 'wings') {
    const flap = Math.sin(idleAnim * 2.2) * 0.18;
    c.save();
    c.translate(-14, -4);
    c.rotate(-0.3 + flap);
    c.fillStyle = '#fff3bf';
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-28, -24, -18, -32);
    c.quadraticCurveTo(-4, -18, 0, -6);
    c.fill();
    c.stroke();
    c.restore();
  }

  const legSwing = isRunning ? Math.sin(walkAnim) * 0.72 : (onGround ? 0 : -0.35);
  c.save();
  c.translate(-5, 12);
  c.rotate(-legSwing);
  c.fillStyle = arm.visual === 'plate' ? '#868e96' : '#2b3a55';
  c.beginPath(); c.roundRect(-5, 0, 10, 14, 4); c.fill(); c.stroke();
  c.restore();

  c.save();
  c.translate(5, 12);
  c.rotate(legSwing);
  c.fillStyle = arm.visual === 'plate' ? '#adb5bd' : '#3b4e70';
  c.beginPath(); c.roundRect(-5, 0, 10, 14, 4); c.fill(); c.stroke();
  c.restore();

  c.fillStyle = hurtFlash > 0 ? '#ffffff' : classColor;
  c.beginPath();
  c.roundRect(-16, -15, 32, 28, 12);
  c.fill();
  c.stroke();

  const armSprite = (arm && arm.useCustomInGame && arm.customSprite) ? getItemSpriteImage(arm.customSprite) : null;
  if (armSprite) {
    const sc = arm.customSpriteScale || 1.0;
    const sw = 34 * sc;
    const sh = 34 * sc;
    c.save();
    c.translate(0, -2);
    c.drawImage(armSprite, -sw / 2, -sh / 2, sw, sh);
    c.restore();
  } else if (arm.visual === 'plate') {
    c.fillStyle = '#ced4da';
    c.beginPath(); c.roundRect(-14, -10, 28, 18, 7); c.fill(); c.stroke();
    c.fillStyle = '#ffd43b';
    c.beginPath(); c.arc(-13, -11, 7, 0, Math.PI * 2); c.fill(); c.stroke();
  } else if (arm.visual === 'hood') {
    const wave = Math.sin(idleAnim * 2.5 + walkAnim) * 4;
    c.fillStyle = '#7048e8';
    c.beginPath();
    c.roundRect(-15, -5, 30, 8, 4);
    c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(-14, 0);
    c.lineTo(-28, 4 + wave);
    c.lineTo(-24, 12 + wave);
    c.lineTo(-12, 4);
    c.fill(); c.stroke();
  } else if (arm.visual === 'hat') {
    c.fillStyle = '#5f3dc4';
    c.beginPath(); c.roundRect(-14, -8, 28, 18, 7); c.fill(); c.stroke();
  }

  if (arm.visual === 'hat') {
    c.fillStyle = '#6741d9';
    c.beginPath();
    c.ellipse(0, -16, 22, 5, 0, 0, Math.PI * 2);
    c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(-13, -16);
    c.lineTo(-3, -38);
    c.lineTo(12, -16);
    c.closePath();
    c.fill(); c.stroke();
  } else if (arm.visual === 'plate') {
    c.fillStyle = '#ffd43b';
    c.beginPath();
    c.moveTo(-4, -17);
    c.quadraticCurveTo(-16, -32, -2, -30);
    c.quadraticCurveTo(6, -26, 2, -17);
    c.fill(); c.stroke();
  } else {
    for (const ex of [-10, 10]) {
      c.fillStyle = arm.visual === 'hood' ? '#343a40' : classColor;
      c.beginPath(); c.arc(ex, -22, 8.5, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#ffc9c9';
      c.beginPath(); c.arc(ex, -22, 4, 0, Math.PI * 2); c.fill();
    }
  }

  const localAim = facing > 0 ? aimAngle : Math.PI - aimAngle;
  c.fillStyle = '#ffffff';
  c.beginPath(); c.ellipse(6, -6, 5.6, 7.2, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#0d1526';
  c.beginPath(); c.arc(7 + Math.cos(localAim) * 2, -6 - Math.sin(localAim) * 2, 2.8, 0, Math.PI * 2); c.fill();

  // Capacete equipado: camada visual independente da armadura.
  const helmetSprite = (helmet && helmet.useCustomInGame && helmet.customSprite) ? getItemSpriteImage(helmet.customSprite) : null;
  if (helmetSprite) {
    const sc = Math.max(0.55, Math.min(1.8, Number(helmet.customSpriteScale) || 1));
    c.drawImage(helmetSprite, -19 * sc, -43 * sc, 38 * sc, 25 * sc);
  } else if (helmet && helmet.visual === 'iron_helmet') {
    c.fillStyle = '#adb5bd';
    c.beginPath(); c.roundRect(-17, -31, 34, 17, 8); c.fill(); c.stroke();
    c.fillStyle = '#495057'; c.fillRect(-2, -28, 4, 12);
  } else if (helmet && helmet.visual === 'arcane_helmet') {
    c.fillStyle = '#7950f2';
    c.beginPath(); c.roundRect(-17, -30, 34, 13, 6); c.fill(); c.stroke();
    c.fillStyle = '#ffd43b';
    c.beginPath(); c.moveTo(-5, -28); c.lineTo(0, -43); c.lineTo(5, -28); c.closePath(); c.fill(); c.stroke();
  } else if (helmet) {
    c.fillStyle = '#9c6644';
    c.beginPath(); c.roundRect(-16, -29, 32, 13, 7); c.fill(); c.stroke();
  }

  if (!relSprite && rel.visual === 'halo') {
    c.strokeStyle = '#ffd43b';
    c.lineWidth = 3.5;
    c.beginPath();
    c.ellipse(0, -34 + Math.sin(idleAnim * 2) * 2, 13, 4, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#0d1526';
    c.lineWidth = 3;
  } else if (rel.visual === 'orb') {
    const oy = -24 + Math.sin(idleAnim * 2.4) * 4;
    c.fillStyle = '#4ce8ff';
    c.beginPath(); c.arc(-22, oy, 5.5, 0, Math.PI * 2); c.fill(); c.stroke();
  }

  if (!skipWeapon) {
  c.save();
  c.translate(14, 1);
  c.rotate(-localAim);
  c.translate(-recoil, 0);

  const wpnPath = wpn?.weaponSprite || ((wpn && wpn.useCustomInGame) ? wpn.customSprite : null);
  const wpnSprite = wpnPath ? getItemSpriteImage(wpnPath) : null;
  if (wpnSprite) {
    const sc = Math.max(0.65, Math.min(1.8, Number(wpn.customSpriteScale) || 1));
    const sh = Math.min(58, (wpn.weaponType === 'melee' ? 48 : 43) * sc);
    const ratio = wpnSprite.naturalWidth / Math.max(1, wpnSprite.naturalHeight);
    const sw = Math.max(34, Math.min(92, sh * ratio));
    c.drawImage(wpnSprite, -sw * 0.34, -sh / 2, sw, sh);
  } else if (wpn.visual === 'crossbow') {
    c.fillStyle = '#862e9c';
    c.beginPath(); c.roundRect(-2, -4, 26, 8, 3); c.fill(); c.stroke();
    c.strokeStyle = '#63e6be';
    c.lineWidth = 3.5;
    c.beginPath(); c.arc(18, 0, 12, -1.2, 1.2); c.stroke();
    c.strokeStyle = '#0d1526'; c.lineWidth = 3;
  } else if (wpn.visual === 'blade') {
    c.fillStyle = '#4dabf7';
    c.beginPath();
    c.moveTo(0, -6); c.lineTo(28, -4); c.lineTo(36, 0); c.lineTo(28, 4); c.lineTo(0, 6);
    c.closePath(); c.fill(); c.stroke();
  } else if (wpn.visual === 'staff') {
    c.fillStyle = '#7950f2';
    c.beginPath(); c.roundRect(-4, -3, 32, 6, 3); c.fill(); c.stroke();
    c.fillStyle = '#e599f7';
    c.beginPath(); c.arc(30, 0, 7.5, 0, Math.PI * 2); c.fill(); c.stroke();
  } else if (wpn.visual === 'black_pistol') {
    // Empunhadura e corpo da Pistola Negra encaixados na mão
    c.fillStyle = '#1e242b';
    c.beginPath(); c.roundRect(-2, 0, 9, 12, 3); c.fill(); c.stroke();
    c.fillStyle = '#2b303a';
    c.beginPath(); c.roundRect(-3, -6, 26, 9, 3); c.fill(); c.stroke();
    c.fillStyle = '#868e96';
    c.beginPath(); c.roundRect(4, -4, 16, 2.5, 1.2); c.fill();
    c.fillStyle = '#495057';
    c.beginPath(); c.roundRect(22, -5, 5, 6, 2); c.fill(); c.stroke();
  } else if (wpn.visual === 'snake_rifle') {
    // Coronha, cano longo e serpente esmeralda + detalhes dourados
    c.fillStyle = '#5c3a21';
    c.beginPath(); c.moveTo(-10, -3); c.lineTo(8, -4); c.lineTo(8, 6); c.lineTo(-12, 8); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#343a40';
    c.beginPath(); c.roundRect(4, -5, 34, 7, 2.5); c.fill(); c.stroke();
    c.fillStyle = '#fcc419';
    c.beginPath(); c.roundRect(10, -8, 12, 3.5, 1.5); c.fill(); c.stroke();
    // Corpo sinuoso da cobra esmeralda ao longo do rifle
    c.strokeStyle = '#12b886';
    c.lineWidth = 4.2;
    c.beginPath();
    c.moveTo(-6, 2);
    c.quadraticCurveTo(6, -9, 18, 1);
    c.quadraticCurveTo(28, -9, 37, -2);
    c.stroke();
    c.strokeStyle = '#0d1526';
    c.lineWidth = 3;
    // Cabeça da cobra na ponta do cano
    c.fillStyle = '#20c997';
    c.beginPath(); c.ellipse(39, -2, 6, 4.2, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#a9e34b';
    c.beginPath(); c.arc(40.5, -3.2, 1.6, 0, Math.PI * 2); c.fill();
  } else if (wpn.visual === 'dragon') {
    c.fillStyle = '#c92a2a';
    c.beginPath(); c.roundRect(-2, -7, 32, 14, 5); c.fill(); c.stroke();
    c.fillStyle = '#ffd43b';
    c.beginPath(); c.moveTo(22, -7); c.lineTo(34, -11); c.lineTo(30, -2); c.fill(); c.stroke();
  } else {
    c.fillStyle = '#34495e';
    c.beginPath(); c.roundRect(-2, -5.5, 27, 11, 4); c.fill(); c.stroke();
    c.fillStyle = wpn.color;
    c.beginPath(); c.roundRect(19, -7, 8, 14, 3); c.fill(); c.stroke();
  }
  c.restore();
  }

  if (shieldActive) {
    c.strokeStyle = '#ffd43b';
    c.lineWidth = 3.5;
    c.beginPath(); c.arc(0, 0, 32, 0, Math.PI * 2); c.stroke();
  }

  c.restore();
}

// ================= LOBBY UI & INTERAÇÃO =================
let selectedQueueMode = '1v1';
let currentShopFilter = 'all';
let selectedShopItemId = null;
let currentInvFilter = 'all';
let selectedInventoryItemId = null;
let currentSkillClassFilter = 'current';
let selectedBuildSlot = 0;
let queueInterval = null;
let queueSeconds = 0;
let previewAnimTime = 0;

function refreshLobbyUI() {
  const cid = playerState.selectedClass;
  const cls = CLASSES[cid];
  const cp = playerState.classProgress[cid];
  const stats = computeCombatStats(cid);
  const availPts = availableAttrPoints();
  const build = playerState.builds[cid];

  $('top-class-badge').innerHTML = `<svg class="ic"><use href="#i-swords"/></svg>${cls.name.toUpperCase()} - NV. CLASSE ${cp.level}/20`;
  $('top-level').textContent = `CONTA NV. ${playerState.accountLevel} / 100`;
  const reqAcc = accountXpNeeded(playerState.accountLevel);
  $('top-xp-text').textContent = playerState.accountLevel >= 100 ? 'MÁX' : `${playerState.accountXp}/${reqAcc}`;
  $('top-xp-bar').style.width = playerState.accountLevel >= 100 ? '100%' : `${(playerState.accountXp / reqAcc) * 100}%`;
  $('top-gold').textContent = playerState.gold;
  $('top-attr-pts').textContent = availPts;

  if (availPts > 0) $('attr-alert').classList.add('visible');
  else $('attr-alert').classList.remove('visible');

  $('lobby-class-tag').textContent = 'CARREGADOR: 5 BALAS';
  $('lobby-class-lvl-tag').textContent = `CLASSE NV. ${cp.level}/20`;
  $('lobby-class-name').textContent = `STATUS - ${cls.name.toUpperCase()} (NV. ${cp.level})`;
  const heroCard = $('hero-stage-card');
  if (heroCard) heroCard.style.setProperty('--accent', cls.accent || '#4fb4e8');
  const artStage = $('class-art-stage');
  if (artStage) artStage.style.setProperty('--art-url', `url("${cls.art}")`);
  const artImg = $('lobby-class-art');
  if (artImg && artImg.getAttribute('data-class') !== cid) {
    artImg.setAttribute('data-class', cid);
    artImg.src = cls.art;
    artImg.alt = cls.name;
    artImg.classList.remove('art-swap');
    void artImg.offsetWidth;
    artImg.classList.add('art-swap');
  }
  const fmtN = n => Number(n).toLocaleString('en-US');
  const miniStat = (ic, label, val) => `<div class="stat-mini"><svg class="ic"><use href="#${ic}"/></svg><span>${label}</span><b>${val}</b></div>`;
  $('lobby-stat-mini').innerHTML =
    miniStat('i-swords', 'DANO', fmtN(stats.atk)) +
    miniStat('i-heart', 'VIDA', fmtN(stats.hp)) +
    miniStat('i-crit', 'CRÍTICO', `${stats.critChancePct}%`) +
    miniStat('i-shieldline', 'DEFESA', fmtN(stats.def)) +
    miniStat('i-bolt', 'VELOCIDADE', fmtN(stats.moveSpeed)) +
    miniStat('i-ammo', 'CARREGADOR: 5 BALAS', '');

  const reqCls = classXpNeeded(cp.level);
  $('lobby-cxp-label').textContent = `Maestria da Classe: Nv. ${cp.level} / 20`;
  $('lobby-cxp-nums').textContent = cp.level >= 20 ? 'MÁX' : `${cp.xp} / ${reqCls} XP`;
  $('lobby-cxp-bar').style.width = cp.level >= 20 ? '100%' : `${(cp.xp / reqCls) * 100}%`;

  const skillsPool = ALL_CLASS_SKILLS[cid];
  const pasObj = skillsPool.find(s => s.id === build.passive);
  $('lobby-build-preview').innerHTML = build.actives.map((sid, i) => {
    const sk = skillsPool.find(s => s.id === sid);
    return sk
      ? `<span class="mini-skill-chip">[${i + 1}] ${renderItemIcon(sk.icon, '⚡')}</span>`
      : `<span class="mini-skill-chip" style="opacity:.4">[${i + 1}] —</span>`;
  }).join('') + (pasObj ? `<span class="mini-skill-chip" style="border-color:#b197fc">[P] ${renderItemIcon(pasObj.icon, '🧬')}</span>` : '');

  $('lobby-stats-grid').innerHTML = `
    <div class="stat-item"><span>⚔️ ATAQUE</span><b>${stats.atk}</b></div>
    <div class="stat-item"><span>🛡️ DEFESA</span><b>${stats.def}</b></div>
    <div class="stat-item"><span>👟 VEL. MOVIMENTO</span><b>${stats.moveSpeed}</b></div>
    <div class="stat-item"><span>💥 CRÍTICO</span><b>${stats.crit} (${stats.critChancePct}%)</b></div>
    <div class="stat-item"><span>❤️ VIDA MÁXIMA</span><b>${stats.hp} HP</b></div>
  `;

  renderAttributesTab();
  renderBuildTab();
  renderClassesTab();
  renderInventoryTab();
  renderShopTab();
  renderAdminAssetsTab();
  renderRankUI();
  renderCustomRooms();
  renderRoomLobbyPanel();
  renderFriendsList();
}

function renderAttributesTab() {
  const cid = playerState.selectedClass;
  const cls = CLASSES[cid];
  const avail = availableAttrPoints();
  $('attr-avail-count').textContent = avail;

  const attrDefs = [
    { key: 'atk',       icon: '⚔️', name: 'Ataque',                 desc: 'Aumenta o dano dos tiros e habilidades (+1 por ponto).' },
    { key: 'def',       icon: '🛡️', name: 'Defesa',                 desc: 'Reduz o dano recebido pela curva 200 / (200 + Defesa) (+1 por ponto).' },
    { key: 'moveSpeed', icon: '👟', name: 'Velocidade de Movimento',desc: 'Aumenta a velocidade ao correr na arena (+1 por ponto).' },
    { key: 'crit',      icon: '💥', name: 'Crítico',                desc: 'Eleva a chance de crítico (1,5x de dano, limite máximo de 65%) (+1 por ponto).' }
  ];

  const fullStats = computeCombatStats(cid);

  $('attr-allocator-grid').innerHTML = attrDefs.map(a => {
    const investedPts = Number(playerState.attrAlloc[a.key]) || 0;
    const baseVal = cls.base[a.key];
    const totalVal = fullStats[a.key];
    return `
      <div class="attr-card">
        <div>
          <div class="attr-card-top">
            <span class="attr-icon">${a.icon}</span>
            <span class="attr-val-big">${totalVal}</span>
          </div>
          <h3 style="margin:2px 0">${a.name}</h3>
          <p class="muted-text">${a.desc}</p>
          <div class="attr-breakdown">
            Base: <b>${baseVal}</b> · Upado: <b>+${investedPts}</b> (${investedPts} pts)
          </div>
        </div>
        <div class="attr-controls">
          <button class="cartoon-btn small-btn danger-btn" data-attr-sub="${a.key}" ${investedPts <= 0 ? 'disabled' : ''}>-1 Retirar</button>
          <span>${investedPts} pts</span>
          <button class="cartoon-btn small-btn green-btn" data-attr-add="${a.key}" ${avail <= 0 ? 'disabled' : ''}>+1 Adicionar</button>
        </div>
      </div>
    `;
  }).join('');

  $('attr-allocator-grid').querySelectorAll('[data-attr-add]').forEach(btn => {
    btn.onclick = () => {
      if (availableAttrPoints() > 0) {
        sfx.play('click');
        const k = btn.dataset.attrAdd;
        playerState.attrAlloc[k] = (Number(playerState.attrAlloc[k]) || 0) + 1;
        saveState();
        refreshLobbyUI();
      }
    };
  });

  $('attr-allocator-grid').querySelectorAll('[data-attr-sub]').forEach(btn => {
    btn.onclick = () => {
      const k = btn.dataset.attrSub;
      if ((Number(playerState.attrAlloc[k]) || 0) > 0) {
        sfx.play('click');
        playerState.attrAlloc[k]--;
        saveState();
        refreshLobbyUI();
      }
    };
  });
}

$('btn-reset-attrs').onclick = () => {
  if (totalAttrPointsSpent() === 0) return;
  sfx.play('click');
  playerState.attrAlloc = { atk: 0, def: 0, fireRate: 0, moveSpeed: 0, crit: 0 };
  saveState();
  refreshLobbyUI();
};

// ================= JANELA FLUTUANTE DE HABILIDADE (HOVER PC / 1 CLIQUE CELULAR) =================
let activeSkillPopoverId = null;

function hideSkillPopover() {
  const pop = $('skill-floating-popover');
  if (pop) pop.classList.add('hidden');
  activeSkillPopoverId = null;
  document.querySelectorAll('.skill-emblem.inspected').forEach(el => el.classList.remove('inspected'));
}

function positionPopoverNear(el, pop) {
  const rect = el.getBoundingClientRect();
  pop.classList.remove('hidden');
  const popRect = pop.getBoundingClientRect();
  let left = rect.left + rect.width / 2 - popRect.width / 2;
  let top = rect.bottom + 8;

  if (left < 10) left = 10;
  if (left + popRect.width > window.innerWidth - 10) {
    left = window.innerWidth - popRect.width - 10;
  }
  if (top + popRect.height > window.innerHeight - 10) {
    top = Math.max(10, rect.top - popRect.height - 8);
  }
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function showSkillPopover(anchorEl, sk, opts = {}) {
  const pop = $('skill-floating-popover');
  if (!pop || !sk) return;

  document.querySelectorAll('.skill-emblem.inspected').forEach(el => el.classList.remove('inspected'));
  anchorEl.classList.add('inspected');
  activeSkillPopoverId = `${opts.context || 'pool'}_${sk.id}_${opts.slotIdx ?? ''}`;

  const isPassive = sk.type === 'passive';
  const unlocked = opts.unlocked !== undefined ? opts.unlocked : true;
  const showAction = Boolean(opts.actionLabel);

  pop.innerHTML = `
    <div class="skill-pop-header">
      <div class="skill-pop-icon">${renderItemIcon(sk.icon, '⚡')}</div>
      <div>
        <h4 class="skill-pop-title">${sk.name}</h4>
        <div class="skill-pop-meta">
          <span class="skill-pop-pill">${isPassive ? '🧬 PASSIVA' : '🎯 ATIVA'}</span>
          ${!isPassive ? `<span class="skill-pop-pill gold">⏱️ ${sk.cd}s</span>` : ''}
          ${sk.lvl ? `<span class="skill-pop-pill ${unlocked ? '' : 'locked'}">${unlocked ? `Conta Nv.${sk.unlockLevel || sk.lvl}` : `🔒 Req. Conta Nv.${sk.unlockLevel || sk.lvl}`}</span>` : ''}
        </div>
      </div>
    </div>
    <p class="skill-pop-desc">${sk.desc}</p>
    ${showAction ? `
      <button type="button" class="cartoon-btn small-btn ${opts.actionBtnClass || 'blue-btn'} skill-pop-action" id="btn-skill-pop-action" ${opts.actionDisabled ? 'disabled' : ''}>
        ${opts.actionLabel}
      </button>
    ` : ''}
  `;

  positionPopoverNear(anchorEl, pop);

  const actBtn = $('btn-skill-pop-action');
  if (actBtn && opts.onAction) {
    actBtn.onclick = (e) => {
      e.stopPropagation();
      opts.onAction();
      hideSkillPopover();
    };
  }
}

document.addEventListener('click', (e) => {
  const pop = $('skill-floating-popover');
  if (!pop || pop.classList.contains('hidden')) return;
  if (pop.contains(e.target)) return;
  if (e.target.closest('.skill-emblem') || e.target.closest('.hb-slot') || e.target.closest('.deck-slot')) return;
  hideSkillPopover();
});

// ================= ABA DE HABILIDADES EM GRADE + TOOLTIP =================
function renderBuildTab() {
  hideSkillPopover();
  const activeCid = playerState.selectedClass;
  const viewCid = currentSkillClassFilter === 'current' ? activeCid : currentSkillClassFilter;
  const isViewingActiveClass = viewCid === activeCid;

  const activeCls = CLASSES[activeCid];
  const viewCls = CLASSES[viewCid];
  const activeCp = playerState.classProgress[activeCid];
  const viewCp = playerState.classProgress[viewCid];
  const build = playerState.builds[activeCid];
  const activePool = ALL_CLASS_SKILLS[activeCid];
  const viewPool = ALL_CLASS_SKILLS[viewCid];

  $('build-class-label').textContent = isViewingActiveClass
    ? `${activeCls.icon} ${activeCls.name} (Nv. ${activeCp.level} / 20)`
    : `${viewCls.icon} ${viewCls.name} (Visualizando · Sua classe ativa: ${activeCls.name})`;
  const unlockedCount = viewPool.filter(s => playerState.accountLevel >= Number(s.unlockLevel || s.lvl)).length;
  $('build-unlocked-count').textContent = `${viewCls.name}: ${unlockedCount} / 20 Desbloqueadas · Conta Nv.${playerState.accountLevel}`;

  const pas = activePool.find(s => s.id === build.passive);
  let slotsHtml = build.actives.map((sid, idx) => {
    const sk = activePool.find(s => s.id === sid);
    const isSel = selectedBuildSlot === idx;
    return `
      <div class="deck-slot ${isSel ? 'selected-slot' : ''}" data-pick-slot="${idx}">
        <span class="slot-key">TECLA [${idx + 1}]</span>
        <span class="s-icon">${sk ? renderItemIcon(sk.icon, '⚡') : '➕'}</span>
        <strong>${sk ? sk.name : 'Slot Vazio'}</strong>
        <small>${sk ? `⏱️ ${sk.cd}s` : 'Clique para selecionar'}</small>
      </div>
    `;
  }).join('');

  slotsHtml += `
    <div class="deck-slot passive-slot" id="equipped-passive-slot">
      <span class="slot-key">PASSIVA</span>
      <span class="s-icon">${pas ? renderItemIcon(pas.icon, '🧬') : '🔒'}</span>
      <strong>${pas ? pas.name : 'Nenhuma'}</strong>
      <small>${pas ? 'Sempre Ativa' : 'Desbloqueia Nv.17+'}</small>
    </div>
  `;
  $('equipped-build-slots').innerHTML = slotsHtml;

  $('equipped-build-slots').querySelectorAll('[data-pick-slot]').forEach(el => {
    const idx = +el.dataset.pickSlot;
    const sk = activePool.find(s => s.id === build.actives[idx]);
    el.onmouseenter = () => {
      if (sk && window.matchMedia('(hover: hover)').matches) {
        showSkillPopover(el, sk, { context: 'deck', slotIdx: idx, unlocked: true });
      }
    };
    el.onmouseleave = () => {
      if (window.matchMedia('(hover: hover)').matches) hideSkillPopover();
    };
    el.onclick = () => {
      sfx.play('click');
      selectedBuildSlot = idx;
      renderBuildTab();
      if (sk && !window.matchMedia('(hover: hover)').matches) {
        const newEl = $('equipped-build-slots').querySelector(`[data-pick-slot="${idx}"]`);
        if (newEl) showSkillPopover(newEl, sk, { context: 'deck', slotIdx: idx, unlocked: true });
      }
    };
  });

  const pasSlotEl = $('equipped-passive-slot');
  if (pasSlotEl && pas) {
    pasSlotEl.onmouseenter = () => {
      if (window.matchMedia('(hover: hover)').matches) {
        showSkillPopover(pasSlotEl, pas, { context: 'deck-pas', unlocked: true });
      }
    };
    pasSlotEl.onmouseleave = () => {
      if (window.matchMedia('(hover: hover)').matches) hideSkillPopover();
    };
    pasSlotEl.onclick = () => {
      if (!window.matchMedia('(hover: hover)').matches) {
        showSkillPopover(pasSlotEl, pas, { context: 'deck-pas', unlocked: true });
      }
    };
  }

  const isTouchDevice = () => !window.matchMedia('(hover: hover)').matches;

  const actives = viewPool.filter(s => s.type === 'active');
  $('active-skills-pool').innerHTML = actives.map(sk => {
    const unlocked = playerState.accountLevel >= Number(sk.unlockLevel || sk.lvl);
    const eqIdx = isViewingActiveClass ? build.actives.indexOf(sk.id) : -1;
    return `
      <div class="skill-emblem ${eqIdx >= 0 ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}" data-skill-id="${sk.id}" aria-label="${sk.name}">
        ${eqIdx >= 0 ? `<span class="skill-emblem-slot-badge">[${eqIdx + 1}]</span>` : ''}
        <span class="skill-emblem-icon">${renderItemIcon(sk.icon, '⚡')}</span>
        <span class="skill-emblem-lvl">${unlocked ? `Conta Nv.${sk.unlockLevel || sk.lvl}` : `🔒${sk.unlockLevel || sk.lvl}`}</span>
      </div>
    `;
  }).join('');

  $('active-skills-pool').querySelectorAll('[data-skill-id]').forEach(el => {
    const sk = actives.find(s => s.id === el.dataset.skillId);
    const unlocked = playerState.accountLevel >= Number(sk.unlockLevel || sk.lvl);
    const eqIdx = isViewingActiveClass ? build.actives.indexOf(sk.id) : -1;

    const equipActiveAction = () => {
      if (!isViewingActiveClass || !unlocked) return;
      sfx.play('click');
      const existing = build.actives.indexOf(sk.id);
      if (existing >= 0) {
        const old = build.actives[selectedBuildSlot];
        build.actives[selectedBuildSlot] = sk.id;
        build.actives[existing] = old;
      } else {
        build.actives[selectedBuildSlot] = sk.id;
      }
      saveState();
      refreshLobbyUI();
    };

    const getPopoverOpts = () => {
      let actionLabel = '';
      if (!isViewingActiveClass) actionLabel = `Exclusiva de ${viewCls.name}`;
      else if (!unlocked) actionLabel = `Bloqueada (Requer Conta Nv.${sk.unlockLevel || sk.lvl})`;
      else if (eqIdx >= 0) actionLabel = `✓ Equipada no Slot [${eqIdx + 1}]`;
      else actionLabel = `⚡ Equipar no Slot [${selectedBuildSlot + 1}]`;

      return {
        context: 'active',
        unlocked,
        actionLabel,
        actionBtnClass: eqIdx >= 0 ? 'green-btn' : 'blue-btn',
        actionDisabled: (!unlocked || !isViewingActiveClass),
        onAction: equipActiveAction
      };
    };

    el.onmouseenter = () => {
      if (!isTouchDevice()) showSkillPopover(el, sk, getPopoverOpts());
    };
    el.onclick = (e) => {
      e.stopPropagation();
      if (isTouchDevice()) {
        // 1º toque abre informações; tocar no botão da janela equipa
        showSkillPopover(el, sk, getPopoverOpts());
      } else {
        // No PC: hover já mostra a janela; clique equipa diretamente
        equipActiveAction();
      }
    };
  });

  const passives = viewPool.filter(s => s.type === 'passive');
  $('passive-skills-pool').innerHTML = passives.map(sk => {
    const unlocked = playerState.accountLevel >= Number(sk.unlockLevel || sk.lvl);
    const eq = isViewingActiveClass && build.passive === sk.id;
    return `
      <div class="skill-emblem passive-emblem ${eq ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}" data-passive-id="${sk.id}" aria-label="${sk.name}">
        ${eq ? `<span class="skill-emblem-slot-badge">ON</span>` : ''}
        <span class="skill-emblem-icon">${renderItemIcon(sk.icon, '⚡')}</span>
        <span class="skill-emblem-lvl">${unlocked ? `Conta Nv.${sk.unlockLevel || sk.lvl}` : `🔒${sk.unlockLevel || sk.lvl}`}</span>
      </div>
    `;
  }).join('');

  $('passive-skills-pool').querySelectorAll('[data-passive-id]').forEach(el => {
    const sk = passives.find(s => s.id === el.dataset.passiveId);
    const unlocked = playerState.accountLevel >= Number(sk.unlockLevel || sk.lvl);
    const eq = isViewingActiveClass && build.passive === sk.id;

    const equipPassiveAction = () => {
      if (!isViewingActiveClass || !unlocked) return;
      sfx.play('click');
      build.passive = sk.id;
      saveState();
      refreshLobbyUI();
    };

    const getPopoverOpts = () => {
      const actionLabel = !isViewingActiveClass
        ? `Exclusiva de ${viewCls.name}`
        : !unlocked ? `Bloqueada (Requer Conta Nv.${sk.unlockLevel || sk.lvl})` : eq ? '✓ Passiva Equipada' : '🧬 Equipar Passiva';

      return {
        context: 'passive',
        unlocked,
        actionLabel,
        actionBtnClass: eq ? 'green-btn' : 'blue-btn',
        actionDisabled: (!unlocked || !isViewingActiveClass),
        onAction: equipPassiveAction
      };
    };

    el.onmouseenter = () => {
      if (!isTouchDevice()) showSkillPopover(el, sk, getPopoverOpts());
    };
    el.onclick = (e) => {
      e.stopPropagation();
      if (isTouchDevice()) {
        showSkillPopover(el, sk, getPopoverOpts());
      } else {
        equipPassiveAction();
      }
    };
  });
}

// ================= ABA CLASSES: BASE + UPADOS + CRESCIMENTO DE CLASSE =================
function renderClassesTab() {
  $('classes-grid').innerHTML = Object.values(CLASSES).map(cls => {
    const selected = playerState.selectedClass === cls.id;
    const cp = playerState.classProgress[cls.id];
    // Calcula atributos da classe considerando o que o jogador upou (sem equipamentos para mostrar a escala pura da classe)
    const previewStats = computeCombatStats(cls.id, { weapon: null, armor: null, relic: null }, playerState.attrAlloc, null, playerState.accountLevel);
    const bd = previewStats.breakdown;

    const formatRow = (label, key, suffix = '') => {
      const info = bd[key];
      const hasGrowth = info.growthVal > 0;
      return `
        <div>
          <span>${label}</span>
          <div class="class-stat-breakdown">
            <span class="stat-total">${info.total}${suffix}</span>
            <span class="stat-parts">
              Base ${info.base} + Upado ${info.upgraded}${hasGrowth ? ` <span class="stat-bonus-tag">+${info.growthVal} (+${info.growthPct}%)</span>` : ''}
            </span>
          </div>
        </div>
      `;
    };

    return `
      <div class="class-card ${selected ? 'selected-class' : ''}" style="--accent:${cls.accent}">
        <div class="class-card-art">
          <img src="${cls.art}" alt="${cls.name}" loading="lazy" draggable="false">
          <div class="class-card-shade"></div>
          <div class="class-card-ribbons">
            <span class="cc-pill">CLASSE</span>
            <span class="cc-pill gold">NV. ${cp.level}/20</span>
          </div>
          <h3 class="class-card-name">${cls.name}</h3>
        </div>
        <div class="class-card-body">
          <p class="class-card-desc">${cls.desc}</p>
          <div class="class-growth-banner">📈 Escala da Classe: ${cls.growthLabel}</div>
          <div class="class-stat-list">
            ${formatRow('❤️ Vida', 'hp', ' HP')}
            ${formatRow('⚔️ Ataque', 'atk')}
            ${formatRow('🛡️ Defesa', 'def')}
            ${formatRow('⚡ Vel. Disparo', 'fireRate')}
            ${formatRow('👟 Vel. Mov.', 'moveSpeed')}
            ${formatRow('💥 Crítico', 'crit')}
          </div>
        </div>
        <div class="class-card-foot">
          <button class="cartoon-btn ${selected ? 'green-btn' : 'gold-btn'}" data-select-class="${cls.id}">
            ${selected ? '✓ SELECIONADO' : 'ESCOLHER CLASSE'}
          </button>
        </div>
      </div>
    `;
  }).join('');

  $('classes-grid').querySelectorAll('[data-select-class]').forEach(btn => {
    btn.onclick = () => {
      sfx.play('click');
      playerState.selectedClass = btn.dataset.selectClass;
      const equippedWeapon = ITEMS.find(item => item.id === playerState.equipped.weapon);
      if (equippedWeapon?.classId && equippedWeapon.classId !== playerState.selectedClass) {
        playerState.equipped.weapon = playerState.selectedClass === 'assassin' && playerState.ownedItems.includes('w_class_assassin')
          ? 'w_class_assassin' : 'w_rusty';
      } else if (playerState.selectedClass === 'assassin' && playerState.equipped.weapon === 'w_rusty' && playerState.ownedItems.includes('w_class_assassin')) {
        playerState.equipped.weapon = 'w_class_assassin';
      }
      saveState();
      refreshLobbyUI();
    };
  });
}

// ================= ABA INVENTÁRIO VISUAL COM PERSONAGEM & COMPARATIVO =================
function renderInventoryPreviewHero() {
  const invCanvas = $('inventory-preview-canvas');
  if (!invCanvas) return;
  const ctx = invCanvas.getContext('2d');
  ctx.clearRect(0, 0, invCanvas.width, invCanvas.height);

  // Amplia o desenho real do personagem no preview mobile, não apenas o elemento canvas.
  const mobilePreview = window.matchMedia('(max-width: 900px)').matches;
  if (mobilePreview) {
    ctx.save();
    ctx.translate(130, 140);
    ctx.scale(1.28, 1.28);
    ctx.translate(-130, -140);
  }

  const cls = CLASSES[playerState.selectedClass];
  // Plataforma luminosa sob o personagem
  ctx.fillStyle = 'rgba(13,21,38,0.48)';
  ctx.beginPath();
  ctx.ellipse(130, 156, 54, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,212,59,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const customPreviewDrawn = window.ArenaCharacters?.drawForCombatant?.(ctx, {
    classId: playerState.selectedClass, x: 130, y: 114, hp: 1,
    facing: 1, vx: 0, onGround: true, idleAnim: previewAnimTime * 3.8
  }) === true;
  if (!customPreviewDrawn) drawCartoonHero(ctx, 130, 114, {
    classColor: cls.color,
    facing: 1,
    aimAngle: 0.32 + Math.sin(previewAnimTime * 1.8) * 0.14,
    idleAnim: previewAnimTime * 3.8,
    onGround: true,
    equipped: playerState.equipped
  });
  if (mobilePreview) ctx.restore();
}

function renderInventoryTab() {
  const cid = playerState.selectedClass;
  const cls = CLASSES[cid];
  const cp = playerState.classProgress[cid];

  if ($('inv-hero-class-badge')) $('inv-hero-class-badge').innerHTML = `${renderItemIcon(cls.icon, '🗡️', 'inline-badge-icon')} ${cls.name.toUpperCase()}`;
  if ($('inv-hero-lvl-badge')) $('inv-hero-lvl-badge').textContent = `CONTA NV.${playerState.accountLevel} · CLASSE NV.${cp.level}`;

  renderInventoryPreviewHero();

  // Comparativo de Atributos: SEM vs COM equipamentos
  const statsWithoutEquip = computeCombatStats(cid, { weapon: null, armor: null, helmet: null, relic: null }, playerState.attrAlloc);
  const statsWithEquip = computeCombatStats(cid, playerState.equipped, playerState.attrAlloc);

  const compareRows = [
    { key: 'hp', label: '❤️ Vida' },
    { key: 'atk', label: '⚔️ Ataque' },
    { key: 'def', label: '🛡️ Defesa' },
    { key: 'fireRate', label: '⚡ Vel. Disp.' },
    { key: 'moveSpeed', label: '👟 Vel. Mov.' },
    { key: 'crit', label: '💥 Crítico' }
  ];

  if ($('inv-stats-compare')) {
    $('inv-stats-compare').innerHTML = `
      <h4><span>📊 Atributos do Personagem</span><span style="font-size:10px;color:#74c0fc">Sem vs. Com Equip.</span></h4>
      <table class="inv-compare-table">
        <thead>
          <tr>
            <th>Atributo</th>
            <th>Sem Equip.</th>
            <th>Com Equip.</th>
          </tr>
        </thead>
        <tbody>
          ${compareRows.map(r => {
            const vNo = statsWithoutEquip[r.key];
            const vYes = statsWithEquip[r.key];
            const diff = vYes - vNo;
            const diffStr = diff > 0 ? `<span class="inv-val-diff">(+${diff})</span>` : (diff < 0 ? `<span class="inv-val-diff" style="color:#ff8787">(${diff})</span>` : '');
            return `
              <tr>
                <td>${r.label}</td>
                <td class="inv-val-unequipped">${vNo}</td>
                <td class="inv-val-equipped">${vYes}${diffStr}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  const slotNames = { weapon: 'ARMA', armor: 'ARMADURA', helmet: 'CAPACETE', relic: 'RELÍQUIA' };
  const equippedEntries = ['weapon', 'armor', 'helmet', 'relic'].map(slot => {
    const item = ITEMS.find(i => i.id === playerState.equipped[slot]) || ITEMS.find(i => i.slot === slot);
    return { key: slot, label: slotNames[slot], item, quantity: null };
  });
  const potKeys = ['Q', 'E'];
  [0, 1].forEach(idx => {
    const pid = playerState.equippedPotions[idx];
    const pot = ITEMS.find(i => i.id === pid);
    const qty = pot ? (playerState.potionsCount[pot.id] || 0) : 0;
    equippedEntries.push({ key: `potion-${idx}`, label: `POÇÃO [${potKeys[idx]}]`, item: pot, quantity: qty });
  });
  const equippedHtml = equippedEntries.map(entry => {
    const item = entry.item;
    const icon = renderItemIcon(item?.icon, entry.key.startsWith('potion') ? '🧪' : '⚔️');
    const details = item ? `${item.name}${entry.quantity !== null ? ` (x${entry.quantity})` : ''} · ${formatItemBonuses(item)}` : 'Nenhum equipamento neste espaço.';
    return `<button type="button" class="inv-equip-orbit ${entry.key.startsWith('potion') ? 'potion-orbit' : ''}" data-equip-info="${entry.key}" aria-label="${entry.label}: ${item?.name || 'Vazio'}" title="${entry.label}">
      <span class="inv-equip-icon">${icon}</span><span class="inv-equip-slot-label">${entry.label}</span>
      <span class="inv-equip-details" hidden>${details}</span>
    </button>`;
  }).join('');
  $('equipped-slots').innerHTML = equippedHtml + '<div class="inv-equip-tooltip" id="inv-equip-tooltip" aria-live="polite">Passe o mouse ou toque em um equipamento para ver seus atributos.</div>';
  $('equipped-slots').querySelectorAll('[data-equip-info]').forEach(button => {
    const showDetails = () => {
      const details = button.querySelector('.inv-equip-details')?.textContent || '';
      const tooltip = $('inv-equip-tooltip');
      if (!tooltip) return;
      tooltip.textContent = `${button.getAttribute('aria-label')}. ${details}`;
      tooltip.classList.add('visible');
      $('equipped-slots').querySelectorAll('.inv-equip-orbit').forEach(el => el.classList.toggle('selected', el === button));
    };
    button.addEventListener('mouseenter', showDetails);
    button.addEventListener('focus', showDetails);
    button.addEventListener('click', showDetails);
  });

  // Lista de equipamentos + poções possuídas
  const ownedEquip = ITEMS.filter(i => i.slot !== 'potion' && playerState.ownedItems.includes(i.id));
  const ownedPotions = ITEMS.filter(i => i.slot === 'potion' && (playerState.potionsCount[i.id] || 0) > 0);
  const slotOrder = { weapon: 0, armor: 1, helmet: 2, relic: 3, potion: 4 };
  ownedEquip.sort((a, b) => slotOrder[a.slot] - slotOrder[b.slot]);
  let allBag = [...ownedEquip, ...ownedPotions];
  if (currentInvFilter !== 'all') {
    allBag = allBag.filter(i => i.slot === currentInvFilter);
  }

  if (!allBag.some(item => item.id === selectedInventoryItemId)) {
    selectedInventoryItemId = allBag[0]?.id || null;
  }

  $('bag-grid').innerHTML = allBag.length === 0
    ? `<div class="inv-empty-state">Nenhum item nesta categoria. Visite a Loja Brawl para adquirir equipamentos e poções.</div>`
    : allBag.map(item => {
      const isPotion = item.slot === 'potion';
      const qty = isPotion ? (playerState.potionsCount[item.id] || 0) : 0;
      const eqIdx = isPotion ? playerState.equippedPotions.indexOf(item.id) : -1;
      const isEq = !isPotion && playerState.equipped[item.slot] === item.id;
      const selected = item.id === selectedInventoryItemId;
      return `
        <button type="button" class="inv-item-tile rarity-${item.rarity || 'common'} ${isEq || eqIdx >= 0 ? 'selected-brawl' : ''} ${selected ? 'selected-inventory-item' : ''}" data-inv-select="${item.id}" aria-pressed="${selected}" aria-label="Ver detalhes de ${item.name}">
          <span class="inv-item-icon-art">${renderItemIcon(item.icon, isPotion ? '🧪' : '⚔️')}</span>
          ${isPotion ? `<span class="inv-item-qty">x${qty}</span>` : ''}
          ${isEq ? '<span class="inv-item-equipped-mark">✓</span>' : ''}
        </button>
      `;
    }).join('');

  const selectedItem = allBag.find(item => item.id === selectedInventoryItemId);
  const detail = $('bag-detail-panel');
  if (detail) {
    if (!selectedItem) {
      detail.innerHTML = '<div class="inv-detail-empty"><strong>DETALHES DO ITEM</strong><span>Selecione um produto da lista para ver suas informações.</span></div>';
    } else {
      const isPotion = selectedItem.slot === 'potion';
      const qty = isPotion ? (playerState.potionsCount[selectedItem.id] || 0) : 0;
      const eqIdx = isPotion ? playerState.equippedPotions.indexOf(selectedItem.id) : -1;
      const isEq = !isPotion && playerState.equipped[selectedItem.slot] === selectedItem.id;
      const canUseClass = !selectedItem.classId || selectedItem.classId === playerState.selectedClass;
      const action = isPotion
        ? `<button type="button" class="cartoon-btn small-btn blue-btn" data-equip-potion="${selectedItem.id}">${eqIdx >= 0 ? `✓ NO SLOT [${potKeys[eqIdx]}]` : 'EQUIPAR NA BATALHA'}</button>`
        : `<button type="button" class="cartoon-btn small-btn ${isEq ? 'green-btn' : 'blue-btn'}" data-equip-id="${selectedItem.id}" ${isEq ? 'disabled' : ''}>${isEq ? '✓ EQUIPADO' : 'EQUIPAR'}</button>`;
      detail.innerHTML = `
        <div class="inv-detail-topline"><span>DETALHES DO ITEM</span><span>${(selectedItem.rarity || 'comum').toUpperCase()}</span></div>
        <div class="inv-detail-main">
          <div class="inv-detail-art">${renderItemIcon(selectedItem.icon, isPotion ? '🧪' : '⚔️')}</div>
          <div class="inv-detail-copy">
            <strong>${selectedItem.name}${isPotion ? ` · QTD: ${qty}` : ''}</strong>
            <p>${selectedItem.desc || 'Item para sua jornada na Arena.'}</p>
            <small><b>ATRIBUTOS:</b> ${formatItemBonuses(selectedItem)}</small>
            ${selectedItem.classId ? `<small>CLASSE: ${CLASSES[selectedItem.classId]?.name || selectedItem.classId}</small>` : ''}
          </div>
          <div class="inv-detail-action">${action}</div>
        </div>
        ${!canUseClass ? '<div class="inv-detail-warning">Item exclusivo de outra classe. Troque de classe para equipá-lo.</div>' : ''}
      `;
    }
  }

  $('bag-grid').querySelectorAll('[data-inv-select]').forEach(button => {
    button.onclick = () => {
      selectedInventoryItemId = button.dataset.invSelect;
      sfx.play('click');
      renderInventoryTab();
    };
  });

  $('bag-detail-panel')?.querySelectorAll('[data-equip-id]').forEach(btn => {
    btn.onclick = () => {
      const item = ITEMS.find(i => i.id === btn.dataset.equipId);
      if (item) {
        if (item.classId && item.classId !== playerState.selectedClass) {
          showToast(`Esta arma é exclusiva da classe ${CLASSES[item.classId]?.name || item.classId}.`);
          return;
        }
        sfx.play('click');
        playerState.equipped[item.slot] = item.id;
        saveState();
        refreshLobbyUI();
      }
    };
  });

  $('bag-detail-panel')?.querySelectorAll('[data-equip-potion]').forEach(btn => {
    btn.onclick = () => {
      const pid = btn.dataset.equipPotion;
      sfx.play('click');
      const existing = playerState.equippedPotions.indexOf(pid);
      if (existing >= 0) return;
      if (!playerState.equippedPotions[0]) playerState.equippedPotions[0] = pid;
      else if (!playerState.equippedPotions[1]) playerState.equippedPotions[1] = pid;
      else {
        playerState.equippedPotions[1] = playerState.equippedPotions[0];
        playerState.equippedPotions[0] = pid;
      }
      saveState();
      refreshLobbyUI();
    };
  });
}

// ================= ABA LOJA ESTILO BRAWL =================
function renderShopTab() {
  const grid = $('shop-grid');
  const detail = $('shop-detail-panel');
  if (!grid || !detail) return;

  const filtered = ITEMS.filter(i => i.price > 0 && (currentShopFilter === 'all' || i.slot === currentShopFilter));
  if (!filtered.some(i => i.id === selectedShopItemId)) {
    selectedShopItemId = filtered[0]?.id || null;
  }

  grid.innerHTML = filtered.map(item => {
    const isPotion = item.slot === 'potion';
    const owned = !isPotion && playerState.ownedItems.includes(item.id);
    const qty = isPotion ? (playerState.potionsCount[item.id] || 0) : 0;
    const selected = item.id === selectedShopItemId;
    return `
      <button type="button" class="shop-item-tile rarity-${item.rarity || 'common'} ${selected ? 'selected-shop-item' : ''}" data-shop-select="${item.id}" aria-pressed="${selected}">
        <span class="shop-item-icon-art">${renderItemIcon(item.icon, isPotion ? '🧪' : '⚔️')}</span>
        <span class="shop-item-name">${item.name}</span>
        <span class="shop-item-price">🪙 ${item.price}</span>
        ${owned ? '<span class="shop-item-owned-mark">✓</span>' : ''}
        ${isPotion && qty ? `<span class="shop-item-qty">x${qty}</span>` : ''}
      </button>
    `;
  }).join('') || '<div class="inv-empty-state">Nenhum produto nesta categoria.</div>';

  const selectedItem = filtered.find(i => i.id === selectedShopItemId);
  if (!selectedItem) {
    detail.innerHTML = '<div class="shop-detail-empty"><span>🛒</span><strong>Selecione um produto</strong><p>Escolha um item na grade para ver seus detalhes.</p></div>';
    return;
  }

  const isPotion = selectedItem.slot === 'potion';
  const owned = !isPotion && playerState.ownedItems.includes(selectedItem.id);
  const qty = isPotion ? (playerState.potionsCount[selectedItem.id] || 0) : 0;
  const canBuy = playerState.gold >= selectedItem.price;
  const canUseClass = !selectedItem.classId || selectedItem.classId === playerState.selectedClass;
  const buyLabel = owned ? '✓ ADQUIRIDO' : !canUseClass ? 'EXCLUSIVO DE OUTRA CLASSE' : canBuy ? `🪙 COMPRAR · ${selectedItem.price} OURO` : `FALTAM ${selectedItem.price - playerState.gold} OURO`;

  detail.innerHTML = `
    <div class="shop-detail-topline"><span>DETALHES DO PRODUTO</span><span class="shop-detail-rarity">${(selectedItem.rarity || 'comum').toUpperCase()}</span></div>
    <div class="shop-detail-art">${renderItemIcon(selectedItem.icon, isPotion ? '🧪' : '⚔️')}</div>
    <span class="shop-item-type">${isPotion ? 'CONSUMÍVEL' : selectedItem.slot.toUpperCase()}</span>
    <h3>${selectedItem.name}</h3>
    <p class="shop-detail-description">${selectedItem.desc || 'Equipamento para sua jornada na Arena.'}</p>
    <div class="shop-detail-bonuses"><strong>ATRIBUTOS</strong><span>${formatItemBonuses(selectedItem)}</span></div>
    ${isPotion ? `<div class="shop-detail-stock">Em seu inventário: <b>x${qty}</b></div>` : ''}
    <div class="shop-detail-footer">
      <div class="shop-detail-price"><small>PREÇO</small><strong>🪙 ${selectedItem.price}</strong></div>
      <button type="button" class="shop-buy-button ${owned ? 'is-owned' : ''}" data-buy-id="${selectedItem.id}" ${(owned || !canBuy || !canUseClass) ? 'disabled' : ''}>${buyLabel}</button>
    </div>
  `;

  grid.querySelectorAll('[data-shop-select]').forEach(button => {
    button.onclick = () => {
      selectedShopItemId = button.dataset.shopSelect;
      sfx.play('click');
      renderShopTab();
    };
  });

  detail.querySelector('[data-buy-id]')?.addEventListener('click', () => {
    const item = ITEMS.find(i => i.id === selectedItem.id);
    if (!item || playerState.gold < item.price || (!isPotion && playerState.ownedItems.includes(item.id))) return;

    if (item.slot === 'potion') {
      sfx.play('victory');
      playerState.gold -= item.price;
      playerState.potionsCount[item.id] = (playerState.potionsCount[item.id] || 0) + 1;
      if (!playerState.equippedPotions.includes(item.id)) {
        if (!playerState.equippedPotions[0]) playerState.equippedPotions[0] = item.id;
        else if (!playerState.equippedPotions[1]) playerState.equippedPotions[1] = item.id;
      }
    } else {
      sfx.play('victory');
      playerState.gold -= item.price;
      playerState.ownedItems.push(item.id);
      if (!item.classId || item.classId === playerState.selectedClass) playerState.equipped[item.slot] = item.id;
    }
    saveState();
    refreshLobbyUI();
  });
}

function positionItemInfoPopover(tile) {
  const pop = tile?.querySelector('.inv-item-popover, .shop-item-popover');
  if (!tile || !pop) return;
  pop.style.display = 'flex';
  pop.style.flexDirection = 'column';
  const rect = tile.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  const margin = 8;
  let left = rect.left + rect.width / 2 - popRect.width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));
  let top = rect.bottom + 7;
  if (top + popRect.height > window.innerHeight - margin) top = rect.top - popRect.height - 7;
  top = Math.max(margin, Math.min(top, window.innerHeight - popRect.height - margin));
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function renderItemIcon(icon, fallback = '⚔️', cls = '') {
  const val = icon || fallback;
  if (typeof val === 'string' && (val.startsWith('data:image') || val.endsWith('.png') || val.endsWith('.jpg') || val.endsWith('.webp') || val.includes('/'))) {
    return `<img src="${val}" alt="" class="item-sprite-icon ${cls}" style="width:100%;height:100%;object-fit:contain;pointer-events:none;" />`;
  }
  return val;
}

function formatItemBonuses(item) {
  if (item.slot === 'potion') {
    const cdFmt = item.cdSec >= 60 ? `${Math.floor(item.cdSec / 60)}m${item.cdSec % 60 ? (item.cdSec % 60) + 's' : ''}` : `${item.cdSec}s`;
    if (item.potionKind === 'heal') return `❤️ +${Math.round(item.healPct * 100)}% HP · ⏱️ Recarga ${cdFmt}`;
    if (item.potionKind === 'atk') return `⚔️ +35% Ataque (${item.durSec}s) · ⏱️ ${cdFmt}`;
    if (item.potionKind === 'atk_speed') return `⚡ +65 Vel. Ataque (${item.durSec}s) · ⏱️ ${cdFmt}`;
  }
  const list = [];
  if (item.atk) list.push(`${item.atk > 0 ? '+' : ''}${item.atk} Atk`);
  if (item.def) list.push(`${item.def > 0 ? '+' : ''}${item.def} Def`);
  if (item.precision) list.push(`${item.precision > 0 ? '+' : ''}${item.precision} Precisão`);
  if (item.range) list.push(`${item.range > 0 ? '+' : ''}${item.range} Alcance`);
  if (item.fireRate) list.push(`${item.fireRate > 0 ? '+' : ''}${item.fireRate} Vel.Disp`);
  if (item.moveSpeed) list.push(`${item.moveSpeed > 0 ? '+' : ''}${item.moveSpeed} Mov`);
  if (item.crit) list.push(`${item.crit > 0 ? '+' : ''}${item.crit} Crít`);
  if (item.hp) list.push(`${item.hp > 0 ? '+' : ''}${item.hp} HP`);
  return list.join(' · ') || 'Sem bônus numérico';
}


function renderRankUI() {
  const info = getRankInfo(playerState.rankPoints);
  if ($('top-rank-label')) {
    $('top-rank-label').textContent = `${info.name} ${info.division} - ★${info.starsInDivision}/${STARS_PER_RANK}`;
  }
  if ($('top-rank-ic')) $('top-rank-ic').style.color = info.color;
  if ($('lobby-rank-card')) {
    let stars = '';
    for (let i = 0; i < STARS_PER_RANK; i++) {
      stars += `<svg class="ic rank-star ${i < info.starsInDivision ? 'on' : ''}"><use href="#i-star"/></svg>`;
    }
    $('lobby-rank-card').innerHTML = `
      <svg class="ic rank-shield" style="color:${info.color}"><use href="#i-shield"/></svg>
      <div class="rank-info">
        <span class="rank-name" style="color:${info.color}">${info.name.toUpperCase()} ${info.division}</span>
        <div class="rank-path">5 estrelas por elo • Bronze → Prata → Ouro → 💎 Diamante → 🟣 Legendário</div>
      </div>
      <div class="rank-progress">
        <div class="rank-stars">${stars}</div>
        <div class="rank-count">${info.starsInDivision}/${STARS_PER_RANK} estrelas</div>
      </div>
    `;
  }
}

let activeRoom = null;

function generateUniqueRoomCode() {
  const existing = new Set(CUSTOM_ROOMS.map(r => r.code.toUpperCase()));
  let code = '';
  let guard = 0;
  do {
    const num = Math.floor(100 + Math.random() * 8999);
    const suffix = String.fromCharCode(65 + Math.floor(Math.random() * 26));
    code = `#SALA-${num}${suffix}`;
    guard++;
  } while (existing.has(code) && guard < 100);
  return code;
}

function getTeamCapacityFromMode(mode) {
  return parseInt((mode || '1v1')[0], 10) || 1;
}

function createLobbyRoom({ name, password = '', mode = '1v1', matchType = 'normal', balanceMode = 'standard', mapType = 'classic', difficulty = 'normal' }) {
  const code = generateUniqueRoomCode();
  const teamCap = getTeamCapacityFromMode(mode);
  const hostName = `VOCÊ (${CLASSES[playerState.selectedClass].name})`;
  activeRoom = {
    code,
    name: name || 'Sala Personalizada',
    password: password || '',
    mode,
    teamCap,
    matchType,
    balanceMode,
    mapType,
    difficulty,
    hostName,
    isHost: true,
    players: [
      { name: hostName, team: 0, classId: playerState.selectedClass, isHost: true, isYou: true, isBot: false }
    ]
  };
  sfx.play('skill');
  showToast(`🏠 Sala criada! Código de convite: ${code}`);
  renderRoomLobbyPanel();
}

function addGuestBotToRoom() {
  if (!activeRoom) return;
  const maxTotal = activeRoom.teamCap * 2;
  if (activeRoom.players.length >= maxTotal) {
    showToast('Sala já está cheia para este formato!');
    return;
  }
  const blueCount = activeRoom.players.filter(p => p.team === 0).length;
  const redCount = activeRoom.players.filter(p => p.team === 1).length;
  const team = blueCount <= redCount ? 0 : 1;
  const usedNames = new Set(activeRoom.players.map(p => p.name));
  const candidateName = BOT_NAMES.find(n => !usedNames.has(n)) || `Jogador_${activeRoom.players.length + 1}`;
  const classKeys = Object.keys(CLASSES);
  const classId = classKeys[activeRoom.players.length % classKeys.length];
  activeRoom.players.push({
    name: candidateName,
    team,
    classId,
    isHost: false,
    isYou: false,
    isBot: true
  });
  sfx.play('click');
  showToast(`➕ ${candidateName} entrou na sala (${team === 0 ? 'Time Azul' : 'Time Vermelho'})!`);
  renderRoomLobbyPanel();
}

function joinRoomByCode(rawCode, typedPassword = '') {
  const cleanCode = (rawCode || '').trim().toUpperCase();
  if (!cleanCode) {
    alert('Digite o código da sala para entrar (ex: #ARENA-101).');
    return;
  }
  const found = CUSTOM_ROOMS.find(r => r.code.toUpperCase() === cleanCode);
  if (!found) {
    alert('Sala não encontrada com esse código. Verifique o código ou crie uma nova sala.');
    return;
  }
  if (found.password && found.password !== (typedPassword || '').trim()) {
    const promptPass = prompt(`A sala ${found.code} exige senha. Digite a senha:`);
    if (promptPass === null) return;
    if (promptPass.trim() !== found.password) {
      alert('Senha incorreta! Não foi possível entrar na sala.');
      return;
    }
  }
  const teamCap = getTeamCapacityFromMode(found.mode);
  const youName = `VOCÊ (${CLASSES[playerState.selectedClass].name})`;
  activeRoom = {
    code: found.code,
    name: found.name,
    password: found.password || '',
    mode: found.mode,
    teamCap,
    matchType: found.matchType || 'normal',
    balanceMode: found.balanceMode || 'standard',
    mapType: found.map || 'classic',
    difficulty: found.diff || 'normal',
    hostName: found.host,
    isHost: false,
    players: [
      { name: found.host, team: 1, classId: 'fighter', isHost: true, isYou: false, isBot: true },
      { name: youName, team: 0, classId: playerState.selectedClass, isHost: false, isYou: true, isBot: false }
    ]
  };
  sfx.play('click');
  showToast(`✅ Você entrou na sala ${found.name} (${found.code})!`);
  renderRoomLobbyPanel();
}

function startActiveRoomMatch() {
  if (!activeRoom) return;
  if (!activeRoom.isHost) {
    showToast('Apenas o HOST da sala pode iniciar a partida!');
    return;
  }
  const requiredPlayers = activeRoom.teamCap * 2;
  if (activeRoom.players.length < requiredPlayers) {
    showToast(`Aguardando jogadores: ${activeRoom.players.length}/${requiredPlayers} para ${activeRoom.mode}. Adicione ou convide para completar!`);
    return;
  }
  requestLandscapeFullscreen();
  const redPlayer = activeRoom.players.find(p => p.team === 1);
  startMatch({
    roomName: `${activeRoom.name} (${activeRoom.code})`,
    roomCode: activeRoom.code,
    mode: activeRoom.mode,
    matchType: activeRoom.matchType,
    balanceMode: activeRoom.balanceMode,
    mapType: activeRoom.mapType,
    difficulty: activeRoom.difficulty,
    mainEnemyName: redPlayer ? redPlayer.name : 'Rival_Sala',
    roster: activeRoom.players.slice()
  });
}

function renderRoomLobbyPanel() {
  const formEl = $('create-room-form');
  const panelEl = $('active-room-panel');
  const badgeEl = $('room-lobby-badge');
  if (!formEl || !panelEl) return;

  if (!activeRoom) {
    formEl.classList.remove('hidden');
    panelEl.classList.add('hidden');
    if (badgeEl) badgeEl.textContent = 'SALA';
    return;
  }

  formEl.classList.add('hidden');
  panelEl.classList.remove('hidden');
  if (badgeEl) badgeEl.textContent = activeRoom.code;

  const needed = activeRoom.teamCap * 2;
  const readyToStart = activeRoom.players.length >= needed;
  const mapLabel = (MAPS_INFO[activeRoom.mapType] && MAPS_INFO[activeRoom.mapType].name) || activeRoom.mapType;
  const typeBadge = activeRoom.matchType === 'ranked'
    ? '<span class="mode-tag-pill ranked">🏆 RANKED</span>'
    : '<span class="mode-tag-pill">🎮 NORMAL</span>';
  const balBadge = activeRoom.balanceMode === 'balanced'
    ? '<span class="mode-tag-pill balanced">⚖️ EQUILIBRADO</span>'
    : '<span class="mode-tag-pill">⚔️ ATRIBUTOS</span>';

  const rowsHtml = activeRoom.players.map(pl => {
    const cls = CLASSES[pl.classId] || CLASSES.assassin;
    const teamTxt = pl.team === 0 ? '🔵 Azul' : '🔴 Vermelho';
    const roleTxt = pl.isHost ? ' · HOST' : (pl.isYou ? ' · VOCÊ' : '');
    return `<div class="room-player-row">
      <span>${teamTxt} · ${cls.icon} <b>${pl.name}</b><small style="color:#a5d8ff">${roleTxt}</small></span>
      <span style="color:#ffd43b">${cls.name}</span>
    </div>`;
  }).join('');

  panelEl.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
      <div>
        <strong style="font-size:13px">${activeRoom.name}</strong>
        <div style="color:#a5d8ff;font-size:10px">
          Formato <b>${activeRoom.mode}</b> (${activeRoom.players.length}/${needed}) · ${mapLabel} ${activeRoom.password ? '· 🔒 Com Senha' : '· 🔓 Livre'}
        </div>
      </div>
      <span class="room-code-chip" id="copy-room-code-btn" title="Clique para copiar código" style="cursor:pointer">📋 ${activeRoom.code}</span>
    </div>
    <div style="display:flex;gap:5px;flex-wrap:wrap">${typeBadge}${balBadge}</div>
    <div class="room-players-list">${rowsHtml}</div>
    <div class="room-actions-row">
      ${activeRoom.isHost && activeRoom.players.length < needed
        ? `<button type="button" id="btn-room-add-bot" class="cartoon-btn small-btn gold-btn">➕ Convidar / Adicionar (${activeRoom.players.length}/${needed})</button>`
        : ''}
      ${activeRoom.isHost
        ? `<button type="button" id="btn-room-start" class="cartoon-btn small-btn play-btn" ${readyToStart ? '' : 'disabled'}>▶ Iniciar (${activeRoom.players.length}/${needed})</button>`
        : `<span style="color:#63e6be;font-weight:800">Aguardando Host (${activeRoom.hostName}) iniciar ${activeRoom.mode}...</span>`}
      <button type="button" id="btn-room-leave" class="cartoon-btn small-btn danger-btn">Sair da Sala</button>
    </div>
  `;

  if ($('copy-room-code-btn')) {
    $('copy-room-code-btn').onclick = () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(activeRoom.code).catch(() => {});
      }
      showToast(`📋 Código ${activeRoom.code} pronto para convidar!`);
    };
  }
  if ($('btn-room-add-bot')) {
    $('btn-room-add-bot').onclick = addGuestBotToRoom;
  }
  if ($('btn-room-start')) {
    $('btn-room-start').onclick = startActiveRoomMatch;
  }
  if ($('btn-room-leave')) {
    $('btn-room-leave').onclick = () => {
      sfx.play('click');
      activeRoom = null;
      renderRoomLobbyPanel();
    };
  }
}

function renderCustomRooms() {
  $('custom-room-list').innerHTML = CUSTOM_ROOMS.map(r => {
    const lockIcon = r.password ? '🔒' : '🔓';
    const typeLabel = r.matchType === 'ranked' ? 'RANKED' : 'NORMAL';
    const balLabel = r.balanceMode === 'balanced' ? 'EQUILIBRADO' : 'ATRIBUTOS';
    return `
      <div class="room-row">
        <div>
          <strong>[${r.mode} · ${typeLabel} · ${balLabel}] ${r.name}</strong>
          <span style="color:#ffd43b">${r.code}</span> ${lockIcon}
        </div>
        <button class="cartoon-btn small-btn blue-btn" data-join-room="${r.code}">Entrar</button>
      </div>
    `;
  }).join('');

  $('custom-room-list').querySelectorAll('[data-join-room]').forEach(btn => {
    btn.onclick = () => {
      const r = CUSTOM_ROOMS.find(x => x.code === btn.dataset.joinRoom);
      if (r) joinRoomByCode(r.code, '');
    };
  });
}

function renderFriendsList() {
  $('friends-count').textContent = playerState.friends.length;
  $('friends-list').innerHTML = playerState.friends.map(f => `
    <div class="friend-chip"><span class="online-dot"></span> ${f}</div>
  `).join('');
}


// ================= ABA ADMINISTRATIVA DE ASSETS & ESTATÍSTICAS (ITENS, HABILIDADES E CLASSES) =================
window.arenaIsAdmin = false;
window.arenaSetAdminAccess = function(isAdmin) {
  const allowed = isAdmin === true;
  window.arenaIsAdmin = allowed;
  const adminTab = document.querySelector('.admin-tab-btn[data-tab="admin"]');
  const adminPanel = $('tab-admin');
  const debugLevelButton = $('btn-debug-xp');
  if (adminTab) adminTab.hidden = !allowed;
  if (adminPanel) adminPanel.hidden = !allowed;
  if (debugLevelButton) debugLevelButton.hidden = !allowed;
  if (!allowed && adminPanel?.classList.contains('active')) {
    adminPanel.classList.remove('active');
    $('tab-play')?.classList.add('active');
    document.querySelectorAll('.tab-btn[data-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === 'play'));
  }
  if (allowed) renderAdminAssetsTab();
};
function arenaRequireAdmin() {
  if (window.arenaIsAdmin === true) return true;
  showToast('🔒 Acesso exclusivo ao administrador do Arena Wars.');
  return false;
}
let currentAdminSection = 'items';
let currentAdminFilter = 'all';
let currentAdminSearch = '';

function resizeImageFileToDataUrl(file, maxDim = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const octx = off.getContext('2d');
        octx.clearRect(0, 0, w, h);
        octx.drawImage(img, 0, 0, w, h);
        resolve(off.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function updateAdminToolbarFilters() {
  const bar = $('admin-filters');
  if (!bar) return;
  if (currentAdminSection === 'items') {
    bar.innerHTML = `
      <button class="filter-btn ${currentAdminFilter === 'all' ? 'active' : ''}" data-admin-filter="all">⭐ Todos os Itens</button>
      <button class="filter-btn ${currentAdminFilter === 'weapon' ? 'active' : ''}" data-admin-filter="weapon">🔫 Armas</button>
      <button class="filter-btn ${currentAdminFilter === 'armor' ? 'active' : ''}" data-admin-filter="armor">🛡️ Armaduras</button>
      <button class="filter-btn ${currentAdminFilter === 'helmet' ? 'active' : ''}" data-admin-filter="helmet">🪖 Capacetes</button>
      <button class="filter-btn ${currentAdminFilter === 'relic' ? 'active' : ''}" data-admin-filter="relic">💎 Relíquias</button>
      <button class="filter-btn ${currentAdminFilter === 'potion' ? 'active' : ''}" data-admin-filter="potion">🧪 Poções</button>
    `;
  } else if (currentAdminSection === 'skills') {
    bar.innerHTML = `
      <button class="filter-btn ${currentAdminFilter === 'all' ? 'active' : ''}" data-admin-filter="all">⭐ Todas (80)</button>
      <button class="filter-btn ${currentAdminFilter === 'assassin' ? 'active' : ''}" data-admin-filter="assassin">🗡️ Assassino</button>
      <button class="filter-btn ${currentAdminFilter === 'fighter' ? 'active' : ''}" data-admin-filter="fighter">⚔️ Guerreiro</button>
      <button class="filter-btn ${currentAdminFilter === 'tank' ? 'active' : ''}" data-admin-filter="tank">🛡️ Tank</button>
      <button class="filter-btn ${currentAdminFilter === 'mage' ? 'active' : ''}" data-admin-filter="mage">🔮 Mago</button>
    `;
  } else {
    bar.innerHTML = `
      <button class="filter-btn active" data-admin-filter="all">🎭 Todas as 4 Classes</button>
    `;
  }

  bar.querySelectorAll('[data-admin-filter]').forEach(btn => {
    btn.onclick = () => {
      sfx.play('click');
      currentAdminFilter = btn.dataset.adminFilter;
      renderAdminAssetsTab();
    };
  });
}

function renderAdminAssetsTab() {
  const grid = $('admin-assets-grid');
  if (!grid || !arenaRequireAdmin()) return;
  updateAdminToolbarFilters();

  const q = currentAdminSearch.trim().toLowerCase();

  if (currentAdminSection === 'items') {
    const list = ITEMS.filter(it => {
      if (currentAdminFilter !== 'all' && it.slot !== currentAdminFilter) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.id.toLowerCase().includes(q)) return false;
      return true;
    });

    const slotLabels = { weapon: '🔫 ARMA', armor: '🛡️ ARMADURA', helmet: '🪖 CAPACETE', relic: '💎 RELÍQUIA', potion: '🧪 POÇÃO' };

    grid.innerHTML = list.map(item => {
      const custom = customAdminData.items[item.id] || {};
      const isCustom = Boolean(custom.icon || custom.stats || custom.name || custom.desc || custom.price !== undefined);
      const useInGame = custom.useInGame !== false;
      const scaleVal = Number(custom.spriteScale) || 1.0;
      const urlInputVal = custom.icon && !String(custom.icon).startsWith('data:image') ? custom.icon : '';
      const isPotion = item.slot === 'potion';

      let statFieldsHtml = '';
      if (isPotion) {
        statFieldsHtml = `
          <div class="admin-stats-grid">
            <label class="admin-stat-field"><span>🪙 Preço Ouro</span><input type="number" step="5" data-item-meta="price" data-id="${item.id}" value="${item.price || 0}"></label>
            <label class="admin-stat-field"><span>⏱️ Recarga (s)</span><input type="number" step="1" data-item-stat="cdSec" data-id="${item.id}" value="${item.cdSec || 0}"></label>
            ${item.potionKind === 'heal' ? `<label class="admin-stat-field"><span>❤️ Cura (0.25 = 25%)</span><input type="number" step="0.05" data-item-stat="healPct" data-id="${item.id}" value="${item.healPct || 0}"></label>` : ''}
            ${item.potionKind === 'atk' ? `<label class="admin-stat-field"><span>⚔️ Mult. Ataque</span><input type="number" step="0.05" data-item-stat="atkMult" data-id="${item.id}" value="${item.atkMult || 1}"></label>` : ''}
            ${item.potionKind === 'atk_speed' ? `<label class="admin-stat-field"><span>⚡ Bônus Vel.Disp</span><input type="number" step="5" data-item-stat="fireRateBonus" data-id="${item.id}" value="${item.fireRateBonus || 0}"></label>` : ''}
            ${item.durSec !== undefined ? `<label class="admin-stat-field"><span>⏳ Duração (s)</span><input type="number" step="1" data-item-stat="durSec" data-id="${item.id}" value="${item.durSec || 0}"></label>` : ''}
          </div>
        `;
      } else {
        statFieldsHtml = `
          <div class="admin-stats-grid">
            <label class="admin-stat-field"><span>⚔️ Ataque</span><input type="number" step="1" data-item-stat="atk" data-id="${item.id}" value="${item.atk || 0}"></label>
            <label class="admin-stat-field"><span>🛡️ Defesa</span><input type="number" step="1" data-item-stat="def" data-id="${item.id}" value="${item.def || 0}"></label>
            <label class="admin-stat-field"><span>🎯 Precisão</span><input type="number" step="1" data-item-stat="precision" data-id="${item.id}" value="${item.precision || 0}"></label>
            <label class="admin-stat-field"><span>🔭 Alcance</span><input type="number" step="1" data-item-stat="range" data-id="${item.id}" value="${item.range || 0}"></label>
            <label class="admin-stat-field"><span>⚡ Vel. Disparo</span><input type="number" step="1" data-item-stat="fireRate" data-id="${item.id}" value="${item.fireRate || 0}"></label>
            <label class="admin-stat-field"><span>👟 Vel. Mov.</span><input type="number" step="1" data-item-stat="moveSpeed" data-id="${item.id}" value="${item.moveSpeed || 0}"></label>
            <label class="admin-stat-field"><span>💥 Crítico</span><input type="number" step="1" data-item-stat="crit" data-id="${item.id}" value="${item.crit || 0}"></label>
            <label class="admin-stat-field"><span>❤️ Vida (HP)</span><input type="number" step="5" data-item-stat="hp" data-id="${item.id}" value="${item.hp || 0}"></label>
            ${item.slot === 'weapon' ? `<label class="admin-stat-field"><span>💣 Raio Explosão</span><input type="number" step="2" data-item-stat="radius" data-id="${item.id}" value="${item.radius || 48}"></label>` : ''}
            <label class="admin-stat-field"><span>🪙 Preço Ouro</span><input type="number" step="10" data-item-meta="price" data-id="${item.id}" value="${item.price || 0}"></label>
          </div>
        `;
      }

      return `
        <div class="admin-asset-card ${isCustom ? 'has-custom' : ''}">
          <div class="admin-asset-head">
            <div class="admin-preview-box">${renderItemIcon(item.icon, DEFAULT_ITEM_DATA[item.id].icon)}</div>
            <div class="admin-item-meta" style="flex:1">
              <div>
                <span class="brawl-badge-pill">${slotLabels[item.slot] || item.slot}</span>
                <span class="admin-status-tag ${isCustom ? 'custom' : ''}">${isCustom ? '✓ EDITADO' : 'PADRÃO'}</span>
              </div>
              <input type="text" class="admin-desc-input" style="font-weight:900;font-size:13px;margin:4px 0 2px" data-item-meta="name" data-id="${item.id}" value="${item.name}">
              <span class="admin-item-id">ID: ${item.id}</span>
            </div>
          </div>

          <div class="admin-controls-col">
            <div class="admin-url-row">
              <input type="text" data-admin-url="${item.id}" value="${urlInputVal}" placeholder="URL da imagem ou emoji (ex: assets/arma.png)">
              <button type="button" class="cartoon-btn small-btn blue-btn" data-admin-apply-url="${item.id}">Aplicar</button>
            </div>

            <div class="admin-btn-row">
              <label class="cartoon-btn small-btn green-btn" style="cursor:pointer;">
                📁 Enviar Imagem
                <input type="file" accept="image/*" data-admin-file="${item.id}" style="display:none">
              </label>
              <button type="button" class="cartoon-btn small-btn danger-btn" data-admin-reset="${item.id}" ${!isCustom ? 'disabled' : ''}>
                ↺ Restaurar Item
              </button>
            </div>

            ${!isPotion ? `
              <div class="admin-toggles-row">
                <label>
                  <input type="checkbox" data-admin-ingame="${item.id}" ${useInGame ? 'checked' : ''}>
                  No personagem
                </label>
                <div class="admin-scale-wrap">
                  <span>Escala:</span>
                  <input type="range" min="0.6" max="1.8" step="0.1" value="${scaleVal}" data-admin-scale="${item.id}">
                  <b>${scaleVal.toFixed(1)}x</b>
                </div>
              </div>
            ` : ''}

            <div class="admin-stats-box">
              <div class="admin-stats-title">📊 Estatísticas &amp; Atributos do Item</div>
              ${statFieldsHtml}
              <input type="text" class="admin-desc-input" data-item-meta="desc" data-id="${item.id}" value="${item.desc}" placeholder="Descrição do item...">
            </div>
          </div>
        </div>
      `;
    }).join('');

    bindAdminItemEvents(grid);
  } else if (currentAdminSection === 'skills') {
    const allSkills = [];
    Object.keys(ALL_CLASS_SKILLS).forEach(cid => {
      if (currentAdminFilter !== 'all' && cid !== currentAdminFilter) return;
      ALL_CLASS_SKILLS[cid].forEach(sk => {
        if (q && !sk.name.toLowerCase().includes(q) && !sk.id.toLowerCase().includes(q)) return;
        allSkills.push(sk);
      });
    });

    grid.innerHTML = allSkills.map(sk => {
      const custom = customAdminData.skills[sk.id] || {};
      const isCustom = Boolean(custom.icon || custom.stats || custom.name || custom.desc || custom.unlockLevel !== undefined);
      const urlInputVal = custom.icon && !String(custom.icon).startsWith('data:image') ? custom.icon : '';
      const clsName = CLASSES[sk.classId]?.name || sk.classId;

      return `
        <div class="admin-asset-card ${isCustom ? 'has-custom' : ''}">
          <div class="admin-asset-head">
            <div class="admin-preview-box">${renderItemIcon(sk.icon, DEFAULT_SKILL_DATA[sk.id].icon)}</div>
            <div class="admin-item-meta" style="flex:1">
              <div>
                <span class="brawl-badge-pill">${clsName} · Req. Conta Nv.${sk.unlockLevel || sk.lvl}</span>
                <span class="admin-status-tag ${isCustom ? 'custom' : ''}">${isCustom ? '✓ EDITADA' : 'PADRÃO'}</span>
              </div>
              <input type="text" class="admin-desc-input" style="font-weight:900;font-size:13px;margin:4px 0 2px" data-skill-meta="name" data-id="${sk.id}" value="${sk.name}">
              <span class="admin-item-id">${sk.type === 'passive' ? 'PASSIVA' : 'ATIVA'} · ${sk.id}</span>
            </div>
          </div>

          <div class="admin-controls-col">
            <div class="admin-url-row">
              <input type="text" data-skill-url="${sk.id}" value="${urlInputVal}" placeholder="URL da imagem ou emoji da habilidade">
              <button type="button" class="cartoon-btn small-btn blue-btn" data-skill-apply-url="${sk.id}">Aplicar</button>
            </div>

            <div class="admin-btn-row">
              <label class="cartoon-btn small-btn green-btn" style="cursor:pointer;">
                📁 Enviar Imagem
                <input type="file" accept="image/*" data-skill-file="${sk.id}" style="display:none">
              </label>
              <button type="button" class="cartoon-btn small-btn danger-btn" data-skill-reset="${sk.id}" ${!isCustom ? 'disabled' : ''}>
                ↺ Restaurar
              </button>
            </div>

            <div class="admin-stats-box">
              <div class="admin-stats-title">⚡ Estatísticas e Desbloqueio da Habilidade</div>
              <div class="admin-stats-grid">
                <label class="admin-stat-field"><span>🔒 Nível da Conta para desbloquear (1–100)</span><input type="number" min="1" max="100" step="1" data-skill-unlock-level="${sk.id}" value="${sk.unlockLevel || sk.lvl}"></label>
                ${sk.cd !== undefined ? `<label class="admin-stat-field"><span>⏱️ Recarga (s)</span><input type="number" step="0.5" data-skill-stat="cd" data-id="${sk.id}" value="${sk.cd}"></label>` : ''}
                ${sk.mult !== undefined ? `<label class="admin-stat-field"><span>⚔️ Multiplicador Dano</span><input type="number" step="0.05" data-skill-stat="mult" data-id="${sk.id}" value="${sk.mult}"></label>` : ''}
                ${sk.rad !== undefined ? `<label class="admin-stat-field"><span>💥 Alcance / Raio</span><input type="number" step="2" data-skill-stat="rad" data-id="${sk.id}" value="${sk.rad}"></label>` : ''}
                ${sk.amount !== undefined ? `<label class="admin-stat-field"><span>💚 Cura (HP)</span><input type="number" step="5" data-skill-stat="amount" data-id="${sk.id}" value="${sk.amount}"></label>` : ''}
                ${sk.dur !== undefined ? `<label class="admin-stat-field"><span>🛡️ Duração (s)</span><input type="number" step="0.5" data-skill-stat="dur" data-id="${sk.id}" value="${sk.dur}"></label>` : ''}
              </div>
              <input type="text" class="admin-desc-input" data-skill-meta="desc" data-id="${sk.id}" value="${sk.desc}" placeholder="Descrição da habilidade...">
            </div>
          </div>
        </div>
      `;
    }).join('');

    bindAdminSkillEvents(grid);
  } else {
    const classList = Object.values(CLASSES).filter(cls => {
      if (q && !cls.name.toLowerCase().includes(q) && !cls.id.toLowerCase().includes(q)) return false;
      return true;
    });

    grid.innerHTML = classList.map(cls => {
      const custom = customAdminData.classes[cls.id] || {};
      const isCustom = Boolean(custom.icon || custom.base || custom.name || custom.desc || custom.shotCdBase !== undefined);
      const urlInputVal = custom.icon && !String(custom.icon).startsWith('data:image') ? custom.icon : '';

      return `
        <div class="admin-asset-card ${isCustom ? 'has-custom' : ''}">
          <div class="admin-asset-head">
            <div class="admin-preview-box">${renderItemIcon(cls.icon, DEFAULT_CLASS_DATA[cls.id].icon)}</div>
            <div class="admin-item-meta" style="flex:1">
              <div>
                <span class="brawl-badge-pill">CLASSE</span>
                <span class="admin-status-tag ${isCustom ? 'custom' : ''}">${isCustom ? '✓ EDITADA' : 'PADRÃO'}</span>
              </div>
              <input type="text" class="admin-desc-input" style="font-weight:900;font-size:13px;margin:4px 0 2px" data-class-meta="name" data-id="${cls.id}" value="${cls.name}">
              <span class="admin-item-id">ID: ${cls.id}</span>
            </div>
          </div>

          <div class="admin-controls-col">
            <div class="admin-url-row">
              <input type="text" data-class-url="${cls.id}" value="${urlInputVal}" placeholder="URL da imagem ou emoji da classe">
              <button type="button" class="cartoon-btn small-btn blue-btn" data-class-apply-url="${cls.id}">Aplicar</button>
            </div>

            <div class="admin-btn-row">
              <label class="cartoon-btn small-btn green-btn" style="cursor:pointer;">
                📁 Enviar Imagem
                <input type="file" accept="image/*" data-class-file="${cls.id}" style="display:none">
              </label>
              <button type="button" class="cartoon-btn small-btn danger-btn" data-class-reset="${cls.id}" ${!isCustom ? 'disabled' : ''}>
                ↺ Restaurar Classe
              </button>
            </div>

            <div class="admin-stats-box">
              <div class="admin-stats-title">🎭 Atributos Base da Classe</div>
              <div class="admin-stats-grid">
                <label class="admin-stat-field"><span>❤️ Vida Base</span><input type="number" step="5" data-class-base="hp" data-id="${cls.id}" value="${cls.base.hp}"></label>
                <label class="admin-stat-field"><span>⚔️ Ataque Base</span><input type="number" step="1" data-class-base="atk" data-id="${cls.id}" value="${cls.base.atk}"></label>
                <label class="admin-stat-field"><span>🛡️ Defesa Base</span><input type="number" step="1" data-class-base="def" data-id="${cls.id}" value="${cls.base.def}"></label>
                <label class="admin-stat-field"><span>⚡ Vel. Disparo</span><input type="number" step="1" data-class-base="fireRate" data-id="${cls.id}" value="${cls.base.fireRate}"></label>
                <label class="admin-stat-field"><span>👟 Vel. Mov.</span><input type="number" step="1" data-class-base="moveSpeed" data-id="${cls.id}" value="${cls.base.moveSpeed}"></label>
                <label class="admin-stat-field"><span>💥 Crítico Base</span><input type="number" step="1" data-class-base="crit" data-id="${cls.id}" value="${cls.base.crit}"></label>
              </div>
              <input type="text" class="admin-desc-input" data-class-meta="desc" data-id="${cls.id}" value="${cls.desc}" placeholder="Descrição da classe...">
            </div>
          </div>
        </div>
      `;
    }).join('');

    bindAdminClassEvents(grid);
  }
}

function bindAdminItemEvents(grid) {
  grid.querySelectorAll('[data-admin-file]').forEach(inp => {
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const id = inp.dataset.adminFile;
      try {
        const dataUrl = await resizeImageFileToDataUrl(file, 256);
        customAdminData.items[id] = { ...(customAdminData.items[id] || {}), icon: dataUrl };
        saveCustomAdminData();
        sfx.play('victory');
        showToast(`✅ Imagem atualizada!`);
        refreshLobbyUI();
      } catch (err) {
        alert('Não foi possível carregar essa imagem.');
      }
    };
  });

  grid.querySelectorAll('[data-admin-apply-url]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.adminApplyUrl;
      const inp = grid.querySelector(`[data-admin-url="${id}"]`);
      const val = inp ? inp.value.trim() : '';
      if (!val) return;
      customAdminData.items[id] = { ...(customAdminData.items[id] || {}), icon: val };
      saveCustomAdminData();
      sfx.play('click');
      showToast(`✅ Imagem aplicada!`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-admin-reset]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.adminReset;
      delete customAdminData.items[id];
      saveCustomAdminData();
      sfx.play('click');
      showToast(`↺ Item restaurado ao padrão.`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-admin-ingame]').forEach(chk => {
    chk.onchange = () => {
      const id = chk.dataset.adminIngame;
      customAdminData.items[id] = { ...(customAdminData.items[id] || {}), useInGame: chk.checked };
      saveCustomAdminData();
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-admin-scale]').forEach(rng => {
    rng.oninput = () => {
      const id = rng.dataset.adminScale;
      const val = parseFloat(rng.value) || 1.0;
      customAdminData.items[id] = { ...(customAdminData.items[id] || {}), spriteScale: val };
      saveCustomAdminData();
      const b = rng.parentElement.querySelector('b');
      if (b) b.textContent = `${val.toFixed(1)}x`;
    };
  });

  grid.querySelectorAll('[data-item-stat]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.dataset.id;
      const key = inp.dataset.itemStat;
      const val = Number(inp.value);
      if (Number.isNaN(val)) return;
      if (!customAdminData.items[id]) customAdminData.items[id] = {};
      if (!customAdminData.items[id].stats) customAdminData.items[id].stats = {};
      customAdminData.items[id].stats[key] = val;
      saveCustomAdminData();
      sfx.play('click');
      showToast(`✅ Status atualizado!`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-item-meta]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.dataset.id;
      const key = inp.dataset.itemMeta;
      if (!customAdminData.items[id]) customAdminData.items[id] = {};
      customAdminData.items[id][key] = key === 'price' ? Number(inp.value) : inp.value;
      saveCustomAdminData();
      sfx.play('click');
      refreshLobbyUI();
    };
  });
}

function bindAdminSkillEvents(grid) {
  grid.querySelectorAll('[data-skill-file]').forEach(inp => {
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const id = inp.dataset.skillFile;
      try {
        const dataUrl = await resizeImageFileToDataUrl(file, 256);
        customAdminData.skills[id] = { ...(customAdminData.skills[id] || {}), icon: dataUrl };
        saveCustomAdminData();
        sfx.play('victory');
        showToast(`✅ Imagem da habilidade atualizada!`);
        refreshLobbyUI();
      } catch (err) {
        alert('Não foi possível carregar essa imagem.');
      }
    };
  });

  grid.querySelectorAll('[data-skill-apply-url]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.skillApplyUrl;
      const inp = grid.querySelector(`[data-skill-url="${id}"]`);
      const val = inp ? inp.value.trim() : '';
      if (!val) return;
      customAdminData.skills[id] = { ...(customAdminData.skills[id] || {}), icon: val };
      saveCustomAdminData();
      sfx.play('click');
      showToast(`✅ Ícone da habilidade aplicado!`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-skill-reset]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.skillReset;
      delete customAdminData.skills[id];
      saveCustomAdminData();
      sfx.play('click');
      showToast(`↺ Habilidade restaurada ao padrão.`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-skill-unlock-level]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.dataset.skillUnlockLevel;
      const val = Math.max(1, Math.min(100, Math.round(Number(inp.value) || 1)));
      inp.value = String(val);
      customAdminData.skills[id] = { ...(customAdminData.skills[id] || {}), unlockLevel: val };
      if (playerState.accountLevel < val) {
        Object.keys(ALL_CLASS_SKILLS).forEach(cid => {
          const build = playerState.builds[cid];
          if (!build) return;
          build.actives = build.actives.map(skillId => skillId === id ? null : skillId);
          if (build.passive === id) build.passive = null;
        });
        saveState();
      }
      saveCustomAdminData();
      sfx.play('click');
      showToast(`🔒 Desbloqueio atualizado: nível ${val} da conta.`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-skill-stat]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.dataset.id;
      const key = inp.dataset.skillStat;
      const val = Number(inp.value);
      if (Number.isNaN(val)) return;
      if (!customAdminData.skills[id]) customAdminData.skills[id] = {};
      if (!customAdminData.skills[id].stats) customAdminData.skills[id].stats = {};
      customAdminData.skills[id].stats[key] = val;
      saveCustomAdminData();
      sfx.play('click');
      showToast(`✅ Habilidade atualizada!`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-skill-meta]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.dataset.id;
      const key = inp.dataset.skillMeta;
      if (!customAdminData.skills[id]) customAdminData.skills[id] = {};
      customAdminData.skills[id][key] = inp.value;
      saveCustomAdminData();
      sfx.play('click');
      refreshLobbyUI();
    };
  });
}

function bindAdminClassEvents(grid) {
  grid.querySelectorAll('[data-class-file]').forEach(inp => {
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const id = inp.dataset.classFile;
      try {
        const dataUrl = await resizeImageFileToDataUrl(file, 256);
        customAdminData.classes[id] = { ...(customAdminData.classes[id] || {}), icon: dataUrl };
        saveCustomAdminData();
        sfx.play('victory');
        showToast(`✅ Imagem da classe atualizada!`);
        refreshLobbyUI();
      } catch (err) {
        alert('Não foi possível carregar essa imagem.');
      }
    };
  });

  grid.querySelectorAll('[data-class-apply-url]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.classApplyUrl;
      const inp = grid.querySelector(`[data-class-url="${id}"]`);
      const val = inp ? inp.value.trim() : '';
      if (!val) return;
      customAdminData.classes[id] = { ...(customAdminData.classes[id] || {}), icon: val };
      saveCustomAdminData();
      sfx.play('click');
      showToast(`✅ Ícone da classe aplicado!`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-class-reset]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.classReset;
      delete customAdminData.classes[id];
      saveCustomAdminData();
      sfx.play('click');
      showToast(`↺ Classe restaurada ao padrão.`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-class-base]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.dataset.id;
      const key = inp.dataset.classBase;
      const val = Number(inp.value);
      if (Number.isNaN(val)) return;
      if (!customAdminData.classes[id]) customAdminData.classes[id] = {};
      if (!customAdminData.classes[id].base) customAdminData.classes[id].base = {};
      customAdminData.classes[id].base[key] = val;
      saveCustomAdminData();
      sfx.play('click');
      showToast(`✅ Atributo base da classe atualizado!`);
      refreshLobbyUI();
    };
  });

  grid.querySelectorAll('[data-class-meta]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.dataset.id;
      const key = inp.dataset.classMeta;
      if (!customAdminData.classes[id]) customAdminData.classes[id] = {};
      customAdminData.classes[id][key] = key === 'shotCdBase' ? Number(inp.value) : inp.value;
      saveCustomAdminData();
      sfx.play('click');
      refreshLobbyUI();
    };
  });
}

document.querySelectorAll('#admin-section-tabs .filter-btn').forEach(btn => {
  btn.onclick = () => {
    if (!arenaRequireAdmin()) return;
    sfx.play('click');
    document.querySelectorAll('#admin-section-tabs .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentAdminSection = btn.dataset.adminSection;
    currentAdminFilter = 'all';
    renderAdminAssetsTab();
  };
});

if ($('admin-search-input')) {
  $('admin-search-input').oninput = (e) => {
    currentAdminSearch = e.target.value;
    renderAdminAssetsTab();
  };
}

if ($('btn-admin-reset-all')) {
  $('btn-admin-reset-all').onclick = () => {
    if (!arenaRequireAdmin()) return;
    if (!confirm('Deseja restaurar todas as imagens e estatísticas (itens, habilidades e classes) para o padrão original?')) return;
    customAdminData = { items: {}, skills: {}, classes: {} };
    localStorage.removeItem('arena_wars_custom_assets_v1');
    saveCustomAdminData();
    sfx.play('click');
    showToast('↺ Tudo foi restaurado ao padrão!');
    refreshLobbyUI();
  };
}

if ($('btn-admin-export')) {
  $('btn-admin-export').onclick = () => {
    if (!arenaRequireAdmin()) return;
    const blob = new Blob([JSON.stringify(customAdminData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arena_wars_admin_config.json';
    a.click();
    URL.revokeObjectURL(url);
    sfx.play('click');
  };
}

if ($('input-admin-import')) {
  $('input-admin-import').onchange = (e) => {
    if (!arenaRequireAdmin()) { e.target.value = ''; return; }
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed && typeof parsed === 'object') {
          if (parsed.items || parsed.skills || parsed.classes) {
            customAdminData = {
              items: parsed.items || {},
              skills: parsed.skills || {},
              classes: parsed.classes || {}
            };
          } else {
            customAdminData = { items: parsed, skills: {}, classes: {} };
          }
          saveCustomAdminData();
          sfx.play('victory');
          showToast('📥 Configurações do Admin importadas com sucesso!');
          refreshLobbyUI();
        }
      } catch (err) {
        alert('Arquivo JSON inválido.');
      }
    };
    reader.readAsText(file);
  };
}

// Eventos de UI do Lobby
let selectedQueueOpponent = 'bots';

function updateQueueOpponentUI() {
  const ranked = $('queue-match-type')?.value === 'ranked';
  if (ranked) selectedQueueOpponent = 'players';
  document.querySelectorAll('[data-queue-opponent]').forEach(btn => {
    const isBots = btn.dataset.queueOpponent === 'bots';
    btn.classList.toggle('active', btn.dataset.queueOpponent === selectedQueueOpponent);
    btn.disabled = ranked && isBots;
    btn.title = ranked && isBots ? 'Partidas Ranked são exclusivas contra jogadores reais.' : '';
  });
  const help = $('queue-opponent-help');
  if (help) {
    help.textContent = ranked
      ? '🏆 Ranked: somente jogadores reais. Bots desativados em todos os formatos.'
      : selectedQueueOpponent === 'bots'
        ? 'Partida contra bots começa imediatamente, sem fila.'
        : 'Busca jogadores reais. No momento, o matchmaking automático está disponível no 1x1.';
  }
}

function updateFindMatchButtonLabel() {
  const mType = ($('queue-match-type') && $('queue-match-type').value === 'ranked') ? 'RANKED' : 'NORMAL';
  const bMode = ($('queue-balance-mode') && $('queue-balance-mode').value === 'balanced') ? 'EQUILIBRADO' : 'ATRIBUTOS';
  const opponent = mType === 'RANKED' || selectedQueueOpponent === 'players' ? 'JOGADORES' : 'BOTS';
  $('btn-find-match').innerHTML = `<b>JOGAR</b><small>${selectedQueueMode.toUpperCase()} • ${mType} • ${opponent} • ${bMode}</small>`;
  updateQueueOpponentUI();
}

document.querySelectorAll('.mode-pill-btn').forEach(btn => {
  btn.onclick = () => {
    sfx.play('click');
    document.querySelectorAll('.mode-pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedQueueMode = btn.dataset.mode;
    updateFindMatchButtonLabel();
  };
});

if ($('queue-match-type')) $('queue-match-type').onchange = updateFindMatchButtonLabel;
if ($('queue-balance-mode')) $('queue-balance-mode').onchange = updateFindMatchButtonLabel;
document.querySelectorAll('[data-queue-opponent]').forEach(btn => {
  btn.addEventListener('click', () => {
    if ($('queue-match-type')?.value === 'ranked' && btn.dataset.queueOpponent === 'bots') return;
    selectedQueueOpponent = btn.dataset.queueOpponent === 'bots' ? 'bots' : 'players';
    updateFindMatchButtonLabel();

    // No celular, tocar em "Procurar jogadores" deve iniciar a fila imediatamente.
    // A busca começa dentro do próprio gesto de toque para preservar a permissão
    // de tela cheia/orientação dos navegadores móveis.
    if (selectedQueueOpponent === 'players') {
      triggerMatchmaking();
    } else {
      sfx.play('click');
    }
  });
});
updateFindMatchButtonLabel();

// Navegação delegada registrada no início do arquivo.

document.querySelectorAll('#shop-filters .filter-btn').forEach(btn => {
  btn.onclick = () => {
    sfx.play('click');
    document.querySelectorAll('#shop-filters .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentShopFilter = btn.dataset.filter;
    renderShopTab();
  };
});

document.querySelectorAll('#inv-filters .filter-btn').forEach(btn => {
  btn.onclick = () => {
    sfx.play('click');
    document.querySelectorAll('#inv-filters .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentInvFilter = btn.dataset.invFilter;
    renderInventoryTab();
  };
});

document.querySelectorAll('#skill-class-filter .filter-btn').forEach(btn => {
  btn.onclick = () => {
    sfx.play('click');
    document.querySelectorAll('#skill-class-filter .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentSkillClassFilter = btn.dataset.skillClass;
    renderBuildTab();
  };
});

$('btn-sound-toggle').onclick = () => {
  sfx.enabled = !sfx.enabled;
  $('btn-sound-toggle').innerHTML = `<svg class="ic"><use href="#${sfx.enabled ? 'i-volume' : 'i-volume-off'}"/></svg>${sfx.enabled ? 'Som: ON' : 'Som: OFF'}`;
  if (sfx.enabled) sfx.play('click');
};

$('btn-debug-xp').onclick = () => {
  if (!arenaRequireAdmin()) return;
  grantProgress(accountXpNeeded(playerState.accountLevel), classXpNeeded(playerState.classProgress[playerState.selectedClass].level), 200);
};

const BOT_NAMES = ['ShadowHunter', 'Valkyria_99', 'TitaDeAco', 'MagoSupremo', 'Drako_X', 'Zed_Arena', 'Kira_Blade', 'Orion_Tank'];

function triggerMatchmaking() {
  if (queueInterval) return;
  sfx.play('click');
  requestLandscapeFullscreen();

  const mapPick = $('queue-map-select').value;
  const mapKeys = Object.keys(MAPS_INFO);
  const chosenMap = mapPick === 'random' ? mapKeys[Math.floor(Math.random() * mapKeys.length)] : mapPick;
  const matchType = ($('queue-match-type') && $('queue-match-type').value) || 'normal';
  const balanceMode = ($('queue-balance-mode') && $('queue-balance-mode').value) || 'standard';
  const wantsPlayers = matchType === 'ranked' || selectedQueueOpponent === 'players';
  const tagStr = `${matchType === 'ranked' ? 'RANKED' : 'NORMAL'}${balanceMode === 'balanced' ? ' · EQUILIBRADO' : ''}`;

  // Ranked nunca inicia contra bots, independentemente da seleção anterior.
  if (matchType === 'ranked' && !wantsPlayers) {
    showToast('🏆 Ranked é exclusiva contra jogadores reais.');
    return;
  }

  if (!wantsPlayers) {
    $('queue-status').classList.add('hidden');
    $('btn-find-match').disabled = false;
    const enemyName = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
    startMatch({
      roomName: `PARTIDA ${selectedQueueMode.toUpperCase()} [${tagStr} · BOTS]`,
      mode: selectedQueueMode,
      matchType: 'normal',
      balanceMode,
      mapType: chosenMap,
      difficulty: 'normal',
      mainEnemyName: enemyName
    });
    return;
  }

  // O matchmaking real ainda está disponível somente no 1x1.
  // Nos outros formatos, não substituímos jogadores reais por bots silenciosamente.
  if (selectedQueueMode !== '1v1') {
    showToast(matchType === 'ranked'
      ? '🏆 Ranked ' + selectedQueueMode + ' exige jogadores reais. O matchmaking desse formato ainda está em desenvolvimento.'
      : '🌐 A busca por jogadores reais está disponível atualmente no 1x1. Escolha Bots para jogar neste formato.');
    return;
  }
  if (!window.arenaOnlineRooms?.quickMatch) {
    showToast('Não foi possível carregar o matchmaking online. Atualize a página e tente novamente.');
    return;
  }

  queueSeconds = 0;
  $('queue-mode-label').textContent = '1x1 · PROCURANDO JOGADORES';
  $('queue-status').classList.remove('hidden');
  $('btn-find-match').disabled = true;
  $('queue-timer').textContent = '0s';

  let finished = false;
  // Um único relógio: o matchmaking fornece o tempo decorrido.
  // Evita dois timers concorrentes atualizando o mesmo contador.
  if (queueInterval) {
    clearInterval(queueInterval);
    queueInterval = null;
  }

  const finishQueue = () => {
    if (queueInterval) clearInterval(queueInterval);
    queueInterval = null;
    $('queue-status').classList.add('hidden');
    $('btn-find-match').disabled = false;
  };

  window.__arenaCancelQueue = () => {
    if (finished) return;
    finished = true;
    window.arenaOnlineRooms?.cancelQuickMatch?.();
    finishQueue();
  };

  window.arenaOnlineRooms.quickMatch({
    mode: '1v1', matchType, balanceMode, mapType: chosenMap,
    onTick: seconds => {
      if (finished) return;
      queueSeconds = Math.max(queueSeconds, Number(seconds) || 0);
      $('queue-timer').textContent = `${queueSeconds}s`;
    }
  }).then(found => {
    if (finished) return;
    finished = true;
    finishQueue();
    if (found && window.arenaGame?.isOnline?.()) return;
    showToast(matchType === 'ranked'
      ? 'Nenhum jogador encontrado agora. Tente novamente mais tarde; Ranked não usa bots.'
      : 'Nenhum jogador encontrado. Você pode selecionar Jogar contra bots para começar imediatamente.');
  }).catch(error => {
    if (finished) return;
    finished = true;
    finishQueue();
    console.warn('[Arena Wars] Matchmaking online:', error);
    showToast('Falha ao procurar jogadores: ' + error.message);
  });
}
$('btn-find-match').onclick = triggerMatchmaking;
$('btn-cancel-queue').onclick = () => {
  if (window.__arenaCancelQueue) window.__arenaCancelQueue();
  else {
    clearInterval(queueInterval);
    queueInterval = null;
    $('queue-status').classList.add('hidden');
    $('btn-find-match').disabled = false;
  }
};

$('btn-create-room').onclick = () => {
  sfx.play('click');
  const name = $('create-room-name').value.trim() || 'Sala Cartoon';
  const password = ($('create-room-pass') && $('create-room-pass').value.trim()) || '';
  const mode = $('create-room-mode').value;
  const matchType = ($('create-room-type') && $('create-room-type').value) || 'normal';
  const balanceMode = ($('create-room-balance') && $('create-room-balance').value) || 'standard';
  const mapType = $('create-room-map').value;
  const difficulty = $('create-room-diff').value;
  createLobbyRoom({ name, password, mode, matchType, balanceMode, mapType, difficulty });
};

$('btn-join-code').onclick = () => {
  const raw = $('join-room-code').value.trim().toUpperCase();
  const typedPass = ($('join-room-pass') && $('join-room-pass').value.trim()) || '';
  joinRoomByCode(raw, typedPass);
};

async function returnToLobby() {
  if (typeof closeAwHudEditor === 'function') closeAwHudEditor(false);
  const wasOnline = !!onlineMatch;
  if (wasOnline) {
    onlineMatch = null;
    if (window.arenaOnlineRooms?.resetAfterMatch) {
      await window.arenaOnlineRooms.resetAfterMatch();
    } else {
      await window.arenaBattleSync?.disconnect().catch(() => {});
    }
  }
  inArena = false;
  document.body.classList.remove('in-match-fullscreen');
  $('end-modal').classList.add('hidden');
  $('arena-view').classList.add('hidden');
  $('lobby-view').classList.remove('hidden');
  $('btn-to-lobby').classList.add('hidden');
  refreshLobbyUI();
}
$('btn-to-lobby').onclick = returnToLobby;
$('btn-arena-exit')?.addEventListener('click', returnToLobby);

const arenaSettingsButton = $('btn-arena-settings');
const arenaSettingsMenu = $('arena-settings-menu');
arenaSettingsButton?.addEventListener('click', () => {
  sfx.play('click');
  const opening = arenaSettingsMenu?.classList.contains('hidden');
  arenaSettingsMenu?.classList.toggle('hidden', !opening);
  arenaSettingsButton.setAttribute('aria-expanded', String(!!opening));
});
$('btn-arena-menu-hud')?.addEventListener('click', () => {
  sfx.play('click');
  arenaSettingsMenu?.classList.add('hidden');
  arenaSettingsButton?.setAttribute('aria-expanded', 'false');
  openAwHudEditor();
});
$('btn-arena-menu-fullscreen')?.addEventListener('click', async () => {
  sfx.play('click');
  arenaSettingsMenu?.classList.add('hidden');
  arenaSettingsButton?.setAttribute('aria-expanded', 'false');
  if (document.fullscreenElement || document.webkitFullscreenElement) exitFullscreenIfNeeded();
  else await handleMobileFullscreenRequest();
});
$('btn-arena-menu-exit')?.addEventListener('click', () => {
  sfx.play('click');
  arenaSettingsMenu?.classList.add('hidden');
  arenaSettingsButton?.setAttribute('aria-expanded', 'false');
  returnToLobby();
});
document.addEventListener('pointerdown', e => {
  if (!arenaSettingsMenu || arenaSettingsMenu.classList.contains('hidden')) return;
  if (!e.target.closest('.arena-settings')) {
    arenaSettingsMenu.classList.add('hidden');
    arenaSettingsButton?.setAttribute('aria-expanded', 'false');
  }
});

// ================= MOTOR DA ARENA GIGANTE (2300x820) + OBSTÁCULOS INDESTRUTÍVEIS + ARMADILHAS + POÇÕES =================
let inArena = false;
let matchConfig = { roomName: 'ARENA', mode: '1v1', mapType: 'classic', difficulty: 'normal', mainEnemyName: 'Oponente' };
let activeMapTheme = MAPS_INFO.classic;

// Câmera ampla com zoom reduzido (0.76x) para enxergar mais espaço do mapa grande
let camX = 0;
let camY = 0;
let viewZoom = 0.76;

const keys = {};
let mouse = { x: 700, y: 300 }; // Em coordenadas do mundo!
let dragging = false;
let dragAim = { angle: 0.6, power: 58 };

let combatants = [];
// O personagem local não deve depender da posição do combatente na lista.
let localCombatantId = 'human_p1';
let onlineMatch = null;
let onlineRemoteInput = { move: 0, aimAngle: 0.55, power: 58, fire: false };
let onlinePendingActions = { jump: false, dash: false, shootOnce: false, skillSlot: null };
let onlineLastInputAt = 0;
let onlineLastRemoteInputAt = 0;
let onlineLastStateAt = 0;
let onlineStateSendInFlight = false;
let onlineStateSendQueued = null;
let onlineRevision = 0;
// O visitante mantém somente o pacote mais recente e o aplica no loop de animação.
// Isso evita alterar personagens/projéteis no meio de um frame e descarta estados atrasados.
let onlinePendingState = null;
let onlineLastAppliedRevision = 0;
let onlineLastTerrainEventId = 0;
let onlineLastVisualEventId = 0;
function getLocalCombatant() {
  return combatants.find(c => c.id === localCombatantId) || combatants.find(c => c.isHuman) || combatants[0] || null;
}
function setLocalCombatantId(id) {
  if (id && combatants.some(c => c.id === id)) localCombatantId = id;
  return getLocalCombatant();
}
let projectiles = [];
let particles = [];
let shockwaves = [];
let floatingTexts = [];
let afterimages = [];
let confetti = [];
let mapTraps = []; // Armadilhas e trampolins no mapa!
let potionCooldowns = { p_heal_s: 0, p_heal_m: 0, p_heal_g: 0, p_atk: 0, p_spd: 0 };

let toastTimer = null;
let hitstop = 0;
let totalDamageDealt = 0;

// Terreno: 0 = vazio, 1 = topo, 2 = meio, 3 = fundo, 9 = ROCHA/AÇO INDESTRUTÍVEL!
let terrain;
let terrainCanvas = document.createElement('canvas');
terrainCanvas.width = WORLD_W;
terrainCanvas.height = WORLD_H;
let terrainCtx = terrainCanvas.getContext('2d');
let terrainDirty = true;
let initialTerrainPixels = 1;
let currentTerrainPixels = 1;

let gameOver = false;
let shake = 0;
let flashAlpha = 0;
let wind = 0;
let windTimer = 0;

const DASH_COOLDOWN = 1500;
const DASH_DURATION = 165;
const WEAPON_RELOAD_MS = 500;

function createCombatant({ id, name, team, isHuman, isRemoteHuman = false, classId, spawnX, stats, equipped, buildObj }) {
  const cls = CLASSES[classId];
  const pool = ALL_CLASS_SKILLS[classId];
  const activeBar = (buildObj.actives || []).filter(Boolean).map(sid => {
    const sk = pool.find(s => s.id === sid);
    return sk ? { ...sk, maxCdMs: sk.cd * 1000, cdRemaining: 0 } : null;
  }).filter(Boolean);

  return {
    id,
    name,
    team,
    isHuman,
    isRemoteHuman: !!isRemoteHuman,
    classId,
    className: cls.name,
    stats,
    equipped,
    activeBar,
    passive: pool.find(s => s.id === buildObj.passive) || null,
    x: spawnX,
    y: GROUND - 140,
    vx: 0,
    vy: 0,
    w: 36,
    h: 50,
    hp: Math.round(stats.hp),
    ghostHp: Math.round(stats.hp),
    maxHp: Math.round(stats.hp),
    matchStats: { kills: 0, deaths: 0, assists: 0, damageDealt: 0, damageReceived: 0, damageContributors: {} },
    color: cls.color,
    facing: team === 0 ? 1 : -1,
    aimAngle: team === 0 ? 0.55 : Math.PI - 0.55,
    onGround: false,
    wasOnGround: false,
    coyoteTime: 0,
    jumpsLeft: 2,
    slopeAngle: 0,
    lastShotTime: -5000,
    shotCdMs: classId === 'mage' ? 1500 : 0,
    magicCastUntil: 0,
    ammo: 5,
    reloadTimer: 0,
    dashTime: 0,
    dashCooldown: 0,
    dashMaxCd: DASH_COOLDOWN,
    invuln: 0,
    walkAnim: Math.random() * 5,
    idleAnim: Math.random() * 6,
    squashX: 1,
    squashY: 1,
    recoil: 0,
    hurtFlash: 0,
    tilt: 0,
    combo: 0,
    guaranteedCrit: false,
    damageMult: 1.0,
    bonusRadius: 0,
    shieldTimer: 0,
    atkPotionTimer: 0,
    spdPotionTimer: 0,
    trapHitCooldown: 0,
    aiTimer: 0.55 + Math.random() * 0.65,
    aimPower: 78,
    lastMeleeAt: 0,
    meleeTimer: 0,
    aiSkillTimer: 3.5 + Math.random() * 2.5,
    aiMoveDir: 0,
    aiMoveTimer: 0
  };
}

function startMatch(cfg) {
  matchConfig = cfg;
  localCombatantId = cfg.localCombatantId || 'human_p1';
  inArena = true;
  totalDamageDealt = 0;
  activeMapTheme = MAPS_INFO[cfg.mapType] || MAPS_INFO.classic;
  potionCooldowns = { p_heal_s: 0, p_heal_m: 0, p_heal_g: 0, p_atk: 0, p_spd: 0 };

  document.body.classList.add('in-match-fullscreen');
  requestLandscapeFullscreen();

  $('end-modal').classList.add('hidden');
  $('lobby-view').classList.add('hidden');
  $('arena-view').classList.remove('hidden');
  $('btn-to-lobby').classList.remove('hidden');

  const isBalanced = cfg.balanceMode === 'balanced';
  const statOpts = { balancedMode: isBalanced };
  const teamSize = parseInt(cfg.mode[0], 10) || 1;
  combatants = [];

  const p1ClassId = cfg.isOnline && CLASSES[cfg.hostClassId] ? cfg.hostClassId : playerState.selectedClass;
  const p1Build = playerState.builds[p1ClassId] || playerState.builds[playerState.selectedClass];
  const p1Equipped = p1ClassId === 'assassin'
    ? { ...playerState.equipped, weapon: 'w_class_assassin' }
    : { ...playerState.equipped };
  const p1Stats = computeCombatStats(p1ClassId, p1Equipped, playerState.attrAlloc, p1Build.passive, playerState.accountLevel, statOpts);
  combatants.push(createCombatant({
    id: 'human_p1',
    name: `VOCÊ (${CLASSES[p1ClassId].name})`,
    team: 0,
    isHuman: true,
    classId: p1ClassId,
    spawnX: 180,
    stats: p1Stats,
    equipped: p1Equipped,
    buildObj: p1Build
  }));

  const classKeys = Object.keys(CLASSES);
  const isHard = cfg.difficulty === 'hard';
  const diffMult = isHard ? 1.18 : 0.90;
  const weaponsPool = ITEMS.filter(x => x.slot === 'weapon');
  const armorsPool = ITEMS.filter(x => x.slot === 'armor');
  const relicsPool = ITEMS.filter(x => x.slot === 'relic');
  const tierCap = Math.min(weaponsPool.length - 1, Math.floor((playerState.accountLevel - 1) / 3) + (isHard ? 1 : 0));

  function makeBotAlloc(scaleFactor) {
    const botPts = Math.max(3, Math.round(totalAttrPointsEarned() * scaleFactor));
    const baseShare = Math.floor(botPts / 5);
    const rem = botPts % 5;
    return {
      atk: baseShare + (rem > 0 ? 1 : 0),
      def: baseShare + (rem > 1 ? 1 : 0),
      fireRate: baseShare + (rem > 2 ? 1 : 0),
      moveSpeed: baseShare + (rem > 3 ? 1 : 0),
      crit: baseShare
    };
  }

  const rosterAllies = Array.isArray(cfg.roster) ? cfg.roster.filter(p => p.team === 0 && !p.isYou) : [];
  const rosterEnemies = Array.isArray(cfg.roster) ? cfg.roster.filter(p => p.team === 1) : [];

  for (let i = 1; i < teamSize; i++) {
    const rAlly = rosterAllies[i - 1];
    const allyClass = (rAlly && rAlly.classId) || classKeys[(i + 1) % classKeys.length];
    const allyEquip = isBalanced ? { ...playerState.equipped } : {
      weapon: weaponsPool[Math.min(tierCap, i % weaponsPool.length)].id,
      armor: armorsPool[Math.min(armorsPool.length - 1, i % armorsPool.length)].id,
      relic: relicsPool[Math.min(relicsPool.length - 1, i % relicsPool.length)].id
    };
    if (allyClass === 'assassin') allyEquip.weapon = 'w_class_assassin';
    const allyStats = computeCombatStats(allyClass, allyEquip, makeBotAlloc(0.75), null, playerState.accountLevel, statOpts);
    combatants.push(createCombatant({
      id: `ally_${i}`,
      name: (rAlly && rAlly.name) || `Aliado_${i}`,
      team: 0,
      isHuman: false,
      classId: allyClass,
      spawnX: 180 + i * 95,
      stats: allyStats,
      equipped: allyEquip,
      buildObj: { actives: [`${allyClass}_s1`, `${allyClass}_s2`], passive: null }
    }));
  }

  for (let j = 0; j < teamSize; j++) {
    const rEnemy = rosterEnemies[j];
    const enemyClass = (rEnemy && rEnemy.classId) || classKeys[(j + 2) % classKeys.length];
    const enemyEquip = isBalanced ? { ...playerState.equipped } : {
      weapon: weaponsPool[Math.min(tierCap, (j + 1) % weaponsPool.length)].id,
      armor: armorsPool[Math.min(armorsPool.length - 1, (j + 1) % armorsPool.length)].id,
      relic: relicsPool[Math.min(relicsPool.length - 1, (j + 1) % relicsPool.length)].id
    };
    if (enemyClass === 'assassin') enemyEquip.weapon = 'w_class_assassin';
    const botScale = isHard ? 0.92 : 0.72;
    const enemyStats = computeCombatStats(enemyClass, enemyEquip, makeBotAlloc(botScale), null, playerState.accountLevel, statOpts);
    if (!isBalanced) {
      enemyStats.hp = Math.round(enemyStats.hp * diffMult);
      enemyStats.atk = Math.round(enemyStats.atk * diffMult);
      enemyStats.def = Math.round(enemyStats.def * diffMult);
    }

    combatants.push(createCombatant({
      id: `enemy_${j}`,
      name: (rEnemy && rEnemy.name) || (j === 0 ? (cfg.mainEnemyName || 'Rival_1') : BOT_NAMES[(j + 3) % BOT_NAMES.length]),
      team: 1,
      isHuman: !!(cfg.isOnline && j === 0),
      isRemoteHuman: !!(cfg.isOnline && j === 0),
      classId: enemyClass,
      spawnX: WORLD_W - 180 - j * 95,
      stats: enemyStats,
      equipped: enemyEquip,
      buildObj: { actives: ALL_CLASS_SKILLS[enemyClass].filter(skill => skill.type === 'active').slice(0, 5).map(skill => skill.id), passive: null }
    }));
  }

  const cls1 = CLASSES[p1ClassId];
  $('p1-name').textContent = `AZUL · ${cls1.name.toUpperCase()} (${cfg.mode})`;
  $('p2-name').textContent = `VERMELHO (${cfg.mode})`;
  $('p1-avatar').innerHTML = renderItemIcon(cls1.icon, '🗡️');
  $('room-title-badge').textContent = `⚡ ${cfg.roomName}`;

  renderArenaHotbar();

  projectiles = [];
  particles = [];
  shockwaves = [];
  floatingTexts = [];
  afterimages = [];
  confetti = [];
  gameOver = false;
  makeTerrain(cfg.mapType);
  viewZoom = 0.76;
  const viewW = W / viewZoom;
  const viewH = H / viewZoom;
  camX = 0;
  camY = Math.max(0, Math.min(WORLD_H - viewH, GROUND - viewH * 0.62));
  changeWind();
  sfx.play('skill');
  const modeExtra = `${cfg.matchType === 'ranked' ? ' · 🏆 RANKED' : ''}${isBalanced ? ' · ⚖️ EQUILIBRADO' : ''}`;
  showToast(`⚔️ ${cfg.mode.toUpperCase()}${modeExtra} em ${activeMapTheme.name}!`);
}

function renderArenaHotbar() {
  const me = getLocalCombatant();
  const pool = ALL_CLASS_SKILLS[me.classId];
  const build = onlineMatch ? { actives: me.activeBar.map(skill => skill.id) } : playerState.builds[me.classId];
  const orbContainer = $('arena-skill-orbs');

  // Cada habilidade ativa vira um botão circular independente ao redor do botão de tiro.
  if (orbContainer) {
    orbContainer.innerHTML = build.actives.slice(0, 5).map((sid, i) => {
      const sk = pool.find(s => s.id === sid);
      if (!sk) return '';
      return `<button type="button" class="aw-skill-orb aw-hud-item" id="aw-skill-orb-${i}" data-hud-key="skill${i}" data-cast-slot="${i}" title="${sk.name} (${sk.cd}s): ${sk.desc}" aria-label="Usar habilidade ${i+1}: ${sk.name}">
        <span class="aw-skill-orb-icon">${renderItemIcon(sk.icon, '⚡')}</span>
        <small>${i+1}</small><div class="hb-cd-mask hidden" id="hb-mask-${i}">0.0s</div>
      </button>`;
    }).join('');

    orbContainer.querySelectorAll('[data-cast-slot]').forEach(el => {
      const slotIdx = Number(el.dataset.castSlot);
      const sk = getLocalCombatant().activeBar[slotIdx];
      el.onmouseenter = () => {
        if (sk && window.matchMedia('(hover: hover)').matches) showSkillPopover(el, sk, { context: 'arena', slotIdx, unlocked: true });
      };
      el.onmouseleave = () => { if (window.matchMedia('(hover: hover)').matches) hideSkillPopover(); };
      el.onclick = e => {
        if (awEditorActive) return;
        e.preventDefault();
        e.stopPropagation();
        hideSkillPopover();
        const meNow = getLocalCombatant();
        const localSkill = meNow?.activeBar?.[slotIdx];
        if (!localSkill) return;
        if (localSkill.cdRemaining > 0) {
          showToast(`⏱️ ${localSkill.name} em recarga (${(localSkill.cdRemaining / 1000).toFixed(1)}s)!`);
          return;
        }
        if (onlineMatch) {
          // Envia a ação ao servidor e inicia o indicador local imediatamente.
          localSkill.cdRemaining = localSkill.maxCdMs || localSkill.cd * 1000;
          onlinePendingActions.skillSlot = slotIdx;
        } else {
          castSkillSlot(meNow, slotIdx);
        }
      };
      bindAwHudDrag(el, `skill${slotIdx}`);
    });
  }

  // A barra menor fica reservada à passiva e às duas poções.
  let html = `
    <div class="hb-slot passive" title="${me.passive ? `${me.passive.name}: ${me.passive.desc}` : 'Sem passiva equipada'}">
      <span class="hb-key">P</span>
      <span class="hb-icon">${me.passive ? renderItemIcon(me.passive.icon, '🧬') : '🔒'}</span>
    </div>
  `;

  const pKeys = ['Q', 'E'];
  [0, 1].forEach(pIdx => {
    const pid = playerState.equippedPotions[pIdx];
    const pot = ITEMS.find(i => i.id === pid);
    const qty = pot ? (playerState.potionsCount[pot.id] || 0) : 0;
    if (!pot) {
      html += `<div class="hb-slot potion-slot" style="opacity:.35;cursor:default"><span class="hb-key">${pKeys[pIdx]}</span><span class="hb-icon">🧪</span></div>`;
    } else {
      html += `
        <div class="hb-slot potion-slot" data-use-potion="${pIdx}" title="${pot.name}: ${pot.desc}">
          <span class="hb-key">${pKeys[pIdx]}</span>
          <span class="hb-icon">${renderItemIcon(pot.icon, '🧪')}</span>
          <span class="hb-qty" id="pot-qty-${pIdx}">x${qty}</span>
          <div class="hb-cd-mask hidden" id="pot-mask-${pIdx}">0s</div>
        </div>`;
    }
  });
  $('arena-hotbar').innerHTML = html;
  $('arena-hotbar').querySelectorAll('[data-use-potion]').forEach(el => {
    el.onclick = () => usePotionSlot(+el.dataset.usePotion);
  });

  applyAwHudVisuals();
}

function usePotionSlot(slotIdx) {
  if (gameOver || !inArena) return;
  if (onlineMatch) { showToast('Poções online serão sincronizadas na próxima atualização.'); return; }
  const me = getLocalCombatant();
  if (!me || me.hp <= 0) return;

  const pid = playerState.equippedPotions[slotIdx];
  if (!pid) return;
  const pot = ITEMS.find(i => i.id === pid);
  if (!pot) return;

  const qty = playerState.potionsCount[pid] || 0;
  if (qty <= 0) {
    showToast(`❌ Você não tem mais ${pot.name}!`);
    return;
  }
  if ((potionCooldowns[pid] || 0) > 0) {
    showToast(`⏱️ ${pot.name} em recarga (${Math.ceil(potionCooldowns[pid] / 1000)}s)!`);
    return;
  }

  playerState.potionsCount[pid] = qty - 1;
  potionCooldowns[pid] = pot.cdSec * 1000;
  saveState();

  const qtyEl = $(`pot-qty-${slotIdx}`);
  if (qtyEl) qtyEl.textContent = `x${playerState.potionsCount[pid]}`;

  if (pot.potionKind === 'heal') {
    const healAmt = Math.round(me.maxHp * pot.healPct);
    me.hp = Math.min(me.maxHp, me.hp + healAmt);
    sfx.play('heal');
    spawnFloatingText(me.x, me.y - 42, `${pot.icon} +${healAmt} HP (${Math.round(pot.healPct * 100)}%)!`, '#51cf66');
    showToast(`${pot.icon} ${pot.name} usada! +${healAmt} HP`);
  } else if (pot.potionKind === 'atk') {
    me.atkPotionTimer = pot.durSec;
    sfx.play('skill');
    spawnFloatingText(me.x, me.y - 42, `🔥 +35% ATAQUE (${pot.durSec}s)!`, '#ff8787');
    showToast(`🔥 Poção de Ataque ativa por ${pot.durSec}s!`);
  } else if (pot.potionKind === 'atk_speed') {
    me.spdPotionTimer = pot.durSec;
    sfx.play('skill');
    spawnFloatingText(me.x, me.y - 42, `⚡ +VEL. ATAQUE (${pot.durSec}s)!`, '#4ce8ff');
    showToast(`⚡ Poção de Vel. Ataque ativa por ${pot.durSec}s!`);
  }
  shockwaves.push({ x: me.x, y: me.y, r: 8, maxR: 54, alpha: 0.95, color: '#51cf66', lineWidth: 4 });
}

function showToast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
}

const MAP_BG_CACHE = {};
function getMapBgImage(src) {
  if (!src) return null;
  if (!MAP_BG_CACHE[src]) {
    const img = new Image();
    img.src = src;
    MAP_BG_CACHE[src] = img;
  }
  const img = MAP_BG_CACHE[src];
  return (img.complete && img.naturalWidth > 0) ? img : null;
}

// ================= GERAÇÃO DE MAPAS GIGANTES COM PLATAFORMAS, OBJETOS INDESTRUTÍVEIS E ARMADILHAS =================
function fillRectTerrain(x1, y1, x2, y2, mat) {
  const sx = Math.max(0, Math.floor(x1));
  const ex = Math.min(WORLD_W, Math.ceil(x2));
  const sy = Math.max(0, Math.floor(y1));
  const ey = Math.min(WORLD_H, Math.ceil(y2));
  for (let y = sy; y < ey; y++) {
    for (let x = sx; x < ex; x++) {
      const idx = y * WORLD_W + x;
      if (terrain[idx] === 0 && mat !== 9) initialTerrainPixels++;
      terrain[idx] = mat;
    }
  }
}

function makeTerrain(mapType = 'classic') {
  terrain = new Uint8Array(WORLD_W * WORLD_H);
  initialTerrainPixels = 0;
  mapTraps = [];

  // Cada mapa tem perfil de terreno, plataformas, obstáculos indestrutíveis e armadilhas únicos
  for (let x = 0; x < WORLD_W; x++) {
    let top = GROUND;

    if (mapType === 'classic') {
      top = Math.round(GROUND + Math.sin(x * 0.007) * 28 + Math.cos(x * 0.019) * 10);
    } else if (mapType === 'canyon') {
      // Vale profundo no meio com paredes íngremes nas bordas internas
      const valley = Math.exp(-Math.pow((x - 1150) / 480, 2)) * 95;
      top = Math.round(GROUND - 35 + valley + Math.sin(x * 0.015) * 14);
    } else if (mapType === 'islands') {
      // Arquipélago com abismos profundos entre 4 ilhas principais
      const inGap = (x > 470 && x < 720) || (x > 1010 && x < 1290) || (x > 1580 && x < 1830);
      if (inGap) {
        top = WORLD_H + 50;
      } else {
        top = Math.round(GROUND + Math.sin(x * 0.012) * 24);
      }
    } else if (mapType === 'volcano') {
      // Caldeira vulcânica rebaixada no centro com bordas altas de basalto
      const rim = Math.exp(-Math.pow((x - 520) / 230, 2)) * 85 + Math.exp(-Math.pow((x - 1780) / 230, 2)) * 85;
      top = Math.round(GROUND + 25 - rim + Math.sin(x * 0.025) * 12);
    } else if (mapType === 'glacier') {
      // Degraus e rampas de gelo com picos
      const step = Math.sin(x * 0.0055) * 65 + Math.abs(Math.sin(x * 0.014)) * -32;
      top = Math.round(GROUND + step);
    } else if (mapType === 'citadel') {
      // Piso inferior com degraus laterais elevados e pátio central rebaixado.
      if (x < 430 || x > WORLD_W - 430) {
        top = GROUND - 26;
      } else if (x < 570) {
        const t = (x - 430) / 140;
        top = Math.round((GROUND - 26) + t * 44);
      } else if (x > WORLD_W - 570) {
        const t = (WORLD_W - 430 - x) / 140;
        top = Math.round((GROUND - 26) + t * 44);
      } else {
        top = GROUND + 18;
      }
    } else if (mapType === 'ruins') {
      // Terraços escalonados de templo antigo
      const terrace = Math.floor(x / 287);
      const terraceOffset = (terrace % 2 === 0 ? -36 : 24) + Math.sin(x * 0.02) * 8;
      top = Math.round(GROUND + terraceOffset);
    }

    for (let y = Math.max(0, top); y < WORLD_H; y++) {
      const depth = y - top;
      terrain[y * WORLD_W + x] = depth < 8 ? 1 : depth < 65 ? 2 : 3;
      initialTerrainPixels++;
    }
  }

  if (mapType === 'classic') {
    // Ponte suspensa e mirantes laterais
    [[360, 620, 470, 24], [960, 1340, 405, 28], [1680, 1940, 470, 24], [740, 910, 310, 20], [1390, 1560, 310, 20]]
      .forEach(([x1, x2, y, h]) => { fillRectTerrain(x1, y, x2, y + 6, 1); fillRectTerrain(x1, y + 6, x2, y + h, 2); });
    // Blocos indestrutíveis: colunas de cobertura no centro
    fillRectTerrain(810, 250, 842, 310, 9);
    fillRectTerrain(1458, 250, 1490, 310, 9);
    fillRectTerrain(1128, 340, 1172, 405, 9);
    mapTraps = [
      { type: 'spring', x: 650,  y: GROUND - 16, w: 56, h: 16, bounceVy: -740, label: '🔼 MOLA' },
      { type: 'spikes', x: 1090, y: GROUND - 12, w: 120, h: 16, dmg: 26, label: '⚠️ ESPINHOS' },
      { type: 'spring', x: 1590, y: GROUND - 16, w: 56, h: 16, bounceVy: -740, label: '🔼 MOLA' }
    ];
  } else if (mapType === 'canyon') {
    // Passarelas suspensas sobre o desfiladeiro
    [[480, 760, 430, 22], [990, 1310, 485, 24], [1540, 1820, 430, 22]]
      .forEach(([x1, x2, y, h]) => { fillRectTerrain(x1, y, x2, y + 6, 1); fillRectTerrain(x1, y + 6, x2, y + h, 2); });
    // Paredões de arenito indestrutível formando tuneis/bunkers
    fillRectTerrain(600, 320, 636, 430, 9);
    fillRectTerrain(1664, 320, 1700, 430, 9);
    fillRectTerrain(1130, 520, 1170, GROUND + 95, 9);
    mapTraps = [
      { type: 'spikes', x: 850,  y: GROUND + 35, w: 110, h: 16, dmg: 28, label: '⚠️ ESPINHOS' },
      { type: 'spring', x: 1122, y: GROUND + 65, w: 56,  h: 16, bounceVy: -780, label: '🔼 MOLA' },
      { type: 'spikes', x: 1340, y: GROUND + 35, w: 110, h: 16, dmg: 28, label: '⚠️ ESPINHOS' }
    ];
  } else if (mapType === 'islands') {
    // Ilhas flutuantes superiores para travessia aérea
    [[330, 560, 420, 24], [760, 970, 350, 24], [1330, 1540, 350, 24], [1740, 1970, 420, 24], [1030, 1270, 265, 22]]
      .forEach(([x1, x2, y, h]) => { fillRectTerrain(x1, y, x2, y + 6, 1); fillRectTerrain(x1, y + 6, x2, y + h, 2); });
    // Monólitos indestrutíveis nas ilhas
    fillRectTerrain(845, 265, 880, 350, 9);
    fillRectTerrain(1420, 265, 1455, 350, 9);
    mapTraps = [
      { type: 'spring', x: 410,  y: GROUND - 26, w: 54, h: 16, bounceVy: -760, label: '🔼 MOLA' },
      { type: 'spring', x: 1835, y: GROUND - 26, w: 54, h: 16, bounceVy: -760, label: '🔼 MOLA' }
    ];
  } else if (mapType === 'volcano') {
    // Plataformas de escória sobre o núcleo vulcânico
    [[440, 720, 440, 24], [980, 1320, 380, 26], [1580, 1860, 440, 24]]
      .forEach(([x1, x2, y, h]) => { fillRectTerrain(x1, y, x2, y + 6, 1); fillRectTerrain(x1, y + 6, x2, y + h, 2); });
    // Bigornas/pilares de obsidiana indestrutível
    fillRectTerrain(760, GROUND - 125, 798, GROUND + 25, 9);
    fillRectTerrain(1502, GROUND - 125, 1540, GROUND + 25, 9);
    fillRectTerrain(1132, 290, 1168, 380, 9);
    mapTraps = [
      { type: 'lava',   x: 860,  y: GROUND + 12, w: 110, h: 16, dmg: 34, label: '🔥 LAVA' },
      { type: 'lava',   x: 1095, y: GROUND + 18, w: 110, h: 16, dmg: 36, label: '🔥 LAVA' },
      { type: 'lava',   x: 1330, y: GROUND + 12, w: 110, h: 16, dmg: 34, label: '🔥 LAVA' },
      { type: 'spring', x: 640,  y: GROUND - 55, w: 54,  h: 16, bounceVy: -750, label: '🔼 MOLA' }
    ];
  } else if (mapType === 'glacier') {
    // Prateleiras de gelo escalonadas
    [[380, 650, 410, 22], [790, 1060, 320, 22], [1240, 1510, 320, 22], [1650, 1920, 410, 22]]
      .forEach(([x1, x2, y, h]) => { fillRectTerrain(x1, y, x2, y + 6, 1); fillRectTerrain(x1, y + 6, x2, y + h, 2); });
    // Fortalezas de gelo indestrutível
    fillRectTerrain(1125, 360, 1175, 460, 9);
    fillRectTerrain(510, 320, 540, 410, 9);
    fillRectTerrain(1760, 320, 1790, 410, 9);
    mapTraps = [
      { type: 'spring', x: 910,  y: GROUND - 35, w: 54, h: 16, bounceVy: -730, label: '🔼 MOLA' },
      { type: 'spikes', x: 1120, y: GROUND - 20, w: 85, h: 16, dmg: 25, label: '⚠️ ESPINHOS' },
      { type: 'spring', x: 1340, y: GROUND - 35, w: 54, h: 16, bounceVy: -730, label: '🔼 MOLA' }
    ];
  } else if (mapType === 'citadel') {
    // Plataformas industriais em sete pontos, com vãos verticais maiores para saltos mais confortáveis.
    [
      [160, 500, 285, 22],
      [1800, 2140, 285, 22],
      [560, 950, 415, 24],
      [1350, 1740, 415, 24],
      [180, 650, 545, 22],
      [930, 1370, 545, 22],
      [1650, 2120, 545, 22]
    ].forEach(([x1, x2, y, h]) => {
      fillRectTerrain(x1, y, x2, y + 6, 1);
      fillRectTerrain(x1, y + 6, x2, y + h, 2);
    });
  } else {
    // ruins: Arcos e colunas de templo
    [[420, 700, 420, 24], [950, 1350, 360, 26], [1600, 1880, 420, 24]]
      .forEach(([x1, x2, y, h]) => { fillRectTerrain(x1, y, x2, y + 6, 1); fillRectTerrain(x1, y + 6, x2, y + h, 2); });
    // Portais/colunas antigas indestrutíveis
    fillRectTerrain(640, 290, 676, 420, 9);
    fillRectTerrain(1624, 290, 1660, 420, 9);
    fillRectTerrain(1020, 240, 1054, 360, 9);
    fillRectTerrain(1246, 240, 1280, 360, 9);
    mapTraps = [
      { type: 'spikes', x: 780,  y: GROUND - 15, w: 100, h: 16, dmg: 28, label: '⚠️ ESPINHOS' },
      { type: 'spring', x: 1122, y: GROUND - 36, w: 56,  h: 16, bounceVy: -750, label: '🔼 MOLA' },
      { type: 'spikes', x: 1420, y: GROUND - 15, w: 100, h: 16, dmg: 28, label: '⚠️ ESPINHOS' }
    ];
  }

  currentTerrainPixels = initialTerrainPixels;
  terrainDirty = true;
}

function isSolid(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || ix >= WORLD_W || iy >= WORLD_H) return true;
  if (iy < 0) return false;
  return terrain[iy * WORLD_W + ix] !== 0;
}

function findSurfaceY(x, refY, maxStepUp = 16, maxSearchDown = 65) {
  const ix = Math.max(0, Math.min(WORLD_W - 1, Math.floor(x)));
  const startY = Math.max(0, Math.floor(refY - maxStepUp));
  const endY = Math.min(WORLD_H, Math.floor(refY + maxSearchDown));
  for (let y = startY; y < endY; y++) {
    if (terrain[y * WORLD_W + ix] !== 0 && (y === 0 || terrain[(y - 1) * WORLD_W + ix] === 0)) return y;
  }
  return null;
}

function renderTerrainBuffer() {
  const img = terrainCtx.createImageData(WORLD_W, WORLD_H);
  const d = img.data;
  let count = 0;
  const [r1, g1, b1] = activeMapTheme.top;
  const [r2, g2, b2] = activeMapTheme.mid;
  const [r3, g3, b3] = activeMapTheme.deep;

  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const idx = y * WORLD_W + x;
      const mat = terrain[idx];
      if (mat === 0) continue;
      if (mat !== 9) count++;

      const p = idx * 4;
      const exposedTop = y === 0 || terrain[(y - 1) * WORLD_W + x] === 0;
      const grain = ((x * 29 + y * 13) & 7) - 4;

      if (mat === 9) {
        // Material INDESTRUTÍVEL (Aço rúnico metálico com listras)
        const stripe = ((x + y) % 16 < 4) ? 28 : 0;
        d[p] = 75 + stripe;
        d[p + 1] = 88 + stripe;
        d[p + 2] = 112 + stripe;
      } else if (exposedTop) {
        d[p] = 18; d[p + 1] = 28; d[p + 2] = 36;
      } else if (mat === 1) {
        d[p] = r1 + grain; d[p + 1] = g1 + grain; d[p + 2] = b1 + grain;
      } else if (mat === 2) {
        d[p] = r2 + grain; d[p + 1] = g2 + grain; d[p + 2] = b2 + grain;
      } else {
        d[p] = r3 + grain; d[p + 1] = g3 + grain; d[p + 2] = b3 + grain;
      }
      d[p + 3] = 255;
    }
  }
  terrainCtx.putImageData(img, 0, 0);
  currentTerrainPixels = count;
  terrainDirty = false;
}

function carveCrater(x, y, radius) {
  const minX = Math.max(0, Math.floor(x - radius - 4));
  const maxX = Math.min(WORLD_W - 1, Math.ceil(x + radius + 4));
  const minY = Math.max(0, Math.floor(y - radius - 4));
  const maxY = Math.min(WORLD_H - 1, Math.ceil(y + radius + 4));
  let destroyedCount = 0;
  let hitIndestructible = false;

  for (let yy = minY; yy <= maxY; yy++) {
    for (let xx = minX; xx <= maxX; xx++) {
      const dx = (xx - x) / radius;
      const dy = (yy - y) / radius;
      if (dx * dx + dy * dy <= 1.0) {
        const idx = yy * WORLD_W + xx;
        const mat = terrain[idx];
        if (mat === 9) {
          // Objetos indestrutíveis NÃO são destruídos!
          hitIndestructible = true;
          continue;
        }
        if (mat !== 0) {
          terrain[idx] = 0;
          destroyedCount++;
          if (destroyedCount % 55 === 0 && particles.length < 220) {
            const a = Math.random() * Math.PI * 2;
            const spd = 90 + Math.random() * 200;
            const [r1, g1, b1] = activeMapTheme.top;
            particles.push({
              x: xx, y: yy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 90,
              size: 4 + Math.random() * 3, life: 0.6, maxLife: 0.6,
              color: `rgb(${r1},${g1},${b1})`,
              gravity: 560, bounce: true
            });
          }
        }
      }
    }
  }
  if (hitIndestructible && particles.length < 220) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2;
      particles.push({
        x, y, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180 - 60,
        size: 3, life: 0.35, maxLife: 0.35, color: '#ffd43b', gravity: 300, bounce: false
      });
    }
  }
  terrainDirty = true;
}

function resolveCombatantPhysics(p, dt) {
  const halfW = p.w * 0.5 - 4;
  const halfH = p.h * 0.5;
  const stepX = p.vx * dt;
  const steps = Math.max(1, Math.ceil(Math.abs(stepX) / 3));
  const subDx = stepX / steps;

  for (let s = 0; s < steps; s++) {
    const nextX = Math.max(24, Math.min(WORLD_W - 24, p.x + subDx));
    const footY = p.y + halfH - 2;
    const headY = p.y - halfH + 6;
    const midY = p.y;
    const frontX = nextX + Math.sign(subDx || p.facing) * halfW;

    if (isSolid(frontX, midY) || isSolid(frontX, footY) || isSolid(frontX, headY)) {
      let climbed = false;
      for (let climb = 1; climb <= 15; climb++) {
        if (!isSolid(frontX, footY - climb) && !isSolid(frontX, midY - climb) && !isSolid(frontX, headY - climb)) {
          p.x = nextX; p.y -= climb; climbed = true; break;
        }
      }
      if (!climbed) { p.vx = 0; break; }
    } else {
      p.x = nextX;
    }
  }

  p.wasOnGround = p.onGround;
  const gravity = p.dashTime > 0 ? 240 : 1080;
  p.vy = Math.min(820, p.vy + gravity * dt);
  p.y += p.vy * dt;

  if (p.vy < 0) {
    const topY = p.y - halfH;
    if (isSolid(p.x - halfW + 2, topY) || isSolid(p.x, topY) || isSolid(p.x + halfW - 2, topY)) {
      p.vy = 40; p.y += 3;
    }
  }

  const footY = p.y + halfH;
  const validGrounds = [
    findSurfaceY(p.x - halfW + 2, footY, 12, 16),
    findSurfaceY(p.x, footY, 12, 16),
    findSurfaceY(p.x + halfW - 2, footY, 12, 16)
  ].filter(v => v !== null);

  if (p.vy >= 0 && validGrounds.length > 0) {
    const highestY = Math.min(...validGrounds);
    if (footY >= highestY - 2) {
      if (!p.wasOnGround && p.vy > 140) {
        const impact = Math.min(1, p.vy / 650);
        p.squashX = 1 + impact * 0.34;
        p.squashY = 1 - impact * 0.28;
      }
      p.y = highestY - halfH;
      p.vy = 0;
      p.onGround = true;
      p.coyoteTime = 0.11;
      p.jumpsLeft = 2;
    } else p.onGround = false;
  } else p.onGround = false;

  if (!p.onGround) p.coyoteTime = Math.max(0, p.coyoteTime - dt);

  if (p.onGround) {
    const gL = findSurfaceY(p.x - 12, p.y + halfH, 18, 22);
    const gR = findSurfaceY(p.x + 12, p.y + halfH, 18, 22);
    if (gL !== null && gR !== null) p.slopeAngle += (Math.atan2(gR - gL, 24) - p.slopeAngle) * Math.min(1, dt * 14);
  } else p.slopeAngle *= 0.9;

  // Verifica interação com ARMADILHAS e TRAMPOLINS do mapa
  for (const tr of mapTraps) {
    if (Math.abs(p.x - (tr.x + tr.w / 2)) < tr.w * 0.5 + 12 && Math.abs((p.y + halfH) - tr.y) < 22) {
      if (tr.type === 'spring') {
        p.vy = tr.bounceVy;
        p.onGround = false;
        p.jumpsLeft = 2;
        sfx.play('jump');
        spawnFloatingText(p.x, p.y - 30, '🔼 IMPULSO!', '#4ce8ff');
      } else if (p.trapHitCooldown <= 0 && p.invuln <= 0) {
        p.trapHitCooldown = 1.1;
        p.hp = Math.max(0, p.hp - tr.dmg);
        p.vy = -340;
        p.hurtFlash = 0.8;
        sfx.play('explosion', 0.8);
        spawnFloatingText(p.x, p.y - 35, `-${tr.dmg} HP (${tr.label})`, '#ff6b6b');
      }
    }
  }

  if (p.y > WORLD_H + 60 && p.hp > 0) {
    p.hp = 0;
    spawnFloatingText(p.x, WORLD_H - 50, `${p.name} CAIU!`, '#ff6b6b');
  }
}

function updateCombatant(p, dt) {
  if (p.hp <= 0) return;

  p.idleAnim += dt * 3.8;
  if (p.reloadTimer > 0) {
    p.reloadTimer = Math.max(0, p.reloadTimer - dt * 1000);
    if (p.reloadTimer === 0) p.ammo = 5;
  }
  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt * 1000);
  if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt * 1000);
  if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);
  if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 38);
  if (p.meleeTimer > 0) p.meleeTimer = Math.max(0, p.meleeTimer - dt * 1000);
  if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
  if (p.atkPotionTimer > 0) p.atkPotionTimer = Math.max(0, p.atkPotionTimer - dt);
  if (p.spdPotionTimer > 0) p.spdPotionTimer = Math.max(0, p.spdPotionTimer - dt);
  if (p.trapHitCooldown > 0) p.trapHitCooldown = Math.max(0, p.trapHitCooldown - dt);

  for (const sk of p.activeBar) {
    if (sk.cdRemaining > 0) sk.cdRemaining = Math.max(0, sk.cdRemaining - dt * 1000);
  }

  if (p.stats.hpRegen && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + p.stats.hpRegen * dt);
  }

  p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
  p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);
  if (p.ghostHp > p.hp) p.ghostHp = Math.max(p.hp, p.ghostHp - dt * 42);

  if (p.isHuman) {
    const isLocal = p.id === localCombatantId;
    const remote = onlineMatch?.isHost && p.isRemoteHuman ? onlineRemoteInput : null;
    const keyDir = isLocal ? ((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)) : 0;
    const dir = isLocal
      ? (keyDir !== 0 ? keyDir : (Math.abs(awVirtualMoveX) > 0.12 ? awVirtualMoveX : 0))
      : (remote ? remote.move : 0);
    if (p.dashTime > 0) {
      p.dashTime = Math.max(0, p.dashTime - dt * 1000);
      if (Math.random() < 0.75) afterimages.push({ x: p.x, y: p.y, facing: p.facing, color: p.color, alpha: 0.45, squashX: 1.25, squashY: 0.8 });
    } else if (dir !== 0) {
      p.vx += (dir * p.stats.actualPxSpeed - p.vx) * Math.min(1, dt * 15);
      if (isLocal ? !dragging : true) p.facing = dir;
      p.walkAnim += dt * 12;
    } else {
      p.vx *= Math.pow(0.001, dt);
    }
    if (isLocal) {
      p.aimAngle = dragAim.angle;
      if (dragging) p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
    } else if (remote) {
      p.aimAngle = Number.isFinite(remote.aimAngle) ? remote.aimAngle : p.aimAngle;
      p.aimPower = Number.isFinite(remote.power) ? remote.power : 72;
      p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
    }
  } else {
    updateBotAI(p, dt);
  }

  const targetTilt = p.onGround ? (p.vx / 260) * 0.14 + p.slopeAngle * 0.3 : (p.vy / 650) * 0.14 * p.facing;
  p.tilt += (targetTilt - p.tilt) * Math.min(1, dt * 12);
  resolveCombatantPhysics(p, dt);
}

function updateBotAI(bot, dt) {
  const enemies = combatants.filter(c => c.team !== bot.team && c.hp > 0);
  if (enemies.length === 0) return;

  let target = enemies[0];
  let bestDist = Math.abs(target.x - bot.x);
  for (const e of enemies) {
    const d = Math.abs(e.x - bot.x);
    if (d < bestDist) { bestDist = d; target = e; }
  }

  const dx = target.x - bot.x;
  const dy = target.y - bot.y;
  bot.facing = dx >= 0 ? 1 : -1;

  const dist = Math.abs(dx);
  if (bot.classId === 'assassin') {
    const meleeRange = 88;
    if (dist > meleeRange - 8) bot.aiMoveDir = Math.sign(dx);
    else if (dist < meleeRange * 0.48) bot.aiMoveDir = -Math.sign(dx);
    else bot.aiMoveDir = 0;
    bot.aiMoveTimer = 0.25;
  }
  const idealAngle = dx >= 0
    ? Math.max(0.32, Math.min(1.24, 0.46 + dist / 1600 - dy / 950))
    : Math.PI - Math.max(0.32, Math.min(1.24, 0.46 + dist / 1600 - dy / 950));
  bot.aimAngle += (idealAngle - bot.aimAngle) * Math.min(1, dt * 5);

  bot.aiMoveTimer -= dt;
  if (bot.aiMoveTimer <= 0) {
    bot.aiMoveTimer = 0.75 + Math.random() * 1.1;
    if (dist > 620) bot.aiMoveDir = Math.sign(dx);
    else if (dist < 240) bot.aiMoveDir = -Math.sign(dx);
    else bot.aiMoveDir = (Math.random() - 0.5) * 2;
  }

  if (Math.abs(bot.aiMoveDir) > 0.25) {
    const dir = Math.sign(bot.aiMoveDir);
    bot.vx += (dir * (bot.stats.actualPxSpeed * 0.78) - bot.vx) * Math.min(1, dt * 10);
    bot.walkAnim += dt * 10;
    if (bot.onGround && isSolid(bot.x + dir * 26, bot.y + 8)) { bot.vy = -510; bot.onGround = false; }
  } else {
    bot.vx *= Math.pow(0.002, dt);
  }

  bot.aiSkillTimer -= dt;
  if (bot.aiSkillTimer <= 0) {
    bot.aiSkillTimer = 4.5 + Math.random() * 2.5;
    const readyIdx = bot.activeBar.findIndex(s => s.cdRemaining <= 0);
    if (readyIdx >= 0) castSkillSlot(bot, readyIdx);
  }

  bot.aimPower = Number.isFinite(bot.aimPower) ? bot.aimPower : 78;
  bot.aiTimer = Number.isFinite(bot.aiTimer) ? bot.aiTimer - dt : 0;
  if (bot.aiTimer <= 0) {
    bot.aiTimer = Math.max(0.85, (Number(bot.shotCdMs) || 1100) / 1000) + 0.35 + Math.random() * 0.45;
    bot.ammo = Number.isFinite(bot.ammo) ? bot.ammo : 5;
    bot.reloadTimer = Number.isFinite(bot.reloadTimer) ? bot.reloadTimer : 0;
    if (bot.ammo <= 0 && bot.reloadTimer <= 0) bot.ammo = 5;
    fire(bot);
  }
}

function castSkillSlot(caster, slotIdx) {
  if (gameOver || !caster || caster.hp <= 0) return;

  let sk = null;
  if (caster.id === localCombatantId) {
    const sid = playerState.builds[caster.classId].actives[slotIdx];
    sk = caster.activeBar.find(x => x.id === sid);
  } else {
    sk = caster.activeBar[slotIdx];
  }
  if (!sk) return;

  if (sk.cdRemaining > 0) {
    if (caster.isHuman) showToast(`⏱️ ${sk.name} em recarga (${(sk.cdRemaining / 1000).toFixed(1)}s)!`);
    return;
  }

  sk.cdRemaining = sk.maxCdMs;
  sfx.play('skill');

  if (sk.kind === 'instant_shot') {
    fire(caster, { ignoreWeaponCd: true, dmgScale: sk.mult || 0.85 });
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} ${sk.name.toUpperCase()}!`, '#74c0fc');
  } else if (sk.kind === 'blink_crit') {
    afterimages.push({ x: caster.x, y: caster.y, facing: caster.facing, color: caster.color, alpha: 0.85, squashX: 1.4, squashY: 0.7 });
    caster.x = Math.max(30, Math.min(WORLD_W - 30, caster.x + caster.facing * 155));
    caster.y -= 18;
    caster.invuln = 350;
    caster.guaranteedCrit = true;
    sfx.play('dash');
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} CRÍTICO GARANTIDO!`, '#63e6be');
  } else if (sk.kind === 'buff_shot') {
    caster.damageMult = Math.max(caster.damageMult, sk.mult || 1.45);
    caster.bonusRadius += sk.rad || 25;
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} ${sk.name.toUpperCase()} (${sk.mult}x)!`, '#ffd43b');
  } else if (sk.kind === 'shield') {
    caster.shieldTimer = sk.dur || 3.5;
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} ESCUDO ATIVO!`, '#ffd43b');
  } else if (sk.kind === 'stealth_speed') {
    caster.invuln = 1800;
    caster.vx = caster.facing * caster.stats.actualPxSpeed * 1.8;
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} FURTIVIDADE!`, '#a5d8ff');
  } else if (sk.kind === 'high_jump') {
    caster.vy = -620;
    caster.onGround = false;
    caster.dashCooldown = 0;
    sfx.play('jump');
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} IMPULSO!`, '#4ce8ff');
  } else if (sk.kind === 'heal') {
    const heal = sk.amount || 55;
    caster.hp = Math.min(caster.maxHp, caster.hp + heal);
    sfx.play('heal');
    spawnFloatingText(caster.x, caster.y - 36, `💚 +${heal} HP!`, '#51cf66');
  } else if (sk.kind === 'double_shot') {
    fire(caster, { ignoreWeaponCd: true, angleOffset: -0.04, dmgScale: sk.mult || 0.85 });
    fire(caster, { ignoreWeaponCd: true, angleOffset: 0.04, dmgScale: sk.mult || 0.85 });
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} RAJADA DUPLA!`, '#ffd43b');
  } else if (sk.kind === 'fan_3') {
    [-0.14, 0, 0.14].forEach(off => fire(caster, { ignoreWeaponCd: true, angleOffset: off, dmgScale: sk.mult || 0.6 }));
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} LEQUE TRIPLO!`, '#63e6be');
  } else if (sk.kind === 'fan_5') {
    [-0.22, -0.11, 0, 0.11, 0.22].forEach(off => fire(caster, { ignoreWeaponCd: true, angleOffset: off, dmgScale: sk.mult || 0.5 }));
    spawnFloatingText(caster.x, caster.y - 36, `${sk.icon} TEMPESTADE!`, '#ff8787');
  } else if (sk.kind === 'cdr_burst') {
    caster.dashCooldown = 0;
    caster.activeBar.forEach(other => {
      if (other.id !== sk.id) other.cdRemaining = Math.max(0, other.cdRemaining - 4000);
    });
    spawnFloatingText(caster.x, caster.y - 36, `⚡ RECARGAS REDUZIDAS!`, '#4ce8ff');
  }

  shockwaves.push({ x: caster.x, y: caster.y, r: 6, maxR: 50, alpha: 0.95, color: caster.color, lineWidth: 4 });
}

function performMeleeAttack(shooter, now = performance.now(), damageScale = 1, ignoreCooldown = false) {
  const weapon = ITEMS.find(i => i.id === shooter.equipped?.weapon);
  const range = Math.max(70, Number(weapon?.meleeRange) || 88);
  const cooldown = Math.max(350, Number(weapon?.meleeCooldownMs) || 620);
  if (!ignoreCooldown && now - (shooter.lastMeleeAt || 0) < cooldown) return false;
  shooter.lastMeleeAt = now;
  shooter.meleeTimer = 260;
  const direction = shooter.id === localCombatantId ? (Math.cos(dragAim.angle) >= 0 ? 1 : -1) : (shooter.facing || 1);
  shooter.facing = direction;
  shooter.recoil = 5;
  shooter.squashX = 1.12; shooter.squashY = 0.9;
  sfx.play('skill');
  shockwaves.push({ x: shooter.x + direction * 34, y: shooter.y - 5, r: 8, maxR: range * 0.72, alpha: 0.85, color: '#c77dff', lineWidth: 4 });
  let hit = false;
  for (const target of combatants) {
    if (!target || target.hp <= 0 || target.team === shooter.team) continue;
    const dx = (target.x - shooter.x) * direction;
    if (dx < -8 || dx > range || Math.abs(target.y - shooter.y) > 62) continue;
    const crit = shooter.guaranteedCrit || Math.random() * 100 < shooter.stats.critChancePct;
    const raw = shooter.stats.atk * 1.35 * (Number(shooter.damageMult) || 1) * (Number(damageScale) || 1) * (crit ? shooter.stats.critDmgMult : 1);
    const damage = Math.min(target.hp, Math.max(8, Math.round(raw * (200 / (200 + target.stats.def)) * (target.shieldTimer > 0 ? 0.25 : 1))));
    target.hp = Math.max(0, target.hp - damage);
    target.vx += direction * 260; target.vy -= 90; target.onGround = false; target.hurtFlash = 1;
    target.matchStats.damageReceived += damage;
    target.matchStats.damageContributors[shooter.id] = (target.matchStats.damageContributors[shooter.id] || 0) + damage;
    shooter.matchStats.damageDealt += damage;
    if (target.hp <= 0) { target.matchStats.deaths++; shooter.matchStats.kills++; showKillFeed(`${shooter.name} eliminou ${target.name}`); }
    spawnFloatingText(target.x, target.y - 36, `-${damage} HP${crit ? ' CRÍTICO!' : ''}`, crit ? '#ff6b6b' : '#c77dff');
    hit = true;
  }
  shooter.guaranteedCrit = false;
  shooter.damageMult = 1;
  shooter.bonusRadius = 0;
  if (hit) { shooter.combo++; hitstop = 0.025; } else shooter.combo = 0;
  return true;
}

function fire(shooter, opts = {}) {
  if (gameOver || !shooter || shooter.hp <= 0) return;
  const shooterWpn = ITEMS.find(i => i.id === shooter.equipped?.weapon);
  if (shooter.classId === 'assassin' || shooterWpn?.weaponType === 'melee') {
    performMeleeAttack(shooter, performance.now(), opts.dmgScale || 1, !!opts.ignoreWeaponCd);
    return;
  }
  const now = performance.now();
  const isMage = shooter.classId === 'mage';
  const projectileKind = isMage ? 'fireball' : (shooter.classId === 'tank' ? 'heavy_shell' : (shooter.classId === 'fighter' ? 'blade_wave' : 'bullet'));
  if (!opts.ignoreWeaponCd && now - (Number.isFinite(shooter.lastShotTime) ? shooter.lastShotTime : -5000) < 120) return;
  if (!opts.ignoreWeaponCd) {
    shooter.ammo = Number.isFinite(shooter.ammo) ? shooter.ammo : 5;
    shooter.reloadTimer = Number.isFinite(shooter.reloadTimer) ? shooter.reloadTimer : 0;
    if (shooter.reloadTimer > 0 || shooter.ammo <= 0) {
      if (shooter.isHuman && shooter.id === localCombatantId) {
        const seconds = Math.max(0, shooter.reloadTimer / 1000).toFixed(1);
        showToast(shooter.reloadTimer > 0 ? `Recarregando... ${seconds}s` : 'Carregador vazio!');
      }
      return;
    }
  }

  const isLocalShooter = shooter.id === localCombatantId;
  const a = (isLocalShooter ? dragAim.angle : shooter.aimAngle) + (opts.angleOffset || 0);
  const pow = isLocalShooter ? dragAim.power : (shooter.aimPower || 72);

  const atkPotionMult = shooter.atkPotionTimer > 0 ? 1.35 : 1.0;
  let baseDamage = shooter.stats.atk * atkPotionMult * shooter.damageMult * (opts.dmgScale || 1.0) * (isMage ? 1.55 : 1.0);
  let radius = (shooter.stats.blastRadius || 48) + shooter.bonusRadius;
  let color = shooter.stats.projColor || '#ffe066';

  if (!opts.ignoreWeaponCd) {
    shooter.damageMult = 1.0;
    shooter.bonusRadius = 0;
  }

  const isCrit = shooter.guaranteedCrit || Math.random() * 100 < shooter.stats.critChancePct;
  if (!opts.ignoreWeaponCd) shooter.guaranteedCrit = false;
  if (isCrit) baseDamage *= shooter.stats.critDmgMult;

  const wpnSpeedMult = (shooterWpn?.speedMult || 1.0) * (shooter.stats.rangeSpeedMult || 1.0);
  const speed = pow * 6.8 * wpnSpeedMult;
  const muzzleX = shooter.x + Math.cos(a) * (isMage ? 34 : 26);
  const muzzleY = shooter.y - 4 - Math.sin(a) * (isMage ? 34 : 26);
  if (isMage) shooter.magicCastUntil = Date.now() + 460;

  shooter.recoil = 9;
  shooter.vx -= Math.cos(a) * 75;
  shooter.squashX = 0.88;
  shooter.squashY = 1.14;

  sfx.play(isMage ? 'skill' : 'shoot', isCrit ? 1.3 : 1.0);
  shockwaves.push({ x: muzzleX, y: muzzleY, r: 4, maxR: 24, alpha: 0.9, color, lineWidth: 3 });

  projectiles.push({
    x: muzzleX, y: muzzleY,
    vx: Math.cos(a) * speed, vy: -Math.sin(a) * speed,
    ownerId: shooter.id,
    ownerTeam: shooter.team,
    isHumanOwner: shooter.id === localCombatantId,
    life: 5.2,
    damage: baseDamage,
    isCrit,
    radius: isMage ? Math.max(radius, 58) : radius,
    color: isMage ? '#ff922b' : (projectileKind === 'heavy_shell' ? '#3bc9db' : (projectileKind === 'blade_wave' ? '#ff9f43' : color)),
    kind: projectileKind,
    windResist: shooter.stats.windResistMult !== undefined ? shooter.stats.windResistMult : 1.0,
    trail: []
  });

  if (!opts.ignoreWeaponCd) {
    shooter.ammo = Math.max(0, shooter.ammo - 1);
    if (shooter.ammo === 0) shooter.reloadTimer = WEAPON_RELOAD_MS;
  }
  if (!opts.ignoreWeaponCd) shooter.lastShotTime = now;
  if (shooter.isHuman && !opts.ignoreWeaponCd) {
    $('status').textContent = `● Tiro disparado · ${shooter.ammo}/5 balas · Dano base: ${Math.round(baseDamage)}${isCrit ? ' (CRÍTICO!)' : ''}`;
  }
}

function explode(x, y, b, directHitId = null) {
  carveCrater(x, y, b.radius);
  if (onlineMatch?.isHost) window.arenaBattleSync?.broadcastAction({ type: 'terrain_crater', x, y, radius: b.radius }).catch(() => {});
  sfx.play('explosion', b.isCrit ? 1.25 : 0.95);
  if (b.isCrit) sfx.play('crit');

  shockwaves.push({
    x, y, r: 8, maxR: b.radius * 1.45, alpha: 0.95,
    color: b.isCrit ? '#ff6b6b' : b.color, lineWidth: b.isCrit ? 6 : 4
  });

  for (let i = 0; i < 28; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 65 + Math.random() * 260;
    particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
      size: 3 + Math.random() * 4, life: 0.52, maxLife: 0.52,
      color: i % 2 === 0 ? b.color : '#ffffff',
      gravity: 260, bounce: false
    });
  }

  let hitEnemy = false;
  const shooter = combatants.find(c => c.id === b.ownerId);

  combatants.forEach(p => {
    if (p.hp <= 0) return;
    const d = Math.hypot(p.x - x, p.y - y);
    const blastRange = b.radius * 1.85;
    if (d < blastRange) {
      // Acerto direto garante 100% do dano (falloff = 1.0); explosões próximas por ângulo escalam de 45% a 100%
      const isDirect = p.id === directHitId || d <= 22;
      const falloff = isDirect ? 1.0 : Math.max(0.45, 1 - (d / blastRange) * 0.65);
      const knock = (210 + Math.min(420, b.damage * 0.55)) * falloff;
      const angleAway = Math.atan2(p.y - y, p.x - x);
      const sameTeam = p.team === b.ownerTeam;
      const selfMult = sameTeam ? 0.35 : 1.0;

      p.vx += Math.cos(angleAway) * knock * selfMult;
      p.vy += (Math.sin(angleAway) * knock - 160 * falloff) * selfMult;
      p.onGround = false;

      if (!sameTeam && p.invuln <= 0) {
        // Fórmula calibrada: Dano = Ataque * [200 / (200 + Defesa)]
        const defenseFactor = 200 / (200 + p.stats.def);
        const shieldMult = p.shieldTimer > 0 ? 0.25 : 1.0;
        const finalDmg = Math.max(5, Math.round(b.damage * falloff * shieldMult));

        const previousHp = p.hp;
        p.hp = Math.max(0, p.hp - finalDmg);
        const appliedDamage = previousHp - p.hp;
        p.matchStats = p.matchStats || { kills: 0, deaths: 0, assists: 0, damageDealt: 0, damageReceived: 0, damageContributors: {} };
        p.matchStats.damageReceived += appliedDamage;
        p.matchStats.damageContributors[b.ownerId] = (p.matchStats.damageContributors[b.ownerId] || 0) + appliedDamage;
        if (shooter) {
          shooter.matchStats = shooter.matchStats || { kills: 0, deaths: 0, assists: 0, damageDealt: 0, damageReceived: 0, damageContributors: {} };
          shooter.matchStats.damageDealt += appliedDamage;
        }
        if (previousHp > 0 && p.hp <= 0) {
          p.matchStats.deaths++;
          if (shooter) {
            shooter.matchStats.kills++;
            showKillFeed(`${shooter.name} eliminou ${p.name}`);
          }
          Object.entries(p.matchStats.damageContributors).forEach(([attackerId, amount]) => {
            if (attackerId !== b.ownerId && amount >= 15) {
              const assister = combatants.find(c => c.id === attackerId);
              if (assister) assister.matchStats.assists++;
            }
          });
        }
        p.hurtFlash = 1.0;
        p.squashX = 1.32;
        p.squashY = 0.72;
        hitEnemy = true;

        if (b.isHumanOwner) totalDamageDealt += finalDmg;
        if (shooter) shooter.combo++;
        const critTag = b.isCrit ? ' 💥CRÍTICO!' : '';
        spawnFloatingText(p.x, p.y - 38, `-${finalDmg} HP${critTag}`, b.isCrit ? '#ff6b6b' : '#ffd43b');
      }
    }
  });

  if (hitEnemy && b.isHumanOwner && shooter) {
    hitstop = 0.025;
  } else if (!hitEnemy && shooter) {
    shooter.combo = 0;
  }

  shake = Math.min(16, shake + (b.isCrit ? 12 : 8));
  if (b.isCrit) flashAlpha = 0.2;
}

// Teste contínuo do segmento percorrido pelo projétil contra a hitbox inteira.
function projectileCrossesHitbox(x1, y1, x2, y2, p) {
  const left = p.x - (p.w * 0.5 + 10);
  const right = p.x + (p.w * 0.5 + 10);
  const top = p.y - 8 - (p.h * 0.5 + 14);
  const bottom = p.y - 8 + (p.h * 0.5 + 14);
  const dx = x2 - x1, dy = y2 - y1;
  let tMin = 0, tMax = 1;
  for (const [origin, delta, min, max] of [[x1, dx, left, right], [y1, dy, top, bottom]]) {
    if (Math.abs(delta) < 1e-9) {
      if (origin < min || origin > max) return false;
      continue;
    }
    let a = (min - origin) / delta, b = (max - origin) / delta;
    if (a > b) [a, b] = [b, a];
    tMin = Math.max(tMin, a);
    tMax = Math.min(tMax, b);
    if (tMin > tMax) return false;
  }
  return true;
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const b = projectiles[i];
    const previousX = b.x, previousY = b.y;
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > 14) b.trail.shift();

    b.vx += wind * (b.windResist !== undefined ? b.windResist : 1.0) * dt;
    b.vy += 450 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    let hit = isSolid(b.x, b.y) || b.x < 0 || b.x >= WORLD_W || b.y >= WORLD_H;
    let directHitId = null;
    for (const p of combatants) {
      if (p.hp > 0 && p.team !== b.ownerTeam && projectileCrossesHitbox(previousX, previousY, b.x, b.y, p)) {
        hit = true;
        directHitId = p.id;
        break;
      }
    }

    if (hit || b.life <= 0) {
      explode(b.x, b.y, b, directHitId);
      projectiles.splice(i, 1);
    }
  }
}

function drawBackground() {
  const viewW = W / viewZoom;
  const viewH = H / viewZoom;
  const g = ctx.createLinearGradient(0, 0, 0, viewH);
  g.addColorStop(0, activeMapTheme.sky1);
  g.addColorStop(1, activeMapTheme.sky2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, viewW, viewH);

  // Imagem de fundo exclusiva da Cidadela Industrial.
  if (activeMapTheme.bgImage) {
    const bgImg = getMapBgImage(activeMapTheme.bgImage);
    if (bgImg) {
      const maxCamX = Math.max(1, WORLD_W - viewW);
      const scrollRatio = Math.max(0, Math.min(1, camX / maxCamX));
      const drawW = viewW * 1.28;
      const drawH = viewH;
      const offsetX = -scrollRatio * (drawW - viewW);
      ctx.drawImage(bgImg, offsetX, 0, drawW, drawH);
      return;
    }
  }

  // Sol / Lua / Estrela temática
  ctx.fillStyle = activeMapTheme.bgStyle === 'volcanoes' ? '#ff922b' : (activeMapTheme.bgStyle === 'glacier' ? '#e7f5ff' : '#ffd43b');
  ctx.strokeStyle = '#0d1526';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(viewW * 0.82 - camX * 0.12, 95, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cenário de fundo distinto por mapa
  ctx.save();
  if (activeMapTheme.bgStyle === 'volcanoes') {
    // Vulcões fumegantes ao fundo
    for (const vx of [350, 1150, 1950]) {
      const sx = vx - camX * 0.28;
      ctx.fillStyle = '#343a40';
      ctx.beginPath();
      ctx.moveTo(sx - 190, viewH);
      ctx.lineTo(sx - 45, 220);
      ctx.lineTo(sx + 45, 220);
      ctx.lineTo(sx + 190, viewH);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(sx - 26, 212, 52, 12);
    }
  } else if (activeMapTheme.bgStyle === 'mesas') {
    // Mesas e cânions rochosos ao fundo
    for (const mx of [280, 920, 1520, 2050]) {
      const sx = mx - camX * 0.3;
      ctx.fillStyle = 'rgba(133, 44, 15, 0.45)';
      ctx.beginPath();
      ctx.moveTo(sx - 130, viewH);
      ctx.lineTo(sx - 95, 280);
      ctx.lineTo(sx + 95, 280);
      ctx.lineTo(sx + 130, viewH);
      ctx.closePath();
      ctx.fill();
    }
  } else if (activeMapTheme.bgStyle === 'pillars') {
    // Colunas de ruínas antigas ao fundo
    for (const px of [240, 760, 1280, 1800]) {
      const sx = px - camX * 0.32;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(sx - 18, 230, 36, viewH - 230);
      ctx.fillRect(sx - 28, 220, 56, 14);
    }
  } else if (activeMapTheme.bgStyle === 'peaks') {
    // Montanhas nevadas ao fundo
    for (const pk of [300, 950, 1600, 2150]) {
      const sx = pk - camX * 0.25;
      ctx.fillStyle = 'rgba(208, 235, 255, 0.38)';
      ctx.beginPath();
      ctx.moveTo(sx - 170, viewH);
      ctx.lineTo(sx, 200);
      ctx.lineTo(sx + 170, viewH);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Nuvens em camadas para Vale e Ilhas
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[220, 100, 1], [650, 78, 1.15], [1080, 130, 0.9], [1540, 88, 1.1], [1980, 115, 0.95]]) {
      const px = cx - camX * 0.35;
      ctx.beginPath();
      ctx.arc(px, cy, 22 * s, 0, Math.PI * 2);
      ctx.arc(px + 22 * s, cy - 6 * s, 26 * s, 0, Math.PI * 2);
      ctx.arc(px + 46 * s, cy, 20 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawTraps() {
  for (const tr of mapTraps) {
    ctx.save();
    if (tr.type === 'spring') {
      ctx.fillStyle = '#339af0';
      ctx.strokeStyle = '#0d1526';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(tr.x, tr.y, tr.w, tr.h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd43b';
      ctx.font = '900 10px Trebuchet MS, Arial';
      ctx.textAlign = 'center';
      ctx.fillText('▲ MOLA ▲', tr.x + tr.w / 2, tr.y - 4);
    } else if (tr.type === 'lava') {
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(tr.x, tr.y, tr.w, tr.h);
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2;
      ctx.strokeRect(tr.x, tr.y, tr.w, tr.h);
    } else {
      // Espinhos
      ctx.fillStyle = '#adb5bd';
      ctx.strokeStyle = '#0d1526';
      ctx.lineWidth = 2;
      const count = Math.floor(tr.w / 15);
      for (let i = 0; i < count; i++) {
        const sx = tr.x + i * 15;
        ctx.beginPath();
        ctx.moveTo(sx, tr.y + tr.h);
        ctx.lineTo(sx + 7.5, tr.y - 4);
        ctx.lineTo(sx + 15, tr.y + tr.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawTerrain() {
  if (terrainDirty) renderTerrainBuffer();
  // Envia ao Canvas apenas o recorte visível da arena, em vez de rasterizar
  // a textura inteira de 2300x820 a cada quadro.
  const sx = Math.max(0, Math.min(WORLD_W - 1, camX));
  const sy = Math.max(0, Math.min(WORLD_H - 1, camY));
  const sw = Math.max(1, Math.min(WORLD_W - sx, W / viewZoom));
  const sh = Math.max(1, Math.min(WORLD_H - sy, H / viewZoom));
  ctx.drawImage(terrainCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
}

const WEAPON_PATH_BY_CLASS = {
  assassin: 'armas/assassino.png',
  fighter: 'armas/guerreiro.png',
  tank: 'armas/tank.png',
  mage: 'armas/mago.png'
};
const WEAPON_OPAQUE_BOUNDS = new WeakMap();
function getWeaponOpaqueBounds(img) {
  if (WEAPON_OPAQUE_BOUNDS.has(img)) return WEAPON_OPAQUE_BOUNDS.get(img);
  let bounds = {sx:0,sy:0,sw:img.naturalWidth,sh:img.naturalHeight};
  try {
    const scan = document.createElement('canvas');
    const size = 128;
    scan.width = size; scan.height = size;
    const scanCtx = scan.getContext('2d', {willReadFrequently:true});
    scanCtx.drawImage(img,0,0,size,size);
    const pixels = scanCtx.getImageData(0,0,size,size).data;
    let minX=size,minY=size,maxX=-1,maxY=-1;
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
      if(pixels[(y*size+x)*4+3] > 24) {
        minX=Math.min(minX,x); minY=Math.min(minY,y);
        maxX=Math.max(maxX,x); maxY=Math.max(maxY,y);
      }
    }
    if(maxX>=minX && maxY>=minY) {
      const pad=3;
      minX=Math.max(0,minX-pad); minY=Math.max(0,minY-pad);
      maxX=Math.min(size-1,maxX+pad); maxY=Math.min(size-1,maxY+pad);
      bounds={
        sx:minX/size*img.naturalWidth, sy:minY/size*img.naturalHeight,
        sw:(maxX-minX+1)/size*img.naturalWidth, sh:(maxY-minY+1)/size*img.naturalHeight
      };
    }
  } catch (_) {}
  WEAPON_OPAQUE_BOUNDS.set(img,bounds);
  return bounds;
}
function drawCustomWeaponOverlay(p, customCharacterDrawn = false) {
  const classId = p.classId || (p.id === localCombatantId ? playerState.selectedClass : 'fighter');
  const equippedWeapon = ITEMS.find(item => item.id === p.equipped?.weapon);
  // Usa sempre a imagem enviada para a classe. Armas equipadas com sprite próprio
  // (incluindo o Cetro do Curandeiro) continuam respeitando o inventário.
  const classDefault = classId === 'mage' && equippedWeapon?.id === 'w_class_healer'
    ? 'armas/curandeiro.png'
    : (WEAPON_PATH_BY_CLASS[classId] || null);
  const equippedPath = equippedWeapon?.weaponSprite ||
    ((equippedWeapon?.useCustomInGame && equippedWeapon.customSprite) ? equippedWeapon.customSprite : null);
  const imagePath = equippedPath || classDefault;
  const image = imagePath ? getItemSpriteImage(imagePath) : null;
  const facing = (p.facing || 1) < 0 ? -1 : 1;
  const aimAngle = Number.isFinite(p.aimAngle) ? p.aimAngle : 0;
  const localAim = facing > 0 ? aimAngle : Math.PI - aimAngle;
  const aim = Math.max(-1.35, Math.min(1.35, localAim));
  const displayHeight = customCharacterDrawn
    ? (window.ArenaCharacters?.getDisplayHeight?.(classId) || 112)
    : 50;
  // Unit V-8 Volt: encaixe baseado na referencia.jpeg do repositorio.
  // A arma cruza a frente do tronco, na altura das maos/peito, sem descer
  // para os joelhos. A ancora vertical parte dos pes reais do sprite.
  const isVolt = customCharacterDrawn && (classId === 'fighter' || classId === 'tank');
  // O sprite personalizado é mais alto que a caixa física de colisão (p.h).
  // Usar p.h aqui prendia a arma acima do tronco. Alinha a empunhadura
  // pela base visual real do personagem, mantendo p.h apenas para a física.
  const visualHeight = customCharacterDrawn ? displayHeight : (p.h || 50);
  const feetY = p.y + visualHeight / 2;

  // anchorUp maior sobe a arma; offsetX controla a empunhadura no eixo horizontal.
  // A escala reduzida preserva a proporcao da metralhadora da referencia.
  const voltWeapon = { anchorUp: 0.52, offsetX: 0.08, scale: 0.74, pivotX: 0.15, pivotY: 0.55 };
  const handX = p.x + facing * (isVolt
    ? displayHeight * voltWeapon.offsetX
    : (customCharacterDrawn ? displayHeight * 0.19 : 14));
  const handY = isVolt
    ? feetY - displayHeight * voltWeapon.anchorUp
    : (customCharacterDrawn ? feetY - displayHeight * 0.53 : p.y + 1);

  ctx.save();
  ctx.translate(handX, handY);
  if (facing < 0) ctx.scale(-1,1);
  ctx.rotate(-aim);
  ctx.translate(-(p.recoil || 0) * 0.45, 0);

  // Mantém o PNG original. No Volt, escala 74% e rotação em torno da empunhadura.
  if (image) {
    const crop = getWeaponOpaqueBounds(image);
    const ratio = crop.sw / Math.max(1,crop.sh);
    const maxLong = classId === 'tank' ? 112 : (classId === 'fighter' ? 104 : 92);
    const maxShort = classId === 'tank' ? 56 : 48;
    let width = maxLong, height = width / Math.max(.35,ratio);
    if(height>maxShort){height=maxShort;width=height*ratio;}
    if (isVolt) { width *= voltWeapon.scale; height *= voltWeapon.scale; }
    const drawX = isVolt ? -width * voltWeapon.pivotX : -8;
    const drawY = isVolt ? -height * voltWeapon.pivotY : -height / 2;
    ctx.shadowColor = classId === 'mage' ? '#b197fc' : (classId === 'tank' ? '#3bc9db' : '#ffffff');
    ctx.shadowBlur = 4;
    ctx.drawImage(image,crop.sx,crop.sy,crop.sw,crop.sh, drawX,drawY,width,height);
    ctx.shadowBlur = 0;
  }

  if(classId==='assassin' && p.meleeTimer>0){
    const t=Math.max(0,Math.min(1,p.meleeTimer/260));
    ctx.globalAlpha=t;
    ctx.shadowColor='#c77dff';ctx.shadowBlur=20;
    ctx.strokeStyle='#f3d9fa';ctx.lineWidth=7;
    ctx.beginPath();ctx.arc(35,0,35,-1.18,1.18);ctx.stroke();
    ctx.strokeStyle='#b197fc';ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(35,0,43,-1.05,1.05);ctx.stroke();
    ctx.strokeStyle='#ffffff';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(14,-28);ctx.quadraticCurveTo(45,-48,75,-8);ctx.stroke();
    for(let i=0;i<5;i++){
      const a=-.9+i*.45;
      ctx.fillStyle=i%2?'#ffffff':'#d0bfff';
      ctx.beginPath();ctx.arc(35+Math.cos(a)*42,Math.sin(a)*42,2.5,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
}

function drawMageCastCircle(p) {
  if (p.classId !== 'mage' || !p.magicCastUntil) return;
  const remaining = Math.max(0, Math.min(1, (p.magicCastUntil - Date.now()) / 460));
  if (remaining <= 0) return;
  const pulse = 1 + Math.sin((1 - remaining) * Math.PI * 8) * 0.06;
  ctx.save();
  ctx.translate(p.x, p.y + 25);
  ctx.scale(pulse, pulse);
  ctx.globalAlpha = remaining * 0.92;
  ctx.shadowColor = '#b197fc';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#d0bfff';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 39, 14, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#845ef7'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.ellipse(0, 0, 29, 9, 0, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + (1 - remaining) * 2.8;
    const x = Math.cos(a) * 34, y = Math.sin(a) * 11;
    ctx.fillStyle = i % 2 ? '#fff3bf' : '#b197fc';
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawArenaCombatant(p) {
  const dead = p.hp <= 0;

  const shadowY = findSurfaceY(p.x, p.y + p.h / 2 - 4, 16, 140);
  if (shadowY !== null) {
    const dist = Math.max(0, shadowY - (p.y + p.h / 2));
    const scale = Math.max(0.35, 1 - dist / 140);
    ctx.fillStyle = `rgba(13, 21, 38, ${0.42 * scale})`;
    ctx.beginPath();
    ctx.ellipse(p.x, shadowY + 1, 22 * scale, 5 * scale, p.slopeAngle * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Desenha o sprite personalizado OU o boneco procedural antigo, nunca os dois.
  const customCharacterDrawn = window.ArenaCharacters?.drawForCombatant?.(ctx, p) === true;
  if (!customCharacterDrawn) {
    drawCartoonHero(ctx, p.x, p.y, {
      skipWeapon: true,
      classColor: p.color,
      facing: p.facing,
      aimAngle: p.aimAngle,
      walkAnim: p.walkAnim,
      idleAnim: p.idleAnim,
      onGround: p.onGround,
      vx: p.vx,
      squashX: p.squashX,
      squashY: p.squashY,
      tilt: p.tilt,
      recoil: p.recoil,
      hurtFlash: p.hurtFlash,
      equipped: p.equipped,
      shieldActive: p.shieldTimer > 0 || p.invuln > 0,
      teamRing: p.team === 0 ? '#4dabf7' : '#ff6b6b',
      atkBuff: p.atkPotionTimer > 0,
      spdBuff: p.spdPotionTimer > 0
    });
  }
  drawCustomWeaponOverlay(p, customCharacterDrawn);

  drawMageCastCircle(p);
  if (dead) return;

  const barW = 46;
  const bx = p.x - barW / 2;
  const visualHeight = window.ArenaCharacters?.getDisplayHeight?.(p.classId) || p.h;
  const by = p.y - Math.max(p.h, visualHeight) / 2 - 20;
  ctx.fillStyle = '#0d1526';
  ctx.fillRect(bx - 1, by - 1, barW + 2, 7);
  ctx.fillStyle = p.team === 0 ? '#51cf66' : '#ff6b6b';
  ctx.fillRect(bx, by, barW * (p.hp / p.maxHp), 5);

  ctx.font = '900 10px Trebuchet MS, Arial';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0d1526';
  ctx.fillText(p.name, p.x + 1, by - 4);
  ctx.fillStyle = p.isHuman ? '#ffd43b' : (p.team === 0 ? '#a5d8ff' : '#ffc9c9');
  ctx.fillText(p.name, p.x, by - 5);
}

function getAim() {
  const p = getLocalCombatant();
  return Math.atan2((p.y - 4) - mouse.y, mouse.x - p.x);
}

function getDragPower() {
  const p = getLocalCombatant();
  const dist = Math.hypot(mouse.x - p.x, mouse.y - (p.y - 4));
  return Math.max(22, Math.min(100, 22 + (dist - 30) * 0.34));
}

function drawAim() {
  const p = getLocalCombatant();
  if (!p || p.hp <= 0) return;
  const a = dragging ? getAim() : dragAim.angle;
  const pow = dragging ? getDragPower() : dragAim.power;
  dragAim.angle = a;
  dragAim.power = pow;

  if (dragging || awVirtualAimActive) {
    let sx = p.x + Math.cos(a) * 24;
    let sy = p.y - 4 - Math.sin(a) * 24;
    const pWpn = ITEMS.find(i => i.id === p.equipped?.weapon);
    const pSpeedMult = (pWpn?.speedMult || 1.0) * (p.stats.rangeSpeedMult || 1.0);
    const speed = pow * 6.8 * pSpeedMult;
    let svx = Math.cos(a) * speed, svy = -Math.sin(a) * speed;
    const stepDt = 0.045;
    const aimDots = Math.min(52, 28 + Math.max(0, Math.round((p.stats.precision || 0) * 0.4)));
    const wResist = p.stats.windResistMult !== undefined ? p.stats.windResistMult : 1.0;

    ctx.save();
    for (let i = 0; i < aimDots; i++) {
      svx += wind * wResist * stepDt;
      svy += 450 * stepDt;
      sx += svx * stepDt;
      sy += svy * stepDt;

      if (sx < 0 || sx >= WORLD_W || sy >= WORLD_H || isSolid(sx, sy)) {
        ctx.strokeStyle = '#0d1526'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      ctx.fillStyle = '#0d1526';
      ctx.beginPath(); ctx.arc(sx, sy, 3.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath(); ctx.arc(sx, sy, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawProjectiles() {
  for (const b of projectiles) {
    if (b.trail.length > 1) {
      for (let i = 1; i < b.trail.length; i++) {
        const ratio = i / b.trail.length;
        ctx.strokeStyle = b.kind === 'fireball' ? (i % 2 ? '#ff6b00' : '#ffd43b') : (b.kind === 'heavy_shell' ? '#3bc9db' : (b.kind === 'blade_wave' ? '#ffd8a8' : b.color));
        ctx.globalAlpha = ratio * (b.kind === 'fireball' ? 0.9 : 0.72);
        ctx.lineWidth = ratio * (b.kind === 'fireball' ? 15 : (b.kind === 'heavy_shell' ? 10 : 7));
        ctx.beginPath();
        ctx.moveTo(b.trail[i - 1].x, b.trail[i - 1].y);
        ctx.lineTo(b.trail[i].x, b.trail[i].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    const angle = Math.atan2(b.vy,b.vx);
    if (b.kind === 'fireball') {
      ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(angle);
      const pulse=1+Math.sin(performance.now()*.025)*.12;
      ctx.scale(pulse,pulse);
      ctx.shadowColor='#ff4d00';ctx.shadowBlur=30;
      ctx.fillStyle='#b02a00';ctx.beginPath();ctx.ellipse(-2,0,23,14,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ff6b00';ctx.beginPath();ctx.ellipse(0,0,18,11,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ffd43b';ctx.beginPath();ctx.ellipse(3,-1,12,8,-.08,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff4c2';ctx.beginPath();ctx.ellipse(6,-2,6,5,0,0,Math.PI*2);ctx.fill();
      for(let i=0;i<4;i++){
        const t=performance.now()*.012+i*1.57;
        ctx.fillStyle=i%2?'#ff922b':'#fff3bf';
        ctx.beginPath();ctx.ellipse(-9+Math.cos(t)*8,Math.sin(t)*8,3,5,t,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    } else if (b.kind === 'blade_wave') {
      ctx.save();ctx.translate(b.x,b.y);ctx.rotate(angle);
      ctx.shadowColor='#ff922b';ctx.shadowBlur=24;
      ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=9;
      ctx.beginPath();ctx.arc(0,0,20,-1.05,1.05);ctx.stroke();
      ctx.strokeStyle='#ff9f43';ctx.lineWidth=5;
      ctx.beginPath();ctx.arc(0,0,25,-.92,.92);ctx.stroke();
      ctx.strokeStyle='rgba(255,214,102,.9)';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,31,-.78,.78);ctx.stroke();
      ctx.restore();
    } else if (b.kind === 'heavy_shell') {
      ctx.save();ctx.translate(b.x,b.y);ctx.rotate(angle);
      ctx.shadowColor='#3bc9db';ctx.shadowBlur=24;
      ctx.fillStyle='#202b3c';ctx.strokeStyle='#101827';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(-18,-8);ctx.lineTo(9,-9);ctx.lineTo(18,0);ctx.lineTo(9,9);ctx.lineTo(-18,8);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#adb5bd';ctx.beginPath();ctx.roundRect(-13,-6,23,12,4);ctx.fill();
      ctx.fillStyle='#3bc9db';ctx.beginPath();ctx.ellipse(11,0,7,5,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff';ctx.fillRect(-7,-3,9,2);
      ctx.restore();
    } else {
      ctx.save();ctx.translate(b.x,b.y);
      ctx.shadowColor=b.color||'#74c0fc';ctx.shadowBlur=12;
      ctx.fillStyle=b.color;ctx.strokeStyle='#0d1526';ctx.lineWidth=2.5;
      ctx.beginPath();ctx.ellipse(0,0,b.isCrit?9:7,4,angle,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.restore();
    }
  }
}

function spawnFloatingText(x, y, text, color) {
  floatingTexts.push({ x, y, vy: -58, text, color, life: 1.25, maxLife: 1.25 });
}

function spawnConfettiBurst() {
  const colors = ['#ffd43b', '#51cf66', '#4dabf7', '#ff6b6b', '#b197fc', '#4ce8ff'];
  for (let i = 0; i < 110; i++) {
    confetti.push({
      x: camX + W * 0.5 + (Math.random() - 0.5) * 420,
      y: camY + H * 0.45,
      vx: (Math.random() - 0.5) * 520,
      vy: -180 - Math.random() * 340,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 14,
      color: colors[i % colors.length],
      life: 3.5
    });
  }
}

function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.gravity * dt; p.life -= dt;
    if (p.bounce && isSolid(p.x, p.y)) { p.y -= p.vy * dt; p.vy *= -0.35; p.vx *= 0.6; }
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const s = shockwaves[i];
    s.r += (s.maxR - s.r) * Math.min(1, dt * 14);
    s.alpha -= dt * 2.8;
    if (s.alpha <= 0) shockwaves.splice(i, 1);
  }
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const f = floatingTexts[i];
    f.y += f.vy * dt; f.vy *= 0.94; f.life -= dt;
    if (f.life <= 0) floatingTexts.splice(i, 1);
  }
  for (let i = afterimages.length - 1; i >= 0; i--) {
    afterimages[i].alpha -= dt * 2.4;
    if (afterimages[i].alpha <= 0) afterimages.splice(i, 1);
  }
  for (let i = confetti.length - 1; i >= 0; i--) {
    const c = confetti[i];
    c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 420 * dt; c.rot += c.vrot * dt; c.life -= dt;
    if (c.life <= 0) confetti.splice(i, 1);
  }
}

function drawEffects() {
  for (const a of afterimages) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.scale(a.squashX * a.facing, a.squashY);
    ctx.globalAlpha = Math.max(0, a.alpha);
    ctx.fillStyle = a.color;
    ctx.beginPath(); ctx.roundRect(-16, -15, 32, 28, 12); ctx.fill();
    ctx.restore();
  }
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
    ctx.restore();
  }
  for (const s of shockwaves) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, s.alpha);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.lineWidth;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  for (const f of floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.5);
    ctx.font = '900 14px Trebuchet MS, Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0d1526';
    ctx.fillText(f.text, f.x + 2, f.y + 2);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
  for (const c of confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.strokeStyle = '#0d1526';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.65);
    ctx.strokeRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.65);
    ctx.restore();
  }
}

// Minimapa tático no canto superior direito para localizar inimigos no mapa gigante
function drawMiniMap() {
  const mw = 150;
  const mh = 52;
  const mx = W - mw - 12;
  const my = 66;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 20, 43, 0.78)';
  ctx.strokeStyle = '#0d1526';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 9);
  ctx.fill();
  ctx.stroke();

  // Retângulo da câmera ampliada
  const viewW = W / viewZoom;
  const vx = mx + (camX / WORLD_W) * mw;
  const vw = (viewW / WORLD_W) * mw;
  ctx.strokeStyle = 'rgba(255, 212, 59, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(vx, my + 2, vw, mh - 4);

  // Pontos dos combatentes
  for (const c of combatants) {
    if (c.hp <= 0) continue;
    const cx = mx + (c.x / WORLD_W) * mw;
    const cy = my + (c.y / WORLD_H) * mh;
    ctx.fillStyle = c.isHuman ? '#ffd43b' : (c.team === 0 ? '#4dabf7' : '#ff6b6b');
    ctx.beginPath();
    ctx.arc(cx, cy, c.isHuman ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function changeWind() {
  wind = (Math.random() * 2 - 1) * 90;
  windTimer = 11 + Math.random() * 7;
  const n = Math.round(Math.abs(wind) / 10);
  $('wind-arrow').textContent = wind > 8 ? '➜' : wind < -8 ? '⬅' : '↔';
  $('wind-label').textContent = 'VENTO ' + (wind > 8 ? '→ ' : wind < -8 ? '← ' : '· ') + n;
}

function updateHud() {
  const blueTeam = combatants.filter(c => c.team === 0);
  const redTeam = combatants.filter(c => c.team === 1);

  const me = getLocalCombatant();
  const blueDisplay = me || blueTeam[0];
  const blueHp = Math.max(0, blueDisplay?.hp || 0);
  const blueMax = blueDisplay?.maxHp || 1;
  const blueGhost = Math.max(0, blueDisplay?.ghostHp ?? blueHp);
  const blueAlive = blueTeam.filter(c => c.hp > 0).length;

  const enemyDisplay = redTeam.find(c => c.hp > 0) || redTeam[0];
  const redHp = Math.max(0, enemyDisplay?.hp || 0);
  const redMax = enemyDisplay?.maxHp || 1;
  const redGhost = Math.max(0, enemyDisplay?.ghostHp ?? redHp);
  const redAlive = redTeam.filter(c => c.hp > 0).length;

  $('p1-health').style.width = (blueHp / Math.max(1, blueMax)) * 100 + '%';
  $('p1-health-ghost').style.width = (blueGhost / Math.max(1, blueMax)) * 100 + '%';
  $('p1-hp').textContent = `${Math.ceil(blueHp)} / ${blueMax} HP`;
  $('p1-team-alive').textContent = `AZUL: ${blueAlive}/${blueTeam.length}`;

  $('p2-health').style.width = (redHp / Math.max(1, redMax)) * 100 + '%';
  $('p2-health-ghost').style.width = (redGhost / Math.max(1, redMax)) * 100 + '%';
  $('p2-hp').textContent = `${Math.ceil(redHp)} / ${redMax} HP`;
  $('p2-team-alive').textContent = `VERMELHO: ${redAlive}/${redTeam.length}`;

  renderPlayerHealthList(blueTeam, redTeam);
  const liveStats = $('arena-live-stats');
  if (liveStats) liveStats.textContent = `K ${me.matchStats?.kills || 0}  ·  A ${me.matchStats?.assists || 0}  ·  DANO ${Math.round(me.matchStats?.damageDealt || 0)}`;
  const badge = $('p1-combo');
  if (me.combo > 1) { badge.textContent = `${me.combo}× COMBO`; badge.classList.add('active'); }
  else badge.classList.remove('active');

  const activeWeapon = ITEMS.find(i => i.id === me.equipped?.weapon);
  if (me.classId === 'assassin' || activeWeapon?.weaponType === 'melee') {
    $('ammo-fill').style.width = '100%';
    $('ammo-label').textContent = 'ADAGA';
  } else {
    const ammo = Number.isFinite(me.ammo) ? me.ammo : 5;
    const reloadLeft = Math.max(0, me.reloadTimer || 0);
    $('ammo-fill').style.width = (reloadLeft > 0 ? (1 - reloadLeft / WEAPON_RELOAD_MS) : ammo / 5) * 100 + '%';
    $('ammo-label').textContent = reloadLeft > 0 ? `REC ${(reloadLeft / 1000).toFixed(1)}s` : `${ammo}/5`;
  }

  $('dash-fill').style.width = (1 - me.dashCooldown / me.dashMaxCd) * 100 + '%';
  $('dash-label').textContent = me.dashCooldown <= 0 ? 'PRONTO' : (me.dashCooldown / 1000).toFixed(1) + 's';

  const buildActives = onlineMatch ? me.activeBar.map(skill => skill.id) : playerState.builds[me.classId].actives;
  buildActives.forEach((sid, idx) => {
    const mask = $(`hb-mask-${idx}`);
    if (!mask) return;
    const sk = me.activeBar.find(x => x.id === sid);
    if (sk && sk.cdRemaining > 0) {
      mask.classList.remove('hidden');
      mask.textContent = (sk.cdRemaining / 1000).toFixed(1) + 's';
    } else {
      mask.classList.add('hidden');
    }
  });

  // Atualiza recarga das poções equipadas
  [0, 1].forEach(pIdx => {
    const pid = playerState.equippedPotions[pIdx];
    const mask = $(`pot-mask-${pIdx}`);
    if (!mask || !pid) return;
    const remMs = potionCooldowns[pid] || 0;
    if (remMs > 0) {
      mask.classList.remove('hidden');
      mask.textContent = `${Math.ceil(remMs / 1000)}s`;
    } else {
      mask.classList.add('hidden');
    }
  });

  const integrity = Math.max(0, Math.round((currentTerrainPixels / Math.max(1, initialTerrainPixels)) * 100));
  $('terrain-integrity').textContent = `${activeMapTheme.name} · ${integrity}%`;
}

let killFeedTimer = null;
function showKillFeed(message) {
  const el = $('arena-kill-feed');
  if (!el) return;
  el.textContent = `☠ ${message}`;
  el.classList.add('visible');
  if (killFeedTimer) clearTimeout(killFeedTimer);
  killFeedTimer = setTimeout(() => el.classList.remove('visible'), 2600);
}

function renderPlayerHealthList(blueTeam, redTeam) {
  const el = $('arena-player-health-list');
  if (!el) return;
  const renderTeam = (team, color) => team.map(p => {
    const pct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
    const name = String(p.name || 'Jogador').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    return `<div class="arena-player-hp-row"><span>${name}</span><b>${Math.ceil(Math.max(0,p.hp))}/${p.maxHp}</b><i><em style="width:${pct}%;background:${color}"></em></i></div>`;
  }).join('');
  const renderAlive = (team, color) => `<div class="arena-alive-team"><span class="arena-alive-squares">${team.map(p=>`<i class="${p.hp > 0 ? 'alive' : 'dead'}" style="--team-color:${color}" title="${String(p.name || 'Jogador').replace(/[&<>"]/g,'')}"></i>`).join('')}</span></div>`;
  el.innerHTML = `<div class="arena-alive-strip">${renderAlive(blueTeam,'#3198ff')}${renderAlive(redTeam,'#ff4545')}</div><div class="arena-health-teams"><section><strong>AZUL</strong>${renderTeam(blueTeam, '#4dabf7')}</section><section><strong>VERMELHO</strong>${renderTeam(redTeam, '#ff6b6b')}</section></div>`;
}
function closeEndScreen() {
  $('end-modal')?.classList.add('hidden');
}

function renderMatchStats(won) {
  const el = $('end-match-stats');
  if (!el) return;
  const local = getLocalCombatant();
  const winnerTeam = won ? (local?.team ?? 0) : 1 - (local?.team ?? 0);
  const rows = combatants.map(p => {
    const st = p.matchStats || {};
    const score = (Number(st.kills)||0)*100 + (Number(st.assists)||0)*35 + (Number(st.damageDealt)||0)*0.1;
    const safeName = String(p.name || 'Jogador').replace(/[&<>\"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
    return { name:safeName, team:p.team, kills:Number(st.kills)||0, deaths:Number(st.deaths)||0, assists:Number(st.assists)||0, damage:Number(st.damageDealt)||0, score, isMvp:false };
  });
  const mvp = rows.filter(r => r.team === winnerTeam).sort((a,b) => b.score-a.score)[0];
  if (mvp) mvp.isMvp = true;
  const localTeamRows = rows.filter(r => r.team === (local?.team ?? 0)).sort((a,b) => b.score-a.score);
  const enemyRows = rows.filter(r => r.team !== (local?.team ?? 0)).sort((a,b) => b.score-a.score);
  const teamKills = teamRows => teamRows.reduce((sum,r)=>sum+r.kills,0);
  const renderTeam = (teamRows, title, side) => `
    <section class="match-team-column ${side}">
      <h3>${title}<small>${teamRows.length} JOGADORES</small></h3>
      <div class="match-team-stats-head"><span>JOGADOR</span><span>K</span><span>M</span><span>DMG</span></div>
      ${teamRows.map(r=>`<div class="match-team-player ${r.isMvp?'is-mvp':''}">
        <span class="match-player-name">${r.isMvp?'👑 ':''}${r.name}</span>
        <b>${r.kills}</b><b>${r.deaths}</b><b>${Math.round(r.damage)}</b>
      </div>`).join('') || '<div class="match-team-empty">Sem jogadores</div>'}
    </section>`;
  el.innerHTML = `
    <div class="match-mvp-banner">👑 MVP DA PARTIDA <b>${mvp ? mvp.name : '—'}</b></div>
    <div class="match-versus-header">
      <div class="match-versus-team blue"><b>SEU TIME</b><strong>${teamKills(localTeamRows)}</strong></div>
      <div class="match-versus-mark">VS</div>
      <div class="match-versus-team red"><b>TIME INIMIGO</b><strong>${teamKills(enemyRows)}</strong></div>
    </div>
    <div class="match-teams-columns">
      ${renderTeam(localTeamRows, '🔵 SEU TIME', 'friendly')}
      ${renderTeam(enemyRows, '🔴 TIME INIMIGO', 'enemy')}
    </div>`;
}

function showEndScreen(won) {
  $('end-modal')?.classList.remove('hidden');
  const isRanked = matchConfig.matchType === 'ranked';
  const modeBonus = matchConfig.mode === '4v4' ? 1.5 : matchConfig.mode === '3v3' ? 1.35 : matchConfig.mode === '2v2' ? 1.2 : 1.0;
  const diffBonus = (matchConfig.difficulty === 'hard' || isRanked) ? 1.3 : 1.0;
  const accXp = Math.round((won ? 90 : 30) * modeBonus * diffBonus);
  const clsXp = Math.round((won ? 70 : 25) * modeBonus * diffBonus);
  const goldReward = Math.round((won ? 100 : 30) * modeBonus * diffBonus);

  let rankOutcome = null;
  if (isRanked) {
    rankOutcome = applyRankedStarDelta(won ? 1 : -1);
  }

  grantProgress(accXp, clsXp, goldReward);

  const rankPill = $('end-rank-pill');
  if (rankPill && $('end-rank-delta')) {
    if (isRanked && rankOutcome) {
      rankPill.classList.remove('hidden');
      const sign = rankOutcome.delta > 0 ? `+${rankOutcome.delta}` : `${rankOutcome.delta}`;
      $('end-rank-delta').textContent = `${sign} Estrela (${rankOutcome.afterInfo.icon} ${rankOutcome.afterInfo.name} ${rankOutcome.afterInfo.division} · ★${rankOutcome.afterInfo.starsInDivision}/5)`;
    } else {
      rankPill.classList.add('hidden');
    }
  }

  const box = $('end-card-box');
  box.classList.toggle('defeat', !won);
  $('end-trophy').textContent = won ? '🏆' : '💀';
  $('end-title').textContent = won ? 'VITÓRIA DO TIME AZUL!' : 'DERROTA!';
  $('end-subtitle').textContent = won
    ? `Você e seu time dominaram a partida ${matchConfig.mode.toUpperCase()}!`
    : `O Time Vermelho venceu a rodada ${matchConfig.mode.toUpperCase()}.`;

  $('end-xp').textContent = `+${accXp} XP Conta`;
  $('end-cxp').textContent = `+${clsXp} XP Classe`;
  $('end-gold').textContent = `+${goldReward} Ouro`;
  $('end-dmg').textContent = `${Math.round(getLocalCombatant()?.matchStats?.damageDealt ?? totalDamageDealt)} Dano`;
  renderMatchStats(won);

  const enemyName = matchConfig.mainEnemyName || 'Rival_1';
  const alreadyFriend = playerState.friends.includes(enemyName);
  const addBtn = $('btn-end-add-friend');
  addBtn.disabled = alreadyFriend;
  addBtn.textContent = alreadyFriend ? `✓ ${enemyName} Adicionado` : `➕ Adicionar ${enemyName}`;

  if (won) {
    sfx.play('victory');
    spawnConfettiBurst();
  } else {
    sfx.play('defeat');
  }

  $('end-modal').classList.remove('hidden');
}

$('btn-end-close').onclick = () => { sfx.play('click'); closeEndScreen(); };
$('btn-end-rematch').onclick = async () => {
  sfx.play('click');
  if (onlineMatch) {
    await returnToLobby();
    selectedQueueOpponent = 'players';
    updateFindMatchButtonLabel();
    triggerMatchmaking();
  } else {
    startMatch(matchConfig);
  }
};
$('btn-end-add-friend').onclick = () => {
  const enemyName = matchConfig.mainEnemyName || 'Rival_1';
  if (!playerState.friends.includes(enemyName)) {
    sfx.play('skill');
    playerState.friends.push(enemyName);
    saveState();
    $('btn-end-add-friend').disabled = true;
    $('btn-end-add-friend').textContent = `✓ ${enemyName} Adicionado`;
    showToast(`🤝 ${enemyName} adicionado aos amigos!`);
  }
};
$('btn-end-next-match').onclick = async () => {
  const wasOnlineMatch = !!matchConfig.isOnline;
  await returnToLobby();
  if (wasOnlineMatch) selectedQueueOpponent = 'players';
  updateFindMatchButtonLabel();
  triggerMatchmaking();
};
$('btn-end-lobby').onclick = () => { sfx.play('click'); returnToLobby(); };

function updateCamera(dt) {
  const me = getLocalCombatant();
  if (!me) return;
  const viewW = W / viewZoom;
  const viewH = H / viewZoom;
  const focusX = me.hp > 0 ? me.x + me.facing * 165 : WORLD_W * 0.5;
  const focusY = me.hp > 0 ? me.y - 25 : GROUND - 120;
  const targetCamX = Math.max(0, Math.min(WORLD_W - viewW, focusX - viewW * 0.46));
  const targetCamY = Math.max(0, Math.min(WORLD_H - viewH, focusY - viewH * 0.58));
  camX += (targetCamX - camX) * Math.min(1, dt * 6.5);
  camY += (targetCamY - camY) * Math.min(1, dt * 6.5);
}

function drawArena() {
  ctx.save();
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    shake *= 0.84;
  } else shake = 0;

  // Aplica zoom amplo mantendo resolução interna 1280x640
  ctx.save();
  ctx.scale(viewZoom, viewZoom);
  drawBackground();

  // Renderiza o mundo com deslocamento da câmera
  ctx.save();
  ctx.translate(-camX, -camY);
  drawTerrain();
  drawTraps();
  drawAim();
  drawEffects();
  combatants.forEach(drawArenaCombatant);
  drawProjectiles();
  ctx.restore();
  ctx.restore();

  drawMiniMap();

  if (flashAlpha > 0.01) {
    ctx.fillStyle = `rgba(255, 240, 200, ${flashAlpha})`;
    ctx.fillRect(0, 0, W, H);
    flashAlpha *= 0.82;
  }
  ctx.restore();
}

let prev = performance.now();
let lastHudUpdateAt = 0;
let lastLobbyPreviewAt = 0;
function loop(now) {
  const dt = Math.min((now - prev) / 1000, 0.033);
  prev = now;

  if (!inArena) {
    previewAnimTime += dt;
    const pCanvas = $('preview-canvas');
    if (pCanvas && now - lastLobbyPreviewAt >= 33) {
      lastLobbyPreviewAt = now;
      const pctx = pCanvas.getContext('2d');
      pctx.clearRect(0, 0, pCanvas.width, pCanvas.height);
      const cls = CLASSES[playerState.selectedClass];
      pctx.fillStyle = 'rgba(13,21,38,0.35)';
      pctx.beginPath();
      pctx.ellipse(140, 166, 42, 10, 0, 0, Math.PI * 2);
      pctx.fill();
      const customPreviewDrawn = window.ArenaCharacters?.drawForCombatant?.(pctx, {
        classId: playerState.selectedClass, x: 140, y: 126, hp: 1,
        facing: 1, vx: 0, onGround: true, idleAnim: previewAnimTime * 3.8
      }) === true;
      if (!customPreviewDrawn) drawCartoonHero(pctx, 140, 126, {
        classColor: cls.color,
        facing: 1,
        aimAngle: 0.35 + Math.sin(previewAnimTime * 1.8) * 0.14,
        idleAnim: previewAnimTime * 3.8,
        onGround: true,
        equipped: playerState.equipped
      });
    }
    if (now - lastLobbyPreviewAt >= 33) {
      lastLobbyPreviewAt = now;
      renderInventoryPreviewHero();
    }
  } else {
    if (onlineMatch && !onlineMatch.isHost && onlinePendingState) {
      const packet = onlinePendingState;
      onlinePendingState = null;
      applyOnlineStateNow(packet);
    }
    if (hitstop > 0) {
      hitstop -= dt;
      drawArena();
      requestAnimationFrame(loop);
      return;
    }

    // Atualiza cooldown das poções na partida
    for (const k of Object.keys(potionCooldowns)) {
      if (potionCooldowns[k] > 0) potionCooldowns[k] = Math.max(0, potionCooldowns[k] - dt * 1000);
    }

    if (!gameOver) {
      if (onlineMatch?.authoritative) {
        updateEffects(dt);
        updateAuthoritativeInterpolation(dt);
        updateCamera(dt);
        if (now - onlineLastInputAt >= 33) {
          onlineLastInputAt = now;
          const packet = {
            move: (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) || awVirtualMoveX,
            aimAngle: dragAim.angle, power: dragAim.power,
            fire: !!onlinePendingActions.shootOnce || awVirtualFire,
            jump: !!onlinePendingActions.jump, dash: !!onlinePendingActions.dash,
            skillSlot: onlinePendingActions.skillSlot
          };
          onlinePendingActions = { jump: false, dash: false, shootOnce: false, skillSlot: null };
          window.arenaBattleSync?.sendInput(packet).catch(() => {});
        }
      } else if (onlineMatch && !onlineMatch.isHost) {
        updateEffects(dt);
        updateCamera(dt);
        if (onlinePendingActions.jump || onlinePendingActions.dash || onlinePendingActions.shootOnce || onlinePendingActions.skillSlot !== null ||
            Math.abs(awVirtualMoveX) > 0.01 || keys.KeyA || keys.KeyD || keys.ArrowLeft || keys.ArrowRight || dragging || awVirtualFire) {
          if (now - onlineLastInputAt >= 80) {
            onlineLastInputAt = now;
            const packet = {
              move: (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) || awVirtualMoveX,
              aimAngle: dragAim.angle, power: dragAim.power,
              fire: !!onlinePendingActions.shootOnce || awVirtualFire,
              jump: !!onlinePendingActions.jump, dash: !!onlinePendingActions.dash,
              skillSlot: onlinePendingActions.skillSlot
            };
            onlinePendingActions = { jump: false, dash: false, shootOnce: false, skillSlot: null };
            window.arenaBattleSync?.sendInput(packet).catch(() => {});
          }
        } else if (now - onlineLastInputAt >= 100) {
          onlineLastInputAt = now;
          window.arenaBattleSync?.sendInput({ move: 0, aimAngle: dragAim.angle, power: dragAim.power, fire: false }).catch(() => {});
        }
      } else {
        if (onlineMatch?.isHost) {
          const remote = combatants.find(c => c.id === onlineMatch.remoteCombatantId);
          if (Date.now() - onlineLastRemoteInputAt >= 300) {
            onlineRemoteInput.move = 0;
            onlineRemoteInput.fire = false;
            onlineRemoteInput._previousFire = false;
          }
        }
        if (awVirtualFire && (!onlineMatch || (onlineMatch.isHost && !onlineMatch.authoritative))) fire(getLocalCombatant());
        combatants.forEach(c => updateCombatant(c, dt));
        updateProjectiles(dt);
        updateEffects(dt);
        updateCamera(dt);
        if (onlineMatch?.isHost && now - onlineLastStateAt >= 50) {
          onlineLastStateAt = now;
          queueOnlineStateBroadcast();
        }
      }

      if (!onlineMatch || (onlineMatch.isHost && !onlineMatch.authoritative)) {
        windTimer -= dt;
        if (windTimer <= 0) changeWind();

        const blueAlive = combatants.filter(c => c.team === 0 && c.hp > 0).length;
        const redAlive = combatants.filter(c => c.team === 1 && c.hp > 0).length;
        if (blueAlive === 0 || redAlive === 0) {
          gameOver = true;
          showEndScreen(blueAlive > 0);
        }
      }
    } else {
      updateEffects(dt);
      if (onlineMatch?.isHost && now - onlineLastStateAt >= 100) {
        onlineLastStateAt = now;
        queueOnlineStateBroadcast();
      }
    }

    drawArena();
    // O canvas continua renderizando em todo requestAnimationFrame (meta 60 FPS).
    // Atualizações de DOM/HUD a 10 Hz evitam reconstruir listas e textos 60 vezes/s.
    if (now - lastHudUpdateAt >= 100) {
      lastHudUpdateAt = now;
      updateHud();
    }
  }
  requestAnimationFrame(loop);
}

let activeAimPointerId = null;

function screenPos(e) {
  const r = canvas.getBoundingClientRect();
  const viewX = (((e.clientX - r.left) * W) / r.width) / viewZoom;
  const viewY = (((e.clientY - r.top) * H) / r.height) / viewZoom;
  return { x: viewX + camX, y: viewY + camY };
}
canvas.addEventListener('pointermove', e => {
  if (activeAimPointerId !== null && e.pointerId !== activeAimPointerId) return;
  mouse = screenPos(e);
});
canvas.addEventListener('pointerdown', e => {
  // No celular, mirar e disparar exclusivamente pelo joystick direito.
  if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
  if (awEditorActive) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (gameOver || !inArena || activeAimPointerId !== null) return;
  activeAimPointerId = e.pointerId;
  mouse = screenPos(e);
  dragging = true;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
});
function finishAimPointer(e) {
  if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
  if (!dragging || (activeAimPointerId !== null && e.pointerId !== activeAimPointerId)) return;
  mouse = screenPos(e);
  dragAim.angle = getAim();
  dragAim.power = getDragPower();
  dragging = false;
  activeAimPointerId = null;
  if (onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative)) onlinePendingActions.shootOnce = true;
  else fire(getLocalCombatant());
}
canvas.addEventListener('pointerup', finishAimPointer);
canvas.addEventListener('pointercancel', finishAimPointer);

function bindHoldTouch(btnId, keyCode) {
  const el = $(btnId);
  if (!el) return;
  const press = e => {
    e.preventDefault();
    keys[keyCode] = true;
    el.classList.add('pressed');
  };
  const release = e => {
    if (e) e.preventDefault();
    keys[keyCode] = false;
    el.classList.remove('pressed');
  };
  el.addEventListener('pointerdown', press);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('pointerleave', release);
}
bindHoldTouch('btn-touch-left', 'ArrowLeft');
bindHoldTouch('btn-touch-right', 'ArrowRight');

if ($('btn-touch-jump')) {
  $('btn-touch-jump').addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!inArena || gameOver) return;
    $('btn-touch-jump').classList.add('pressed');
    jump();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => {
    $('btn-touch-jump').addEventListener(ev, () => $('btn-touch-jump').classList.remove('pressed'));
  });
}
if ($('btn-touch-dash')) {
  $('btn-touch-dash').addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!inArena || gameOver) return;
    $('btn-touch-dash').classList.add('pressed');
    dash();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => {
    $('btn-touch-dash').addEventListener(ev, () => $('btn-touch-dash').classList.remove('pressed'));
  });
}

function performJump(p) {
  if (!p || p.hp <= 0) return;
  if (p.onGround || p.coyoteTime > 0) {
    p.vy = -515; p.onGround = false; p.coyoteTime = 0; p.jumpsLeft = 1;
    p.squashX = 0.78; p.squashY = 1.28;
    sfx.play('jump');
  } else if (p.jumpsLeft > 0) {
    p.vy = -460; p.jumpsLeft = 0;
    p.squashX = 0.8; p.squashY = 1.24;
    sfx.play('jump');
  }
}
function performDash(p, direction = 0) {
  if (!p || p.hp <= 0 || p.dashCooldown > 0) return;
  const dir = direction || (p.id === localCombatantId && (keys.KeyA || keys.ArrowLeft) ? -1 : p.id === localCombatantId && (keys.KeyD || keys.ArrowRight) ? 1 : p.facing);
  p.dashTime = DASH_DURATION;
  p.dashCooldown = p.dashMaxCd;
  p.invuln = 260;
  p.vx = dir * (p.stats.actualPxSpeed * 2.5);
  p.vy = Math.min(p.vy, -45);
  sfx.play('dash');
}
function jump() {
  if (onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative)) { onlinePendingActions.jump = true; return; }
  performJump(getLocalCombatant());
}
function dash() {
  if (onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative)) { onlinePendingActions.dash = true; return; }
  const p = getLocalCombatant();
  performDash(p);
}

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!inArena || gameOver) return;
  if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) { e.preventDefault(); if (!e.repeat) jump(); }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (!e.repeat) dash(); }
  if (e.code === 'Digit1') onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative) ? onlinePendingActions.skillSlot = 0 : castSkillSlot(getLocalCombatant(), 0);
  if (e.code === 'Digit2') onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative) ? onlinePendingActions.skillSlot = 1 : castSkillSlot(getLocalCombatant(), 1);
  if (e.code === 'Digit3') onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative) ? onlinePendingActions.skillSlot = 2 : castSkillSlot(getLocalCombatant(), 2);
  if (e.code === 'Digit4') onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative) ? onlinePendingActions.skillSlot = 3 : castSkillSlot(getLocalCombatant(), 3);
  if (e.code === 'Digit5') onlineMatch && (!onlineMatch.isHost || onlineMatch.authoritative) ? onlinePendingActions.skillSlot = 4 : castSkillSlot(getLocalCombatant(), 4);
  if (e.code === 'KeyQ') usePotionSlot(0);
  if (e.code === 'KeyE') usePotionSlot(1);
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => {
  Object.keys(keys).forEach(k => { keys[k] = false; });
  dragging = false;
  activeAimPointerId = null;
});


// ================= JANELAS MODAIS DO LOBBY (1 TELA ÚNICA SEM ROLAGEM) =================
document.querySelectorAll('[data-open-modal]').forEach(btn => {
  btn.onclick = () => {
    sfx.play('click');
    const modal = $(btn.dataset.openModal);
    if (modal) modal.classList.remove('hidden');
  };
});
document.querySelectorAll('[data-close-modal]').forEach(btn => {
  btn.onclick = () => {
    sfx.play('click');
    const modal = $(btn.dataset.closeModal);
    if (modal) modal.classList.add('hidden');
  };
});
document.querySelectorAll('.lobby-modal-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) {
      sfx.play('click');
      backdrop.classList.add('hidden');
    }
  });
});

// ================= CONTROLES JOYSTICK / SETAS, ATIRAR & EDITOR ESTILO FREE FIRE (5 BOTÕES LIVRES) =================
const AW_HUD_KEY = 'arena_wars_hud_v2';
const AW_DEFAULT_HUD_CFG = {
  moveStyle: 'joystick',
  move:   { xPct: 6,  yPct: 62, scale: 1.0, alpha: 0.88 },
  fire:   { xPct: 83, yPct: 62, scale: 1.0, alpha: 0.88 },
  jump:   { xPct: 74, yPct: 76, scale: 1.0, alpha: 0.88 },
  dash:   { xPct: 77, yPct: 54, scale: 1.0, alpha: 0.88 },
  hotbar: { xPct: 2,  yPct: 12, scale: 0.82, alpha: 0.88 },
  skill0: { xPct: 67, yPct: 49, scale: 1.0, alpha: 0.95 },
  skill1: { xPct: 73, yPct: 39, scale: 1.0, alpha: 0.95 },
  skill2: { xPct: 82, yPct: 35, scale: 1.0, alpha: 0.95 },
  skill3: { xPct: 91, yPct: 40, scale: 1.0, alpha: 0.95 },
  skill4: { xPct: 92, yPct: 51, scale: 1.0, alpha: 0.95 }
};

const AW_HUD_NAMES = {
  move: 'Andar',
  jump: 'Pular',
  dash: 'Dash',
  hotbar: 'Poções & Passiva',
  fire: 'Mira & Disparo',
  skill0: 'Habilidade 1',
  skill1: 'Habilidade 2',
  skill2: 'Habilidade 3',
  skill3: 'Habilidade 4',
  skill4: 'Habilidade 5'
};

let awHudCfg = loadAwHudCfg();
// Migração única: elevar o joystick esquerdo para alinhar com o joystick de tiro.
try {
  if (!localStorage.getItem('arena_wars_hud_move_aligned_v1')) {
    if (Math.abs((awHudCfg.move?.yPct ?? 62) - 72) < 0.1) awHudCfg.move.yPct = 62;
    saveAwHudCfg();
    localStorage.setItem('arena_wars_hud_move_aligned_v1', '1');
  }
} catch (_) {}
let awEditorActive = false;
let awEditorTarget = 'move';
let awEditorWasInArena = false;
let awVirtualMoveX = 0;

function loadAwHudCfg() {
  try {
    const raw = localStorage.getItem(AW_HUD_KEY);
    if (!raw) return JSON.parse(JSON.stringify(AW_DEFAULT_HUD_CFG));
    const p = JSON.parse(raw);
    return {
      moveStyle: p.moveStyle === 'arrows' ? 'arrows' : 'joystick',
      move:   { ...AW_DEFAULT_HUD_CFG.move,   ...(p.move || {}) },
      fire:   { ...AW_DEFAULT_HUD_CFG.fire,   ...(p.fire || {}) },
      jump:   { ...AW_DEFAULT_HUD_CFG.jump,   ...(p.jump || {}) },
      dash:   { ...AW_DEFAULT_HUD_CFG.dash,   ...(p.dash || {}) },
      hotbar: { ...AW_DEFAULT_HUD_CFG.hotbar, ...(p.hotbar || {}) },
      skill0: { ...AW_DEFAULT_HUD_CFG.skill0, ...(p.skill0 || {}) },
      skill1: { ...AW_DEFAULT_HUD_CFG.skill1, ...(p.skill1 || {}) },
      skill2: { ...AW_DEFAULT_HUD_CFG.skill2, ...(p.skill2 || {}) },
      skill3: { ...AW_DEFAULT_HUD_CFG.skill3, ...(p.skill3 || {}) },
      skill4: { ...AW_DEFAULT_HUD_CFG.skill4, ...(p.skill4 || {}) }
    };
  } catch (e) {
    return JSON.parse(JSON.stringify(AW_DEFAULT_HUD_CFG));
  }
}

function saveAwHudCfg() {
  try { localStorage.setItem(AW_HUD_KEY, JSON.stringify(awHudCfg)); } catch (e) {}
}

function applySingleHudItem(el, cfg, isSelected) {
  if (!el || !cfg) return;
  el.style.left = `${cfg.xPct}%`;
  el.style.top = `${cfg.yPct}%`;
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.opacity = String(cfg.alpha);
  el.style.transform = `scale(${cfg.scale})`;
  el.classList.toggle('aw-hud-selected', isSelected);
}

function applyAwHudVisuals() {
  const moveEl = $('aw-hud-move');
  const joy = $('aw-joystick-pad');
  const arrows = $('aw-arrows-pad');
  const jumpBtn = $('btn-touch-jump');
  const dashBtn = $('btn-touch-dash');
  const hotbarEl = $('arena-hotbar');
  const fireEl = $('aw-fire-joystick');
  const skillEls = [0,1,2,3,4].map(i => $(`aw-skill-orb-${i}`));

  const isArrows = awHudCfg.moveStyle === 'arrows';
  if (joy) joy.style.display = isArrows ? 'none' : 'flex';
  if (arrows) arrows.style.display = isArrows ? 'flex' : 'none';

  applySingleHudItem(moveEl,   awHudCfg.move,   awEditorActive && awEditorTarget === 'move');
  applySingleHudItem(fireEl,   awHudCfg.fire,   awEditorActive && awEditorTarget === 'fire');
  applySingleHudItem(jumpBtn,  awHudCfg.jump,   awEditorActive && awEditorTarget === 'jump');
  applySingleHudItem(dashBtn,  awHudCfg.dash,   awEditorActive && awEditorTarget === 'dash');
  applySingleHudItem(hotbarEl, awHudCfg.hotbar, awEditorActive && awEditorTarget === 'hotbar');
  skillEls.forEach((el, i) => applySingleHudItem(el, awHudCfg[`skill${i}`], awEditorActive && awEditorTarget === `skill${i}`));

  if ($('hud-move-style-select')) $('hud-move-style-select').value = awHudCfg.moveStyle;
  if ($('hud-style-badge')) $('hud-style-badge').textContent = isArrows ? 'SETAS' : 'JOYSTICK';

  document.querySelectorAll('[data-editor-pick]').forEach(b => {
    b.classList.toggle('active', b.dataset.editorPick === awEditorTarget);
  });

  const cur = awHudCfg[awEditorTarget] || awHudCfg.move;
  if ($('aw-editor-target-name')) $('aw-editor-target-name').textContent = AW_HUD_NAMES[awEditorTarget] || 'Andar';
  if ($('aw-editor-scale')) $('aw-editor-scale').value = String(Math.round(cur.scale * 100));
  if ($('aw-editor-alpha')) $('aw-editor-alpha').value = String(Math.round(cur.alpha * 100));
  if ($('aw-editor-scale-val')) $('aw-editor-scale-val').textContent = `${Math.round(cur.scale * 100)}%`;
  if ($('aw-editor-alpha-val')) $('aw-editor-alpha-val').textContent = `${Math.round(cur.alpha * 100)}%`;
}

function bindAwJoystickEvents() {
  const pad = $('aw-joystick-pad');
  const knob = $('aw-joystick-knob');
  if (!pad || !knob) return;
  let pid = null;
  const maxR = 32;

  const moveKnob = (cx, cy) => {
    const r = pad.getBoundingClientRect();
    let dx = cx - (r.left + r.width / 2);
    let dy = cy - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    awVirtualMoveX = Math.max(-1, Math.min(1, dx / maxR));
  };

  const resetKnob = () => {
    pid = null;
    knob.style.transform = 'translate(0px, 0px)';
    awVirtualMoveX = 0;
  };

  pad.addEventListener('pointerdown', e => {
    if (awEditorActive) return;
    e.preventDefault();
    e.stopPropagation();
    pid = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    moveKnob(e.clientX, e.clientY);
  });
  pad.addEventListener('pointermove', e => {
    if (awEditorActive || e.pointerId !== pid) return;
    moveKnob(e.clientX, e.clientY);
  });
  pad.addEventListener('pointerup', e => { if (e.pointerId === pid) resetKnob(); });
  pad.addEventListener('pointercancel', resetKnob);
}

let awVirtualFire = false;
let awVirtualAimActive = false;
function bindAwFireJoystick() {
  const root = $('aw-fire-joystick');
  const pad = root?.querySelector('.aw-fire-joystick-pad');
  const knob = $('aw-fire-joystick-knob');
  if (!root || !pad || !knob) return;
  let pid = null;
  const maxR = 43;
  const update = (cx, cy) => {
    const r = pad.getBoundingClientRect();
    let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx *= maxR / dist; dy *= maxR / dist; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    if (Math.hypot(dx, dy) > 7) {
      dragAim.angle = Math.atan2(-dy, dx);
      dragAim.power = Math.max(22, Math.min(100, 22 + (Math.hypot(dx, dy) / maxR) * 78));
      awVirtualAimActive = true;
    }
  };
  const release = e => {
    if (e && pid !== null && e.pointerId !== pid) return;
    const hadAimPress = pid !== null;
    pid = null;
    awVirtualFire = false;
    awVirtualAimActive = false;
    knob.style.transform = 'translate(0px, 0px)';
    root.classList.remove('pressed');
    // O joystick apenas mira enquanto pressionado. O tiro acontece uma única vez ao soltar.
    if (hadAimPress && (!e || e.type === 'pointerup') && !awEditorActive && inArena && !gameOver) {
      if (onlineMatch) onlinePendingActions.shootOnce = true;
      else fire(getLocalCombatant());
    }
  };
  pad.addEventListener('pointerdown', e => {
    if (awEditorActive || !inArena || gameOver) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    pid = e.pointerId; awVirtualFire = false; awVirtualAimActive = true; root.classList.add('pressed');
    try { pad.setPointerCapture(e.pointerId); } catch (_) {}
    update(e.clientX, e.clientY);
  });
  pad.addEventListener('pointermove', e => {
    if (pid === null || e.pointerId !== pid) return;
    e.preventDefault(); e.stopPropagation(); update(e.clientX, e.clientY);
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(type => pad.addEventListener(type, release));
}

function bindAwHudDrag(el, key) {
  if (!el) return;
  let draggingHud = false;
  let dragPid = null;
  let grabOffsetX = 0;
  let grabOffsetY = 0;

  el.addEventListener('pointerdown', e => {
    if (!awEditorActive) return;
    e.preventDefault();
    e.stopPropagation();
    awEditorTarget = key;
    draggingHud = true;
    dragPid = e.pointerId;
    const rect = el.getBoundingClientRect();
    grabOffsetX = e.clientX - rect.left;
    grabOffsetY = e.clientY - rect.top;
    el.setPointerCapture(e.pointerId);
    applyAwHudVisuals();
  });

  el.addEventListener('pointermove', e => {
    if (!awEditorActive || !draggingHud || e.pointerId !== dragPid) return;
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const newLeft = e.clientX - grabOffsetX;
    const newTop = e.clientY - grabOffsetY;
    awHudCfg[key].xPct = Math.max(0, Math.min(92, (newLeft / vw) * 100));
    awHudCfg[key].yPct = Math.max(0, Math.min(90, (newTop / vh) * 100));
    applyAwHudVisuals();
  });

  const end = e => {
    if (e.pointerId === dragPid) { draggingHud = false; dragPid = null; }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

function renderEditorPreviewHotbarIfEmpty() {
  const hb = $('arena-hotbar');
  if (!hb || hb.children.length > 0) return;
  hb.innerHTML = `<div class="hb-slot passive"><span class="hb-key">P</span><span class="hb-icon">🧬</span></div><div class="hb-slot potion-slot"><span class="hb-key">Q</span><span class="hb-icon">🧪</span></div><div class="hb-slot potion-slot"><span class="hb-key">E</span><span class="hb-icon">🧪</span></div>`;
}

function openAwHudEditor() {
  awEditorActive = true;
  awEditorWasInArena = inArena;
  awVirtualMoveX = 0;
  renderEditorPreviewHotbarIfEmpty();
  document.body.classList.add('in-match-fullscreen');
  document.body.classList.add('editing-hud-mode');
  if ($('lobby-view')) $('lobby-view').classList.add('hidden');
  if ($('arena-view')) $('arena-view').classList.remove('hidden');
  if ($('aw-hud-editor-bar')) $('aw-hud-editor-bar').classList.remove('hidden');
  applyAwHudVisuals();
}

function closeAwHudEditor(save = true) {
  if (save) saveAwHudCfg();
  awEditorActive = false;
  document.body.classList.remove('editing-hud-mode');
  if ($('aw-hud-editor-bar')) $('aw-hud-editor-bar').classList.add('hidden');
  if (!awEditorWasInArena) {
    document.body.classList.remove('in-match-fullscreen');
    if ($('arena-view')) $('arena-view').classList.add('hidden');
    if ($('lobby-view')) $('lobby-view').classList.remove('hidden');
  }
  applyAwHudVisuals();
}

if ($('hud-move-style-select')) {
  $('hud-move-style-select').onchange = e => {
    sfx.play('click');
    awHudCfg.moveStyle = e.target.value === 'arrows' ? 'arrows' : 'joystick';
    saveAwHudCfg();
    applyAwHudVisuals();
  };
}
if ($('btn-open-hud-editor')) $('btn-open-hud-editor').onclick = () => { sfx.play('click'); openAwHudEditor(); };
if ($('btn-reset-hud-layout')) {
  $('btn-reset-hud-layout').onclick = () => {
    sfx.play('click');
    awHudCfg = JSON.parse(JSON.stringify(AW_DEFAULT_HUD_CFG));
    saveAwHudCfg();
    applyAwHudVisuals();
    showToast('↺ Layout dos controles restaurado!');
  };
}
document.querySelectorAll('[data-editor-pick]').forEach(btn => {
  btn.onclick = () => {
    sfx.play('click');
    awEditorTarget = btn.dataset.editorPick;
    applyAwHudVisuals();
  };
});
if ($('aw-editor-scale')) {
  $('aw-editor-scale').oninput = e => {
    awHudCfg[awEditorTarget].scale = Number(e.target.value) / 100;
    applyAwHudVisuals();
  };
}
if ($('aw-editor-alpha')) {
  $('aw-editor-alpha').oninput = e => {
    awHudCfg[awEditorTarget].alpha = Number(e.target.value) / 100;
    applyAwHudVisuals();
  };
}
if ($('aw-editor-reset')) {
  $('aw-editor-reset').onclick = () => {
    sfx.play('click');
    awHudCfg = JSON.parse(JSON.stringify(AW_DEFAULT_HUD_CFG));
    saveAwHudCfg();
    applyAwHudVisuals();
    showToast('↺ Posições padrão restauradas!');
  };
}
if ($('aw-editor-save')) $('aw-editor-save').onclick = () => { sfx.play('victory'); closeAwHudEditor(true); showToast('✓ HUD estilo Free Fire salvo!'); };

bindAwJoystickEvents();
bindAwFireJoystick();
bindAwHudDrag($('aw-hud-move'), 'move');
bindAwHudDrag($('aw-fire-joystick'), 'fire');
bindAwHudDrag($('btn-touch-jump'), 'jump');
bindAwHudDrag($('btn-touch-dash'), 'dash');
bindAwHudDrag($('arena-hotbar'), 'hotbar');
applyAwHudVisuals();

// API pública mínima para iniciar e sincronizar uma batalha online 1v1.
function serializeOnlineState() {
  // Não transmite dados estáticos (atributos, equipamentos e árvore de habilidades)
  // a cada atualização: isso reduz o tamanho dos pacotes e evita travadas no PC.
  const dynamicKeys = [
    'id', 'x', 'y', 'vx', 'vy', 'hp', 'ghostHp', 'maxHp', 'facing',
    'aimAngle', 'aimPower', 'onGround', 'wasOnGround', 'coyoteTime',
    'jumpsLeft', 'slopeAngle', 'lastShotTime', 'ammo', 'reloadTimer', 'dashTime', 'dashCooldown',
    'dashMaxCd', 'invuln', 'walkAnim', 'idleAnim', 'squashX', 'squashY',
    'recoil', 'hurtFlash', 'tilt', 'combo', 'guaranteedCrit', 'damageMult', 'magicCastUntil',
    'bonusRadius', 'shieldTimer', 'atkPotionTimer', 'spdPotionTimer', 'meleeTimer',
    'trapHitCooldown', 'isRemoteHuman'
  ];
  return {
    combatants: combatants.map(c => {
      const snapshot = {};
      for (const key of dynamicKeys) if (c[key] !== undefined) snapshot[key] = c[key];
      if (Array.isArray(c.activeBar)) snapshot.activeBar = c.activeBar.map(sk => ({ id: sk.id, cdRemaining: sk.cdRemaining }));
      return snapshot;
    }),
    projectiles: projectiles.map(p => ({ ...p })),
    wind, windTimer, gameOver, currentTerrainPixels, initialTerrainPixels
  };
}
function queueOnlineStateBroadcast() {
  if (!onlineMatch?.isHost || !window.arenaBattleSync) return;
  // Mantém no máximo um envio ativo. Se a rede atrasar, substitui o pacote pendente
  // pelo estado mais recente em vez de acumular envios e congelar a interface.
  onlineStateSendQueued = { state: serializeOnlineState(), revision: ++onlineRevision };
  if (onlineStateSendInFlight) return;
  onlineStateSendInFlight = true;
  const sendNext = async () => {
    try {
      while (onlineStateSendQueued) {
        const next = onlineStateSendQueued;
        onlineStateSendQueued = null;
        await window.arenaBattleSync.broadcastState(next.state, next.revision);
      }
    } catch (error) {
      console.warn('[Arena Wars] Falha ao sincronizar estado:', error);
    } finally {
      onlineStateSendInFlight = false;
      if (onlineStateSendQueued) queueOnlineStateBroadcast();
    }
  };
  sendNext();
}
function applyOnlineState(packet) {
  if (!onlineMatch || onlineMatch.isHost || !packet?.state ||
      packet.host_id !== onlineMatch.hostId || packet.room_id !== onlineMatch.roomId) return;
  const revision = Number(packet.revision) || Number(packet.sent_at) || 0;
  if (revision && revision <= onlineLastAppliedRevision) return;
  if (!onlinePendingState || revision >= (Number(onlinePendingState.revision) || Number(onlinePendingState.sent_at) || 0)) {
    onlinePendingState = packet;
  }
}
function applyOnlineStateNow(packet) {
  if (!onlineMatch || onlineMatch.isHost || !packet?.state ||
      packet.host_id !== onlineMatch.hostId || packet.room_id !== onlineMatch.roomId) return;
  const revision = Number(packet.revision) || Number(packet.sent_at) || 0;
  if (revision && revision <= onlineLastAppliedRevision) return;
  if (revision) onlineLastAppliedRevision = revision;
  const state = packet.state;
  if (Array.isArray(state.combatants)) {
    state.combatants.forEach(snapshot => {
      const target = combatants.find(c => c.id === snapshot.id);
      if (!target) return;
      Object.assign(target, snapshot);
      if (Array.isArray(snapshot.activeBar) && Array.isArray(target.activeBar)) {
        snapshot.activeBar.forEach(skill => {
          const current = target.activeBar.find(item => item.id === skill.id);
          if (current && Number.isFinite(skill.cdRemaining)) current.cdRemaining = skill.cdRemaining;
        });
      }
    });
  }
  if (Array.isArray(state.projectiles)) projectiles = state.projectiles;
  if (Number.isFinite(state.wind)) wind = state.wind;
  if (Number.isFinite(state.windTimer)) windTimer = state.windTimer;
  if (Number.isFinite(state.currentTerrainPixels)) currentTerrainPixels = state.currentTerrainPixels;
  if (Number.isFinite(state.initialTerrainPixels)) initialTerrainPixels = state.initialTerrainPixels;
  // Cada cliente acompanha seu próprio personagem; importar a câmera do host fazia a tela do celular tremer ao alternar com updateCamera() local.
  if (state.gameOver && !gameOver) {
    gameOver = true;
    const me = getLocalCombatant();
    showEndScreen(!!me && me.hp > 0);
  }
}
function activateAuthoritative(packet) {
  if (!onlineMatch || packet?.roomId !== onlineMatch.roomId) return;
  onlineMatch.authoritative = true;
  onlinePendingState = null;
  onlineLastAppliedRevision = 0;
  onlineLastTerrainEventId = 0;
  onlineLastVisualEventId = 0;
  onlineLastInputAt = 0;
  showToast('Servidor oficial conectado: a arena agora é simulada pelo seu computador.');
}
function updateAuthoritativeInterpolation(dt) {
  // O servidor envia 30 quadros/s; a renderização local pode rodar a 60/120 FPS.
  // Suaviza somente a posição visual, sem executar física nem alterar o estado do servidor.
  // Resposta mais rápida: reduz o atraso visual sem deixar os movimentos bruscos.
  const alpha = 1 - Math.exp(-Math.min(dt, 0.05) * 36);
  for (const player of combatants) {
    if (!player._netPositionReady) continue;
    // Compensa uma pequena fração do intervalo entre snapshots (30 Hz).
    const targetX = player._netX + (player._netVX || 0) * 0.018;
    const targetY = player._netY + (player._netVY || 0) * 0.018;
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    if (Math.abs(dx) > 260 || Math.abs(dy) > 180) {
      player.x = targetX;
      player.y = targetY;
    } else {
      player.x += dx * alpha;
      player.y += dy * alpha;
    }
  }
}
function applyAuthoritativeState(state) {
  if (!onlineMatch?.authoritative || !state || state.roomId !== onlineMatch.roomId) return;
  if (Number(state.revision) <= onlineLastAppliedRevision) return;
  onlineLastAppliedRevision = Number(state.revision) || onlineLastAppliedRevision;
  if (Array.isArray(state.combatants)) {
    for (const snapshot of state.combatants) {
      const target = combatants.find(c => c.id === snapshot.id);
      if (!target) continue;
      const previousKills = target.matchStats?.kills || 0;
      const { activeBar: serverBar, x: serverX, y: serverY, ...dynamicState } = snapshot;
      // Inicializa sem salto e, nos quadros seguintes, aproxima a renderização do servidor.
      if (Number.isFinite(serverX) && Number.isFinite(serverY)) {
        if (!target._netPositionReady) {
          target.x = serverX;
          target.y = serverY;
          target._netPositionReady = true;
        }
        target._netX = serverX;
        target._netY = serverY;
        target._netVX = Number.isFinite(snapshot.vx) ? snapshot.vx : 0;
        target._netVY = Number.isFinite(snapshot.vy) ? snapshot.vy : 0;
      }
      Object.assign(target, dynamicState);
      if ((target.matchStats?.kills || 0) > previousKills) showKillFeed(`${target.name} conseguiu uma eliminação`);
      if (Array.isArray(serverBar) && Array.isArray(target.activeBar)) {
        for (const skillState of serverBar) {
          const localSkill = target.activeBar.find(skill => skill.id === skillState.id);
          if (localSkill && Number.isFinite(skillState.cdRemaining)) localSkill.cdRemaining = skillState.cdRemaining;
        }
      }
      target.ghostHp = Math.min(target.ghostHp ?? target.hp, target.hp);
    }
  }
  if (Array.isArray(state.projectiles)) projectiles = state.projectiles.map(p => ({ ...p, color: p.color || '#ffe066', isHumanOwner: p.ownerId === localCombatantId, trail: p.trail || [] }));
  if (Number.isFinite(state.wind)) wind = state.wind;
  if (Number.isFinite(state.windTimer)) windTimer = state.windTimer;
  if (Array.isArray(state.visualEvents)) {
    for (const event of state.visualEvents) {
      if (Number(event.id) <= onlineLastVisualEventId) continue;
      if (event.type === 'shot') {
        shockwaves.push({ x:event.x, y:event.y, r:3, maxR:18, alpha:0.9, color:event.color||'#ffe066', lineWidth:3 });
        for(let i=0;i<4;i++){const a=Math.random()*Math.PI*2,s=35+Math.random()*85;particles.push({x:event.x,y:event.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,size:2+Math.random()*2,life:0.18,maxLife:0.18,color:event.color||'#ffe066',gravity:80,bounce:false});}
      } else if (event.type === 'explosion') {
        shockwaves.push({ x:event.x, y:event.y, r:8, maxR:(event.radius||48)*1.45, alpha:0.95, color:event.color||'#ffe066', lineWidth:event.critical?6:4 });
        for(let i=0;i<28;i++){const a=Math.random()*Math.PI*2,s=65+Math.random()*260;particles.push({x:event.x,y:event.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-40,size:3+Math.random()*4,life:0.52,maxLife:0.52,color:i%2===0?(event.color||'#ffe066'):'#ffffff',gravity:260,bounce:false});}
        sfx.play('explosion',event.critical?1.25:0.95);
        if(event.critical)sfx.play('crit');
      }
      onlineLastVisualEventId=Math.max(onlineLastVisualEventId,Number(event.id)||0);
    }
  }
  if (Array.isArray(state.terrainEvents)) {
    for (const event of state.terrainEvents) {
      if (Number(event.id) <= onlineLastTerrainEventId) continue;
      carveCrater(event.x, event.y, event.radius);
      onlineLastTerrainEventId = Math.max(onlineLastTerrainEventId, Number(event.id) || 0);
    }
  }
  if (state.gameOver && !gameOver) {
    gameOver = true;
    const me = getLocalCombatant();
    showEndScreen(!!me && me.hp > 0);
  }
}
function applyAuthoritativeResult(result) {
  if (!onlineMatch?.authoritative || result?.roomId !== onlineMatch.roomId || gameOver) return;
  const me = getLocalCombatant();
  gameOver = true;
  showEndScreen(!!me && me.hp > 0);
}
function receiveOnlineInput(packet) {
  if (!onlineMatch?.isHost || packet?.user_id !== onlineMatch.remoteUserId || packet?.room_id !== onlineMatch.roomId) return;
  const data = packet.payload || {};
  onlineLastRemoteInputAt = Date.now();
  onlineRemoteInput = {
    move: Math.max(-1, Math.min(1, Number(data.move) || 0)),
    aimAngle: Number.isFinite(data.aimAngle) ? data.aimAngle : onlineRemoteInput.aimAngle,
    power: Math.max(20, Math.min(100, Number(data.power) || 72)),
    fire: !!data.fire,
    _previousFire: !!onlineRemoteInput._previousFire
  };
  const remote = combatants.find(c => c.id === onlineMatch.remoteCombatantId);
  if (!remote) return;
  if (data.fire && !onlineRemoteInput._previousFire) fire(remote);
  onlineRemoteInput._previousFire = !!data.fire;
  if (data.jump) performJump(remote);
  if (data.dash) performDash(remote, onlineRemoteInput.move);
  if (Number.isInteger(data.skillSlot) && data.skillSlot >= 0 && data.skillSlot <= 4) castSkillSlot(remote, data.skillSlot);
}
function receiveOnlineAction(action) {
  if (!action) return;
  if (action.type === 'start' && !onlineMatch && action.config) {
    const joinedRoom = window.arenaOnlineRooms?.getCurrentRoom?.();
    if (joinedRoom?.id !== action.room_id) return;
    startOnlineMatch(action.config, window.arenaOnlineUser?.id);
    return;
  }
  if (!onlineMatch || onlineMatch.isHost || action.room_id !== onlineMatch.roomId) return;
  if (action.type === 'terrain_crater') carveCrater(action.x, action.y, action.radius);
}
function startOnlineMatch(config, localUserId) {
  const players = Array.isArray(config.players) ? config.players : [];
  const host = players.find(p => p.userId === config.hostId) || players[0];
  const guest = players.find(p => p.userId !== config.hostId) || players[1];
  if (!host || !guest || players.length !== 2) throw new Error('A sala precisa ter exatamente dois jogadores para iniciar o 1v1.');
  const isHost = localUserId === config.hostId;
  onlineMatch = {
    roomId: config.roomId, hostId: config.hostId, localUserId,
    remoteUserId: isHost ? guest.userId : host.userId,
    remoteCombatantId: isHost ? 'enemy_0' : 'human_p1',
    isHost,
    authoritative: false
  };
  onlineRemoteInput = { move: 0, aimAngle: Math.PI - 0.55, power: 72, fire: false };
  onlinePendingActions = { jump: false, dash: false, shootOnce: false, skillSlot: null };
  onlineLastInputAt = 0;
  onlineLastRemoteInputAt = Date.now();
  onlineLastStateAt = 0;
  onlineRevision = 0;
  onlinePendingState = null;
  onlineLastAppliedRevision = 0;
  startMatch({
    roomName: config.roomName || 'ARENA ONLINE 1v1',
    mode: '1v1', matchType: config.matchType || 'normal',
    hostClassId: host.classId,
    balanceMode: config.balanceMode || 'standard',
    mapType: config.mapType || 'classic',
    difficulty: 'normal', isOnline: true,
    localCombatantId: isHost ? 'human_p1' : 'enemy_0',
    mainEnemyName: guest.name,
    roster: [{ team: 1, name: guest.name, classId: guest.classId || 'assassin' }]
  });
  const me = getLocalCombatant();
  if (!isHost && me) {
    const localBuild = playerState.builds[me.classId];
    if (localBuild?.actives) {
      const pool = ALL_CLASS_SKILLS[me.classId] || [];
      me.activeBar = localBuild.actives.map(id => {
        const skill = pool.find(item => item.id === id);
        return skill ? { ...skill, maxCdMs: skill.cd * 1000, cdRemaining: 0 } : null;
      }).filter(Boolean).slice(0, 5);
      renderArenaHotbar();
    }
  }
  if (me) me.name = (isHost ? host.name : guest.name) + ' · VOCÊ';
  $('p1-name').textContent = host.name;
  $('p2-name').textContent = guest.name;
  $('p1-avatar').innerHTML = renderItemIcon(CLASSES[host.classId]?.icon || '🗡️', '🗡️');
  $('p2-avatar').innerHTML = renderItemIcon(CLASSES[guest.classId]?.icon || '⚔️', '⚔️');
  showToast(isHost ? 'Conectando ao servidor oficial da arena...' : 'Conectando ao servidor oficial da arena...');
  const setupBar = (me?.activeBar || []).slice(0, 5).map(sk => ({
    id: sk.id, kind: sk.kind, cd: sk.cd, maxCdMs: sk.maxCdMs,
    mult: sk.mult, rad: sk.rad, dur: sk.dur, amount: sk.amount
  }));
  const setupStats = me?.stats ? {
    classId: me.classId,
    hp: me.stats.hp, atk: me.stats.atk, def: me.stats.def,
    actualPxSpeed: me.stats.actualPxSpeed,
    actualShotCdMs: me.stats.actualShotCdMs,
    blastRadius: me.stats.blastRadius, critChancePct: me.stats.critChancePct,
    critDmgMult: me.stats.critDmgMult, windResistMult: me.stats.windResistMult
  } : {};
  window.arenaBattleSync?.broadcastAction({ type: 'player_setup', activeBar: setupBar, stats: setupStats }).catch(error => {
    console.warn('[Arena Wars] Não foi possível enviar habilidades ao servidor:', error);
  });
}
window.arenaGame = {
  startOnlineMatch,
  applyOnlineState,
  activateAuthoritative,
  applyAuthoritativeState,
  applyAuthoritativeResult,
  receiveOnlineInput,
  receiveOnlineAction,
  isOnline: () => !!onlineMatch
};

refreshLobbyUI();
requestAnimationFrame(loop);
})();
