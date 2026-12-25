import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { naqshlar } from './naqsh.js';
import { materials } from './builder.js';

// Supermarket javonlari: baland javonlar va ularga terilgan mollar. Mollar to'rt xil idish
// (quti, banka, shisha, xalta), hammasi InstancedMesh: 1000 ga yaqin mol 8 ta chizishga sig'adi.

const tekis = (g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; };
const lathe = (p, n = 12) => new T.LatheGeometry(p.map((v) => new T.Vector2(...v)), n);
const belbog = (r, y0, y1) => new T.CylinderGeometry(r, r, y1 - y0, 12, 1, true, -1.1, 2.2).translate(0, (y0 + y1) / 2, 0);
const oldi = (w, h, y, z) => new T.PlaneGeometry(w, h).translate(0, y, z);
// [geometriya, yorliq, kenglik]
const IDISH = () => [
  [new T.BoxGeometry(0.135, 0.22, 0.08).translate(0, 0.11, 0), oldi(0.1, 0.13, 0.12, 0.0415), 0.15],
  [lathe([[0, 0], [0.046, 0], [0.049, 0.008], [0.047, 0.016], [0.047, 0.112], [0.049, 0.12], [0.042, 0.126], [0, 0.124]]), belbog(0.0485, 0.02, 0.108), 0.11],
  [lathe([[0, 0], [0.038, 0], [0.042, 0.01], [0.042, 0.15], [0.034, 0.18], [0.016, 0.21], [0.015, 0.24], [0.019, 0.242], [0.019, 0.262], [0, 0.262]]), belbog(0.0432, 0.045, 0.13), 0.1],
  [mergeGeometries([new T.SphereGeometry(1, 12, 8).scale(0.075, 0.1, 0.045).translate(0, 0.1, 0), new T.BoxGeometry(0.14, 0.024, 0.012).translate(0, 0.205, 0)].map(tekis)), oldi(0.085, 0.09, 0.1, 0.047), 0.16],
];
const RANG = ['#c8402f', '#f0b42f', '#2f7f63', '#2d62a3', '#f3ead6', '#e57a35', '#7a3f86', '#5fa3c7', '#8c5a34', '#9dbb4a'];

export function createStock(scene) {
  const n = naqshlar();
  const m = materials();
  const lists = [[], [], [], []];
  const idish = IDISH();
  let seed = 41;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const o = new T.Object3D();
  /** Bir qator mol: (x, z) dan (ux, uz) bo'ylab, uzunlik len; yaw — mol qaragan tomon */
  function qator(x, y, z, ux, uz, len, yaw, balandlik = 0.3) {
    let p = 0.05;
    while (p < len - 0.12) {
      let tur = Math.floor(rnd() * 4);
      if (balandlik < 0.27 && tur === 2) tur = 1;
      const w = idish[tur][2], soni = 4 + Math.floor(rnd() * 5), rang = RANG[Math.floor(rnd() * RANG.length)], yor = Math.floor(rnd() * 16);
      const ustma = tur === 1 && balandlik > 0.27 ? 2 : 1;
      for (let i = 0; i < soni && p + w < len; i++, p += w) {
        if (rnd() < 0.03) continue; // kimdir olib ketgan
        for (let u = 0; u < ustma; u++) lists[tur].push([x + ux * (p + w / 2), y + u * 0.126, z + uz * (p + w / 2), yaw + (rnd() - 0.5) * 0.12, rang, yor]);
      }
      p += 0.03;
    }
  }
  /** Javon: markaz (x, z), uzunlik len, yaw — old tomoni. tokcha — qavatlar soni */
  function javon(b, x, z, len, yaw, { h = 2.1, d = 0.46, qavat = 5, solid = true } = {}) {
    const [fx, fz] = [Math.round(Math.sin(yaw)), Math.round(Math.cos(yaw))]; // old tomon
    const [ux, uz] = [fz, -fx]; // uzunasi
    const box = (mat, a, y, c, w, hh, t, opt) => b.box(mat, x + ux * a + fx * c, y, z + uz * a + fz * c, fx ? t : w, hh, fx ? w : t, opt);
    box(n.devorOq, 0, 0, -d / 2 + 0.02, len, h, 0.04, { uv: 2 });
    box(m.darkMetal, 0, 0, 0.0, len, 0.1, d - 0.05);
    if (solid) b.solid(x, 0, z, fx ? d : len, h, fx ? len : d);
    for (let k = 0; k <= Math.round(len / 1.2); k++) box(m.white, -len / 2 + (len * k) / Math.round(len / 1.2), 0, 0, 0.03, h, d - 0.04);
    box(n.yashil, 0, h, 0, len, 0.13, d);
    const oraliq = (h - 0.12) / qavat;
    for (let q = 0; q < qavat; q++) {
      const y = 0.12 + q * oraliq;
      box(m.white, 0, y - 0.02, 0, len, 0.024, d);
      const g = new T.PlaneGeometry(len, 0.052);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 0.8) + q * 0.37);
      g.rotateY(yaw).translate(x + fx * (d / 2 + 0.006), y - 0.012, z + fz * (d / 2 + 0.006));
      b.add(n.narx, g);
      for (const c of [d / 2 - 0.09, d / 2 - 0.24]) qator(x - ux * (len / 2) + fx * c, y + 0.005, z - uz * (len / 2) + fz * c, ux, uz, len, yaw, oraliq);
    }
  }
  function build() {
    const rang = new T.Color();
    idish.forEach(([govda, yorliq], t) => {
      const L = lists[t];
      if (!L.length) return;
      const A = new T.InstancedMesh(govda, new T.MeshStandardMaterial({ roughness: 0.42 }), L.length);
      const B = new T.InstancedMesh(yorliq, n.yorliq, L.length);
      B.geometry.setAttribute('aYor', new T.InstancedBufferAttribute(Float32Array.from(L, (l) => l[5]), 1));
      L.forEach(([x, y, z, yaw, c], i) => {
        o.position.set(x, y, z);
        o.rotation.y = yaw;
        o.updateMatrix();
        A.setMatrixAt(i, o.matrix);
        B.setMatrixAt(i, o.matrix);
        A.setColorAt(i, rang.set(c));
      });
      A.computeBoundingSphere();
      B.computeBoundingSphere();
      scene.add(A, B);
    });
    return lists.reduce((s, l) => s + l.length, 0);
  }
  return { javon, qator, build };
}
