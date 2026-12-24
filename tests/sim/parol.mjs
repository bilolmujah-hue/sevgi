// Brauzerda birga o'ynash, oxirigacha: taklif → parol → "Siz kimsiz?" → uchrashuv → birga yurish → uyga qaytish →
// parolsiz qayta ochish → "Bu men emas". Ikki alohida brauzer konteksti, "Past" rejim.
//   node tests/sim/parol.mjs <skrinshot papkasi>     (dev_server.py va VITE_API_URL bilan vite kerak)
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch, mkPage, waitFor, setAvatar, j, AV_M, AV_F, GAME } from './lib.mjs';

const out = process.argv[2] || '.';
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (t) => console.log('✓', t);
await setAvatar(42, { ...AV_M, bag: 0 });
await setAvatar(43, { ...AV_F, bag: 0 });
const mt = (await j('/api/dev/messenger_token?chat_id=42')).token;
let inv;
for (let i = 0; i < 6 && !inv?.room_id; i++) {
  inv = await j('/api/game/invite', { method: 'POST', headers: { Authorization: 'Bearer ' + mt }, body: JSON.stringify({ to_chat_id: 43 }) });
  if (!inv.room_id) await wait(2500);
}
const bot = (await j('/api/dev/bot_log')).filter((m) => m.text.includes(inv.parol));
assert.deepEqual(bot.map((m) => m.to).sort(), [42, 43]);
assert.ok(bot.every((m) => m.buttons[0][0].url && !m.buttons[0][0].web_app));
ok('bot ikkalasiga bir xil parol va oddiy havola yubordi');

