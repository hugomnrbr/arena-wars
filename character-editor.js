(() => {
'use strict';
const STORE = 'arena_wars_custom_characters_v1';
const CLASS_IDS = ['assassin','fighter','tank','mage'];
const $ = id => document.getElementById(id);
const readStore = () => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch (_) { return []; } };
let characters = readStore();
let selectedId = '';
let activeByClass = (() => { try { return JSON.parse(localStorage.getItem('arena_wars_active_custom_characters') || '{}'); } catch (_) { return {}; } })();
const imageCache = new Map();
const animationClocks = new WeakMap();

function saveStore() {
  localStorage.setItem(STORE, JSON.stringify(characters));
  window.ArenaCharacters?.refresh();
}
function imageFromData(src) {
  if (!src) return null;
  if (imageCache.has(src)) return imageCache.get(src);
  const img = new Image();
  img.src = src;
  imageCache.set(src, img);
  return img;
}
function currentCharacter(classId) {
  const activeId = activeByClass[classId];
  return characters.find(c => c.id === activeId && c.classId === classId && c.enabled !== false) || characters.find(c => c.classId === classId && c.enabled !== false) || null;
}
const boundsCache = new Map();
// Retângulo "do corpo" (alfa) do frame atual, ignorando 2% de pixels soltos nas bordas.
// Serve para achar a mão do personagem e prender a arma nela, em qualquer sprite/escala.
function frameBodyBounds(c, img, sx, sy, sw, sh) {
  const key = `${c.id}|${sx}|${sy}|${sw}|${sh}`;
  if (boundsCache.has(key)) return boundsCache.get(key);
  let result = null;
  try {
    const w = Math.max(1, Math.round(sw)), h = Math.max(1, Math.round(sh));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    const data = cx.getImageData(0, 0, w, h).data;
    const cols = new Uint32Array(w), rows = new Uint32Array(h);
    let total = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 40) { cols[x]++; rows[y]++; total++; }
    }
    if (total > 20) {
      const edge = (arr, from, to, step) => {
        let acc = 0; const lim = total * 0.02;
        for (let i = from; i !== to; i += step) { acc += arr[i]; if (acc > lim) return i; }
        return from;
      };
      const x0 = edge(cols, 0, w, 1), x1 = edge(cols, w - 1, -1, -1);
      const y0 = edge(rows, 0, h, 1), y1 = edge(rows, h - 1, -1, -1);
      if (x1 > x0 && y1 > y0) result = { x0: x0 / w * sw, x1: (x1 + 1) / w * sw, y0: y0 / h * sh, y1: (y1 + 1) / h * sh };
    }
  } catch (_) { result = null; }
  boundsCache.set(key, result);
  return result;
}
function drawCharacter(ctx, p) {
  const c = currentCharacter(p.classId);
  if (!c || !c.spriteData) return false;
  const img = imageFromData(c.spriteData);
  if (!img || !img.complete || !img.naturalWidth) return false;
  const wanted = p.hp <= 0 ? 'death'
    : (p.hurtFlash > 0 ? 'hurt'
    : (p.dashTime > 0 ? 'dash'
    : (p.recoil > 0 ? 'attack'
    : (!p.onGround ? 'jump'
    : (Math.abs(p.vx || 0) > 8 ? 'run' : 'idle')))));
  // se o personagem não tiver a animação pedida, cai para a mais parecida
  const FALLBACK = { death:['hurt','idle'], hurt:['idle'], dash:['run','idle'], attack:['idle'], jump:['idle'], run:['idle'], idle:[] };
  const anim = [wanted, ...(FALLBACK[wanted] || [])].find(n => c.animations?.[n]) || 'idle';
  const cfg = c.animations?.[anim] || {row:0,frames:1,fps:1};
  const fw = Math.max(1, Number(c.frameWidth) || img.naturalWidth);
  const fh = Math.max(1, Number(c.frameHeight) || img.naturalHeight);
  const frameRects = Array.isArray(cfg.frameRects) ? cfg.frameRects : null;
  const frames = Math.max(1, frameRects ? frameRects.length : (Number(cfg.frames) || 1));
  const fps = Math.max(1, Number(cfg.fps) || 1);
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  let clock = animationClocks.get(p);
  if (!clock || clock.name !== anim) { clock = {name:anim, startedAt:now}; animationClocks.set(p, clock); }
  // idle usa o relógio do próprio jogo (idleAnim avança 3.8/s): estável também na prévia do inventário, que recria o objeto a cada quadro
  const rawFrame = (anim === 'idle' && !p.id && Number.isFinite(p.idleAnim))
    ? Math.floor(Math.max(0, p.idleAnim) / 3.8 * fps)
    : Math.floor(Math.max(0, now - clock.startedAt) * fps);
  const frame = cfg.loop === false ? Math.min(frames - 1, rawFrame) : rawFrame % frames;
  const rect = frameRects ? frameRects[frame] : null;
  const staticImage = c.staticImage === true;
  const sw = staticImage ? img.naturalWidth : Math.max(1, Number(rect?.width ?? cfg.width) || fw);
  const sh = staticImage ? img.naturalHeight : Math.max(1, Number(rect?.height ?? cfg.height) || fh);
  const sx = staticImage ? 0 : (Number.isFinite(Number(rect?.x ?? cfg.x)) ? Number(rect?.x ?? cfg.x) + (frameRects ? 0 : frame * sw) : frame * fw);
  const sy = staticImage ? 0 : (Number.isFinite(Number(rect?.y ?? cfg.y)) ? Number(rect?.y ?? cfg.y) : Math.max(0, Number(cfg.row) || 0) * fh);
  if (!staticImage && (sx < 0 || sy < 0 || sw <= 0 || sh <= 0 || sx + sw > img.naturalWidth || sy + sh > img.naturalHeight)) {
    console.warn('[Arena Wars] Frame fora dos limites do sprite:', c.id, anim, {sx,sy,sw,sh,width:img.naturalWidth,height:img.naturalHeight});
    return false;
  }
  const scale = Math.max(.25, Math.min(3, Number(c.scale) || 1));
  let dw = (Number(c.displayWidth) || 76) * scale;
  let dh = (Number(c.displayHeight) || 76) * scale;
  if (staticImage) {
    // Imagem estática: enquadra o arquivo inteiro e preserva a proporção original.
    const fit = Math.min(dw / sw, dh / sh);
    dw = sw * fit;
    dh = sh * fit;
  }
  // Posição da mão (mundo) calculada a partir do corpo real do frame atual.
  {
    const bb = frameBodyBounds(c, img, sx, sy, sw, sh);
    const faceDir = (p.facing || 1) < 0 ? -1 : 1;
    const centered = (c.anchor === 'center') || staticImage;
    const originY = centered ? p.y : p.y + (Number(p.h) || 50) / 2;
    const inset0 = Math.max(0, Math.min(.4, Number(c.footInset) || 0));
    const topY = centered ? -dh / 2 : -dh * (1 - inset0);
    if (bb) {
      const X = px => -dw / 2 + px / sw * dw;
      const Y = py => topY + py / sh * dh;
      const bodyCx = (X(bb.x0) + X(bb.x1)) / 2, bodyW = X(bb.x1) - X(bb.x0);
      const bodyTop = Y(bb.y0), bodyH = Y(bb.y1) - Y(bb.y0);
      p._body = { cx: p.x + faceDir * bodyCx, top: originY + bodyTop, w: bodyW, h: bodyH };
    } else {
      p._body = null;
    }
  }
  ctx.save();
  // Por padrão, sprites animados são ancorados pelos pés na base da hitbox.
  // Isso evita que o personagem afunde no terreno ou pareça cortado ao correr/pular.
  // Use anchor="center" apenas quando o spritesheet tiver enquadramento central específico.
  if ((c.anchor !== 'center') && !staticImage) {
    const feetY = p.y + (Number(p.h) || 50) / 2;
    const inset = Math.max(0, Math.min(.4, Number(c.footInset) || 0));
    ctx.translate(p.x, feetY);
    if ((p.facing || 1) < 0) ctx.scale(-1,1);
    ctx.drawImage(img, sx, sy, sw, sh, -dw/2, -dh * (1 - inset), dw, dh);
  } else {
    ctx.translate(p.x, p.y);
    if ((p.facing || 1) < 0) ctx.scale(-1,1);
    ctx.drawImage(img, sx, sy, sw, sh, -dw/2, -dh/2, dw, dh);
  }
  ctx.restore();
  return true;
}
window.ArenaCharacters = {
  getAll: () => characters.slice(),
  getDisplayHeight: classId => { const c = currentCharacter(classId); return c ? (Number(c.displayHeight) || 76) * (Number(c.scale) || 1) : 50; },
  setActive: (classId, id) => { activeByClass[classId] = id; localStorage.setItem('arena_wars_active_custom_characters', JSON.stringify(activeByClass)); },
  refresh: () => { imageCache.clear(); },
  drawForCombatant: drawCharacter
};

