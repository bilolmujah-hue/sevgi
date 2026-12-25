// A2 namunasi: Rocketbox yigit va qiz, o'yinning o'zida. Bitta sahifa (1920×1080, "Yuqori"), sherik — WebSocket bot.
//   node tests/sim/namuna.mjs <papka> [kocha | uy] [kadr nomlari...]     (Q=medium — boshqa rejim)
// Kerak: tests/dev_server.py (8765) va vite (VITE_API_URL=http://localhost:8765 VITE_DEV_LOGIN=1)
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, j, AV_M, AV_F, GAME, API } from './lib.mjs';

const [out, joy = 'kocha', ...only] = process.argv.slice(2);
const want = (n) => !only.length || only.includes(n);
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const { token } = await setAvatar(43, { ...AV_F, bag: 0 });
const mt = (await j('/api/dev/messenger_token?chat_id=42')).token;
let inv;
for (let i = 0; i < 6 && !inv?.room_id; i++) {
  inv = await j('/api/game/invite', { method: 'POST', headers: { Authorization: 'Bearer ' + mt }, body: JSON.stringify({ to_chat_id: 43 }) });
  if (!inv.room_id) await wait(2500);
}
const bot = { p: [0, 0, 0], r: 0, v: 0, a: '', me: null, follow: false };
await j('/api/game/room/join', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ room_id: inv.room_id }) });
const ws = new WebSocket(`${API.replace('http', 'ws')}/api/game/ws?token=${encodeURIComponent(token)}&room=${encodeURIComponent(inv.room_id)}`);
const SIDE = 0.56;
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.t === 's') {
    bot.me = m;
    if (bot.follow) Object.assign(bot, { p: [m.p[0] - Math.cos(m.r) * SIDE, m.p[1], m.p[2] + Math.sin(m.r) * SIDE], r: m.r, v: m.v });
  } else if (m.t === 'act' && m.k === 'req') {
    if (m.act === 'hug' || m.act === 'kiss') {
      const [x, , z] = bot.me.p;
      const dx = x - bot.p[0], dz = z - bot.p[2], l = Math.hypot(dx, dz) || 1;
      const d = [dx / l, dz / l], g = m.act === 'hug' ? 0.33 : 0.3, sd = m.act === 'hug' ? 0.015 : 0.1;
      bot.p = [(x + bot.p[0]) / 2 - (d[0] * g) / 2 - d[1] * sd, bot.p[1], (z + bot.p[2]) / 2 - (d[1] * g) / 2 + d[0] * sd];
      bot.r = Math.atan2(d[0], d[1]);
      bot.a = m.act;
    } else if (m.act === 'hold') Object.assign(bot, { a: 'hold:0', follow: true });
    else if (m.act === 'cuddle') bot.a += '|cuddle';
    ws.send(JSON.stringify({ t: 'act', k: 'res', id: m.id, ok: true }));
  } else if (m.t === 'act' && m.k === 'end') Object.assign(bot, { a: bot.a.includes('|') ? bot.a.split('|')[0] : '', v: 0, follow: false });
};
await new Promise((r, e) => { ws.onopen = r; ws.onerror = () => e(new Error('bot WebSocket ulanmadi')); });
const tick = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 's', p: bot.p, r: bot.r, v: bot.v, g: 1, a: bot.a })), 66);

