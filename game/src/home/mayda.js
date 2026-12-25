import * as THREE from 'three';
import { Yigma } from '../world/city/jihoz.js';
import { joy, piyola, vaza, choynak, osimlik } from './buyum.js';

// Uydagi mayda jonli narsalar: kitoblar, idishlar, sochiqlar, shippaklar, vannadagi idishchalar.
// Hammasi qo'zg'almas va uyning umumiy bo'laklariga qo'shiladi: chizish soni oshmaydi.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const MUQOVA = ['#7d2b26', '#28536b', '#c79a3e', '#2f5d46', '#e6dcc4', '#5b3a5e', '#b4552f', '#1f2f4a', '#8fa79a', '#a83a4a'];
const tasodif = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** Bitta kitob: muqova, sahifalar, muqovadagi tilla chiziq. Orqasi +Z ga qaraydi, tagida turadi */
function kitob(Y, x, w, h, d, rang, rz = 0) {
  const K = new Yigma();
  for (const e of [-1, 1]) K.quti('gul', [e * (w / 2 - 0.0015), h / 2, 0], [0.003, h, d], rang);
  K.quti('gul', [0, h / 2, d / 2 - 0.002], [w, h, 0.004], rang);
  K.quti('gul', [0, h / 2, -0.003], [w - 0.006, h - 0.008, d - 0.008], '#efe6d2');
  for (const q of [0.16, 0.8]) K.quti('jez', [0, h * q, d / 2 + 0.0004], [w * 0.8, 0.004, 0.001], '#d9b25e');
  const M = new THREE.Matrix4().makeRotationZ(rz).setPosition(x, 0, 0);
  for (const [m, g] of K.tayyor()) Y.qosh(m, g.applyMatrix4(M));
}
/** Tik terilgan kitoblar qatori: uzunlik L, oxirgisi qiyshaygan */
function kitoblar(L, seed = 5) {
  const Y = new Yigma(), r = tasodif(seed);
  let x = -L / 2;
  while (x < L / 2 - 0.07) {
    const w = 0.018 + r() * 0.026, h = 0.17 + r() * 0.075;
    kitob(Y, x + w / 2, w, h, 0.125 + r() * 0.03, MUQOVA[Math.floor(r() * MUQOVA.length)]);
    x += w + 0.0015;
  }
  kitob(Y, x + 0.045, 0.024, 0.2, 0.14, MUQOVA[seed % MUQOVA.length], 0.19);
  return Y.tayyor();
}
/** Yotiq kitoblar uyumi */
function uyum(n, seed = 3) {
  const Y = new Yigma(), r = tasodif(seed);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const h = 0.02 + r() * 0.016, w = 0.2 - i * 0.012, d = 0.145 - i * 0.006, ry = (r() - 0.5) * 0.4, c = MUQOVA[Math.floor(r() * MUQOVA.length)];
    Y.quti('gul', [0, y + h / 2, 0], [w - 0.008, h - 0.006, d - 0.008], '#efe6d2', { ry });
    for (const e of [0.0015, h - 0.0015]) Y.quti('gul', [0, y + e, 0], [w, 0.003, d], c, { ry });
    y += h;
  }
  return Y.tayyor();
}
/** Osilgan sochiq: burmali, pastida popukli hoshiya. Yuzi +Z ga */
function sochiq(w, h, rang, hoshiya) {
  const Y = new Yigma();
  const g = new THREE.PlaneGeometry(w, h, 18, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), q = 0.5 - p.getY(i) / h;
    p.setXYZ(i, x * (1 - 0.06 * q), p.getY(i) - h / 2, Math.sin((x / w) * 15) * 0.009 * (0.35 + q) + 0.012);
  }
  g.computeVertexNormals();
  Y.qosh('choyshab', g, rang);
  for (const [q, t] of [[0.8, 0.022], [0.87, 0.008]]) {
    const b = new THREE.PlaneGeometry(w * 0.95, t, 18, 1), s = b.attributes.position;
    for (let i = 0; i < s.count; i++) s.setXYZ(i, s.getX(i), s.getY(i) - h * q, Math.sin((s.getX(i) / w) * 15) * 0.009 * (0.35 + q) + 0.0145);
    b.computeVertexNormals();
    Y.qosh('choyshab', b, hoshiya);
  }
  for (let i = 0; i < 22; i++) Y.quti('choyshab', [(-0.5 + (i + 0.5) / 22) * w * 0.94, -h - 0.012, Math.sin(((i + 0.5) / 22 - 0.5) * 15) * 0.011 + 0.012], [0.004, 0.026, 0.003], hoshiya);
  return Y.tayyor();
}
/** Bankadagi don-dun: shisha idish o'rnida to'la rang, yog'och qopqoq */
const banka = (Y, x, y, z, r, h, rang) => Y
  .aylanma('ovqat', [[0, 0], [r, 0], [r * 1.04, 0.006], [r * 1.04, h * 0.86], [r * 0.9, h]], 20, rang, [x, y, z])
  .aylanma('yogoch', [[0, 0], [r * 0.98, 0], [r * 0.98, 0.02], [0, 0.022]], 20, '#b98350', [x, y + h, z])
  .quti('gul', [x, y + h * 0.45, z + r * 1.03], [r * 0.95, h * 0.3, 0.004], '#f6efe0');
