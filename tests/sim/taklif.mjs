// Kvartirani to'r bo'ylab tekshiradi: devor ortidagi buyum yoki eshik taklif qilinmasin.
// Lokal server kerak: node game/scripts/local.mjs
import assert from 'node:assert/strict';
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
await setAvatar(42, AV_M);
const browser = await launch();
const vaqt = setTimeout(() => browser.close(), 110000);
try {
  const P = await mkPage(browser, { mobile: false, w: 1280, h: 720 });
  await P.goto(GAME + '?q=low&dev=42');
  await waitFor(P, () => window.__sevgi?.homeLife?.home && __sevgi.interiors.inside === 'home', 60000);
  await P.waitForTimeout(1500);
  const xato = await P.evaluate(() => {
    const s = __sevgi, I = s.interiors, home = I.ctxOf('home').home, o = I.toWorld('home', { x: 0, y: 0, z: 0 });
    const eshik = { 'door-apt': ['hall', null], 'door-bath': ['hall', 'bath'], 'door-bed': ['hall', 'bed'], 'door-balcony': ['living', 'balcony'] };
    const joy = { 'sw-living': 'living', 'sw-kitchen': 'kitchen', 'sw-bed': 'bed', 'sw-bath': 'hall', 'sw-hall': 'hall', fridge: 'kitchen', stove: 'kitchen', kettle: 'kitchen', tap1: 'kitchen', tap0: 'bath', shower: 'bath', 'mir-h': 'bath', 'mir-b': 'bed', ward: 'bed', 'cur-b': 'bed', 'cur-l': 'living', decor: 'living', sunset: 'balcony' };
    const xona = (i) => { const q = I.defOf('home').seats[i]; return home.roomAt(q.x, q.z); };
    const topildi = {}, bor = {};
    let nuqta = 0;
    for (let x = 4.5; x <= 19.7; x += 0.2) for (let z = -10.9; z <= 1.9; z += 0.2) {
      const men = home.roomAt(x, z);
      if (!men && x > 6) continue;
      if (!men && (z < -4.6 || z > -1.4)) continue;
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        nuqta++;
        s.player.state.position.set(o.x + x, o.y + home.ay, o.z + z);
        s.player.setYaw(yaw);
        for (const t of I.interactions()) {
          bor[t.id] = 1;
          let yomon = false;
          if (t.id.startsWith('seat')) yomon = xona(Number(t.id.slice(4))) !== men;
          else if (eshik[t.id]) yomon = !eshik[t.id].includes(men);
          else if (t.id in joy) yomon = joy[t.id] !== men;
          if (yomon) { const k = `${men || 'yolak'} → ${t.id}`; topildi[k] = (topildi[k] || 0) + 1; }
        }
      }
    }
    // orqada qolgan kvartira eshigi: dahlizda hammomga qarab turganda
    s.player.state.position.set(o.x + 7.5, o.y + home.ay, o.z - 2.6);
    s.player.setYaw(0);
    const dahliz = I.interactions().map((t) => t.id);
    return { nuqta, topildi, dahliz, yoq: [...Object.keys(eshik), ...Object.keys(joy)].filter((k) => !bor[k] && k !== 'stove') };
  });
  console.log(JSON.stringify(xato, null, 1));
  assert.deepEqual(xato.topildi, {}, "devor ortidagi buyum taklif qilindi");
  assert.deepEqual(xato.yoq, [], "kerakli taklif yo'qolib qoldi");
  assert.ok(!xato.dahliz.includes('door-apt'), 'hammomga qaraganda kvartira eshigi taklif qilindi');
  assert.ok(xato.dahliz.includes('door-bath'), 'hammom eshigi taklif qilinmadi');
  assert.deepEqual(P.errors, []);
} finally { clearTimeout(vaqt); await browser.close(); }
