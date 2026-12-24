// A5: juftlik portretlari namuna bilan yonma-yon (studiya, o'yin materiallari). Bitta brauzer.
//   node tests/sim/juft_yuz.mjs <chiqish papka> <m|f> [yuz | ifoda | boy]      Kerak: vite (5173)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { launch, mkPage, waitFor } from './lib.mjs';
const sharp = createRequire(new URL('../../game/package.json', import.meta.url))('sharp');
const [out, g, ...what] = process.argv.slice(2), want = (n) => !what.length || what.includes(n);
fs.mkdirSync(out, { recursive: true });
const N = new URL('../../game/docs/3d/namuna/a5/', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1');
// namuna: ko'z markazi (px, 900 px nusxada) va masshtab (px/m)
const k = (n, cx, cy, ppm, w) => ({ n, cx: (cx * 900) / w, cy: (cy * 900) / w, ppm: (ppm * 900) / w });
const R = g === 'm' ? { old: k('29-man-shaved', 640, 528, 3520, 1254), yon: k('02-man-left', 767, 557, 4250, 1269), orqa: k('04-man-back', 634, 587, 4300, 1268), yumuq: k('30-man-closed', 641, 555, 3500, 1254), kulgi: k('31-man-smile', 655, 512, 3180, 1254), tepa: k('01-man-front', 660, 575, 4700, 1265) }
  : { old: k('32-woman-front', 649, 543, 3150, 1312), yon: k('33-woman-left', 491, 525, 2947, 1312), orqa: k('08-woman-back', 656, 511, 2900, 1312), yumuq: k('34-woman-closed', 645, 555, 2900, 1312), kulgi: k('35-woman-smile', 643, 545, 2900, 1312), tepa: k('05-woman-front', 650, 520, 3300, 1312) };
const b = await launch();
try {
  const W = 640, H = 760, HM = 0.32; // kadr balandligi 0.32 m
  const p = await mkPage(b, { mobile: false, w: W, h: H });
  await p.goto(`http://localhost:5173/studiya.html?q=high&g=${g}&fon=%23c9c9c9`);
  await waitFor(p, () => window.__st?.ready, 40000);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (v, ms = 500) => { await p.evaluate((v) => window.__st.set(v), v); await wait(ms); return p.screenshot({ type: 'png' }); };
  const crop = async (r, dx = 0) => { const s = 1000, h = Math.round(HM * r.ppm), w = Math.round((h * W) / H), pad = sharp(await sharp(N + r.n + '.jpg').extend({ top: s, bottom: s, left: s, right: s, background: '#cfcfcf' }).toBuffer()); return pad.extract({ left: Math.round(r.cx - w / 2 + dx * r.ppm) + s, top: Math.round(r.cy - h * 0.5) + s, width: w, height: h }).resize(W, H).toBuffer(); };
  const pair = async (n, list) => {
    const c = [];
    for (let i = 0; i < list.length; i++) { const [ref, img] = list[i]; if (ref) c.push({ input: ref, left: i * W, top: 0 }); c.push({ input: await sharp(img).resize(W, H).toBuffer(), left: i * W, top: H }); }
    await sharp({ create: { width: W * list.length, height: H * 2, channels: 3, background: '#111' } }).composite(c).jpeg({ quality: 90 }).toFile(`${out}/${n}.jpg`);
  };
  const d = 3, V = { eye: true, y: 0, d, fov: (2 * Math.atan(HM / 2 / d) * 180) / Math.PI }, rest = { smile: 0, blink: 0 };
  const yo = g === 'm' ? 0.044 : 0.043; // ko'z — bosh o'qi (yon ko'rinishda kadr siljishi)
  if (want('yuz')) await pair(`${g}-yuz`, [
    [await crop(R.old), await shot({ still: true, look: false, yaw: 0, view: V, face: rest }, 900)],
    [await crop(R.yon, g === 'm' ? 0 : 0.0), await shot({ yaw: -Math.PI / 2, view: { ...V, x: yo } })],
    [await crop(R.orqa), await shot({ yaw: Math.PI, view: V })],
    [await crop(R.tepa), await shot({ yaw: 0.6, view: V })],
  ]);
  if (want('ifoda')) await pair(`${g}-ifoda`, [
    [await crop(R.yumuq), await shot({ still: true, yaw: 0, view: V, look: false, face: { blink: 1 } }, 1500)],
    [await crop(R.kulgi), await shot({ view: V, face: { smile: 1 } })],
    [null, await shot({ view: { ...V, h: 1.6 }, face: rest })],
    [null, await shot({ view: { ...V, h: 0 }, yaw: -0.9, face: { smile: 0.6 } })],
  ]);
  if (want('boy')) {
    const f = { full: true, y: 0.9, h: 0.1, d: 7, fov: 16.5 };
    const l = []; for (const y of [0, -Math.PI / 2, Math.PI, 0.7]) l.push([null, await shot({ still: true, yaw: y, view: f, face: rest }, 600)]);
    const refs = g === 'm' ? ['09-man-body-left', '10-man-body-right'] : ['11-woman-body-left', '12-woman-body-right']; for (const i of [0, 1]) l[i + 1][0] = await sharp(N + refs[i] + '.jpg').resize(W, H, { fit: 'contain', background: '#d9d9d9' }).toBuffer();
    await pair(`${g}-boy`, l);
  }
  console.log('xato', p.errors.length, p.errors.slice(0, 3).join('\n').slice(0, 900));
} finally { await b.close(); }
