import { audio, noiseBuffer } from './index.js';
import { roomAt } from '../home/shell.js';
import { KINDS } from '../home/catalog.js';

// Harakat tovushlari: qadam (sirtga qarab), eshik, lift, muzlatgich va shkaf. Hammasi sintez.
// Har tovush joyiga qarab chap/o'ngdan va uzoqlikka qarab past eshitiladi, so'ng xonaning o'z aks-sadosidan
// o'tadi: zinapoya va savdo markazi jaranglaydi, yotoqxona bo'g'iq, ko'cha deyarli quruq.

let T = null; // {ctx, kir, sado, buf}
const r = Math.random;

/** Sirtlar: past zarba (Hz, kuch, so'nish), uchi (shovqin chastotalari), shag'al, uzunlik */
const SIRT = {
  parket: { past: [[96, 0.75, 34], [168, 0.5, 42], [262, 0.24, 60]], lo: 240, hi: 1900, sh: 0.34, so: 75, don: 0, kuch: 0.9 },
  kafel: { past: [[128, 0.42, 55], [420, 0.12, 90]], lo: 1100, hi: 5200, sh: 0.62, so: 120, don: 0, kuch: 0.75 },
  yolak: { past: [[84, 0.5, 52]], lo: 500, hi: 3400, sh: 0.5, so: 62, don: 0.5, kuch: 0.8 },
  asfalt: { past: [[74, 0.5, 56]], lo: 380, hi: 2300, sh: 0.42, so: 50, don: 0.75, kuch: 0.75 },
  gilam: { past: [[70, 0.6, 48]], lo: 90, hi: 620, sh: 0.5, so: 46, don: 0, kuch: 0.6 },
};
function qadamBuf(ctx, s) {
  const sr = ctx.sampleRate, n = Math.floor(sr * 0.26), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  const uchi = 0.055 + r() * 0.025; // tovondan keyin oyoq uchi tegadi
  const f = s.past.map(([h, k, q]) => [h * (0.93 + r() * 0.14), k * (0.85 + r() * 0.3), q]);
  const a1 = 1 - Math.exp((-2 * Math.PI * s.hi) / sr), a2 = 1 - Math.exp((-2 * Math.PI * s.lo) / sr);
  let p1 = 0, p2 = 0, don = 0, eng = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = t - uchi;
    if (s.don && r() < 0.012 * s.don) don = 0.6 + r();
    don *= 0.985;
    const og = Math.exp(-t * s.so) + (u > 0 ? 0.55 * Math.exp(-u * s.so * 1.15) : 0) + don * s.don * 0.35 * Math.exp(-t * 16);
    p1 += a1 * (r() * 2 - 1 - p1);
    p2 += a2 * (p1 - p2);
    let v = (p1 - p2) * og * s.sh * 2.6;
    for (const [h, k, q] of f) v += Math.sin(2 * Math.PI * h * t) * k * Math.exp(-t * q) + (u > 0 ? Math.sin(2 * Math.PI * h * 1.18 * u) * k * 0.4 * Math.exp(-u * q) : 0);
    d[i] = v * Math.min(1, t * 900) * Math.min(1, (n - i) / 400);
    eng = Math.max(eng, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] *= 0.8 / eng;
  return b;
}

