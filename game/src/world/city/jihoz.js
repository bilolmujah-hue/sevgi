import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from './rng.js';

// Ko'cha jihozlari (A5 namunalari 24, 25, 26): cho'yan-yog'och skameyka, klassik fonar, devor fonari,
// granit tuvakda gortenziya, buta to'siq, chinor tagidagi cho'yan panjara. Hammasi kodda quriladi:
// har jihoz bir necha materialli bo'lak, har bo'lak bitta BatchedMesh (masofa bo'yicha yashiriladi).

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Bo'laklarni material bo'yicha yig'uvchi. Rang vertex color'da */
export class Yigma {
  constructor() { this.m = new Map(); }
  qosh(mat, g, rang = '#ffffff') {
    const geo = g.index ? g.toNonIndexed() : g;
    const n = geo.attributes.position.count;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!geo.attributes.color) {
      const c = new THREE.Color(rang);
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
    if (!this.m.has(mat)) this.m.set(mat, []);
    this.m.get(mat).push(geo);
    return this;
  }
  /** Quti: markaz (x, y, z), o'lcham; UV metrda (uv — tekstura qoplagan metr), rx — X o'qi atrofida og'ish */
  quti(mat, [x, y, z], [w, h, d], rang, { uv = 1, rx = 0, ry = 0, rz = 0 } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const { uv: U, position: P, normal: N } = g.attributes;
    for (let i = 0; i < U.count; i++) {
      const [px, py, pz] = [P.getX(i), P.getY(i), P.getZ(i)];
      if (Math.abs(N.getX(i)) > 0.5) U.setXY(i, (pz + z) / uv, (py + y) / uv);
      else if (Math.abs(N.getY(i)) > 0.5) U.setXY(i, (px + x) / uv, (pz + z) / uv);
      else U.setXY(i, (px + x) / uv, (py + y) / uv);
    }
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    return this.qosh(mat, g.translate(x, y, z), rang);
  }
  /** Egri truba: nuqtalar bo'ylab, r — radius, n — bo'laklar */
  truba(mat, nuq, r, rang, n = nuq.length * 3, yon = 6) {
    return this.qosh(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(nuq), n, r, yon), rang);
  }
  aylanma(mat, kesim, seg, rang, [x, y, z] = [0, 0, 0]) {
    return this.qosh(mat, new THREE.LatheGeometry(kesim.map(([r, h]) => new THREE.Vector2(r, h)), seg).translate(x, y, z), rang);
  }
  shar(mat, [x, y, z], r, rang, a = 8, b = 6) { return this.qosh(mat, new THREE.SphereGeometry(r, a, b).translate(x, y, z), rang); }
  tayyor() { return new Map([...this.m].map(([k, l]) => [k, l.length > 1 ? mergeGeometries(l, false) : l[0]])); }
}

const TEMIR = '#1c1e21';

