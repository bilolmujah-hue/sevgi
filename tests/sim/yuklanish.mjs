// Sekin internetda ochilish: qurilgan (build) o'yin, tarmoq cheklangan. MBIT=4 GAME=http://localhost:5174/ node tests/sim/yuklanish.mjs <papka>
import fs from 'node:fs';
import { launch, mkPage, setAvatar, AV_M, GAME } from './lib.mjs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const b = await launch();
try {
  const A = await mkPage(b, process.env.TEL ? { w: 412, h: 915 } : { mobile: false, w: 1280, h: 720 });
  const c = await A.context().newCDPSession(A);
  await c.send('Network.enable');
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: +(process.env.MBIT || 4) * 125000, uploadThroughput: 250000 });
  const f = []; const t0 = Date.now(); const id = new Map();
  c.on('Network.responseReceived', (e) => id.set(e.requestId, e.response.url));
  c.on('Network.loadingFinished', (e) => f.push([Date.now() - t0, e.encodedDataLength, (id.get(e.requestId) || '').split('/').slice(3).join('/')]));
  A.goto(`${GAME}?dev=42&soat=19&stop`).catch(() => {});
  let done = 0;
  for (let i = 0; i < 100 && !done; i++) {
    await wait(i < 4 ? 500 : 1000);
    if (i === 1 || i === 3 || i === 12) await A.screenshot({ path: `${out}/t${i}.jpg`, type: 'jpeg', quality: 85, timeout: 5000 }).catch(() => {});
    done = await A.evaluate(() => (window.__sevgi && (!document.getElementById('loading') || document.getElementById('loading').classList.contains('done')) ? 1 : 0)).catch(() => 0);
  }
  const T = Date.now() - t0;
  await wait(1200); await A.screenshot({ path: `${out}/ochildi.jpg`, type: 'jpeg', quality: 85 });
  if (process.env.KUT) { await wait(+process.env.KUT * 1000); await A.screenshot({ path: `${out}/keyin.jpg`, type: 'jpeg', quality: 85 }); console.log('keyin jami', (f.reduce((s, q) => s + q[1], 0) / 1e6).toFixed(1), 'MB'); }
  const old = f.filter((q) => q[0] <= T);
  console.log(done ? 'ochildi' : 'OCHILMADI', (T / 1000).toFixed(1), 's; yuklangan', (old.reduce((s, q) => s + q[1], 0) / 1e6).toFixed(1), 'MB', old.length, 'fayl');
  const g = {}; for (const [, n, u] of old) { const k = u.split('?')[0].split('/').slice(0, 3).join('/').replace(/-[\w-]{8}\./, '.'); g[k] = (g[k] || 0) + n; }
  console.log(Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 26).map(([k, v]) => (v / 1e6).toFixed(2) + ' ' + k).join('\n'));
  console.log('xatolar', A.errors.length, A.errors.slice(0, 3).join('\n').slice(0, 400));
} finally { await b.close(); }
