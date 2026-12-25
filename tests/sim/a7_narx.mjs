// Ko'cha narxi: nimani o'chirsa FPS qancha oshadi (1080p Yuqori). node tests/sim/a7_narx.mjs
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
await setAvatar(42, AV_M);
const b = await launch(); const t = setTimeout(() => b.close(), 110000);
try {
  const P = await mkPage(b, { mobile: false, w: 1920, h: 1080 });
  await P.goto(`${GAME}?q=${process.env.Q || 'high'}&dev=42&stop&soat=${process.env.H || 18.5}&${process.env.X || ''}`);
  await waitFor(P, () => window.__shaharIsidi, 80000);
  await P.evaluate(async () => { const s = __sevgi; await s.interiors.exit(); s.player.teleport({ x: 126, y: 0.2, z: -13.6 }); s.player.setYaw(-Math.PI / 2); s.followCam.setBehind(-Math.PI / 2, 0.12); });
  await P.waitForTimeout(2500);
  const M = async (n) => { await P.waitForTimeout(350); const r = await P.evaluate(async () => { const s = __sevgi; let cpu = 0, k = 0; const f = s.postfx.render; const d = []; let a = performance.now(); const t = a; while (a - t < 2000) { await new Promise(requestAnimationFrame); const n = performance.now(); d.push(n - a); a = n; } const i = s.renderer.info.render; return { ms: +(2000 / d.length).toFixed(1), calls: i.calls, tri: +(i.triangles / 1e6).toFixed(2) }; }); console.log(n.padEnd(16), JSON.stringify(r)); };
  await M('asl');
  await P.evaluate(() => { window.__p = __sevgi.postfx.composer.passes; console.log(window.__p.map((p) => p.name)); });
  console.log(await P.evaluate(() => window.__p.map((p) => p.name || p.constructor.name)), await P.evaluate(() => { const o = {}; for (const c of __sevgi.world.scene.children) { let n = 0, tr = 0; c.traverse((m) => { if (m.isMesh) { n++; const g = m.geometry; tr += (g.index ? g.index.count : g.attributes.position?.count || 0) / 3 * (m.count ?? 1); } }); o[(c.name || c.type) + '#' + c.id] = [n, Math.round(tr / 1000)]; } return JSON.stringify(o); }));
  await P.evaluate(() => (__p[1].enabled = false)); await M('AO yo‘q');
  await P.evaluate(() => { __p[1].enabled = true; __sevgi.gfx.setScale(0.6); }); await M('o‘lcham 0.6');
  await P.evaluate(() => { __sevgi.gfx.setScale(1); window.__sh = []; __sevgi.world.scene.traverse((o) => { if (o.isLight && o.castShadow) { __sh.push(o); o.shadow.autoUpdate = false; } }); }); await M('soya muzlagan');
  await P.evaluate(() => { __sevgi.renderer.shadowMap.enabled = false; __sh.forEach((o) => (o.castShadow = false)); }); await P.waitForTimeout(2500); await M('soyasiz');
  await P.evaluate(() => { __sevgi.renderer.shadowMap.enabled = true; __sh.forEach((o) => (o.castShadow = true)); }); await P.waitForTimeout(2000);
  const ids = await P.evaluate(() => { const r = []; __sevgi.world.scene.traverse((m) => { if (m.isMesh && m.visible) { const g = m.geometry, tr = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3 * (m.count ?? 1); r.push([m.id, Math.round(tr / 1000), m.name || m.material?.name || '', m.material?.type, !!m.material?.alphaTest, m.parent?.name]); } }); return r.sort((a, b) => b[1] - a[1]).slice(0, 14); });
  console.log(ids.map((v) => v.join('|')).join('\n'));
  const grp = { daraxt: (m) => m.material?.alphaTest > 0 || /barg|leaf|daraxt|impostor|tana/i.test(m.name + m.material?.name), bino: (m) => /facade|bino|gisht|uy/i.test(m.name + (m.material?.name || '')) };
  for (const k of Object.keys(grp)) { await P.evaluate((src) => { const f = eval(src); window.__h = []; __sevgi.world.scene.traverse((m) => { if (m.isMesh && m.visible && f(m)) { __h.push(m); m.layers.set(5); } }); }, grp[k].toString()); await M(k + ' yo‘q'); await P.evaluate(() => __h.forEach((m) => m.layers.set(0))); }
} finally { clearTimeout(t); await b.close(); }
