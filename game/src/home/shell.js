import { yotganYopinchiq } from './yopinchiq.js';
import * as THREE from 'three';
import { instance } from './assets.js';
import * as BUYUM from './buyum.js';
import { buyumMatlari, meshlar, gilamMat } from './mato.js';
import { Yigma, devorFonari } from '../world/city/jihoz.js';

// Kvartira (5-qavat, 18-xonadon) — qo'zg'almas qismi: xonalar, devorlar, derazalar, balkon,
// oshxona (shkaflar, plita, muzlatgich), yotoqxona (karavot, shkaf, ko'zgu), hammom (dush).
// Ko'chiriladigan mebel (divan, stol, gilam, TV...) — furniture.js (bezash rejimi).
//
// Lokal koordinatalar (podyezd interyeri ichida), pol balandligi ay = 12 m:
//   dahliz  x 6..9,   z -5..-1      hammom   x 6..9,  z -1..2
//   mehmonxona x 9..18, z -5..2     balkon   x 18..19.8, z -4.6..1.6 (g'arbga qaragan)
//   yotoqxona x 6..11, z -11..-5    oshxona  x 11..18, z -11..-5

export const ROOMS = {
  hall: [6, 9, -5, -1],
  bath: [6, 9, -1, 2],
  living: [9, 18, -5, 2],
  bed: [6, 11, -11, -5],
  kitchen: [11, 18, -11, -5],
  balcony: [18, 19.8, -4.6, 1.6],
};
export const H = 3.0;

export function roomAt(x, z) {
  for (const [k, [x0, x1, z0, z1]] of Object.entries(ROOMS)) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return k;
  return null;
}

/** Ichki devor qoplamasi (podyezd devori bilan bir tekislikda turmasin: z-fighting bo'lmaydi) */
function lining(b, mat, x, ay, z0, z1, holes = []) {
  let cur = z0;
  for (const [a, w, h] of holes) {
    if (a - w / 2 > cur) b.box(mat, x, ay, (cur + a - w / 2) / 2, 0.02, H, a - w / 2 - cur, { uv: 2.5 });
    b.box(mat, x, ay + h, a, 0.02, H - h, w, { uv: 2.5 });
    cur = a + w / 2;
  }
  if (z1 > cur) b.box(mat, x, ay, (cur + z1) / 2, 0.02, H, z1 - cur, { uv: 2.5 });
}

/** Qora temir rom (27, 49, 50): chet, tik bo'laklar (tik — ulushlar), ko'ndalang chiziq (yuqoridan ulush) */
function rom(b, m, x, y, z, w, h, alongZ, tik = [], kond = null) {
  const q = (a, yy, ww, hh, d = 0.09) => (alongZ ? b.box(m.qoraRom, x, y + yy, z + a, d, hh, ww) : b.box(m.qoraRom, x + a, y + yy, z, ww, hh, d));
  const t = 0.07;
  q(0, 0, w, t); q(0, h - t, w, t);
  q(-w / 2 + t / 2, 0, t, h); q(w / 2 - t / 2, 0, t, h);
  for (const k of tik) q((k - 0.5) * w, 0, 0.08, h);
  if (kond) q((kond[0] + kond[1] - 1) * w / 2, h * (1 - kond[2]) , (kond[1] - kond[0]) * w, 0.06);
}

/** Yarim doira arkali devor bo'lagi: teshik a0..a1, tepasi H gacha; o'q bo'ylab a, qalinlik d */
function arka(b, mat, alongX, sobit, a0, a1, tik, d, ay) {
  const w = a1 - a0;
  const s = new THREE.Shape();
  const ry = Math.min(w / 2, H - 0.32 - tik);
  s.moveTo(a0, tik);
  for (let i = 0; i <= 28; i++) { const t = Math.PI - (i / 28) * Math.PI; s.lineTo((a0 + a1) / 2 + Math.cos(t) * (w / 2), tik + Math.sin(t) * ry); }
  s.lineTo(a1, H); s.lineTo(a0, H); s.lineTo(a0, tik);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  const U = g.attributes.uv;
  for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / 2.5, U.getY(i) / 2.5);
  g.translate(0, ay, -d / 2);
  if (alongX) g.translate(0, 0, sobit);
  else g.rotateY(-Math.PI / 2).translate(sobit, 0, 0);
  b.add(mat, g);
  const c = (a0 + a1) / 2, y = ay + H - 0.4;
  if (alongX) b.solid(c, y, sobit, w, 0.4, d); else b.solid(sobit, y, c, d, 0.4, w);
}

