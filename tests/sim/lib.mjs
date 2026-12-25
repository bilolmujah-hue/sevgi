import { chromium } from 'playwright-core';

export const API = 'http://localhost:8765';
export const GAME = process.env.GAME || 'http://localhost:5173/';

export async function launch() {
  return chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', ...(process.env.RTX ? ['--force_high_performance_gpu'] : [])] });
}

export async function mkPage(browser, { mobile = true, w = 390, h = 844 } = {}) {
  const ctx = await browser.newContext(
    mobile
      ? { viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' }
      : { viewport: { width: w, height: h } },
  );
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  return page;
}

export async function waitFor(page, fn, timeout = 40000, arg) {
  try {
    await page.waitForFunction(fn, arg, { timeout });
  } catch (e) {
    console.log('KUTISH XATOSI. Konsol:\n' + page.errors.join('\n'));
    throw e;
  }
}

export const j = async (path, opts = {}) => (await fetch(API + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } })).json();

/** Avatar saqlab qo'yish (yaratish ekrani chiqmasin) */
export async function setAvatar(id, av) {
  const { token } = await j('/api/game/dev/login', { method: 'POST', body: JSON.stringify({ chat_id: id }) });
  const r = await fetch(API + '/api/game/avatar', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ avatar: av }) });
  return { status: r.status, token };
}

export const AV_M = { gender: 'm', skin: 3, hairStyle: 3, hairColor: 1, faceWidth: 0, faceLength: 0, height: 3, shoulders: 2, weight: 0, beard: 2, top: 4, bottomType: 'shim', bottom: 1, shoes: 1, glasses: 0, watch: 1, bag: 0, doppi: 0, romol: 0 };
export const AV_F = { gender: 'f', skin: 2, hairStyle: 8, hairColor: 9, faceWidth: 0, faceLength: 0, height: -2, shoulders: 0, weight: 0, beard: 0, top: 13, bottomType: 'yubka', bottom: 9, shoes: 0, glasses: 0, watch: 1, bag: 3, doppi: 0, romol: 0 };
