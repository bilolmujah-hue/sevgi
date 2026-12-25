import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Mayda protsedural qismlar (soat, sumka) va naqsh teksturalari (do'ppi, atlas, soqol shovqini).
// Soch, soqol, ko'zoynak, kiyim — Blender'da tayyorlangan haqiqiy modellar (library.js).

const merge = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);

function sphere(r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) {
  const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

/** Soat: [tasma, siferblat]. "Qo'l fazosi": +Y bilak bo'ylab, metr */
export function watchGeometry() {
  const band = new THREE.TorusGeometry(0.0315, 0.0045, 8, 28);
  band.rotateX(Math.PI / 2);
  band.scale(1, 2.1, 0.86);
  const body = new THREE.CylinderGeometry(0.0165, 0.0175, 0.008, 20);
  body.rotateZ(Math.PI / 2);
  body.translate(0.034, 0, 0);
  const face = new THREE.CylinderGeometry(0.0145, 0.0145, 0.002, 20);
  face.rotateZ(Math.PI / 2);
  face.translate(0.0388, 0, 0);
  return [merge([band, body]), face];
}

/** Yumaloq qirrali quti (sumkalar uchun) */
function softBox(w, h, d, r = 0.025) {
  const s = new THREE.Shape();
  const x = w / 2 - r;
  const y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2);
  s.absarc(-x, y, r, Math.PI / 2, Math.PI);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5);
  s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 5 });
  g.translate(0, 0, -(d - 0.02) / 2);
  g.deleteAttribute('uv');
  return g;
}
/** Tasma: nuqtalar bo'ylab yassi lenta */
function strap(pts, w = 0.016) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(c, 28, w, 5, false);
  g.deleteAttribute('uv');
  return g;
}

/**
 * Sumkalar, bind fazosida (metr emas, model birligi). hit(origin, dir) → kiyim sirtigacha masofa yoki null:
 * tasma kiyim ustiga aniq yotadi. P: {spine, shoulder(y), hip(y)}
 */
export function bagGeometry(type, hit, P) {
  /** C markazdan yo'nalishlar bo'ylab sirt nuqtalari (tashqaridan ichkariga nur) */
  const wrap = (C, dirs, off = 0.007) => {
    let last = 0.13;
    return dirs.map((d) => {
      const v = new THREE.Vector3(...d).normalize();
      const o = C.clone().addScaledVector(v, 0.6);
      const h = hit(o, v.clone().negate());
      if (h !== null && h < 0.57) last = 0.6 - h;
      return C.clone().addScaledVector(v, last + off).toArray();
    });
  };
  if (type === 1) {
    // yelka sumkasi: o'ng sonda, tasma chap yelkadan qiya o'tadi
    const top = new THREE.Vector3(0.075, P.shoulder, P.z);
    const low = new THREE.Vector3(-0.15, P.hip, P.z);
    const C = top.clone().add(low).multiplyScalar(0.5);
    const u = top.clone().sub(low).normalize();
    const dirs = [];
    for (let i = 0; i <= 22; i++) {
      const t = Math.PI * (0.94 - (1.88 * i) / 22);
      dirs.push([u.x * Math.cos(t), u.y * Math.cos(t), Math.sin(t)]);
    }
    const pts = wrap(C, dirs);
    const bag = softBox(0.22, 0.17, 0.07);
    bag.rotateY(Math.PI / 2);
    const side = 0.6 - (hit(new THREE.Vector3(-0.6, P.hip - 0.02, P.z), new THREE.Vector3(1, 0, 0)) ?? 0.44);
    bag.translate(-side - 0.045, P.hip - 0.07, P.z + 0.01);
    pts.unshift([-side - 0.04, P.hip + 0.01, P.z + 0.09]);
    pts.push([-side - 0.04, P.hip + 0.01, P.z - 0.07]);
    return merge([bag, strap(pts, 0.0075)]);
  }
  // ryukzak: orqada, ikki yelka tasmasi
  const y = P.shoulder - 0.2;
  const back = 0.6 - (hit(new THREE.Vector3(0, y + 0.06, P.z - 0.6), new THREE.Vector3(0, 0, 1)) ?? 0.48);
  const pack = softBox(0.25, 0.34, 0.11, 0.05);
  pack.translate(0, y, P.z - back - 0.062);
  const pocket = softBox(0.18, 0.14, 0.045, 0.03);
  pocket.translate(0, y - 0.07, P.z - back - 0.135);
  const list = [pack, pocket];
  for (const s of [-1, 1]) {
    const C = new THREE.Vector3(s * 0.085, P.shoulder - 0.13, P.z);
    const dirs = [];
    for (let i = 0; i <= 14; i++) {
      const t = Math.PI * (0.86 - (1.12 * i) / 14); // orqadan yelka ustidan oldinga
      dirs.push([s * 0.25 * Math.max(0, i / 14 - 0.6), Math.sin(t), Math.cos(t) * -1 * -1]);
    }
    const pts = wrap(C, dirs);
    pts.unshift([s * 0.07, y + 0.13, P.z - back - 0.02]);
    list.push(strap(pts, 0.0105));
  }
  return merge(list);
}

