// A/B: bitta sahnada sozlamalarni almashtirib kadr vaqtini solishtirish (navbatma-navbat, isish ta'siri bo'lmasin)
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const browser = await launch();
try {
  const A = await mkPage(browser, { mobile: false, w: +(process.env.W || 1920), h: +(process.env.H || 1080) });
  await A.goto(`${GAME}?dev=42&q=${process.env.Q || 'high'}&soat=${process.argv[2] || 15}&stop${process.env.UY ? '' : '&street'}${process.env.URLQ || ''}`);
  await waitFor(A, () => window.__sevgi?.world && window.__sevgiStats && !document.querySelector('#loading:not(.hidden):not([hidden])')?.offsetParent, 60000);
  await wait(6000);
  const live = await A.evaluate(async () => { let n = 0; const t = performance.now(); await new Promise((ok) => { const f = () => { n++; performance.now() - t > 5000 ? ok() : requestAnimationFrame(f); }; requestAnimationFrame(f); }); return (n / 5).toFixed(0); });
  console.log('jonli fps', live);
  const R = await A.evaluate(async () => {
    const s = window.__sevgi, r = s.renderer, gl = r.getContext(), px = new Uint8Array(4), P = s.postfx.composer.passes;
    const ao = P.find((p) => p.configuration), c = ao?.configuration, sun = s.world.sky.sun;
    const guruh = {};
    const nomla = (o) => { const m = [].concat(o.material)[0]; const k = m.customProgramCacheKey?.() || ''; return (k.length < 40 && k ? k : m.type) + (o.isInstancedMesh ? '/inst' : '') + (m.transparent ? '/shaffof' : '') + (m.alphaTest ? '/kesik' : ''); };
    s.world.scene.traverseVisible((o) => { if (o.isMesh && o.geometry.attributes.position) (guruh[nomla(o)] ??= []).push(o); });
    const V = {
      asos: [() => {}, () => {}],
      'ao yoq': [() => (ao.enabled = false), () => (ao.enabled = true)],
      'soya yoq': [() => (r.shadowMap.enabled = true, r.shadowMap.autoUpdate = false), () => (r.shadowMap.autoUpdate = true)],
      'olcham .85': [() => s.gfx.setScale(0.85), () => s.gfx.setScale(1)],
      'olcham .7': [() => s.gfx.setScale(0.7), () => s.gfx.setScale(1)],
      'olcham .35': [() => s.gfx.setScale(0.35), () => s.gfx.setScale(1)],
      'smaa+bloom yoq': [() => (P.at(-1).enabled = false), () => (P.at(-1).enabled = true)],
      ...Object.fromEntries(Object.entries(guruh).map(([k, list]) => ['-' + k, [() => list.forEach((o) => (o.visible = false)), () => list.forEach((o) => (o.visible = true))]])),
    };
    const T = Object.fromEntries(Object.keys(V).map((k) => [k, []]));
    const kadr = () => { const t = performance.now(); r.info.reset(); s.postfx.render(0.016); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    for (let q = 0; q < 4; q++) for (const [k, [on, off]] of Object.entries(V)) { if (!ao && k.startsWith('ao')) continue; on(); kadr(); kadr(); for (let i = 0; i < 5; i++) T[k].push(kadr()); off(); }
    return Object.entries(T).filter(([, a]) => a.length).map(([k, a]) => k.padEnd(16) + a.sort((x, y) => x - y)[a.length >> 1].toFixed(1));
  });
  console.log(R.join('\n')); console.log('xatolar', A.errors.length);
} finally { await browser.close(); }
