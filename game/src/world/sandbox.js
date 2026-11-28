import * as THREE from 'three';
import { createSky } from './sky.js';

// 1-bosqich, 1-qadam: boshqaruvni sinash maydoni (to'siqlar, zinapoya, qiyalik).
// 3-qadamda Toshkent Siti bilan almashtiriladi.

export function createSandbox(physics, quality, renderer, tod) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 2000);

  const sky = createSky(scene, renderer, quality, tod);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshStandardMaterial({ color: '#5b5862', roughness: 0.92 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  physics.addGround();

  // Yo'l chiziqlari: yo'nalishni sezish uchun
  const grid = new THREE.GridHelper(400, 100, 0x8a7f90, 0x6c6474);
  grid.position.y = 0.01;
  grid.material.transparent = true;
  grid.material.opacity = 0.35;
  scene.add(grid);

  const boxMat = new THREE.MeshStandardMaterial({ color: '#19b3c4', roughness: 0.5 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#d8cfc2', roughness: 0.85 });

  function box(x, y, z, w, h, d, mat = wallMat, rotY = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    m.rotation.y = rotY;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    physics.addBox({ x, y: y + h / 2, z }, { x: w / 2, y: h / 2, z: d / 2 }, rotY);
    return m;
  }

  // Devorlar va to'siqlar
  box(0, 0, 14, 10, 4, 1);
  box(-8, 0, 6, 1, 3, 8);
  box(7, 0, 4, 2, 1.2, 2, boxMat);
  box(10, 0, 8, 3, 6, 3, boxMat, 0.4);
  // Trotuar bordyuri (0.15 m: avtomatik chiqiladi)
  box(-3, 0, -6, 14, 0.15, 3, wallMat);
  // Zinapoya (har pog'ona 0.2 m)
  for (let i = 0; i < 8; i++) {
    const depth = (8 - i) * 0.4;
    box(-14, i * 0.2, -4 + i * 0.4 + depth / 2, 3, 0.2, depth);
  }
  // Qiyalik (25°)
  {
    const len = 6;
    const ang = (25 * Math.PI) / 180;
    const m = new THREE.Mesh(new THREE.BoxGeometry(3, 0.2, len), wallMat);
    m.position.set(14, Math.sin(ang) * len * 0.5, -6);
    m.rotation.x = -ang;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    const { RAPIER, world } = physics;
    const q = new THREE.Quaternion().setFromEuler(m.rotation);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(1.5, 0.1, len / 2)
        .setTranslation(m.position.x, m.position.y, m.position.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
    );
  }
  // Ustunlar (kamera to'qnashuvini sinash)
  for (let i = 0; i < 6; i++) {
    const x = -6 + i * 2.4;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 4, 12), wallMat);
    m.position.set(x, 2, -14);
    m.castShadow = true;
    scene.add(m);
    physics.addCylinder({ x, y: 2, z: -14 }, 0.25, 2);
  }

  // Neon chiziq va metall shar: tunda bloom va kunduzi env-map aksini tekshirish uchun
  const neonMat = new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ff3d9a', emissiveIntensity: 0 });
  const neon = new THREE.Mesh(new THREE.BoxGeometry(8, 0.18, 0.08), neonMat);
  neon.position.set(0, 3.2, 13.45);
  scene.add(neon);
  const neon2Mat = new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#19d3e4', emissiveIntensity: 0 });
  const neon2 = new THREE.Mesh(new THREE.BoxGeometry(6, 0.18, 0.08), neon2Mat);
  neon2.position.set(0, 2.6, 13.45);
  scene.add(neon2);
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.8, 32, 16),
    new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.12 }),
  );
  ball.position.set(4, 0.8, 8);
  ball.castShadow = true;
  scene.add(ball);
  physics.addCylinder({ x: 4, y: 0.8, z: 8 }, 0.8, 0.8);

  function update(dt, t, focus) {
    sky.update(camera, focus, t);
    const n = tod.state.night;
    neonMat.emissiveIntensity = 0.4 + n * 5;
    neon2Mat.emissiveIntensity = 0.4 + n * 5;
  }

  return { scene, camera, sky, update };
}
