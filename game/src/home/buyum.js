import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Yigma } from '../world/city/jihoz.js';
import { createRng } from '../world/city/rng.js';

// Uy buyumlari (A5 27, 45, 49, 50, 52): hammasi haqiqiy geometriya, naqsh va mato — tekstura.
// Har funksiya Map(material nomi → geometriya) qaytaradi; o'qlar: +Z oldi, y = 0 pol. Materiallar: assets.js.

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const YONG = '#6b4024';
const YONG2 = '#7d4d2c';

/** Parametrik sirt: f(u, v) → [x, y, z], uv(u, v) */
export function sirt(nu, nv, f, uv = (u, v) => [u, v]) {
  const p = [], t = [], ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); t.push(...uv(i / nu, j / nv)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; ix.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** UV metrda (quti proyeksiyasi): mato to'qimasi hamma buyumda bir xil yiriklikda */
function metrUV(g, k = 1) {
  const { position: P, normal: N, uv: U } = g.attributes;
  for (let i = 0; i < P.count; i++) {
    const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
    const [a, b, c] = [Math.abs(N.getX(i)), Math.abs(N.getY(i)), Math.abs(N.getZ(i))];
    if (a > b && a > c) U.setXY(i, z / k, y / k); else if (b > c) U.setXY(i, x / k, z / k); else U.setXY(i, x / k, y / k);
  }
  return g;
}

/** Yumaloq qirrali yumshoq quti; shish — ust yuzasining do'ngligi (m) */
export function yumshoq(w, h, d, r = 0.06, shish = 0, seg = 4) {
  const g = new RoundedBoxGeometry(w, h, d, shish ? 7 : seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  if (shish) {
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = [P.getX(i) / (w / 2), P.getY(i), P.getZ(i) / (d / 2)];
      const q = Math.max(0, 1 - x ** 4) * Math.max(0, 1 - z ** 4);
      P.setY(i, y + Math.sign(y) * shish * q * (y > 0 ? 1 : 0.2));
    }
    g.computeVertexNormals();
  }
  return metrUV(g);
}

/** Yostiq: burchaklari cho'zilgan, o'rtasi do'ng; uv 0..1 (naqsh bir marta) */
export function yostiq(w, h, t) {
  const yuz = (s) => sirt(14, 14, (u, v) => {
    const [a, b] = [u * 2 - 1, v * 2 - 1];
    const kx = 1 - 0.09 * (1 - b * b), ky = 1 - 0.09 * (1 - a * a);
    const q = Math.pow(Math.max(0, 1 - a * a), 0.42) * Math.pow(Math.max(0, 1 - b * b), 0.42);
    return [a * s * (w / 2) * kx, b * (h / 2) * ky, s * (t / 2) * q];
  }, (u, v) => [s > 0 ? u : 1 - u, v]);
  return [yuz(1), yuz(-1)];
}
function yostiqHoshiya(w, h) {
  const n = [];
  for (let i = 0; i < 40; i++) {
    const k = i / 10, s = Math.floor(k), q = (k - s) * 2 - 1;
    const c = 1 - 0.09 * (1 - q * q);
    n.push([V(q * w / 2, -h / 2 * c, 0), V(w / 2 * c, q * h / 2, 0), V(-q * w / 2, h / 2 * c, 0), V(-w / 2 * c, -q * h / 2, 0)][s]);
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(n, true), 60, 0.006, 5, true);
}
/** Yostiqni joyiga qo'yish: ox — orqaga og'ish, ry — burilish */
function yostiqQoy(Y, mat, w, h, t, [x, y, z], { ox = -0.3, ry = 0, rz = 0, hosh = '#23304a', hmat = 'mato', rang } = {}) {
  const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(ox, ry, rz, 'YXZ')).setPosition(x, y, z);
  for (const g of yostiq(w, h, t)) Y.qosh(mat, g.applyMatrix4(M), rang);
  Y.qosh(hmat, yostiqHoshiya(w, h).applyMatrix4(M), hosh);
}

/** Popuk qatori: a dan b gacha, uzunligi l */
function popuk(Y, mat, a, b, l, rang, n = 26) {
  const rng = createRng(9);
  for (let i = 0; i < n; i++) {
    const p = a.clone().lerp(b, (i + 0.5) / n);
    Y.qosh(mat, new THREE.CylinderGeometry(0.0035, 0.007, l, 4).rotateZ(rng.range(-0.12, 0.12)).rotateX(rng.range(-0.1, 0.1)).translate(p.x, p.y - l / 2, p.z), rang);
  }
}