export function skameyka() {
  const Y = new Yigma();
  const YOG = ['#f2c48c', '#e2b27a', '#ffd19a', '#eabb84'];
  const W = 1.66;
  for (let i = 0; i < 5; i++) {
    const z = 0.25 - i * 0.098;
    Y.quti('yogoch', [0, 0.452 - i * 0.004, z], [W, 0.026, 0.082], YOG[i % 4], { uv: 0.9, rx: i ? 0.03 : 0.18 });
    for (const e of [1, -1]) Y.shar('temir', [e * (W / 2 - 0.045), 0.466 - i * 0.004, z], 0.011, '#5a5d61', 6, 4);
  }
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const [y, z] = [0.52 + t * 0.4, -0.215 - t * 0.115];
    Y.quti('yogoch', [0, y, z], [W, 0.066, 0.024], YOG[(i + 2) % 4], { uv: 0.9, rx: -0.28 });
    for (const e of [1, -1]) Y.shar('temir', [e * (W / 2 - 0.045), y + 0.004, z + 0.014], 0.011, '#5a5d61', 6, 4);
  }
  for (const e of [1, -1]) {
    const x = e * (W / 2 + 0.012);
    const t = (nuq, r, n) => Y.truba('temir', nuq.map(([z, y]) => V(x, y, z)), r, TEMIR, n, 8);
    t([[-0.3, 0.05], [-0.25, 0.22], [-0.215, 0.44], [-0.265, 0.7], [-0.345, 0.93], [-0.39, 0.955], [-0.41, 0.92], [-0.385, 0.9]], 0.026, 22);
    t([[0.29, 0.05], [0.235, 0.2], [0.275, 0.4], [0.315, 0.54], [0.285, 0.645], [0.2, 0.665], [0.0, 0.64], [-0.27, 0.66]], 0.027, 24);
    t([[0.26, 0.425], [0.02, 0.41], [-0.22, 0.42]], 0.022, 6);
    t([[0.27, 0.12], [0.12, 0.3], [-0.04, 0.36], [-0.17, 0.27], [-0.27, 0.12]], 0.016, 12);
    for (const z of [0.29, -0.3]) Y.quti('temir', [x, 0.025, z], [0.1, 0.05, 0.13], TEMIR).quti('temir', [x, 0.062, z], [0.075, 0.025, 0.1], TEMIR);
    // old ravoq va jingalaklar
    const f = (nuq, r, n) => Y.truba('temir', nuq.map(([a, y]) => V(e * a, y, 0.235)), r, TEMIR, n, 6);
    f([[0.81, 0.12], [0.75, 0.22], [0.6, 0.32], [0.38, 0.385], [0.16, 0.395], [0.09, 0.39]], 0.014, 16);
    const jin = (cx, cy, R, a0, a1) => f(Array.from({ length: 9 }, (_, i) => { const q = i / 8; const a = a0 + (a1 - a0) * q; const r = R * (1 - q * 0.72); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }), 0.0095, 16);
    jin(0.7, 0.36, 0.062, -2.2, 5.2);
    jin(0.52, 0.392, 0.036, 3.6, -3.2);
    Y.qosh('temir', new THREE.TorusGeometry(0.042, 0.012, 6, 14).translate(e * 0.052, 0.385, 0.235), TEMIR);
  }
  return Y.tayyor();
}

/** Fonar boshi: olti qirrali, pastga torayadi. y0 — pastki halqa balandligi, k — kattalik */
function fonarBoshi(Y, x, y0, z, k = 1) {
  const [H, R0, R1] = [0.47 * k, 0.125 * k, 0.255 * k];
  const nuq = (r, y, i) => V(x + Math.cos((i * Math.PI) / 3) * r, y, z + Math.sin((i * Math.PI) / 3) * r);
  const yuz = new Yigma();
  for (let i = 0; i < 6; i++) {
    const [a, b, c, d] = [nuq(R0, y0, i), nuq(R0, y0, i + 1), nuq(R1, y0 + H, i + 1), nuq(R1, y0 + H, i)];
    Y.truba('temir', [a, d], 0.011 * k, TEMIR, 1, 5);
    Y.truba('temir', [a, b], 0.017 * k, TEMIR, 1, 5);
    Y.truba('temir', [d, c], 0.018 * k, TEMIR, 1, 5);
    const g = new THREE.BufferGeometry().setFromPoints([a, c, b, a, d, c]);
    g.computeVertexNormals();
    yuz.qosh('oyna', g);
    Y.shar('temir', [d.x, d.y + 0.035 * k, d.z], 0.018 * k, TEMIR, 6, 4);
  }
  for (const g of yuz.m.get('oyna')) Y.qosh('oyna', g);
  Y.aylanma('temir', [[0.0, 0], [R0 * 0.95, 0], [R0 * 1.05, 0.02 * k], [0.03 * k, 0.03 * k], [0.03 * k, 0.1 * k], [0, 0.1 * k]], 10, TEMIR, [x, y0 - 0.005, z]);
  Y.aylanma('chiroq', [[0, 0], [0.026 * k, 0.012 * k], [0.05 * k, 0.09 * k], [0.044 * k, 0.15 * k], [0, 0.185 * k]], 10, '#ffffff', [x, y0 + 0.1 * k, z]);
  // tom: olti qirrali qalpoq + uch
  const tom = new THREE.LatheGeometry([[R1 * 1.12, 0], [R1 * 1.1, 0.025], [R1 * 0.72, 0.1], [R1 * 0.42, 0.15], [R1 * 0.4, 0.185], [R1 * 0.2, 0.215], [0.02, 0.235]].map(([r, h]) => new THREE.Vector2(r, h * k)), 6);
  tom.rotateY(Math.PI / 6 + Math.PI / 3);
  Y.qosh('temir', tom.translate(x, y0 + H, z).toNonIndexed(), TEMIR);
  Y.aylanma('temir', [[0, 0], [0.022, 0], [0.03, 0.02], [0.014, 0.04], [0.03, 0.065], [0.03, 0.085], [0.01, 0.105], [0.006, 0.15], [0, 0.155]].map(([r, h]) => [r * k, h * k]), 8, TEMIR, [x, y0 + H + 0.225 * k, z]);
}