/** Xona aks-sadosi: davomiylik (s), yorqinlik (0..1), ulush */
const XONA = {
  kocha: [0.22, 0.35, 0.05], uy: [0.42, 0.45, 0.2], hammom: [0.95, 0.95, 0.42], zina: [1.9, 0.8, 0.5], lift: [0.28, 0.9, 0.34],
  market: [1.0, 0.6, 0.26], mall: [2.3, 0.7, 0.45], office: [1.7, 0.75, 0.42], cafe: [0.55, 0.45, 0.2],
};
function sadoBuf(ctx, [sek, yor]) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sek), b = ctx.createBuffer(2, n, sr);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k);
    let p = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = 0.06 + yor * 0.7 * (1 - t); // yuqori tovushlar tezroq so'nadi
      p += a * (r() * 2 - 1 - p);
      d[i] = i < sr * 0.006 ? 0 : p * Math.pow(10, -3 * t) * (1 - t);
    }
    for (let q = 0; q < 7; q++) d[Math.min(n - 1, Math.floor(sr * (0.008 + r() * 0.045 * Math.min(1, sek))))] += (r() < 0.5 ? -1 : 1) * 0.5 * (1 - q / 9);
  }
  return b;
}
audio.onReady((ctx) => {
  const kir = ctx.createGain(), sado = {};
  kir.connect(audio.bus('sfx'));
  const buf = Object.fromEntries(Object.entries(SIRT).map(([k, s]) => [k, Array.from({ length: 6 }, () => qadamBuf(ctx, s))]));
  T = { ctx, kir, sado, buf, xona: null };
});
/** Aks-sado xonaga silliq almashadi; konvolver faqat birinchi kerak bo'lganda yaratiladi */
function xonaQoy(nom) {
  if (!T || T.xona === nom) return;
  T.xona = nom;
  if (!T.sado[nom]) {
    const c = T.ctx.createConvolver(), g = T.ctx.createGain();
    c.buffer = sadoBuf(T.ctx, XONA[nom]);
    g.gain.value = 0;
    c.connect(g).connect(audio.bus('sfx'));
    T.sado[nom] = { c, g, ul: false };
  }
  for (const [k, s] of Object.entries(T.sado)) {
    if (k === nom && !s.ul) { T.kir.connect(s.c); s.ul = true; }
    s.g.gain.setTargetAtTime(k === nom ? XONA[k][2] : 0, T.ctx.currentTime, 0.18);
    if (k !== nom && s.ul) { T.kir.disconnect(s.c); s.ul = false; } // eski xona hisoblanmaydi, dumi eshitilib bo'ladi
  }
}

const quloq = { x: 0, y: 0, z: 0, ox: 1, oz: 0 };
/** Joyga qarab: {node} — unga ulanadi. p yo'q bo'lsa — tinglovchining o'zida */
function chiqish(kuch, p) {
  const g = T.ctx.createGain(), pan = T.ctx.createStereoPanner?.();
  let k = kuch, q = 0;
  if (p) {
    const dx = p.x - quloq.x, dy = p.y - quloq.y, dz = p.z - quloq.z, d = Math.hypot(dx, dy, dz);
    if (d > 26) return null;
    k *= 1 / (1 + Math.max(0, d - 2) * 0.32) * (1 - d / 26);
    q = Math.max(-0.75, Math.min(0.75, ((dx * quloq.ox + dz * quloq.oz) / Math.max(1.2, d)) * 0.8));
  }
  g.gain.value = k;
  if (pan) { pan.pan.value = q; g.connect(pan).connect(T.kir); } else g.connect(T.kir);
  return g;
}
const yangra = () => T && T.ctx.state === 'running';
function shovqin(out, { t = 0, dur, f0, f1 = f0, q = 1, tur = 'bandpass', kuch = 1, kir = 0.01, chiq = null }) {
  const { ctx } = T, at = ctx.currentTime + t, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuffer(); s.loop = true;
  f.type = tur; f.Q.value = q;
  f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(kuch, at + kir);
  g.gain.setValueAtTime(kuch, at + Math.max(kir, dur - (chiq ?? dur * 0.6))); g.gain.exponentialRampToValueAtTime(0.0004, at + dur);
  s.connect(f).connect(g).connect(out);
  s.start(at, r()); s.stop(at + dur + 0.02);
}
function ton(out, { t = 0, dur, f0, f1 = f0, kuch = 1, tur = 'sine', kir = 0.003 }) {
  const { ctx } = T, at = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tur;
  o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(kuch, at + kir); g.gain.exponentialRampToValueAtTime(0.0004, at + dur);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + dur + 0.02);
}
const chiq = (o, t, k = 1, f = 2600) => { shovqin(o, { t, dur: 0.03, f0: f, q: 1.4, kuch: 0.5 * k, kir: 0.001 }); ton(o, { t, dur: 0.04, f0: f * 0.42, f1: f * 0.3, kuch: 0.16 * k }); };
const gup = (o, t, k = 1) => { ton(o, { t, dur: 0.16, f0: 118, f1: 58, kuch: 0.75 * k }); shovqin(o, { t, dur: 0.09, f0: 520, f1: 180, q: 0.7, tur: 'lowpass', kuch: 0.6 * k, kir: 0.002 }); };

