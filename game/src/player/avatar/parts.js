import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Protsedural avatar qismlari: soch (12), soqol (5), ko'zoynak, soat, sumka, do'ppi, ro'mol, yubka.
// "Bosh fazosi": markaz = boshning o'rtasi, +Y tepaga, +Z yuz tomon, birlik = bosh radiusi (r=1).
// Keyin apply.js ularni haqiqiy o'lchamga keltirib suyakka biriktiradi.

const merge = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);

/** Bosh ustidagi "qalpoq": peshona ochiq qoladi (old cheti balandroq) */
function cap(radius = 1.06, cover = 0.56, tilt = -0.28) {
  const g = new THREE.SphereGeometry(radius, 16, 8, 0, Math.PI * 2, 0, Math.PI * cover);
  g.rotateX(tilt);
  return g;
}

function sphere(r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 8) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3));
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

/** Orqa va yonlarni o'raydigan ochiq silindr (old tomoni ochiq: yuz ko'rinadi) */
function backShell(rTop, rBot, yTop, yBot, frontOpen = 120) {
  const open = (frontOpen * Math.PI) / 180;
  const g = new THREE.CylinderGeometry(rTop, rBot, yTop - yBot, 14, 2, true, open / 2, Math.PI * 2 - open);
  g.translate(0, (yTop + yBot) / 2, 0);
  return g;
}

// ------------------------------------------------------------------ soch

export function hairGeometry(style) {
  switch (style) {
    case 0:
      return null; // kal
    case 1:
      return cap(1.025, 0.5, -0.22); // kirpi
    case 2:
      return merge([cap(1.07, 0.55, -0.25), sphere(0.5, 0, 0.62, 0.62, 1.4, 0.35, 0.6)]); // qisqa
    case 3:
      return merge([cap(1.07, 0.55, -0.25), sphere(0.6, 0.38, 0.78, 0.35, 1.2, 0.42, 1.25)]); // yon taroq
    case 4: {
      // jingalak: qalpoq ustida ko'p kichik halqalar
      const parts = [cap(1.08, 0.56, -0.25)];
      for (let i = 0; i < 34; i++) {
        const th = (i * 2.399963) % (Math.PI * 2);
        const ph = 0.15 + ((i * 0.6180339) % 1) * 1.15;
        const x = Math.sin(ph) * Math.cos(th) * 1.08;
        const y = Math.cos(ph) * 1.08;
        const z = Math.sin(ph) * Math.sin(th) * 1.08;
        if (z > 0.55 && y < 0.55) continue; // yuz oldi bo'sh
        parts.push(sphere(0.26, x, y, z, 1, 1, 1, 5));
      }
      return merge(parts);
    }
    case 5:
      return merge([cap(1.09, 0.55, -0.25), backShell(1.12, 1.18, 0.3, -0.85)]); // kare
    case 6:
      return merge([cap(1.09, 0.55, -0.25), backShell(1.12, 1.05, 0.3, -2.1, 140)]); // uzun to'g'ri
    case 7: {
      // dum: orqada osilgan
      const tail = new THREE.CapsuleGeometry(0.28, 1.3, 4, 10);
      tail.rotateX(0.35);
      tail.translate(0, -0.35, -1.2);
      return merge([cap(1.07, 0.6, -0.2), tail, sphere(0.3, 0, 0.45, -1.02)]);
    }
    case 8:
      return merge([cap(1.07, 0.6, -0.2), sphere(0.46, 0, 0.98, -0.62)]); // tugun
    case 9:
      return merge([cap(1.07, 0.6, -0.2), sphere(0.38, 0.72, 0.82, -0.2), sphere(0.38, -0.72, 0.82, -0.2)]); // ikki tugun
    case 10: {
      // o'rim: orqada pastga tushgan halqalar zanjiri
      const parts = [cap(1.07, 0.6, -0.2)];
      for (let i = 0; i < 8; i++) parts.push(sphere(0.27 - i * 0.012, 0, -0.1 - i * 0.27, -1.08 - Math.sin(i * 0.4) * 0.05, 1, 1.15, 1, 8));
      return merge(parts);
    }
    case 11:
      return merge([cap(1.04, 0.52, -0.22), sphere(0.36, 0, 1.0, 0.0, 0.8, 1.15, 2.6)]); // tik
    default:
      return cap();
  }
}