/** Qo'l sumkasi: kaftdan pastga (-Y) osilgan */
export function handbagGeometry() {
  const bag = softBox(0.24, 0.16, 0.08);
  bag.translate(0, -0.18, 0);
  const handle = new THREE.TorusGeometry(0.07, 0.006, 6, 20, Math.PI);
  handle.translate(0, -0.1, 0);
  handle.deleteAttribute('uv');
  return merge([bag, handle]);
}

// ------------------------------------------------------------------ naqsh teksturalari

let doppiTex = null;
/** Do'ppi (Chust uslubi): yuqori yarmi — yon tasma (4 qalampir + mayda ark), pastki chap chorak — tepasi */
export function getDoppiTexture() {
  if (doppiTex) return doppiTex;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#121214';
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = g.fillStyle = '#f0ece0';
  const qalampir = (x, y, s, rot) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(s, s);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-12, 26);
    g.bezierCurveTo(-34, 4, -16, -30, 14, -26);
    g.bezierCurveTo(4, -18, 2, -8, 10, 6);
    g.bezierCurveTo(16, 20, 2, 34, -12, 26);
    g.fill();
    g.fillStyle = '#121214';
    g.beginPath();
    g.arc(-6, 8, 6, 0, 7);
    g.fill();
    g.fillStyle = '#f0ece0';
    g.restore();
  };
  // yon tomoni (canvas tepasi = UV v 1): 4 tomon
  for (let i = 0; i < 4; i++) {
    qalampir(64 + i * 128, 120, 1.7, 0);
    g.fillRect(i * 128 - 1, 20, 2, 190);
  }
  g.fillRect(0, 224, 512, 4);
  for (let x = 8; x < 512; x += 16) {
    g.beginPath();
    g.arc(x, 246, 6, Math.PI, 0);
    g.lineWidth = 2;
    g.stroke();
  }
  // tepasi: markazi (128, 384)
  for (let i = 0; i < 4; i++) {
    const t = Math.PI / 4 + (i * Math.PI) / 2;
    qalampir(128 + Math.cos(t) * 62, 384 + Math.sin(t) * 62, 1.25, t + Math.PI / 2);
    g.beginPath();
    g.moveTo(128, 384);
    g.lineTo(128 + Math.cos(t + Math.PI / 4) * 118, 384 + Math.sin(t + Math.PI / 4) * 118);
    g.lineWidth = 2;
    g.stroke();
  }
  doppiTex = new THREE.CanvasTexture(c);
  doppiTex.colorSpace = THREE.SRGBColorSpace;
  doppiTex.wrapS = THREE.RepeatWrapping;
  doppiTex.anisotropy = 4;
  // GLB UV'larida v pastga qaraydi: canvas koordinatasi bilan bir xil
  doppiTex.flipY = false;
  return doppiTex;
}

const atlasTex = new Map();
/** Atlas (abr) naqshi: vertikal yo'llar, chetlari "suzgan" romb va tilsimlar. main — asosiy rang */
export function getAtlasTexture(main = null, repeat = 1) {
  const key = `${main}|${repeat}`;
  if (atlasTex.has(key)) return atlasTex.get(key);
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const pal = [main || '#b3202e', '#f0c23a', '#1d5fa8', '#f4f0e2', '#1f7a4a', '#17171c'];
  g.fillStyle = pal[0];
  g.fillRect(0, 0, N, N);
  // har ustun (ip) biroz siljigan: abrband bo'yashning xira cheti
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let x = 0; x < N; x++) {
    const j = (rnd() - 0.5) * 9;
    const u = Math.abs(((x / N) * 4) % 1 - 0.5) * 2; // 4 yo'l, 0 markaz..1 chet
    const band = Math.floor((x / N) * 4);
    const bar = (y, h, col) => {
      g.fillStyle = col;
      for (const o of [-N, 0, N]) g.fillRect(x, y + j + o, 1, h);
    };
    const p = band % 2;
    if (u < 0.92) {
      const d = (1 - u / 0.92) * 58;
      bar(64 + p * 64 - d, d * 2, pal[3]);
      if (d > 12) bar(64 + p * 64 - d + 9, d * 2 - 18, pal[1 + p]);
      if (d > 30) bar(64 + p * 64 - d + 26, d * 2 - 52, pal[5]);
      const e = (1 - u) * 26;
      bar(192 + p * 64 - e, e * 2, pal[4 - p * 2]);
    } else bar(0, N, pal[5]);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  atlasTex.set(key, t);
  return t;
}

let hairNoise = null;
/** Soqol tolalari: vertikal cho'zilgan shovqin */
export function getHairNoise() {
  if (hairNoise) return hairNoise;
  const N = 256;
  let sd = 7;
  const a = new Float32Array(N * N).map(() => (sd = (sd * 16807) % 2147483647) / 2147483647);
  const d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += a[((j + k) % N) * N + i];
      const c = Math.min(255, Math.max(0, ((v / 4 - 0.5) * 2 + 0.5) * 255));
      d.set([c, c, c, 255], (j * N + i) * 4);
    }
  hairNoise = new THREE.DataTexture(d, N, N);
  hairNoise.wrapS = hairNoise.wrapT = THREE.RepeatWrapping;
  hairNoise.minFilter = THREE.LinearMipmapLinearFilter;
  hairNoise.magFilter = THREE.LinearFilter;
  hairNoise.generateMipmaps = true;
  hairNoise.needsUpdate = true;
  return hairNoise;
}
