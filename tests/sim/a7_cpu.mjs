// Ko'chada bir kadr: CPU qismlari (CDP profil) va GPU vaqti (timer query). node tests/sim/a7_cpu.mjs
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
await setAvatar(42, AV_M);
const b = await launch(); const t = setTimeout(() => b.close(), 100000);
try {
  const P = await mkPage(b, { mobile: false, w: 1920, h: 1080 });
  await P.goto(`${GAME}?q=${process.env.Q || 'high'}&dev=42&stop&soat=${process.env.H || 18.5}`);
  await waitFor(P, () => window.__shaharIsidi, 80000);
  await P.evaluate(async () => { const s = __sevgi; await s.interiors.exit(); s.player.teleport({ x: 126, y: 0.2, z: -13.6 }); s.player.setYaw(-Math.PI / 2); s.followCam.setBehind(-Math.PI / 2, 0.12); });
  await P.waitForTimeout(3000);
  const o = () => P.evaluate(async () => {
    const s = __sevgi, gl = s.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), f = s.postfx.render, G = [], C = []; const q = [];
    s.postfx.render = (dt) => { const a = performance.now(); let k = null; if (ext) { k = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, k); } f(dt); if (k) { gl.endQuery(ext.TIME_ELAPSED_EXT); q.push(k); } C.push(performance.now() - a); };
    let n = 0; const t = performance.now(); while (performance.now() - t < 3000) { await new Promise(requestAnimationFrame); n++; while (q.length && gl.getQueryParameter(q[0], gl.QUERY_RESULT_AVAILABLE)) { G.push(gl.getQueryParameter(q[0], gl.QUERY_RESULT) / 1e6); q.shift(); } }
    s.postfx.render = f; const m = (a) => a.length ? +(a.sort((x, y) => x - y)[a.length >> 1]).toFixed(1) : null; return { kadr: +(3000 / n).toFixed(1), renderCPU: m(C), GPU: m(G), n: G.length };
  });
  console.log(JSON.stringify(await o()));
  const c = await P.context().newCDPSession(P); await c.send('Profiler.enable'); await c.send('Profiler.start'); await P.waitForTimeout(3000); const { profile } = await c.send('Profiler.stop');
  const self = {}; const dt = profile.timeDeltas; const id = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((s, i) => { const n = id.get(s).callFrame, k = n.functionName + ' ' + n.lineNumber; self[k] = (self[k] || 0) + dt[i]; });
  console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${(v / 30000).toFixed(1)}% ${k}`).join('\n'));
  for (const [n, f] of [['AO yo‘q', () => (__sevgi.postfx.composer.passes[1].enabled = false)], ['+0.75', () => __sevgi.gfx.setScale(0.75)], ['+faqat osmon', () => __sevgi.world.scene.traverse((m) => m.isMesh && m.layers.set(5))]]) { await P.evaluate(f); await P.waitForTimeout(800); console.log(n, JSON.stringify(await o())); }
} finally { clearTimeout(t); await b.close(); }
