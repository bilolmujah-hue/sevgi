import * as THREE from 'three';
import { Yigma } from './jihoz.js';
import { createRng } from './rng.js';

// A5 binolari haqiqiy geometriya bilan: kafe (24), teleminora va moviy gumbaz (26).
// Mahalliy o'qlar: X — fasad bo'ylab, +Z — ko'chaga, fasad tekisligi z = 0.

const G = 0.96; // g'isht plitkasi necha metr

/** Yoysimon tepali teshik (segment arka): pastki chap burchakdan soat miliga qarshi */
function arka(P, x, y0, w, h, r) {
  const R = (w * w) / (8 * r) + r / 2;
  const a = Math.asin(w / 2 / R);
  P.moveTo(x - w / 2, y0);
  P.lineTo(x + w / 2, y0);
  P.lineTo(x + w / 2, y0 + h);
  P.absarc(x, y0 + h + r - R, R, Math.PI / 2 - a, Math.PI / 2 + a, false);
  P.lineTo(x - w / 2, y0);
  return { R, a, cy: y0 + h + r - R, tepa: (px) => y0 + h + r - R + Math.sqrt(Math.max(R * R - (px - x) ** 2, 0)) };
}

export function kafe() {
  const Y = new Yigma();
  const [W, H] = [18, 5.3];
  const rng = createRng(24);
  const QORA = '#1b1d20';
  const DER = [[-5.3, 0.95, 5.1, 2.75, 0.42], [5.3, 0.95, 5.1, 2.75, 0.42]];
  const ESH = [0, 0.32, 2.9, 3.1, 0.36];
  const s = new THREE.Shape([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]].map(([a, b]) => new THREE.Vector2(a, b)));
  const teshik = [...DER, ESH].map(([x, y, w, h, r]) => {
    const p = new THREE.Path();
    const m = arka(p, x, y, w, h, r);
    s.holes.push(p);
    return { x, y, w, h, r, ...m };
  });
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false, curveSegments: 14 });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / G, uv.getY(i) / G);
  Y.qosh('gisht', g.translate(0, 0, -0.36));
  // yon va orqa devorlar, tom
  Y.quti('gisht', [-W / 2 + 0.18, H / 2, -6.2], [0.36, H, 11.6], '#ffffff', { uv: G }).quti('gisht', [W / 2 - 0.18, H / 2, -6.2], [0.36, H, 11.6], '#ffffff', { uv: G });
  Y.quti('gisht', [0, H / 2, -11.82], [W, H, 0.36], '#ffffff', { uv: G });
  Y.quti('tosh', [0, H - 0.25, -6], [W - 0.6, 0.2, 11.4], '#77736d', { uv: 2 });
  // arka g'ishtlari va qulf toshi
  for (const t of teshik) {
    const n = Math.round((2 * t.a * t.R) / 0.115);
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 - t.a + ((i + 0.5) / n) * 2 * t.a;
      const r = t.R + 0.2;
      Y.quti('gisht', [t.x + Math.cos(a) * r, t.cy + Math.sin(a) * r, 0.02], [0.095, 0.4, 0.07], ['#ffffff', '#e4d6d0', '#d8c4bc'][i % 3], { uv: G * 3, rz: a - Math.PI / 2 });
    }
    const k = new THREE.CylinderGeometry(0.29, 0.2, 0.62, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.45);
    Y.qosh('tosh', k.translate(t.x, t.tepa(t.x) + 0.24, 0.05), '#cfc9bf');
  }
  // ustunlar (pilyastr) va qalpoqlari
  for (const [x, w, d] of [[-8.42, 1.16, 0.26], [-2.12, 0.86, 0.17], [2.12, 0.86, 0.17], [8.42, 1.16, 0.26]]) {
    const chet = Math.abs(x) > 5;
    Y.quti('gisht', [x, H / 2 - (chet ? 0 : 0.35), d / 2], [w, H - (chet ? 0 : 0.7), d], '#ffffff', { uv: G });
    Y.quti('gisht', [x, 4.42, d / 2 + 0.035], [w + 0.12, 0.2, d + 0.07], '#e2d2cb', { uv: G }).quti('gisht', [x, 4.24, d / 2 + 0.02], [w + 0.06, 0.12, d + 0.04], '#d8c4bc', { uv: G });
    if (chet) Y.quti('gisht', [x, H + 0.18, 0.02], [w, 0.5, 0.62], '#ffffff', { uv: G }).quti('tosh', [x, H + 0.5, 0.02], [w + 0.18, 0.16, 0.8], '#cfc9bf', { uv: 1.2 }).quti('tosh', [x, H + 0.03, 0.05], [w + 0.22, 0.12, 0.72], '#cfc9bf', { uv: 1.2 });
    Y.quti('granit', [x, 0.3, d / 2 + 0.04], [w + 0.12, 0.6, d + 0.12], '#c9c4bd', { uv: 0.9 });
  }
  // karniz: tishchalar, tosh belbog'
  for (let x = -7.7; x <= 7.71; x += 0.34) Y.quti('gisht', [x, 4.76, 0.07], [0.17, 0.2, 0.14], '#e6d8d2', { uv: G });
  Y.quti('gisht', [0, 4.93, 0.08], [15.7, 0.13, 0.18], '#dccac2', { uv: G }).quti('tosh', [0, H - 0.04, 0.06], [15.7, 0.16, 0.6], '#cfc9bf', { uv: 1.2 });
  for (const e of [-1, 1]) {
    Y.quti('granit', [e * 5.3, 0.29, 0.05], [5.5, 0.58, 0.12], '#c9c4bd', { uv: 0.9 });
    Y.quti('tosh', [e * 5.3, 0.88, 0.09], [5.44, 0.15, 0.28], '#cfc9bf', { uv: 1.2 });
  }
  Y.quti('granit', [0, 0.075, 0.45], [3.7, 0.15, 0.9], '#d2cdc6', { uv: 0.9 }).quti('granit', [0, 0.225, 0.25], [3.4, 0.17, 0.5], '#d2cdc6', { uv: 0.9 });

  // --- romlar
  const rom = (t, y0, transom, panel, ingichka) => {
    const z = -0.14;
    const [xa, xb] = [t.x - t.w / 2, t.x + t.w / 2];
    const tik = (x, w, y1 = null, y00 = y0, d = 0.09) => { const top = Math.min(y1 ?? 99, t.tepa(Math.min(Math.max(x, xa + 0.05), xb - 0.05)) - 0.02); Y.quti('temir', [x, (y00 + top) / 2, z], [w, top - y00, d], QORA); };
    tik(xa + 0.05, 0.1);
    tik(xb - 0.05, 0.1);
    Y.quti('temir', [t.x, y0 + 0.05, z], [t.w, 0.1, 0.1], QORA).quti('temir', [t.x, transom, z], [t.w, 0.1, 0.1], QORA);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 - t.a + ((i + 0.5) / n) * 2 * t.a;
      Y.quti('temir', [t.x + Math.cos(a) * (t.R - 0.05), t.cy + Math.sin(a) * (t.R - 0.05), z], [(2 * t.a * t.R) / n + 0.02, 0.1, 0.1], QORA, { rz: a - Math.PI / 2 });
    }
    for (let i = 1; i < panel; i++) tik(xa + (t.w * i) / panel, 0.07);
    for (let i = 0; i < panel; i++) {
      const [pa, pw] = [xa + (t.w * i) / panel, t.w / panel];
      for (let k = 1; k < 3; k++) tik(pa + (pw * k) / 3, 0.02, null, transom, 0.04);
      if (ingichka) tik(pa + pw / 2, 0.02, transom, y0, 0.04);
    }
    Y.quti('temir', [t.x, transom + 0.36, z], [t.w, 0.02, 0.04], QORA);
    if (ingichka) for (const q of [0.25, 0.5, 0.75]) Y.quti('temir', [t.x, y0 + (transom - y0) * q, z], [t.w, 0.02, 0.04], QORA);
    const sh = new THREE.Shape();
    arka(sh, t.x, y0, t.w, t.h - (y0 - t.y), t.r);
    Y.qosh('oyna', new THREE.ShapeGeometry(sh, 10).translate(0, 0, z));
  };
  rom(teshik[0], 0.95, 3.0, 4, true);
  rom(teshik[1], 0.95, 3.0, 4, true);
  rom(teshik[2], 0.32, 2.82, 2, false);
  // ikki tabaqali eshik
  for (const e of [-1, 1]) {
    const x = e * 0.7;
    for (const [dx, dy, w, h] of [[0, 0.2, 1.3, 0.28], [0, 0.95, 1.3, 0.12], [0, 2.4, 1.3, 0.12], [-0.6, 1.25, 0.12, 2.3], [0.6, 1.25, 0.12, 2.3]]) Y.quti('temir', [x + dx, 0.32 + dy, -0.12], [w, h, 0.08], '#25282c');
    Y.quti('temir', [x, 0.9, -0.14], [1.1, 0.62, 0.04], '#202327').quti('temir', [x, 0.9, -0.11], [0.84, 0.4, 0.03], '#2b2e33');
    for (const q of [1.75, 2.2]) Y.quti('temir', [x, q, -0.13], [1.1, 0.02, 0.04], QORA);
    for (const q of [-0.2, 0.2]) Y.quti('temir', [x + q, 1.98, -0.13], [0.02, 1.4, 0.04], QORA);
    Y.truba('jez', [new THREE.Vector3(e * 0.12, 1.2, -0.03), new THREE.Vector3(e * 0.12, 1.24, 0.05), new THREE.Vector3(e * 0.12, 1.5, 0.05), new THREE.Vector3(e * 0.12, 1.54, -0.03)], 0.014, '#c99a3c', 8);
  }

  // --- ichkari (4.6 m): 'ich' materiali o'zi yorug' (vertex rang × iliq chiroq)
  const D = 4.6;
  for (let i = 0; i < 56; i++) Y.quti('ich', [-W / 2 + 0.36 + (i + 0.5) * 0.3086, 0.3, -0.36 - D / 2], [0.3, 0.02, D], ['#7a4a26', '#6c4020', '#84532c', '#734522'][rng.int(0, 3)]);
  Y.quti('ich', [0, 4.2, -0.36 - D / 2], [W - 0.7, 0.06, D], '#3a2a1c');
  for (let x = -8; x <= 8; x += 1.6) Y.quti('ich', [x, 4.08, -0.36 - D / 2], [0.16, 0.2, D], '#2c1e13');
  for (const e of [-1, 1]) for (let y = 0; y < 26; y++) for (let k = 0; k < 8; k++) Y.quti('ich', [e * (W / 2 - 0.4), 0.38 + y * 0.15, -0.6 - k * 0.57 - (y % 2) * 0.26], [0.04, 0.135, 0.55], ['#94664f', '#875a45', '#a0745c'][rng.int(0, 2)]);
  const orqa = -0.36 - D;
  Y.quti('ich', [0, 2.25, orqa], [W - 0.7, 4, 0.05], '#4a3018');
  for (let x = -8.3; x <= 8.3; x += 1.66) {
    Y.quti('ich', [x, 2.2, orqa + 0.18], [0.07, 3.8, 0.36], '#2e1c0f');
    if (x > 7.9) continue;
    for (const y of [1.35, 1.85, 2.35, 2.85, 3.35]) {
      Y.quti('ich', [x + 0.83, y, orqa + 0.18], [1.6, 0.04, 0.34], '#5c3a1e');
      for (let k = 0; k < 6; k++) {
        if (rng.chance(0.18)) continue;
        const [h, r] = [rng.range(0.13, 0.27), rng.range(0.045, 0.085)];
        const rang = rng.pick(['#e8dcc4', '#c2a06a', '#4f6f7a', '#8c3a26', '#ded3bd', '#54663c', '#b5793a']);
        const px = x + 0.24 + k * 0.24;
        if (rng.chance(0.6)) Y.aylanma('ich', [[0, 0], [r, 0], [r * 1.05, h * 0.6], [r * 0.6, h * 0.8], [r * 0.65, h], [0, h]], 8, rang, [px, y + 0.02, orqa + 0.2]);
        else Y.quti('ich', [px, y + 0.02 + h / 2, orqa + 0.2], [r * 2, h, 0.14], rang);
      }
    }
    Y.quti('ich', [x + 0.83, 0.75, orqa + 0.3], [1.6, 0.9, 0.5], '#3a2312').quti('ich', [x + 0.83, 1.22, orqa + 0.32], [1.64, 0.05, 0.58], '#6e4826');
  }
  // qandolat vitrinasi (yorug')
  Y.quti('ich', [-3.6, 0.95, -3.0], [1.9, 1.3, 0.7], '#2b2320').quti('nur', [-3.6, 1.56, -2.64], [1.8, 0.03, 0.03], '#ffd9a0');
  for (const y of [0.75, 1.05, 1.32]) {
    Y.quti('ich', [-3.6, y, -2.62], [1.8, 0.03, 0.1], '#f2e2c4');
    for (let k = 0; k < 10; k++) Y.shar('ich', [-4.4 + k * 0.178, y + 0.07, -2.6], 0.065, rng.pick(['#e7b56a', '#f3d9a4', '#c9803c', '#f6ead2']), 7, 5);
  }
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const stul = (x, z, ry) => {
    const S = new Yigma();
    S.aylanma('ich', [[0, 0.46], [0.2, 0.46], [0.21, 0.48], [0.2, 0.5], [0, 0.5]], 12, '#5a3016');
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) S.truba('ich', [V3(a * 0.14, 0.47, b * 0.14), V3(a * 0.2, 0, b * 0.2)], 0.014, '#4a2611', 1, 5);
    S.truba('ich', [V3(-0.18, 0.47, -0.12), V3(-0.19, 0.8, -0.2), V3(0, 0.95, -0.23), V3(0.19, 0.8, -0.2), V3(0.18, 0.47, -0.12)], 0.015, '#4a2611', 14, 5);
    S.truba('ich', [V3(-0.09, 0.48, -0.14), V3(-0.1, 0.7, -0.19), V3(0, 0.82, -0.215), V3(0.1, 0.7, -0.19), V3(0.09, 0.48, -0.14)], 0.01, '#4a2611', 10, 4);
    for (const l of S.m.get('ich')) Y.qosh('ich', l.rotateY(ry).translate(x, 0.31, z));
  };
  const gul = (x, y, z) => {
    Y.aylanma('ich', [[0, 0], [0.045, 0], [0.05, 0.07], [0.03, 0.12], [0.04, 0.14]], 9, '#b9cfd0', [x, y, z]);
    for (let i = 0; i < 9; i++) { const a = i * 2.4; const e = 1 - i / 9; const r = Math.sqrt(1 - (e * 2 - 1) ** 2) * 0.075; Y.shar('ich', [x + Math.cos(a) * r, y + 0.22 + (e * 2 - 1) * 0.06, z + Math.sin(a) * r], 0.055, ['#f0f2df', '#e2e8cc', '#fafaf0'][i % 3], 6, 5); }
  };
  for (const e of [-1, 1]) {
    // charm divan: vitrina ostida, burchakli
    Y.quti('ich', [e * 6.2, 0.6, -0.75], [3.6, 0.22, 0.6], '#8a4a24').quti('ich', [e * 6.2, 0.42, -0.75], [3.6, 0.2, 0.55], '#4a2814');
    Y.quti('ich', [e * 8.05, 0.6, -1.9], [0.62, 0.22, 1.9], '#8a4a24').quti('ich', [e * 8.38, 0.98, -1.7], [0.18, 0.62, 2.4], '#94522a');
    for (let k = 0; k < 9; k++) Y.quti('ich', [e * (4.6 + k * 0.4), 0.8, -0.47], [0.36, 0.34, 0.12], k % 2 ? '#94522a' : '#874822');
    Y.quti('ich', [e * 7.7, 0.95, -1.15], [0.44, 0.42, 0.14], '#e8dcc6', { rz: e * 0.35, ry: e * -0.6 });
    for (const [x, z] of [[6.2, -1.6], [4.0, -1.75]]) {
      Y.quti('ich', [e * x, 1.05, z], [1.15, 0.05, 0.75], '#a06a38').quti('ich', [e * x, 0.68, z], [0.07, 0.72, 0.07], '#221a14').quti('ich', [e * x, 0.33, z], [0.5, 0.03, 0.4], '#221a14');
      gul(e * x, 1.075, z);
      stul(e * x - 0.35, z - 0.65, 0.1);
      stul(e * x + 0.4, z - 0.68, -0.15);
      if (x < 5) stul(e * x - e * 0.85, z, (e * Math.PI) / 2);
    }
    // katta o'simlik
    Y.aylanma('ich', [[0, 0], [0.17, 0], [0.23, 0.4], [0.2, 0.42], [0, 0.4]], 12, '#6b5a4a', [e * 8.0, 0.31, -3.3]);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const l = rng.range(0.6, 1.15);
      const u = rng.range(0.5, 1.15);
      const b = V3(e * 8.0, 0.7, -3.3);
      const t = b.clone().add(V3(Math.cos(a) * l * 0.62, u * 1.3, Math.sin(a) * l * 0.62));
      const n = V3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.1);
      const m = b.clone().lerp(t, 0.62).add(V3(0, 0.16, 0));
      Y.qosh('ich', new THREE.BufferGeometry().setFromPoints([b, m.clone().add(n), m.clone().sub(n), m.clone().add(n), t, m.clone().sub(n)]), rng.pick(['#3f6a2c', '#2f5522', '#548239']));
    }
    // devor chirog'i
    Y.shar('nur', [e * 8.45, 2.5, -2.4], 0.08, '#ffc070', 8, 6);
  }
  // osma chiroqlar
  for (const [x, z] of [[-6.4, -1.7], [-4.4, -2.3], [-0.75, -2.0], [0.75, -2.0], [4.4, -2.3], [6.4, -1.7]]) {
    Y.quti('ich', [x, 3.62, z], [0.014, 1.0, 0.014], '#15110d');
    Y.aylanma('ich', [[0.03, 0.24], [0.06, 0.2], [0.17, 0.15], [0.25, 0.05], [0.27, 0]], 18, '#d39a40', [x, 2.9, z]);
    Y.aylanma('nur', [[0, 0.012], [0.235, 0.012]], 18, '#ffcf8a', [x, 2.9, z]);
    Y.shar('nur', [x, 2.93, z], 0.055, '#fff0d0', 8, 6);
  }
  return Y.tayyor();
}

