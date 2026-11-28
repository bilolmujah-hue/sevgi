import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FACADE_GRID } from './textures.js';

// Geometriya yordamchilari va "chelaklar": bir xil materialli hamma bo'laklar
// shaharning to'rt choragi bo'yicha bitta mesh'ga birlashtiriladi.
// Natija: o'nlab draw call (minglab emas), chorak bo'yicha frustum culling saqlanadi.

export class Buckets {
  constructor() {
    this.map = new Map();
  }

  /** key: material nomi; x,z: chorakni aniqlash uchun */
  add(key, geo, x = 0, z = 0) {
    const chunk = (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0);
    const k = `${key}|${chunk}`;
    if (!this.map.has(k)) this.map.set(k, []);
    this.map.get(k).push(geo);
  }

  /** materials: {key: Material}. Qaytaradi: Mesh[] */
  build(materials, { castShadow = {}, receiveShadow = true } = {}) {
    const meshes = [];
    for (const [k, list] of this.map) {
      const key = k.split('|')[0];
      const mat = materials[key];
      if (!mat) throw new Error(`Material yo'q: ${key}`);
      const merged = mergeGeometries(list.map(normalizeAttributes), false);
      list.forEach((g) => g.dispose());
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = k;
      mesh.castShadow = castShadow[key] ?? true;
      mesh.receiveShadow = receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      meshes.push(mesh);
    }
    return meshes;
  }
}

/** mergeGeometries hamma geometriyada bir xil atributlar bo'lishini talab qiladi */
function normalizeAttributes(g) {
  const geo = g.index ? g.toNonIndexed() : g;
  const n = geo.attributes.position.count;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!geo.attributes.color) {
    const c = new Float32Array(n * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  for (const name of Object.keys(geo.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name);
  }
  return geo;
}

/** Oddiy quti (markazi x,z; pastki y0). UV metrda (tekstura repeat bilan ishlaydi) */
export function box(x, y0, z, w, h, d, uvScale = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvScale !== 1) {
    const uv = g.attributes.uv;
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(nrm.getX(i));
      const ny = Math.abs(nrm.getY(i));
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      if (ny > 0.5) uv.setXY(i, (px + x) / uvScale, (pz + z) / uvScale);
      else if (nx > 0.5) uv.setXY(i, (pz + z) / uvScale, (py + y0) / uvScale);
      else uv.setXY(i, (px + x) / uvScale, (py + y0) / uvScale);
    }
  }
  g.translate(x, y0 + h / 2, z);
  return g;
}

/** Tekis to'rtburchak (yerga yotqizilgan), UV metr/uvScale */
export function groundQuad(x, y, z, w, d, uvScale = 1) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  const pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + x) / uvScale, -(pos.getZ(i) + z) / uvScale);
  g.translate(x, y, z);
  return g;
}

/**
 * Bino fasadi: 4 ta yon devor, UV "oyna birligida" (bay × qavat), FACADE_GRID ga bo'lingan.
 * ox, oy: tasodifiy siljish (har bino har xil yonib turgan derazalar naqshini oladi).
 */
export function facadeBox(x, y0, z, w, h, d, { bayW = 3.2, floorH = 3.5, ox = 0, oy = 0, gridU = FACADE_GRID, gridV = FACADE_GRID } = {}) {
  const pos = [];
  const nrm = [];
  const uv = [];
  const hw = w / 2;
  const hd = d / 2;
  const sides = [
    // [boshlanish x,z], [yo'nalish], uzunlik, normal
    [[x - hw, z + hd], [1, 0], w, [0, 0, 1]],
    [[x + hw, z - hd], [-1, 0], w, [0, 0, -1]],
    [[x + hw, z + hd], [0, -1], d, [1, 0, 0]],
    [[x - hw, z - hd], [0, 1], d, [-1, 0, 0]],
  ];
  for (const [[sx, sz], [dx, dz], len, n] of sides) {
    const u1 = len / bayW;
    const v1 = h / floorH;
    const ex = sx + dx * len;
    const ez = sz + dz * len;
    const quad = [
      [sx, y0, sz, 0, 0],
      [ex, y0, ez, u1, 0],
      [ex, y0 + h, ez, u1, v1],
      [sx, y0, sz, 0, 0],
      [ex, y0 + h, ez, u1, v1],
      [sx, y0 + h, sz, 0, v1],
    ];
    for (const [px, py, pz, u, v] of quad) {
      pos.push(px, py, pz);
      nrm.push(...n);
      uv.push((u + ox) / gridU, (v + oy) / gridV);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Silindr minora fasadi (yon tomoni), UV oyna birligida */
export function facadeCylinder(x, y0, z, r, h, { bayW = 3.2, floorH = 3.6, ox = 0, oy = 0, segments = 28 } = {}) {
  const g = new THREE.CylinderGeometry(r, r, h, segments, 1, true);
  const uv = g.attributes.uv;
  const circ = 2 * Math.PI * r;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * (circ / bayW) + ox) / FACADE_GRID, (uv.getY(i) * (h / floorH) + oy) / FACADE_GRID);
  }
  g.translate(x, y0 + h / 2, z);
  return g;
}

/** Vertikal to'rtburchak (devorga yopishgan: vivesk, LED ekran). nx,nz: tashqariga normal */
export function wallQuad(x, y, z, w, h, nx, nz, uvRect = [0, 0, 1, 1]) {
  const g = new THREE.PlaneGeometry(w, h);
  const [u0, v0, u1, v1] = uvRect;
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  g.rotateY(Math.atan2(nx, nz));
  g.translate(x, y, z);
  return g;
}

/** Hamma uchlar uchun bitta rang (vertex color, HDR bo'lishi mumkin) */
export function tint(geo, r, g, b) {
  const n = geo.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = r;
    c[i * 3 + 1] = g;
    c[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