/** 45: burchak divan (o'ng uchida shezlong), 3.1 × 1.0 m, o'rindiq 0.46 */
export function divan() {
  const Y = new Yigma();
  const q = (w, h, d, x, y, z, r, sh) => Y.qosh('mato', yumshoq(w, h, d, r, sh).translate(x, y, z));
  // asos
  q(2.05, 0.24, 0.92, -0.3, 0.17, 0.02, 0.04); // chap ikki o'rin
  q(0.98, 0.24, 1.72, 1.06, 0.17, 0.42, 0.04); // shezlong
  // o'rindiqlar
  q(0.93, 0.19, 0.76, -0.86, 0.375, 0.12, 0.065, 0.018);
  q(0.95, 0.19, 0.76, 0.085, 0.375, 0.12, 0.065, 0.018);
  q(0.98, 0.19, 1.56, 1.06, 0.375, 0.52, 0.065, 0.018);
  // orqa: devor va yostiqlar
  q(3.1, 0.62, 0.17, 0, 0.42, -0.4, 0.05);
  for (const [x, w] of [[-0.86, 0.93], [0.085, 0.95], [1.06, 0.98]]) Y.qosh('mato', yumshoq(w, 0.44, 0.19, 0.075, 0).rotateX(-0.12).translate(x, 0.655, -0.24));
  // chap tirsak
  q(0.22, 0.56, 0.98, -1.44, 0.335, 0, 0.07);
  for (const [x, z] of [[-1.42, 0.38], [-1.42, -0.36], [-0.38, 0.38], [0.65, 0.38], [0.66, 1.16], [1.44, 1.16], [1.44, -0.36]]) Y.quti('yogoch', [x, 0.03, z], [0.11, 0.06, 0.09], '#3a2216');
  // yostiqlar (45: ikat, qizil baxmal, so'zana, ikat, qizil)
  yostiqQoy(Y, 'baxmal', 0.42, 0.4, 0.17, [1.27, 0.66, -0.05], { ry: -0.14, hosh: '#6e1d16' });
  // tirsakka tashlangan ikat yopinchiq
  const yol = new THREE.CatmullRomCurve3([V(-1.575, 0.17, 0), V(-1.568, 0.34, 0), V(-1.562, 0.52, 0), V(-1.53, 0.605, 0), V(-1.44, 0.628, 0), V(-1.35, 0.605, 0), V(-1.318, 0.53, 0), V(-1.3, 0.49, 0), V(-1.18, 0.482, 0)]);
  Y.qosh('ikat', sirt(10, 34, (u, v) => { const p = yol.getPointAt(v); const z = 0.42 - u * 0.5 + Math.sin(v * 5) * 0.012; return [p.x - (v < 0.5 ? 1 : -1) * Math.sin(u * 19) * 0.005 * Math.min(1, Math.abs(v - 0.42) * 5), p.y, z]; }, (u, v) => [u * 0.9, v * 1.5]));
  popuk(Y, 'mato', V(-1.576, 0.175, 0.42), V(-1.576, 0.175, -0.08), 0.1, '#fff0d8');
  return Y.tayyor();
}

/** Divan yostiqlari alohida: kimdir yotganda yoki quchoqlashganda olib qo'yiladi */
export function divanYostiq() {
  const Y = new Yigma();
  yostiqQoy(Y, 'ikat', 0.46, 0.44, 0.17, [-1.12, 0.68, -0.07], { ry: 0.12, rz: 0.06 });
  yostiqQoy(Y, 'baxmal', 0.42, 0.4, 0.17, [-0.7, 0.66, -0.03], { rz: -0.04, hosh: '#6e1d16' });
  yostiqQoy(Y, 'sozanaY', 0.62, 0.38, 0.16, [0.08, 0.65, -0.04], { hosh: '#8d1f1c' });
  yostiqQoy(Y, 'ikat', 0.44, 0.42, 0.17, [0.84, 0.67, -0.06], { ry: -0.06, rz: 0.05 });
  return Y.tayyor();
}
/** Yotganda bosh ostiga qo'yiladigan yostiq (yotiq holatda) */
export function boshYostiq() {
  const Y = new Yigma();
  yostiqQoy(Y, 'ikat', 0.46, 0.44, 0.17, [-1.02, 0.53, 0.14], { ox: -Math.PI / 2, rz: 0.08 });
  return Y.tayyor();
}

