// CC0 teksturalarni o'yin uchun tayyorlash: assets-src/textures → public/textures (WebP).
//   python scripts/fetch_textures.py   (bir marta: yuklab olish)
//   npm run textures
//
//  * Barg "to'dasi" teksturalari: atlasdagi har bir barg alohida kesib olinadi (opacity
//    bo'yicha bog'langan sohalar) va novda atrofida turli burchakda yig'iladi. Daraxtdagi
//    har bir barg kartochkasi shu to'dani ko'rsatadi (o'yinlardagi standart usul).
//  * Po'stloq va yer teksturalari: rang + normal (+ g'adir-budurlik), 512 px gacha.
//  * Tushgan barglar: kuzgi barglardan 4×2 atlas (yerga qo'yiladigan bo'laklar uchun).

import sharp from 'sharp';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets-src', 'textures');
const OUT = join(root, 'public', 'textures');
mkdirSync(OUT, { recursive: true });

const find = (dir, re) => readdirSync(join(SRC, dir)).find((f) => re.test(f));
const kb = (f) => `${(statSync(f).size / 1024).toFixed(0)} KB`;

// Urug'li tasodif: natija har safar bir xil
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Atlasdan alohida barglarni kesib olish: [{buf (RGBA PNG), w, h}] */
async function extractLeaves(set) {
  const color = join(SRC, set, find(set, /_Color\.jpg$/));
  const opacity = join(SRC, set, find(set, /_Opacity\.jpg$/));
  const meta = await sharp(color).metadata();
  const W = meta.width;
  const H = meta.height;
  const alpha = await sharp(opacity).greyscale().raw().toBuffer();
  // RGBA ni qo'lda yig'amiz (rang + opacity)
  const rgb = await sharp(color).removeAlpha().raw().toBuffer();
  const img = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    img[i * 4] = rgb[i * 3];
    img[i * 4 + 1] = rgb[i * 3 + 1];
    img[i * 4 + 2] = rgb[i * 3 + 2];
    img[i * 4 + 3] = alpha[i];
  }

  // Bog'langan sohalar (4 marta kichraytirilgan niqobda)
  const S = 4;
  const w = Math.floor(W / S);
  const h = Math.floor(H / S);
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = alpha[y * S * W + x * S] > 96 ? 1 : 0;
  const seen = new Uint8Array(w * h);
  const boxes = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || seen[i]) continue;
    let minx = w;
    let miny = h;
    let maxx = 0;
    let maxy = 0;
    let area = 0;
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const j = stack.pop();
      const x = j % w;
      const y = (j - x) / w;
      area++;
      if (x < minx) minx = x;
      if (y < miny) miny = y;
      if (x > maxx) maxx = x;
      if (y > maxy) maxy = y;
      for (const k of [j - 1, j + 1, j - w, j + w]) {
        if (k >= 0 && k < w * h && !seen[k] && mask[k] && Math.abs((k % w) - x) <= 1) {
          seen[k] = 1;
          stack.push(k);
        }
      }
    }
    if (area > (w * h) / 400) boxes.push({ x: minx * S, y: miny * S, w: (maxx - minx + 1) * S, h: (maxy - miny + 1) * S });
  }
  const leaves = [];
  for (const b of boxes) {
    const pad = 4;
    const left = Math.max(0, b.x - pad);
    const top = Math.max(0, b.y - pad);
    const width = Math.min(W - left, b.w + pad * 2);
    const height = Math.min(H - top, b.h + pad * 2);
    const buf = await sharp(img, { raw: { width: W, height: H, channels: 4 } }).extract({ left, top, width, height }).png().toBuffer();
    leaves.push({ buf, w: width, h: height });
  }
  return leaves;
}

/**
 * Barg to'dasi: pastki o'rtadan yuqoriga novda, uning ikki tomonida barglar.
 * opts: count (barglar soni), spread (yon og'ish, grad), size (barg o'lchami, 0..1 tekstura eniga nisbatan)
 */
