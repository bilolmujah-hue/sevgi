// Ko'cha kadrlari: bitta sahifa, bir necha kamera va soat, o'rtacha FPS bilan.
//   node tests/sim/kocha.mjs <papka> '<json>'     Q=high|medium|low|ultra, W=1920 H=1080
// json: [{"n":"nom","s":soat,"p":[x,z,yaw],"c":[kx,ky,kz],"l":[qx,qy,qz],"f":fov,"yur":ms}]
//   p — o'yinchi joyi, c/l — kamera joyi va qaragan nuqtasi (dunyoda), yur — shuncha vaqt yurib keyin kadr
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, AV_M, AV_F, GAME } from './lib.mjs';

const [out, arg] = process.argv.slice(2);
const kadr = JSON.parse(arg);
const QIZ = !!process.env.QIZ; // 43 — Malika
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(QIZ ? 43 : 42, { ...(QIZ ? AV_F : AV_M), bag: 0 });
const browser = await launch();
try {
  const w = +(process.env.W || 1920), h = +(process.env.H || 1080);
  const A = await mkPage(browser, { mobile: false, w, h });
  await A.goto(`${GAME}?dev=${QIZ ? 43 : 42}&q=${process.env.Q || 'high'}&soat=${kadr[0].s ?? 15}&stop&namuna&street${process.env.URLQ || ''}`);
  await waitFor(A, () => window.__sevgi?.world && window.__sevgiStats && !document.querySelector('#loading:not(.hidden):not([hidden])')?.offsetParent, 60000);
  await A.addStyleTag({ content: '#hud,.toast,#stats{opacity:0!important}' });
  await A.evaluate(() => {
    const s = window.__sevgi, cam = s.world.camera, orig = s.followCam.update;
    s.followCam.update = (...a) => (window.__cam ? window.__cam(s, cam) : orig(...a));
  });
  await wait(1500);
  for (const k of kadr) {
    await A.evaluate((k) => {
      const s = window.__sevgi;
      if (k.s != null) s.tod.setHour(k.s);
      if (k.j) { // ["benches", nechanchi]: c va l shu jihozga nisbatan (uning yo'nalishida)
        const [x, y, z, w = 0] = s.world.city.jihoz[k.j[0]][k.j[1]];
        const d = ([a, b, e]) => [x + Math.cos(w) * a + Math.sin(w) * e, y + b, z - Math.sin(w) * a + Math.cos(w) * e];
        k.c = d(k.c); k.l = d(k.l);
      }
      if (k.p) { s.player.teleport({ x: k.p[0], y: 0.2, z: k.p[1] }); s.player.setYaw(k.p[2] || 0); s.followCam.setBehind(k.p[2] || 0, 0.12); }
      window.__cam = null;
      const [c, l] = [k.c, k.l];
      if (c && !k.yur) window.__cam = (s, cam) => { cam.fov = k.f || 45; cam.updateProjectionMatrix(); cam.position.set(...c); cam.lookAt(...l); };
    }, k);
    if (k.yur) {
      await wait(300);
      await A.keyboard.down('KeyW');
      await wait(k.yur);
      await A.evaluate((k) => { window.__cam = (s, cam) => { const p = s.avatar.root.position, y = s.avatar.root.rotation.y + k.c[0]; cam.fov = k.f || 30; cam.updateProjectionMatrix(); cam.position.set(p.x + Math.sin(y) * k.c[2], p.y + k.c[1], p.z + Math.cos(y) * k.c[2]); cam.lookAt(p.x, p.y + k.l[1], p.z); }; }, k);
      for (let i = 0; i < (k.faza || 1); i++) { await wait(230); await A.screenshot({ path: `${out}/${k.n}${k.faza ? i + 1 : ''}.jpg`, type: 'jpeg', quality: 93 }); }
      await A.keyboard.up('KeyW');
    } else {
      await wait(k.kut || 1300);
      await A.screenshot({ path: `${out}/${k.n}.jpg`, type: 'jpeg', quality: 93 });
    }
    const st = await A.evaluate(() => window.__sevgiStats);
    console.log(k.n, `fps ${st.fps} chaqiruv ${st.calls} uchburchak ${(st.triangles / 1e6).toFixed(2)}M tekstura ${st.textures}`);
  }
  console.log('xatolar', A.errors.length, A.errors.slice(0, 4).join('\n').slice(0, 600));
} finally {
  await browser.close();
}