const TOVUSH = {
  kalit(o) { for (const t of [0, 0.07, 0.13]) ton(o, { t, dur: 0.09, f0: 3400 + r() * 1700, kuch: 0.05 }); chiq(o, 0.2, 0.8, 1900); chiq(o, 0.36, 1, 1500); },
  ochil(o) { // tutqich, oshiq-moshiq g'ichirlashi
    chiq(o, 0, 0.9, 1700);
    ton(o, { t: 0.09, dur: 0.34, f0: 310 + r() * 60, f1: 470 + r() * 90, kuch: 0.028, tur: 'sawtooth', kir: 0.08 });
    shovqin(o, { t: 0.05, dur: 0.42, f0: 420, f1: 760, q: 0.8, kuch: 0.09, kir: 0.12 });
  },
  yopil(o) { shovqin(o, { dur: 0.36, f0: 700, f1: 300, q: 0.7, kuch: 0.09, kir: 0.12, chiq: 0.1 }); gup(o, 0.4, 0.8); chiq(o, 0.43, 0.9, 1500); },
  sur(o) { shovqin(o, { dur: 0.52, f0: 260, f1: 420, q: 1.1, kuch: 0.3, kir: 0.08, chiq: 0.16 }); shovqin(o, { dur: 0.5, f0: 2100, f1: 2700, q: 2, kuch: 0.035, kir: 0.1, chiq: 0.15 }); gup(o, 0.48, 0.38); },
  muzOch(o) { ton(o, { dur: 0.07, f0: 190, f1: 75, kuch: 0.5 }); shovqin(o, { dur: 0.16, f0: 900, f1: 350, q: 0.8, kuch: 0.3 }); for (let i = 0; i < 4; i++) ton(o, { t: 0.14 + i * 0.05 + r() * 0.03, dur: 0.12, f0: 2300 + r() * 2200, kuch: 0.022 }); },
  muzYop(o) { shovqin(o, { dur: 0.2, f0: 380, f1: 700, q: 0.8, kuch: 0.1, kir: 0.1, chiq: 0.08 }); gup(o, 0.2, 0.55); },
  tugma(o) { chiq(o, 0, 0.7, 3100); ton(o, { t: 0.02, dur: 0.09, f0: 1320, kuch: 0.07 }); },
  ding(o) { for (const [t, f] of [[0, 1046], [0.24, 784]]) for (const [m, k] of [[1, 0.2], [2.01, 0.06], [3.02, 0.03]]) ton(o, { t, dur: 1.1 / m, f0: f * m, kuch: k }); },
  liftEshik(o) { shovqin(o, { dur: 0.68, f0: 190, f1: 260, q: 1.3, kuch: 0.42, kir: 0.09, chiq: 0.15 }); ton(o, { dur: 0.66, f0: 92, f1: 118, kuch: 0.09, tur: 'triangle', kir: 0.1 }); chiq(o, 0.66, 0.7, 1300); },
  qongiroq(o) { for (const t of [0, 0.11, 0.2]) for (const f of [2093, 3136, 4710]) ton(o, { t, dur: 0.7, f0: f * (1 + r() * 0.004), kuch: 0.035 }); },
  shishaEshik(o) { shovqin(o, { dur: 0.6, f0: 500, f1: 1100, q: 0.6, kuch: 0.16, kir: 0.2, chiq: 0.3 }); gup(o, 0.58, 0.3); },
};
let oxirgi = null;
/** Tovush chalish: nom, kuch, dunyo nuqtasi {x, y, z} */
export function chal(nom, kuch = 1, p = null) {
  if (!yangra()) return;
  oxirgi = nom;
  const o = chiqish(kuch, p);
  if (o) TOVUSH[nom](o);
}
/** Lift yurishidagi g'uvillash (faqat kabinada): v = 0..1 */
let motor = null;
export function liftMotor(v) {
  if (!yangra()) return;
  if (!motor) {
    if (v < 0.01) return;
    const { ctx } = T, g = ctx.createGain(), f = ctx.createBiquadFilter(), s = ctx.createBufferSource(), o = ctx.createOscillator(), og = ctx.createGain();
    g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 170;
    s.buffer = noiseBuffer(); s.loop = true; o.type = 'triangle'; o.frequency.value = 58; og.gain.value = 0.22;
    s.connect(f).connect(g); o.connect(og).connect(g); g.connect(T.kir);
    s.start(); o.start();
    motor = { g, o };
  }
  motor.g.gain.setTargetAtTime(v * 0.34, T.ctx.currentTime, 0.12);
  motor.o.frequency.setTargetAtTime(44 + v * 24, T.ctx.currentTime, 0.15);
}

