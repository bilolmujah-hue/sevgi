// HDRI'larni o'yin uchun tayyorlash: assets-src/hdri/*_1k.hdr (Poly Haven, CC0) →
// public/hdri/<nom>.hdr (512×256, RGBE). IBL uchun shu o'lcham yetarli: PMREM baribir xiralashtiradi.
//
//   python game/scripts/fetch_textures.py   (yuklab olish)
//   node game/scripts/hdri.mjs

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FloatType } from 'three';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets-src', 'hdri');
const OUT = path.join(ROOT, 'public', 'hdri');
const W = 512;
const H = 256;

function writeRGBE(file, data, w, h) {
  const head = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`, 'ascii');
  const px = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const m = Math.max(r, g, b);
    if (m < 1e-32) continue;
    const e = Math.ceil(Math.log2(m) + 1e-9);
    const s = 256 / 2 ** e;
    px[i * 4] = Math.min(255, Math.floor(r * s));
    px[i * 4 + 1] = Math.min(255, Math.floor(g * s));
    px[i * 4 + 2] = Math.min(255, Math.floor(b * s));
    px[i * 4 + 3] = e + 128;
  }
  fs.writeFileSync(file, Buffer.concat([head, px]));
}

fs.mkdirSync(OUT, { recursive: true });
const loader = new HDRLoader().setDataType(FloatType);
for (const f of fs.readdirSync(SRC).filter((f) => f.endsWith('.hdr'))) {
  const buf = fs.readFileSync(path.join(SRC, f));
  const tex = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const { width: sw, height: sh, data } = tex; // RGBA float
  const out = new Float32Array(W * H * 3);
  const fx = sw / W, fy = sh / H;
  let lum = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = Math.floor(y * fy); j < Math.floor((y + 1) * fy); j++)
        for (let i = Math.floor(x * fx); i < Math.floor((x + 1) * fx); i++) {
          const k = (j * sw + i) * 4;
          r += data[k]; g += data[k + 1]; b += data[k + 2]; n++;
        }
      const o = (y * W + x) * 3;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
      // o'rtacha yorqinlik (kenglik bo'yicha og'irlik bilan): o'yinda normallashtirish uchun
      const wgt = Math.cos(((y + 0.5) / H - 0.5) * Math.PI);
      lum += (0.2126 * out[o] + 0.7152 * out[o + 1] + 0.0722 * out[o + 2]) * wgt;
    }
  const name = f.replace(/_1k\.hdr$/, '');
  writeRGBE(path.join(OUT, `${name}.hdr`), out, W, H);
  console.log(`${name}: ${sw}x${sh} → ${W}x${H}, o'rtacha yorqinlik ${(lum / (W * H * (2 / Math.PI))).toFixed(3)}`);
}