/** Choynak: naycha, dastak, qopqoq */
export function choynak(Y, x, y, z, k = 1, ry = 0) {
  const T = new Yigma();
  T.aylanma('chinni', [[0, 0], [0.045, 0], [0.05, 0.008], [0.078, 0.035], [0.086, 0.065], [0.074, 0.1], [0.046, 0.122], [0.042, 0.128]], 26);
  T.aylanma('chinni', [[0.047, 0.127], [0.04, 0.142], [0.014, 0.155], [0.008, 0.16], [0.014, 0.168], [0.012, 0.178], [0, 0.183]], 20, '#dfe6f5');
  T.truba('chinni', [V(0.075, 0.05, 0), V(0.115, 0.066, 0), V(0.13, 0.1, 0), V(0.155, 0.128, 0)], 0.013, '#24407a', 12, 9);
  T.truba('chinni', [V(-0.066, 0.108, 0), V(-0.115, 0.118, 0), V(-0.13, 0.075, 0), V(-0.08, 0.035, 0)], 0.008, '#1c3266', 14, 7);
  joy(Y, T.tayyor(), x, y, z, ry, k);
}
export function piyola(Y, x, y, z, k = 1) {
  Y.aylanma('chinni', [[0, 0], [0.018, 0], [0.02, 0.006], [0.036, 0.022], [0.045, 0.046], [0.043, 0.046], [0.034, 0.024], [0, 0.012]].map(([a, b]) => [a * k, b * k]), 22, '#ffffff', [x, y, z]);
  Y.aylanma('ovqat', [[0, 0.036], [0.039, 0.036]].map(([a, b]) => [a * k, b * k]), 18, '#a8561a', [x, y, z]);
}
export function vaza(Y, x, y, z, k = 1) {
  Y.aylanma('chinni', [[0, 0], [0.045, 0], [0.05, 0.01], [0.075, 0.07], [0.078, 0.12], [0.05, 0.19], [0.036, 0.215], [0.04, 0.245], [0.05, 0.255], [0.043, 0.255], [0.03, 0.22]].map(([a, b]) => [a * k, b * k]), 26, '#ffffff', [x, y, z]);
}
/** Anor (gulkosasi bilan) */
function anor(Y, x, y, z, r, rx = 0, rz = 0) {
  const T = new Yigma();
  T.aylanma('ovqat', [[0, -r * 0.94], [r * 0.5, -r * 0.84], [r * 0.92, -r * 0.4], [r, 0.05 * r], [r * 0.86, r * 0.52], [r * 0.45, r * 0.86], [r * 0.2, r * 0.95], [r * 0.2, r * 1.15], [r * 0.32, r * 1.35], [r * 0.1, r * 1.05]], 16, '#a01a1c');
  const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z);
  for (const [m, g] of T.tayyor()) Y.qosh(m, g.applyMatrix4(M));
}
export function mevali(Y, x, y, z, k = 1) {
  Y.aylanma('chinni', [[0, 0], [0.05, 0], [0.055, 0.01], [0.11, 0.032], [0.142, 0.066], [0.138, 0.066], [0.1, 0.034], [0, 0.018]].map(([a, b]) => [a * k, b * k]), 30, '#ffffff', [x, y, z]);
  const r = 0.042 * k;
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; anor(Y, x + Math.cos(a) * 0.072 * k, y + 0.066 * k, z + Math.sin(a) * 0.072 * k, r, Math.sin(a) * 0.5, -Math.cos(a) * 0.5); }
  anor(Y, x, y + 0.112 * k, z, r * 1.05, 0.2, 0.15);
}
/** Paxta shoxlari yoki nastarin */
export function guldasta(Y, x, y, z, tur = 'paxta', k = 1) {
  const rng = createRng(tur === 'paxta' ? 4 : 11);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, r = rng.range(0.03, tur === 'paxta' ? 0.13 : 0.19) * k, h = rng.range(0.12, 0.26) * k;
    const t = V(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r);
    Y.truba('barg', [V(x, y - 0.06 * k, z), V(x + Math.cos(a) * r * 0.35, y + h * 0.5, z + Math.sin(a) * r * 0.35), t], 0.0025, tur === 'paxta' ? '#5a4030' : '#4c6a34', 4, 4);
    if (tur === 'paxta') for (let j = 0; j < 5; j++) Y.qosh('gul', new THREE.IcosahedronGeometry(0.015 * k, 1).translate(t.x + rng.range(-0.016, 0.016) * k, t.y - j * 0.008 * k + rng.range(0, 0.03) * k, t.z + rng.range(-0.016, 0.016) * k), rng.pick(['#fbf3ea', '#f3e6dc', '#ffffff']));
    else {
      for (let j = 0; j < 34; j++) { const q = j / 34, w = (1 - q) * 0.036 * k; Y.qosh('gul', new THREE.OctahedronGeometry(0.0085 * k).translate(t.x + rng.range(-w, w), t.y - 0.03 * k + q * 0.11 * k, t.z + rng.range(-w, w)), rng.pick(['#b48ac8', '#a274ba', '#caa6da', '#9466ae'])); }
      bargQosh(Y, t.clone().add(V(0, -0.07 * k, 0)), a, 0.4, 0.08 * k, 0.05 * k, '#4f7434');
    }
  }
}
function bargQosh(Y, p, a, og, l, w, rang) {
  const c = Math.cos(a), s = Math.sin(a);
  Y.qosh('barg', sirt(2, 4, (u, v) => {
    const q = (u * 2 - 1) * Math.pow(Math.sin(Math.min(v * 1.05 + 0.02, 1) * Math.PI), 0.75) * w / 2;
    const r = Math.sin(og + v * 1.0) * l * v, y = Math.cos(og + v * 1.0) * l * v + Math.abs(u * 2 - 1) * 0.12 * w;
    return [p.x + c * r - s * q, p.y + y, p.z + s * r + c * q];
  }), rang);
}
/** Katta bargli o'simlik, naqshli chinni tuvakda; k — kattalik */
export function osimlik({ h = 1.25, tuvak = 'chinni', n = 64, seed = 3 } = {}) {
  const Y = new Yigma();
  const rng = createRng(seed);
  Y.aylanma(tuvak, [[0, 0], [0.12, 0], [0.13, 0.015], [0.185, 0.1], [0.2, 0.2], [0.17, 0.3], [0.155, 0.32], [0.175, 0.34], [0.175, 0.36], [0.155, 0.36], [0.145, 0.31]], 32, tuvak === 'chinni' ? '#ffffff' : '#a8603c');
  Y.aylanma('barg', [[0, 0.32], [0.15, 0.32]], 16, '#33241a');
  for (let s = 0; s < 5; s++) {
    const a = s * 1.257 + 0.4, e = rng.range(0.1, 0.24), t = h * rng.range(0.72, 1);
    const yol = new THREE.CatmullRomCurve3([V(0, 0.3, 0), V(Math.cos(a) * e * 0.35, 0.3 + (t - 0.3) * 0.5, Math.sin(a) * e * 0.35), V(Math.cos(a) * e, t, Math.sin(a) * e)]);
    Y.qosh('barg', new THREE.TubeGeometry(yol, 8, 0.009, 5), '#5d4a32');
    for (let i = 0; i < n / 5; i++) {
      const q = 0.42 + 0.58 * ((i + 0.5) / (n / 5));
      bargQosh(Y, yol.getPoint(q), i * 2.4 + s, rng.range(0.5, 1.0), rng.range(0.2, 0.3), rng.range(0.1, 0.14), rng.pick(['#2f5a28', '#3a6a2e', '#274e24', '#46773a']));
    }
  }
  return Y.tayyor();
}
/** Yorongul (qizil) loy tuvakda */
export function yorongul() {
  const Y = new Yigma();
  const rng = createRng(8);
  Y.aylanma('loy', [[0, 0], [0.09, 0], [0.13, 0.08], [0.14, 0.17], [0.125, 0.2], [0.145, 0.215], [0.145, 0.235], [0.12, 0.235], [0.115, 0.2]], 24, '#b0673f');
  for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt(i / 46) * 0.17; bargQosh(Y, V(Math.cos(a) * r * 0.5, 0.22 + (1 - i / 46) * 0.14, Math.sin(a) * r * 0.5), a, rng.range(0.6, 1.1), rng.range(0.09, 0.13), 0.09, rng.pick(['#4b7d36', '#3b6a2c', '#5a8d42'])); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = rng.range(0.03, 0.15), y = rng.range(0.38, 0.47); Y.truba('barg', [V(0, 0.25, 0), V(Math.cos(a) * r, y, Math.sin(a) * r)], 0.003, '#5a8d42', 2, 4); for (let j = 0; j < 10; j++) Y.qosh('gul', new THREE.IcosahedronGeometry(0.014, 0).translate(Math.cos(a) * r + rng.range(-0.025, 0.025), y + rng.range(-0.008, 0.02), Math.sin(a) * r + rng.range(-0.025, 0.025)), rng.pick(['#d21f26', '#e2383a', '#b8141f'])); }
  return Y.tayyor();
}

