// Jonli FPS: haqiqiy o'yinchidek (?q yo'q, moslashuv yoqilgan). Yurib o'lchanadi.
//   REJIM=high|medium|low|ultra|k4 (saqlangan tanlov), TEL=1, RTX=1, SOAT=15, UY=1, N=8 (o'lchovlar soni, 3 s dan)
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const b = await launch();
try {
  const tel = !!process.env.TEL;
  const A = await mkPage(b, tel ? { mobile: true, w: 412, h: 915 } : { mobile: false, w: +(process.env.W || 1920), h: +(process.env.H || 1080) });
  if (process.env.REJIM) await A.addInitScript((q) => localStorage.setItem('sevgi.quality', q), process.env.REJIM);
  await A.goto(`${GAME}?dev=42&soat=${process.env.SOAT || 15}&stop${process.env.UY ? '' : '&street'}`);
  await waitFor(A, () => window.__sevgi?.world && !document.querySelector('#loading:not(.hidden):not([hidden])')?.offsetParent, 60000);
  await wait(3000);
  await A.keyboard.down('KeyW');
  const qator = [];
  for (let i = 0; i < +(process.env.N || 8); i++) {
    if (i % 2) { await A.keyboard.down('KeyD'); await wait(500); await A.keyboard.up('KeyD'); }
    qator.push(await A.evaluate(async () => { let n = 0, eng = 0, o = performance.now(); const t = o; await new Promise((ok) => { const f = () => { const q = performance.now(); eng = Math.max(eng, q - o); o = q; n++; q - t > 3000 ? ok() : requestAnimationFrame(f); }; requestAnimationFrame(f); }); const c = document.getElementById('game'); return `${Math.round(n / (performance.now() - t) * 1000)}fps@${c.width}x${c.height}(${Math.round(eng)}ms)`; }));
  }
  console.log(await A.evaluate(() => { const s = window.__sevgi; return `${s.quality.id} ${s.quality.gpu.replace(/ANGLE \(|Direct3D.*/g, '')} chaqiruv ${window.__sevgiStats.calls}`; }), '\n ', qator.join('  '), 'xato', A.errors.length);
} finally { await b.close(); }
