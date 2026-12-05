import { mkdir, copyFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const output = join(root, "www");
const files = [
  "index.html",
  "style.css",
  "game.js",
  "online.js",
  "online-rooms.js",
  "online-battle.js",
  "supabase-config.js"
];

await mkdir(output, { recursive: true });

for (const file of files) {
  await copyFile(join(root, file), join(output, file));
  console.log(`Copiado: ${file}`);
}

console.log("Arena Wars preparado para o Capacitor em ./www");