/** O'yma panel: ikki qatlam (qalinlik ko'rinsin) + to'q orqa. axis 'z' yoki 'x' ga qaragan */
function oyma(Y, [x, y, z], w, h, yaw = 0, { mat = 'oymaY', rang = YONG2, orqa = '#24140b', d = 0.012, k = 0.16 } = {}) {
  for (let i = 0; i < 2; i++) {
    const g = new THREE.PlaneGeometry(w, h);
    const U = g.attributes.uv;
    for (let j = 0; j < 4; j++) U.setXY(j, (U.getX(j) * w) / k, (U.getY(j) * h) / k);
    Y.qosh(mat, g.translate(0, 0, -i * d).rotateY(yaw).translate(x, y, z), i ? '#3d2212' : rang);
  }
  if (orqa) Y.qosh('yogoch', new THREE.PlaneGeometry(w, h).translate(0, 0, -d * 2).rotateY(yaw).translate(x, y, z), orqa);
}
export const joy = (Y, map, x, y, z, ry = 0, k = 1) => {
  const M = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(k, k, k));
  for (const [m, g] of map) Y.qosh(m, g.clone().applyMatrix4(M));
};

/** O'yma jurnal stoli (27): 1.25 × 0.78, h 0.42; ustida choynak, piyola, paxta, anorlar */
export function jurnalStoli() {
  const Y = new Yigma();
  const [W, D, H] = [1.25, 0.78, 0.42];
  Y.qosh('yogoch', metrUV(new RoundedBoxGeometry(W, 0.036, D, 2, 0.01)).translate(0, H - 0.018, 0), YONG2);
  for (const a of [-1, 1]) for (const c of [-1, 1]) Y.quti('yogoch', [a * (W / 2 - 0.065), (H - 0.036) / 2, c * (D / 2 - 0.065)], [0.07, H - 0.036, 0.07], YONG);
  for (const s of [-1, 1]) {
    Y.quti('yogoch', [0, H - 0.05, s * (D / 2 - 0.055)], [W - 0.2, 0.026, 0.03], YONG).quti('yogoch', [0, H - 0.158, s * (D / 2 - 0.055)], [W - 0.2, 0.016, 0.03], YONG);
    Y.quti('yogoch', [s * (W / 2 - 0.055), H - 0.05, 0], [0.03, 0.026, D - 0.2], YONG).quti('yogoch', [s * (W / 2 - 0.055), H - 0.158, 0], [0.03, 0.016, D - 0.2], YONG);
    oyma(Y, [0, H - 0.105, s * (D / 2 - 0.048)], W - 0.2, 0.1, s > 0 ? 0 : Math.PI, { orqa: null, k: 0.1 });
    oyma(Y, [s * (W / 2 - 0.048), H - 0.105, 0], D - 0.2, 0.1, (s * Math.PI) / 2, { orqa: null, k: 0.1 });
  }
  Y.aylanma('yogoch', [[0, 0], [0.15, 0], [0.165, 0.014], [0.16, 0.014], [0.146, 0.006], [0, 0.006]], 30, '#4a2a17', [-0.4, H, 0.12]);
  choynak(Y, -0.44, H + 0.007, 0.1, 0.92, 0.5);
  piyola(Y, -0.31, H + 0.007, 0.17, 0.85);
  vaza(Y, 0, H, -0.16, 0.8);
  guldasta(Y, 0, H + 0.2, -0.16, 'paxta', 0.95);
  mevali(Y, 0.4, H, 0.02, 0.95);
  return Y.tayyor();
}

