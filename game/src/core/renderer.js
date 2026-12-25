import * as THREE from 'three';
import { isMobile } from './quality.js';

/** WebGL renderer: rejimga qarab pixelRatio va soyalar. Tone mapping postfx.js da hal qilinadi. */
export function createRenderer(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // Postprocessing bo'lsa MSAA composer ichida qilinadi; bo'lmasa renderer o'zi
    // Past rejimda post-effekt yo'q: kompyuterda qirralarni MSAA silliqlaydi (ingichka soch nuqtalarga bo'linmaydi)
    antialias: (quality.antialias || !isMobile) && !quality.postprocessing,
    powerPreference: 'high-performance',
    stencil: false,
    depth: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r187 da PCFSoft olib tashlangan

  renderer.debug.checkShaderErrors = import.meta.env?.DEV ?? false; // getProgramInfoLog GPU'ni kutib qoladi

  let scale = 1; // avtomatik moslashuv pasaytiradi
  const listeners = [];

  const pixelRatio = () => {
    if (quality.id === 'k4') return Math.min(3840 / innerWidth, 2160 / innerHeight); // eng katta tomoni 4K kadrga to'ladi
    // Mobilda byudjet: pixelRatio <= 1.5 (spec 4-bo'lim)
    const cap = isMobile ? Math.min(quality.maxPixelRatio, 1.5) : Math.min(2, quality.maxPixelRatio + 0.5);
    return Math.min(window.devicePixelRatio || 1, cap) * scale;
  };

  let lastCamera = null;
  function resize(camera = lastCamera) {
    lastCamera = camera;
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    if (camera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    for (const cb of listeners) cb(w, h);
  }

  return {
    renderer,
    resize,
    onResize: (cb) => listeners.push(cb),
    setScale(s) {
      scale = s;
      resize();
    },
  };
}
