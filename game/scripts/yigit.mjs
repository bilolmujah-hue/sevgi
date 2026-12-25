// A3 yigit: assets-src/rb/m/*.raw (scripts/blender/yigit/) + raw.glb → public/models/rb/m/
//   node scripts/yigit.mjs [tex|model]
import { NodeIO, Logger, Verbosity } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, resample, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
sharp.concurrency(2);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets-src/rb/m'), OUT = join(root, 'public/models/rb/m'), only = process.argv[2];
for (const d of ['2k', '1k']) mkdirSync(join(OUT, d), { recursive: true });
// [2k, 1k o'lchami, sifat]
const T = { yuz: [2048, 1024, 93], yuz_n: [2048, 1024, 92], yuz_s: [1024, 512, 88], tana: [2048, 1024, 92], tana_n: [2048, 1024, 93], tana_s: [1024, 512, 88], soch: [1024, 512, 90], moylov: [0, 0, 92], trikotaj: [256, 128, 92], jins: [256, 128, 92] };
if (only !== 'model') await Promise.all(Object.entries(T).map(async ([n, [a, b, q]]) => {
  const [w, h, channels] = readFileSync(join(SRC, n + '.raw.txt'), 'utf8').split(' ').map(Number);
  const raw = readFileSync(join(SRC, n + '.raw'));
  for (const [d, s] of [['2k', a], ['1k', b]]) {
    let i = sharp(raw, { raw: { width: w, height: h, channels } });
    if (s) i = i.resize(Math.min(s, w), Math.min(s, h), { kernel: 'lanczos3' });
    else if (d === '1k') i = i.resize(Math.ceil(w / 2));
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
all.characters.m = { ...JSON.parse(readFileSync(join(SRC, 'info.json'))), a3: true, moylov: JSON.parse(readFileSync(join(SRC, 'moylov.json'))).map((x) => +x.toFixed(5)), dir: 'rb/m/', height: 1.8 };
writeFileSync(mf, JSON.stringify(all, null, 1));
const kb = (d) => readdirSync(join(OUT, d)).filter((f) => /webp|glb/.test(f)).map((f) => `${f} ${Math.round(statSync(join(OUT, d, f)).size / 1024)}`).join(', ');
console.log('KB |', kb('.'), '| 2k:', kb('2k'), '| 1k:', kb('1k'));
