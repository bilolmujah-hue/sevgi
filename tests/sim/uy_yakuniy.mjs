// 7-qadam: yakuniy sinov — ikki test akkaunt, boshidan oxirigacha
import { chromium } from 'playwright-core';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { setAvatar, AV_M, AV_F, j, API, waitFor } from "./lib.mjs";
const out = process.argv[2] || 'game/docs/a6/coop';
fs.mkdirSync(out, { recursive: true });

function initData(id, name, extra = {}) {
  const fields = { user: JSON.stringify({ id, first_name: name }), auth_date: String(Math.floor(Date.now() / 1000)), ...extra };
  const dcs = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const sk = crypto.createHmac('sha256', 'WebAppData').update('123:DEV').digest();
  return new URLSearchParams({ ...fields, hash: crypto.createHmac('sha256', sk).update(dcs).digest('hex') }).toString();
}
const tgHash = (id, name, platform, extra) => `tgWebAppData=${encodeURIComponent(initData(id, name, extra))}&tgWebAppVersion=8.0&tgWebAppPlatform=${platform}`;
const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const fnSrc = html.slice(html.indexOf('function telegramLaunchHash'), html.indexOf('async function inviteToGame'));
const MSGR = `<!doctype html><meta charset="utf-8"><script src="https://telegram.org/js/telegram-web-app.js"></script><body>messenjer<script>window.toast=()=>{};${fnSrc}</script>`;

await setAvatar(42, AV_M);
await setAvatar(43, AV_F);
for (const id of [42, 43]) await j('/api/game/dev/money', { method: 'POST', body: JSON.stringify({ chat_id: id, money: 3000000 }) });
const mt = (await j('/api/dev/messenger_token?chat_id=42')).token;
await new Promise((r) => setTimeout(r, 10500));
const inv = await j('/api/game/invite', { method: 'POST', headers: { Authorization: 'Bearer ' + mt }, body: JSON.stringify({ to_chat_id: 43 }) });
const bot = (await j('/api/dev/bot_log')).filter((m) => m.buttons.some((row) => row.some((b) => b.web_app?.includes(inv.room_id))));
const R = { invite: { web_url: inv.web_url, tme: inv.link, botTo: bot.map((m) => m.to) } };

