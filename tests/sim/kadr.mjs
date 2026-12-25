// Tez kadr: node tests/sim/kadr.mjs <chiqish papkasi> hovli|market|yolak|kocha|soch|bezash ... (lokal server kerak)
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, AV_M, AV_F, GAME } from './lib.mjs';
const [out, ...bol] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
await setAvatar(42, process.env.QIZ ? AV_F : AV_M);
const b = await launch();
const vaqt = setTimeout(() => b.close(), 100000);
try {
  const P = await mkPage(b, { mobile: false, w: +(process.env.W || 1280), h: +(process.env.H || 720) });
  const q = process.env.Q || 'low';
  await P.goto(`${GAME}?q=${q}&dev=42&stop&soat=17.6`);
  await waitFor(P, () => window.__sevgi?.homeLife?.home && __sevgi.interiors.inside === 'home', 60000);
  await P.waitForTimeout(1800);
  if (process.env.HUDSIZ) await P.addStyleTag({ content: '#hud{visibility:hidden}' });
  const shot = async (n) => { await P.screenshot({ path: `${out}/${n}.jpg`, quality: 88 }); };
  const ol = async (n, id, soat, joy, kam, kut = 700) => {
    await P.evaluate(async ([id, soat, joy, kam]) => {
      const s = __sevgi, I = s.interiors;
      s.tod.setHour(soat);
      if (I.inside !== id) { if (I.inside) { await I.exit(); } if (id) await I.enterAt(id, { ...joy, yaw: joy.yaw || 0 }); }
      if (id) { I.teleportLocal({ ...joy, yaw: joy.yaw || 0 }); s.followCam.setBehind(joy.yaw || 0, 0.12); }
      s.homeLife.debugView(null);
      if (kam) { const o = id ? I.toWorld(id, { x: 0, y: 0, z: 0 }) : { x: 0, y: 0, z: 0 }; const d = ([x, y, z]) => ({ x: x + o.x - 6000, y, z: z + o.z - 6000 }); s.homeLife.debugView(d(kam[0]), d(kam[1])); }
    }, [id, soat, joy, kam]);
    await P.waitForTimeout(kut);
    await shot(n);
  };
  const B = { x: 19, y: 12, z: -1.6, yaw: Math.PI / 2 };
  if (bol.includes('hovli')) for (const [n, h] of [['kun', 13], ['shom', 18.6], ['tun', 22]]) {
    await ol(`hovli-${n}`, 'home', h, B, [[19.75, 13.75, -1.5], [40, 2, -3]]);
    await ol(`ufq-${n}`, 'home', h, { x: 12, y: 12, z: -1.6, yaw: 0 }, [[19.0, 13.75, -1.5], [60, 11, -8]]);
  }
  if (bol.includes('parda')) {
    await ol('parda-0', 'home', 13, { x: 12, y: 12, z: -4, yaw: 0 }, [[14.6, 13.6, -0.2], [18, 13.0, -0.4]]);
    // o'yinchi yo'li: deraza yonidagi haqiqiy tugma (yurish + qo'l harakati bilan)
    const oyna = await P.evaluate(() => { const w = __sevgi.interiors.ctxOf('home').home.anchors?.livingWindow; return w ? [w.x, w.z] : [17.9, -0.4]; });
    await ol('parda-tugma', 'home', 13, { x: oyna[0] - 0.9, y: 12, z: oyna[1], yaw: Math.PI / 2 });
    const T = () => P.evaluate(() => { const h = __sevgi.interiors.ctxOf('home').home, o = __sevgi.interact.options.find((x) => x.id === 'cur-l'); o?.run(); return { bor: !!o, oldin: h.state.curtains.living }; });
    console.log('cur-l', await T());
    await P.waitForFunction(() => __sevgi.interiors.ctxOf('home').home.state.curtains.living === 1, null, { timeout: 8000 });
    console.log('cur-l yopdi');
    await P.evaluate(() => __sevgi.interiors.ctxOf('home').home.apply({ curtains: { living: 1, bed: 1 } }));
    await P.waitForTimeout(2200);
    await ol('parda-1', 'home', 13, { x: 12, y: 12, z: -4, yaw: 0 }, [[14.6, 13.6, -0.2], [18, 13.0, -0.4]]);
    await ol('parda-2', 'home', 13, { x: 12, y: 12, z: -4, yaw: 0 }, [[16.9, 13.3, 1.7], [17.8, 12.7, -0.6]]);
    await ol('parda-3', 'home', 13, { x: 12, y: 12, z: -4, yaw: 0 }, [[9.4, 13.5, -8.2], [6, 12.9, -9.6]]);
  }
  if (bol.includes('soch')) {
    const J = { x: 12, y: 12, z: -3.4, yaw: 0 };
    await ol('soch-1', 'home', 13, J, [[12, 13.62, -2.62], [12, 13.55, -3.4]]);
    await ol('soch-2', 'home', 13, J, [[12.55, 13.7, -2.95], [12, 13.55, -3.4]]);
    await ol('soch-3', 'home', 13, J, [[11.6, 13.75, -4.1], [12, 13.55, -3.4]]);
  }
  if (bol.includes('bezash')) {
    await ol('bezash-0', 'home', 13, { x: 12, y: 12, z: -3, yaw: 1 });
    const o = await P.evaluate(() => __sevgi.interact.options.map((x) => x.id + '|' + x.label));
    console.log(o);
    await P.evaluate(() => { __sevgi.homeLife.debugView(null); return __sevgi.homeLife.enterDecor(); });
    await P.waitForTimeout(1500);
    await shot('bezash-1');
  }
  if (bol.includes('market')) {
    await ol('market-1', 'market', 14, { x: 0, y: 0, z: -2, yaw: Math.PI });
    await ol('market-2', 'market', 14, { x: -1.6, y: 0, z: -9, yaw: Math.PI / 2 }, [[-1.8, 1.9, -1.2], [-4.4, 1.0, -9]]);
    await ol('market-3', 'market', 14, { x: -1.6, y: 0, z: -11, yaw: 0 }, [[-0.4, 1.9, -11.6], [1.5, 1.1, -4]]);
  }
  if (bol.includes('yolak')) {
    await ol('yolak-1', 'home', 14, { x: 1.5, y: 12, z: -4.5, yaw: 2.6 });
    await ol('yolak-2', 'home', 14, { x: 3, y: 12, z: -6, yaw: 1 }, [[-2.3, 13.9, -0.6], [2.5, 13, -7.5]]);
    await ol('lobbi', 'home', 14, { x: 1, y: 0, z: -5, yaw: 0 }, [[2.6, 1.8, -7.2], [-0.4, 1.1, 0]]);
    await ol('zina', 'home', 14, { x: -2, y: 12, z: -1.4, yaw: -2.4 }, [[-2.2, 13.8, -0.7], [-4.6, 13, -5]]);
    await P.evaluate(() => { const L = __sevgi.interiors.lift; __sevgi.interiors.teleportLocal({ x: 0, y: 12, z: -6.8, yaw: Math.PI }); __sevgi.homeLife.debugView(null); });
    await P.waitForTimeout(400);
    await P.evaluate(() => __sevgi.interact.options.find((o) => o.id === 'lift-call')?.run());
    await waitFor(P, () => __sevgi.interiors.lift.state.open > 0.96, 9000);
    await ol('lift-1', 'home', 14, { x: 0, y: 12, z: -6.6, yaw: Math.PI });
    await ol('lift-2', 'home', 14, { x: -0.3, y: 12, z: -9.3, yaw: 0 }, [[0.75, 13.75, -9.95], [-0.5, 13.1, -8.2]]);
  }
  if (bol.includes('kocha')) {
    await P.waitForFunction(() => window.__shaharIsidi, null, { timeout: 40000 }).catch(() => {});
    const d = await P.evaluate(async () => { if (__sevgi.interiors.inside) await __sevgi.interiors.exit(); const d = __sevgi.world.city.doors.find((q) => q.id === 'home'); return [d.x, d.z, d.nx, d.nz]; });
    console.log('uy eshigi', d);
    const kam = async (n, h, p, l) => { await P.evaluate(([h, p, l]) => { __sevgi.tod.setHour(h); const o = __sevgi.interiors.toWorld('home', { x: 0, y: 0, z: 0 }); const f = ([x, y, z]) => ({ x: x - o.x, y, z: z - o.z }); __sevgi.homeLife.debugView(f(p), f(l)); }, [h, p, l]); await P.waitForTimeout(900); await shot(n); };
    const [x, z, , nz] = d;
    for (const [t, h] of [['kun', 13], ['shom', 18.6], ['tun', 22]]) await kam(`fasad-${t}`, h, [x + 9, 23, z + nz * 40], [x - 8, 15, z]);
    await kam('kirish', 13, [x + 2.6, 2, z + nz * 5.6], [x - 0.8, 2.2, z]);
    await kam('svetofor', 13, [x - 36, 3.2, z + nz * 9], [x - 43, 3, z + nz * 13]);
    const turlar = await P.evaluate(() => __sevgi.world.city.uylar || []);
    for (const [i, u] of [0, 1, 2].map((t) => turlar.find((u) => u.tur === t && u.y0 > 4 && Math.abs(u.x) > 60)).filter(Boolean).entries()) await kam(`tur-${i}`, 13, [u.x + 7, u.y0 + 11, u.z + u.nz * (u.d / 2 + 13)], [u.x - 1, u.y0 + 9, u.z]);
  }
  if (bol.includes('fps')) for (const h of [13, 18.6, 22]) { // haqiqiy o'yin kamerasi bilan, balkonda
    await ol(`balkon-${h}`, 'home', h, B, null, 2500);
    console.log('balkon soat', h, await P.evaluate(async () => { const d = []; let a = performance.now(); const t = a; while (a - t < 5000) { await new Promise(requestAnimationFrame); const n = performance.now(); d.push(n - a); a = n; } d.sort((x, y) => x - y); return { fps: Math.round(d.length / 5), ms95: +d[Math.floor(d.length * 0.95)].toFixed(1), pr: __sevgi.renderer.getPixelRatio() }; }));
  }
  const m = await P.evaluate(async () => { let n = 0; const t = performance.now(); do { await new Promise(requestAnimationFrame); n++; } while (performance.now() - t < 1500); return { fps: Math.round(n / ((performance.now() - t) / 1000)), calls: __sevgi.renderer.info.render.calls, tri: __sevgi.renderer.info.render.triangles }; });
  console.log(m, P.errors);
} finally { clearTimeout(vaqt); await b.close(); }