async function cluster(set, outName, { count = 9, spread = 55, size = 0.34, seed = 1, stem = true } = {}) {
  const leaves = await extractLeaves(set);
  if (!leaves.length) throw new Error(`${set}: barg topilmadi`);
  const R = rng(seed);
  const T = 512;
  const layers = [];
  // novda
  if (stem) {
    const stemSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}"><path d="M256 512 C 250 380, 262 250, 254 70" stroke="#4a3a28" stroke-width="7" fill="none" stroke-linecap="round"/></svg>`);
    layers.push({ input: stemSvg, top: 0, left: 0 });
  }
  for (let i = 0; i < count; i++) {
    const L = leaves[Math.floor(R() * leaves.length)];
    const t = (i + 0.5) / count; // novda bo'ylab (0 = pastda)
    const side = i % 2 ? 1 : -1;
    const target = Math.round(T * size * (0.75 + R() * 0.4) * (1 - t * 0.25));
    const scale = target / Math.max(L.w, L.h);
    const angle = side * (spread * (0.6 + R() * 0.5)) + (R() - 0.5) * 20;
    const leaf = await sharp(L.buf)
      .resize(Math.max(8, Math.round(L.w * scale)), Math.max(8, Math.round(L.h * scale)))
      .rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const m = await sharp(leaf).metadata();
    const cy = T - 40 - t * (T - 110);
    const cx = 256 + side * (m.width * 0.32) + (R() - 0.5) * 16;
    layers.push({ input: leaf, left: Math.round(Math.min(T - m.width, Math.max(0, cx - m.width / 2))), top: Math.round(Math.min(T - m.height, Math.max(0, cy - m.height / 2))) });
  }
  // eng yuqoridagi uchki barg
  const tip = leaves[0];
  const tipS = (T * size) / Math.max(tip.w, tip.h);
  const tipBuf = await sharp(tip.buf).resize(Math.round(tip.w * tipS), Math.round(tip.h * tipS)).png().toBuffer();
  const tm = await sharp(tipBuf).metadata();
  layers.push({ input: tipBuf, left: Math.round(256 - tm.width / 2), top: Math.max(0, 40) });

  const out = join(OUT, 'trees', outName);
  mkdirSync(dirname(out), { recursive: true });
  await sharp({ create: { width: T, height: T, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers)
    .webp({ quality: 86, alphaQuality: 90 })
    .toFile(out);
  console.log(`  barg to'dasi ${outName}: ${leaves.length} ta barg kesildi → ${kb(out)}`);
}

async function maps(dir, name, files, size = 512) {
  for (const [kind, re] of files) {
    const f = find(dir, re);
    if (!f) continue;
    const out = join(OUT, name.includes('/') ? '' : '', `${name}_${kind}.webp`);
    mkdirSync(dirname(out), { recursive: true });
    await sharp(join(SRC, dir, f)).resize(size, size).webp({ quality: kind === 'color' ? 84 : 90 }).toFile(out);
  }
  console.log(`  ${name}: tayyor`);
}

/** Tushgan barglar atlasi 4×2 (har katakda bitta barg) */
async function fallenAtlas(set, outName) {
  const leaves = await extractLeaves(set);
  const cell = 128;
  const layers = [];
  for (let i = 0; i < 8; i++) {
    const L = leaves[i % leaves.length];
    const s = (cell - 8) / Math.max(L.w, L.h);
    const buf = await sharp(L.buf).resize(Math.round(L.w * s), Math.round(L.h * s)).png().toBuffer();
    const m = await sharp(buf).metadata();
    layers.push({ input: buf, left: (i % 4) * cell + Math.round((cell - m.width) / 2), top: Math.floor(i / 4) * cell + Math.round((cell - m.height) / 2) });
  }
  const out = join(OUT, outName);
  await sharp({ create: { width: cell * 4, height: cell * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).webp({ quality: 85 }).toFile(out);
  console.log(`  tushgan barglar: ${kb(out)}`);
}

if (!existsSync(SRC)) {
  console.error('assets-src/textures yo\'q: avval `python scripts/fetch_textures.py`');
  process.exit(1);
}

console.log('barglar:');
await cluster('LeafSet010', 'chinor_leaves.webp', { count: 9, spread: 50, size: 0.36, seed: 10 });
await cluster('LeafSet004', 'terak_leaves.webp', { count: 11, spread: 40, size: 0.27, seed: 4 });
await cluster('LeafSet013', 'tol_leaves.webp', { count: 16, spread: 22, size: 0.26, seed: 13 });
await cluster('LeafSet019', 'archa_leaves.webp', { count: 7, spread: 35, size: 0.6, seed: 19, stem: false });
await cluster('LeafSet005', 'akatsiya_leaves.webp', { count: 8, spread: 50, size: 0.4, seed: 5 });
await cluster('LeafSet024', 'buta_leaves.webp', { count: 10, spread: 60, size: 0.3, seed: 24 });
await fallenAtlas('LeafSet027', 'leaves_fallen.webp');

console.log("po'stloq:");
const BARK = [['color', /_diff_/], ['normal', /_nor_gl_/], ['rough', /_rough_/]];
await maps('bark_platanus', 'trees/bark_chinor', BARK);
await maps('bark_willow_02', 'trees/bark_tol', BARK);
await maps('pine_bark', 'trees/bark_archa', BARK);
await maps('bark_brown_02', 'trees/bark_oddiy', BARK);

console.log('yer:');
const GROUND = [['color', /_Color\.jpg$/], ['normal', /_NormalGL\.jpg$/]];
await maps('Grass004', 'ground/grass', GROUND);
await maps('Ground111', 'ground/soil', GROUND);
await maps('Gravel043', 'ground/gravel', GROUND);
console.log('tayyor.');
