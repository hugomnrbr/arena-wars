// Uso: node gerar-personagens-embutidos.js
const fs = require('fs'), path = require('path');
const base = path.join(__dirname, 'assets', 'characters');
const manifest = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
const configs = {};
for (const e of manifest.characters) {
  const id = typeof e === 'string' ? e : e.id;
  configs[id] = JSON.parse(fs.readFileSync(path.join(base, id, 'character.json'), 'utf8'));
}
fs.writeFileSync(path.join(base, 'embedded-characters.js'),
  '/* GERADO AUTOMATICAMENTE — rode: node gerar-personagens-embutidos.js */\nwindow.ARENA_CHARACTERS_EMBEDDED = ' +
  JSON.stringify({ manifest, configs }, null, 1) + ';\n');
console.log('embedded-characters.js atualizado com', Object.keys(configs).length, 'personagens');
