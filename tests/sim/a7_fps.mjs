// Ko'cha FPS, 1080p. Q=high; MOS=1 — ?q= siz (haqiqiy o'yindagidek avtomatik moslashuv bilan); TAHLIL=1 — nima qancha ms olishi
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
await setAvatar(42, AV_M);
const Q = process.env.Q || 'high', b = await launch(); const v = setTimeout(() => { console.log('115 s chegara'); b.close(); }, 115000);
try {
  const P = await mkPage(b, { mobile: false, w: 1920, h: 1080 });
  if (process.env.MOS) await P.addInitScript((q) => localStorage.setItem('sevgi.quality', q), Q);
  await P.goto(`${GAME}?dev=42&stop&soat=13${process.env.MOS ? '' : '&q=' + Q}`);
  await waitFor(P, () => window.__sevgi?.homeLife?.home && __sevgi.interiors.inside === 'home', 60000);
  await P.waitForFunction(() => window.__shaharIsidi, null, { timeout: 45000 }).catch(() => console.log('isimadi'));
  await P.evaluate(() => __sevgi.interiors.exit()); await P.waitForTimeout(1500);
  const olch = (ms = 2500) => P.evaluate(async (ms) => { const d = []; let a = performance.now(); const t = a; while (a - t < ms) { await new Promise(requestAnimationFrame); const c = performance.now(); d.push(c - a); a = c; } d.sort((x, y) => x - y); return { fps: Math.round((1000 * d.length) / d.reduce((x, y) => x + y)), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), uchb: __sevgi.renderer.info.render.triangles, chaq: __sevgi.renderer.info.render.calls, pr: +__sevgi.renderer.getPixelRatio().toFixed(2) }; }, ms);
  const joy = (h, x, z, yaw) => P.evaluate(([h, x, z, yaw]) => { const s = __sevgi; s.tod.setHour(h); s.player.teleport({ x, y: 0.2, z }); s.player.setYaw(yaw); s.followCam.setBehind(yaw, 0.12); }, [h, x, z, yaw]);
  console.log(await P.evaluate(() => __sevgi.quality.gpu), await P.evaluate(() => 'integr ' + __sevgi.quality.integr));
  if (process.env.TAHLIL) {
    await joy(13, 126, -13.6, -Math.PI / 2); await P.waitForTimeout(1500);
    console.log('asl', JSON.stringify(await olch()));
    const sin = async (nom, qil, qayt) => { await P.evaluate(qil); await P.waitForTimeout(500); console.log(nom.padEnd(14), JSON.stringify(await olch(2000))); await P.evaluate(qayt); await P.waitForTimeout(200); };
    const yash = (nom, re) => sin(nom, `(() => { window.__y = []; __sevgi.world.scene.traverseVisible((o) => { if (!o.isMesh) return; const g = o.geometry, k = (o.name || '') + ' ' + [o.material].flat().map((m) => (m.name || '') + (m.customProgramCacheKey?.().slice(-40) || '')).join() + ' geo' + Math.round(((g.index ? g.index.count : g.attributes.position?.count) || 0) / 3) + ' x' + (o.count ?? 1); if (${re}.test(k)) __y.push(o); }); __y.forEach((o) => (o.visible = false)); })()`, '__y.forEach((o) => (o.visible = true))');
    await sin('AO yo\'q', () => { window.__ao = __sevgi.postfx.composer.passes[1]; __ao.enabled = false; }, () => { __ao.enabled = true; });
    await sin('faqat sahna', () => { window.__r = __sevgi.postfx.composer.passes.slice(1).map((p) => [p, p.enabled]); __r.slice(0, -1).forEach(([p]) => (p.enabled = false)); }, () => __r.forEach(([p, e]) => (p.enabled = e)));
    console.log(await P.evaluate(() => { const r = []; __sevgi.world.scene.traverseVisible((o) => o.isLight && r.push(o.type + ' ' + o.intensity.toFixed(2) + (o.castShadow ? ' soya ' + o.shadow.mapSize.x : ''))); return r.join(', '); }));
    const chir = (sh) => `(() => { window.__l = []; __sevgi.world.scene.traverseVisible((o) => { if (o.isDirectionalLight && (${sh})) __l.push(o); }); __l.forEach((o) => (o.visible = false)); })()`, qayt = '__l.forEach((o) => (o.visible = true))';
    const sinK = async (n, q, r) => { await P.evaluate(q); await P.waitForTimeout(6000); await sin(n, '0', '0'); await P.evaluate(r); await P.waitForTimeout(4000); await sin('  (asl)', '0', '0'); };
    await sinK('soyasiz chir.', chir('!o.castShadow'), qayt);
    await sinK('env yo\'q', '(window.__e = __sevgi.world.scene.environment, __sevgi.world.scene.environment = null)', '__sevgi.world.scene.environment = __e');
    await sinK('soya olmaydi', `(() => { window.__q = []; __sevgi.world.scene.traverse((o) => { if (o.isMesh && o.receiveShadow) { __q.push(o); o.receiveShadow = false; } }); })()`, '__q.forEach((o) => (o.receiveShadow = true))');
    // eng og'ir guruhlar
    console.log(await P.evaluate(() => { const m = {}; __sevgi.world.scene.traverseVisible((o) => { if (!o.isMesh) return; const g = o.geometry, n = ((g.index ? g.index.count : g.attributes.position?.count) || 0) / 3 * (o.isInstancedMesh ? o.count : 1); let q = o; while (q.parent && q.parent !== __sevgi.world.scene) q = q.parent; const k = (q.name || q.type) + ' > ' + ((o.name || '').split('|')[0] || [o.material].flat().map((m) => m.name || m.customProgramCacheKey?.().slice(-24) || m.type).join('+') + ' geo' + Math.round(((g.index ? g.index.count : g.attributes.position?.count) || 0) / 3) + ' x' + (o.count ?? 1)); (m[k] ||= [0, 0, 0]); m[k][0] += n; m[k][1]++; if (o.castShadow) m[k][2] += n; }); return Object.entries(m).sort((a, b) => b[1][0] - a[1][0]).slice(0, 30).map(([k, v]) => k + ': ' + v.map((x) => Math.round(x)).join(' / ')).join('\n'); }));
  } else {
    if (process.env.MOS) { await joy(13, 126, -13.6, -Math.PI / 2); await P.waitForTimeout(24000); }
    for (const [t, h] of [['kun', 13], ['shom', 18.5], ['tun', 22]]) for (const [n, x, z, yaw] of [['garb', 126, -13.6, -Math.PI / 2], ['sharq', 100, -13.6, Math.PI / 2]]) { await joy(h, x, z, yaw); await P.waitForTimeout(1000); console.log(t, n, JSON.stringify(await olch(2500))); }
  }
  console.log('xato', JSON.stringify(P.errors.slice(0, 3)));
} finally { clearTimeout(v); await b.close(); }
