// Haydash: har model bilan o'tirish, 2.5 s gaz, haydovchi kuzov ichida. node tests/sim/haydash.mjs <papka> [model...]
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const [out, ...ids] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const b = await launch();
let yomon = 0;
try {
  const A = await mkPage(b, { mobile: false, w: 1280, h: 720 });
  await A.goto(`${GAME}?dev=42&q=${process.env.Q || 'medium'}&soat=15&stop&namuna&street&pedsNear=0&pedsFar=0`);
  await waitFor(A, () => window.__sevgi?.vehicles && window.__sevgiStats, 60000);
  await A.addStyleTag({ content: '.toast,#stats,#loading{opacity:0!important}' });
  for (const id of ids.length ? ids : ['taxi', 'nexia', 'sport', 'hashamat', 'elektr', 'bus']) {
    await A.evaluate(async (id) => {
      const s = window.__sevgi, w = (ms) => new Promise((r) => setTimeout(r, ms));
      s.player.teleport({ x: 70, y: 0.3, z: 17 });
      await w(300);
      const c = (window.__c = s.vehicles.spawnOwned({ id: 'sinov-' + id, model: id, color: id === 'hashamat' ? '#0b0b0d' : '#b01818' }));
      await w(900);
      const h = c.h.position, f = { x: c.spec.w / 2 + 0.8, y: 0, z: 0 }; // chap (haydovchi) eshigi yoni
      const q = c.h.quaternion, yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
      s.player.teleport({ x: h.x + Math.cos(yaw) * f.x, y: 0.3, z: h.z - Math.sin(yaw) * f.x });
      await w(500);
    }, id);
    await A.keyboard.press('KeyE');
    await wait(900);
    const ichida = await A.evaluate(() => !!window.__sevgi.vehicles.occupied);
    await A.screenshot({ path: `${out}/${id}-1.jpg`, type: 'jpeg', quality: 90 });
    const p0 = await A.evaluate(() => { const p = window.__c.h.position; return [p.x, p.y, p.z]; });
    // yondan: haydovchi salonda qanday o'tiribdi
    await A.evaluate(() => { const s = window.__sevgi, cam = s.world.camera, T = cam.position.constructor, o = cam.updateMatrixWorld; window.__o = o; const c = window.__c; cam.updateMatrixWorld = function (...a) { const L = c.spec.w / 2 + 2.6, p = new T(L, 1.5, 1.7).applyQuaternion(c.h.quaternion).add(c.h.position), t = new T(0, 0.95, 0.1).applyQuaternion(c.h.quaternion).add(c.h.position); this.position.copy(p); this.lookAt(t); this.updateMatrix(); return o.apply(this, a); }; });
    await wait(400);
    await A.screenshot({ path: `${out}/${id}-y.jpg`, type: 'jpeg', quality: 90 });
    await A.evaluate(() => { delete window.__sevgi.world.camera.updateMatrixWorld; });
    await A.keyboard.down('KeyW'); await wait(2500);
    await A.screenshot({ path: `${out}/${id}-2.jpg`, type: 'jpeg', quality: 90 });
    await A.keyboard.up('KeyW');
    const p1 = await A.evaluate(() => { const p = window.__c.h.position; return [p.x, p.y, p.z]; });
    const yol = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
    const xato = !ichida || yol < 3;
    if (xato) yomon++;
    console.log(id, 'yurgan yo\'li', yol.toFixed(1), 'm; balandlik', p1[1].toFixed(2), ichida ? '' : "O'TIRMADI", xato ? 'XATO' : 'ok');
    await A.keyboard.down('Space');
    await waitFor(A, () => Math.abs(window.__c.drv.speed) < 0.5, 8000);
    await A.keyboard.up('Space');
    await A.keyboard.press('KeyE'); await wait(400);
    if (await A.evaluate(() => !!window.__sevgi.vehicles.occupied)) { yomon++; console.log(id, 'TUSHMADI'); }
    await A.evaluate(() => window.__sevgi.world.carRenderer.setVisible?.(window.__c.h, false));
  }
  console.log('xatolar', A.errors.length, A.errors.slice(0, 3).join('\n').slice(0, 900));
} finally { await b.close(); }
process.exit(yomon ? 1 : 0);
