// Asset quvuri: xom modellar (assets-src/) → o'yin uchun siqilgan .glb (public/models/).
//   npm run assets
//
// Hozir: three.js repozitoriyasidagi Mixamo modellari (Michelle + Soldier animatsiyalari).
// Mixamo fayllari (assets-src/mixamo/) kelganda ular ham shu yerda ishlanadi (MIXAMO.md).
//
// Optimallashtirish: keraksiz atributlar/animatsiyalar olib tashlanadi, animatsiyalar qayta
// namunalanadi, geometriya meshopt bilan siqiladi, teksturalar WebP (512 px gacha).

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, weld, meshopt, textureCompress, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync, mkdirSync, statSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => join(root, 'assets-src', p);
const out = (p) => join(root, 'public', 'models', p); // assets/ emas: u yerda Vite'ning hash'li fayllari bir yilga keshlanadi

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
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

/** Ikkinchi va undan keyingi UV kanallarini o'chiradi (Soldier'da 7 ta UV bor) */
function stripExtraUVs(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const sem of prim.listSemantics()) {
        if (/^TEXCOORD_[1-9]/.test(sem)) prim.setAttribute(sem, null);
      }
    }
  }
}

/**
 * Personaj: mesh + skelet + teksturalar. keepAnims: saqlanadigan animatsiyalar {eski: yangi}
 * lodRatio: berilsa, uchburchaklar soni shu nisbatga soddalashtiriladi (piyodalar uchun LOD)
 */
async function character(input, output, keepAnims = {}, { lodRatio = 0, textureSize = 512 } = {}) {
  console.log(`personaj: ${input.replace(root, '.')} (${kb(input)})`);
  const doc = await io.read(input);
  for (const anim of doc.getRoot().listAnimations()) {
    const name = anim.getName();
    if (keepAnims[name]) anim.setName(keepAnims[name]);
    else disposeAnimation(anim);
  }
  stripExtraUVs(doc);
  await doc.transform(
    dedup(),
    weld(),
    resample(),
    ...(lodRatio ? [simplify({ simplifier: MeshoptSimplifier, ratio: lodRatio, error: 0.005 })] : []),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [textureSize, textureSize], quality: 82 }),
    // DIQQAT: skinned personajga meshopt (quantization) QO'LLANMAYDI: u inverseBindMatrices'ni
    // o'zgartiradi va three.js'da personaj buzilib ko'rindi (sinab ko'rildi). Geometriya float32
    // qoladi; HTTP gzip baribir siqadi.
  );
  await write(doc, output);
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

// ---------------------------------------------------------------- personajlar
// Har jins uchun manbalar ustuvorlik tartibida: birinchi topilgani ishlatiladi. Remy/Sophie
// (Mixamo) kelganda ularni Blender'da .glb qilib `assets-src/mixamo/characters/` ga qo'ying:
// shu skript o'zi ularni oladi, o'yin kodi o'zgarmaydi (MIXAMO.md).
const CHARACTERS = [
  { gender: 'm', out: 'yigit', height: 1.78, sources: ['mixamo/characters/Yigit.glb', 'threejs/readyplayer.me.glb'] },
  { gender: 'f', out: 'qiz', height: 1.68, sources: ['mixamo/characters/Qiz.glb', 'threejs/Michelle.glb'] },
];

const manifest = { characters: {} };
for (const c of CHARACTERS) {
  const source = c.sources.find((f) => existsSync(src(f)));
  if (!source) {
    console.log(`personaj ${c.out}: manba yo'q (${c.sources.join(', ')})`);
    continue;
  }
  // Raqs personaj fayliga kirmaydi: alohida anims/dance.glb (kerak bo'lganda yuklanadi)
  await character(src(source), out(`characters/${c.out}.glb`));
  // Piyodalar uchun yengil versiya: ~20% uchburchak, 256 px tekstura, animatsiyasiz
  await character(src(source), out(`characters/${c.out}_lod.glb`), {}, { lodRatio: 0.2, textureSize: 256 });
  manifest.characters[c.gender] = { full: `characters/${c.out}.glb`, lod: `characters/${c.out}_lod.glb`, height: c.height, source: source.split('/').pop() };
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

// O'yin qaysi jinsning modeli borligini manifestdan biladi (yo'q jins tanlovda ko'rsatilmaydi)
writeFileSync(out('manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`  → manifest: jinslar ${Object.keys(manifest.characters).join(', ') || "yo'q"}`);

console.log('\ntayyor.');
