// A5 mashinalari: namuna rasmlari -> haqiqiy 3D model + atlas. node scripts/mashina.mjs [tayyorla] [qur [model...]] [atlas]
import sharp from 'sharp';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const SRC = process.env.A5 || path.join(os.homedir(), 'Desktop', 'A5');
const BL = 'C:/Program Files/Blender Foundation/Blender 4.5/';
const T = path.resolve('assets-src/mashina');
const OUT = path.resolve('public/models/mashina');
const args = process.argv.slice(2);
const har = !args.length;
fs.mkdirSync(T, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
const run = (exe, a) => {
  const r = spawnSync(exe, a, { encoding: 'utf8', maxBuffer: 1 << 26 });
  console.log((r.stdout + r.stderr).split('\n').filter((l) => l.trim() && !/^(Blender|Read|Info|\s*$)/.test(l)).join('\n'));
  if (r.status || /Traceback/.test(r.stdout + r.stderr)) process.exit(1);
};

if (har || args.includes('tayyorla')) {
  const f = fs.readdirSync(SRC).filter((x) => /^photo_.*jpg$/.test(x)).sort();
  const m = { taksi: ['21-taxi-side.png', '22-taxi-front.png', '23-taxi-rear.png'], sedan: ['40-sedan-side.png', '41-sedan-front.png', '42-sedan-rear.png'], avtobus: ['43-bus-side.png', '44-bus-front.png'] };
  ['sport', 'hashamat', 'elektr'].forEach((n, i) => (m[n] = f.slice(i * 3, i * 3 + 3)));
  for (const [n, l] of Object.entries(m))
    for (const [i, x] of l.entries()) {
      const { data: d, info } = await sharp(`${SRC}/${x}`).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
      const { width: W, height: H } = info;
      const bg = Buffer.alloc(W * H); // fon: chetdan to'ldirish
      const st = [];
      const push = (p, q) => {
        if (bg[p]) return;
        const [r, g, b] = [d[p * 3], d[p * 3 + 1], d[p * 3 + 2]];
        const l = (r + g + b) / 3;
        if (Math.max(r, g, b) - Math.min(r, g, b) > 10 || l < 200 || l > 241) return;
        if (q >= 0 && Math.abs(r - d[q * 3]) + Math.abs(g - d[q * 3 + 1]) + Math.abs(b - d[q * 3 + 2]) > 7) return;
        bg[p] = 1;
        st.push(p);
      };
      for (let a = 0; a < W; a++) push(a, -1), push((H - 1) * W + a, -1);
      for (let a = 0; a < H; a++) push(a * W, -1), push(a * W + W - 1, -1);
      while (st.length) {
        const p = st.pop(), a = p % W;
        if (a) push(p - 1, p);
        if (a < W - 1) push(p + 1, p);
        if (p >= W) push(p - W, p);
        if (p < W * (H - 1)) push(p + W, p);
      }
      const k = ['yon', 'old', 'orqa'][i];
      fs.writeFileSync(`${T}/${n}_${k}.raw`, d);
      fs.writeFileSync(`${T}/${n}_${k}_fon.raw`, bg);
    }
}
if (har || args.includes('qur')) run(BL + 'blender.exe', ['--background', '--python', 'scripts/blender/mashina/qur.py', '--', T, ...args.filter((a) => !['tayyorla', 'qur', 'atlas'].includes(a))]);
if (har || args.includes('qur')) {
  const j = JSON.parse(fs.readFileSync(`${T}/mashina.json`, 'utf8'));
  const o = {};
  for (const [n, v] of Object.entries(j)) {
    fs.copyFileSync(`${T}/${n}.bin`, `${OUT}/${n}.bin`);
    const { mk, cx, t1, ky, ...q } = v;
    o[n] = q;
  }
  fs.writeFileSync(`${OUT}/mashina.json`, JSON.stringify(o));
}
/** Avtobus tablosi: 60×9 nuqtali yozuv, 480×72 px */
function tablo(buf, x0, y0, matn) {
  const H = {
    2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'], 8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], ' ': Array(7).fill('00000'),
    C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'], H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'], O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'], S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  };
  const bosh = Math.floor((60 - (matn.length * 6 - 1)) / 2);
  for (let y = 0; y < 72; y++)
    for (let x = 0; x < 480; x++) {
      const [cx, cy] = [(x >> 3) - bosh, (y >> 3) - 1];
      const yoniq = cx >= 0 && cx % 6 < 5 && H[matn[Math.floor(cx / 6)]]?.[cy]?.[cx % 6] === '1' && Math.hypot((x & 7) - 3.5, (y & 7) - 3.5) < 3.7;
      const o = ((y0 + y) * 4080 + x0 + x) * 4;
      buf[o] = buf[o + 1] = buf[o + 2] = yoniq ? 255 : 6;
      buf[o + 3] = 128;
    }
}

if (har || args.includes('atlas')) {
  run(BL + '4.5/python/bin/python.exe', ['scripts/blender/mashina/atlas.py', T]);
  const buf = fs.readFileSync(`${T}/atlas.raw`);
  tablo(buf, 2720 + 720, 1200, '28 CHORSU');
  const im = () => sharp(buf, { raw: { width: 4080, height: 2720, channels: 4 } });
  const r = await Promise.all([
    im().webp({ quality: 84, alphaQuality: 92, exact: true, effort: 3 }).toFile(`${OUT}/atlas_asl.webp`),
    im().resize(2040, 1360).webp({ quality: 82, alphaQuality: 92, exact: true, effort: 3 }).toFile(`${OUT}/atlas_yengil.webp`),
  ]);
  console.log('atlas KB', r.map((x) => x.size >> 10));
}
