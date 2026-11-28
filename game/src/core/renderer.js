import * as THREE from 'three';
import { isMobile } from './quality.js';

/** WebGL renderer: rejimga qarab pixelRatio va soyalar, ACES tone mapping */
export function createRenderer(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality.antialias,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const pixelRatio = () => {
    // Mobilda byudjet: pixelRatio <= 1.5 (spec 4-bo'lim)
    const cap = isMobile ? Math.min(quality.maxPixelRatio, 1.5) : Math.min(2, quality.maxPixelRatio + 0.5);
    return Math.min(window.devicePixelRatio || 1, cap);
  };

  function resize(camera) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    if (camera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  return { renderer, resize };
}