/** Teleminora: uch oyoqli panjarasimon asos, ikki halqa bino, oq-qizil antenna. Balandligi 1 birlik = metr */
export function teleminora() {
  const Y = new Yigma();
  const oq = '#cfd4e6';
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  Y.aylanma('minora', [[9, 0], [6.2, 60], [5.2, 120], [4.3, 180], [3.4, 235]], 20, oq);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.5;
    const p = (r, y) => V3(Math.cos(a) * r, y, Math.sin(a) * r);
    Y.truba('minora', [p(42, 0), p(24, 45), p(11, 92), p(5, 118)], 2.1, '#b9c0da', 14, 8);
    for (const [y, r] of [[18, 34.5], [36, 27.5], [54, 21], [72, 15.8]]) Y.truba('minora', [p(5, y), p(r, y)], 0.7, '#aab2d0', 1, 6);
    for (let k = 0; k < 9; k++) { const y = 12 + k * 11; const r0 = 42 - k * 4.4; Y.truba('minora', [p(6, y), p(Math.max(r0 - 3, 6), y + 9)], 0.35, '#aab2d0', 1, 4); }
  }
  for (const [y, r, h] of [[96, 13, 5], [104, 15, 4], [112, 12, 5], [218, 8.5, 4], [225, 10, 4], [232, 7, 5]]) {
    Y.aylanma('minora', [[4, 0], [r * 0.8, 0.4], [r, h * 0.35], [r, h * 0.75], [r * 0.7, h], [4, h]], 26, oq, [0, y, 0]);
    Y.aylanma('minoraNur', [[r + 0.12, h * 0.38], [r + 0.12, h * 0.72]], 26, '#8fa8ff', [0, y, 0]);
  }
  for (let y = 126; y < 212; y += 7) Y.aylanma('minoraNur', [[5.1 - (y - 126) * 0.013, 0], [5.1 - (y - 126) * 0.013, 1.4]], 18, y % 2 ? '#a58cff' : '#7f9dff', [0, y, 0]);
  for (let k = 0; k < 9; k++) Y.aylanma(k % 2 ? 'minoraNur' : 'minora', [[2.3 - k * 0.22, 0], [2.15 - k * 0.22, 14]], 10, k % 2 ? '#ff5a4a' : '#e8e8ee', [0, 238 + k * 14, 0]);
  Y.shar('minoraNur', [0, 366, 0], 1.6, '#ff3a2a', 8, 6);
  return Y.tayyor();
}

