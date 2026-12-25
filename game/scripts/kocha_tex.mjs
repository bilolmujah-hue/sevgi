// A5 namunalari (16-20) -> public/textures/a5/*.webp. Ishga tushirish: node scripts/kocha_tex.mjs [barg | faqat-siqish]
// "asl" = namunaning haqiqiy piksellari (kattalashtirilmagan), "yengil" = 512 px (Past/O'rta, telefon).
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
fs.mkdirSync(OUT, { recursive: true });
for (const f of ['16-bark', '17-paving', '18-brick', '19-asphalt', '20-leaves'])
  fs.writeFileSync(`${T}/${f}.raw`, await sharp(`${SRC}/${f}.png`).removeAlpha().toColourspace('srgb').raw().toBuffer());
if (!process.argv.includes('faqat-siqish')) console.log(execFileSync(PY, ['scripts/kocha_tex.py', T, process.argv.includes('barg') ? 'barg' : ''], { encoding: 'utf8' }).trim());
const o = JSON.parse(fs.readFileSync(`${T}/out.json`, 'utf8'));
const sizes = await Promise.all(
  Object.entries(o).flatMap(([n, [width, height, channels]]) => {
    const buf = fs.readFileSync(`${T}/out_${n}.raw`);
    const q = n.endsWith('_nor') ? 88 : n.endsWith('_arm') ? 78 : 84;
    return [['asl', 0], ['yengil', n === 'barg' ? 1024 : 512]].map(([s, size]) => {
      const i = sharp(buf, { raw: { width, height, channels } });
      if (size) i.resize(size, size, { fit: 'fill' });
      return i.webp({ quality: q, effort: 4, exact: true, alphaQuality: 90 }).toFile(`${OUT}/${n}_${s}.webp`).then((r) => r.size);
    });
  }),
);
console.log('jami', (sizes.reduce((a, b) => a + b, 0) / 1e6).toFixed(1), 'MB');
