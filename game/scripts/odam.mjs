// Blender chiqargan personajlar (assets-src/odam/) → o'yin fayllari (public/models/odam/) + manifest.json
//   node scripts/odam.mjs m|f      (bittadan: xotira kam ishlatiladi)
//
// Har jins uchun:
//   base.glb       tana, ko'z, kiprik, qosh, tish + skelet + blink/smile/open morflari
//   <qism>.glb     soch / kiyim / oyoq kiyim / aksessuar (faqat kiyilganda yuklanadi)
//   lod.glb        piyodalar uchun: hamma qismning yengil varianti, bitta atlas teksturada
// Rang beriladigan teksturalar kulrangga keltiriladi (o'rtacha chiziqli yorqinlik = GREY), shuning
// uchun o'yinda rang = palitra / GREY oddiy ko'paytma: palitradagi rang aynan o'zidek chiqadi.
import { NodeIO, Document, Logger, Verbosity } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, reorder, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

sharp.concurrency(2);
const log = new Logger(Verbosity.ERROR);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const g = process.argv[2];
if (g !== 'm' && g !== 'f') throw new Error('jins kerak: m yoki f');
const SRC = join(root, 'assets-src/odam', g);
const OUT = join(root, 'public/models/odam', g);
mkdirSync(OUT, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().setLogger(log).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const info = JSON.parse(readFileSync(join(SRC, 'info.json')));
const GREY = 0.5;

const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toS = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Rangli tekstura → kulrang detal xaritasi. contrast < 1: ko'p rangli matoda dog'lar yumshaydi */
async function neutral(buf, size, contrast, alphaMin = 0, uvs = null) {
  const { data, info: im } = await sharp(buf).resize(size, size, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = im.width * im.height;
  const l = new Float32Array(n);
  let sum = 0;
  let cnt = 0;
  const used = uvs && new Uint8Array(n); // o'rtacha rang faqat mesh ishlatadigan joydan olinadi
  if (used) for (let i = 0; i < uvs.length; i += 2) used[Math.floor((uvs[i + 1] - Math.floor(uvs[i + 1])) * im.height) * im.width + Math.floor((uvs[i] - Math.floor(uvs[i])) * im.width)] = 1;
  for (let i = 0; i < n; i++) {
    l[i] = 0.2126 * toLin(data[i * 4] / 255) + 0.7152 * toLin(data[i * 4 + 1] / 255) + 0.0722 * toLin(data[i * 4 + 2] / 255);
    if ((!used || used[i]) && data[i * 4 + 3] > 127 && l[i] > 0.002) (sum += Math.log(l[i])), cnt++;
  }
  const mean = Math.exp(sum / Math.max(1, cnt)); // geometrik o'rtacha: bir necha yorqin dog' suriltirmaydi
  for (let i = 0; i < n; i++) {
    const v = GREY * (Math.max(l[i], mean * 0.05) / mean) ** contrast;
    const s = Math.round(255 * toS(Math.min(1, v)));
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = s;
    if (alphaMin && data[i * 4 + 3] < alphaMin) data[i * 4 + 3] = 0;
  }
  return { raw: data, width: im.width, height: im.height };
}
/** Mesh yuzasidan namunaviy UV nuqtalar (uchburchak ichidan) */
function sampleUV(ps) {
  const out = [];
  const a = [], b = [], c = [];
  for (const p of ps) {
    const uv = p.getAttribute('TEXCOORD_0');
    const ix = p.getIndices().getArray();
    for (let i = 0; i < ix.length; i += 3) {
      uv.getElement(ix[i], a); uv.getElement(ix[i + 1], b); uv.getElement(ix[i + 2], c);
      for (const [x, y, z] of [[0.34, 0.33, 0.33], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) out.push(a[0] * x + b[0] * y + c[0] * z, a[1] * x + b[1] * y + c[1] * z);
    }
  }
  return out;
}
const webp = (r, quality = 80) => sharp(r.raw, { raw: { width: r.width, height: r.height, channels: 4 } }).webp({ quality, alphaQuality: 85 }).toBuffer();

// qism turi bo'yicha: tekstura o'lchami, kontrast, kulranglash
const KIND = {
  hair: { size: 1024, contrast: 0.75 }, top: { size: 1024, contrast: 0.6 }, outer: { size: 1024, contrast: 0.6 },
  bottom: { size: 1024, contrast: 0.6 }, dress: { size: 1024, contrast: 0.6 }, shoes: { size: 512, contrast: 0.7 },
  glasses: { size: 256, contrast: 0.7, keep: true }, headwear: { size: 0 }, beard: { size: 0 },
};
// matosida o'z naqshi bor kiyimlar: naqsh saqlanadi, lekin yumshatiladi
const CONTRAST = { yubka_uzun: 0.3, yubka_midi: 0.45, koylak_yengil: 0.35, bluzka: 0.3, jinsi: 0.55, kurtka: 0.5, soch_dum: 0.5, soch_tik: 0.6 };

function finish(doc) {
  // Pozitsiya float32 qoladi: kvantlash skinned mesh bind matritsalarini o'zgartirardi (qismlar umumiy
  // skeletga ulanadi). Normal/uv/vazn kvantlanadi; meshopt siqish yo'qotishsiz.
  return doc.transform(quantize({ pattern: /^(NORMAL|WEIGHTS_0|TEXCOORD_0)$/, patternTargets: /^NORMAL$/, quantizeNormal: 8, quantizeWeight: 8 }), reorder({ encoder: MeshoptEncoder }));
}
async function write(doc, file) {
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(join(OUT, file), doc);
  return Math.round(statSync(join(OUT, file)).size / 1024);
}
const prims = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
const triCount = (doc) => prims(doc).reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

// eski chiqishlar (nomi o'zgargan qism qolib ketmasin)
for (const f of readdirSync(OUT)) if (f.endsWith('.glb')) rmSync(join(OUT, f));

const slots = info.slots;
const items = {};
let total = 0;
// ---------------------------------------------------------------- to'liq modellar
{
  const doc = await io.read(join(SRC, 'base.glb'));
  for (const m of doc.getRoot().listMaterials()) {
    const t = m.getBaseColorTexture();
    if (!t) continue;
    const n = m.getName();
    const buf = Buffer.from(t.getImage());
    if (n === 'Qosh') t.setImage(new Uint8Array(await webp(await neutral(buf, 256, 0.6)))).setMimeType('image/webp');
    else t.setImage(new Uint8Array(await sharp(buf).resize(n === 'Teri' ? 1024 : 256, null, { withoutEnlargement: true }).webp({ quality: 86, alphaQuality: 85 }).toBuffer())).setMimeType('image/webp');
    m.setNormalTexture(null);
  }
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true }));
  await finish(doc);
  const kb = await write(doc, 'base.glb');
  total += kb;
  console.log('base', kb, 'KB', triCount(doc), 'uchburchak');
}
const jointsOf = (doc) => doc.getRoot().listSkins()[0].listJoints().map((j) => j.getName()).join();
let baseJoints = jointsOf(await io.read(join(SRC, 'base.glb')));
for (const id of Object.keys(slots)) {
  const f = join(SRC, id + '.glb');
  if (!existsSync(f)) throw new Error('yo\'q: ' + f);
  const doc = await io.read(f);
  if (jointsOf(doc) !== baseJoints) throw new Error(id + ': suyaklar tartibi boshqa');
  const k = KIND[slots[id]];
  let minY = 9;
  for (const p of prims(doc)) minY = Math.min(minY, p.getAttribute('POSITION').getMin([])[1]);
  for (const m of doc.getRoot().listMaterials()) {
    m.setNormalTexture(null).setMetallicRoughnessTexture(null);
    const t = m.getBaseColorTexture();
    if (!t || t.getMimeType() === 'image/webp') continue;
    const buf = Buffer.from(t.getImage());
    if (k.keep) t.setImage(new Uint8Array(await sharp(buf).resize(k.size, null, { withoutEnlargement: true }).webp({ quality: 82 }).toBuffer())).setMimeType('image/webp');
    else t.setImage(new Uint8Array(await webp(await neutral(buf, k.size, CONTRAST[id] ?? k.contrast, slots[id] === 'hair' ? 12 : 0, sampleUV(prims(doc)))))).setMimeType('image/webp');
  }
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true }));
  await finish(doc);
  const kb = await write(doc, id + '.glb');
  total += kb;
  items[id] = { slot: slots[id], tris: Math.round(triCount(doc)), kb };
  if (info.bits[id] !== undefined) items[id].bit = info.bits[id];
  if (slots[id] === 'shoes') items[id].sole = +minY.toFixed(4);
}