/** O'yma suyanchiqli stul (50), yumshoq o'rindiq 0.47 */
export function stul() {
  const Y = new Yigma();
  for (const e of [-1, 1]) {
    Y.quti('yogoch', [e * 0.2, 0.215, 0.19], [0.042, 0.43, 0.042], YONG);
    Y.qosh('yogoch', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(e * 0.2, 0, -0.23), V(e * 0.2, 0.42, -0.2), V(e * 0.205, 0.72, -0.225), V(e * 0.21, 0.98, -0.285)]), 10, 0.022, 7), YONG);
    Y.quti('yogoch', [e * 0.2, 0.41, 0], [0.034, 0.06, 0.4], YONG);
    Y.quti('yogoch', [0, 0.41, e * 0.195], [0.4, 0.06, 0.034], YONG);
  }
  Y.qosh('mato', yumshoq(0.44, 0.07, 0.42, 0.03, 0.012).translate(0, 0.45, 0.01), '#fff4e2');
  Y.qosh('yogoch', sirt(8, 1, (u, v) => [-0.225 + u * 0.45, 0.93 + v * 0.1 + Math.sin(u * Math.PI) * 0.02 * v, -0.262 - v * 0.03 - Math.sin(u * Math.PI) * 0.025]), YONG2);
  Y.qosh('yogoch', sirt(8, 1, (u, v) => [0.225 - u * 0.45, 0.93 + v * 0.1 + Math.sin(u * Math.PI) * 0.02 * v, -0.287 - v * 0.03 - Math.sin(u * Math.PI) * 0.025]), YONG);
  Y.quti('yogoch', [0, 1.035, -0.31], [0.4, 0.014, 0.03], YONG2).quti('yogoch', [0, 0.56, -0.21], [0.4, 0.05, 0.026], YONG);
  for (const q of [0, 1]) Y.qosh('oymaY', sirt(8, 6, (u, v) => { const a = q ? 1 - u : u; return [-0.195 + a * 0.39, 0.585 + v * 0.35, -0.21 - v * v * 0.055 - Math.sin(a * Math.PI) * 0.018 - q * 0.014]; }, (u, v) => [u * 2.4, v * 2.2]), q ? YONG : YONG2);
  return Y.tayyor();
}

/** Ovqat stoli (50): 0.98 × 1.3, h 0.76, naqshli dasturxon, meva va gul */
export function ovqatStoli() {
  const Y = new Yigma();
  Y.qosh('yogoch', metrUV(new RoundedBoxGeometry(0.98, 0.045, 1.3, 2, 0.012)).translate(0, 0.7375, 0), YONG2);
  for (const a of [-1, 1]) {
    for (const c of [-1, 1]) Y.quti('yogoch', [a * 0.42, 0.355, c * 0.58], [0.08, 0.71, 0.08], YONG);
    Y.quti('yogoch', [a * 0.42, 0.665, 0], [0.03, 0.09, 1.1], YONG).quti('yogoch', [0, 0.665, a * 0.58], [0.78, 0.09, 0.03], YONG);
  }
  Y.qosh('gilamcha', new THREE.PlaneGeometry(1.0, 0.36).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0.7615, 0));
  vaza(Y, -0.36, 0.76, 0.02, 0.95);
  guldasta(Y, -0.36, 0.76 + 0.24, 0.02, 'nastarin', 1.15);
  mevali(Y, -0.33, 0.76, 0.33, 0.8);
  choynak(Y, 0.33, 0.76, 0.02, 1, 2.2);
  return Y.tayyor();
}