const kosa = (Y, x, y, z, r, rang) => Y.aylanma('ovqat', [[0, 0], [r * 0.45, 0], [r * 0.5, 0.006], [r * 0.9, r * 0.45], [r, r * 0.72], [r * 0.95, r * 0.72], [r * 0.82, r * 0.45], [0, 0.012]], 28, rang, [x, y, z]);
const shisha = (Y, x, y, z, r, h, rang, qop) => Y
  .aylanma('ovqat', [[0, 0], [r, 0], [r, h * 0.72], [r * 0.45, h * 0.84], [r * 0.42, h * 0.9]], 18, rang, [x, y, z])
  .aylanma('ovqat', [[0, h * 0.88], [r * 0.52, h * 0.88], [r * 0.52, h], [0, h]], 14, qop, [x, y, z]);
/** Bir juft shippak yoki tufli, uchi +Z ga */
function oyoqKiyim(rang, ich, yopiq) {
  const Y = new Yigma();
  for (const e of [-1, 1]) {
    const x = e * 0.06, tag = new THREE.CapsuleGeometry(0.038, 0.17, 4, 12).rotateX(Math.PI / 2).scale(1, 0.24, 1).translate(x, 0.012, 0);
    Y.qosh('mato', tag, ich);
    Y.qosh('mato', new THREE.SphereGeometry(0.047, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.95, yopiq ? 1.15 : 0.95, 1.75).translate(x, 0.012, 0.055), rang);
    if (yopiq) Y.qosh('mato', new THREE.CylinderGeometry(0.04, 0.042, 0.07, 14, 1, true).scale(1, 1, 1.5).translate(x, 0.045, -0.055), rang);
  }
  return Y.tayyor();
}

