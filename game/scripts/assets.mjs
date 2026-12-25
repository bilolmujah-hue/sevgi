// Asset quvuri: xom modellar (assets-src/) → o'yin uchun siqilgan .glb (public/models/).
//   npm run assets
//
// Bu yerda faqat animatsiyalar (three.js repozitoriyasidagi Mixamo: Michelle raqsi, Soldier yurish/yugurish).
// Personajlar va models/manifest.json — `npm run odam` (scripts/blender/qur.sh dan keyin).
// Mixamo fayllari (assets-src/mixamo/) kelganda ular ham shu yerda ishlanadi (MIXAMO.md).
//
// Optimallashtirish: keraksiz atributlar/animatsiyalar olib tashlanadi, animatsiyalar qayta
// namunalanadi, geometriya meshopt bilan siqiladi, teksturalar WebP (512 px gacha).

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { existsSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => join(root, 'assets-src', p);
const out = (p) => join(root, 'public', 'models', p); // assets/ emas: u yerda Vite'ning hash'li fayllari bir yilga keshlanadi

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const kb = (f) => `${(statSync(f).size / 1024).toFixed(0)} KB`;

/** Animatsiyani TO'LIQ o'chirish: anim.dispose() sampler/kanallarni qoldiradi va ularning
 *  accessor'lari "yetim" bo'lib faylda qoladi (prune ko'rmaydi) — sinab ko'rildi: +1.7 MB */
function disposeAnimation(anim) {
  for (const c of anim.listChannels()) c.dispose();
  for (const smp of anim.listSamplers()) {
    smp.getInput()?.dispose();
    smp.getOutput()?.dispose();
    smp.dispose();
  }
  anim.dispose();
}

async function write(doc, file) {
  mkdirSync(dirname(file), { recursive: true });
  await io.write(file, doc);
  console.log(`  → ${file.replace(root, '.')}  (${kb(file)})`);
}

/** Faqat animatsiyalar: mesh, material, teksturalar olib tashlanadi (skelet qoladi) */
async function animations(input, output, keep) {
  console.log(`animatsiyalar: ${input.replace(root, '.')} (${kb(input)})`);
  const doc = await io.read(input);
  for (const anim of doc.getRoot().listAnimations()) {
    if (keep[anim.getName()]) anim.setName(keep[anim.getName()]);
    else disposeAnimation(anim);
  }
  for (const node of doc.getRoot().listNodes()) node.setMesh(null).setSkin(null);
  for (const m of doc.getRoot().listMeshes()) m.dispose();
  for (const s of doc.getRoot().listSkins()) s.dispose();
  for (const m of doc.getRoot().listMaterials()) m.dispose();
  for (const t of doc.getRoot().listTextures()) t.dispose();
  await doc.transform(resample({ tolerance: 1e-4 }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await write(doc, output);
}

// ---------------------------------------------------------------- animatsiyalar
if (existsSync(src('threejs/Michelle.glb'))) {
  // Raqs: alohida fayl, faqat birinchi marta raqsga tushganda yuklanadi
  await animations(src('threejs/Michelle.glb'), out('anims/dance.glb'), { SambaDance: 'Dance' });
}
if (existsSync(src('threejs/Soldier.glb'))) {
  await animations(src('threejs/Soldier.glb'), out('anims/base.glb'), { Idle: 'Idle', Walk: 'Walk', Run: 'Run' });
}

// ---------------------------------------------------------------- Mixamo (foydalanuvchi yuklagan)
const mixamoDir = src('mixamo');
if (existsSync(mixamoDir)) {
  const fbx = readdirSync(mixamoDir, { recursive: true }).filter((f) => String(f).toLowerCase().endsWith('.fbx'));
  if (fbx.length) {
    console.log(`\nMixamo: ${fbx.length} ta .fbx topildi. Blender'da File → Export → glTF 2.0 (.glb) qilib`);
    console.log("shu papkaga qo'ying (masalan Yigit.glb): skript .glb ni o'zi oladi.");
  }
}

console.log('\ntayyor.');
