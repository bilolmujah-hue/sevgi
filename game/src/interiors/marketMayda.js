import * as T from 'three';
import { Yigma } from '../world/city/jihoz.js';
import { buyumMatlari, meshlar } from '../home/mato.js';
import { joy, osimlik } from '../home/buyum.js';

// Supermarketdagi mayda narsalar: sim savatlar, aravachalar, kassa jihozlari, meva ustidagi narx
// taxtachalari, eshik oldidagi o'simliklar va kirish oynasidan ko'rinadigan ko'cha.

const V = (x, y, z) => new T.Vector3(x, y, z);
const QIZIL = '#b8322a', PO = '#c3c8cd';

/** Ushlagichli panjarali savat; markaz tagida */
function savat(Y, x, y, z, w = 0.42, h = 0.2, d = 0.29, rang = QIZIL) {
  const o = 0.86; // tagi torroq
  Y.quti('ovqat', [x, y + 0.006, z], [w * o, 0.012, d * o], rang);
  for (const q of [0.12, 0.38, 0.64, 1]) {
    const k = o + (1 - o) * q, t = q === 1 ? 0.018 : 0.009;
    for (const e of [-1, 1]) Y.quti('ovqat', [x, y + h * q, z + (e * d * k) / 2], [w * k, t, 0.008], rang).quti('ovqat', [x + (e * w * k) / 2, y + h * q, z], [0.008, t, d * k], rang);
  }
  for (let i = 0; i <= 9; i++) for (const e of [-1, 1]) { const u = i / 9 - 0.5; Y.truba('ovqat', [V(x + u * w * o, y, z + (e * d * o) / 2), V(x + u * w, y + h, z + (e * d) / 2)], 0.0035, rang, 1, 4); }
  for (let i = 0; i <= 6; i++) for (const e of [-1, 1]) { const u = i / 6 - 0.5; Y.truba('ovqat', [V(x + (e * w * o) / 2, y, z + u * d * o), V(x + (e * w) / 2, y + h, z + u * d)], 0.0035, rang, 1, 4); }
}
/** Aravacha: panjarali savat, dastak, g'ildiraklar. Oldi +Z ga */
function aravacha() {
  const Y = new Yigma();
  savat(Y, 0, 0.48, 0, 0.5, 0.36, 0.72, PO);
  for (const e of [-1, 1]) {
    Y.truba('temir', [V(e * 0.24, 0.98, -0.46), V(e * 0.24, 0.8, -0.38), V(e * 0.22, 0.3, -0.33), V(e * 0.22, 0.13, -0.3), V(e * 0.21, 0.13, 0.34)], 0.011, PO, 14, 7);
    Y.truba('temir', [V(e * 0.21, 0.14, 0.3), V(e * 0.2, 0.48, 0.22)], 0.01, PO, 3, 7);
    for (const z of [-0.27, 0.33]) Y.qosh('ovqat', new T.CylinderGeometry(0.052, 0.052, 0.026, 18).rotateZ(Math.PI / 2).translate(e * 0.21, 0.052, z), '#25282c').qosh('temir', new T.CylinderGeometry(0.022, 0.022, 0.03, 12).rotateZ(Math.PI / 2).translate(e * 0.21, 0.052, z), PO);
  }
  Y.qosh('ovqat', new T.CylinderGeometry(0.018, 0.018, 0.5, 12).rotateZ(Math.PI / 2).translate(0, 0.98, -0.46), '#1f6b52');
  return Y.tayyor();
}
const narx = (soz, pul, fon = '#fff7d8') => {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = fon; g.fillRect(0, 0, 256, 160);
  g.strokeStyle = '#1f6b52'; g.lineWidth = 12; g.strokeRect(6, 6, 244, 148);
  g.fillStyle = '#23302c'; g.textAlign = 'center';
  g.font = 'bold 40px system-ui'; g.fillText(soz, 128, 62, 220);
  g.fillStyle = '#b8322a'; g.font = 'bold 54px system-ui'; g.fillText(pul, 128, 124, 220);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

export function marketMayda(scene, b, ctx) {
  const Y = new Yigma(), bm = buyumMatlari(ctx.quality);
  // eshik yonida ustma-ust savatlar va ikki aravacha
  for (let i = 0; i < 6; i++) savat(Y, 3.45, 0.03 + i * 0.07, -0.62);
  Y.quti('temir', [3.45, 0.012, -0.62], [0.5, 0.024, 0.38], '#2b2f34');
  for (const z of [-0.62, -0.9]) joy(Y, aravacha(), 4.35, 0, z, Math.PI);
  b.solid(4.35, 0, -0.75, 0.56, 1, 1.1);
  // o'simliklar
  for (const [x, s] of [[-5.4, 4], [5.4, 9]]) joy(Y, osimlik({ h: 1.35, seed: s, n: 70, tuvak: 'loy' }), x, 0, -0.6);
  // kassa: monitor, klaviatura, skaner, chek printeri, tasmadagi xarid, paketlar, saqichlar
  const y = 0.975;
  Y.quti('ovqat', [-2, y + 0.008, -1.92], [0.2, 0.016, 0.15], '#1d2024').truba('temir', [V(-2, y, -1.9), V(-2, y + 0.2, -1.9)], 0.014, '#3a3f45', 2, 8);
  Y.quti('ovqat', [-2, y + 0.3, -1.93], [0.4, 0.25, 0.022], '#1d2024', { rx: 0.12 }).quti('gul', [-2, y + 0.3, -1.917], [0.37, 0.22, 0.004], '#7fd0b4', { rx: 0.12 });
  for (let i = 0; i < 4; i++) Y.quti('gul', [-2.06 - (i % 2) * 0.02, y + 0.365 - i * 0.04, -1.911 + i * 0.0045], [0.2 - (i % 2) * 0.05, 0.012, 0.003], '#1f4f44', { rx: 0.12 });
  Y.quti('ovqat', [-1.98, y + 0.009, -1.74], [0.32, 0.016, 0.11], '#2b2f34');
  for (let i = 0; i < 24; i++) Y.quti('gul', [-2.11 + (i % 8) * 0.037, y + 0.019, -1.775 + Math.floor(i / 8) * 0.033], [0.028, 0.006, 0.024], '#dfe3e6');
  Y.quti('ovqat', [-1.62, y + 0.06, -1.78], [0.13, 0.12, 0.15], '#2b2f34').quti('gul', [-1.62, y + 0.15, -1.8], [0.07, 0.09, 0.002], '#ffffff', { rx: -0.35 });
  Y.quti('ovqat', [-2.45, y + 0.004, -2.12], [0.17, 0.008, 0.2], '#0f1114').quti('gul', [-2.45, y + 0.009, -2.12], [0.11, 0.002, 0.13], '#c8402f');
  const x0 = -3.62; // tasmada: sut, non, olma xaltasi, choy qutisi
  Y.aylanma('ovqat', [[0, 0], [0.04, 0], [0.043, 0.012], [0.043, 0.16], [0.022, 0.2], [0.022, 0.225], [0, 0.226]], 18, '#fbf7ec', [x0, y + 0.012, -2.1]).aylanma('ovqat', [[0.0438, 0.05], [0.0438, 0.13]], 18, '#4a86b0', [x0, y + 0.012, -2.1]);
  Y.qosh('ovqat', new T.SphereGeometry(0.11, 20, 10).scale(1, 0.38, 1).translate(x0 + 0.24, y + 0.05, -2.12), '#c98a45').qosh('ovqat', new T.SphereGeometry(0.05, 14, 8).scale(1, 0.25, 1).translate(x0 + 0.24, y + 0.09, -2.12), '#a8682c');
  for (let i = 0; i < 4; i++) Y.shar('ovqat', [x0 + 0.45 + (i % 2) * 0.075, y + 0.05, -2.16 + (i >> 1) * 0.075], 0.038, i % 3 ? '#b8322a' : '#cf5a35', 14, 10);
  Y.quti('ovqat', [x0 + 0.7, y + 0.075, -2.12], [0.08, 0.13, 0.055], '#2f7f63', { ry: 0.3 }).quti('gul', [x0 + 0.7, y + 0.08, -2.12], [0.082, 0.05, 0.057], '#f0c95a', { ry: 0.3 });
  for (let i = 0; i < 5; i++) Y.quti('gul', [-3.78 + i * 0.004, y + 0.17, -1.72 + i * 0.012], [0.24, 0.3, 0.006], '#e9dcc0', { ry: 0.02 * i });
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) Y.quti('ovqat', [-3.72 + i * 0.075, 0.42 + r * 0.13, -2.51 - 0.02], [0.062, 0.05, 0.06], ['#c8402f', '#2d62a3', '#f0b42f', '#2f7f63', '#7a3f86', '#e57a35'][(i + r * 2) % 6]);
  for (let r = 0; r < 3; r++) Y.quti('temir', [-3.42, 0.39 + r * 0.13, -2.53], [0.72, 0.01, 0.1], PO);
  const g = meshlar(Y.tayyor(), bm);
  scene.add(g);
  // meva ustidagi narx taxtachalari (qoziqchada)
  for (const [i, [soz, pul]] of [['Yangi uzilgan', '3 000'], ['Samarqand', '2 500'], ['Shirin', '1 200'], ['Uy bog‘idan', '1 500']].entries()) {
    const z = -3.7 - i * 1.86, m = new T.Mesh(new T.BoxGeometry(0.012, 0.15, 0.24), new T.MeshStandardMaterial({ color: '#1f6b52', roughness: 0.6 }));
    const o = new T.Mesh(new T.PlaneGeometry(0.23, 0.144).rotateY(-Math.PI / 2), new T.MeshStandardMaterial({ map: narx(soz, pul, i % 2 ? '#fffdf4' : '#ffe07a'), roughness: 0.7 }));
    m.position.set(1.93, 1.27, z + 0.55); o.position.set(1.922, 1.27, z + 0.55);
    const q = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 0.26, 6), bm.jezT);
    q.position.set(1.935, 1.08, z + 0.55);
    m.castShadow = true;
    scene.add(m, o, q);
  }
}