export function maydaNarsalar(Y, b, m, ay) {
  const qoy = (map, x, y, z, ry = 0, k = 1) => joy(Y, map, x, ay + y, z, ry, k);
  // ---- oshxona peshtaxtasi (usti 0.9)
  qoy(kitoblar(0.2, 9), 11.36, 0.9, -10.82);
  shisha(Y, 11.92, ay + 0.9, -10.84, 0.03, 0.2, '#dfe9d8', '#8a6a42');
  Y.quti('gul', [12.02, ay + 0.912, -10.8], [0.09, 0.024, 0.055], '#f0c95a', { ry: 0.2 });
  Y.aylanma('chinni', [[0, 0], [0.05, 0], [0.058, 0.01], [0.055, 0.14], [0.05, 0.14], [0.046, 0.02]], 22, '#ffffff', [13.86, ay + 0.9, -10.8]);
  for (let i = 0; i < 6; i++) { // idishdagi qoshiq va cho'michlar
    const a = i * 1.05, u = V(13.86 + Math.cos(a) * 0.05, ay + 1.13 + (i % 3) * 0.025, -10.8 + Math.sin(a) * 0.045), yog = i % 2;
    Y.truba(yog ? 'yogoch' : 'jez', [V(13.86, ay + 0.95, -10.8), u], 0.0055, yog ? '#c08a55' : '#d8b16a', 2, 6);
    Y.qosh(yog ? 'yogoch' : 'jez', new THREE.SphereGeometry(0.024, 10, 7).scale(1, 1.4, 0.4).rotateY(a).translate(u.x, u.y + 0.025, u.z), yog ? '#c08a55' : '#d8b16a');
  }
  for (let i = 0; i < 6; i++) Y.aylanma('ovqat', [[0, 0], [0.07, 0], [0.125, 0.014], [0.122, 0.018], [0.07, 0.006], [0, 0.006]], 30, i % 2 ? '#f7f4ec' : '#dce6ef', [15.62, ay + 0.9 + i * 0.011, -10.72]);
  kosa(Y, 15.62, ay + 0.972, -10.72, 0.085, '#f7f4ec'); kosa(Y, 15.62, ay + 0.99, -10.72, 0.085, '#7fa3b8');
  kosa(Y, 14.0, ay + 0.9, -10.52, 0.115, '#d9b38a');
  for (let i = 0; i < 5; i++) Y.shar('ovqat', [14.0 + Math.cos(i * 1.4) * 0.05, ay + 0.955 + (i === 4 ? 0.04 : 0), -10.52 + Math.sin(i * 1.4) * 0.05], 0.036, i % 2 ? '#f0c02e' : '#e6a92a', 14, 10);
  // duxovka tutqichidagi sochiq, yonidagi ilgichda ikkinchisi
  qoy(sochiq(0.2, 0.36, '#f4ecdc', '#b8322a'), 14.4, 0.682, -10.262);
  // ---- oshxona g'arbiy devori: ikki tokcha, ilgichda sochiq va cho'michlar
  for (const [y, L] of [[1.42, 1.7], [1.86, 1.7]]) {
    Y.quti('yogoch', [11.17, ay + y, -7.9], [0.22, 0.032, L], '#a8713f');
    for (const e of [-1, 1]) Y.quti('jez', [11.15, ay + y - 0.06, -7.9 + e * (L / 2 - 0.15)], [0.17, 0.012, 0.014], '#c79a55').quti('jez', [11.072, ay + y - 0.05, -7.9 + e * (L / 2 - 0.15)], [0.012, 0.1, 0.014], '#c79a55');
  }
  const T = new Yigma(); // tokcha +Z ga qarab yig'iladi, keyin devorga buriladi
  const DON = ['#e9d9b0', '#8c4a2a', '#f3ede0', '#c9a24a', '#6f3b20'];
  for (let i = 0; i < 5; i++) banka(T, -0.72 + i * 0.125, 0, 0, 0.046, 0.12 + (i % 3) * 0.025, DON[i]);
  choynak(T, 0.12, 0, 0, 0.8, 0.5); piyola(T, 0.33, 0, 0.02, 1); piyola(T, 0.43, 0, -0.02, 1);
  for (let i = 0; i < 4; i++) kosa(T, 0.66, i * 0.02, 0, 0.09, i % 2 ? '#f7f4ec' : '#c8775a');
  for (let i = 0; i < 3; i++) { const g = new Yigma(); g.aylanma('chinni', [[0, 0], [0.05, 0], [0.12, 0.018], [0.118, 0.023], [0.05, 0.007], [0, 0.007]], 30); T.qosh('chinni', g.tayyor().get('chinni').rotateX(Math.PI / 2 - 0.16).translate(-0.62 + i * 0.26, 0.44 + 0.122, -0.055)); }
  vaza(T, 0.2, 0.44, 0, 0.7);
  qoy(T.tayyor(), 11.18, 1.437, -7.9, Math.PI / 2);
  qoy(kitoblar(0.26, 21), 11.17, 1.877, -8.55, Math.PI / 2);
  Y.truba('jez', [V(11.09, ay + 1.2, -8.6), V(11.12, ay + 1.2, -7.9), V(11.09, ay + 1.2, -7.2)], 0.008, '#c79a55', 8, 7);
  qoy(sochiq(0.3, 0.5, '#e9dcc3', '#28536b'), 11.12, 1.205, -8.3, Math.PI / 2);
  qoy(sochiq(0.24, 0.42, '#c8553f', '#f4ecdc'), 11.12, 1.205, -7.92, Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const z = -7.6 + i * 0.13;
    Y.truba('temir', [V(11.125, ay + 1.21, z), V(11.13, ay + 0.95, z)], 0.005, '#c9cdd2', 2, 6);
    Y.qosh(i === 1 ? 'temir' : 'yogoch', new THREE.SphereGeometry(0.036, 14, 9).scale(0.45, 1.15, 1).translate(11.135, ay + 0.92, z), i === 1 ? '#c9cdd2' : '#b57d49');
  }
  // ---- mehmonxona: TV devoridagi kitob tokchasi va deraza tokchasidagi uyum
  for (const y of [1.3, 1.72]) {
    Y.quti('yogoch', [16.92, ay + y, 1.82], [1.16, 0.03, 0.22], '#7a4a2a');
    for (const e of [-1, 1]) Y.quti('jez', [16.92 + e * 0.42, ay + y - 0.05, 1.925], [0.014, 0.09, 0.012], '#c79a55').quti('jez', [16.92 + e * 0.42, ay + y - 0.02, 1.84], [0.014, 0.01, 0.17], '#c79a55');
  }
  qoy(kitoblar(0.5, 13), 17.14, 1.315, 1.83, Math.PI);
  qoy(uyum(4, 8), 16.6, 1.315, 1.82, 0.1);
  qoy(kitoblar(0.36, 33), 16.62, 1.735, 1.83, Math.PI);
  vaza(Y, 17.02, ay + 1.735, 1.82, 0.72);
  qoy(osimlik({ h: 0.8, seed: 9, n: 40 }), 17.32, 1.735, 1.82, 0, 0.3);
  qoy(uyum(3, 17), 17.83, 0.355, 0.75, 1.3);
  piyola(Y, 17.83, ay + 0.355, 0.42, 1.05);
  qoy(osimlik({ h: 0.9, seed: 14, n: 45 }), 17.83, 0.355, -1.5, 0, 0.36);
  // ---- yotoqxona: tumbochkada kitob va ko'zoynak, gilam chetida shippaklar
  qoy(uyum(2, 11), 7.36, 0.62, -10.5, 0.25);
  piyola(Y, 9.84, ay + 0.62, -10.5, 0.95);
  for (const e of [-1, 1]) Y.qosh('temir', new THREE.TorusGeometry(0.019, 0.0018, 5, 20).translate(e * 0.022, 0, 0).rotateX(-1.3).translate(7.36, ay + 0.69, -10.46), '#3a2a22');
  qoy(oyoqKiyim('#a8453a', '#e8d8bf', false), 7.45, 0.015, -8.72, 0.25);
  qoy(oyoqKiyim('#33506b', '#d9ccb4', false), 9.75, 0.015, -8.72, -0.3);
  // ---- dahliz: poyabzal tokchasi va ilgichdagi sharf
  for (const [y, z, r, c] of [[0.115, -2.02, '#2b2522', '#8a7358'], [0.115, -1.7, '#8c4a2c', '#d8c2a0'], [0.32, -1.46, '#e8e4dc', '#c9c2b6'], [0.32, -1.86, '#7a2f36', '#e8d8bf']]) qoy(oyoqKiyim(r, c, true), 6.27, y, z, Math.PI / 2);
  qoy(sochiq(0.17, 0.72, '#b8322a', '#f0c95a'), 6.285, 1.71, -1.873, Math.PI / 2);
  // ---- hammom
  Y.aylanma('ovqat', [[0, 0], [0.03, 0], [0.034, 0.09], [0.03, 0.09], [0.026, 0.01]], 18, '#e8eef0', [8.78, ay + 0.787, 0.7]);
  for (const [e, c] of [[-1, '#3f8f9a'], [1, '#d8574a']]) { Y.truba('ovqat', [V(8.78, ay + 0.8, 0.7), V(8.78 + e * 0.012, ay + 0.96, 0.7 + e * 0.022)], 0.0035, c, 2, 6); Y.quti('ovqat', [8.78 + e * 0.012, ay + 0.965, 0.7 + e * 0.024], [0.011, 0.028, 0.011], '#ffffff'); }
  for (const [x, z, r, h, c, q] of [[6.2, 1.8, 0.034, 0.2, '#e7b06a', '#7a4a2a'], [6.29, 1.83, 0.03, 0.17, '#7fb0a8', '#f4f1ea'], [6.37, 1.82, 0.032, 0.22, '#f1ece2', '#c25b4a']]) shisha(Y, x, ay + 0.05, z, r, h, c, q);
  for (let i = 0; i < 3; i++) Y.qosh('choyshab', new THREE.CapsuleGeometry(0.045, 0.27, 5, 14).rotateX(Math.PI / 2).scale(1.6, 0.75, 1).translate(8.6, ay + 0.9 + i * 0.066, 1.5), ['#6a989b', '#f4ecdc', '#d9a08a'][i]);
  Y.quti('toqima', [8.02, ay + 0.012, 0.37], [0.5, 0.022, 0.84], '#dfe7e2');
}

