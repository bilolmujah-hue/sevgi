import * as THREE from 'three';

// Ikkinchi, tor quyosh soyasi: o'yinchi atrofidagi 7 m. Katta soya xaritasi 60–90 m ni qoplaydi
// (bitta nuqtasi 4–6 sm), shuning uchun yuz, burun va qo'l soyasi ko'rinmasdi. Yaqin xarita ~5 mm.
// Hiyla: 2-yo'naltirilgan nurning kuchi 0, uning soyasi 1-nur (quyosh) soyasiga qo'shiladi —
// hamma material avtomatik oladi, alohida shader yozish shart emas.
// Shart: birinchi ikki soyali DirectionalLight — quyosh va shu yordamchi (sahnaga shu tartibda qo'shiladi).
const NEEDLE = 'directionalLightShadow = directionalLightShadows[ i ];';
const MARK = '#define NEAR_SUN_SHADOW';
const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
// yo'naltirilgan nurlar siklidagi chaqiruv (soya qatoridan keyingisi)
const RE = /RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);(?=\s*\}\s*#pragma unroll_loop_end\s*#endif\s*#if \( NUM_RECT_AREA_LIGHTS)/;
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
		#endif`)
    // yordamchi soya nuri (1) — kuchi 0: yoritish hisobi kerak emas. Soyasiz to'ldiruvchi/kontur nurlari
    // faqat personajlar uchun: kameradan 28 m dan narida hisoblanmaydi (bino va yer arzonroq).
    .replace(RE, `
		#if NUM_DIR_LIGHT_SHADOWS == 2 && UNROLLED_LOOP_INDEX == 1
		#elif NUM_DIR_LIGHT_SHADOWS == 2 && UNROLLED_LOOP_INDEX > 1
		if ( geometryPosition.z > - 28.0 ) { ${CALL} }
		#else
		${CALL}
		#endif`);
}

const R = 3.5;
export function createNearSun(quality) {
  installNearShadow();
  const l = new THREE.DirectionalLight('#000000', 0);
  l.castShadow = true;
  const n = quality.nearShadow ?? (quality.rank >= 2 ? 2048 : 1024);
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
