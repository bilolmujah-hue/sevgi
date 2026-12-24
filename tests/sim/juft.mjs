// Juftlik pozalari va harakatlar o'yinning o'zida: BITTA sahifa (1280×720, "O'rta"), sherik — brauzersiz WebSocket bot.
//   node tests/sim/juft.mjs <papka> [kadr nomlari...]
// Kerak: tests/dev_server.py (8765) va vite (VITE_API_URL=http://localhost:8765 VITE_DEV_LOGIN=1)
import fs from 'node:fs';
import { launch, mkPage, waitFor, setAvatar, j, AV_M, AV_F, GAME, API } from './lib.mjs';

const out = process.argv[2];
const only = process.argv.slice(3);
const want = (n) => !only.length || only.some((o) => n.includes(o));
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const swap = process.env.MEN === 'f'; // kamera egasi qiz
const OB = +(process.env.OBRAZ || 1);
await setAvatar(42, swap ? AV_F : AV_M);
const { token } = await setAvatar(43, swap ? AV_M : AV_F);
const mt = (await j('/api/dev/messenger_token?chat_id=42')).token;
let inv;
for (let i = 0; i < 6 && !inv?.room_id; i++) {
  inv = await j('/api/game/invite', { method: 'POST', headers: { Authorization: 'Bearer ' + mt }, body: JSON.stringify({ to_chat_id: 43 }) });
  if (!inv.room_id) await wait(2500);
}

// ---------------------------------------------------------------- bot-sherik
const bot = { p: [0, 0, 0], r: 0, v: 0, a: '', e: '', me: null, follow: false };
await j('/api/game/room/join', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ room_id: inv.room_id }) });
const ws = new WebSocket(`${API.replace('http', 'ws')}/api/game/ws?token=${encodeURIComponent(token)}&room=${encodeURIComponent(inv.room_id)}`);
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.t === 's') {
    bot.me = m;
    if (bot.follow) {
      bot.p = [m.p[0] - Math.cos(m.r) * 0.56, m.p[1], m.p[2] + Math.sin(m.r) * 0.56];
      bot.r = m.r;
      bot.v = m.v;
    }
  } else if (m.t === 'act' && m.k === 'req') {
    if (m.act === 'hug' || m.act === 'kiss') {
      const [x, , z] = bot.me.p;
      const dx = x - bot.p[0], dz = z - bot.p[2], l = Math.hypot(dx, dz) || 1;
      const d = [dx / l, dz / l], g = 0.3, y = m.act === 'hug' ? 0.015 : 0.1; // character.js: hugGap, hugSide
      bot.p = [(x + bot.p[0]) / 2 - (d[0] * g) / 2 - d[1] * y, bot.p[1], (z + bot.p[2]) / 2 - (d[1] * g) / 2 + d[0] * y];
      bot.r = Math.atan2(d[0], d[1]);
      bot.a = m.act;
    } else if (m.act === 'hold') {
      bot.a = 'hold:0';
      bot.follow = true;
    } else if (m.act === 'cuddle') bot.a += '|cuddle';
    ws.send(JSON.stringify({ t: 'act', k: 'res', id: m.id, ok: true }));
  } else if (m.t === 'act' && m.k === 'end') {
    bot.a = bot.a.includes('|') ? bot.a.split('|')[0] : bot.a.startsWith('sit') || bot.a.includes(':') && !bot.a.startsWith('hold') ? bot.a : '';
    bot.v = 0;
    bot.follow = false;
  }
};
await new Promise((r, e) => { ws.onopen = r; ws.onerror = () => e(new Error('bot WebSocket ulanmadi')); });
const tick = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 's', p: bot.p, r: bot.r, v: bot.v, g: 1, a: bot.a, ...(bot.e ? { e: bot.e } : {}) })), 66);

