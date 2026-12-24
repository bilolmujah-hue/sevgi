import * as THREE from 'three';

// Ikkinchi, tor quyosh soyasi: o'yinchi atrofidagi 7 m. Katta soya xaritasi 60–90 m ni qoplaydi
// (bitta nuqtasi 4–6 sm), shuning uchun yuz, burun va qo'l soyasi ko'rinmasdi. Yaqin xarita ~5 mm.
// Hiyla: 2-yo'naltirilgan nurning kuchi 0, uning soyasi 1-nur (quyosh) soyasiga qo'shiladi —
// hamma material avtomatik oladi, alohida shader yozish shart emas.
// Shart: birinchi ikki soyali DirectionalLight — quyosh va shu yordamchi (sahnaga shu tartibda qo'shiladi).
const NEEDLE = 'directionalLightShadow = directionalLightShadows[ i ];';
const MARK = '#define NEAR_SUN_SHADOW';
let done = false;
export function installNearShadow() {
  if (done) return;
  done = true;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const line = src.split('\n').find((l) => l.includes('getShadow( directionalShadowMap[ i ]'));
  if (!line || !src.includes(NEEDLE)) return console.warn('three yangilangan: yaqin soya ulanmadi');
  const near = line.replaceAll('[ i ]', '[ 1 ]').replaceAll('directionalLightShadow.', 'directionalLightShadows[ 1 ].');
  THREE.ShaderChunk.lights_fragment_begin = src.replace(line, `${line}
		#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS == 2
		${near}
		#endif`);
}

const R = 3.5;
export function createNearSun(quality) {
  installNearShadow();
  const l = new THREE.DirectionalLight('#000000', 0);
  l.castShadow = true;
  const n = quality.rank >= 2 ? 2048 : 1024;
  l.shadow.mapSize.set(n, n);
  Object.assign(l.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.5, far: 30 });
  l.shadow.bias = -0.0006;
  l.shadow.normalBias = 0.006;
  l.shadow.radius = 2;
  return l;
}
export function followNearSun(l, focus, dir) {
  l.target.position.copy(focus);
  l.target.position.y += 0.9;
  l.position.copy(l.target.position).addScaledVector(dir, 15);
}