function fileData(file) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function download(name, content, type='application/json') {
  const blob = new Blob([content], {type});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadDataUrl(name, dataUrl) {
  const a=document.createElement('a'); a.href=dataUrl; a.download=name; a.click();
}
function renderList() {
  if (!$('character-editor-list')) return;
  const list = $('character-editor-list');
  if (!list) return;
  list.innerHTML = characters.length ? characters.map(c => `
    <button type="button" class="character-editor-item ${c.id === selectedId ? 'active' : ''}" data-character-id="${c.id}">
      <img src="${c.portraitData || c.spriteData || ''}" alt="">
      <span><b>${escapeHtml(c.name)}</b><small>${c.classId} · ${c.id}</small></span>
    </button>`).join('') : '<p class="muted-text">Nenhum personagem personalizado cadastrado ainda.</p>';
  list.querySelectorAll('[data-character-id]').forEach(btn => btn.onclick = () => loadForm(btn.dataset.characterId));
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function loadForm(id) {
  const c = characters.find(x => x.id === id);
  if (!c) return;
  selectedId = id;
  $('character-id').value = c.id;
  $('character-name').value = c.name || '';
  $('character-class').value = c.classId || 'fighter';
  $('character-description').value = c.description || '';
  $('character-frame-width').value = c.frameWidth || 96;
  $('character-frame-height').value = c.frameHeight || 96;
  $('character-scale').value = c.scale || 1;
  $('character-hp').value = c.stats?.hp || 250;
  $('character-atk').value = c.stats?.atk || 100;
  $('character-def').value = c.stats?.def || 80;
  $('character-move').value = c.stats?.moveSpeed || 100;
  $('character-idle-row').value = c.animations?.idle?.row ?? 0;
  $('character-idle-frames').value = c.animations?.idle?.frames ?? 1;
  $('character-run-row').value = c.animations?.run?.row ?? 1;
  $('character-run-frames').value = c.animations?.run?.frames ?? 1;
  $('character-jump-row').value = c.animations?.jump?.row ?? 2;
  $('character-preview').src = c.spriteData || '';
  renderList();
}
function resetForm() {
  selectedId = '';
  $('character-id').value = '';
  $('character-name').value = '';
  $('character-class').value = 'fighter';
  $('character-description').value = '';
  $('character-frame-width').value = 96;
  $('character-frame-height').value = 96;
  $('character-scale').value = 1;
  $('character-hp').value = 250;
  $('character-atk').value = 100;
  $('character-def').value = 80;
  $('character-move').value = 100;
  $('character-idle-row').value = 0;
  $('character-idle-frames').value = 1;
  $('character-run-row').value = 1;
  $('character-run-frames').value = 1;
  $('character-jump-row').value = 2;
  $('character-preview').removeAttribute('src');
  renderList();
}
async function saveForm() {
  const name = $('character-name').value.trim();
  if (!name) return alert('Informe o nome do personagem.');
  const id = ($('character-id').value.trim() || name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''));
  const existing = characters.find(c => c.id === id);
  const spriteData = $('character-sprite-file').files[0] ? await fileData($('character-sprite-file').files[0]) : existing?.spriteData;
  if (!spriteData) return alert('Selecione o sprite PNG do personagem.');
  const portraitData = $('character-portrait-file').files[0] ? await fileData($('character-portrait-file').files[0]) : (existing?.portraitData || spriteData);
  const c = {
    id, name, classId:$('character-class').value, description:$('character-description').value,
    spriteData, portraitData,
    frameWidth:Number($('character-frame-width').value)||96,
    frameHeight:Number($('character-frame-height').value)||96,
    scale:Number($('character-scale').value)||1,
    stats:{hp:Number($('character-hp').value)||250,atk:Number($('character-atk').value)||100,def:Number($('character-def').value)||80,moveSpeed:Number($('character-move').value)||100},
    animations:{
      idle:{row:Number($('character-idle-row').value)||0,frames:Number($('character-idle-frames').value)||1,fps:5},
      run:{row:Number($('character-run-row').value)||1,frames:Number($('character-run-frames').value)||1,fps:10},
      jump:{row:Number($('character-jump-row').value)||2,frames:1,fps:1},
      attack:{row:3,frames:1,fps:8},hurt:{row:4,frames:1,fps:8}
    }
  };
  characters = characters.filter(x => x.id !== id);
  characters.push(c); selectedId = id; saveStore(); renderList(); loadForm(id);
  alert('Personagem salvo neste navegador. Para compartilhar no multiplayer, exporte o pacote e adicione-o em assets/characters no projeto.');
}
async function importFolder(files) {
  const all = Array.from(files || []);
  const jsonFile = all.find(f => f.name.toLowerCase() === 'character.json');
  const spriteFile = all.find(f => /sprite\.(png|webp|jpg|jpeg)$/i.test(f.name));
  const portraitFile = all.find(f => /portrait\.(png|webp|jpg|jpeg)$/i.test(f.name));
  if (!jsonFile || !spriteFile) throw new Error('A pasta precisa conter character.json e sprite.png.');
  const config = JSON.parse(await jsonFile.text());
  const spriteData = await fileData(spriteFile);
  const portraitData = portraitFile ? await fileData(portraitFile) : spriteData;
  const c = {...config,spriteData,portraitData};
  characters = characters.filter(x => x.id !== c.id); characters.push(c);
  selectedId = c.id; saveStore(); renderList(); loadForm(c.id);
}
// Reserva para file:// (duplo clique no index.html): usa os dados embutidos e carrega o sprite como <img> direto.
function loadEmbeddedCharacters() {
  const data = window.ARENA_CHARACTERS_EMBEDDED;
  if (!data || !data.manifest) return false;
  const manifest = data.manifest;
  if (manifest.activeByClass && typeof manifest.activeByClass === 'object') {
    activeByClass = {...activeByClass, ...manifest.activeByClass};
    try { localStorage.setItem('arena_wars_active_custom_characters', JSON.stringify(activeByClass)); } catch (_) {}
  }
  for (const entry of (manifest.characters || [])) {
    const id = typeof entry === 'string' ? entry : entry.id;
    const config = data.configs && data.configs[id];
    if (!config) continue;
    const base = new URL('assets/characters/' + encodeURIComponent(id) + '/', document.baseURI);
    const spriteData = new URL(config.sprite || 'sprite.png', base).href;
    const portraitData = config.portrait ? new URL(config.portrait, base).href : spriteData;
    characters = characters.filter(c => c.id !== config.id);
    characters.push({...config, spriteData, portraitData, source:'project'});
  }
  window.ArenaCharacters.refresh();
  try { renderList(); } catch (_) {}
  console.info('[Arena Wars] Personagens carregados do pacote embutido (modo arquivo local).');
  return true;
}
async function loadProjectCharacters() {
  if (location.protocol === 'file:' && loadEmbeddedCharacters()) return;
  try {
    const response = await fetch('assets/characters/manifest.json', {cache:'no-store'});
    if (!response.ok) return;
    const manifest = await response.json();
    if (manifest.activeByClass && typeof manifest.activeByClass === 'object') { activeByClass = {...activeByClass, ...manifest.activeByClass}; localStorage.setItem('arena_wars_active_custom_characters', JSON.stringify(activeByClass)); }
    for (const entry of (manifest.characters || [])) {
      const id = typeof entry === 'string' ? entry : entry.id;
      if (!id) continue;
      const base = 'assets/characters/' + encodeURIComponent(id) + '/';
      const configResponse = await fetch(base + 'character.json', {cache:'no-store'});
      if (!configResponse.ok) continue;
      const config = await configResponse.json();
      const spriteUrl = new URL(config.sprite || 'sprite.png', new URL(base, document.baseURI)).href;
      const spriteResponse = await fetch(spriteUrl, {cache:'no-store'});
      if (!spriteResponse.ok) continue;
      const spriteBlob = await spriteResponse.blob();
      const rawSpriteData = await new Promise((resolve,reject) => { const reader=new FileReader(); reader.onload=()=>resolve(reader.result); reader.onerror=reject; reader.readAsDataURL(spriteBlob); });
      const spriteData = (config.staticImage || config.preCleaned) ? rawSpriteData : await cleanSpriteSheet(rawSpriteData);
      let portraitData = spriteData;
      if (config.portrait) {
        const portraitUrl = new URL(config.portrait, new URL(base, document.baseURI)).href;
        const pr = await fetch(portraitUrl, {cache:'no-store'});
        if (pr.ok) { const blob=await pr.blob(); portraitData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);}); }
      }
      characters = characters.filter(c => c.id !== config.id);
      characters.push({...config,spriteData,portraitData,source:'project'});
    }
    window.ArenaCharacters.refresh();
    renderList();
  } catch (error) {
    console.warn('[Arena Wars] Não foi possível carregar assets/characters:', error);
    loadEmbeddedCharacters();
  }
}
async function cleanSpriteSheet(dataUrl) {
  const img = new Image();
  await new Promise((resolve,reject) => { img.onload=resolve; img.onerror=reject; img.src=dataUrl; });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(img,0,0);
  const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
  const d = pixels.data;
  for (let i=0;i<d.length;i+=4) {
    const max=Math.max(d[i],d[i+1],d[i+2]), min=Math.min(d[i],d[i+1],d[i+2]);
    const avg=(d[i]+d[i+1]+d[i+2])/3;
    if (max-min < 18 && avg > 82) d[i+3]=0;
  }
  ctx.putImageData(pixels,0,0);
  return canvas.toDataURL('image/png');
}
function bind() {
  loadProjectCharacters();   // carrega os personagens do projeto mesmo sem o painel do editor (ex.: teste-sprites.html)
  if (!$('character-editor-list')) return;
  $('character-save').onclick = () => saveForm().catch(e => alert(e.message));
  $('character-use').onclick = () => { const c=characters.find(x=>x.id===selectedId); if(!c)return alert('Selecione um personagem.'); window.ArenaCharacters.setActive(c.classId,c.id); alert(c.name + ' definido como visual ativo da classe.'); };
  $('character-new').onclick = resetForm;
  $('character-delete').onclick = () => {
    if (!selectedId || !confirm('Excluir este personagem salvo neste navegador?')) return;
    characters = characters.filter(c => c.id !== selectedId); selectedId=''; saveStore(); resetForm();
  };
  $('character-export').onclick = () => {
    const c = characters.find(x => x.id === selectedId);
    if (!c) return alert('Selecione um personagem para exportar.');
    const {spriteData,portraitData,...meta} = c;
    meta.sprite = 'sprite.png'; meta.portrait = 'portrait.png';
    download('character.json', JSON.stringify(meta,null,2));
    downloadDataUrl('sprite.png', spriteData);
    if (portraitData) downloadDataUrl('portrait.png', portraitData);
    download('manifest.json', JSON.stringify({version:1,characters:characters.map(item=>item.id),activeByClass},null,2));
    alert('Pacote exportado: character.json, sprite.png, portrait.png e manifest.json. Coloque os arquivos em assets/characters/' + c.id + '/ e substitua assets/characters/manifest.json pelo manifest exportado.');
  };
  $('character-import-folder').onchange = e => importFolder(e.target.files).catch(err => alert(err.message));
  $('character-import-json').onchange = async e => {
    const f=e.target.files[0]; if(!f)return;
    try {
      const c=JSON.parse(await f.text());
      if(!c.id || !c.spriteData) throw new Error('JSON precisa conter id e spriteData (exportação local).');
      characters=characters.filter(x=>x.id!==c.id); characters.push(c); selectedId=c.id; saveStore(); renderList(); loadForm(c.id);
    } catch(err){alert(err.message);}
    e.target.value='';
  };
  renderList(); resetForm();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
})();