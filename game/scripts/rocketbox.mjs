// Rocketbox: assets-src/rb/<g>/raw.glb (Blender) + asl TGA teksturalar → public/models/rb/<g>/
//   node scripts/rocketbox.mjs m Male_Adult_08     (bittadan)
//   model.glb          mesh, skelet, 4 ifoda, 4 harakat (teksturasiz)
//   2k/*.webp, 1k/*.webp   yuz|tana: rang (sRGB), _n normal (OpenGL), _s: R=teri niqobi G=roughness B=specular; soch: rang+alfa
// Tekstura nomlari papkadan o'qiladi (prefiks papka raqamiga teng emas).
import { NodeIO, Logger, Verbosity } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, resample, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

sharp.concurrency(2);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [g, name] = process.argv.slice(2);
if (!/^[mf]$/.test(g) || !name) throw new Error('node scripts/rocketbox.mjs m Male_Adult_08');
const TEX = join(root, 'assets-src/rocketbox/Assets/Avatars/Adults', name, 'Textures');
const SRC = join(root, 'assets-src/rb', g);
const OUT = join(root, 'public/models/rb', g);
for (const d of ['2k', '1k']) mkdirSync(join(OUT, d), { recursive: true });

/** Siqilmagan 24/32 bitli TGA → {data (RGB[A]), w, h, ch} */
function tga(kind) {
  const f = readdirSync(TEX).find((n) => n.toLowerCase().endsWith(`_${kind}.tga`));
  if (!f) throw new Error(`${name}: ${kind} teksturasi yo'q`);
  const b = readFileSync(join(TEX, f));
  if (b[2] !== 2) throw new Error(`${f}: siqilgan TGA qo'llanmaydi (${b[2]})`);
  const w = b.readUInt16LE(12), h = b.readUInt16LE(14), ch = b[16] / 8, top = !!(b[17] & 32);
  const o = 18 + b[0];
  const data = Buffer.alloc(w * h * ch);
  for (let y = 0; y < h; y++) {
    const sy = top ? y : h - 1 - y;
    for (let x = 0; x < w; x++) {
      const s = o + (sy * w + x) * ch, d = (y * w + x) * ch;
      data[d] = b[s + 2]; data[d + 1] = b[s + 1]; data[d + 2] = b[s];
      if (ch === 4) data[d + 3] = b[s + 3];
    }
  }
  return { data, w, h, ch };
}
const img = (t) => sharp(t.data, { raw: { width: t.w, height: t.h, channels: t.ch } });
async function save(t, file, { k2 = 2048, k1 = 1024, ...webp }) {
  for (const [d, s] of [['2k', k2], ['1k', k1]]) await img(t).resize(s, s, { kernel: 'lanczos3' }).webp({ effort: 5, ...webp }).toFile(join(OUT, d, file + '.webp'));
}
const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

