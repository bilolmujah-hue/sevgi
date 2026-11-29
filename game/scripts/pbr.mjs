// Shahar PBR teksturalari: assets-src/pbr/<nom>/{diff,nor,arm}.jpg (Poly Haven 2K, CC0) →
// public/textures/pbr/<nom>_{diff,nor,arm}_{1k,2k}.webp
//   1K: telefon (Past/O'rta), 2K: Yuqori/Ultra. Normal xarita yo'qotishsiz siqishga yaqin sifatda.
//
//   python game/scripts/fetch_textures.py && node game/scripts/pbr.mjs

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets-src', 'pbr');
const OUT = path.join(ROOT, 'public', 'textures', 'pbr');
fs.mkdirSync(OUT, { recursive: true });

const QUALITY = { diff: 82, nor: 90, arm: 80 };
let total = 0;
for (const name of fs.readdirSync(SRC)) {
  for (const map of ['diff', 'nor', 'arm']) {
    const src = path.join(SRC, name, `${map}.jpg`);
    if (!fs.existsSync(src)) continue;
    for (const [tag, size] of [['1k', 1024], ['2k', 2048]]) {
      const out = path.join(OUT, `${name}_${map}_${tag}.webp`);
      if (fs.existsSync(out) && !process.argv.includes('--force')) continue; // tayyorlari qayta siqilmaydi
      await sharp(src).resize(size, size, { fit: 'fill' }).webp({ quality: QUALITY[map], effort: 5 }).toFile(out);
      total += fs.statSync(out).size;
    }
  }
  console.log(name);
}
console.log(`jami ${(total / 1048576).toFixed(1)} MB`);