/** Shift karnizi va plintus: xona ichki perimetri; teshik (plintussiz joy) — [tomon, dan, gacha] */
function karniz(b, m, x0, x1, z0, z1, ay, ochiq = []) {
  const t = 0.06; // devor yarim qalinligi
  for (const [tomon, uz, a0, a1] of [['s', 'x', x0, x1], ['n', 'x', x0, x1], ['w', 'z', z0, z1], ['e', 'z', z0, z1]]) {
    const ish = tomon === 's' || tomon === 'w' ? 1 : -1;
    const dev = { s: z0, n: z1, w: x0, e: x1 }[tomon] + ish * t;
    const q = (u0, u1, y, h, d) => { const c = (u0 + u1) / 2, l = u1 - u0; if (l < 0.02) return; if (uz === 'x') b.box(m.karniz, c, ay + y, dev + ish * d / 2, l, h, d); else b.box(m.karniz, dev + ish * d / 2, ay + y, c, d, h, l); };
    for (const [y, h, d] of [[H - 0.035, 0.035, 0.13], [H - 0.075, 0.04, 0.1], [H - 0.105, 0.03, 0.065], [H - 0.15, 0.045, 0.035], [H - 0.165, 0.015, 0.05]]) q(a0 + t, a1 - t, y, h, d);
    let cur = a0 + t;
    for (const [, o0, o1] of ochiq.filter((o) => o[0] === tomon).sort((p, r) => p[1] - r[1])) { q(cur, o0, 0, 0.1, 0.018); cur = o1; }
    q(cur, a1 - t, 0, 0.1, 0.018);
  }
}

function glassPane(group, m, x, y, z, w, h, alongZ) {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m.glass);
  g.position.set(x, y + h / 2, z);
  if (alongZ) g.rotation.y = Math.PI / 2;
  g.renderOrder = 2;
  group.add(g);
  // o'rta ramka
  return g;
}

/**
 * Qaytaradi: anchors — xususiyatlar uchun nuqtalar va harakatlanuvchi qismlar (muzlatgich eshigi,
 * shkaf eshiklari, plita, dush), fixedSeats — karavot va ovqat stoli stullari.
 */
