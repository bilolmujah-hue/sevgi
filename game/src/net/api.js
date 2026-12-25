import { inTelegram, getInitData, getRoomParam } from '../core/telegram.js';
import { askLogin } from '../ui/kirish.js';

// Backend (FastAPI) bilan aloqa. O'yinga kirish Telegram imzolagan initData bilan:
// server o'yin tokenini beradi. Oddiy brauzerda: taklif havolasi (?room=) + xona paroli + ism.
// Token faqat shu xonaga tegishli, 24 soat amal qiladi va qurilmada saqlanadi (qayta ochganda parol
// so'ralmaydi). Xonasiz brauzer: yakka o'yin, avatar faqat shu qurilmada saqlanadi.

export const API_URL = import.meta.env.VITE_API_URL || 'https://sevgi-production.up.railway.app';
const LOCAL_AVATAR = 'sevgi.avatar';
const LOCAL_KIRISH = 'sevgi.kirish'; // {room, token} — parol saqlanmaydi

let session = null; // { token, chatId, ism, avatar, offline }

async function request(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(API_URL + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { ok: res.ok, status: res.status, data };
}

/** O'yinga kirish. Qaytaradi: { offline, avatar, ism, error? } */
export async function startSession() {
  // Faqat lokal sinov yig'masida (VITE_DEV_LOGIN): ?dev=<chat_id> bilan dev serverga kirish.
  // Prod yig'masida bu blok butunlay olib tashlanadi (import.meta.env doimiy).
  if (import.meta.env.VITE_DEV_LOGIN) {
    const dev = new URLSearchParams(location.search).get('dev');
    if (dev) {
      const r = await request('/api/game/dev/login', { method: 'POST', body: { chat_id: Number(dev) } });
      session = { offline: false, token: r.data.token, chatId: r.data.chat_id, ism: r.data.ism, avatar: r.data.avatar };
      return session;
    }
  }
  if (!inTelegram) return (session = await browserSession());
  try {
    const r = await request('/api/game/session', { method: 'POST', body: { init_data: getInitData() } });
    if (!r.ok) {
      session = { offline: true, avatar: readLocal(), reason: 'auth', error: r.data?.detail || `Xato ${r.status}` };
      return session;
    }
    session = { offline: false, token: r.data.token, chatId: r.data.chat_id, ism: r.data.ism, avatar: r.data.avatar };
    return session;
  } catch (e) {
    session = { offline: true, avatar: readLocal(), reason: 'network', error: "Server bilan aloqa yo'q" };
    return session;
  }
}

const NET = "Server bilan aloqa yo'q. Qaytadan urinib ko'ring";
const post = async (path, body) => {
  try {
    return await request(path, { method: 'POST', body });
  } catch {
    return { ok: false, status: 0, data: { detail: NET } };
  }
};

async function browserSession() {
  const room = getRoomParam();
  const solo = (extra = {}) => ({ offline: true, avatar: readLocal(), reason: 'telegram', ...extra });
  const saved = readJson(LOCAL_KIRISH);
  let note = '';
  if (saved?.token && (!room || saved.room === room)) {
    let r = null;
    try {
      r = await request('/api/game/me', { token: saved.token });
    } catch {}
    if (r?.ok) return { offline: false, token: saved.token, chatId: r.data.chat_id, ism: r.data.ism, avatar: r.data.avatar, room: saved.room };
    if (r?.status === 401) {
      forgetRoom();
      note = "Seans tugagan yoki bekor qilingan. Qaytadan kiring";
      if (!room) return solo({ reason: 'xona', error: "Xona muddati tugagan. Yangi taklif kerak" });
    } else if (!room) return solo({ reason: 'network', error: "Server bilan aloqa yo'q" });
  }
  if (!room) return solo();
  const d = await askLogin(
    {
      async parol(parol) {
        const r = await post('/api/game/parol/kirish', { room_id: room, parol });
        return r.ok ? { ok: true, ...r.data } : { error: r.data?.detail || `Xato ${r.status}` };
      },
      async ism(ticket, kim) {
        const r = await post('/api/game/parol/ism', { ticket, kim });
        return r.ok ? { ok: true, data: r.data } : { error: r.data?.detail || `Xato ${r.status}`, band: r.status === 409, qayta: r.status === 403 };
      },
    },
    note,
  );
  if (!d) return solo();
  try {
    localStorage.setItem(LOCAL_KIRISH, JSON.stringify({ room: d.room_id, token: d.token }));
  } catch {}
  return { offline: false, token: d.token, chatId: d.chat_id, ism: d.ism, avatar: d.avatar, room: d.room_id };
}

/** Saqlangan xona tokenini o'chirish (xona yopildi yoki "Bu men emas" bosildi) */
export function forgetRoom() {
  try {
    localStorage.removeItem(LOCAL_KIRISH);
  } catch {}
}

/** Token hali yaroqlimi: true | false | null (aloqa yo'q, noma'lum) */
export async function sessionAlive() {
  try {
    const r = await request('/api/game/me', { token: session.token });
    return r.ok ? true : r.status === 401 ? false : null;
  } catch {
    return null;
  }
}

export const getSession = () => session;

/** Avatarni saqlash. Qaytaradi: { ok } | { conflict, message } | { error } */
export async function saveAvatar(avatar) {
  if (!session || session.offline) {
    writeLocal(avatar);
    session && (session.avatar = avatar);
    return { ok: true, local: true };
  }
  try {
    const r = await request('/api/game/avatar', { method: 'PUT', body: { avatar }, token: session.token });
    if (r.ok) {
      session.avatar = r.data.avatar;
      writeLocal(r.data.avatar);
      return { ok: true };
    }
    if (r.status === 409) return { conflict: true, message: r.data?.detail };
    return { error: r.data?.detail || `Xato ${r.status}` };
  } catch {
    return { error: "Server bilan aloqa yo'q. Qaytadan urinib ko'ring" };
  }
}

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}
const readLocal = () => readJson(LOCAL_AVATAR);

function writeLocal(a) {
  try {
    localStorage.setItem(LOCAL_AVATAR, JSON.stringify(a));
  } catch {}
}
