// Xotira sinovi: SAHIFA=1|2, Q=low, SEK=120. Har 5 s da: bo'sh RAM, shu brauzerning jarayonlari, JS heap, WebGL.
// Bo'sh RAM 3 GB dan tushsa, brauzer darhol yopiladi (noutbuk qotmasin).
//   uy (1/3 vaqt) → ko'cha (1/3) → yana uy (1/3)
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { launch, mkPage, waitFor, setAvatar, AV_M, AV_F, GAME } from './lib.mjs';
const GB = 2 ** 30, CHEK = 3;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const bosh = () => os.freemem() / GB;
if (bosh() < CHEK) { console.log(`BOSHLANMADI: bo'sh ${bosh().toFixed(1)} GB`); process.exit(3); }
const [N, Q, SEK] = [+(process.env.SAHIFA || 1), process.env.Q || 'low', +(process.env.SEK || 120)];
const akk = [[42, { ...AV_M, bag: 0 }], [43, { ...AV_F, bag: 0 }]].slice(0, N);
for (const [id, a] of akk) await setAvatar(id, a);
console.log(`oldin: bo'sh ${bosh().toFixed(2)} GB; ${N} sahifa, ${Q}, 1280x720, ${SEK} s`);
const b = await launch();
let toxta = '';
const qorovul = setInterval(() => { if (bosh() < CHEK && !toxta) { toxta = `bo'sh ${bosh().toFixed(1)} GB`; console.log('TO\'XTATILDI:', toxta); b.close().catch(() => {}); } }, 700);
const cdp = await b.newBrowserCDPSession();
async function jarayon() {
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
  const tur = new Map(processInfo.map((p) => [p.id, p.type]));
  const m = {};
  for (const l of execFileSync('tasklist', ['/FO', 'CSV', '/NH', '/FI', 'IMAGENAME eq chrome.exe'], { encoding: 'utf8' }).split('\n')) {
    const p = l.split('","');
    const t = tur.get(+p[1]);
    if (t) m[t] = (m[t] || 0) + +p[4].replace(/\D/g, '') / 1024;
  }
  return Object.entries(m).map(([k, v]) => `${k} ${Math.round(v)}`).join(' ');
}
let xato = 0;
try {
  const P = [];
  for (const [id] of akk) {
    const p = await mkPage(b, { mobile: false, w: 1280, h: 720 });
    p.on('crash', () => { toxta ||= 'SAHIFA YIQILDI ' + id; console.log('SAHIFA YIQILDI', id); });
    await p.goto(`${GAME}?dev=${id}&q=${Q}&soat=15&stop`);
    await waitFor(p, () => window.__sevgi && document.getElementById('loading')?.classList.contains('done'), 90000);
    P.push(p);
    console.log(`sahifa ${id} ochildi: bo'sh ${bosh().toFixed(2)} GB`);
  }
  const t0 = Date.now();
  let bosqich = 0;
  while (!toxta && Date.now() - t0 < SEK * 1000) {
    const s = (Date.now() - t0) / 1000;
    if (bosqich === 0 && s > SEK / 3) { bosqich = 1; for (const p of P) await p.evaluate(() => { window.__sevgi.interiors.exit(); }); }
    if (bosqich === 1 && s > (SEK * 2) / 3) { bosqich = 2; for (const p of P) await p.evaluate(() => { window.__sevgi.interiors.enterAt('home', { x: 0, y: 0, z: 0, yaw: 0 }); }); }
    const g = await Promise.all(P.map((p) => p.evaluate(() => { const r = window.__sevgi.renderer; return `heap ${Math.round(performance.memory.usedJSHeapSize / 1048576)} tex ${r.info.memory.textures} geo ${r.info.memory.geometries} ${window.__sevgi.interiors.inside || 'kocha'}`; })));
    console.log(String(Math.round(s)).padStart(4) + ` s  bo'sh ${bosh().toFixed(2)} GB | ${await jarayon()} | ${g.join(' || ')}`);
    await wait(5000);
  }
  for (const p of P) { xato += p.errors.length; if (p.errors.length) console.log(p.errors[0].slice(0, 300)); }
} catch (e) {
  console.log('XATO', toxta || e.message.slice(0, 300));
  xato++;
} finally {
  clearInterval(qorovul);
  await b.close().catch(() => {});
}
await wait(3000);
console.log(toxta ? 'YIQILDI/TO\'XTADI: ' + toxta : 'O\'TDI', `; xato ${xato}; keyin bo'sh ${bosh().toFixed(2)} GB`);