// ---------------------------------------------------------------- LOD: hamma qism bitta faylda, bitta atlasda
{
  const TILE = 256;
  const GRID = 6; // 1536 px atlas, tana 2×2 katak
  const lodTris = { Tana: 2600, Koz: 60, Qosh: 60, hair: 700, top: 700, outer: 800, bottom: 600, dress: 700, shoes: 260, glasses: 220, headwear: 420, beard: 260 };
  const comps = [];
  const out = new Document().setLogger(log);
  out.createBuffer();
  let skin = null;
  let cell = 0;
  const place = (big) => {
    if (big) return [0, 0, 2];
    for (;;) {
      const x = cell % GRID;
      const y = Math.floor(cell / GRID);
      cell++;
      if (x < 2 && y < 2) continue;
      if (y >= GRID) throw new Error('atlas to\'ldi');
      return [x, y, 1];
    }
  };
  const scene = out.createScene('lod');
  const nodeMap = new Map();
  function copySkin(doc) {
    const s = doc.getRoot().listSkins()[0];
    const js = s.listJoints();
    const clone = (n) => {
      const c = out.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale());
      nodeMap.set(n, c);
      for (const k of n.listChildren()) if (!k.getMesh()) c.addChild(clone(k));
      return c;
    };
    let top = js[0];
    while (top.getParentNode()) top = top.getParentNode();
    scene.addChild(clone(top));
    skin = out.createSkin('lod').setInverseBindMatrices(out.createAccessor().setType('MAT4').setArray(s.getInverseBindMatrices().getArray().slice()).setBuffer(out.getRoot().listBuffers()[0]));
    for (const j of js) skin.addJoint(nodeMap.get(j));
  }
  const mat = out.createMaterial('Lod').setAlphaMode('MASK').setAlphaCutoff(0.4);
  const add = async (doc, primFilter, name, target) => {
    // tekstura
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh || !primFilter(mesh.getName(), node.getName())) continue;
      const ps = mesh.listPrimitives();
      const kind = slots[name] || name;
      let slotRect = null;
      let part = 0;
      const uvSample = sampleUV(ps);
      const all = ps.reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
      for (const p of ps) {
        for (const t of p.listTargets()) p.removeTarget(t);
        for (const sem of p.listSemantics()) if (/^TEXCOORD_[1-9]/.test(sem)) p.setAttribute(sem, null);
        // soqol: faqat eng tashqi qatlam va zich joyi qoladi
        if (kind === 'beard') {
          const ly = p.getAttribute('_LAYER');
          const dn = p.getAttribute('_DENS');
          const mx = Math.max(...ly.getArray());
          const ix = p.getIndices().getArray();
          const keep = [];
          for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every((q) => Math.abs(ly.getScalar(ix[i + q]) - mx) < 1e-4) && [0, 1, 2].reduce((s, q) => s + dn.getScalar(ix[i + q]), 0) > 1.5) keep.push(ix[i], ix[i + 1], ix[i + 2]);
          p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(doc.getRoot().listBuffers()[0]));
          p.setAttribute('_LAYER', null).setAttribute('_DENS', null);
        }
        // _hide bitlari simplify'da aralashmasin: avval og'irliksiz soddalashtiriladi, vertekslar o'zgarmaydi
        const tris = p.getIndices().getCount() / 3;
        const ratio = Math.min(1, target / all);
        if (ratio < 1 && (kind !== 'beard' || tris > 900)) {
          simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: 0.05, lockBorder: false });
          if (p.getIndices().getCount() / 3 > tris * ratio * 1.6) {
            // chetlari ko'p mesh (jingalak soch): erkin usul
            const [ix] = MeshoptSimplifier.simplifySloppy(new Uint32Array(p.getIndices().getArray()), new Float32Array(p.getAttribute('POSITION').getArray()), 3, null, Math.floor(tris * ratio) * 3, 0.08);
            p.setIndices(doc.createAccessor().setType('SCALAR').setArray(ix).setBuffer(doc.getRoot().listBuffers()[0]));
          }
        }
        const tx = p.getMaterial()?.getBaseColorTexture();
        if (!slotRect) {
          slotRect = place(name === 'Tana');
          const [x, y, w] = slotRect;
          const px = TILE * w;
          if (tx) {
            let img;
            const buf = Buffer.from(tx.getImage());
            if (name === 'Tana' || name === 'Koz' || KIND[kind]?.keep) img = await sharp(buf).resize(px, px, { fit: 'fill' }).ensureAlpha().png().toBuffer();
            else {
              const n = await neutral(buf, 512, CONTRAST[name] ?? KIND[kind]?.contrast ?? 0.6, 0, uvSample);
              img = await sharp(n.raw, { raw: { width: n.width, height: n.height, channels: 4 } }).resize(px, px, { fit: 'fill' }).png().toBuffer();
            }
            comps.push({ input: img, left: x * TILE, top: y * TILE });
          } else {
            const v = Math.round(255 * toS(GREY));
            comps.push({ input: { create: { width: px, height: px, channels: 4, background: { r: v, g: v, b: v, alpha: 1 } } }, left: x * TILE, top: y * TILE });
          }
        }
        // UV → atlas katagi (chetidan 1 px ichkarida)
        const [x, y, w] = slotRect;
        const uv = p.getAttribute('TEXCOORD_0');
        const S = GRID * TILE;
        const a = new Float32Array(uv.getCount() * 2);
        const e = [];
        for (let i = 0; i < uv.getCount(); i++) {
          uv.getElement(i, e);
          const fu = tx ? Math.min(1, Math.max(0, e[0])) : 0.5;
          const fv = tx ? Math.min(1, Math.max(0, e[1])) : 0.5;
          a[i * 2] = (x * TILE + 1.5 + fu * (w * TILE - 3)) / S;
          a[i * 2 + 1] = (y * TILE + 1.5 + fv * (w * TILE - 3)) / S;
        }
        const buffer = out.getRoot().listBuffers()[0];
        const q = out.createPrimitive().setMaterial(mat);
        const cp = (sem, arr) => {
          const s = p.getAttribute(sem);
          if (s || arr) q.setAttribute(sem, out.createAccessor().setType(arr ? 'VEC2' : s.getType()).setNormalized(arr ? false : s.getNormalized()).setArray(arr || s.getArray().slice()).setBuffer(buffer));
        };
        for (const sem of ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0', '_HIDE']) cp(sem);
        cp('TEXCOORD_0', a);
        q.setIndices(out.createAccessor().setType('SCALAR').setArray(p.getIndices().getArray().slice()).setBuffer(buffer));
        const nm = part ? `${name}_ichki` : name;
        part++;
        const n = out.createNode(nm).setMesh(out.createMesh(nm).addPrimitive(q)).setSkin(skin);
        scene.addChild(n);
        lodInfo[nm] = `${tris}→${q.getIndices().getCount() / 3}`;
      }
    }
  };
  const lodInfo = {};
  const base = await io.read(join(SRC, 'base.glb'));
  copySkin(base);
  for (const n of ['Tana', 'Koz', 'Qosh']) await add(base, (a, b) => b === n || a === n, n, lodTris[n]);
  for (const id of Object.keys(slots)) await add(await io.read(join(SRC, id + '.glb')), () => true, id, lodTris[slots[id]]);
  const S = GRID * TILE;
  const img = await sharp({ create: { width: S, height: S, channels: 4, background: { r: 188, g: 188, b: 188, alpha: 1 } } }).composite(comps).webp({ quality: 80, alphaQuality: 80 }).toBuffer();
  mat.setBaseColorTexture(out.createTexture('atlas').setImage(new Uint8Array(img)).setMimeType('image/webp'));
  await out.transform(prune({ keepAttributes: true, keepLeaves: true }));
  await finish(out);
  const kb = await write(out, 'lod.glb');
  console.log('lod', kb, 'KB', JSON.stringify(lodInfo));
}

// ---------------------------------------------------------------- manifest
const mf = join(root, 'public/models/manifest.json');
const manifest = existsSync(mf) ? JSON.parse(readFileSync(mf)) : { characters: {} };
const pts = Object.fromEntries(['headTop', 'eyeL', 'eyeR', 'nose', 'mouth', 'earL', 'earR', 'wristL', 'wristR', 'head', 'cap'].map((k) => [k, info[k]]));
manifest.characters[g] = {
  full: `odam/${g}/base.glb`, lod: `odam/${g}/lod.glb`, dir: `odam/${g}/`, height: g === 'm' ? 1.78 : 1.68,
  source: 'MakeHuman (MPFB2)', modelHeight: info.height, grey: GREY, skinMean: info.skinMean, points: pts, items,
};
writeFileSync(mf, JSON.stringify(manifest, null, 1) + '\n');
console.log(g, 'jami', total, 'KB;', Object.entries(items).map(([k, v]) => `${k}:${v.kb}`).join(' '));