// ---------------------------------------------------------------- o'yin
const browser = await launch();
try {
  const A = await mkPage(browser, { mobile: false, w: 1280, h: 720 });
  await A.goto(`${GAME}?dev=42&room=${inv.room_id}&q=medium&soat=17${only[0] === 'uy' ? '' : '&street'}&stop`);
  await waitFor(A, () => window.__sevgi?.coop?.partnerOnline, 60000);
  await A.addStyleTag({ content: '#hud,.coop-ask,.toast{opacity:0!important}' });
  await A.evaluate(() => {
    const s = window.__sevgi, orig = s.followCam.update, cam = s.world.camera;
    s.followCam.update = (...a) => {
      if (!window.__cam) return orig(...a);
      const [yaw, d, h, ly] = window.__cam;
      const p = s.avatar.root.position, q = s.coop.partner.character.root.position;
      const x = window.__solo ? p.x : (p.x + q.x) / 2, z = window.__solo ? p.z : (p.z + q.z) / 2;
      cam.fov = 28; cam.updateProjectionMatrix();
      cam.position.set(x + Math.sin(yaw) * d, p.y + h, z + Math.cos(yaw) * d);
      cam.lookAt(x, p.y + ly, z);
    };
  });
  const act = async (n) => { await A.evaluate((n) => window.__sevgi.coop.request(n), n); await wait(1500); };
  if (only[0] === 'uy') {
    // uy: bag'riga bosish, choy va ovqat, birga uxlash
    await waitFor(A, () => window.__sevgi.homeLife?.home && window.__sevgi.interiors.inside === 'home', 60000);
    const tp = (x, z, yaw) => A.evaluate(([x, z, yaw]) => window.__sevgi.interiors.teleportLocal({ x, y: 12, z, yaw }), [x, z, yaw]);
    const run = async (sub) => {
      await wait(500);
      const r = await A.evaluate((sub) => { const o = window.__sevgi.interact.options.find((o) => o.label.includes(sub)); const l = window.__sevgi.interact.options.map((o) => o.label).join(' | '); o?.run(); return o ? '' : l; }, sub);
      if (r) throw new Error(`"${sub}" yo'q: ${r}`);
      await wait(700);
    };
    const view = async (n, pos, look) => {
      await A.evaluate(([p, l]) => window.__sevgi.homeLife.debugView({ x: p[0], y: p[1], z: p[2] }, { x: l[0], y: l[1], z: l[2] }), [pos, look]);
      await wait(700);
      await A.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 });
    };
    // bot mendan narigi o'rindiqqa o'tiradi: mening kodimdagi raqamga qarab
    const seatBot = async (pick) => { bot.a = await A.evaluate(pick); await wait(700); };
    const other = (prop) => `(() => { const s = window.__sevgi, code = s.interiors.actionCode(), me = s.interiors.seat; const m = code.match(/^(.*?)(\\d+)$/); let best = '', bd = 9; const mp = s.interiors.myPose().position; for (let i = 0; i < 60; i++) { const c = m[1] + i; if (c === code) continue; const q = s.interiors.partnerSeat(c); if (!q?.seat || !q.seat.${prop} || !!q.seat.lie !== !!me.lie) continue; const d = q.position.distanceTo(mp); if (d > 0.2 && d < bd) { bd = d; best = c; } } return best; })()`;
    if (only[1] !== 'uxlash') {
    await tp(13.7, -3.1, Math.PI);
    await run("Divanga o'tirish");
    await seatBot(other('sofa'));
    console.log('divan:', bot.a);
    await act('cuddle');
    await wait(900);
    await view('uy-bagriga', [13.0, 13.35, -0.2], [13.0, 12.85, -3.1]);
    await A.evaluate(() => window.__sevgi.coop.stop());
    await run('Turish');
    await tp(14.5, -6.75, Math.PI);
    await run("O'tirish");
    await seatBot(other('dining'));
    console.log('stol:', bot.a);
    bot.e = 'tea';
    await A.evaluate(() => { const h = window.__sevgi.interiors.ctxOf('home').home; h.setTea(2); });
    await run('Choy ichish');
    console.log('harakat:', await A.evaluate(() => window.__sevgi.avatar.alive.gestureName));
    await wait(500);
    await view('uy-choy', [16.6, 13.6, -7.7], [14.5, 12.85, -7.7]);
    bot.e = 'eat';
    await A.evaluate(() => window.__sevgi.avatar.gesture('eat'));
    await wait(300);
    await view('uy-ovqat', [16.6, 13.6, -7.7], [14.5, 12.85, -7.7]);
    bot.e = '';
    await A.evaluate(() => window.__sevgi.avatar.gesture(null));
    await run('Turish');
    }
    await A.evaluate((n) => Promise.all([window.__sevgi.coop.partner.rig.setObraz(n), window.__sevgi.models[window.__sevgi.myAvatar.gender].rig.setObraz(n)]), +(process.env.OBRAZ || 1));
    await A.evaluate(() => window.__sevgi.tod.setHour(23));
    await tp(8.3, -8.2, Math.PI);
    await run('Yotish');
    await seatBot(other('bed'));
    console.log('karavot:', bot.a);
    await A.screenshot({ path: `${out}/uy-uxlash-oyin.jpg`, type: 'jpeg', quality: 88 }); // o'yinchining o'z kamerasi
    await view('uy-uxlash', [8.6, 14.6, -7.6], [8.6, 12.5, -9.8]);
    await view('uy-uxlash-yaqin', [8.6, 14.0, -9.2], [8.6, 12.6, -10.35]);
    await view('uy-uxlash-yon', [10.6, 13.5, -8.3], [8.6, 12.6, -10.0]);
    await A.evaluate(() => { window.__yop = window.__sevgi.interiors.ctxOf('home').home.yopinchiq.yotgan; window.__yop.scale.setScalar(0.0001); });
    await view('uy-uxlash-ochiq', [8.6, 14.6, -7.9], [8.6, 12.5, -9.7]);
    await view('uy-oyoq', [8.2, 13.1, -8.1], [8.35, 12.6, -9.0]);
    await A.evaluate(() => window.__yop.scale.setScalar(1));
    // turganda: poyabzal qaytadi, yopinchiq tekislanadi
    const holat = () => A.evaluate(() => {
      const s = window.__sevgi, h = s.interiors.ctxOf('home').home, o = { tekis: h.yopinchiq.bosh.visible, yotgan: h.yopinchiq.yotgan.visible };
      for (const [n, c] of [['men', s.avatar], ['sherik', s.coop.partner.character]]) {
        let y = 0;
        c.root.traverse((m) => { if (m.name === 'yalangOyoq' && m.visible) y++; });
        const rig = n === 'men' ? s.models[s.myAvatar.gender].rig : s.coop.partner.rig;
        o[n] = `oyoq ${y}, poyabzal ${rig.kiyim.poyabzal.map((m) => +m.visible).join('')}`;
      }
      return JSON.stringify(o);
    });
    console.log('yotganda:', await holat());
    bot.a = '';
    await run("O'rnidan turish");
    await wait(500);
    console.log('turganda:', await holat());
    await A.evaluate(() => (window.__sevgi.homeLife.debugView(null)));
    await A.screenshot({ path: `${out}/uy-turdi.jpg`, type: 'jpeg', quality: 88 });
    await tp(13.7, -3.1, Math.PI);
    await run('Divanda yotish');
    await wait(500);
    await A.screenshot({ path: `${out}/uy-divan-yotish.jpg`, type: 'jpeg', quality: 88 });
    console.log('stat', JSON.stringify(await A.evaluate(() => window.__sevgiStats)));
    console.log('xatolar', A.errors.length, A.errors.slice(0, 5).join('\n'));
    process.exitCode = 0;
    await browser.close();
    process.exit(0);
  }
  await A.evaluate((n) => Promise.all([window.__sevgi.coop.partner.rig.setObraz(n), window.__sevgi.models[window.__sevgi.myAvatar.gender].rig.setObraz(n)]), OB);
  const X = 64.6, Z = -15.4;
  const reset = async (gap = 1.2) => {
    await A.evaluate(([X, Z]) => { const s = window.__sevgi; if (s.coop.action) s.coop.stop(); s.avatar.gesture(null); s.player.teleport({ x: X, y: 0.2, z: Z }); s.player.setYaw(0); s.tod.setHour(16.5); }, [X, Z]);
    Object.assign(bot, { p: [X, 0.15, Z + gap], r: Math.PI, v: 0, a: '', e: '', follow: false });
    await wait(900);
  };
  const shot = async (n, cam, solo = false) => {
    await A.evaluate(([c, s]) => { window.__cam = c; window.__solo = s; }, [cam, solo]);
    await wait(250);
    await A.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 });
  };
  const FACE = [1.57, 2.3, 1.55, 1.42], BACK = [-1.57, 2.3, 1.55, 1.42], FULL = [1.1, 4.6, 1.3, 0.95];

  await reset();
  if (only[0] === 'yuz') {
    // yaqindan, to'rt tomondan: o'yinning o'zida, tabiiy yorug'likda
    await A.evaluate(() => {
      const s = window.__sevgi, cam = s.world.camera, orig = s.followCam.update;
      s.followCam.update = (...a) => {
        if (!window.__face) return orig(...a);
        const [g, yaw, d] = window.__face;
        const c = [s.avatar, s.coop.partner.character].find((x) => x.gender === g);
        c.setLook(null);
        const h = c.alive.pos('Head', c.root.position.clone()), y = c.root.rotation.y + yaw;
        cam.fov = d > 2 ? 30 : 26; cam.updateProjectionMatrix();
        const ly = d > 2 ? c.root.position.y + 0.92 : h.y + 0.07;
        cam.position.set(h.x + Math.sin(y) * d, ly + (d > 2 ? 0.35 : 0.02), h.z + Math.cos(y) * d);
        cam.lookAt(h.x, ly, h.z);
      };
    });
    await A.evaluate(() => { const s = window.__sevgi; s.player.teleport({ x: 64.6, y: 0.2, z: -15.4 }); s.player.setYaw(0.35); s.tod.setHour(16.5); const t = s.coop.partner.character.root.children.find((o) => o.isSprite); if (t) t.visible = false; });
    Object.assign(bot, { p: [71.6, 0.15, -15.4], r: 0.35, a: '', e: '' }); // uzoqroqda: ikkalasi oldinga qaraydi
    await wait(1200);
    for (const g of ['m', 'f'])
      for (const [n, yaw, d] of [['old', 0, 1.15], ['chap', 1.2, 1.15], ['orqa', Math.PI, 1.15], ['ong', -1.2, 1.15], ['boy', 0.35, 4.4]]) {
        await A.evaluate((f) => (window.__face = f), [g, yaw, d]);
        await wait(300);
        await A.screenshot({ path: `${out}/${g === 'm' ? 'yigit' : 'qiz'}-${n}.jpg`, type: 'jpeg', quality: 90 });
      }
    console.log('stat', JSON.stringify(await A.evaluate(() => window.__sevgiStats)));
    // yaratish oynasi
    await A.evaluate(() => { window.__face = null; document.querySelectorAll('style').forEach((e) => e.textContent.includes('opacity:0!important') && e.remove()); });
    await A.screenshot({ path: `${out}/hud.jpg`, type: 'jpeg', quality: 85 });
    await A.evaluate(() => window.__sevgi.creator.open?.(window.__sevgi.myAvatar));
    await wait(1200);
    await A.screenshot({ path: `${out}/yaratish.jpg`, type: 'jpeg', quality: 85 });
    console.log('xatolar', A.errors.length, A.errors.slice(0, 5).join('\n'));
    await browser.close();
    process.exit(0);
  }
  if (want('qarash')) await shot('qarash', [1.1, 4.2, 1.4, 1.05]);
  for (const n of ['hug', 'kiss']) {
    if (!want(n)) continue;
    await reset();
    await act(n);
    await shot(`${n}-1`, FACE);
    await shot(`${n}-2`, BACK);
    await shot(`${n}-3`, FULL);
    await shot(`${n}-4`, [1.57, 5.2, 1.0, 0.92]);
    await shot(`${n}-5`, [0.35, 2.4, 1.5, 1.2]);
    await A.evaluate(() => window.__sevgi.coop.stop());
  }
  if (want('hold')) {
    await reset();
    Object.assign(bot, { p: [X - 0.56, 0.15, Z], r: 0 });
    await act('hold');
    await shot('hold-1', [0.3, 4.4, 1.3, 0.95]);
    await A.keyboard.down('KeyW');
    await wait(900);
    await shot('hold-2', [Math.PI + 0.5, 4.4, 1.3, 0.95]);
    const slip = await A.evaluate(async () => {
      // qo'l aniqligi: ikki bilak orasi (m), 30 kadr
      const s = window.__sevgi; let max = 0;
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const a = s.avatar.alive.pos('RightHand'), b = s.coop.partner.character.alive.pos('LeftHand');
        max = Math.max(max, a.distanceTo(b));
      }
      return +max.toFixed(3);
    });
    console.log('yurishda bilaklar orasi (max, m):', slip);
    await A.keyboard.up('KeyW');
    await A.evaluate(() => window.__sevgi.coop.stop());
  }
  if (want('harakat')) {
    await reset(1.6);
    bot.e = 'wave';
    await A.evaluate(() => window.__sevgi.avatar.gesture('wave'));
    await wait(900);
    await shot('harakat-wave', [1.2, 4.4, 1.4, 1.05]);
    bot.e = 'tea';
    await A.evaluate(() => window.__sevgi.avatar.gesture('phone'));
    await wait(1900);
    await shot('harakat-tel-choy', [1.2, 4.0, 1.4, 1.15]);
  }
  if (want('sirpanish')) {
    // oyoq sirpanishi: yerdagi panjaning dunyo tezligi (o'rtacha), yurish va yugurishda
    for (const run of [false, true]) {
      await reset(3);
      // ochiq joy: bulvar, to'siqsiz g'arbga
      await A.evaluate(() => { const s = window.__sevgi; s.player.teleport({ x: 70, y: 0.2, z: -15 }); s.player.setYaw(-Math.PI / 2); s.followCam.setBehind(-Math.PI / 2, 0.12); window.__cam = null; });
      await wait(500);
      if (run) await A.keyboard.down('ShiftLeft');
      await A.keyboard.down('KeyW');
      await wait(900);
      if (process.env.IZ) { A.on('console', (m) => m.type() === 'log' && m.text().includes('\n') && console.log(m.text())); await A.evaluate(() => { window.__iz = 1; }); }
      const r = await A.evaluate(async () => {
        const s = window.__sevgi, al = s.avatar.alive, rec = [];
        for (let i = 0; i < 130; i++) {
          await new Promise((r) => requestAnimationFrame(r));
          const r = s.avatar.root.position;
          rec.push({ t: performance.now() / 1000, r: [r.x, r.z], f: ['LeftToeBase', 'RightToeBase'].map((n) => { const p = al.pos(n, r.clone()); return [p.x, p.y - r.y, p.z]; }) });
        }
        // har tayanch davri: panja 0.055 m dan past turgan uzluksiz kadrlar (chetki 2 kadrsiz) — jami siljish / vaqt
        const v = [];
        for (const k of [0, 1]) for (let i = 0; i < rec.length; ) {
          let j = i; while (j < rec.length && rec[j].f[k][1] < 0.055) j++;
          if (j - i > 10) { const A = rec[i + 2], B = rec[j - 3]; v.push(Math.hypot(B.f[k][0] - A.f[k][0], B.f[k][2] - A.f[k][2]) / (B.t - A.t)); }
          i = j + 1;
        }
        if (window.__iz) console.log(rec.map((x) => [x.t - rec[0].t, x.r[0] - rec[0].r[0], x.f[0][1], x.f[0][0] - rec[0].f[0][0], x.f[0][0] - x.r[0]].map((n) => n.toFixed(3)).join(' ')).join('\n'));
        const e = rec.at(-1), b = rec[0];
        return { klip: s.avatar.current, vaqtMasshtab: +s.avatar.actions[s.avatar.current].timeScale.toFixed(2), tezlik: +s.player.state.speed.toFixed(2), ildiz: +(Math.hypot(e.r[0] - b.r[0], e.r[1] - b.r[1]) / (e.t - b.t)).toFixed(2), panja: v.map((x) => +x.toFixed(2)) };
      });
      console.log('sirpanish', JSON.stringify(r));
      await A.keyboard.up('KeyW');
      if (run) await A.keyboard.up('ShiftLeft');
    }
  }
  console.log('stat', JSON.stringify(await A.evaluate(() => window.__sevgiStats)));
  console.log('xatolar', A.errors.length, A.errors.slice(0, 5).join('\n'));
} finally {
  await browser.close();
  clearInterval(tick);
  ws.close();
}
process.exit(0);
