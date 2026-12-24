// Juftlik: assets-src/juft/<g>/*.raw + raw.glb → public/models/rb/<g>/     node scripts/juft.mjs m|f [tex|model]
import { NodeIO, Logger, Verbosity } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, resample, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
sharp.concurrency(4);
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), [g, only] = process.argv.slice(2);
const SRC = join(root, 'assets-src/juft', g), OUT = join(root, 'public/models/rb', g);
for (const d of ['2k', '1k']) mkdirSync(join(OUT, d), { recursive: true });
// [2k, 1k o'lchami, sifat]; 0 — o'z o'lchami (1k da yarmi)
const T = { yuz: [2048, 1024, 92], yuz_n: [2048, 1024, 88], yuz_s: [1024, 512, 86], qobiq: [2048, 1024, 90], qobiq_n: [1024, 512, 86], soch: [1024, 512, 88], moylov: [0, 0, 92], yumuq: [0, 0, 92] };
for (const f of readdirSync(SRC)) { const m = f.match(/^((tana|kurtka)_\w+)\.raw$/); if (m) T[m[1]] = /_n$/.test(m[1]) ? [2048, 1024, 88] : /_s$/.test(m[1]) ? [512, 256, 86] : [2048, 1024, 90]; }
if (only !== 'model') await Promise.all(Object.entries(T).map(async ([n, [a, b, q]]) => {
  if (!existsSync(join(SRC, n + '.raw'))) return;
  const [w, h, channels] = readFileSync(join(SRC, n + '.raw.txt'), 'utf8').split(' ').map(Number), raw = readFileSync(join(SRC, n + '.raw'));
  for (const [d, s] of [['2k', a], ['1k', b]]) {
    let i = sharp(raw, { raw: { width: w, height: h, channels } });
    if (s) i = i.resize(Math.min(s, w), Math.min(s, h), { kernel: 'lanczos3' }); else if (d === '1k') i = i.resize(Math.ceil(w / 2));
    await i.webp({ quality: q, smartSubsample: true, effort: 4, alphaQuality: 100, exact: true }).toFile(join(OUT, d, n + '.webp'));
  }
}));
if (only !== 'tex') {
  await MeshoptEncoder.ready;
  const io = new NodeIO().setLogger(new Logger(Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(join(SRC, 'raw.glb'));
  await doc.transform(resample(), prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16, quantizeWeight: 8 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(join(OUT, 'model.glb'), doc);
}
const mf = join(root, 'public/models/rb/manifest.json'), all = JSON.parse(readFileSync(mf));
const meta = existsSync(join(SRC, 'meta.json')) ? JSON.parse(readFileSync(join(SRC, 'meta.json'))) : {};
for (const k in meta) meta[k] = meta[k].map((x) => +x.toFixed(5));
all.characters[g] = { ...JSON.parse(readFileSync(join(SRC, 'info.json'))), a5: true, ...meta, dir: `rb/${g}/`, height: g === 'm' ? 1.8 : 1.7 };
writeFileSync(mf, JSON.stringify(all, null, 1));
const kb = (d) => readdirSync(join(OUT, d)).filter((f) => /webp|glb/.test(f)).map((f) => `${f} ${Math.round(statSync(join(OUT, d, f)).size / 1024)}`).join(', ');
console.log('KB |', kb('.'), '| 2k:', kb('2k'));
