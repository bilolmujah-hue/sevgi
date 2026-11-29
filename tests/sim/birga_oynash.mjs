// Ishga tushirish: tests/dev_server.py (GAME_URL=http://localhost:5173/) + vite (VITE_API_URL=http://localhost:8765 VITE_DEV_LOGIN=1),
// keyin: node tests/sim/birga_oynash.mjs <skrinshot papkasi>  (playwright-core va tizimdagi Chrome kerak)
// 1-qadam simulyatsiyasi: "Birga o'ynash" — Telegram Desktop va mobil (Android) oqimi.
// Haqiqiy telegram-web-app.js, haqiqiy imzolangan initData (dev server BOT_TOKEN=123:DEV),
// messenjerdagi haqiqiy openGame() kodi (index.html'dan olinadi), o'yinning haqiqiy kirish yo'li.
import { chromium } from 'playwright-core';
import crypto from 'node:crypto';
import fs from 'node:fs';

const API = 'http://localhost:8765';
const j = async (path, opts = {}) => (await fetch(API + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } })).json();
const out = process.argv[2] || '.';

function initData(id, name) {
  const fields = { user: JSON.stringify({ id, first_name: name }), auth_date: String(Math.floor(Date.now() / 1000)) };
  const dcs = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const sk = crypto.createHmac('sha256', 'WebAppData').update('123:DEV').digest();
  const hash = crypto.createHmac('sha256', sk).update(dcs).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const fnSrc = html.slice(html.indexOf('function telegramLaunchHash'), html.indexOf('async function inviteToGame'));
const MSGR = `<!doctype html><meta charset="utf-8"><script src="https://telegram.org/js/telegram-web-app.js"></script>
<body>messenjer<script>window.toast=(t)=>{window.__toasts=(window.__toasts||[]).concat(t)};${fnSrc}</script>`;

const AV = (g) => ({ gender: g, skin: 2, hairStyle: g === 'm' ? 3 : 8, hairColor: 1, faceWidth: 0, faceLength: 0, height: 0, shoulders: 0, weight: 0, beard: 0, top: g === 'm' ? 4 : 13, bottomType: g === 'm' ? 'shim' : 'yubka', bottom: 1, shoes: 1, glasses: 0, watch: 0, bag: 0, doppi: 0, romol: 0 });
async function setAvatar(id, av) { const { token } = await j('/api/game/dev/login', { method: 'POST', body: JSON.stringify({ chat_id: id }) }); await fetch(API + '/api/game/avatar', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ avatar: av }) }); }
await setAvatar(42, AV('m'));
await setAvatar(43, AV('f'));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const results = [];

async function mkCtx(platform) {
  const mobile = platform === 'android';
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile Telegram-Android/11.0' } : { viewport: { width: 1280, height: 720 } });
  // Telegram ilovasining JS ko'prigi (Desktop va Android'da shu nom bilan; sahifa almashsa ham qoladi)
  await ctx.addInitScript(() => {
    window.TelegramWebviewProxy = { postEvent: (t, d) => { const k = '__tgEvents'; const a = JSON.parse(sessionStorage.getItem(k) || '[]'); a.push([t, d]); sessionStorage.setItem(k, JSON.stringify(a)); } };
  });
  await ctx.route('https://messenger.test/**', (r) => r.fulfill({ contentType: 'text/html', body: MSGR }));
  return ctx;
}

for (const platform of ['tdesktop', 'android']) {
  const mt = (await j('/api/dev/messenger_token?chat_id=42')).token;
  await new Promise((r) => setTimeout(r, 10500)); // taklif limiti (10 s)
  const inv = await j('/api/game/invite', { method: 'POST', headers: { Authorization: 'Bearer ' + mt }, body: JSON.stringify({ to_chat_id: 43 }) });
  const bot = (await j('/api/dev/bot_log')).filter((m) => m.buttons.some((row) => row.some((b) => b.web_app?.includes(inv.room_id))));
  const res = { platform, room: inv.room_id, link: inv.link, web_url: inv.web_url, botTo: bot.map((m) => m.to), botButtons: bot.map((m) => m.buttons.flat().map((b) => (b.web_app ? 'web_app' : 'url')).join('+')) };

  // A) Taklif qiluvchi (Ali): messenjer Telegram ichida ochilgan → "Birga o'ynash" → openGame()
  const ctxA = await mkCtx(platform);
  const A = await ctxA.newPage();
  A.on('pageerror', (e) => console.log('A! ', e.message));
  const tgHash = (id, name) => `tgWebAppData=${encodeURIComponent(initData(id, name))}&tgWebAppVersion=8.0&tgWebAppPlatform=${platform}`;
  await A.goto(`https://messenger.test/#${tgHash(42, 'Ali')}`);
  const how = await A.evaluate((d) => openGame(d), inv);
  await A.waitForURL((u) => u.href.startsWith('http://localhost:5173/'), { timeout: 15000 });

  await A.waitForFunction(() => window.__sevgi?.coop?.room, null, { timeout: 60000 });
  res.inviter = await A.evaluate(() => ({ url: location.pathname + location.search, offline: window.__sevgi.session.offline, chat: window.__sevgi.session.chatId, role: window.__sevgi.coop.room.role, status: window.__sevgi.coop.room.status, platform: Telegram.WebApp.platform, events: JSON.parse(sessionStorage.getItem('__tgEvents') || '[]').map((e) => e[0]).filter((v, i, a) => a.indexOf(v) === i) }));
  res.inviter.how = how;

  // B) Taklif qilingan (Malika): botdagi "🎮 O'yinga kirish" web_app tugmasi → Telegram o'yin URL'ini initData bilan ochadi
  const ctxB = await mkCtx(platform);
  const B = await ctxB.newPage();
  await B.goto(`${inv.web_url}#${tgHash(43, 'Malika')}`);
  await B.waitForFunction(() => window.__sevgi?.coop?.room, null, { timeout: 60000 });
  res.invitee = await B.evaluate(() => ({ offline: window.__sevgi.session.offline, chat: window.__sevgi.session.chatId, role: window.__sevgi.coop.room.role, status: window.__sevgi.coop.room.status }));
  await A.waitForFunction(() => window.__sevgi.coop.partnerOnline, null, { timeout: 20000 });
  res.inviterSeesPartner = await A.evaluate(() => window.__sevgi.coop.partnerOnline);

  // C) t.me havola mavjud bo'lsa (BotFather sozlangan): messenjer Telegram'ga web_app_open_tg_link yuboradi
  const C = await ctxA.newPage();
  await C.goto(`https://messenger.test/#${tgHash(42, 'Ali')}`);
  res.tmeHow = await C.evaluate(() => openGame({ link: 'https://t.me/test_bot/shahar?startapp=room_abcdefgh', web_url: 'http://x/?room=abcdefgh', room_id: 'abcdefgh' }));
  res.tmeEvent = await C.evaluate(() => JSON.parse(sessionStorage.getItem('__tgEvents') || '[]').find((e) => e[0] === 'web_app_open_tg_link')?.[1] || null);
  await A.screenshot({ path: `${out}/flow1-${platform}-ali.png` });
  results.push(res);
  await ctxA.close();
  await ctxB.close();
}
console.log(JSON.stringify(results, null, 1));
await browser.close();