/** Kirish oynasi: eshik romi va ortida xira ko'cha (osmon, uylar, daraxtlar, yo'lak). Kun vaqtiga qarab tusi o'zgaradi */
export function kochaManzara(scene, w, h) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 544;
  const g = c.getContext('2d');
  let s = 9;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const q = g.createLinearGradient(0, 0, 0, 330);
  q.addColorStop(0, '#8fbbe0'); q.addColorStop(1, '#e6eef2');
  g.fillStyle = q; g.fillRect(0, 0, 1024, 544);
  g.filter = 'blur(2.5px)';
  let x = -20;
  while (x < 1040) { // uylar: qavat va derazalar
    const u = 110 + r() * 130, y = 70 + r() * 110;
    g.fillStyle = ['#d8c3a0', '#c9a888', '#e2d6c2', '#b98a6a', '#cdbfae'][Math.floor(r() * 5)]; g.fillRect(x, y, u, 340 - y);
    g.fillStyle = 'rgba(60,40,30,.25)'; g.fillRect(x, y, u, 7); g.fillRect(x + u - 10, y, 10, 340 - y);
    for (let j = y + 24; j < 300; j += 40) for (let i = x + 14; i < x + u - 26; i += 32) { g.fillStyle = r() < 0.15 ? '#ffe2a0' : '#5f7688'; g.fillRect(i, j, 17, 23); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(i, j + 23, 17, 3); }
    x += u + 4;
  }
  g.fillStyle = '#8d8f8e'; g.fillRect(0, 372, 1024, 74); // yo'l
  g.fillStyle = '#c9c2b4'; g.fillRect(0, 338, 1024, 36); g.fillRect(0, 446, 1024, 100);
  g.fillStyle = '#f3f1ea'; for (let i = 0; i < 9; i++) g.fillRect(i * 124 + 20, 406, 62, 5);
  for (const [i, k] of [[210, '#b8322a'], [700, '#e9ecee']]) { g.fillStyle = k; g.beginPath(); g.roundRect(i, 366, 128, 34, 12); g.fill(); g.beginPath(); g.roundRect(i + 26, 346, 70, 26, 12); g.fill(); g.fillStyle = '#2b3a46'; g.fillRect(i + 34, 351, 25, 15); g.fillRect(i + 63, 351, 25, 15); g.fillStyle = '#1d2024'; for (const e of [26, 100]) { g.beginPath(); g.arc(i + e, 400, 11, 0, 7); g.fill(); } }
  for (const i of [70, 400, 610, 930]) { // daraxtlar
    g.fillStyle = '#5a4632'; g.fillRect(i - 6, 250, 12, 200);
    for (let k = 0; k < 70; k++) { const a = r() * 7, d = Math.sqrt(r()) * 76; g.fillStyle = ['#3f6b34', '#4f7f3e', '#6a9a4c', '#335a2c'][k % 4]; g.beginPath(); g.arc(i + Math.cos(a) * d, 210 + Math.sin(a) * d * 0.8, 9 + r() * 13, 0, 7); g.fill(); }
  }
  g.filter = 'none';
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  const m = new T.MeshBasicMaterial({ map: t });
  const o = new T.Mesh(new T.PlaneGeometry(w * 1.5, h * 1.5).rotateY(Math.PI), m);
  o.position.set(0, h * 0.62, 1.6);
  o.name = 'oyna';
  scene.add(o);
  // rom va oyna
  const Y = new Yigma(), R = '#23282b';
  for (const x of [-w / 2 + 0.03, -1.25, 0, 1.25, w / 2 - 0.03]) Y.quti('temir', [x, h / 2, 0], [0.055, h, 0.07], R);
  for (const y of [0.03, 2.12, h - 0.03]) Y.quti('temir', [0, y, 0], [w, 0.055, 0.07], R);
  for (const e of [-1, 1]) Y.quti('temir', [e * 0.1, 1.05, -0.07], [0.024, 0.6, 0.024], '#c3c8cd');
  const mats = { temir: new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.4 }) };
  for (const [k, geo] of Y.tayyor()) scene.add(new T.Mesh(geo, mats[k]));
  const rang = new T.Color(), shom = new T.Color(1.15, 0.72, 0.5), tun = new T.Color(0.12, 0.16, 0.3);
  return (tod) => {
    if (!tod) return;
    rang.setRGB(1.12, 1.12, 1.12).lerp(shom, tod.state.dusk).lerp(tun, tod.state.night * (1 - tod.state.dusk * 0.5));
    m.color.copy(rang);
  };
}
