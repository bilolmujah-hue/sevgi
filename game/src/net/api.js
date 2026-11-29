import { inTelegram, getInitData } from '../core/telegram.js';

// Backend (FastAPI) bilan aloqa. O'yinga kirish Telegram imzolagan initData bilan:
// server o'yin tokenini beradi. Telegram'dan tashqarida (oddiy brauzer) server bilan
// ishlab bo'lmaydi: avatar faqat shu qurilmada (localStorage) saqlanadi va bu ochiq aytiladi.

export const API_URL = import.meta.env.VITE_API_URL || 'https://sevgi-production.up.railway.app';
const LOCAL_AVATAR = 'sevgi.avatar';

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
  if (!inTelegram) {
    session = { offline: true, avatar: readLocal(), reason: 'telegram' };
    return session;
  }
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

function readLocal() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_AVATAR) || 'null');
  } catch {
    return null;
  }
}

function writeLocal(a) {
  try {
    localStorage.setItem(LOCAL_AVATAR, JSON.stringify(a));
  } catch {}
}
