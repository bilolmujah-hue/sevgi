// 4K rejim va 4K foto: chiqish o'lchami va PNG haqiqiy 3840×2160 mi.   RTX=1 node tests/sim/foto4k.mjs <papka>
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const b = await launch();
try {
  const A = await mkPage(b, { mobile: false, w: 1920, h: 1080 });
  await A.goto(`${GAME}?dev=42&q=${process.env.Q || 'high'}&soat=15&stop&street`);
  await waitFor(A, () => window.__sevgi?.world && !document.querySelector('#loading:not(.hidden):not([hidden])')?.offsetParent, 60000);
  await wait(5000);
  console.log('kadr', await A.evaluate(() => { const c = document.getElementById('game'); return `${c.width}x${c.height} ${window.__sevgi.quality.id} fps ${window.__sevgiStats.fps}`; }));
  await A.click('.hud-gear');
  const [d] = await Promise.all([A.waitForEvent('download', { timeout: 30000 }), A.click('[data-act="foto"]')]);
  await d.saveAs(`${out}/foto4k.png`);
  const h = fs.readFileSync(`${out}/foto4k.png`); console.log('PNG', h.readUInt32BE(16), 'x', h.readUInt32BE(20), (h.length / 1e6).toFixed(1) + ' MB');
  await wait(1500);
  console.log('keyin', await A.evaluate(() => { const c = document.getElementById('game'); return `${c.width}x${c.height} aspect ${window.__sevgi.world.camera.aspect.toFixed(3)}`; }));
  console.log('xatolar', A.errors.length, A.errors.slice(0, 3).join('\n').slice(0, 900));
} finally { await b.close(); }
