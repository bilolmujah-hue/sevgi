// A3: yigit portreti namuna bilan yonma-yon (studiya sahifasi, o'yinning o'z renderer'i va materiallari). Bitta brauzer.
//   node tests/sim/portret.mjs <papka> [yuz | ifoda | moylovsiz | boy]        Kerak: vite (5173)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { launch, mkPage, waitFor } from './lib.mjs';
const sharp = createRequire(new URL('../../game/package.json', import.meta.url))('sharp');
const [out, ...what] = process.argv.slice(2);
const want = (n) => !what.length || what.includes(n);
fs.mkdirSync(out, { recursive: true });
const N = new URL('../../game/docs/3d/namuna/', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1');
const b = await launch();
try {
  const p = await mkPage(b, { mobile: false, w: 840, h: 960 });
  await p.goto(`http://localhost:5173/studiya.html?q=high`);
  await waitFor(p, () => window.__st?.ready, 40000);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (v, ms = 700) => { await p.evaluate((v) => window.__st.set(v), v); await wait(ms); return p.screenshot({ type: 'png' }); };
  const F = { eye: true, y: -0.0045, d: 1.6 + 0.0, fov: 10.26 };
  const pair = async (n, list, H = 640) => {
    const W = 560;
    const c = [];
    for (let i = 0; i < list.length; i++) {
      const [ref, img] = list[i];
      if (ref) c.push({ input: await sharp(N + ref[0]).extract({ left: ref[1], top: ref[2], width: ref[3], height: ref[4] }).resize(W, H, { fit: 'cover' }).toBuffer(), left: i * W, top: 0 });
      c.push({ input: await sharp(img).resize(W, H, { fit: 'cover' }).toBuffer(), left: i * W, top: ref ? H : 0 });
    }
    await sharp({ create: { width: W * list.length, height: list[0][0] ? H * 2 : H, channels: 3, background: '#111' } }).composite(c).jpeg({ quality: 92 }).toFile(`${out}/${n}.jpg`);
    console.log(n);
  };
  const Y = { old: 0.10, yon: Math.PI / 2, orqa: 2.35 };
  if (want('yuz')) await pair('yuz', [
    [['yigit-yuz.jpg', 0, 0, 560, 640], await shot({ look: true, yaw: Y.old, view: { ...F, x: 0.002 }, face: { smile: 0.12 } }, 1500)],
    [['yigit-yuz.jpg', 560, 0, 560, 640], await shot({ look: false, yaw: Y.yon, view: { ...F, x: -0.052 } })],
    [['yigit-yuz.jpg', 1112, 0, 560, 640], await shot({ yaw: Y.orqa, view: { ...F, x: -0.045 } })],
  ]);
  if (want('ifoda')) await pair('ifoda', [
    [null, await shot({ look: true, yaw: Y.old + 0.6, view: { ...F, x: 0 }, face: { smile: 0.12 } }, 900)],
    [null, await shot({ yaw: Y.old, view: { ...F, x: 0 }, face: { blink: 1, smile: 0.12 } })],
    [null, await shot({ yaw: Y.old, view: { ...F, x: 0 }, face: { smile: 1.6, brow: 0.3 } })],
    [null, await shot({ yaw: Y.old, view: { ...F, x: 0 }, face: { open: 0.8 } })],
  ]);
  if (want('moylovsiz')) {
    await p.evaluate(() => window.__st.rig.setMoylov(false));
    await pair('moylovsiz', [[null, await shot({ look: true, yaw: Y.old, view: { ...F, x: 0 }, face: { smile: 0.12 } }, 1500)]]);
    await p.evaluate(() => window.__st.rig.setMoylov(true));
  }
  if (want('boy')) {
    const v = { full: true, y: 0.875, h: 0.1, d: 6, fov: 18.04 };
    await pair('boy', [
      [['yigit-boy.jpg', 12, 0, 560, 941], await shot({ look: false, yaw: 0, view: v, face: { smile: 0.12 } }, 900)],
      [['yigit-boy.jpg', 370, 0, 560, 941], await shot({ yaw: Math.PI / 2, view: v })],
      [['yigit-boy.jpg', 752, 0, 560, 941], await shot({ yaw: Math.PI, view: v })],
    ], 941);
  }
  console.log('xato', p.errors.length, p.errors.slice(0, 4).join('\n'));
} finally { await b.close(); }
