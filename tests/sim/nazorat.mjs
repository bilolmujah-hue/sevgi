// 6-topshiriq: 10 ta nazorat kadri (kompyuter 1280×720 "Yuqori", telefon 390×844 "O'rta").
// Ikkita o'yinchi (Ali, Malika) bitta xonada; har kadr ikkala o'lchamda bir vaqtda olinadi.
//   node tests/sim/nazorat.mjs game/docs/3d/oldin [kadr nomlari...]
// Kerak: tests/dev_server.py va game/ da `VITE_API_URL=http://localhost:8765 VITE_DEV_LOGIN=1 npm run dev`
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, j, AV_M, AV_F, GAME } from './lib.mjs';

const out = process.argv[2];
const only = process.argv.slice(3);
fs.mkdirSync(`${out}/kompyuter`, { recursive: true });
fs.mkdirSync(`${out}/telefon`, { recursive: true });

await setAvatar(42, AV_M);
await setAvatar(43, AV_F);
const mt = (await j('/api/dev/messenger_token?chat_id=42')).token;
let inv;
for (let i = 0; i < 6 && !inv?.room_id; i++) {
  inv = await j('/api/game/invite', { method: 'POST', headers: { Authorization: 'Bearer ' + mt }, body: JSON.stringify({ to_chat_id: 43 }) });
  if (!inv.room_id) await new Promise((r) => setTimeout(r, 2500)); // takliflar orasidagi cheklov
}
const browser = await launch();
const A = await mkPage(browser, { mobile: false, w: 1280, h: 720 });
const B = await mkPage(browser, { mobile: true, w: 390, h: 844 });
const url = (id, q) => `${GAME}?dev=${id}&room=${inv.room_id}&q=${q}&soat=17&stop`;
await A.goto(url(42, 'high'));
await waitFor(A, () => window.__sevgi?.coop?.room && window.__sevgi.interiors.inside === 'home', 90000);
await B.goto(url(43, 'medium'));
await waitFor(B, () => window.__sevgi?.coop?.room && window.__sevgi.interiors.inside === 'home', 90000);
await waitFor(A, () => window.__sevgi.coop.partnerOnline, 20000);
const both = [A, B];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

for (const P of both) {
  await P.addStyleTag({ content: '#hud,.coop-ask,.toast{opacity:0!important}' });
  await P.evaluate(() => {
    const s = window.__sevgi;
    const orig = s.followCam.update;
    const cam = s.world.camera;
    s.followCam.update = (...a) => {
      if (!window.__cam) return orig(...a);
      const c = window.__cam();
      cam.fov = c.fov;
      cam.updateProjectionMatrix();
      cam.position.set(...c.pos);
      cam.lookAt(...c.look);
    };
    // g: qaysi jins; dist/h: masofa va balandlik; side: yon burchak (rad)
    window.__chars = () => {
      const all = [s.avatar, s.coop.partner.character];
      const me = s.myAvatar.gender;
      return me === 'm' ? { m: all[0], f: all[1] } : { m: all[1], f: all[0] };
    };
    window.__head = (g) => {
      let b = null;
      window.__chars()[g].model.traverse((o) => { if (!b && o.isBone && /(^|:|_|rig)Head$/.test(o.name)) b = o; });
      const p = b.getWorldPosition(b.position.clone());
      return [p.x, p.y + 0.08, p.z];
    };
  });
}
const yaws = { A: 0, B: 0 };
async function place(outdoors, a, b, hour) {
  for (const [P, p] of [[A, a], [B, b]]) {
    await P.evaluate(async ([outdoors, p, hour]) => {
      const s = window.__sevgi;
      s.tod.setHour(hour);
      if (outdoors && s.interiors.inside) {
        const d = s.world.city.doors.find((x) => x.id === 'home');
        s.interiors.teleportLocal({ x: 0, y: 0, z: -0.9, yaw: 0 });
        await new Promise((r) => setTimeout(r, 500));
        s.interact.options.find((o) => o.label.includes('Chiqish'))?.run();
        await new Promise((r) => setTimeout(r, 2000));
      }
      s.player.teleport({ x: p[0], y: p[1], z: p[2] });
      s.player.setYaw(p[3]);
      s.followCam.setBehind(p[3], 0.12);
    }, [outdoors, p, hour]);
  }
  await wait(1500);
}
const cam = (fnBody, arg) => Promise.all(both.map((P) => P.evaluate(([f, a]) => { window.__cam = f ? new Function('a', f).bind(null, a) : null; }, [fnBody, arg])));
const stats = {};
async function shot(n) {
  await wait(1300);
  await Promise.all([A.screenshot({ path: `${out}/kompyuter/${n}.jpg`, quality: 88, type: 'jpeg' }), B.screenshot({ path: `${out}/telefon/${n}.jpg`, quality: 88, type: 'jpeg' })]);
  stats[n] = { kompyuter: await A.evaluate(() => ({ ...window.__sevgiStats })), telefon: await B.evaluate(() => ({ ...window.__sevgiStats })) };
  console.log(n, JSON.stringify(stats[n].kompyuter.fps), stats[n].kompyuter.calls, stats[n].kompyuter.triangles, '| tel', stats[n].telefon.fps, stats[n].telefon.calls, stats[n].telefon.triangles);
}
const want = (n) => !only.length || only.some((o) => n.includes(o));