/** Osh (50): chinni lagan, guruch donalari, sabzi, go'sht, sarimsoq */
export function taom(tur = 'osh') {
  const Y = new Yigma();
  const rng = createRng(6);
  Y.aylanma('chinni', [[0, 0], [0.07, 0], [0.075, 0.006], [0.12, 0.016], [0.15, 0.028], [0.148, 0.03], [0.115, 0.02], [0, 0.012]], 40);
  if (tur === 'lagmon') {
    Y.aylanma('ovqat', [[0, 0.024], [0.112, 0.024]], 28, '#a83c18');
    for (let i = 0; i < 26; i++) { const a = rng.range(0, 6.28), r = rng.range(0.02, 0.08), b = a + rng.range(1, 2.6); Y.truba('ovqat', [V(Math.cos(a) * r, 0.026, Math.sin(a) * r), V(Math.cos((a + b) / 2) * r * 1.1, 0.036 + rng.range(0, 0.012), Math.sin((a + b) / 2) * r * 1.1), V(Math.cos(b) * r, 0.026, Math.sin(b) * r)], 0.0034, '#f0d9a4', 8, 5); }
    for (let i = 0; i < 30; i++) { const a = rng.range(0, 6.28), r = rng.range(0, 0.09); Y.quti('ovqat', [Math.cos(a) * r, 0.04, Math.sin(a) * r], [0.014, 0.008, 0.012], rng.pick(['#c4301c', '#5c8a34', '#6a3a20', '#d8832c']), { ry: a, rx: 0.3 }); }
  } else if (tur === 'tuxum') {
    Y.aylanma('ovqat', [[0, 0.03], [0.07, 0.028], [0.098, 0.018]], 22, '#f4e6b0');
    for (const [x, z] of [[-0.03, 0.01], [0.035, -0.02]]) Y.aylanma('ovqat', [[0, 0.046], [0.016, 0.042], [0.024, 0.03]], 14, '#f0a21c', [x, 0, z]);
    for (let i = 0; i < 20; i++) Y.quti('ovqat', [rng.range(-0.07, 0.07), 0.031, rng.range(-0.07, 0.07)], [0.007, 0.003, 0.004], '#4d8030', { ry: i });
  } else {
    Y.aylanma('ovqat', [[0, 0.056], [0.05, 0.05], [0.09, 0.032], [0.112, 0.016]], 24, '#d79a44');
    const y = (r) => 0.056 - Math.pow(r / 0.112, 2) * 0.038;
    for (let i = 0; i < 420; i++) { const a = i * 2.4, r = Math.sqrt(i / 420) * 0.11; Y.qosh('ovqat', new THREE.OctahedronGeometry(0.0034).scale(2.3, 0.8, 0.85).rotateY(rng.range(0, 6)).translate(Math.cos(a) * r, y(r) + 0.001, Math.sin(a) * r), rng.pick(['#eec06a', '#f4d08a', '#e2a848', '#f8dca4'])); }
    for (let i = 0; i < 46; i++) { const a = i * 2.4, r = rng.range(0.01, 0.1); Y.quti('ovqat', [Math.cos(a) * r, y(r) + 0.004, Math.sin(a) * r], [0.03, 0.0042, 0.0042], rng.pick(['#e8791c', '#d9630f', '#f09030']), { ry: rng.range(0, 3), rz: rng.range(-0.2, 0.2) }); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05; Y.qosh('ovqat', new THREE.IcosahedronGeometry(0.017, 1).scale(1.3, 0.8, 1).rotateY(i).translate(Math.cos(a) * 0.042, 0.06, Math.sin(a) * 0.042), rng.pick(['#4e2a16', '#5e3319', '#442210'])); }
    Y.aylanma('ovqat', [[0, 0.056], [0.021, 0.06], [0.025, 0.072], [0.016, 0.086], [0.005, 0.094], [0.004, 0.108], [0, 0.108]], 12, '#eadfc6');
  }
  return Y.tayyor();
}

/** Karavot (49): 1.72 × 2.15, yumshoq bosh, oq choyshab, to'qima yopinchiq popukli, yostiqlar */
export function karavot() {
  const Y = new Yigma();
  Y.qosh('mato', yumshoq(1.76, 0.3, 2.16, 0.05).translate(0, 0.19, 0));
  Y.qosh('mato', yumshoq(1.86, 0.98, 0.13, 0.055).translate(0, 0.6, -1.1));
  for (const x of [-0.8, 0.8]) for (const z of [-0.95, 0.95]) Y.quti('yogoch', [x, 0.025, z], [0.09, 0.05, 0.09], '#3a2216');
  Y.qosh('choyshab', yumshoq(1.66, 0.22, 2.04, 0.08, 0.012).translate(0, 0.44, 0.03));
  return Y.tayyor();
}

/** Karavot yopinchig'i alohida: yotganda o'rniga gavda shaklidagisi chiqadi (yopinchiq.js). popuk — faqat shokilalar */
export function yopinchiq(popuklar) {
  const Y = new Yigma();
  // ustida tekis, yonlaridan va oyoq tomondan osiladi
  const [bw, zl] = [0.86, 1.1];
  const top = 0.572;
  const osil = 0.34;
  if (!popuklar) Y.qosh('toqima', sirt(56, 40, (u, v) => {
    const a = (u * 2 - 1) * (bw + osil), b = -0.28 + v * (zl + 0.28 + osil);
    const dx = Math.max(0, Math.abs(a) - bw), dz = Math.max(0, b - zl);
    const x = Math.sign(a) * (Math.min(Math.abs(a), bw) + Math.min(dx, 0.03) + dx * 0.05), z = Math.min(b, zl) + Math.min(dz, 0.03) + dz * 0.05;
    const tush = Math.max(dx, dz);
    const burma = Math.min(1, tush * 5) * 0.012;
    return [x + (dx > 0 ? Math.sin(b * 17) * burma * Math.sign(a) : 0), top + 0.012 * Math.cos(a * 1.4) - (tush > 0.02 ? tush - 0.01 : tush * tush * 25) + (tush ? 0 : Math.sin(a * 6 + b * 3) * 0.003), z + (dz > 0 ? Math.sin(a * 17) * burma : 0)];
  }, (u, v) => [u * 2.4, v * 1.72]));
  if (!popuklar) return Y.tayyor();
  const py = top - osil + 0.02;
  popuk(Y, 'mato', V(-bw - 0.02, py, zl + 0.05), V(bw + 0.02, py, zl + 0.05), 0.09, '#f4e6cf', 70);
  for (const e of [-1, 1]) popuk(Y, 'mato', V(e * (bw + 0.05), py, -0.26), V(e * (bw + 0.05), py, zl), 0.09, '#f4e6cf', 56);
  return Y.tayyor();
}