const url = `${GAME}?room=${inv.room_id}&q=low&stop&pedsNear=0&pedsFar=0`;
const browser = await launch();
const T0 = Date.now();
try {
  const A = await mkPage(browser, { mobile: false, w: 960, h: 600 });
  const B = await mkPage(browser, { mobile: true });
  const nom = (p, ism) => p.locator('.kirish-name', { hasText: new RegExp(`^${ism}`) }); // "Malika" ichida "ali" bor
  const login = async (p, ism, shot) => {
    await p.goto(url);
    await p.waitForSelector('#kirish-parol');
    if (shot) {
      await p.screenshot({ path: `${out}/1-parol.png` });
      await p.fill('#kirish-parol', 'XXXXXXXX');
      await p.click('.kirish button[type=submit]');
      await waitFor(p, () => /noto'g'ri/.test(document.querySelector('.kirish-msg').textContent), 10000);
      ok("noto'g'ri parol rad etildi");
    }
    await p.fill('#kirish-parol', inv.parol.toLowerCase());
    await p.click('.kirish button[type=submit]');
    await p.waitForSelector('.kirish-name');
    if (shot) await p.screenshot({ path: `${out}/2-ism.png` });
    else assert.ok(await nom(p, 'Ali').isDisabled(), 'band ism tanlanmaydi');
    await nom(p, ism).click();
    await waitFor(p, () => window.__sevgi?.coop?.roomId && window.__sevgi.interiors.inside === 'home' && document.getElementById('loading') === null, 60000);
  };
  await login(A, 'Ali', true);
  ok(`Ali kirdi, kutmoqda (${((Date.now() - T0) / 1000).toFixed(0)} s)`);
  const pos = (p) => p.evaluate(() => { const q = window.__sevgi.player.state.position; return [q.x, q.y, q.z]; });
  const p0 = await pos(A);
  await A.keyboard.down('KeyS'); await wait(1200); await A.keyboard.up('KeyS');
  const p1 = await pos(A);
  assert.ok(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 0.3, 'kutayotgan odam yura olmadi');
  ok('kutayotib uyda yurdi');
  await login(B, 'Malika');
  ok('Malika kirdi (Ali ismi band edi)');
  for (const p of [A, B]) await waitFor(p, () => window.__sevgi.coop.partnerOnline && window.__sevgi.coop.partner.character.root.visible, 30000);
  const homes = await Promise.all([A, B].map((p) => p.evaluate(() => window.__sevgi.homeLife.home?.id)));
  assert.ok(homes[0] && homes[0] === homes[1], `uylar: ${homes}`);
  ok('ikkalasi bitta uyda, bir-birini ko\'radi');
  await wait(800);
  await A.screenshot({ path: `${out}/3-uy-ali.png` });
  await B.screenshot({ path: `${out}/3-uy-malika.png` });

  // birga ko'chaga
  const kocha = { x: 57, y: 0.2, z: 16.5 };
  await Promise.all([A, B].map((p) => p.evaluate(() => window.__sevgi.interiors.exit())));
  for (const p of [A, B]) await waitFor(p, () => !window.__sevgi.interiors.inside, 10000);
  await Promise.all([A, B].map((p, i) => p.evaluate(([k, i]) => { const s = window.__sevgi; s.player.teleport({ x: k.x, y: k.y, z: k.z + i * 0.8 }); s.player.setYaw(-Math.PI / 2); }, [kocha, i])));
  await wait(1500);
  await A.evaluate(() => window.__sevgi.coop.request('hold'));
  await wait(700);
  const yes = B.locator('.coop-ask:not([hidden]) .btn.primary');
  await yes.click({ timeout: 8000 });
  await waitFor(A, () => window.__sevgi.coop.action?.name === 'hold', 8000);
  const w0 = await pos(B);
  await A.keyboard.down('KeyW'); await wait(2500);
  await A.screenshot({ path: `${out}/4-birga-yurish.png` });
  await A.keyboard.up('KeyW');
  const w1 = await pos(B), a1 = await pos(A);
  assert.ok(Math.hypot(w1[0] - w0[0], w1[2] - w0[2]) > 1, 'Malika birga yurmadi');
  assert.ok(Math.hypot(w1[0] - a1[0], w1[2] - a1[2]) < 2.5, 'ular uzoqlashib ketdi');
  ok("qo'l ushlashib birga yurdi");
  await A.evaluate(() => window.__sevgi.coop.stop());
  await Promise.all([A, B].map((p) => p.evaluate(() => window.__sevgi.homeLife.spawn(window.__sevgi.coop.room.role))));
  for (const p of [A, B]) await waitFor(p, () => window.__sevgi.interiors.inside === 'home', 15000);
  ok('uyga qaytdi');

  // parolsiz qayta ochish
  await B.reload();
  await waitFor(B, () => window.__sevgi?.coop?.partnerOnline, 60000);
  assert.equal(await B.locator('.kirish').count(), 0);
  ok('Malika parolsiz qayta ulandi');

  // "Bu men emas"
  const msg = (await j('/api/dev/bot_log')).filter((m) => m.to === 43 && m.text.includes("Siz o'yinga kirdingiz")).at(-1);
  const sid = msg.buttons[0][0].callback.split(':')[1];
  assert.equal((await j('/api/dev/men_emas', { method: 'POST', body: JSON.stringify({ chat_id: 43, sid }) })).ok, true);
  await B.waitForSelector('#kirish-parol', { timeout: 20000 });
  await waitFor(A, () => !window.__sevgi.coop.partnerOnline, 8000);
  ok('"Bu men emas": Malika chiqarildi, parol sahifasi qaytdi, Ali xonada qoldi');
  const xato = [...A.errors.filter((e) => !/403|401|409/.test(e)), ...B.errors.filter((e) => !/403|401|409|WebSocket/.test(e))];
  assert.equal(xato.length, 0, `konsol xatolari: ${xato.map((e) => String(e).slice(0, 700)).join('\n')}`);
  ok('konsolda xato yo\'q');
} finally {
  await browser.close();
}
console.log(`TUGADI ${((Date.now() - T0) / 1000).toFixed(0)} s`);
