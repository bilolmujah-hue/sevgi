// Uydan ko'chaga: shahar fonda yuklanayotganda (KUT=0) va yuklangandan keyin (KUT=30). MBIT=8 — sekin tarmoq
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const b = await launch();
try {
  const A = await mkPage(b, { mobile: false, w: 1280, h: 720 });
  if (process.env.MBIT) {
    const c = await A.context().newCDPSession(A);
    await c.send('Network.enable');
    await c.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: +process.env.MBIT * 125000, uploadThroughput: 250000 });
  }
  await A.goto(`${GAME}?dev=42&soat=15`);
  await waitFor(A, () => window.__sevgi && document.getElementById('loading')?.classList.contains('done'), 60000);
  await wait(1000 + +(process.env.KUT || 0) * 1000);
  const t0 = Date.now();
  await A.evaluate(() => { window.__eng = 0; let o = performance.now(); const f = () => { const q = performance.now(); window.__eng = Math.max(window.__eng, q - o); o = q; requestAnimationFrame(f); }; f(); window.__sevgi.interiors.exit(); });
  await wait(700); await A.screenshot({ path: `${out}/chiqish.jpg`, type: 'jpeg', quality: 85 });
  await waitFor(A, () => window.__sevgi.interiors.activeScene() === window.__sevgi.world.scene || !window.__sevgi.interiors.activeScene(), 60000);
  const T = Date.now() - t0;
  await wait(1500); await A.screenshot({ path: `${out}/kocha.jpg`, type: 'jpeg', quality: 85 });
  await wait(4000); await A.screenshot({ path: `${out}/kocha2.jpg`, type: 'jpeg', quality: 85 });
  console.log('chiqish', T, 'ms; eng uzun kadr', Math.round(await A.evaluate(() => window.__eng)), 'ms; xato', A.errors.length, A.errors.slice(0, 2).join(' ').slice(0, 300));
} finally { await b.close(); }