/** Uxlash yostig'i (q — tomoni); ez — bosh og'irligidan ezilgan holati */
export function uxlashYostiq(q, ez) {
  const Y = new Yigma();
  if (ez) Y.qosh('choyshab', yumshoq(0.72, 0.1, 0.46, 0.048, 0.012).rotateX(0.1).translate(q * 0.4, 0.578, -0.84));
  else Y.qosh('choyshab', yumshoq(0.7, 0.16, 0.44, 0.075, 0.03).rotateX(0.42).translate(q * 0.4, 0.66, -0.82));
  return Y.tayyor();
}
/** Karavotdagi bezak yostiqlar: q = -1 chap, 0 o'rta, 1 o'ng (shu tomonda yotilganda olinadi) */
export function karavotYostiq(q) {
  const Y = new Yigma();
  if (q) yostiqQoy(Y, 'ikat', 0.46, 0.42, 0.16, [q * 0.43, 0.74, -0.56], { ox: -0.42, ry: -q * 0.1 });
  else yostiqQoy(Y, 'sozanaY', 0.5, 0.3, 0.14, [0, 0.69, -0.41], { ox: -0.42, hosh: '#8d1f1c' });
  return Y.tayyor();
}

/** O'yma tumbochka (49), h 0.62 */
export function tumbochka() {
  const Y = new Yigma();
  Y.quti('yogoch', [0, 0.36, 0], [0.5, 0.44, 0.4], YONG).qosh('yogoch', metrUV(new RoundedBoxGeometry(0.55, 0.03, 0.45, 2, 0.008)).translate(0, 0.605, 0), YONG2);
  for (const a of [-1, 1]) for (const c of [-1, 1]) Y.quti('yogoch', [a * 0.235, 0.075, c * 0.185], [0.045, 0.15, 0.045], YONG);
  for (const y of [0.26, 0.47]) {
    Y.quti('yogoch', [0, y, 0.205], [0.45, 0.19, 0.014], YONG2);
    oyma(Y, [0, y, 0.232], 0.37, 0.13, 0, { k: 0.13, d: 0.007 });
    for (const [dx, dy, w, h] of [[0, 0.08, 0.41, 0.03], [0, -0.08, 0.41, 0.03], [-0.2, 0, 0.03, 0.19], [0.2, 0, 0.03, 0.19]]) Y.quti('yogoch', [dx, y + dy, 0.218], [w, h, 0.034], YONG2);
    Y.shar('jez', [0, y, 0.246], 0.013, '#d9ad5a', 10, 7);
  }
  return Y.tayyor();
}
/** Teshikli jez tagli stol chirog'i (49) */
export function stolChirogi() {
  const Y = new Yigma();
  Y.aylanma('jez', [[0, 0], [0.07, 0], [0.072, 0.015], [0.05, 0.024]], 24, '#b98a45');
  const kes = Array.from({ length: 11 }, (_, i) => { const a = -1.15 + (i / 10) * 2.35; return [Math.cos(a) * 0.11, 0.13 + Math.sin(a) * 0.115]; });
  const g = new THREE.LatheGeometry(kes.map(([r, h]) => new THREE.Vector2(r, h)), 28);
  const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 8, U.getY(i) * 2.6);
  Y.qosh('oymaJ', g, '#c9954a');
  Y.shar('nur', [0, 0.13, 0], 0.075, '#ffb45c', 14, 10);
  Y.aylanma('jez', [[0.045, 0.235], [0.016, 0.25], [0.012, 0.3]], 14, '#b98a45');
  Y.aylanma('soya', [[0.19, 0.29], [0.155, 0.5]], 30);
  return Y.tayyor();
}
/** Torsher (27): ingichka jez oyoq, zig'ir qalpoq */
export function torsher() {
  const Y = new Yigma();
  Y.aylanma('jez', [[0, 0], [0.15, 0], [0.152, 0.012], [0.02, 0.026], [0.011, 0.04], [0.011, 1.42]], 24, '#9a7440');
  Y.aylanma('soya', [[0.22, 1.32], [0.18, 1.62]], 34);
  Y.shar('nur', [0, 1.45, 0], 0.045, '#ffd9a0', 10, 8);
  return Y.tayyor();
}
/** Qandil (27): teshikli jez silindr, ichida yorug' qalpoq; y = 0 — shift */
export function qandil(r = 0.33, h = 0.3, l = 0.28) {
  const Y = new Yigma();
  Y.aylanma('jez', [[0, -0.001], [0.07, -0.001], [0.065, -0.03], [0.012, -0.04], [0.008, -0.05], [0.008, -l]], 20, '#a87c3c');
  const g = new THREE.CylinderGeometry(r, r, h, 48, 1, true).translate(0, -l - h / 2, 0);
  const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 13, U.getY(i) * 1.9);
  Y.qosh('oymaJ', g, '#c08d46');
  for (const y of [0, -h]) Y.qosh('jez', new THREE.TorusGeometry(r, 0.012, 8, 48).rotateX(Math.PI / 2).translate(0, -l + y, 0), '#b5853f');
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; Y.truba('jez', [V(0, -l + 0.02, 0), V(Math.cos(a) * r, -l, Math.sin(a) * r)], 0.006, '#a87c3c', 2, 5); }
  Y.qosh('soya', new THREE.CylinderGeometry(r * 0.86, r * 0.86, h * 0.86, 36, 1, true).translate(0, -l - h / 2, 0));
  Y.aylanma('soya', [[0.0, -l - h * 0.93], [r * 0.86, -l - h * 0.93]], 36);
  return Y.tayyor();
}
/** Sharqona fonus (50): qirrali jez, teshikli; y = 0 — osma nuqta */
export function fonus(l = 0.55) {
  const Y = new Yigma();
  Y.aylanma('jez', [[0, -0.001], [0.06, -0.001], [0.05, -0.025], [0.006, -0.035], [0.006, -l + 0.02]], 14, '#a87c3c');
  Y.aylanma('jez', [[0.008, -l + 0.03], [0.05, -l], [0.055, -l - 0.012], [0.1, -l - 0.055], [0.115, -l - 0.06]], 12, '#b98a45');
  const g = new THREE.LatheGeometry([[0.1, -l - 0.3], [0.128, -l - 0.24], [0.132, -l - 0.18], [0.128, -l - 0.11], [0.112, -l - 0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
  const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 8, U.getY(i) * 2.4);
  Y.qosh('oymaJ', g, '#c9954a');
  Y.aylanma('jez', [[0.112, -l - 0.3], [0.1, -l - 0.315], [0.05, -l - 0.35], [0.012, -l - 0.365], [0.016, -l - 0.385], [0, -l - 0.4]], 12, '#b98a45');
  Y.aylanma('soya', [[0.07, -l - 0.29], [0.1, -l - 0.18], [0.08, -l - 0.07]], 14);
  return Y.tayyor();
}

/** Balkon panjarasi (52): qora temir, sakkiz qirrali yulduz to'ri; X bo'ylab, uzunligi L, h 1.08 */
export function panjaraTemir(L) {
  const Y = new Yigma();
  const T = '#1d1a18';
  Y.qosh('temir', new RoundedBoxGeometry(L, 0.05, 0.075, 2, 0.015).translate(0, 1.055, 0), T);
  for (const y of [0.09, 0.9]) Y.quti('temir', [0, y, 0], [L, 0.028, 0.03], T);
  const nT = Math.max(2, Math.round(L / 1.35) + 1);
  for (let i = 0; i < nT; i++) { const x = -L / 2 + 0.025 + (i * (L - 0.05)) / (nT - 1); Y.quti('temir', [x, 0.53, 0], [0.05, 1.06, 0.05], T).quti('temir', [x, 0.02, 0], [0.09, 0.04, 0.09], T); }
  const n = Math.max(1, Math.round(L / 0.39));
  const k = L / n;
  const kh = 0.39;
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    const [cx, cy] = [-L / 2 + (i + 0.5) * k, 0.105 + (j + 0.5) * kh];
    const ch = (x0, y0, x1, y1) => { const l = Math.hypot(x1 - x0, y1 - y0); Y.quti('temir', [cx + (x0 + x1) / 2, cy + (y0 + y1) / 2, 0], [l + 0.008, 0.014, 0.02], T, { rz: Math.atan2(y1 - y0, x1 - x0) }); };
    const [R, r] = [0.142, 0.1];
    for (let q = 0; q < 8; q++) { const a = (q * Math.PI) / 4, b = a + Math.PI / 8, c = a + Math.PI / 4; ch(Math.cos(a) * R, Math.sin(a) * R, Math.cos(b) * r, Math.sin(b) * r); ch(Math.cos(b) * r, Math.sin(b) * r, Math.cos(c) * R, Math.sin(c) * R); }
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ch(a * R, b * R, a * (a ? k / 2 : 0), b * kh / 2);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = R * 0.707; ch(a * p, b * p, a * (k / 2 - 0.035), b * (kh / 2)); ch(a * p, b * p, a * k / 2, b * (kh / 2 - 0.035)); }
  }
  for (let i = 0; i < n * 2; i++) Y.quti('temir', [-L / 2 + ((i + 0.5) * k) / 2, 0.965, 0], [0.014, 0.13, 0.014], T);
  return Y.tayyor();
}
/** Devordagi so'zana (46): ozgina to'lqinli mato, yog'och tayoqcha; markazi y = 0, z = 0 devor */
export function sozana(w = 2.1, h = 1.4) {
  const Y = new Yigma();
  Y.qosh('sozana', sirt(30, 12, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0.02 + Math.sin(u * 21) * 0.004 * (1.2 - v) + Math.sin(u * 7 + v * 3) * 0.004]));
  Y.quti('yogoch', [0, h / 2 + 0.012, 0.018], [w + 0.08, 0.024, 0.024], YONG);
  return Y.tayyor();
}
