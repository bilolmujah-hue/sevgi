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
fs.mkdirSync(OUT, { recursive: true });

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
  const target = TARGET[name] ?? 1000;
  const ratio = Math.min(1, target / before);
  if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02, lockBorder: false }));
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(OUT, `${name}.glb`);
  await io.write(out, doc);
  console.log(`${name}: ${before} → ${triCount(doc)} uchburchak, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}
