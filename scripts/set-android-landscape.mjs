import { readFile, writeFile } from "node:fs/promises";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
let manifest = await readFile(manifestPath, "utf8");

if (!manifest.includes('android:screenOrientation="landscape"')) {
  const activityPattern = /(<activity\\b[^>]*android:name="[^"]*MainActivity"[^>]*)(>)/;
  if (!activityPattern.test(manifest)) {
    throw new Error("Não foi possível localizar a MainActivity no AndroidManifest.xml");
  }
  manifest = manifest.replace(activityPattern, '$1 android:screenOrientation="landscape"$2');
  await writeFile(manifestPath, manifest);
}

console.log("Orientação horizontal configurada para o Arena Wars.");