export const FONAR_Y = 3.32; // chiroq (lampochka) balandligi

export function fonar() {
  const Y = new Yigma();
  Y.quti('temir', [0, 0.065, 0], [0.46, 0.13, 0.46], TEMIR);
  Y.aylanma('temir', [[0.215, 0.13], [0.22, 0.19], [0.185, 0.215], [0.2, 0.25], [0.18, 0.29], [0.135, 0.36], [0.115, 0.46], [0.13, 0.5], [0.115, 0.53]], 16, TEMIR);
  // pastki ustun: sakkiz qirrali, botiq yo'lli
  const q = new THREE.CylinderGeometry(0.092, 0.112, 0.84, 8, 1, true).toNonIndexed();
  q.computeVertexNormals();
  Y.qosh('temir', q.translate(0, 0.95, 0), TEMIR);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * Math.PI) / 4; Y.quti('temir', [Math.sin(a) * 0.098, 0.95, Math.cos(a) * 0.098], [0.02, 0.66, 0.012], '#26292d', { ry: a }); }
  Y.aylanma('temir', [[0.095, 1.36], [0.125, 1.385], [0.125, 1.42], [0.085, 1.45], [0.115, 1.5], [0.115, 1.53], [0.08, 1.56], [0.09, 1.61], [0.062, 1.64]], 14, TEMIR);
  Y.aylanma('temir', [[0.056, 1.62], [0.046, 2.88], [0.07, 2.9], [0.075, 2.94], [0.05, 2.97], [0.06, 3.03], [0.09, 3.06], [0.04, 3.09]], 12, TEMIR);
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; Y.truba('temir', [V(Math.cos(a) * 0.045, 3.05, Math.sin(a) * 0.045), V(Math.cos(a) * 0.1, 3.08, Math.sin(a) * 0.1), V(Math.cos(a) * 0.12, 3.14, Math.sin(a) * 0.12)], 0.01, TEMIR, 3, 4); }
  fonarBoshi(Y, 0, 3.14, 0, 1);
  return Y.tayyor();
}

/** Devor fonari (24, 26): orqasi z=0 devorda, +Z ga chiqib turadi */
export function devorFonari() {
  const Y = new Yigma();
  Y.quti('temir', [0, 0, 0.012], [0.1, 0.34, 0.024], TEMIR);
  Y.truba('temir', [V(0, -0.1, 0.02), V(0, -0.16, 0.12), V(0, -0.06, 0.22), V(0, 0.0, 0.22)], 0.012, TEMIR, 10, 6);
  Y.truba('temir', [V(0, 0.12, 0.02), V(0, 0.04, 0.08), V(0, -0.06, 0.1), V(0, -0.1, 0.05)], 0.008, TEMIR, 8, 5);
  fonarBoshi(Y, 0, 0.0, 0.22, 0.72);
  return Y.tayyor();
}

