// Daraxt geometriyasini fonda (Web Worker) yaratadi: bosh oqim qotmaydi.
// Har variant uchun: LOD0 (to'liq) va LOD1 (mayda novdalarsiz, barglarning ~uchdan biri,
// kattalashtirilgan). Balandlik 1 ga normallanadi (o'yinda instansiya masshtabi = haqiqiy bo'y).
// Barglarga oddiy AO: toj ichidagilari qoraroq (vertex rang).

import { Tree } from './eztree/tree.js';
import TreeOptions from './eztree/options.js';
import { loadPreset } from './eztree/presets/index.js';
import { SPECIES, deepMerge } from './species.js';

function build(speciesId, seed) {
  const sp = SPECIES[speciesId];
  const json = deepMerge(loadPreset(sp.preset), sp.over);
  json.seed = seed;
  json.bark = { ...json.bark, textured: false };
  const tree = new Tree(new TreeOptions());
  tree.loadFromJson(json);

  const bg = tree.branchesMesh.geometry;
  const lg = tree.leavesMesh.geometry;
  bg.computeBoundingBox();
  lg.computeBoundingBox();
  const minY = Math.min(bg.boundingBox.min.y, 0);
  const maxY = Math.max(bg.boundingBox.max.y, lg.boundingBox.max.y);
  const s = 1 / (maxY - minY);

  // ---- shoxlar
  const bPos = bg.attributes.position.array.slice();
  for (let i = 0; i < bPos.length; i++) bPos[i] *= s;
  const bNor = bg.attributes.normal.array.slice();
  const bUv = bg.attributes.uv.array.slice();
  const bIdx = bg.index.array.slice();
  // LOD1: faqat tana va 1-daraja shoxlar (2-3 daraja novdalarsiz)
  const cut = tree.levelIndexStart?.[2] ?? tree.levelIndexStart?.[3] ?? bIdx.length;
  const bIdx1 = bIdx.slice(0, cut);

  // ---- barglar
  const lPosSrc = lg.attributes.position.array;
  const lUvSrc = lg.attributes.uv.array;
  const quads = lPosSrc.length / 12;
  const lPos = new Float32Array(lPosSrc.length);
  for (let i = 0; i < lPosSrc.length; i++) lPos[i] = lPosSrc[i] * s;
  const lUv = lUvSrc.slice();
  const grid = sp.leafGrid || 1;
  if (grid > 1)
    for (let q = 0; q < quads; q++) {
      const k = ((Math.floor(q / 2) * 2654435761) >>> 8) % (grid * grid); // kesishgan ikki kvadrat bir xil shoxcha
      for (let v = 0; v < 4; v++) {
        lUv[q * 8 + v * 2] = (lUv[q * 8 + v * 2] + (k % grid)) / grid;
        lUv[q * 8 + v * 2 + 1] = (lUv[q * 8 + v * 2 + 1] + Math.floor(k / grid)) / grid;
      }
    }
  // Toj markazi va radiusi (AO uchun)
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < lPos.length; i += 3) {
    cx += lPos[i];
    cy += lPos[i + 1];
    cz += lPos[i + 2];
  }
  const n = lPos.length / 3 || 1;
  cx /= n;
  cy /= n;
  cz /= n;
  let r = 0;
  for (let i = 0; i < lPos.length; i += 3) r = Math.max(r, Math.hypot(lPos[i] - cx, (lPos[i + 1] - cy) * 1.3, lPos[i + 2] - cz));
  const lCol = new Float32Array(lPos.length);
  for (let i = 0; i < lPos.length; i += 3) {
    const d = Math.hypot(lPos[i] - cx, (lPos[i + 1] - cy) * 1.3, lPos[i + 2] - cz) / (r || 1);
    const ao = 0.5 + 0.5 * Math.min(1, d * d * 1.4) + 0.12 * (lPos[i + 1] - cy) / (r || 1);
    lCol[i] = lCol[i + 1] = lCol[i + 2] = Math.min(1.08, Math.max(0.6, ao));
  }
  // Normal tojdan tashqariga: toj yaxlit hajm bo'lib yoritiladi, har kvadrat alohida yaltiramaydi
  const lNor = new Float32Array(lPos.length);
  for (let i = 0; i < lPos.length; i += 3) {
    const x = lPos[i] - cx;
    const y = lPos[i + 1] - cy + r * 0.35;
    const z = lPos[i + 2] - cz;
    const l = Math.hypot(x, y, z) || 1;
    lNor[i] = x / l;
    lNor[i + 1] = y / l;
    lNor[i + 2] = z / l;
  }
  const lIdx = new Uint32Array(quads * 6);
  for (let q = 0; q < quads; q++) lIdx.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);

  // LOD1 barglar: har 4-bargdan bittasi (ikkala kesishgan kvadrati bilan), 2x kattaroq
  const keep = [];
  for (let q = 0; q < quads; q++) if (Math.floor(q / 2) % 4 === 0) keep.push(q);
  const l1Pos = new Float32Array(keep.length * 12);
  const l1Uv = new Float32Array(keep.length * 8);
  const l1Col = new Float32Array(keep.length * 12);
  const l1Nor = new Float32Array(keep.length * 12);
  keep.forEach((q, k) => {
    // asos = 2- va 3-cho'qqilar o'rtasi (uv.y = 0)
    const bx = (lPos[q * 12 + 3] + lPos[q * 12 + 6]) / 2;
    const by = (lPos[q * 12 + 4] + lPos[q * 12 + 7]) / 2;
    const bz = (lPos[q * 12 + 5] + lPos[q * 12 + 8]) / 2;
    for (let v = 0; v < 4; v++) {
      const o = q * 12 + v * 3;
      l1Pos[k * 12 + v * 3] = bx + (lPos[o] - bx) * 2.0;
      l1Pos[k * 12 + v * 3 + 1] = by + (lPos[o + 1] - by) * 2.0;
      l1Pos[k * 12 + v * 3 + 2] = bz + (lPos[o + 2] - bz) * 2.0;
      l1Col.set(lCol.subarray(o, o + 3), k * 12 + v * 3);
      l1Nor.set(lNor.subarray(o, o + 3), k * 12 + v * 3);
    }
    l1Uv.set(lUv.subarray(q * 8, q * 8 + 8), k * 8);
  });
  const l1Idx = new Uint32Array(keep.length * 6);
  for (let k = 0; k < keep.length; k++) l1Idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);

  tree.branchesMesh.geometry.dispose();
  tree.leavesMesh.geometry.dispose();
  return {
    speciesId,
    seed,
    crown: { x: cx, y: cy, z: cz, r },
    branches: { pos: bPos, nor: bNor, uv: bUv, idx: Uint32Array.from(bIdx), idx1: Uint32Array.from(bIdx1) },
    leaves: { pos: lPos, nor: lNor, uv: lUv, col: lCol, idx: lIdx },
    leaves1: { pos: l1Pos, nor: l1Nor, uv: l1Uv, col: l1Col, idx: l1Idx },
  };
}

self.onmessage = (e) => {
  const { jobs } = e.data;
  for (const { speciesId, seed } of jobs) {
    const t0 = performance.now();
    const r = build(speciesId, seed);
    r.ms = performance.now() - t0;
    const transfer = [r.branches.pos.buffer, r.branches.nor.buffer, r.branches.uv.buffer, r.branches.idx.buffer, r.branches.idx1.buffer, r.leaves.pos.buffer, r.leaves.nor.buffer, r.leaves1.nor.buffer, r.leaves.uv.buffer, r.leaves.col.buffer, r.leaves.idx.buffer, r.leaves1.pos.buffer, r.leaves1.uv.buffer, r.leaves1.col.buffer, r.leaves1.idx.buffer];
    self.postMessage(r, transfer);
  }
  self.postMessage({ done: true });
};
