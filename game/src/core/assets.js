import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Asset yuklagich: glTF (Meshopt siqilgan, WebP teksturali). Progress yuklash ekraniga boradi.
// Fayllar public/models/ dan (npm run assets bilan tayyorlanadi).

export function createAssetLoader(onProgress) {
  const manager = new THREE.LoadingManager();
  const bytes = new Map(); // url → [loaded, total]
  const report = () => {
    let l = 0;
    let t = 0;
    for (const [a, b] of bytes.values()) {
      l += a;
      t += b || a;
    }
    if (t > 0) onProgress?.(l / t);
  };

  const gltf = new GLTFLoader(manager);
  gltf.setMeshoptDecoder(MeshoptDecoder);

  function loadGLTF(path) {
    const url = new URL(path, document.baseURI).href;
    bytes.set(url, [0, 0]);
    return new Promise((resolve, reject) => {
      gltf.load(
        url,
        (g) => {
          const e = bytes.get(url);
          bytes.set(url, [e[1] || e[0], e[1] || e[0]]);
          report();
          resolve(g);
        },
        (ev) => {
          bytes.set(url, [ev.loaded, ev.lengthComputable ? ev.total : 0]);
          report();
        },
        reject,
      );
    });
  }

  return { loadGLTF };
}