while(os.freemem()<3*2**30)await new Promise(r=>setTimeout(r,10000));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const watchdog=setTimeout(async()=>{console.error('110 s browser limit');await browser.close();process.exitCode=1},110000);
watchdog.unref();
const bosh = () => os.freemem() / 2 ** 30;
if (bosh() < 3) { console.log("BOSHLANMADI: bo'sh xotira 3 GB dan kam"); await browser.close(); process.exit(3); }
setInterval(() => { if (bosh() < 2) { console.log("TO'XTATILDI: bo'sh xotira", bosh().toFixed(1)); browser.close().finally(() => process.exit(3)); } }, 700).unref();
async function ctx(platform, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 1280, height: 720 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
  await c.addInitScript(() => { window.TelegramWebviewProxy = { postEvent: () => {} }; });
  await c.addInitScript((q) => localStorage.setItem('sevgi.quality', q), 'low'); // ikki sahifa Yuqori rejimda noutbuk xotirasiga sig'maydi
  await c.route('https://messenger.test/**', (r) => r.fulfill({ contentType: 'text/html', body: MSGR }));
  const p = await c.newPage();
  p.errs = [];
  p.errors = p.errs;
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('crash', () => console.log('CRASH', platform, Date.now()));
  p.on('console', (m) => { if (m.type() === 'error') console.log(platform, 'console', m.text().slice(0, 200)); });
  return p;
}
// Ali: Telegram Desktop, messenjer → "Birga o'ynash" (Mini App sozlanmagan → shu oynada o'yin)
const A = await ctx('tdesktop', false);
await A.goto(`https://messenger.test/#${tgHash(42, 'Ali', 'tdesktop')}`);
R.invite.aliHow = await A.evaluate((d) => openGame(d), inv);
await A.waitForURL((u) => u.href.startsWith('http://localhost:5173/'), { timeout: 15000 });
await waitFor(A, () => window.__sevgi?.homeLife?.home && window.__sevgi.interiors.inside === 'home', 90000);
// Malika: telefon, t.me Mini App havolasi orqali (start_param=room_..., ?room= yo'q)
const B = await ctx('android', true);
await B.goto(`http://localhost:5173/?soat=19&stop#${tgHash(43, 'Malika', 'android', { start_param: 'room_' + inv.room_id })}`);
await waitFor(B, () => window.__sevgi?.homeLife?.home && window.__sevgi.interiors.inside === 'home', 90000);
await waitFor(A, () => window.__sevgi.coop.partnerOnline, 20000);
await A.evaluate(() => window.__sevgi.tod.setHour(19));
await A.waitForTimeout(2500);
R.join = {
  ali: await A.evaluate(() => ({ role: window.__sevgi.coop.room.role, home: window.__sevgi.homeLife.home.id, offline: window.__sevgi.session.offline })),
  malika: await B.evaluate(() => ({ role: window.__sevgi.coop.room.role, home: window.__sevgi.homeLife.home.id, startParam: Telegram.WebApp.initDataUnsafe.start_param, url: location.search })),
};
const shot = (P, n) => P.screenshot({ path: `${out}/${n}.png` });
const view = async (P, pos, look) => { await P.evaluate(([p, l]) => window.__sevgi.homeLife.debugView(p && { x: p[0], y: p[1], z: p[2] }, l && { x: l[0], y: l[1], z: l[2] }), [pos, look]); await P.waitForTimeout(900); };
const viewShot = async (P, n, pos, look) => { await view(P, pos, look); await shot(P, n); await view(P, null, null); };
const tp = (P, x, z, yaw, pitch = 0.2) => P.evaluate(([x, z, yaw, pitch]) => { const s = window.__sevgi; s.interiors.teleportLocal({ x, y: 12, z, yaw }); s.followCam.setBehind(yaw, pitch); }, [x, z, yaw, pitch]);
async function run(P, sub) {
  await P.waitForTimeout(400);
  const list = await P.evaluate(() => window.__sevgi.interact.options.map((o) => o.label));
  const i = list.findIndex((l) => l.includes(sub));
  if (i < 0) throw new Error(`"${sub}" yo'q: ${list.join(' | ')}`);
  await P.evaluate((i) => { window.__sevgi.interact.options[i].run(); }, i);
  await P.waitForTimeout(500);
}
async function couple(act) {
  await A.waitForTimeout(600);
  await A.evaluate((a) => window.__sevgi.coop.request(a), act);
  await waitFor(B, () => !document.querySelector('.coop-ask').hidden, 8000);
  await B.click('.coop-ask [data-ok="1"]');
  await A.waitForTimeout(1500);
}
// QISM=buyum: bezash (surish, saqlash, xarid), sovg'a va birga selfi
if (process.env.QISM === 'buyum') {
  const menyu = async (P, matn) => { await P.locator('.menu-modal button', { hasText: matn }).first().click({ timeout: 6000 }); await P.waitForTimeout(900); };
  const royxat = (P) => P.evaluate(() => window.__sevgi.interiors.ctxOf('home').home.furniture.list.map(({ id, kind, x, z, r }) => ({ id, kind, x: +x.toFixed(2), z: +z.toFixed(2), r })));
  const T = {};
  T.boshi = (await royxat(A)).length;
  await A.evaluate(async()=>{
    const i=__sevgi.interiors;
    await i.exit();
    await i.enterAt('mall',{x:-18.8,y:5,z:-17.5,yaw:-Math.PI/2});
  });
  await run(A,"So'zana");
  await menyu(A,"Sotib olish");
  await A.evaluate(async()=>{
    await __sevgi.interiors.exit();
    await __sevgi.homeLife.spawn('inviter');
  });
  await A.evaluate(() => window.__sevgi.homeLife.enterDecor());
  await A.waitForTimeout(2500);
  // jurnal stolini ekranda topib, sichqoncha bilan suramiz
  const nuqta = await A.evaluate(() => {
    const s = window.__sevgi, F = s.interiors.ctxOf('home').home.furniture;
    const it = F.list.find((q) => q.kind === 'coffee_round');
    const v = F.objectOf(it.id).position.clone(); F.objectOf(it.id).parent.localToWorld(v); v.y += 0.35; v.project(s.world.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, id: it.id, x0: it.x, z0: it.z };
  });
  await A.mouse.move(nuqta.x, nuqta.y); await A.mouse.down(); await A.mouse.move(nuqta.x + 60, nuqta.y + 25, { steps: 6 }); await A.mouse.up();
  await shot(A, 'b1-bezash');
  await A.evaluate(() => [...document.querySelectorAll('button')].find((q) => q.dataset.a === 'storage').click());
  await A.waitForTimeout(700);
  await menyu(A, "So'zana");
  await A.waitForTimeout(1500);
  T.xarid = (await royxat(A)).filter((q) => q.kind === 'suzani').length;
  await A.evaluate(() => [...document.querySelectorAll('button')].find((q) => q.dataset.a === 'save').click());
  await A.waitForTimeout(2500);
  T.surildi = { oldin: [nuqta.x0, nuqta.z0], ali: (await royxat(A)).find((q) => q.id === nuqta.id), malika: (await royxat(B)).find((q) => q.id === nuqta.id) };
  T.malikadaSozana = (await royxat(B)).filter((q) => q.kind === 'suzani').length;
  // sovg'a
  A.evaluate(() => window.__sevgi.homeLife.giftShop());
  await A.waitForTimeout(800);
  await menyu(A, 'Atirgul');
  await tp(A, 12.2, -0.4, Math.PI); await tp(B, 12.9, -0.4, Math.PI);
  await A.waitForTimeout(800);
  await couple('gift_gul');
  await A.waitForTimeout(2500);
  T.sovga = [await A.evaluate(() => window.__sevgi.homeLife.home.gifts?.length), await B.evaluate(() => window.__sevgi.homeLife.home.gifts?.length)];
  await shot(A, 'b2-sovga');
  await couple('selfie');
  await A.waitForTimeout(1300);
  await shot(A, 'b3-selfi');
  await A.waitForTimeout(4500);
  T.rasm = await j('/api/game/home?room=' + inv.room_id, { headers: { Authorization: 'Bearer ' + (await A.evaluate(() => window.__sevgi.session.token)) } }).then((d) => Object.keys(d).concat(Object.keys(d.home || {})).join()).catch((e) => String(e).slice(0, 120));
  await viewShot(A, 'b4-ramka', [14.0, 13.0, 0.5], [14.0, 12.75, 1.8]);
  const ph = await A.evaluate(async (r) => { const s = window.__sevgi; const o = []; s.interiors.activeScene().traverse((m) => { if (m.isMesh && /artwork/i.test(m.material.name)) { const i = m.material.map?.image; o.push([m.material.name, i?.src?.slice(0, 30), i?.width, m.material.metalness, m.material.color.getHexString()]); T1 = i?.src; } }); return [o, T1]; var T1; }, 0);
  T.ramka = ph[0];
  if (ph[1]) fs.writeFileSync(`${out}/selfi-rasm.jpg`, Buffer.from(ph[1].split(',')[1], 'base64'));
  T.xato = { ali: A.errs, malika: B.errs };
  console.log(JSON.stringify(T, null, 1));
  await browser.close();
  process.exit(0);
}
// 1) uyda paydo bo'lish
await viewShot(A, '1-uyda-paydo-bolish', [15.6, 13.8, 1.3], [12.9, 12.9, -1.0]);
// 2) shkaf: Malika kurtka kiyadi → Ali ko'radi
console.log('shkafga', Date.now());
await tp(B, 9.6, -6.75, Math.PI / 2);
await run(B, 'Shkaf');
await B.click('.wr-tabs [data-tab="obraz"]');
R.wardrobeBefore = await A.evaluate(() => window.__sevgi.coop.room.partner.avatar.obraz);
await B.click('.wr-body [data-f="obraz"]:not(.on):not(.lock)', { timeout: 5000 });
await B.click('.wr-panel [data-a="save"]');
await B.waitForTimeout(1500);
R.wardrobe = { malika: await B.evaluate(() => window.__sevgi.myAvatar.obraz), aliSees: await A.evaluate(() => window.__sevgi.coop.room.partner.avatar.obraz) };
await tp(A, 12.0, -1.0, 0, 0.15);
await A.waitForTimeout(800);
await viewShot(A, '2-shkaf-sherik-kurtkasi-korinadi', [7.0, 13.65, -9.4], [9.5, 12.95, -6.7]);
// 3) divanda yotish va birga kino
await tp(B, 13.2, -3.1, Math.PI);
await run(B, 'Divanda yotish');
await tp(A, 14.3, -3.1, Math.PI);
await run(A, "Divanga o'tirish");
await couple('movie');
await A.waitForTimeout(2500);
R.movie = await B.evaluate(() => { const st = window.__sevgi.interiors.ctxOf('home').home.state; return { dim: st.dim, tv: st.tv }; });
await viewShot(A, '3-divanda-yotish-birga-kino', [17.3, 13.9, -0.6], [12.9, 12.75, -1.9]);
await A.evaluate(() => window.__sevgi.coop.stop());
await run(A, 'Turish');
await run(B, "O'rnidan turish");
// 4) oshxonada ovqat (birga pishirish)
await tp(A, 14.0, -9.6, Math.PI);
await tp(B, 15.2, -9.4, Math.PI);
await couple('cook2');
await waitFor(A, () => document.querySelector('.menu-modal'), 8000);
const items = await A.evaluate(() => [...document.querySelectorAll('.menu-item span')].map((e) => e.textContent));
await A.click(`.menu-item[data-i="${items.findIndex((t) => t.includes("Lag'mon"))}"]`);
await waitFor(A, () => document.querySelector('.ck-panel'), 10000);
for (let k = 0; k < 3; k++) { await A.waitForTimeout(900); await A.click('.ck-panel [data-a="hit"]'); }
await waitFor(A, () => !document.querySelector('.ck-panel'), 20000);
await A.waitForTimeout(1200);
await tp(A, 14.5, -6.75, Math.PI);
await run(A, "O'tirish");
await tp(B, 14.5, -8.65, 0);
await run(B, "O'tirish");
await run(A, 'Ovqatlanish');
await run(B, 'Ovqatlanish');
R.food = { ali: await A.evaluate(() => window.__sevgi.economy.state.needs.hunger), malika: await B.evaluate(() => window.__sevgi.economy.state.needs.hunger) };
await viewShot(A, '4-oshxonada-birga-ovqat', [17.0, 14.1, -5.8], [14.5, 12.7, -7.7]);
await run(A, 'Turish');
await run(B, 'Turish');
// 5) balkon: birga quyosh botishi
await A.evaluate(() => window.__sevgi.tod.setHour(18.4));
await B.evaluate(() => window.__sevgi.tod.setHour(18.4));
await tp(A, 18.9, -2.0, Math.PI / 2);
await tp(B, 18.9, -1.0, Math.PI / 2);
await couple('sunset2');
await A.waitForTimeout(3500);
await shot(A, '5-balkon-quyosh-botishi');
await A.waitForTimeout(7000);
// 6) ko'chaga chiqish va qaytish (Ali): kvartira eshigi → yo'lak → lift → 1-qavat → ko'cha
async function ride(P,from,to){
  await P.evaluate(n=>{
    const s=__sevgi;
    s.interiors.teleportLocal({x:0,y:(n-1)*3,z:-6.91,yaw:Math.PI});
    s.followCam.setBehind(Math.PI,.14);
  },from);
  await P.waitForTimeout(600);
  const cmd=async id=>P.evaluate(id=>{__sevgi.interact.options.find(a=>a.id===id)?.run()},id);
  await cmd('lift-call');
  await P.waitForFunction(n=>__sevgi.interiors.lift.state.floor===n&&__sevgi.interiors.lift.state.open>.96,from,{timeout:12500});
  await P.keyboard.down('KeyW');
  try{await P.waitForFunction(()=>__sevgi.player.state.position.z<5991,null,{timeout:3200})}
  finally{await P.keyboard.up('KeyW')}
  await P.waitForFunction(()=>__sevgi.interact.options.some(o=>o.id==='lift-panel'));
  await cmd('lift-panel');
  await P.click('.menu-item[data-i="'+(to-1)+'"]');
  await P.waitForFunction(n=>__sevgi.interiors.lift.state.floor===n&&__sevgi.interiors.lift.state.open>.98&&!__sevgi.interiors.lift.riding,to,{timeout:13000});
  await P.evaluate(()=>__sevgi.followCam.setBehind(0,.15));
  await P.keyboard.down('KeyW');
  try{await P.waitForFunction(()=>__sevgi.player.state.position.z>5993,null,{timeout:3200})}
  finally{await P.keyboard.up('KeyW')}
}
await ride(A,5,1);
await A.evaluate(() => { const s = window.__sevgi; s.interiors.teleportLocal({ x: 0, y: 0, z: -0.9, yaw: 0 }); });
await run(A, 'Chiqish');
await A.waitForTimeout(1500);
R.street = await A.evaluate(() => ({ inside: window.__sevgi.interiors.inside }));
await A.evaluate(() => window.__sevgi.followCam.setBehind(window.__sevgi.player.state.yaw + Math.PI, 0.15));
await A.waitForTimeout(1500);
await shot(A, '6a-kochada');
// qaytish: podyezd eshigi → lift → 5-qavat → kvartira
await A.evaluate(() => { const s = window.__sevgi; const d = s.world.city.doors.find((x) => x.id === 'home'); s.player.teleport({ x: d.x + d.nx * 0.5, y: 0.2, z: d.z + d.nz * 0.5 }); });
await A.waitForTimeout(600);
await run(A, 'Kirish');
await A.waitForTimeout(1500);
await ride(A,1,5);
await tp(A,4.6,-3,Math.PI/2);
await run(A,'Kalit');
await A.waitForTimeout(1300);
await A.keyboard.down('KeyW');
await A.waitForTimeout(1800);
await A.keyboard.up('KeyW');
await A.waitForTimeout(500);
R.back = await A.evaluate(() => { const s = window.__sevgi; const o = s.interiors.toWorld('home', { x: 0, y: 0, z: 0 }); const p = s.player.state.position; return { inside: s.interiors.inside, localX: +(p.x - o.x).toFixed(2), inApartment: p.x - o.x > 6.2 }; });
await shot(A, '6b-uyga-qaytdi');
// 7) birga uxlash
await A.evaluate(() => { window.__sevgi.tod.setHour(23); });
await tp(A, 8.3, -8.2, Math.PI);
await run(A, 'Yotish');
await tp(B, 9.0, -8.2, Math.PI);
await run(B, 'Yotish');
await A.waitForTimeout(1000);
await viewShot(A, '7a-birga-uxlash', [8.6, 14.3, -7.2], [8.6, 12.7, -10.1]);
await couple('sleep2');
await A.waitForTimeout(5000);
R.morning = [await A.evaluate(() => window.__sevgi.tod.clock), await B.evaluate(() => window.__sevgi.tod.clock)];
R.energy = [await A.evaluate(() => window.__sevgi.economy.state.needs.energy), await B.evaluate(() => window.__sevgi.economy.state.needs.energy)];
await A.waitForTimeout(800);
await viewShot(A, '7b-xayrli-tong', [9.6, 14.1, -5.5], [8.2, 12.8, -9.6]);
await shot(B, '7c-xayrli-tong-malika-telefonda');
R.errors = { ali: A.errs.slice(0, 3), malika: B.errs.slice(0, 3) };
console.log(JSON.stringify(R, null, 1));
await browser.close();
