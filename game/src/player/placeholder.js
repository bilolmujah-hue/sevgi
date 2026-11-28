import * as THREE from 'three';

// Vaqtinchalik personaj ko'rinishi (kapsula + yo'nalish belgisi).
// 4-qadamda Mixamo modeli bilan almashtiriladi.

export function createPlaceholderAvatar(scene) {
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 1.12, 6, 16),
    new THREE.MeshStandardMaterial({ color: '#ffb648', roughness: 0.6 }),
  );
  body.position.y = 0.88;
  body.castShadow = true;
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.1, 0.25),
    new THREE.MeshStandardMaterial({ color: '#0b1330' }),
  );
  nose.position.set(0, 1.5, 0.3);
  root.add(body, nose);
  scene.add(root);

  return {
    root,
    update(_dt, s) {
      root.position.copy(s.position);
      root.rotation.y = s.yaw;
    },
  };
}