/** Muzlatgich eshigi: chok, magnitlar, eslatma qog'ozi, bolalarcha rasm (eshik guruhiga, u bilan ochiladi) */
export function eshikBezak(w) {
  const Y = new Yigma();
  Y.quti('temir', [w / 2, 1.26, 0.061], [w - 0.01, 0.008, 0.003], '#8d949a');
  const z = 0.063;
  for (const [x, y, ww, h, c, rz] of [[0.2, 1.62, 0.13, 0.17, '#fff6dc', 0.05], [0.4, 1.58, 0.1, 0.1, '#ffe07a', -0.08], [0.24, 1.42, 0.15, 0.1, '#f4f7fa', -0.03]]) Y.quti('gul', [x, y, z], [ww, h, 0.002], c, { rz });
  for (let i = 0; i < 4; i++) Y.quti('gul', [0.4, 1.605 - i * 0.017, z + 0.0015], [0.07 - (i % 2) * 0.02, 0.003, 0.001], '#5a6a7a', { rz: -0.08 });
  Y.quti('gul', [0.24, 1.4, z + 0.0015], [0.14, 0.03, 0.001], '#6aa35a', { rz: -0.03 }).shar('gul', [0.28, 1.445, z], 0.011, '#f0b42f');
  // yurakcha
  Y.shar('gul', [0.185, 1.64, z], 0.018, '#d8343f').shar('gul', [0.213, 1.641, z], 0.018, '#d8343f').quti('gul', [0.199, 1.625, z], [0.03, 0.03, 0.03], '#d8343f', { rz: Math.PI / 4 });
  for (const [x, y, c] of [[0.2, 1.7, '#28536b'], [0.4, 1.63, '#d8343f'], [0.24, 1.47, '#2f7f63'], [0.5, 1.72, '#f0b42f'], [0.55, 1.45, '#5b3a5e']]) Y.qosh('ovqat', new THREE.CylinderGeometry(0.014, 0.014, 0.01, 16).rotateX(Math.PI / 2).translate(x, y, z + 0.004), c);
  return Y.tayyor();
}
