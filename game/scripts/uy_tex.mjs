// A5 uy teksturalari (46 so'zana, 47 gilam, 48 parket) -> public/textures/a5. node scripts/uy_tex.mjs
import sharp from 'sharp';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const SRC = process.env.A5 || path.join(os.homedir(), 'Desktop', 'A5');
const PY = process.env.BPY || 'C:/Program Files/Blender Foundation/Blender 4.5/4.5/python/bin/python.exe';
const T = path.resolve('assets-src/kocha');
const OUT = path.resolve('public/textures/a5');
fs.mkdirSync(T, { recursive: true });
for (const f of ['46-suzani', '47-carpet', '48-parquet']) fs.writeFileSync(`${T}/${f}.raw`, await sharp(`${SRC}/${f}.png`).removeAlpha().toColourspace('srgb').raw().toBuffer());
console.log(execFileSync(PY, ['scripts/uy_tex.py', T], { encoding: 'utf8' }).trim());
const o = JSON.parse(fs.readFileSync(`${T}/out_uy.json`, 'utf8'));
const sizes = await Promise.all(Object.entries(o).flatMap(([n, [width, height, channels]]) => {
  const buf = fs.readFileSync(`${T}/out_${n}.raw`);
  const quality = n.endsWith('_nor') ? 82 : n.endsWith('_arm') ? 72 : 84;
  return [['asl', 1], ['yengil', 0.5]].map(([s, k]) => sharp(buf, { raw: { width, height, channels } }).resize(Math.round(width * k)).webp({ quality, effort: 4 }).toFile(`${OUT}/${n}_${s}.webp`).then((r) => r.size));
}));
console.log('jami', (sizes.reduce((a, b) => a + b, 0) / 1e6).toFixed(1), 'MB');
