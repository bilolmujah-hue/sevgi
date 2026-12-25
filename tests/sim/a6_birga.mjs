// A6: haqiqiy lokal server, ikki akkaunt, ikki sahifa, Past 1280×720.
// Oldin: node game/scripts/local.mjs. Qismlar: QISM=eshik | lift | market | mebel | radio | quchoq (har biri ~1 daqiqa).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { launch, mkPage, waitFor, setAvatar, AV_M, AV_F, j, API, GAME } from './lib.mjs';
const QISM = process.env.QISM || 'eshik';
const out = 'game/docs/a6/coop';
fs.mkdirSync(out, { recursive: true });
const gb = () => os.freemem() / 2 ** 30;
for (let i = 0; gb() < 3; i++) { if (i > 5) { console.log(`BOSHLANMADI: bo'sh xotira ${gb().toFixed(1)} GB`); process.exit(3); } await new Promise((r) => setTimeout(r, 3000)); }
const post = (p, body, token) => fetch(API + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, d: await r.json() }));
const { token: tA } = await setAvatar(42, AV_M);
const { token: tB } = await setAvatar(43, AV_F);
for (const id of [42, 43]) await j('/api/game/dev/money', { method: 'POST', body: JSON.stringify({ chat_id: id, money: 3000000 }) });
const mt = (await j('/api/dev/messenger_token?chat_id=42')).token;
let inv;
for (let i = 0; i < 6 && !inv?.room_id; i++) { inv = (await post('/api/game/invite', { to_chat_id: 43 }, mt)).d; if (!inv.room_id) await new Promise((r) => setTimeout(r, 2200)); }
const room = inv.room_id;
const browser = await launch();
const soqchi = setInterval(() => { if (gb() < 1.2) { console.log("TO'XTATILDI: xotira", gb().toFixed(1)); browser.close(); } }, 700);
const vaqt = setTimeout(() => { console.log('110 s chegara'); browser.close(); }, 110000);
try {
  const och = async (id) => {
    const p = await mkPage(browser, { mobile: false, w: 1280, h: 720 });
    p.nom = id === 42 ? 'ali' : 'malika';
    p.on('response', (r) => r.status() >= 400 && console.log(p.nom, r.status(), r.url().replace(/room=[^&]+/, 'room=…')));
    await p.goto(`${GAME}?q=low&dev=${id}&room=${room}`);
    await waitFor(p, () => window.__sevgi?.homeLife?.home && __sevgi.interiors.inside === 'home', 45000);
    return p;
  };
  const [A, B] = await Promise.all([och(42), och(43)]);
  await Promise.all([A, B].map((p) => waitFor(p, () => __sevgi.coop.partnerOnline, 15000)));
  await A.mouse.click(640, 200); await B.mouse.click(640, 200); // ovoz ruxsati
  const shot = (p, n) => p.screenshot({ path: `${out}/${n}.jpg`, quality: 86 });
  const kut = (p, ms) => p.waitForTimeout(ms);
  const tp = (p, x, y, z, yaw) => p.evaluate(([x, y, z, yaw]) => { const s = __sevgi; s.interiors.teleportLocal({ x, y, z, yaw }); s.followCam.setBehind(yaw, 0.15); }, [x, y, z, yaw]);
  const joy = (p) => p.evaluate(() => { const s = __sevgi, o = s.interiors.toWorld(s.interiors.inside, { x: 0, y: 0, z: 0 }), q = s.player.state.position; return [q.x - o.x, q.y - o.y, q.z - o.z].map((v) => +v.toFixed(2)); });
  const E = async (p, matn) => { // haqiqiy tugma: ro'yxatdagi raqamiga mos klavish
    await waitFor(p, (m) => __sevgi.interact.options.some((o) => o.label.includes(m)), 9000, matn).catch(async (e) => { console.log(p.nom, 'taklif:', await p.evaluate(() => __sevgi.interact.options.map((o) => o.label)), await joy(p)); await shot(p, 'xato-' + p.nom); throw e; });
    const i = await p.evaluate((m) => __sevgi.interact.options.findIndex((o) => o.label.includes(m)), matn);
    await p.keyboard.press(['KeyE', 'KeyF', 'KeyG', 'KeyH'][i]);
  };
  const yur = async (p, ms) => { await p.keyboard.down('KeyW'); await kut(p, ms); await p.keyboard.up('KeyW'); };
  const menyu = async (p, matn) => p.locator('.menu-modal button', { hasText: matn }).first().click({ timeout: 6000 });
  const eshik = (p) => p.evaluate(() => { const d = __sevgi.interiors.ctxOf('home').home.state.doors; return d.apt; });
  const R = {};

  if (QISM === 'eshik') {
    await tp(A, 7.3, 12, -3, -Math.PI / 2); await tp(B, 8.4, 12, -3, -Math.PI / 2);
    await kut(A, 500);
    assert.equal(await eshik(A), 0, 'boshida qulf');
    await yur(A, 1500);
    R.qulfDevor = (await joy(A))[0];
    assert.ok(R.qulfDevor > 6.2, "yopiq eshikdan o'tib ketdi");
    await E(A, '18');
    await kut(A, 1100);
    R.sherikKordi = await eshik(B);
    assert.ok(R.sherikKordi !== 0, 'sherik ochilganini ko\'rmadi');
    await shot(B, 'e1-sherik-eshikni-ochdi');
    await yur(A, 1500);
    R.aliTashqarida = await joy(A);
    assert.ok(R.aliTashqarida[0] < 5.5);
    // Malika ostonada turadi: eshik uni qismasin
    await tp(B, 6.05, 12, -3, -Math.PI / 2);
    await kut(A, 4500);
    R.ostonada = { holat: await eshik(A), malika: await joy(B) };
    assert.ok(R.ostonada.holat !== 0, 'odam turganda eshik yopildi');
    await tp(B, 8.4, 12, -3, -Math.PI / 2);
    await waitFor(A, () => __sevgi.interiors.ctxOf('home').home.state.doors.apt === 0, 6000);
    await kut(A, 900);
    R.yopildi = [await eshik(A), await eshik(B)];
    assert.deepEqual(R.yopildi, [0, 0]);
    await tp(A, 4.6, 12, -3, Math.PI / 2);
    await E(A, 'Kalit bilan ochish');
    await kut(A, 300); await shot(A, 'e2-kalit');
    await kut(A, 900);
    await yur(A, 1700);
    R.qaytdi = await joy(A);
    assert.ok(R.qaytdi[0] > 6.3);
    // ichki eshik ikkalasida bir xil
    await tp(A, 7.5, 12, -2, 0); await E(A, 'Hammom'); await kut(A, 900);
    R.hammom = [await A.evaluate(() => __sevgi.interiors.ctxOf('home').home.state.doors.bath), await B.evaluate(() => __sevgi.interiors.ctxOf('home').home.state.doors.bath)];
    assert.ok(R.hammom[0] && R.hammom[1]);
  }

  if (QISM === 'lift') {
    await tp(A, 0.2, 12, -6.6, Math.PI); await tp(B, -0.7, 12, -6.3, Math.PI);
    await kut(A, 500);
    await E(A, 'Liftni chaqirish');
    const L = (p) => p.evaluate(() => ({ ...__sevgi.interiors.lift.state, riding: __sevgi.interiors.lift.riding }));
    for (const p of [A, B]) await waitFor(p, () => __sevgi.interiors.lift.state.open > 0.96, 9000);
    await tp(A, 0.45, 12, -6.8, Math.PI); await tp(B, -0.45, 12, -6.8, Math.PI);
    await Promise.all([yur(A, 1500), yur(B, 1500)]);
    R.kabina = [await joy(A), await joy(B)];
    for (const q of R.kabina) assert.ok(q[2] < -8.32, 'kabinaga kirmadi');
    await A.evaluate(() => __sevgi.followCam.setBehind(0.5, 0.12)); await kut(A, 500);
    await shot(A, 'l1-kabinada-birga');
    await E(A, 'Qavat tanlash');
    await A.locator('.menu-item[data-i="0"]').click();
    for (const p of [A, B]) await waitFor(p, () => __sevgi.interiors.lift.riding, 6000);
    const t0 = Date.now(), yol = [];
    while (Date.now() - t0 < 9000) {
      const [a, b] = await Promise.all([joy(A), joy(B)]);
      yol.push(Math.abs(a[1] - b[1]));
      if (!(await L(A)).riding && !(await L(B)).riding) break;
      await kut(A, 250);
    }
    R.balandlikFarqi = +Math.max(...yol).toFixed(2); R.sekund = (Date.now() - t0) / 1000;
    for (const p of [A, B]) await waitFor(p, () => __sevgi.interiors.lift.state.open > 0.96, 5000);
    R.pastda = [await L(A), await L(B)];
    assert.equal(R.pastda[0].floor, 1); assert.equal(R.pastda[1].floor, 1);
    await Promise.all([A, B].map((p) => p.evaluate(() => __sevgi.followCam.setBehind(0, 0.15))));
    await yur(A, 1400); await yur(B, 1700);
    R.chiqdi = [await joy(A), await joy(B)];
    for (const q of R.chiqdi) assert.ok(q[2] > -7.7 && q[1] < 0.2, 'liftdan chiqmadi');
    await shot(B, 'l2-birinchi-qavat');
    // savdo markazi va ofis liftlari
    for (const [id, x, z, y2, n] of [['mall', -8, -30, 5, 2], ['office', 6.25, -14, 20, 2]]) {
      await A.evaluate(async (q) => { await __sevgi.interiors.exit(); await __sevgi.interiors.enterAt(q.id, { x: q.x + 0.4, y: 0, z: q.z + 1.2, yaw: Math.PI }); }, { id, x, z });
      await kut(A, 700);
      await E(A, 'Liftni chaqirish');
      await waitFor(A, () => __sevgi.interiors.lift.state.open > 0.96, 9000);
      await A.evaluate(() => __sevgi.followCam.setBehind(Math.PI, 0.15));
      await tp(A, x, 0, z + 1.2, Math.PI); await yur(A, 1500);
      await E(A, 'Qavat tanlash');
      await A.locator(`.menu-item[data-i="${n - 1}"]`).click();
      await waitFor(A, () => __sevgi.interiors.lift.riding, 6000);
      await waitFor(A, () => !__sevgi.interiors.lift.riding, 12000);
      const q = await joy(A);
      R[id] = q;
      assert.ok(Math.abs(q[1] - y2) < 0.2, id + ' lifti yetmadi');
    }
  }

  if (QISM === 'market') {
    const kir = (p, id, q) => p.evaluate(async ([id, q]) => { await __sevgi.interiors.exit(); await __sevgi.interiors.enterAt(id, q); __sevgi.followCam.setBehind(q.yaw, 0.15); }, [id, q]);
    const ombor = (p) => p.evaluate(() => ({ stock: __sevgi.homeLife.home.stock, bag: __sevgi.homeLife.home.bag, pul: __sevgi.economy.state.money }));
    R.boshi = await ombor(A);
    await kir(A, 'market', { x: 0.96, y: 0, z: -3.7, yaw: Math.PI / 2 });
    await kir(B, 'market', { x: 0.6, y: 0, z: -7.4, yaw: Math.PI / 2 });
    const ol = async (p, nom, x, z, yaw, n = 1) => { for (let i = 0; i < n; i++) { await tp(p, x, 0, z, yaw); await kut(p, 350); await E(p, nom); await menyu(p, 'Savatga olish'); await kut(p, 1250); } };
    await ol(A, 'Olma', 0.96, -3.7, Math.PI / 2);
    await ol(A, 'Guruch', -4.3, -9.25, -Math.PI / 2, 2);
    await shot(A, 'm1-savatda');
    await tp(A, -2.3, 0, -3.0, 0); await E(A, 'Kassa'); await kut(A, 300); await shot(A, 'm2-kassa');
    let tolovlar = 0; A.on('request', (r) => r.url().includes('checkout') && r.method() === 'POST' && tolovlar++);
    await A.locator('.menu-modal button', { hasText: 'lash' }).last().dblclick();
    await waitFor(A, () => Object.keys(__sevgi.homeLife.home.bag || {}).length > 0, 6000);
    R.tolov = { sorov: tolovlar, ...(await ombor(A)) };
    assert.equal(R.boshi.pul - R.tolov.pul, 3000 + 2 * 9500, 'narx');
    // bir chek ikki marta: server qaytadan yechmaydi
    const body = { home_id: await A.evaluate(() => __sevgi.homeLife.home.id), room_id: room, order: 'sinov-chek-0001-' + Date.now(), cart: { olma: 1 } };
    const [p1, p2] = await Promise.all([post('/api/game/shop/checkout', body, tA), post('/api/game/shop/checkout', body, tA)]);
    R.ikkiMarta = [p1.d.money, p2.d.money, p2.d.bag?.olma];
    assert.equal(Math.min(p1.d.money, p2.d.money), R.tolov.pul - 3000);
    assert.equal(Math.max(p1.d.bag.olma, p2.d.bag.olma), 2);
    // uyga: paket muzlatkichga
    for (const [p, q] of [[A, { x: 17.1, y: 12, z: -9.3, yaw: Math.PI }], [B, { x: 15.4, y: 12, z: -9.2, yaw: Math.PI }]]) await kir(p, 'home', q);
    await kut(A, 700); await shot(B, 'm3-sherik-paket-bilan');
    await E(A, 'Muzlatkichni ochish');
    await menyu(A, 'Paketni muzlatkichga');
    await waitFor(B, (n) => (__sevgi.homeLife.home.stock.guruch || 0) === n, 6000, R.boshi.stock.guruch + 2);
    R.sherikda = (await ombor(B)).stock;
    R.oldin = R.sherikda;
    // birga pishirish
    await tp(A, 14.2, 12, -9.6, Math.PI); await tp(B, 15.4, 12, -9.4, Math.PI); await kut(A, 700);
    await A.evaluate(() => __sevgi.coop.request('cook2'));
    await waitFor(B, () => !document.querySelector('.coop-ask').hidden, 8000);
    await B.click('.coop-ask [data-ok="1"]');
    await menyu(A, 'Osh');
    await waitFor(A, () => document.querySelector('.ck-panel'), 8000);
    await shot(B, 'm4-birga-pishirish');
    for (let k = 0; k < 3; k++) { await kut(A, 900); await A.click('.ck-panel [data-a="hit"]'); }
    await waitFor(A, () => !document.querySelector('.ck-panel'), 14000);
    await waitFor(B, (n) => __sevgi.homeLife.home.stock.guruch === n, 6000, R.oldin.guruch - 1);
    R.keyin = (await ombor(B)).stock;
    for (const k of ['guruch', 'gosht', 'sabzi', 'piyoz', 'yog']) assert.equal(R.keyin[k], R.oldin[k] - 1, k);
    await kut(A, 600); await shot(A, 'm5-osh-tayyor');
  }

  if (QISM === 'mebel') {
    const uy = (p) => p.evaluate(() => __sevgi.interiors.ctxOf('home').home.furniture.list.map((i) => i.id + ':' + i.kind));
    R.boshi = (await uy(A)).length;
    await A.evaluate(async () => { await __sevgi.interiors.exit(); await __sevgi.interiors.enterAt('mall', { x: -18.6, y: 5, z: -17.5, yaw: -Math.PI / 2 }); });
    await kut(A, 900); await shot(A, 'f1-salon');
    await E(A, "So'zana"); await menyu(A, 'Sotib olish');
    await waitFor(A, () => __sevgi.homeLife.home.items.some((i) => i.stored && i.kind === 'suzani'), 6000);
    assert.equal((await uy(B)).length, R.boshi, 'ombordagi buyum xonada paydo bo\'ldi');
    await A.evaluate(async () => { await __sevgi.interiors.exit(); await __sevgi.homeLife.spawn('inviter'); });
    await tp(A, 13, 12, -0.6, Math.PI); await E(A, 'Uyni bezash'); await kut(A, 1200);
    await shot(A, 'f2-bezash');
    await A.locator('button[data-a="storage"]').click(); await menyu(A, "So'zana"); await kut(A, 1200);
    await A.locator('button[data-a="save"]').click();
    await waitFor(B, (n) => __sevgi.interiors.ctxOf('home').home.furniture.list.length === n, 6000, R.boshi + 1);
    R.sherikda = (await uy(B)).filter((q) => q.includes('suzani')).length;
    R.stored = await A.evaluate(() => __sevgi.homeLife.home.items.filter((i) => i.stored).length);
    assert.equal(R.stored, 0);
    // begona odam bu uyga xarid qila olmaydi
    const { token: tC } = await setAvatar(44, AV_M);
    R.begona = (await post('/api/game/shop/checkout', { home_id: await A.evaluate(() => __sevgi.homeLife.home.id), room_id: room, order: 'begona-chek-00001', cart: { olma: 1 } }, tC)).status;
    assert.equal(R.begona, 403);
  }

  if (QISM === 'radio') {
    const st = (p) => p.evaluate(() => { const q = __sevgi.homeLife.radio.status(); return q && { ...q, soat: performance.timeOrigin + performance.now() }; });
    const farq = async () => { // ikkala sahifa bitta mashinada: umumiy soatga keltirib solishtiramiz
      const o = [];
      for (let i = 0; i < 5; i++) { const [a, b] = await Promise.all([st(A), st(B)]); let d = (a.at - a.soat / 1000) - (b.at - b.soat / 1000); if (a.duration) d -= Math.round(d / a.duration) * a.duration; o.push(+d.toFixed(3)); await kut(A, 350); }
      return { eng: Math.max(...o.map(Math.abs)), o, a: await st(A) };
    };
    await waitFor(A, () => __sevgi.homeLife.radio.status(), 8000); await waitFor(B, () => __sevgi.homeLife.radio.status(), 8000);
    const bor = await A.evaluate(() => __sevgi.interiors.ctxOf('home').home.furniture.byKind('boombox').map((e) => [e.data.x, e.data.z, e.data.r])[0]);
    R.radio = bor;
    const yaw = bor[2] * Math.PI / 4;
    await tp(A, bor[0] + Math.sin(yaw) * 0.95, 12, bor[1] + Math.cos(yaw) * 0.95, yaw + Math.PI); await kut(A, 500);
    const ochiq = async (matn) => { await E(A, 'adio').catch(() => E(A, 'Musiqa')); await kut(A, 700); if (matn instanceof RegExp) await A.locator('.menu-modal button').filter({ hasText: matn }).first().click(); else await menyu(A, matn); await kut(A, 1500); };
    await ochiq('Toshkent oqshomi');
    for (const p of [A, B]) await waitFor(p, () => __sevgi.homeLife.radio.status()?.at != null, 8000);
    R.kuy = await farq(); assert.ok(R.kuy.eng <= 0.3, 'kuy farqi ' + R.kuy.eng);
    R.qoshiqlar = [];
    const songs = (await fetch(`${API}/api/game/home/radio?home_id=${await A.evaluate(() => __sevgi.homeLife.home.id)}&room=${room}`, { headers: { Authorization: 'Bearer ' + tB } }).then((r) => r.json())).songs;
    for (const s of songs) {
      await ochiq(s.title.slice(0, 14));
      for (const p of [A, B]) await waitFor(p, (u) => { const q = __sevgi.homeLife.radio.status(); return q?.uid === u && q.at > 0 && !q.paused; }, 12000, s.uid);
      await kut(A, 700);
      const f = await farq(); R.qoshiqlar.push([s.title.slice(0, 20), f.eng, f.a.at > 0]);
      assert.ok(f.eng <= 0.3, s.title + ' farqi ' + JSON.stringify(f));
    }
    await ochiq('Pauza'); await kut(A, 600);
    R.pauza = [(await st(A)).playing, (await st(B)).playing]; assert.deepEqual(R.pauza, [false, false]);
    await ochiq('Davom');
    // qayta kirgan odam o'sha joydan eshitadi
    await B.reload();
    await waitFor(B, () => window.__sevgi?.homeLife?.home && __sevgi.interiors.inside === 'home', 45000);
    await B.mouse.click(640, 200);
    await waitFor(B, () => { const q = __sevgi.homeLife.radio.status(); return q?.playing && q.at != null; }, 15000).catch(async () => { R.qaytaTugma = await st(B); await B.getByText('Ovozni yoqish').click(); await kut(B, 2500); });
    await kut(B, 1200);
    R.qayta = await farq(); assert.ok(R.qayta.eng <= 0.3, 'qayta ulangan farqi ' + JSON.stringify(R.qayta));
    const uid = songs[0]?.uid, hid = await A.evaluate(() => __sevgi.homeLife.home.id);
    const { token: tC } = await setAvatar(44, AV_M);
    const f = (t) => fetch(`${API}/api/game/home/radio/file?home_id=${hid}&room=${room}&uid=${uid}`, { headers: t ? { Authorization: 'Bearer ' + t } : {} }).then((r) => r.status);
    R.huquq = { sherik: await f(tB), begona: await f(tC), tokensiz: await f(null) };
    assert.equal(R.huquq.sherik, 200); assert.ok(R.huquq.begona >= 401); assert.ok(R.huquq.tokensiz >= 401);
  }
  if (QISM === 'quchoq') { // yaqindan: soch kartalari yuz yonida qora nuqta bo'lib qolmasin
    const papka = process.env.CHIQISH || out;
    await tp(A, 12.4, 12, -3.4, Math.PI / 2); await tp(B, 13.2, 12, -3.4, -Math.PI / 2);
    await kut(A, 900);
    await A.evaluate(() => __sevgi.coop.request('hug'));
    await B.locator('.coop-ask-btns [data-ok="1"]').click({ timeout: 6000 });
    await kut(A, 1500);
    R.harakat = await Promise.all([A, B].map((p) => p.evaluate(() => { const a = __sevgi.coop.action; return a && (a.name || a.act || a.k || Object.values(a).find((v) => v === 'hug')); })));
    assert.deepEqual(R.harakat, ['hug', 'hug'], 'ikkalasi quchoqlashmadi');
    const q = await joy(A), w = await joy(B);
    const c = [(q[0] + w[0]) / 2, 13.58, (q[2] + w[2]) / 2];
    for (const [n, d] of [['h1', [0.15, 0.05, 0.75]], ['h2', [0.15, 0.05, -0.75]], ['h3', [0.7, 0.2, 0.35]], ['h4', [-0.7, 0.2, 0.35]]]) {
      await A.evaluate(([a, b]) => { const f = ([x, y, z]) => ({ x, y, z }); __sevgi.homeLife.debugView(f(a), f(b)); }, [c.map((v, i) => v + d[i]), c]);
      await kut(A, 160);
      await A.screenshot({ path: `${papka}/${n}.jpg`, quality: 90 });
    }
  }
  R.xato = [...A.errors, ...B.errors]; R.xotira = gb().toFixed(1);
  console.log(QISM, JSON.stringify(R));
  assert.deepEqual(R.xato, []);
  console.log("O'TDI", QISM);
} finally { clearInterval(soqchi); clearTimeout(vaqt); await browser.close(); }
