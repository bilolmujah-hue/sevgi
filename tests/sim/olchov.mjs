// Kadr vaqtini qismlarga ajratib o'lchash: GPU tugashi kutiladi (readPixels), har gal bitta qism o'chiriladi.
//   Q=high W=1920 H=1080 node tests/sim/olchov.mjs [soat]
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const browser = await launch();
try {
  const A = await mkPage(browser, { mobile: false, w: +(process.env.W || 1920), h: +(process.env.H || 1080) });
  await A.goto(`${GAME}?dev=42&q=${process.env.Q || 'high'}&soat=${process.argv[2] || 15}&stop${process.env.UY ? '' : '&street'}${process.env.URLQ || ''}`);
  await waitFor(A, () => window.__sevgi?.world && window.__sevgiStats && !document.querySelector('#loading:not(.hidden):not([hidden])')?.offsetParent, 60000);
  await wait(5000);
  const R = await A.evaluate(async (KISQA) => {
    const s = window.__sevgi, r = s.renderer, gl = r.getContext(), sc = s.world.scene, px = new Uint8Array(4);
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const out = [['GPU', gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)], ['fps (jonli)', window.__sevgiStats.fps]];
    const olch = () => {
      const T = [], C = [];
      for (let i = 0; i < 9; i++) {
        const t = performance.now(); r.info.reset(); s.postfx.render(0.016); const c = performance.now();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (i > 1) { T.push(performance.now() - t); C.push(c - t); }
      }
      const m = (a) => a.sort((x, y) => x - y)[a.length >> 1];
      return [m(T).toFixed(1), m(C).toFixed(1), r.info.render.calls, (r.info.render.triangles / 1e6).toFixed(2)];
    };
    out.push(['HAMMASI ms|cpu|chaqiruv|uchb', ...olch()]);
    const P = s.postfx.composer?.passes || [];
    for (const p of P) { if (p === P[0] || p === P.at(-1)) continue; const e = p.enabled; p.enabled = false; out.push(['- pass ' + p.constructor.name + (e ? '' : ' (ochiq emas)'), ...olch()]); p.enabled = e; }
    const sm = r.shadowMap; sm.autoUpdate = false; out.push(['- soya yangilanishi', ...olch()]); sm.autoUpdate = true;
    // piksel narxi: kichik ichki o'lcham; shader narxi: hamma material sodda; ortiqcha chizish: avval faqat chuqurlik
    s.gfx.setScale(0.7); out.push(['- o\'lcham 0.7', ...olch()]); s.gfx.setScale(1);
    const eski = new Map(); let namuna = null;
    s.world.scene.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && o.material.normalMap && !namuna) namuna = o.material; });
    const mats = new Set(); s.world.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) mats.add(m); });
    const guruh = {}; for (const m of mats) (guruh[m.type + (m.customProgramCacheKey?.()?.length > 60 ? '*' : '')] ??= []).push(m);
    out.push(['materiallar', JSON.stringify(Object.fromEntries(Object.entries(guruh).map(([k, v]) => [k, v.length])))]);
    for (const m of mats) { eski.set(m, m.envMapIntensity); }
    const L = []; sc.traverse((o) => o.isLight && L.push(o.type + (o.castShadow ? '(soya ' + o.shadow.mapSize.x + ')' : '') + (o.visible ? '' : ' yopiq'))); out.push(['chiroqlar', L.join(', ')]);
    if (KISQA) return out;
    const bolalar = []; const yig = (g, d) => { for (const o of g.children) { if (!o.visible) continue; if (o.isLight) continue; bolalar.push([o, d]); if (d < 1 && o.children.length > 1 && !o.isMesh) yig(o, d + 1); } }; yig(sc, 0);
    const q = [];
    const uch = (o) => { let n = 0; o.traverseVisible((m) => { if (m.isMesh) { const g = m.geometry; n += 20000 + (g.index?.count ?? g.attributes.position?.count ?? 0) / 3 * (m.isInstancedMesh ? m.count : 1); } }); return n; };
    bolalar.sort((a, b) => uch(b[0]) - uch(a[0])); bolalar.length = Math.min(bolalar.length, 34);
    const t0 = performance.now();
    for (const [o, d] of bolalar) { if (performance.now() - t0 > 45000) break; o.visible = false; const v = olch(); o.visible = true; q.push([' '.repeat(d) + '- ' + (o.name || o.type) + '#' + o.id + ' ' + (o.material?.name || o.material?.type || '') + ' n' + o.children.length + (o.isInstancedMesh ? ' inst' + o.count : ''), ...v]); }
    q.sort((a, b) => a[1] - b[1]);
    out.push(...q.slice(0, 26));
    out.push(['HAMMASI (yana)', ...olch()]);
    // sahna mantig'i (JS)
    return out;
  }, !!process.env.QISQA);
  for (const l of R) console.log(l.join(' | '));
  console.log('xatolar', A.errors.length, A.errors.slice(0, 2).join('\n').slice(0, 300));
} finally { await browser.close(); }