// ------------------------------------------------------------------ soqol (yuz oldi yarmi)

function faceShell(r, thetaFrom, thetaTo) {
  // old yarim: phi 0..π (x = -cos φ sin θ, z = sin φ sin θ → z ≥ 0)
  return new THREE.SphereGeometry(r, 12, 5, 0, Math.PI, Math.PI * thetaFrom, Math.PI * (thetaTo - thetaFrom));
}

export function beardGeometry(type) {
  const mustache = () => {
    const g = new THREE.CapsuleGeometry(0.07, 0.42, 3, 8);
    g.rotateZ(Math.PI / 2);
    g.translate(0, -0.3, 0.98);
    return g;
  };
  switch (type) {
    case 1:
      return { geo: faceShell(1.012, 0.6, 0.92), opacity: 0.45 }; // qirtishlangan
    case 2:
      return { geo: mustache(), opacity: 1 };
    case 3:
      return { geo: merge([mustache(), sphere(0.24, 0, -0.78, 0.8, 1, 1.25, 0.8)]), opacity: 1 }; // echki soqol
    case 4:
      return { geo: merge([faceShell(1.05, 0.62, 0.95), sphere(0.42, 0, -0.85, 0.62, 1.2, 0.9, 0.8)]), opacity: 1 };
    case 5:
      return { geo: merge([faceShell(1.05, 0.62, 0.95), sphere(0.42, 0, -0.85, 0.62, 1.2, 0.9, 0.8), mustache()]), opacity: 1 };
    default:
      return null;
  }
}

// ------------------------------------------------------------------ ko'zoynak

export function glassesGeometry(type) {
  if (!type) return null;
  const frame = [];
  const lenses = [];
  for (const s of [-1, 1]) {
    if (type === 2) {
      // to'rtburchak ramka
      for (const [w, h, x, y] of [[0.5, 0.05, 0, 0.17], [0.5, 0.05, 0, -0.17], [0.05, 0.38, 0.25, 0], [0.05, 0.38, -0.25, 0]]) {
        const b = new THREE.BoxGeometry(w, h, 0.04);
        b.translate(s * 0.34 + x, 0.08 + y, 1.04);
        frame.push(b);
      }
    } else {
      const t = new THREE.TorusGeometry(0.2, 0.03, 6, 16);
      t.translate(s * 0.34, 0.08, 1.04);
      frame.push(t);
    }
    const lens = new THREE.CircleGeometry(type === 2 ? 0.22 : 0.19, 16);
    lens.translate(s * 0.34, 0.08, 1.035);
    lenses.push(lens);
    // dastasi (quloqqacha)
    const arm = new THREE.BoxGeometry(0.03, 0.03, 0.95);
    arm.translate(s * 0.58, 0.1, 0.55);
    frame.push(arm);
  }
  const bridge = new THREE.BoxGeometry(0.2, 0.03, 0.03);
  bridge.translate(0, 0.12, 1.05);
  frame.push(bridge);
  return { frame: merge(frame), lenses: type === 3 ? merge(lenses) : null };
}

// ------------------------------------------------------------------ bosh kiyimlari

/** Do'ppi: to'rt qirrali, tepasi tekis */
export function doppiGeometry() {
  const side = new THREE.CylinderGeometry(0.86, 1.0, 0.5, 4, 1, true);
  side.rotateY(Math.PI / 4);
  const top = new THREE.CylinderGeometry(0.86, 0.86, 0.02, 4);
  top.rotateY(Math.PI / 4);
  top.translate(0, 0.25, 0);
  const g = merge([side, top]);
  g.rotateX(-0.12);
  g.translate(0, 0.78, -0.08);
  return g;
}

