import * as THREE from 'three';

const kadr = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
let qolgan = null; // eshikdan chiqishga qoldirilgan qism

/** Ko'chaga chiqishdan oldin (parda yopilmasdan): qoldirilgan teksturalar bo'laklab chiqariladi, o'yin qotmaydi */
export async function chiqishgaTayyorla() {
  const f = qolgan;
  qolgan = null;
  await f?.();
}

/**
 * Ko'chani oldindan tayyorlash (o'yinchi uyda o'tirganda, fonda): shaderlar parallel tuziladi, teksturalar
 * bittadan videokartaga chiqariladi, oxirida bitta ko'rinmas kadr chiziladi. Aks holda ko'chaga birinchi
 * chiqishda hammasi bitta kadrga to'planib, o'yin bir necha soniya qotadi.
 * teksturalar=false: faqat shaderlar. O'rnatilgan grafikada videoxotira — oddiy RAM: uyda turganda butun
 * shaharni chiqarib qo'yish sahifaga ~1 GB qo'shadi (ikki sahifada noutbuk qotgan edi).
 */
export async function isit(renderer, scene, camera, composer, { teksturalar = true } = {}) {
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
  const chiqar = async () => {
    const teks = new Set();
    scene.traverse((o) => {
      for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture && v.image) teks.add(v);
    });
    let t0 = performance.now();
    for (const t of teks) {
      renderer.initTexture(t);
      if (performance.now() - t0 < 12) continue; // bir kadrda ko'pi bilan ~12 ms
      await kadr();
      t0 = performance.now();
    }
    const cam = new THREE.PerspectiveCamera().copy(camera);
    nishonda(() => renderer.render(scene, cam)); // soya shaderlari va geometriya buferlari ham tayyor bo'lsin
  };
  if (teksturalar) await chiqar();
  else qolgan = chiqar;
}

/**
 * Xonani oldindan tayyorlash: hamma materialining shaderi parallel tuziladi, teksturalari bo'laklab chiqariladi.
 * Aks holda xonada birinchi marta burilganda har yangi buyum o'yinni 0.2–1.3 s qotiradi.
 */
export async function isitXona(renderer, scene, camera, composer, kutish = 6000) {
  const old = renderer.getRenderTarget();
  renderer.setRenderTarget(composer?.inputBuffer ?? null);
  let tayyor;
  try {
    tayyor = renderer.compileAsync(scene, camera);
  } finally {
    renderer.setRenderTarget(old);
  }
  await Promise.race([tayyor, new Promise((r) => setTimeout(r, kutish))]);
  const teks = new Set();
  scene.traverse((o) => {
    for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture && v.image) teks.add(v);
  });
  let t0 = performance.now();
  for (const t of teks) {
    renderer.initTexture(t);
    if (performance.now() - t0 < 8) continue;
    await kadr();
    t0 = performance.now();
  }
}
