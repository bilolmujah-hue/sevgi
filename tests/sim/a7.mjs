// A7 oldin/keyin kadrlari: node tests/sim/a7.mjs <papka> [uy market juft shahar hovli kocha fps] (lokal server kerak)
// Q=low|medium|high, FAQAT=nom — faqat nomi mos kadrlar. Burchaklar o'zgarmaydi: oldin va keyin bir xil joydan olinadi.
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, j, AV_M, AV_F, GAME, API } from './lib.mjs';
const [out, ...bol] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const bor = (b) => !bol.length || bol.includes(b);
const want = (n) => !process.env.FAQAT || process.env.FAQAT.split(',').some((f) => n.includes(f));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, AV_M);
const { token } = await setAvatar(43, AV_F);
let ws, tick, room = '';
const bot = { p: [0, 0, 0], r: 0, v: 0, a: '', me: null };
if (bor('juft')) { // sherik — brauzersiz bot
  const mt = (await j('/api/dev/messenger_token?chat_id=42')).token;
  for (let i = 0; i < 6 && !room; i++) { room = (await j('/api/game/invite', { method: 'POST', headers: { Authorization: 'Bearer ' + mt }, body: JSON.stringify({ to_chat_id: 43 }) })).room_id || ''; if (!room) await wait(2300); }
  await j('/api/game/room/join', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ room_id: room }) });
  ws = new WebSocket(`${API.replace('http', 'ws')}/api/game/ws?token=${encodeURIComponent(token)}&room=${encodeURIComponent(room)}`);
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.t === 's') bot.me = m;
    else if (m.t === 'act' && m.k === 'req') {
      const [x, , z] = bot.me.p, dx = x - bot.p[0], dz = z - bot.p[2], l = Math.hypot(dx, dz) || 1, d = [dx / l, dz / l], y = m.act === 'hug' ? 0.015 : 0.1;
      bot.p = [(x + bot.p[0]) / 2 - d[0] * 0.15 - d[1] * y, bot.p[1], (z + bot.p[2]) / 2 - d[1] * 0.15 + d[0] * y];
      bot.r = Math.atan2(d[0], d[1]);
      bot.a = m.act;
      ws.send(JSON.stringify({ t: 'act', k: 'res', id: m.id, ok: true }));
    } else if (m.t === 'act' && m.k === 'end') bot.a = '';
  };
  await new Promise((r) => (ws.onopen = r));
  tick = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 's', p: bot.p, r: bot.r, v: bot.v, g: 1, a: bot.a })), 66);
}
const b = await launch();
const vaqt = setTimeout(() => { console.log('110 s chegara'); b.close(); }, 110000);
try {
  const P = await mkPage(b, { mobile: false, w: +(process.env.W || 1280), h: +(process.env.H || 720) });
  await P.goto(`${GAME}?q=${process.env.Q || 'low'}&dev=42&stop&soat=13${room && '&room=' + room}`);
  await waitFor(P, () => window.__sevgi?.homeLife?.home && __sevgi.interiors.inside === 'home', 60000);
  await P.waitForTimeout(3500);
  await P.addStyleTag({ content: '#hud,.toast,.coop-ask{visibility:hidden!important}' });
  /** id: interyer yoki null (ko'cha). kam/qara: lokal (ko'chada dunyo) koordinata */
  const kadr = async (n, id, soat, kam, qara, { fov, joy, kut = 650 } = {}) => {
    if (!want(n)) return;
    await P.evaluate(async ([id, soat, kam, qara, fov, joy]) => {
      const s = __sevgi, I = s.interiors;
      s.tod.setHour(soat);
      if (I.inside !== id) { if (I.inside) await I.exit(); if (id) await I.enterAt(id, joy || { x: 0, y: 0, z: -2, yaw: 0 }); }
      if (joy) id ? I.teleportLocal(joy) : (s.player.teleport({ x: joy.x, y: 0.2, z: joy.z }), s.player.setYaw(joy.yaw || 0));
      const h = I.toWorld('home', { x: 0, y: 0, z: 0 }), o = id ? I.toWorld(id, { x: 0, y: 0, z: 0 }) : { x: 0, y: 0, z: 0 };
      const d = ([x, y, z]) => ({ x: x + o.x - h.x, y, z: z + o.z - h.z });
      s.homeLife.debugView(d(kam), d(qara));
      window.__fov = fov || 0;
      if (!window.__fovOn) { window.__fovOn = 1; const c = s.world.camera, f = s.postfx.render; const r = s.homeLife.updateCamera; s.homeLife.updateCamera = (...a) => { const q = r(...a); if (window.__fov && c.fov !== window.__fov) { c.fov = window.__fov; c.updateProjectionMatrix(); } return q; }; }
    }, [id, soat, kam, qara, fov, joy]);
    await P.waitForTimeout(kut); if (process.env.DEBUG) console.log(n);
    await P.screenshot({ path: `${out}/${n}.jpg`, quality: 90 });
  };
  const YON = { x: 10.2, y: 12, z: -2.4, yaw: 1.2 };
  if (bor('uy')) {
    for (const [t, h] of [['kun', 13], ['shom', 18.5], ['tun', 22]]) {
      await kadr(`uy-mehmonxona-${t}`, 'home', h, [10.0, 13.75, 1.35], [14.6, 12.75, -3.6], { joy: YON });
      await kadr(`uy-oshxona-${t}`, 'home', h, [17.2, 13.7, -5.7], [13.2, 12.85, -10.3], { joy: { x: 16.6, y: 12, z: -8.2, yaw: -2 } });
    }
    await kadr('uy-yotoqxona', 'home', 13, [10.4, 13.7, -5.6], [7.8, 12.7, -10], { joy: { x: 8.6, y: 12, z: -6.2, yaw: 3 } });
    await kadr('uy-hammom', 'home', 13, [6.5, 13.7, -0.6], [8.6, 12.6, 1.6], { joy: { x: 7.4, y: 12, z: -0.4, yaw: 0 } });
    await kadr('uy-stol-yaqin', 'home', 13, [11.7, 13.05, -0.7], [13, 12.35, -2.1], { joy: YON });
    await kadr('uy-divan-yaqin', 'home', 13, [12.0, 12.95, -2.6], [13.1, 12.55, -4.2], { joy: YON });
    await kadr('uy-peshtaxta-yaqin', 'home', 13, [13.9, 13.45, -9.5], [12.9, 12.95, -10.7], { joy: YON });
    await kadr('uy-oshxona-devor', 'home', 13, [13.6, 13.75, -6.4], [11.1, 13.2, -8.1], { joy: YON });
    await kadr('uy-tokcha', 'home', 13, [15.6, 13.6, -0.6], [16.9, 13.4, 1.9], { joy: YON });
    await kadr('uy-dahliz', 'home', 13, [8.2, 13.5, -3.2], [6.3, 12.5, -1.7], { joy: YON });
    await kadr('uy-muzlatgich', 'home', 13, [16.6, 13.7, -8.8], [17.2, 13.2, -10.2], { joy: YON });
    await kadr('uy-tv', 'home', 18.5, [15.2, 13.5, -2.6], [12.2, 12.7, 1.7], { joy: YON });
  }
  if (bor('market')) {
    const J = { x: 0, y: 0, z: -2, yaw: Math.PI };
    await kadr('market-1', 'market', 14, [0.3, 1.75, -0.7], [-1.2, 1.2, -9], { joy: J });
    await kadr('market-2', 'market', 14, [-0.4, 1.9, -11.6], [1.5, 1.1, -4], { joy: J });
    await kadr('market-javon', 'market', 14, [0.2, 1.5, -10.9], [1.1, 1.15, -12.7], { joy: J });
    await kadr('market-sut', 'market', 14, [-3.2, 1.6, -3.2], [-5.4, 1.1, -5.6], { joy: J });
    await kadr('market-meva', 'market', 14, [0.2, 1.6, -3.0], [2.0, 0.85, -5.6], { joy: J });
    await kadr('market-savat', 'market', 14, [2.0, 1.5, -2.2], [4.0, 0.4, -0.6], { joy: J });
    await kadr('market-kassa', 'market', 14, [-0.3, 1.6, -4.2], [-2.6, 1.0, -2], { joy: J });
  }
  if (bor('shahar')) for (const [t, h] of [['kun', 13], ['shom', 18.6], ['tun', 22]]) {
    await kadr(`shahar-${t}`, 'home', h, [19.6, 14.2, -1.5], [60, 11.5, -8], { joy: YON });
    await kadr(`shahar-yaqin-${t}`, 'home', h, [19.6, 14.2, -1.5], [60, 14.4, -13], { fov: 22, joy: YON });
  }
  if (bor('hovli')) {
    await kadr('hovli-kun', 'home', 13, [19.75, 13.75, -1.5], [40, 2, -3], { joy: YON });
    await kadr('hovli-shom', 'home', 18.6, [19.75, 13.75, -1.5], [40, 2, -3], { joy: YON });
    await kadr('daraxt-hovli', 'home', 13, [19.75, 13.2, -8], [31, 4.2, -20], { fov: 30, joy: YON });
    await kadr('mashina-hovli', 'home', 13, [40, 3.4, -8], [51, 0.5, -13], { fov: 45, joy: YON });
    await kadr('piyoda-hovli', 'home', 13, [22, 2.2, -4], [47, 0.6, -4], { fov: 34, joy: YON });
  }
  if (bor('juft')) {
    await waitFor(P, () => __sevgi.coop.partnerOnline, 20000);
    const o = await P.evaluate(() => { const v = __sevgi.interiors.toWorld('home', { x: 0, y: 0, z: 0 }); return [v.x, v.y, v.z]; });
    await kadr('__joy', 'home', 13, [12, 13.6, -1], [12.8, 13.4, -3], { joy: { x: 11.0, y: 12, z: -0.6, yaw: Math.PI / 2 } });
    bot.p = [o[0] + 12.0, o[1] + 12.02, o[2] - 0.6]; bot.r = -Math.PI / 2;
    await waitFor(P, () => { const c = __sevgi.coop.partner?.character; return c?.root?.visible && c.alive?.pos('Head').x > 1000; }, 20000); // model yuklanib, joyiga turishi kutiladi
    await wait(900);
    const yuz = async (n, kim, dy, d) => { const h = await P.evaluate((k) => { const c = k ? __sevgi.coop.partner.character : __sevgi.avatar, o = __sevgi.interiors.toWorld('home', { x: 0, y: 0, z: 0 }), p = c.alive.pos('Head'); return [p.x - o.x, p.y - o.y, p.z - o.z, c.root.rotation.y]; }, kim); const y = h[3] + dy; await kadr(n, 'home', 13, [h[0] + Math.sin(y) * d, h[1] + 0.06, h[2] + Math.cos(y) * d], [h[0], h[1] + 0.05, h[2]], { fov: 30 }); };
    await yuz('yuz-qiz', 1, 0.45, 0.85); await yuz('yuz-yigit', 0, -0.45, 0.85);
    await P.evaluate(() => __sevgi.coop.request('hug'));
    await wait(1900);
    const c = await P.evaluate(() => { const o = __sevgi.interiors.toWorld('home', { x: 0, y: 0, z: 0 }), a = __sevgi.avatar.root.position, q = __sevgi.coop.partner.character.root.position; return [(a.x + q.x) / 2 - o.x, (a.z + q.z) / 2 - o.z]; });
    console.log('harakat', await P.evaluate(() => __sevgi.coop.action && Object.values(__sevgi.coop.action).find((v) => typeof v === 'string')));
    for (const [n, dx, dz] of [['quchoq-1', 0.2, -1.5], ['quchoq-2', -1.5, -0.35], ['quchoq-3', 1.5, -0.3], ['quchoq-4', 0.3, 1.5], ['quchoq-5', -1.1, 1.0]]) await kadr(n, 'home', 13, [c[0] + dx, 13.55, c[1] + dz], [c[0], 13.3, c[1]], { fov: 34 });
    await P.evaluate(() => __sevgi.coop.stop());
  }
  if (bor('kocha')) {
    await P.waitForFunction(() => window.__shaharIsidi, null, { timeout: 60000 }).catch(() => console.log('shahar isimadi'));
    const J = { x: 126, z: -13.6, yaw: -Math.PI / 2 };
    for (const [t, h] of [['kun', 13], ['shom', 18.5], ['tun', 22]]) await kadr(`kocha-${t}`, null, h, [128, 2.3, -13.2], [104, 2.4, -15.2], { joy: J, kut: 1500 });
    await kadr('kocha-daraxt', null, 13, [120, 1.8, -9], [104, 4.4, -16], { joy: J });
    await kadr('kocha-uzoq', null, 13, [128, 24, -6], [70, 8, -20], { joy: J });
    await kadr('kocha-mashina', null, 13, [118, 2.0, -12.5], [111, 0.6, -6.5], { joy: J });
  }
  if (bor('fps')) {
    await P.waitForFunction(() => window.__shaharIsidi, null, { timeout: 60000 }).catch(() => {});
    await P.evaluate(async () => { const s = __sevgi; s.homeLife.debugView(null); if (s.interiors.inside) await s.interiors.exit(); });
    for (const [t, h] of [['kun', 13], ['shom', 18.5], ['tun', 22]]) for (const [n, x, z, yaw] of [['g‘arb', 126, -13.6, -Math.PI / 2], ['sharq', 100, -13.6, Math.PI / 2]]) {
      await P.evaluate(([h, x, z, yaw]) => { const s = __sevgi; s.tod.setHour(h); s.player.teleport({ x, y: 0.2, z }); s.player.setYaw(yaw); s.followCam.setBehind(yaw, 0.12); }, [h, x, z, yaw]);
      await wait(1200);
      console.log('fps', t, n, JSON.stringify(await P.evaluate(async () => { const d = []; let a = performance.now(); const t = a; while (a - t < 3500) { await new Promise(requestAnimationFrame); const n = performance.now(); d.push(n - a); a = n; } d.sort((x, y) => x - y); const i = __sevgi.renderer.info.render; return { fps: Math.round(d.length / 3.5), ms95: +d[Math.floor(d.length * 0.95)].toFixed(1), calls: i.calls, tri: i.triangles }; })));
    }
  }
  if (process.env.LOG) console.log(P.logs?.filter?.((l) => /nur/.test(l)).slice(0, 6)); console.log('xato', JSON.stringify(P.errors.slice(0, 4)));
} finally { clearTimeout(vaqt); clearInterval(tick); ws?.close(); await b.close(); }