/** Ro'mol: boshni o'raydi, orqada osilib turadi, yuz ochiq */
export function romolGeometry() {
  const top = new THREE.SphereGeometry(1.14, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  top.rotateX(-0.42);
  const back = backShell(1.12, 1.25, 0.1, -1.55, 150);
  const knot = sphere(0.3, 0, -1.1, -0.95, 1.2, 0.8, 0.8);
  return merge([top, back, knot]);
}

// ------------------------------------------------------------------ boshqa

/** Soat: bilak atrofida halqa + siferblat. "Qo'l fazosi": +Y bilak bo'ylab, birlik = metr */
export function watchGeometry() {
  const band = new THREE.TorusGeometry(0.036, 0.009, 6, 18);
  band.rotateX(Math.PI / 2);
  const face = new THREE.CylinderGeometry(0.019, 0.019, 0.01, 14);
  face.rotateZ(Math.PI / 2);
  face.translate(0.043, 0, 0);
  return merge([band, face]);
}

/** Sumkalar: "tana fazosi" (Spine2 atrofida), +Z oldinga, metr */
export function bagGeometry(type) {
  if (type === 1) {
    // yelka sumkasi: o'ng sonda sumka, ko'krak bo'ylab qiya tasma
    const bag = new THREE.BoxGeometry(0.08, 0.24, 0.3);
    bag.translate(-0.22, -0.42, 0.02);
    const strap = new THREE.TorusGeometry(0.33, 0.012, 4, 30, Math.PI * 1.25);
    strap.rotateY(Math.PI / 2);
    strap.rotateX(0.9);
    strap.translate(0, -0.12, 0);
    return merge([bag, strap]);
  }
  if (type === 2) {
    // ryukzak: orqada
    const pack = new THREE.BoxGeometry(0.3, 0.38, 0.15);
    pack.translate(0, -0.08, -0.2);
    const top = sphere(0.15, 0, 0.1, -0.2, 1, 0.4, 0.5);
    return merge([pack, top]);
  }
  return null;
}

/** Qo'l sumkasi: qo'l fazosida (o'ng kaft), pastga osilgan */
export function handbagGeometry() {
  const bag = new THREE.BoxGeometry(0.26, 0.18, 0.09);
  bag.translate(0, -0.2, 0);
  const handle = new THREE.TorusGeometry(0.07, 0.01, 4, 14, Math.PI);
  handle.translate(0, -0.11, 0);
  return merge([bag, handle]);
}

/** Yubka: kesik konus. Yuqori cheti y=0 da, pastga `length` m. O'lchamlar suyaklardan olinadi */
export function skirtGeometry(waist = 0.17, length = 0.4) {
  const g = new THREE.CylinderGeometry(waist, waist * 1.6, length, 16, 1, true);
  g.translate(0, -length / 2, 0);
  return g;
}

// ------------------------------------------------------------------ naqsh teksturalari

let doppiTex = null;
/** Do'ppi: qora fonda oq "qalampir" naqshi (Chust do'ppisi uslubida) */
export function getDoppiTexture() {
  if (doppiTex) return doppiTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#121212';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#f2efe6';
  for (let i = 0; i < 4; i++) {
    const cx = 32 + i * 64;
    // qalampir: egilgan tomchi
    g.beginPath();
    g.moveTo(cx - 10, 44);
    g.bezierCurveTo(cx - 18, 20, cx + 4, 6, cx + 12, 16);
    g.bezierCurveTo(cx + 2, 18, cx - 2, 30, cx + 6, 46);
    g.closePath();
    g.fill();
    g.fillRect(cx - 30, 56, 60, 3);
  }
  doppiTex = new THREE.CanvasTexture(c);
  doppiTex.colorSpace = THREE.SRGBColorSpace;
  doppiTex.wrapS = THREE.RepeatWrapping;
  return doppiTex;
}

let atlasTex = null;
/** Atlas (abr) naqshi: rang-barang to'lqinli chiziqlar */
export function getAtlasTexture() {
  if (atlasTex) return atlasTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const cols = ['#c8203a', '#f2c230', '#1d6fb0', '#2e8a4a', '#f2f0ea', '#6a2a8a'];
  for (let x = 0; x < 128; x += 2) {
    for (let k = 0; k < cols.length; k++) {
      g.fillStyle = cols[k];
      const y0 = (k * 128) / cols.length + Math.sin((x / 128) * Math.PI * 4 + k) * 7;
      g.fillRect(x, y0, 2, 128 / cols.length + 2);
    }
  }
  atlasTex = new THREE.CanvasTexture(c);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.wrapS = atlasTex.wrapT = THREE.RepeatWrapping;
  return atlasTex;
}