/** Barg: uchi o'tkir, o'rtasidan bukilgan 4 uchburchak */
function bargGeo(rng, L, W) {
  const b = 0.18 * L;
  const p = [[0, 0, 0], [W / 2, b * 0.6, L * 0.45], [0, b * 0.35, L * 0.5], [-W / 2, b * 0.6, L * 0.45], [0, -b * 0.2, L]];
  const f = [[0, 2, 1], [0, 3, 2], [2, 4, 1], [3, 4, 2]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(f.flatMap((t) => t.flatMap((i) => p[i])), 3));
  return g;
}

/** Barglar to'pi: sirt nuqtalari bo'ylab, normal tashqariga (mayin soya) */
function barglar(Y, rng, soni, nuqta, L, ranglar) {
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  for (let i = 0; i < soni; i++) {
    const { p, n } = nuqta(rng);
    const l = L * rng.range(0.7, 1.25);
    const g = bargGeo(rng, l, l * rng.range(0.5, 0.68));
    // barg sirtga yotadi (yuzi tashqariga), uchi biroz ko'tarilgan
    const d = V(rng.range(-1, 1), rng.range(-1, 0.4), rng.range(-1, 1));
    d.addScaledVector(n, -d.dot(n)).normalize().addScaledVector(n, rng.range(0.05, 0.55)).normalize();
    const yon = n.clone().cross(d).normalize();
    q.setFromRotationMatrix(m.makeBasis(yon, d.clone().cross(yon), d));
    g.applyMatrix4(m.compose(p, q, V(1, 1, 1)));
    const nn = new Float32Array(36);
    for (let k = 0; k < 12; k++) nn.set([n.x, n.y + 0.25, n.z], k * 3);
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    const c = new THREE.Color(rng.pick(ranglar)).multiplyScalar(0.55 + 0.6 * Math.max(0, n.y * 0.5 + 0.5));
    Y.qosh('barg', g, `#${c.getHexString()}`);
  }
}

export function tuvak() {
  const Y = new Yigma();
  const rng = createRng(41);
  const [S, H] = [0.62, 0.62];
  const t = 0.07;
  for (const [x, z, w, d] of [[0, S / 2 - t / 2, S, t], [0, -S / 2 + t / 2, S, t], [S / 2 - t / 2, 0, t, S - 2 * t], [-S / 2 + t / 2, 0, t, S - 2 * t]]) Y.quti('granit', [x, H / 2, z], [w, H, d], '#ffffff', { uv: 0.8 });
  Y.quti('barg', [0, H - 0.06, 0], [S - 2 * t, 0.02, S - 2 * t], '#2a2018');
  const [cy, R] = [H + 0.1, 0.38];
  barglar(Y, rng, 260, (r) => { const a = r.range(0, 6.283); const e = r.range(-0.45, 1); const c = Math.sqrt(1 - e * e); const n = V(Math.cos(a) * c, e, Math.sin(a) * c); return { n, p: V(n.x * R * 0.85, cy + n.y * R * 0.7, n.z * R * 0.85) }; }, 0.13, ['#3f6b2a', '#4c7c31', '#35602a', '#5a8a3a']);
  // gortenziya boshlari: mayda to'rt yaproqli gullar
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4;
    const e = 0.95 - (k / 11) * 0.85;
    const c = Math.sqrt(1 - e * e);
    const o = V(Math.cos(a) * c * R * 0.92, cy + e * R * 0.92 + 0.03, Math.sin(a) * c * R * 0.92);
    const rr = rng.range(0.07, 0.088);
    const g = new THREE.IcosahedronGeometry(rr * 0.86, 1);
    Y.qosh('barg', g.translate(o.x, o.y, o.z), '#bcc49c');
    for (let i = 0; i < 34; i++) {
      const fy = 1 - (2 * (i + 0.5)) / 34;
      const fr = Math.sqrt(1 - fy * fy);
      const n = V(Math.cos(i * 2.39996) * fr, fy, Math.sin(i * 2.39996) * fr);
      const s = 0.03;
      const u = V(n.z + 0.01, 0.3, -n.x).cross(n).normalize();
      const w = n.clone().cross(u);
      const at = (p, q, h) => o.clone().addScaledVector(n, rr + h).addScaledVector(u, p * s).addScaledVector(w, q * s);
      const M = at(0, 0, -0.004);
      const pts = [];
      for (const [p, q] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) pts.push(M, at(p - q * 0.55, q + p * 0.55, 0.004), at(p + q * 0.55, q - p * 0.55, 0.004));
      const fg = new THREE.BufferGeometry().setFromPoints(pts);
      fg.setAttribute('normal', new THREE.Float32BufferAttribute(pts.flatMap(() => [n.x, n.y + 0.2, n.z]), 3));
      Y.qosh('barg', fg, rng.pick(['#d9dcc6', '#cfd5b8', '#e0e1d2', '#c3cba6']));
    }
  }
  return Y.tayyor();
}

