// Mashina modellari yaqindan: har biri namunadagi burchaklardan (yon, old, orqa, 3/4). node tests/sim/mashina.mjs <papka> [model...]
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const [out, ...ids] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const b = await launch();
try {
  const A = await mkPage(b, { mobile: false, w: 1280, h: 720 });
  await A.goto(`${GAME}?dev=42&q=${process.env.Q || 'high'}&soat=${process.env.SOAT || 15}&stop&namuna&street&pedsNear=0&pedsFar=0`);
  await waitFor(A, () => window.__sevgi?.world && window.__sevgiStats, 60000);
  await A.addStyleTag({ content: '#hud,.toast,#stats,#loading{opacity:0!important}' });
  await A.evaluate(() => { const s = window.__sevgi, cam = s.world.camera, o = s.followCam.update; s.followCam.update = (...a) => (window.__cam ? window.__cam(cam) : o(...a)); });
  const uzoq = +(process.env.UZOQ || 1); // UZOQ=5 — LOD1 ni tekshirish (kamera uzoqda, fov tor)
  const P = [+(process.env.PX || 64), 0.16, +(process.env.PZ || 17)];
  for (const id of ids.length ? ids : ['taxi', 'nexia', 'bus', 'sport', 'hashamat', 'elektr']) {
    await A.evaluate(([id, P]) => {
      const r = window.__sevgi.world.carRenderer;
      if (window.__m) r.remove(window.__m);
      const c = { taxi: '#f5b800', nexia: '#f2f2ee', bus: '#0f9a4c', sport: '#0a18a8', hashamat: '#0b0b0d', elektr: '#f2f2ee' }[id] || '#7a1c1c';
      const h = (window.__m = r.add(id, c));
      h.position.set(...P);
      h.quaternion.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.PI / 2);
    }, [id, P]);
    // mashina +X ga qaragan; chap yoni -Z tomonda
    const L = id === 'bus' ? 2 : 1;
    for (const [n, c, f] of [['yon', [0, 0.9 * L, id === 'bus' ? 12 : 6.4], 42], ['old', [7 * L, 0.95 * L, 0], 24], ['orqa', [-7 * L, 1.0 * L, 0], 24], ['34', [5.2 * L, 1.5 * L, id === 'bus' ? 7 : 4.4], 36]]) {
      await A.evaluate(([P, c, f, L, uz]) => { window.__cam = (cam) => { cam.fov = f / uz; cam.updateProjectionMatrix(); cam.position.set(P[0] + c[0] * uz, P[1] + c[1] * uz, P[2] + c[2] * uz); cam.lookAt(P[0], P[1] + 0.72 * L, P[2]); }; }, [P, c, f, L, uzoq]);
      await wait(350);
      await A.screenshot({ path: `${out}/${id}-${n}.jpg`, type: 'jpeg', quality: 92 });
    }
  }
  console.log('xatolar', A.errors.length, A.errors.slice(0, 3).join('\n').slice(0, 1500));
} finally { await b.close(); }
