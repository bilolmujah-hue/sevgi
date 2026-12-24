// Uy kadrlari: bitta sahifa, bir necha kamera va soat (uy lokal koordinatalarida, pol 12 m).
//   node tests/sim/uy.mjs <papka> '[{"n":"nom","s":20.5,"c":[x,y,z],"l":[x,y,z],"f":fov,"holat":{...},"p":[x,z,yaw]}]'
// y — poldan; holat — uy holati (chiroq, TV, parda); p — o'yinchini shu yerga qo'yib o'yin kamerasidan kadr
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const [out, arg] = process.argv.slice(2);
const kadr = JSON.parse(arg);
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const browser = await launch();
try {
  const A = await mkPage(browser, { mobile: !!process.env.TEL, w: +(process.env.W || 1280), h: +(process.env.H || 720) });
  await A.goto(`${GAME}?dev=42&q=${process.env.Q || 'high'}&soat=${kadr[0].s ?? 20.5}&stop${process.env.URLQ || ''}`);
  await waitFor(A, () => window.__sevgi?.homeLife && window.__sevgi.interiors.inside === 'home' && !document.querySelector('#loading:not(.hidden):not([hidden])')?.offsetParent, 60000);
  if (!process.env.HUD) await A.addStyleTag({ content: '#hud,.toast,#stats{opacity:0!important}' });
  await wait(4000);
  for (const k of kadr) {
    await A.evaluate((k) => {
      const s = window.__sevgi;
      if (k.s != null) s.tod.setHour(k.s);
      if (k.holat) s.interiors.ctxOf('home').home.apply(k.holat);
      if (k.p) { s.interiors.teleportLocal({ x: k.p[0], y: 12, z: k.p[1], yaw: k.p[2] }); s.followCam.setBehind(k.p[2], 0.2); }
      const cam = s.world.camera;
      s.__fov ??= cam.fov;
      cam.fov = k.f || s.__fov;
      cam.updateProjectionMatrix();
      const v = (a) => a && { x: a[0], y: a[1] + 12, z: a[2] };
      s.homeLife.debugView(v(k.c), v(k.l));
    }, k);
    if (k.amal) { // yaqindagi amalni bajarish (yorlig'ida shu so'z bor)
      await wait(500);
      const ok = await A.evaluate((n) => { const o = window.__sevgi.interact.options.find((q) => q.label.includes(n)); o?.run(); return !!o; }, k.amal);
      if (!ok) console.log(k.n, 'AMAL YOQ', k.amal);
    }
    await wait(k.kut || 1500);
    await A.screenshot({ path: `${out}/${k.n}.jpg`, type: 'jpeg', quality: 93 });
    const st = await A.evaluate(() => window.__sevgiStats);
    if (st) console.log(k.n, `fps ${st.fps} chaqiruv ${st.calls} uchburchak ${(st.triangles / 1e6).toFixed(2)}M`);
  }
  console.log('xatolar', A.errors.length, A.errors.slice(0, 4).join('\n').slice(0, 600));
} finally {
  await browser.close();
}