function qadam(sirt, tez, p, kuch) {
  if (!yangra()) return;
  const s = T.ctx.createBufferSource(), l = T.buf[sirt], yug = Math.min(1, Math.max(0, (tez - 1.2) / 3.4));
  s.buffer = l[Math.floor(r() * l.length)];
  s.playbackRate.value = 0.92 + r() * 0.14 + yug * 0.08;
  const o = chiqish(SIRT[sirt].kuch * (0.42 + 0.4 * yug) * (0.82 + r() * 0.3) * kuch, p);
  if (o) { s.connect(o); s.start(); }
}

const holat = new WeakMap();
let hisob = 0;
/** Oyoq yerga tekkan payt suyak balandligidan topiladi: animatsiya bilan har doim mos */
function yurish(ch, dt, sirtOl, kuch) {
  const root = ch?.root, al = ch?.alive;
  if (!root?.visible || !al || dt <= 0) return;
  let h = holat.get(ch);
  if (!h) holat.set(ch, (h = { x: root.position.x, z: root.position.z, v: 0, kut: 0, o: ['LeftFoot', 'RightFoot'].map((n) => ({ n, past: 9, baland: -9, yuq: false })) }));
  const d = Math.hypot(root.position.x - h.x, root.position.z - h.z);
  h.x = root.position.x; h.z = root.position.z;
  h.v += ((d > 1 ? 0 : d / dt) - h.v) * Math.min(1, dt * 9);
  h.kut -= dt;
  for (const o of h.o) {
    if (!al.b(o.n)) return;
    const y = al.pos(o.n).y - root.position.y, sus = dt * 0.05;
    o.past = Math.min(y, o.past + sus); o.baland = Math.max(y, o.baland - sus);
    const s = o.baland - o.past;
    if (h.v < 0.35 || s < 0.035) { o.yuq = false; continue; }
    const q = (y - o.past) / s;
    if (q > 0.55) o.yuq = true;
    else if (o.yuq && q < 0.2) {
      o.yuq = false;
      if (h.kut <= 0) { h.kut = 0.16; hisob++; qadam(sirtOl(root.position), h.v, root.position, kuch); }
    }
  }
}

/** Uydagi gilam ustidami */
function gilamda(home, x, z) {
  if (Math.abs(x - 8.6) < 1.65 && Math.abs(z + 8.9) < 1.1) return true;
  for (const it of home?.furniture?.list || []) {
    if (!it.kind.startsWith('rug')) continue;
    const [w, d] = KINDS[it.kind].size, a = Math.round(it.r / 2) % 2 ? [d, w] : [w, d];
    if (Math.abs(x - it.x) < a[0] / 2 && Math.abs(z - it.z) < a[1] / 2) return true;
  }
  return false;
}

/** Har kadr. joy: interyer nomi yoki null; origin — uning boshi; liftda — kabinadami */
export function tovushYangila(dt, { camera, avatar, sherik, joy, origin, home, liftda, jim }) {
  const e = camera.matrixWorld.elements;
  quloq.x = e[12]; quloq.y = e[13]; quloq.z = e[14]; quloq.ox = e[0]; quloq.oz = e[2];
  if (!T) return;
  const me = avatar?.root?.position;
  const uyda = (p) => p.x - origin.x > 6 && Math.abs(p.y - origin.y - (home?.ay ?? 12)) < 1.5;
  const xona = (p) => (uyda(p) ? roomAt(p.x - origin.x, p.z - origin.z) : null);
  if (me) {
    let x = 'kocha';
    if (joy) x = liftda ? 'lift' : joy !== 'home' ? (XONA[joy] ? joy : 'cafe') : !uyda(me) ? 'zina' : { bath: 'hammom', balcony: 'kocha' }[xona(me)] || 'uy';
    xonaQoy(x);
  }
  const sirtOl = (p) => {
    if (!joy) return p.y < 0.09 ? 'asfalt' : 'yolak';
    if (joy !== 'home' || !uyda(p)) return 'kafel';
    const k = xona(p);
    if (k === 'bath' || k === 'balcony') return 'kafel';
    return gilamda(home, p.x - origin.x, p.z - origin.z) ? 'gilam' : 'parket';
  };
  if (jim) return;
  yurish(avatar, dt, sirtOl, 1);
  if (sherik) yurish(sherik, dt, sirtOl, 0.9);
}
/** Sinov uchun: chalingan qadamlar soni va joriy aks-sado */
export const tovushHolati = () => ({ qadam: hisob, oxirgi, xona: T?.xona ?? null, tayyor: !!T });
