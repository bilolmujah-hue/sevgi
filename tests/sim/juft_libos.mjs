// A5: obrazlar (kiyim) — old, yon, orqa va qadam holatida; bitta brauzer.   node tests/sim/juft_libos.mjs <chiqish> <m|f> <1|2|3>
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { launch, mkPage, waitFor } from './lib.mjs';
const sharp = createRequire(new URL('../../game/package.json', import.meta.url))('sharp');
const [out, g, n] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await launch();
try {
  const W = 620, H = 1000;
  const p = await mkPage(b, { mobile: false, w: W, h: H });
  await p.goto(`http://localhost:5173/studiya.html?q=high&g=${g}&obraz=${n}&fon=%23c9c9c9`);
  await waitFor(p, () => window.__st?.ready, 40000);
  const f = { full: true, y: 0.88, h: 0.05, d: 7, fov: 16 }, l = [];
  const shot = async (v, ms = 700) => { await p.evaluate((v) => window.__st.set(v), v); await new Promise((r) => setTimeout(r, ms)); l.push(await p.screenshot({ type: 'png' })); };
  for (const y of [0, 0.7, -Math.PI / 2, Math.PI]) await shot({ still: true, look: false, yaw: y, view: f, face: {} }, 900);
  await shot({ yaw: -1.2, pose: { speed: 1.35 } }, 1500);
  await shot({ yaw: 0, pose: { speed: 0 }, view: { full: true, y: 1.28, h: 0.05, d: 3, fov: 13 } }, 900);
  await sharp({ create: { width: W * l.length, height: H, channels: 3, background: '#111' } }).composite(l.map((input, i) => ({ input, left: i * W, top: 0 }))).jpeg({ quality: 90 }).toFile(`${out}/libos-${g}${n}.jpg`);
  console.log('xato', p.errors.length, p.errors.slice(0, 3).join('\n').slice(0, 1200));
} finally { await b.close(); }
