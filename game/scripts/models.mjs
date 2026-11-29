// Ko'cha jihozlari modellari: assets-src/models/<nom>/<nom>.gltf (Poly Haven 1K, CC0) →
// public/models/props/<nom>.glb  (meshlar birlashtiriladi, uchburchaklar maqsadgacha soddalashtiriladi
// (meshoptimizer), teksturalar 512 px WebP, geometriya meshopt bilan siqiladi).
//
//   python game/scripts/fetch_textures.py && node game/scripts/models.mjs

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join, weld, simplify, prune, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets-src', 'models');
const OUT = path.join(ROOT, 'public', 'models', 'props');
const OUT_HOME = path.join(ROOT, 'public', 'models', 'home'); // uy mebeli: faqat uyga kirganda yuklanadi
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(OUT_HOME, { recursive: true });
// uy mebeli: [uchburchak maqsadi, tekstura o'lchami]
const HOME = {
  sofa_02: [2800, 1024],
  sofa_03: [3200, 1024],
  ArmChair_01: [2600, 1024],
  coffee_table_round_01: [1500, 512],
  modern_coffee_table_01: [1500, 512],
  round_wooden_table_01: [2000, 1024],
  dining_chair_02: [1600, 512],
  potted_plant_04: [2600, 512],
  fancy_picture_frame_01: [900, 512],
  standing_picture_frame_01: [1200, 512],
  boombox: [2400, 512],
  ornate_mirror_01: [2200, 512],
  vintage_electric_kettle: [1600, 512],
  painted_wooden_nightstand: [470, 512],
  throw_pillows_01: [1600, 512],
  modern_wooden_cabinet: [2200, 1024],
  pot_enamel_01: [1400, 512],
  ceramic_vase_01: [1000, 512],
  wall_clock: [1000, 512],
};

// maqsad: bitta nusxa uchun uchburchaklar (yuzlab nusxa instancing bilan chiziladi)
const TARGET = {
  painted_wooden_bench: 700,
  street_lamp_02: 1400,
  metal_trash_can: 700,
  planter_box_01: 1600,
  concrete_road_barrier_02: 500,
};

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const triCount = (doc) => {
  let n = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  return n;
};

for (const name of fs.readdirSync(SRC)) {
  const file = path.join(SRC, name, `${name}.gltf`);
  if (!fs.existsSync(file)) continue;
  const doc = await io.read(file);
  const before = triCount(doc);
  await doc.transform(dedup(), flatten(), join({ keepNamed: false }), weld({}), resample());
  const home = HOME[name];
  const target = home ? home[0] : TARGET[name] ?? 1000;
  const tex = home ? home[1] : 512;
  const ratio = Math.min(1, target / before);
  if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02, lockBorder: false }));
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(home ? OUT_HOME : OUT, `${name}.glb`);
  await io.write(out, doc);
  console.log(`${name}: ${before} → ${triCount(doc)} uchburchak, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}