const browser = await launch();
try {
  const A = await mkPage(browser, { mobile: false, w: 1920, h: 1080 });
  const H = process.env.SOAT || (joy === 'uy' ? 19.5 : 15);
  await A.goto(`${GAME}?dev=42&room=${inv.room_id}&q=${process.env.Q || 'high'}&soat=${H}&stop&namuna&pedsNear=0&pedsFar=0${joy === 'uy' ? '' : '&street'}`);
  await waitFor(A, () => window.__sevgi?.coop?.partnerOnline, 60000);
  await A.addStyleTag({ content: '#hud,.coop-ask,.toast,#stats{opacity:0!important}' });
  await A.evaluate(() => {
    const s = window.__sevgi, cam = s.world.camera, orig = s.followCam.update;
    s.coop.partner.character.root.children.filter((o) => o.isSprite).forEach((o) => (o.visible = false));
    // __cam(k): har kadr kamerani qo'yadigan funksiya matni
    s.followCam.update = (...a) => (window.__cam ? window.__cam(s, cam) : orig(...a));
  });
  const shot = async (n) => {
    await A.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 93 });
    console.log(n, JSON.stringify(await A.evaluate(() => window.__sevgiStats)));
  };
  const setCam = (fn, arg) => A.evaluate(([f, a]) => { const g = eval(f); window.__cam = (s, c) => g(s, c, a); }, [`(${fn})`, arg]);
  const act = async (n) => { await A.evaluate((n) => window.__sevgi.coop.request(n), n); await wait(1500); };
  // yuz kamerasi: bosh oldida, biroz yonda
  const faceCam = (s, cam, [g, yaw, d, fov, up]) => {
    const c = [s.avatar, s.coop.partner.character].find((x) => x.gender === g);
    const e = c.alive.pos('LeftEye').add(c.alive.pos('RightEye')).multiplyScalar(0.5), y = c.root.rotation.y + yaw;
    cam.fov = fov; cam.updateProjectionMatrix();
    cam.position.set(e.x + Math.sin(y) * d, e.y + (up || 0), e.z + Math.cos(y) * d);
    cam.lookAt(e.x, e.y - 0.045, e.z);
    c.setLook(null);
  };
  const pairCam = (s, cam, [yaw, d, h, ly, fov]) => {
    const p = s.avatar.root.position, q = s.coop.partner.character.root.position, x = (p.x + q.x) / 2, z = (p.z + q.z) / 2;
    cam.fov = fov; cam.updateProjectionMatrix();
    cam.position.set(x + Math.sin(yaw) * d, p.y + h, z + Math.cos(yaw) * d);
    cam.lookAt(x, p.y + ly, z);
  };
  if (joy === 'uy') {
    await waitFor(A, () => window.__sevgi.homeLife?.home && window.__sevgi.interiors.inside === 'home', 60000);
    await A.evaluate(() => window.__sevgi.interiors.teleportLocal({ x: 13.7, y: 12, z: -3.1, yaw: Math.PI }));
    await wait(600);
    await A.evaluate(() => window.__sevgi.interact.options.find((o) => o.label.includes("Divanga o'tirish")).run());
    await wait(700);
    bot.a = await A.evaluate(`(() => { const s = window.__sevgi, code = s.interiors.actionCode(); const m = code.match(/^(.*?)(\\d+)$/); let best = '', bd = 9; const mp = s.interiors.myPose().position; for (let i = 0; i < 60; i++) { const c = m[1] + i; if (c === code) continue; const q = s.interiors.partnerSeat(c); if (!q?.seat?.sofa || q.seat.lie) continue; const d = q.position.distanceTo(mp); if (d > 0.2 && d < bd) { bd = d; best = c; } } return best; })()`);
    await wait(700);
    await act('cuddle');
    await wait(1800);
    const view = async (n, p, l) => {
      await A.evaluate(([p, l]) => window.__sevgi.homeLife.debugView({ x: p[0], y: p[1], z: p[2] }, { x: l[0], y: l[1], z: l[2] }), [p, l]);
      await wait(900);
      await shot(n);
    };
    if (want('6-divan')) await view('6-divan', [12.2, 13.25, -0.75], [13.0, 12.82, -3.1]);
    if (want('6-yaqin')) await view('6-yaqin', [12.6, 13.2, -1.75], [13.0, 13.0, -3.1]);
  } else {
    const X = +(process.env.X || 57), Z = +(process.env.Z || 16.5);
    const place = async (yaw, bp, byaw) => {
      await A.evaluate(([X, Z, yaw]) => { const s = window.__sevgi; if (s.coop.action) s.coop.stop(); s.player.teleport({ x: X, y: 0.2, z: Z }); s.player.setYaw(yaw); }, [X, Z, yaw]);
      Object.assign(bot, { p: bp, r: byaw, v: 0, a: '', follow: false });
      await wait(1100);
    };
    const Y0 = +(process.env.YAW || -1.35); // yuz yarim quyoshga
    if (want('1-yigit-yuz') || want('2-qiz-yuz')) {
      await place(Y0, [X + 0.2, 0.15, Z + 5], Y0);
      if (want('1-yigit-yuz')) { await setCam(faceCam, ['m', +(process.env.FY || 0.3), 0.85, 24, 0.0]); await wait(1200); await shot('1-yigit-yuz'); }
      if (want('2-qiz-yuz')) { await setCam(faceCam, ['f', +(process.env.FY || 0.3), 0.85, 24, 0.0]); await wait(1200); await shot('2-qiz-yuz'); }
    }
    const side = [X - Math.cos(Y0) * 0.75, 0.15, Z + Math.sin(Y0) * 0.75];
    if (want('3-kocha')) { await place(Y0, side, Y0); await setCam(pairCam, [Y0 + 0.35, 4.6, 1.35, 0.93, 28]); await wait(900); await shot('3-kocha'); }
    if (want('4-qol')) {
      const W = -Math.PI / 2;
      await place(W, [X, 0.15, Z + SIDE * -1], W);
      await act('hold');
      await A.evaluate((w) => { window.__cam = null; window.__sevgi.followCam.setBehind(w, 0.12); }, W);
      await wait(200);
      await A.keyboard.down('KeyW');
      await wait(700);
      await setCam(pairCam, [W + 0.5, 4.4, 1.25, 0.93, 28]);
      await wait(+(process.env.T || 500));
      await shot('4-qol');
      await A.keyboard.up('KeyW');
      await A.evaluate(() => window.__sevgi.coop.stop());
    }
    for (const n of ['hug', 'kiss']) {
      const file = n === 'hug' ? '5-quchoq' : '7-opish';
      if (!want(file)) continue;
      await place(Y0 + Math.PI / 2, [X + Math.sin(Y0 + Math.PI / 2) * 1.2, 0.15, Z + Math.cos(Y0 + Math.PI / 2) * 1.2], Y0 - Math.PI / 2);
      await act(n);
      await setCam(pairCam, [Y0 + 0.1, 2.5, 1.5, 1.27, 28]);
      await wait(300);
      await shot(file);
      if (process.env.YAQIN) for (const [i, y] of [[1, Y0], [2, Y0 + Math.PI]]) { await setCam(pairCam, [y, 1.5, 1.62, 1.5, 28]); await wait(250); await shot(`${file}-y${i}`); }
      await A.evaluate(() => window.__sevgi.coop.stop());
    }
  }
  console.log('xatolar', A.errors.length, A.errors.slice(0, 6).join('\n'));
} finally {
  await browser.close();
  clearInterval(tick);
  ws.close();
}
process.exit(0);
