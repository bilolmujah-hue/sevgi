// Telegram Mini App bilan ishlash. Telegram'dan tashqarida (oddiy brauzerda)
// hamma funksiya xavfsiz "hech narsa qilmaydi".

const tg = window.Telegram?.WebApp ?? null;

/** Telegram ichida ochilganmi (initData bor bo'lsa, haqiqatan bot orqali ochilgan) */
export const inTelegram = Boolean(tg && tg.initData);

const atLeast = (v) => Boolean(tg?.isVersionAtLeast?.(v));

function safeCall(fn) {
  try {
    fn();
  } catch (e) {
    console.warn('[telegram]', e);
  }
}

/** Mini App'ni o'yin uchun tayyorlaydi: to'liq ekran, swipe'larni o'chirish, ranglar */
export function initTelegram({ onViewportChange } = {}) {
  if (!inTelegram) return;

  safeCall(() => tg.ready());
  safeCall(() => tg.expand());

  if (atLeast('6.1')) {
    safeCall(() => tg.setHeaderColor('#0b1330'));
    safeCall(() => tg.setBackgroundColor('#0b1330'));
  }
  if (atLeast('7.10')) safeCall(() => tg.setBottomBarColor('#0b1330'));
  // Pastga surilganda Mini App yopilib qolmasin (o'yinda joystik bor)
  if (atLeast('7.7')) safeCall(() => tg.disableVerticalSwipes());
  if (atLeast('6.2')) safeCall(() => tg.enableClosingConfirmation());

  requestFullscreen();

  if (onViewportChange) {
    for (const ev of ['viewportChanged', 'fullscreenChanged', 'safeAreaChanged', 'contentSafeAreaChanged']) {
      safeCall(() => tg.onEvent(ev, onViewportChange));
    }
  }
}

/** Telegram 8.0+ da haqiqiy to'liq ekran. Eski versiyalarda expand() yetarli. */
export function requestFullscreen() {
  if (inTelegram) {
    if (atLeast('8.0') && !tg.isFullscreen) safeCall(() => tg.requestFullscreen());
    return;
  }
  {
    // Oddiy brauzer: foydalanuvchi bosgandagina ruxsat beriladi
    const el = document.documentElement;
    const fn = el.requestFullscreen || el.webkitRequestFullscreen;
    if (fn) Promise.resolve(fn.call(el)).catch(() => {});
  }
}

/** Telegram ilova faol emas (orqa fonga ketdi) bo'lganda chaqiriladi */
export function onActiveChange(cb) {
  if (inTelegram && atLeast('8.0')) {
    safeCall(() => tg.onEvent('activated', () => cb(true)));
    safeCall(() => tg.onEvent('deactivated', () => cb(false)));
  }
}

/** Mini App havolasidagi startapp parametri (t.me/<bot>/<app>?startapp=room_xxx) */
export function getStartParam() {
  return tg?.initDataUnsafe?.start_param || '';
}

const ROOM_RE = /^[A-Za-z0-9_-]{6,32}$/;

/**
 * Qaysi o'yin xonasiga kirish kerak. Manbalar (birinchi topilgani):
 *  1) Mini App start_param "room_<id>" (t.me havolasi orqali ochilganda)
 *  2) URL'dagi ?room=<id> (bot web_app tugmasi yoki messenjer shu oynada ochganda)
 *  3) hash'dagi tgWebAppStartParam=room_<id> (messenjer o'tkazgan ishga tushirish parametrlari)
 */
export function getRoomParam() {
  const sp = getStartParam();
  const fromStart = sp.startsWith('room_') ? sp.slice(5) : '';
  const fromQuery = new URLSearchParams(location.search).get('room') || '';
  let fromHash = '';
  try {
    const h = new URLSearchParams(location.hash.replace(/^#/, '')).get('tgWebAppStartParam') || '';
    fromHash = h.startsWith('room_') ? h.slice(5) : '';
  } catch {}
  return [fromStart, fromQuery, fromHash].find((r) => ROOM_RE.test(r)) || '';
}

/** Serverga yuboriladigan imzolangan initData (server uni tekshiradi) */
export function getInitData() {
  return tg?.initData ?? '';
}

export function telegramInfo() {
  if (!inTelegram) return 'brauzer (Telegram emas)';
  return `tg ${tg.version} ${tg.platform}${tg.isFullscreen ? ' fs' : ''}`;
}