/** Buta to'siq bo'lagi: X bo'ylab 1.6 m, yangi qirqilgan */
export function toSiq(rng = createRng(77)) {
  const Y = new Yigma();
  const [L, H, D] = [1.62, 0.56, 0.5];
  Y.quti('buta', [0, H / 2 - 0.02, 0], [L - 0.02, H - 0.06, D - 0.1], '#ffffff', { uv: 0.8 });
  const yuz = [[V(0, 1, 0), L * D], [V(0, 0, 1), L * H], [V(0, 0, -1), L * H]];
  barglar(Y, rng, 330, (r) => {
    let k = r.range(0, L * D + 2 * L * H);
    const [n] = yuz.find(([, s]) => (k -= s) < 0) || yuz[0];
    const x = r.range(-L / 2, L / 2);
    const p = n.y ? V(x, H - 0.06 + r.range(-0.03, 0.02), r.range(-D / 2, D / 2)) : V(x, r.range(0.04, H), n.z * (D / 2 - 0.05 + r.range(-0.03, 0.02)));
    return { p, n: V(r.range(-0.15, 0.15), n.y + 0.15, n.z).normalize() };
  }, 0.075, ['#37601f', '#456f27', '#2e521c', '#578233']);
  return Y.tayyor();
}

/** Chinor tagidagi cho'yan panjara: 1.6 m kvadrat, markazida teshik */
export function panjara() {
  const Y = new Yigma();
  const S = 0.8;
  for (const [x, z, w, d] of [[0, S - 0.03, 2 * S, 0.06], [0, -S + 0.03, 2 * S, 0.06], [S - 0.03, 0, 0.06, 2 * S], [-S + 0.03, 0, 0.06, 2 * S]]) Y.quti('temir', [x, 0.012, z], [w, 0.024, d], '#24262a');
  for (const r of [0.4, 0.58, 0.74]) Y.qosh('temir', new THREE.RingGeometry(r - 0.02, r + 0.02, 32).rotateX(-Math.PI / 2).translate(0, 0.022, 0), '#2a2d31');
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const chet = Math.min((S - 0.04) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), 1.06);
    const l = chet - 0.4;
    Y.qosh('temir', new THREE.PlaneGeometry(l, 0.026).rotateX(-Math.PI / 2).translate(0.4 + l / 2, 0.02, 0).rotateY(a), '#26282c');
  }
  return Y.tayyor();
}

// ---------------------------------------------------------------- chizish

