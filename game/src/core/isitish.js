import * as THREE from 'three';

const kadr = () => new Promise((r) => setTimeout(r, 30));

/**
 * Ko'chani oldindan tayyorlash (o'yinchi uyda o'tirganda, fonda): shaderlar parallel tuziladi, teksturalar
 * bittadan videokartaga chiqariladi, oxirida bitta ko'rinmas kadr chiziladi. Aks holda ko'chaga birinchi
 * chiqishda hammasi bitta kadrga to'planib, o'yin bir necha soniya qotadi.
 */
export async function isit(renderer, scene, camera, composer) {
  const nishon = composer?.inputBuffer ?? null; // shader varianti (rang fazosi, tone mapping) nishonga bog'liq
  const nishonda = (fn) => {
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(nishon);
    try {
      return fn();
    } finally {
      renderer.setRenderTarget(old);
    }
  };
  await Promise.race([nishonda(() => renderer.compileAsync(scene, camera)), new Promise((r) => setTimeout(r, 25000))]);
  const teks = new Set();
  scene.traverse((o) => {
    for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture && v.image) teks.add(v);
  });
  for (const t of teks) {
    renderer.initTexture(t);
    await kadr();
  }
  const cam = new THREE.PerspectiveCamera().copy(camera);
  nishonda(() => renderer.render(scene, cam)); // soya shaderlari va geometriya buferlari ham tayyor bo'lsin
}