// ---- 1–3: yuzlar va to'liq bo'y (bulvar, kunduz 16:30, soyada emas)
if (['1-yigit-yuzi', '2-qiz-yuzi', '3-toliq-boy'].some(want)) {
  await place(true, [64.6, 0.2, -15.4, 0.35], [65.5, 0.2, -15.4, 0.35], 16.5);
  const face = `const h=window.__head(a.g);const y=a.yaw;return {fov:26,pos:[h[0]+Math.sin(y)*a.d,h[1]+0.02,h[2]+Math.cos(y)*a.d],look:h}`;
  if (want('1-yigit-yuzi')) { await cam(face, { g: 'm', d: 1.05, yaw: 0.35 }); await shot('1-yigit-yuzi'); }
  if (want('2-qiz-yuzi')) { await cam(face, { g: 'f', d: 1.05, yaw: 0.35 }); await shot('2-qiz-yuzi'); }
  if (want('3-toliq-boy')) {
    await cam(`const m=window.__head('m'),f=window.__head('f');const x=(m[0]+f[0])/2,z=(m[2]+f[2])/2;const d=innerWidth<innerHeight?6.2:4.6;return {fov:30,pos:[x+Math.sin(0.35)*d,1.35,z+Math.cos(0.35)*d],look:[x,1.02,z]}`);
    await shot('3-toliq-boy');
  }
}
// ---- 4–6: shahar
await cam(null);
if (want('4-bulvar')) { await place(true, [70, 0.2, -15, -Math.PI / 2], [71, 0.2, -16.2, -Math.PI / 2], 18.7); await shot('4-bulvar-1842'); }
if (want('5-neon')) { await place(true, [-96, 0.2, -15, -Math.PI / 2], [-95, 0.2, -16.2, -Math.PI / 2], 22.5); await shot('5-neon-2230'); }
if (want('6-park')) { await place(true, [-42, 0.2, -26, Math.PI], [-40.8, 0.2, -25, Math.PI], 12.5); await shot('6-park-1230'); }

// ---- 7–10: uy
if (['7-mehmonxona', '8-bagriga', '9-uxlash', '10-balkon'].some(want)) {
  for (const P of both) await P.evaluate(async () => { const s = window.__sevgi; if (s.interiors.inside !== 'home') await s.homeLife.spawn(s.coop.room.role); s.tod.setHour(19); });
  await wait(2000);
  const tp = (P, x, z, yaw, pitch = 0.15) => P.evaluate(([x, z, yaw, pitch]) => { const s = window.__sevgi; s.interiors.teleportLocal({ x, y: 12, z, yaw }); s.followCam.setBehind(yaw, pitch); }, [x, z, yaw, pitch]);
  const run = async (P, sub) => {
    await wait(500);
    const ok = await P.evaluate((sub) => { const o = window.__sevgi.interact.options.find((o) => o.label.includes(sub)); o?.run(); return o ? 1 : window.__sevgi.interact.options.map((o) => o.label).join(' | '); }, sub);
    if (ok !== 1) throw new Error(`"${sub}" yo'q: ${ok}`);
    await wait(600);
  };
  const couple = async (act) => {
    await wait(600);
    await A.evaluate((a) => window.__sevgi.coop.request(a), act);
    await waitFor(B, () => !document.querySelector('.coop-ask').hidden, 8000);
    await B.evaluate(() => document.querySelector('.coop-ask [data-ok="1"]').click());
    await wait(1800);
  };
  if (want('7-mehmonxona')) { await tp(A, 16.3, 0.6, -2.3); await tp(B, 15.6, 1.6, -2.3); await shot('7-mehmonxona'); }
  if (want('8-bagriga')) {
    await tp(B, 12.3, -3.1, Math.PI); await run(B, "Divanga o'tirish");
    await tp(A, 13.7, -3.1, Math.PI); await run(A, "Divanga o'tirish");
    await couple('cuddle');
    await shot('8-bagriga-bosib');
    await A.evaluate(() => window.__sevgi.coop.stop());
    await run(A, 'Turish'); await run(B, 'Turish');
  }
  if (want('10-balkon')) {
    for (const P of both) await P.evaluate(() => window.__sevgi.tod.setHour(18.4));
    await tp(A, 18.9, -2.0, Math.PI / 2); await tp(B, 18.9, -1.0, Math.PI / 2);
    await couple('sunset2');
    await shot('10-balkon-quyosh-botishi');
    await wait(7500);
  }
  if (want('9-uxlash')) {
    for (const P of both) await P.evaluate(() => window.__sevgi.tod.setHour(23));
    await tp(A, 8.3, -8.2, Math.PI); await run(A, 'Yotish');
    await tp(B, 9.0, -8.2, Math.PI); await run(B, 'Yotish');
    await wait(800);
    await shot('9-birga-uxlash');
  }
}
let old = {};
try { old = JSON.parse(fs.readFileSync(`${out}/stats.json`)); } catch {}
fs.writeFileSync(`${out}/stats.json`, JSON.stringify({ ...old, ...stats }, null, 1));
console.log('xatolar:', JSON.stringify([...new Set([...A.errors, ...B.errors])].slice(0, 5)));
await browser.close();