const _p = new THREE.Vector3();
/** Bo'laklar (material → geometriya) × matritsalar. Masofadan uzoqdagilari 0.25 s da bir yashiriladi */
export function joyla(scene, bolak, mats, matritsa, maxDist, { cast = true, soyasiz = [] } = {}) {
  if (!matritsa.length) return [];
  const pos = matritsa.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  return [...bolak].map(([k, geo]) => {
    const bm = new THREE.BatchedMesh(matritsa.length, geo.attributes.position.count, 0, mats[k]);
    const id = bm.addGeometry(geo);
    for (const m of matritsa) bm.setMatrixAt(bm.addInstance(id), m);
    bm.castShadow = cast && !soyasiz.includes(k);
    bm.receiveShadow = k !== 'chiroq';
    bm.perObjectFrustumCulled = true;
    bm.name = `jihoz-${k}`;
    let last = -1;
    const orig = bm.onBeforeRender.bind(bm);
    bm.onBeforeRender = (r, s, cam, ...rest) => {
      const now = performance.now();
      if (now - last > 250 && cam.isPerspectiveCamera) {
        last = now;
        _p.copy(cam.position);
        for (let i = 0; i < pos.length; i++) bm.setVisibleAt(i, pos[i].distanceToSquared(_p) < maxDist * maxDist);
      }
      return orig(r, s, cam, ...rest);
    };
    scene.add(bm);
    return bm;
  });
}

/** Buta to'siq sirti: ustma-ust mayda barglar, chuqurda qorong'i */
export function butaTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#0f1c09';
  x.fillRect(0, 0, 512, 512);
  const rng = createRng(9);
  const N = 2600;
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const [px, py, a, l] = [rng.range(0, 512), rng.range(0, 512), rng.range(0, 6.28), rng.range(15, 26)];
    const g = 34 + t * 62 + rng.range(-10, 14);
    for (const ox of [0, -512, 512]) for (const oy of [0, -512, 512]) {
      if (px + ox < -30 || px + ox > 542 || py + oy < -30 || py + oy > 542) continue;
      x.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), px + ox, py + oy);
      x.fillStyle = `rgb(${g * 0.6},${g * 1.05},${g * 0.32})`;
      x.beginPath(); x.moveTo(0, -l / 2); x.quadraticCurveTo(l * 0.42, 0, 0, l / 2); x.quadraticCurveTo(-l * 0.42, 0, 0, -l / 2); x.fill();
      x.strokeStyle = `rgba(${g * 1.1},${g * 1.6},${g * 0.7},.55)`;
      x.beginPath(); x.moveTo(0, -l / 2); x.lineTo(0, l / 2); x.stroke();
    }
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** O'yma panjara naqshi (51: balkon va friz): sakkiz qirrali gul, takrorlanadi */
export function ornamentTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#e3d3b4';
  x.fillRect(0, 0, 256, 256);
  const chiz = (dx, dy, rang) => {
    x.save();
    x.translate(dx, dy);
    x.fillStyle = rang;
    for (const [cx, cy] of [[64, 64], [192, 64], [64, 192], [192, 192]]) {
      for (let i = 0; i < 8; i++) {
        x.save();
        x.translate(cx, cy);
        x.rotate((i * Math.PI) / 4);
        x.beginPath(); x.moveTo(0, 13); x.quadraticCurveTo(15, 30, 0, 50); x.quadraticCurveTo(-15, 30, 0, 13); x.fill();
        x.restore();
      }
      for (const [a, b] of [[-58, -58], [58, -58], [-58, 58], [58, 58]]) { x.beginPath(); x.moveTo(cx + a, cy + b * 0.42); x.lineTo(cx + a * 0.42, cy + b); x.lineTo(cx + a, cy + b); x.fill(); }
    }
    x.restore();
  };
  chiz(-2, -2, '#fff2d6');
  chiz(1.5, 1.5, '#8d7a5b');
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Donador granit: mayda dog'li takrorlanadigan tekstura */
export function granitTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const d = x.createImageData(256, 256);
  const rng = createRng(5);
  for (let i = 0; i < d.data.length; i += 4) {
    const h = rng.range(0, 1);
    const v = h < 0.12 ? rng.range(70, 110) : h > 0.88 ? rng.range(195, 225) : rng.range(142, 176);
    d.data.set([v, v * 0.985, v * 0.96, 255], i);
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