for (const [part, out] of [['head', 'yuz'], ['body', 'tana']]) {
  const col = tga(part + '_color');
  await save(col, out, { quality: 93, smartSubsample: true });
  const nor = tga(part + '_normal');
  for (let i = 1; i < nor.data.length; i += nor.ch) nor.data[i] = 255 - nor.data[i]; // DirectX → OpenGL
  await save(nor, out + '_n', { quality: 92, smartSubsample: true });

  const sp = tga(part + '_specular');
  const { w, h } = col;
  const n = w * h;
  const mask = new Float32Array(n);
  const lum = new Float32Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const r = col.data[i * col.ch], gr = col.data[i * col.ch + 1], b = col.data[i * col.ch + 2];
    const mx = Math.max(r, gr, b), mn = Math.min(r, gr, b);
    lum[i] = (0.3 * r + 0.59 * gr + 0.11 * b) / 255;
    const sat = mx ? (mx - mn) / mx : 0;
    const u = (i % w) / w, v = Math.floor(i / w) / h;
    let m = r >= gr && gr >= b * 0.9 ? st(0.2, 0.32, sat) * st(0.28, 0.42, lum[i]) : 0; // teri tusi, sochdan yorug'roq
    if (part === 'head' && v > 0.6 && u < 0.36) m = 0; // og'iz ichi va ko'z
    // qiz tanasida pushti kiyim teriga o'xshaydi: teri faqat qo'l-oyoq orollarida
    if (part === 'body' && g === 'f' && !(v < 0.29 && (u < 0.32 || u > 0.68))) m = 0;
    mask[i] = m;
    if (m > 0.6) hist[sp.data[i * sp.ch]]++;
  }
  let tot = hist.reduce((a, b) => a + b, 0), acc = 0, p95 = 255;
  for (let i = 0; i < 256; i++) if ((acc += hist[i]) >= tot * 0.95) { p95 = i; break; }
  p95 = Math.max(24, p95);
  const pk = { data: Buffer.alloc(n * 3), w, h, ch: 3 };
  for (let i = 0; i < n; i++) {
    const u = (i % w) / w, v = Math.floor(i / w) / h;
    const raw = sp.data[i * sp.ch];
    const s = Math.min(1, raw / p95);
    const m = mask[i];
    let rough = 0.66 - 0.24 * s, spec = 0.35 + 0.65 * s; // teri: yog'li joylar (burun, peshona, lab) silliqroq
    if (part === 'body') {
      const metal = raw > 90 ? 1 : 0; // tugma, kamar to'qasi
      const shoe = g === 'm' ? v > 0.82 && ((u > 0.18 && u < 0.33) || (u > 0.62 && u < 0.79)) && lum[i] < 0.3 : v < 0.29 && ((u > 0.16 && u < 0.33) || (u > 0.68 && u < 0.84)) && lum[i] < 0.2;
      const cr = shoe ? 0.42 : metal ? 0.3 : 0.88;
      const cs = shoe ? 0.9 : metal ? 1 : 0.45;
      rough = cr + (rough - cr) * m; spec = cs + (spec - cs) * m;
    } else {
      rough = 0.5 + (rough - 0.5) * m; // soch
      spec = 0.25 + (spec - 0.25) * m;
      if (v > 0.6 && u < 0.36) { rough = 0.35; spec = 0.8; }
    }
    pk.data[i * 3] = Math.round(m * 255); pk.data[i * 3 + 1] = Math.round(rough * 255); pk.data[i * 3 + 2] = Math.round(spec * 255);
  }
  await save(pk, out + '_s', { k2: 1024, k1: 512, quality: 88 });
  console.log(name, part, 'specular p95', p95, 'teri ulushi', (tot / n).toFixed(3));
}
{
  // soch: alfa bo'sh joyda rang qo'shni toladan cho'ziladi, aks holda mip'larda qora hoshiya chiqadi
  const t = tga('opacity_color');
  const { w, h } = t;
  const acc = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { const a = t.data[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) acc[i * 4 + k] = t.data[i * 4 + k] * a; acc[i * 4 + 3] = a; }
  let lv = [{ w, h, d: acc }];
  while (lv.at(-1).w > 1) {
    const p = lv.at(-1), nw = p.w >> 1, nh = p.h >> 1, d = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let k = 0; k < 4; k++)
      d[(y * nw + x) * 4 + k] = p.d[(y * 2 * p.w + x * 2) * 4 + k] + p.d[(y * 2 * p.w + x * 2 + 1) * 4 + k] + p.d[((y * 2 + 1) * p.w + x * 2) * 4 + k] + p.d[((y * 2 + 1) * p.w + x * 2 + 1) * 4 + k];
    lv.push({ w: nw, h: nh, d });
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (t.data[i + 3] > 250) continue;
    for (let l = 0; l < lv.length; l++) {
      const L = lv[l], j = ((y >> l) * L.w + (x >> l)) * 4, a = L.d[j + 3];
      if (a > 0.5) { const f = t.data[i + 3] / 255; for (let k = 0; k < 3; k++) t.data[i + k] = Math.round(t.data[i + k] * f + (L.d[j + k] / a) * (1 - f)); break; }
    }
  }
  await save(t, 'soch', { quality: 92, alphaQuality: 100, exact: true });
}

// ---- model
await MeshoptEncoder.ready;
const io = new NodeIO().setLogger(new Logger(Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(join(SRC, 'raw.glb'));
await doc.transform(resample(), prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16, quantizeWeight: 8 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(join(OUT, 'model.glb'), doc);

const mf = join(root, 'public/models/rb/manifest.json');
const all = existsSync(mf) ? JSON.parse(readFileSync(mf)) : { source: 'Microsoft Rocketbox (MIT)', characters: {} };
const info = JSON.parse(readFileSync(join(SRC, 'info.json')));
all.characters[g] = { ...info, dir: `rb/${g}/`, height: g === 'm' ? 1.8 : 1.7 };
writeFileSync(mf, JSON.stringify(all, null, 1));
const kb = (d) => readdirSync(join(OUT, d)).filter((f) => /webp|glb/.test(f)).map((f) => `${f} ${Math.round(statSync(join(OUT, d, f)).size / 1024)}`).join(', ');
console.log(g, 'KB |', kb('.'), '| 2k:', kb('2k'), '| 1k:', kb('1k'));