export function buildShell(scene, b, m, ay, quality) {
  const R = { y0: ay, h: H };
  const group = new THREE.Group();
  scene.add(group);
  const bm = buyumMatlari(quality);
  const Y = new Yigma(); // qo'zg'almas bezaklar: materiali bir xillari bitta mesh
  const qoy = (map, x, y, z, ry = 0, k = 1) => BUYUM.joy(Y, map, x, y, z, ry, k);

  // ---------------- xonalar
  // dahliz: g'arbiy devor podyezd devori bilan bir joyda (skip), ichkaridan qoplama
  b.room(6, 9, -5, -1, { ...R, floor: m.parquet, wall: m.wall, skip: ['w', 'e'], holes: [{ side: 's', at: 1.5, w: 0.9, h: 2.15 }, { side: 'n', at: 1.5, w: 0.8, h: 2.15 }], floorUV: 1.6 });
  lining(b, m.wall, 6.07, ay, -5, -1, [[-3, 1.0, 2.15]]);
  // dahliz ↔ mehmonxona: arka (x = 9)
  b.box(m.wall, 9, ay, -4.6, 0.16, H, 0.8, { solid: true, uv: 2.5 });
  b.box(m.wall, 9, ay, -1.4, 0.16, H, 0.8, { solid: true, uv: 2.5 });
  arka(b, m.wall, false, 9, -4.2, -1.8, 1.75, 0.16, ay);
  // hammom
  b.room(6, 9, -1, 2, { ...R, floor: m.tile, wall: m.wall, skip: ['s', 'w'], floorUV: 0.6 });
  b.box(m.tile, 8.93, ay, 0.5, 0.02, H, 2.9, { uv: 0.6 }); // ichki kafel qoplamasi
  b.box(m.tile, 7.5, ay, 1.93, 2.9, H, 0.02, { uv: 0.6 });
  b.box(m.tile, 6, ay, 1, 0.12, H, 2, { solid: true, uv: 0.6 });
  lining(b, m.tile, 6.07, ay, -1, 0);
  // mehmonxona: sharqiy devorda balkon eshigi va katta deraza
  b.room(9, 18, -5, 2, {
    ...R, floor: m.parquet, wall: m.wall, skip: ['w', 's'], floorUV: 1.6,
    holes: [{ side: 'e', at: 1.8, w: 1.0, h: 2.45 }, { side: 'e', at: 4.65, w: 3.2, h: 2.1, y: 0.35 }],
  });
  // mehmonxona ↔ oshxona/yotoqxona devori (z = -5): divan va so'zana devori, o'ngda oshxonaga arka (27)
  b.box(m.wall, 12.1, ay, -5, 6.2, H, 0.16, { solid: true, uv: 2.5 });
  b.box(m.wall, 17.75, ay, -5, 0.5, H, 0.16, { solid: true, uv: 2.5 });
  arka(b, m.wall, true, -5, 15.2, 17.5, 1.75, 0.16, ay);
  // yotoqxona (g'arbiy devorning podyezdga tegadigan qismi qoplama)
  b.room(6, 11, -11, -5, { ...R, floor: m.parquet, wall: m.wall, skip: ['n', 'w'], floorUV: 1.6, });
  // g'arbiy devor (podyezddan tashqaridagi qismi): katta deraza (49)
  b.box(m.wall, 6, ay, -10.8, 0.12, H, 0.4, { solid: true, uv: 2.5 });
  b.box(m.wall, 6, ay, -8.2, 0.12, H, 0.4, { solid: true, uv: 2.5 });
  b.box(m.wall, 6, ay, -9.5, 0.12, 0.4, 2.2, { solid: true, uv: 2.5 });
  b.box(m.wall, 6, ay + 2.45, -9.5, 0.12, H - 2.45, 2.2, { solid: true, uv: 2.5 });
  lining(b, m.wall, 6.07, ay, -8.35, -5);
  // oshxona
  b.room(11, 18, -11, -5, { ...R, floor: m.parquet, wall: m.wall, skip: ['n', 'w'], floorUV: 1.6, holes: [{ side: 'e', at: 3, w: 2.2, h: 1.45, y: 1.0 }] });

  // ---------------- derazalar (oyna + ramka)
  const LW = { z: -0.35, w: 3.2, y: 0.35, h: 2.1 };
  rom(b, m, 18, ay + LW.y, LW.z, LW.w, LW.h, true, [0.27, 0.64], [0, 0.27, 0.27]);
  glassPane(group, m, 18.02, ay + LW.y, LW.z, LW.w, LW.h, true);
  b.solid(18, ay, LW.z, 0.1, 2.45, LW.w);
  b.box(m.marble, 17.84, ay + LW.y - 0.03, LW.z, 0.3, 0.035, LW.w + 0.2); // tokcha
  // balkon eshigi: rom va ochiq tabaqa
  rom(b, m, 18, ay, -3.2, 1.14, 2.52, true);
  rom(b, m, 18.55, ay + 0.02, -3.74, 0.96, 2.38, false, [], [0, 1, 0.68]);
  glassPane(group, m, 18.55, ay + 0.1, -3.74, 0.9, 2.2, false);
  rom(b, m, 18, ay + 1.0, -8, 2.2, 1.45, true, [0.36], [0, 0.36, 0.3]);
  glassPane(group, m, 18.02, ay + 1.0, -8, 2.2, 1.45, true);
  b.solid(18, ay + 1, -8, 0.1, 1.45, 2.2);
  rom(b, m, 6, ay + 0.4, -9.5, 2.2, 2.05, true, [0.36], [0, 0.36, 0.27]);
  glassPane(group, m, 5.98, ay + 0.4, -9.5, 2.2, 2.05, true);
  b.solid(6, ay + 0.4, -9.5, 0.1, 2.05, 2.2);
  b.box(m.marble, 6.17, ay + 0.37, -9.5, 0.26, 0.035, 2.4);
  // yotoqxona derazasi ortida ham panjara (49)
  qoy(BUYUM.panjaraTemir(2.6), 5.62, ay + 0.3, -9.5, Math.PI / 2);
  b.box(m.balconyFloor, 5.75, ay + 0.12, -9.5, 0.4, 0.16, 2.8);

  karniz(b, m, 9, 18, -5, 2, ay, [['w', -4.2, -1.8], ['s', 15.2, 17.5], ['e', -3.8, -2.6]]);
  karniz(b, m, 6, 11, -11, -5, ay, [['n', 7.0, 8.0]]);
  karniz(b, m, 11, 18, -11, -5, ay, [['n', 15.2, 17.5], ['s', 11, 17.7]]);
  karniz(b, m, 6, 9, -5, -1, ay, [['w', -3.5, -2.5], ['e', -4.2, -1.8], ['s', 7.0, 8.0], ['n', 7.0, 8.0]]);

  // ---------------- balkon (g'arbga, quyosh botishi tomonga)
  const [bx0, bx1, bz0, bz1] = ROOMS.balcony;
  b.box(m.plitkaBalkon, (bx0 + bx1) / 2, ay - 0.005, (bz0 + bz1) / 2, bx1 - bx0, 0.01, bz1 - bz0, { uv: 0.8 });
  b.box(m.balconyFloor, (bx0 + bx1) / 2, ay - 0.25, (bz0 + bz1) / 2, bx1 - bx0, 0.25, bz1 - bz0, { solid: true, uv: 1 });
  b.box(m.balconyFloor, (bx0 + bx1) / 2, ay + H, (bz0 + bz1) / 2, bx1 - bx0, 0.15, bz1 - bz0); // tepada soyabon
  // 52: temir yulduzli panjara, tosh poydevor, devor fonari, o'simliklar
  for (const [x, z, L, ry] of [[bx1 - 0.06, (bz0 + bz1) / 2, bz1 - bz0 - 0.06, Math.PI / 2], [(bx0 + bx1) / 2, bz0 + 0.06, bx1 - bx0 - 0.1, 0], [(bx0 + bx1) / 2, bz1 - 0.06, bx1 - bx0 - 0.1, 0]]) {
    qoy(BUYUM.panjaraTemir(L), x, ay + 0.05, z, ry);
    const [w, d] = ry ? [0.14, L] : [L, 0.14];
    b.box(m.marble, x, ay, z, w + 0.06, 0.05, d, { uv: 1 });
    b.solid(x, ay, z, w, 1.15, d);
  }
  b.box(m.wall, bx1 - 0.12, ay + H - 0.3, (bz0 + bz1) / 2, 0.24, 0.3, bz1 - bz0, { uv: 2.5 }); // peshtoq
  qoy(devorFonari(), 18.06, ay + 2.1, 1.38, Math.PI / 2);
  qoy(devorFonari(), 18.06, ay + 2.1, -2.33, Math.PI / 2);
  qoy(BUYUM.osimlik({ h: 1.35, seed: 5, n: 70 }), 18.42, ay, -4.2, 0.6);
  qoy(BUYUM.yorongul(), 18.75, ay, -4.28, 0);
  qoy(BUYUM.yorongul(), 19.45, ay, 1.28, 2);
  b.solid(18.45, ay, -4.2, 0.45, 0.8, 0.45);
  // yotoqxona, mehmonxona o'simliklari
  qoy(BUYUM.osimlik({ h: 1.4, seed: 12, n: 70 }), 6.55, ay, -7.95, 1);
  b.solid(6.55, ay, -7.95, 0.4, 0.8, 0.4);

  // ---------------- oshxona
  const kz = -10.62; // shkaflar janubiy devor bo'ylab
  b.box(m.qoraRom, 13.6, ay, kz - 0.04, 4.8, 0.09, 0.5); // sokl
  b.box(m.cabinetWhite, 13.6, ay + 0.09, kz, 4.8, 0.77, 0.58, { solid: true });
  b.box(m.marble, 13.6, ay + 0.86, kz + 0.01, 4.85, 0.04, 0.66, { uv: 1.4 });
  // fasadlar: ramkali eshik (shaker), jez tutqich
  const eshik = (cx, y, w, h, z, tutqich) => {
    const g = 0.004;
    b.box(m.cabinetWhite, cx, ay + y + g, z, w - g * 2, h - g * 2, 0.016);
    for (const [dx, dy, ww, hh] of [[0, 0, w, 0.055], [0, h - 0.055, w, 0.055]]) b.box(m.cabinetWhite, cx + dx, ay + y + dy + (dy ? -g : g), z + 0.011, ww - g * 2, hh, 0.01);
    for (const e of [-1, 1]) b.box(m.cabinetWhite, cx + e * (w / 2 - 0.0275 - g), ay + y + g, z + 0.011, 0.055, h - g * 2, 0.01);
    if (tutqich) Y.quti('jez', [cx, ay + y + tutqich, z + 0.035], [Math.min(0.2, w * 0.45), 0.012, 0.014], '#c79a55');
  };
  for (let i = 0; i < 8; i++) {
    const cx = 11.5 + i * 0.6;
    if (Math.abs(cx - 14.5) < 0.1) continue; // duxovka
    if (i % 3 === 2) for (const [y, h] of [[0.1, 0.36], [0.46, 0.2], [0.66, 0.19]]) eshik(cx, y, 0.6, h, kz + 0.298, h - 0.05);
    else eshik(cx, 0.1, 0.6, 0.75, kz + 0.298, 0.7);
  }
  // osma shkaflar shiftgacha, orasida yog'och ochiq javon
  for (let i = 0; i < 8; i++) {
    const cx = 11.5 + i * 0.6;
    if (i === 3) {
      for (const [dx, y, w, h] of [[-0.29, 1.5, 0.02, 1.33], [0.29, 1.5, 0.02, 1.33], [0, 1.5, 0.6, 0.025], [0, 1.95, 0.56, 0.02], [0, 2.4, 0.56, 0.02], [0, 2.81, 0.6, 0.02]]) b.box(m.woodDark, cx + dx, ay + y, -10.77, w, h, 0.34);
      b.box(m.woodDark, cx, ay + 1.5, -10.92, 0.58, 1.33, 0.02);
      const L = new Yigma();
      L.aylanma('chinni', [[0, 0], [0.05, 0], [0.13, 0.02], [0.128, 0.026], [0.05, 0.008], [0, 0.008]], 30);
      const lg = L.tayyor().get('chinni').rotateX(Math.PI / 2 - 0.18);
      Y.qosh('chinni', lg.translate(cx, ay + 1.66, -10.86));
      BUYUM.vaza(Y, cx - 0.12, ay + 1.97, -10.78, 0.75);
      BUYUM.piyola(Y, cx + 0.1, ay + 1.97, -10.75, 1);
      BUYUM.choynak(Y, cx, ay + 2.42, -10.78, 0.9, 0.4);
      continue;
    }
    b.box(m.cabinetWhite, cx, ay + 1.5, -10.79, 0.6, 1.33, 0.34);
    eshik(cx, 1.5, 0.6, 1.33, -10.61, 0.07);
  }
  b.box(m.karniz, 13.6, ay + 2.83, -10.78, 4.84, 0.17, 0.4);
  b.box(m.led, 13.6, ay + 1.488, -10.7, 4.7, 0.01, 0.02); // yoritgich tasma
  b.box(m.marble, 13.6, ay + 0.9, -10.925, 4.8, 0.6, 0.02, { uv: 1.4 }); // marmar fartuk
  // deraza ostidagi ish stoli (50: burchakli oshxona)
  b.box(m.cabinetWhite, 17.68, ay + 0.09, -7.95, 0.5, 0.77, 2.3, { solid: true });
  b.box(m.marble, 17.66, ay + 0.86, -7.95, 0.58, 0.04, 2.36, { uv: 1.4 });
  b.box(m.qoraRom, 17.72, ay, -7.95, 0.42, 0.09, 2.3);
  for (let i = 0; i < 4; i++) {
    const cz = -8.8 + i * 0.575;
    b.box(m.cabinetWhite, 17.42, ay + 0.105, cz, 0.018, 0.74, 0.56);
    for (const e of [-1, 1]) b.box(m.cabinetWhite, 17.408, ay + 0.105, cz + e * 0.25, 0.012, 0.74, 0.055).box(m.cabinetWhite, 17.408, ay + (e > 0 ? 0.79 : 0.105), cz, 0.012, 0.055, 0.45);
    Y.quti('jez', [17.385, ay + 0.76, cz], [0.014, 0.012, 0.18], '#c79a55');
  }
  qoy(BUYUM.osimlik({ h: 0.95, seed: 21, n: 50 }), 17.72, ay + 0.9, -7.15, 0, 0.42);
  BUYUM.mevali(Y, 17.66, ay + 0.9, -7.9, 1.1);
  BUYUM.vaza(Y, 17.7, ay + 0.9, -8.75, 0.8);
  BUYUM.guldasta(Y, 17.7, ay + 1.1, -8.75, 'paxta', 0.9);
  // taxta, idishlar
  Y.quti('yogoch', [12.95, ay + 1.09, -10.87], [0.2, 0.36, 0.02], '#a86c3a', { rx: -0.14 }).quti('yogoch', [12.95, ay + 1.3, -10.895], [0.05, 0.1, 0.02], '#a86c3a', { rx: -0.14 });
  for (const [x, k] of [[12.72, 0.85], [15.05, 0.8], [15.2, 0.65]]) Y.aylanma('chinni', [[0, 0], [0.05, 0], [0.056, 0.01], [0.056, 0.12], [0.05, 0.13], [0.052, 0.14], [0.03, 0.158], [0.008, 0.16], [0.014, 0.176], [0, 0.182]].map(([a, c]) => [a * k, c * k]), 20, '#ffffff', [x, ay + 0.9, -10.78]);
  // rakovina
  b.box(m.steel, 12.3, ay + 0.83, kz, 0.6, 0.06, 0.45);
  b.box(m.black, 12.3, ay + 0.885, kz, 0.5, 0.012, 0.36);
  Y.truba('jez', [[0.9, -0.24], [1.12, -0.24], [1.22, -0.2], [1.24, -0.12], [1.2, -0.05], [1.14, -0.04]].map(([y, z]) => BUYUM.V(12.3, ay + y, kz + z)), 0.011, '#c79a55', 18, 9);
  Y.quti('jez', [12.38, ay + 0.95, kz - 0.24], [0.07, 0.012, 0.012], '#c79a55');
  // plita (4 konforka)
  const stove = { x: 14.5, z: kz, y: ay + 0.915 };
  b.box(m.black, stove.x, ay + 0.905, kz, 0.62, 0.012, 0.56);
  b.box(m.darkSteel, stove.x, ay + 0.1, kz + 0.3, 0.6, 0.75, 0.02);
  b.box(m.black, stove.x, ay + 0.2, kz + 0.312, 0.46, 0.4, 0.008); // duxovka oynasi
  b.box(m.steel, stove.x, ay + 0.66, kz + 0.34, 0.48, 0.016, 0.02);
  const burnerMat = new THREE.MeshStandardMaterial({ color: '#221c1c', emissive: new THREE.Color('#ff3a12'), emissiveIntensity: 0, roughness: 0.6 });
  const burners = new THREE.Group();
  for (const [dx, dz] of [[-0.15, -0.13], [0.15, -0.13], [-0.15, 0.13], [0.15, 0.13]]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 20), burnerMat);
    r.rotation.x = Math.PI / 2;
    r.position.set(stove.x + dx, ay + 0.918, kz + dz);
    burners.add(r);
  }
  group.add(burners);
  // muzlatgich (eshigi ochiladi, ichida mahsulotlar)
  const fridge = { x: 17.25, z: -10.55, w: 0.78, d: 0.72, h: 1.9 };
  b.box(m.cabinetWhite, fridge.x, ay, fridge.z - 0.03, fridge.w, fridge.h, fridge.d - 0.06, { solid: true });
  const fInside = new THREE.Group();
  const innerMat = new THREE.MeshStandardMaterial({ color: '#eef3f6', roughness: 0.3, emissive: new THREE.Color('#dfefff'), emissiveIntensity: 0 });
  const inner = new THREE.Mesh(new THREE.BoxGeometry(fridge.w - 0.08, fridge.h - 0.1, 0.02), innerMat);
  inner.position.set(fridge.x, ay + fridge.h / 2, fridge.z + fridge.d / 2 - 0.06);
  fInside.add(inner);
  const foods = [['#e8432a', 0.12], ['#f2d23a', 0.1], ['#7cc242', 0.14], ['#f4f0e0', 0.16], ['#d97a2a', 0.1], ['#b02a4a', 0.09], ['#3a7bd5', 0.12]];
  for (let sh = 0; sh < 4; sh++) {
    const y = ay + 0.35 + sh * 0.4;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(fridge.w - 0.1, 0.015, 0.5), m.glass);
    shelf.position.set(fridge.x, y, fridge.z + 0.05);
    fInside.add(shelf);
    for (let k = 0; k < 3; k++) {
      const [c, s] = foods[(sh * 3 + k) % foods.length];
      const f = new THREE.Mesh(sh % 2 ? new THREE.CylinderGeometry(s * 0.4, s * 0.4, s * 1.6, 10) : new THREE.BoxGeometry(s, s * 0.9, s), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
      f.position.set(fridge.x - 0.22 + k * 0.22, y + s * 0.6, fridge.z + 0.12);
      fInside.add(f);
    }
  }
  group.add(fInside);
  const fridgeDoor = new THREE.Group(); // o'q — chap chetda (x - w/2)
  fridgeDoor.position.set(fridge.x - fridge.w / 2, ay, fridge.z + fridge.d / 2 - 0.03);
  const door = new THREE.Mesh(new THREE.BoxGeometry(fridge.w, fridge.h - 0.02, 0.06), m.cabinetWhite);
  door.position.set(fridge.w / 2, fridge.h / 2, 0.03);
  door.castShadow = true;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.6, 0.03), m.steel);
  handle.position.set(fridge.w - 0.08, 1.1, 0.08);
  fridgeDoor.add(door, handle);
  group.add(fridgeDoor);
  // ovqatlanish stoli va stullar (model; yuklanguncha to'siq bor)
  const dining = { x: 14.5, z: -7.7, top: 0.76 };
  b.solid(dining.x, ay, dining.z, 0.98, 0.76, 1.3);
  qoy(BUYUM.ovqatStoli(), dining.x, ay, dining.z);
  const fixedSeats = [];
  const chairs = [
    { x: dining.x, z: dining.z + 0.86, yaw: Math.PI },
    { x: dining.x, z: dining.z - 0.86, yaw: 0 },
  ];
  for (const c of chairs) fixedSeats.push({ key: 'chair' + fixedSeats.length, x: c.x, z: c.z, y: ay, yaw: c.yaw, h: 0.47, dining: true });
  const models = [];
  const place = (name, x, y, z, yaw = 0, s = 1, sy = s) =>
    instance(name)
      .then((o) => {
        o.position.set(x, y, z);
        o.rotation.y = yaw;
        o.scale.set(s, sy, s);
        group.add(o);
        models.push(o);
        return o;
      })
      .catch((e) => console.warn('[uy] model', name, e));
  for (const c of chairs) qoy(BUYUM.stul(), c.x - Math.sin(c.yaw) * 0.04, ay, c.z - Math.cos(c.yaw) * 0.04, c.yaw);
  const kettle = { x: 13.3, z: kz, y: ay + 0.885 };
  place('vintage_electric_kettle', kettle.x, kettle.y, kettle.z, 0.4, 0.85);
  const potP = place('pot_enamel_01', stove.x - 0.15, stove.y, kz + 0.13, 0, 1.3);
  place('wall_clock', 12.0, ay + 2.15, -5.09, Math.PI, 1.2);

  // ---------------- yotoqxona: karavot, tumbochkalar, shkaf, ko'zgu
  const bed = { x: 8.6, z: -9.86 };
  qoy(BUYUM.karavot(), bed.x, ay, bed.z);
  qoy(BUYUM.yopinchiq(true), bed.x, ay, bed.z);
  const yopinchiq = { bosh: meshlar(BUYUM.yopinchiq(false), bm), yotgan: yotganYopinchiq(bm) };
  for (const o of [yopinchiq.bosh, yopinchiq.yotgan]) {
    o.position.set(bed.x, ay, bed.z);
    group.add(o);
  }
  const karavotYostiq = [-1, 0, 1].map((q) => {
    const o = meshlar(BUYUM.karavotYostiq(q), bm);
    o.position.set(bed.x, ay, bed.z);
    o.userData.q = q;
    group.add(o);
    return o;
  });
  for (const q of [-1, 1]) for (const ez of [false, true]) {
    const o = meshlar(BUYUM.uxlashYostiq(q, ez), bm);
    o.position.set(bed.x, ay, bed.z);
    Object.assign(o.userData, { q, ez });
    o.visible = !ez;
    group.add(o);
    karavotYostiq.push(o);
  }
  qoy(BUYUM.sozana(2.1, 1.4), bed.x, ay + 1.98, -10.94);
  b.solid(bed.x, ay, bed.z, 1.72, 0.56, 2.15);
  for (const lx of [-0.38, 0.38]) fixedSeats.push({ key: 'bed' + (lx > 0 ? 'r' : 'l'), x: bed.x + lx, z: bed.z + 0.82, y: ay + 0.55, yaw: 0, h: 0, lie: true, side: lx > 0 ? 1 : -1, sideLie: lx > 0 ? 1 : -1, bed: true });
  const chiroqlar = { bed: [], living: [], kitchen: [] };
  for (const x of [7.25, 9.95]) {
    qoy(BUYUM.tumbochka(), x, ay, -10.6);
    const ch = meshlar(BUYUM.stolChirogi(), bm, { alohida: ['soya', 'nur', 'oymaJ'] });
    ch.position.set(x + (x < 8 ? -0.08 : 0.08), ay + 0.62, -10.66);
    group.add(ch);
    chiroqlar.bed.push(ch);
  }
  // gilam (47) karavot ostida
  const gl = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.014, 2.2), gilamMat(quality));
  gl.position.set(bed.x, ay + 0.007, -8.9);
  gl.receiveShadow = true;
  group.add(gl);
  // qandil va fonus
  for (const [k, x, z, g] of [['living', 13.5, -1.5, BUYUM.qandil()], ['kitchen', dining.x, dining.z, BUYUM.fonus(0.75)], ['bed', 8.6, -7.6, BUYUM.qandil(0.24, 0.22, 0.22)]]) {
    const o = meshlar(g, bm, { alohida: ['soya', 'oymaJ'], soya: false });
    o.position.set(x, ay + H, z);
    group.add(o);
    chiroqlar[k].push(o);
  }
  b.solid(7.25, ay, -10.6, 0.5, 0.62, 0.5);
  b.solid(9.95, ay, -10.6, 0.5, 0.62, 0.5);
  // shkaf: sharqiy devor (x=11) bo'ylab, oldi -X ga
  const ward = { x: 10.62, z: -6.75, w: 1.7, h: 2.25, d: 0.62 };
  b.solid(ward.x, ay, ward.z, ward.d, ward.h, ward.w);
  { // ochiq korpus: yon, tepa, ost va orqa taxtalar (ichida kiyimlar ko'rinadi)
    const q = (x, y, z, d, h, w) => b.box(m.kitchenWood, x, ay + y, z, d, h, w, { uv: 1 });
    for (const e of [-1, 1]) q(ward.x, 0, ward.z + e * (ward.w / 2 - 0.0125), ward.d, ward.h, 0.025);
    q(ward.x, 0, ward.z, ward.d, 0.09, ward.w); q(ward.x, ward.h - 0.03, ward.z, ward.d, 0.03, ward.w); q(ward.x + 0.02, 1.95, ward.z, ward.d - 0.06, 0.02, ward.w - 0.05);
    q(ward.x + ward.d / 2 - 0.01, 0, ward.z, 0.02, ward.h, ward.w);
  }
  const wInside = new THREE.Group();
  const wardBack = new THREE.Mesh(new THREE.BoxGeometry(0.02, ward.h - 0.1, ward.w - 0.08), new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.8 }));
  wardBack.position.set(ward.x + ward.d / 2 - 0.03, ay + ward.h / 2, ward.z);
  wInside.add(wardBack);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, ward.w - 0.12, 8), m.steel);
  rod.rotation.x = Math.PI / 2;
  rod.position.set(ward.x + 0.02, ay + 1.85, ward.z);
  wInside.add(rod);
  const hangers = new THREE.Group(); // ichidagi kiyimlar (shkafdagi narsalar rangida, menyu ochilganda yangilanadi)
  wInside.add(hangers);
  group.add(wInside);
  const wardDoors = [];
  for (const sgn of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(ward.x - ward.d / 2 - 0.01, ay + 0.02, ward.z + sgn * (ward.w / 2));
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.03, ward.h - 0.04, ward.w / 2 - 0.01), m.kitchenWood);
    d.position.set(0, (ward.h - 0.04) / 2, -sgn * (ward.w / 4));
    d.castShadow = true;
    const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.014), bm.jezT);
    hnd.position.set(-0.03, 1.1, -sgn * (ward.w / 2 - 0.08));
    pivot.add(d, hnd);
    pivot.userData.sgn = sgn;
    group.add(pivot);
    wardDoors.push(pivot);
  }
  // ko'zgu: yotoqxonada (g'arbiy devor) va hammomda
  const mirrorBed = { x: 6.1, z: -6.7, y: ay + 0.35, yaw: Math.PI / 2 };
  place('ornate_mirror_01', mirrorBed.x, mirrorBed.y + 1.35 * 0.41 * 2.2 / 2 + 0.5, mirrorBed.z, mirrorBed.yaw, 2.2);
  // hammom: dush kabinasi, rakovina, unitaz, ko'zgu
  const shower = { x: 6.6, z: 1.45 };
  b.box(m.cabinetWhite, shower.x, ay, shower.z, 1.0, 0.08, 0.95, { solid: false });
  b.solid(shower.x + 0.5, ay, shower.z, 0.04, 2.0, 0.95);
  b.box(m.steel, shower.x, ay + 2.05, shower.z, 0.2, 0.02, 0.2);
  b.box(m.steel, 6.12, ay + 1.2, shower.z, 0.03, 0.9, 0.03);
  const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.012, 2.0, 0.95), m.glass);
  sGlass.position.set(shower.x + 0.5, ay + 1.0, shower.z);
  sGlass.renderOrder = 2;
  group.add(sGlass);
  b.box(m.cabinetWhite, 8.7, ay, 0.4, 0.5, 0.8, 0.9, { solid: true });
  b.box(m.marble, 8.7, ay + 0.8, 0.4, 0.55, 0.04, 0.95);
  b.box(m.steel, 8.85, ay + 0.84, 0.4, 0.02, 0.22, 0.02);
  b.box(m.cabinetWhite, 7.9, ay, -0.6, 0.42, 0.42, 0.6, { solid: true });
  const mirrorBath = { x: 8.94, z: 0.4, y: ay + 1.2, yaw: -Math.PI / 2 };
  place('ornate_mirror_01', mirrorBath.x, mirrorBath.y + 0.3, mirrorBath.z, mirrorBath.yaw, 1.3);
  // dahliz: kiyim ilgich, poyabzal javoni
  b.box(m.kitchenWood, 7.0, ay, -1.25, 1.1, 0.5, 0.35, { solid: true });
  b.box(m.steel, 7.0, ay + 1.7, -1.1, 0.9, 0.04, 0.04);

  for (const [nom, g] of Y.tayyor()) {
    const o = new THREE.Mesh(g, bm[nom] || bm.temir);
    o.castShadow = !['nur', 'soya', 'oymaJ'].includes(nom);
    o.receiveShadow = true;
    o.name = `uy-${nom}`;
    group.add(o);
  }

  return {
    group,
    models,
    fixedSeats,
    karavotYostiq,
    yopinchiq,
    anchors: {
      chiroqlar, stove, burners, burnerMat, fridge, fridgeDoor, fridgeLight: innerMat, kettle, potP, dining,
      ward, wardDoors, hangers, mirrorBed, mirrorBath, shower, bed,
      livingWindow: { x: 18, z: LW.z, w: LW.w, y: ay + LW.y, h: LW.h },
      bedWindow: { x: 6, z: -9.5, w: 2.2, y: ay + 0.4, h: 2.05 },
      kitchenWindow: { x: 18, z: -8, w: 2.2, y: ay + 1.0, h: 1.45 },
      balconyDoor: { x: 18, z: -3.2 },
      balcony: { x: 19.2, z: -1.5 },
      switches: { living: { x: 9.5, z: -2.2 }, kitchen: { x: 12.0, z: -5.6 }, bed: { x: 7.0, z: -5.6 }, bath: { x: 7.0, z: -1.6 }, hall: { x: 6.8, z: -3.9 } },
    },
  };
}