/** Moviy gumbazli bino: peshtoq arkasi, ravoqlar, qirrali feruza gumbaz, oltin nayza */
export function gumbaz() {
  const Y = new Yigma();
  const TOSH = '#e2cfa8';
  Y.quti('bino', [0, 7, -12], [58, 14, 26], TOSH, { uv: 4 }).quti('bino', [0, 14.5, -12], [60, 1.2, 28], '#d2bb8e', { uv: 4 });
  Y.quti('bino', [0, 0.6, 2], [64, 1.2, 34], '#c8b48c', { uv: 4 });
  const s = new THREE.Shape([[-11, 0], [11, 0], [11, 21], [-11, 21]].map(([a, b]) => new THREE.Vector2(a, b)));
  const p = new THREE.Path();
  p.moveTo(-6, 1); p.lineTo(6, 1); p.lineTo(6, 10); p.quadraticCurveTo(5.6, 14.6, 0, 17); p.quadraticCurveTo(-5.6, 14.6, -6, 10); p.lineTo(-6, 1);
  s.holes.push(p);
  Y.qosh('bino', new THREE.ExtrudeGeometry(s, { depth: 5, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, 1), '#ecdcb8');
  Y.quti('binoNur', [0, 8, 0.9], [13, 16, 0.2], '#c98a3a').quti('bino', [0, 4, 1.4], [4, 7, 0.4], '#5a3c22');
  // peshtoq hoshiyasi: moviy koshin
  for (const x of [-9.6, 9.6]) Y.quti('koshin', [x, 11, 6.05], [1.8, 19, 0.12], '#2f7f9c');
  Y.quti('koshin', [0, 19.3, 6.05], [21, 1.8, 0.12], '#2f7f9c');
  for (let i = -4; i <= 4; i++) for (let k = 0; k < 2; k++) Y.quti('koshin', [i * 2.2, 19.3, 6.14], [0.8, 0.8, 0.06], '#d9b45a', { rz: Math.PI / 4 });
  for (const e of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = e * (14.2 + i * 4.4);
      Y.quti('binoNur', [x, 6, 1.06], [2.5, 8, 0.12], '#d09040');
      Y.qosh('binoNur', new THREE.CircleGeometry(1.25, 14, 0, Math.PI).translate(x, 10, 1.12), '#d09040');
      Y.quti('bino', [x + e * 2.2, 7, 1.3], [0.7, 13, 0.6], '#ecdcb8');
    }
    Y.aylanma('bino', [[1.9, 0], [1.7, 22], [2.3, 22.6], [2.3, 24], [1.6, 24.4]], 14, TOSH, [e * 30, 0, 2]);
    Y.aylanma('koshin', [[1.8, 0], [2.1, 1.2], [1.5, 3], [0.1, 4.6]], 14, '#2b8f9f', [e * 30, 24.4, 2]);
  }
  // baraban va gumbaz
  Y.aylanma('bino', [[13.4, 0], [13.4, 7], [14, 7.4], [14, 8.4], [13.2, 8.6]], 40, '#ecdcb8', [0, 15, -12]);
  Y.aylanma('koshin', [[13.5, 4.6], [13.5, 6.6]], 40, '#2f7f9c', [0, 15, -12]);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; Y.quti('binoNur', [Math.sin(a) * 13.45, 17.4, -12 + Math.cos(a) * 13.45], [1.3, 3.2, 0.14], '#e0a550', { ry: a }); }
  const kes = Array.from({ length: 19 }, (_, i) => { const t = i / 18; return new THREE.Vector2(13.6 * Math.cos(t * Math.PI * 0.5) ** 0.72 * (1 + 0.05 * Math.sin(t * 6)), 14.5 * Math.sin(t * Math.PI * 0.5)); });
  const g = new THREE.LatheGeometry(kes, 96);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getX(i), P.getZ(i)); const k = 1 + 0.028 * Math.abs(Math.cos(a * 16)); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
  g.computeVertexNormals();
  Y.qosh('koshin', g.translate(0, 23.5, -12), '#1f94a6');
  Y.aylanma('oltin', [[0.7, 0], [1.1, 0.8], [0.3, 1.6], [0.7, 2.4], [0.2, 3.2], [0.08, 6]], 12, '#e0b04a', [0, 37.8, -12]);
  return Y.tayyor();
}
