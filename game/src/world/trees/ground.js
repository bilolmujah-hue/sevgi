import { kechTex } from '../../core/navbat.js';
import * as THREE from 'three';

// Yer qoplami: kamera atrofida tebranadigan o't (instanced, rejimga qarab), gulzorlar,
// daraxtlar ostida tushgan barglar. Har biri BITTA draw call.

const GRASS_RADIUS = 16;
const CELL = 2;

/** O't tolasi: ingichka, uchi o'tkir, 3 bo'g'inli (shamolda egiladi) */
function bladeGeometry() {
  const g = new THREE.BufferGeometry();
  const w = 0.028;
  const pos = [];
  const col = [];
  const segs = 2;
  for (let i = 0; i < segs; i++) {
    const y0 = i / segs;
    const y1 = (i + 1) / segs;
    const w0 = w * (1 - y0);
    const w1 = w * (1 - y1);
    const quad = [[-w0, y0], [w0, y0], [w1, y1], [-w0, y0], [w1, y1], [-w1, y1]];
    for (const [x, y] of quad) {
      pos.push(x, y, 0);
      const c = 0.68 + y * 0.42; // tagi biroz qoraroq
      col.push(c, c, c);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function windMaterial(params) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, ...params });
  mat.userData.time = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = mat.userData.time;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform float uTime;\nvoid main() {').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec3 ip = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float k = position.y * position.y;
        transformed.x += sin(uTime * 1.9 + ip.x * 0.7 + ip.z * 0.4) * 0.12 * k;
        transformed.z += cos(uTime * 1.4 + ip.z * 0.6) * 0.06 * k;
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'grass-wind-v1';
  return mat;
}

/**
 * regions: [{x0,x1,z0,z1,y}] — o't o'sadigan to'rtburchaklar (park maysazori, bulvar ajratgichi)
 * flowerBeds: [{x,z,r,y}] — gulzorlar; trees: [{x,y,z,r}] — tushgan barglar uchun
 */
export function createGroundCover(scene, { quality, regions, flowerBeds, trees }) {
  const tier = quality.id;
  const maxBlades = { low: 0, medium: 6000, high: 12000, ultra: 22000 }[tier] ?? 6000;
  const meshes = [];

  // ---------------------------------------------------------------- o't
  let grass = null;
  const grassMat = windMaterial({ color: '#7fa24e' });
  if (maxBlades > 0) {
    grass = new THREE.InstancedMesh(bladeGeometry(), grassMat, maxBlades);
    grass.count = 0;
    grass.frustumCulled = false;
    grass.receiveShadow = true;
    grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    grass.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxBlades * 3), 3);
    scene.add(grass);
    meshes.push(grass);
  }
  // Hudud ichida, lekin "teshiklar"dan (yo'laklar, favvora) tashqarida
  const inHole = (r, x, z) =>
    r.holes?.some((h) => (h.r ? Math.hypot(x - h.x, z - h.z) < h.r : x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1));
  const inRegion = (x, z) => regions.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && !inHole(r, x, z));
  const hash = (x, z) => {
    let h = (Math.imul(x | 0, 73856093) ^ Math.imul(z | 0, 19349663)) >>> 0;
    return () => {
      h = (h + 0x6d2b79f5) >>> 0;
      let t = Math.imul(h ^ (h >>> 15), h | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  let lastCell = '';
  const perCell = Math.max(4, Math.round(maxBlades / (((GRASS_RADIUS * 2) / CELL) ** 2 * 0.78)));

  /** Kamera atrofidagi kataklarga o't (kataklar urug'li: qaytib kelganda bir xil) */
  function rebuildGrass(cx, cz) {
    let n = 0;
    const c0x = Math.floor(cx / CELL);
    const c0z = Math.floor(cz / CELL);
    const R = Math.ceil(GRASS_RADIUS / CELL);
    for (let i = -R; i <= R && n < maxBlades; i++) {
      for (let j = -R; j <= R && n < maxBlades; j++) {
        if (i * i + j * j > R * R) continue;
        const gx = (c0x + i) * CELL;
        const gz = (c0z + j) * CELL;
        const reg = inRegion(gx + CELL / 2, gz + CELL / 2);
        if (!reg) continue;
        const r = hash(c0x + i, c0z + j);
        for (let k = 0; k < perCell && n < maxBlades; k++) {
          const x = gx + r() * CELL;
          const z = gz + r() * CELL;
          if (!inRegion(x, z)) continue;
          const h = 0.1 + r() * 0.14;
          q.setFromAxisAngle(UP, r() * Math.PI);
          m4.compose(v.set(x, reg.y, z), q, s.set(1, h, 1));
          grass.setMatrixAt(n, m4);
          col.setHSL(0.2 + r() * 0.07, 0.38 + r() * 0.18, 0.42 + r() * 0.12);
          grass.setColorAt(n, col);
          n++;
        }
      }
    }
    grass.count = n;
    grass.instanceMatrix.needsUpdate = true;
    grass.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- gulzorlar
  const flowerGeo = (() => {
    const g = new THREE.BufferGeometry();
    // poya + 4 bargli gul boshi (ikki kesishgan kvadrat)
    const p = [];
    const c = [];
    const quad = (pts, rgb) => {
      for (const pt of pts) {
        p.push(...pt);
        c.push(...rgb);
      }
    };
    quad([[-0.01, 0, 0], [0.01, 0, 0], [0.01, 0.32, 0], [-0.01, 0, 0], [0.01, 0.32, 0], [-0.01, 0.32, 0]], [0.25, 0.45, 0.18]);
    for (const a of [0, Math.PI / 2]) {
      const dx = Math.cos(a) * 0.06;
      const dz = Math.sin(a) * 0.06;
      quad([[-dx, 0.28, -dz], [dx, 0.28, dz], [dx, 0.38, dz], [-dx, 0.28, -dz], [dx, 0.38, dz], [-dx, 0.38, -dz]], [1, 1, 1]);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
  })();
  const FLOWER_COLORS = ['#e8364f', '#f2c230', '#f07aa8', '#ffffff', '#9a5ad6', '#ff8a3a'];
  let flowerCount = 0;
  for (const b of flowerBeds) flowerCount += Math.round(b.r * b.r * 14);
  const flowerMat = windMaterial({ roughness: 0.7 });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, Math.max(1, flowerCount));
  {
    let n = 0;
    for (const b of flowerBeds) {
      const r = hash(Math.round(b.x * 10), Math.round(b.z * 10));
      const tint = FLOWER_COLORS[Math.floor(r() * FLOWER_COLORS.length)];
      const cnt = Math.round(b.r * b.r * 14);
      for (let k = 0; k < cnt; k++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * b.r;
        q.setFromAxisAngle(UP, r() * Math.PI);
        const sc = 0.8 + r() * 0.5;
        m4.compose(v.set(b.x + Math.cos(a) * d, b.y, b.z + Math.sin(a) * d), q, s.setScalar(sc));
        flowers.setMatrixAt(n, m4);
        flowers.setColorAt(n, col.set(r() < 0.75 ? tint : FLOWER_COLORS[Math.floor(r() * FLOWER_COLORS.length)]));
        n++;
      }
    }
    flowers.count = n;
  }
  flowers.frustumCulled = false;
  flowers.receiveShadow = true;
  scene.add(flowers);
  meshes.push(flowers);

  // ---------------------------------------------------------------- tushgan barglar
  const leafTex = kechTex('textures/leaves_fallen.webp');
  leafTex.colorSpace = THREE.SRGBColorSpace;
  const leafGeo = new THREE.PlaneGeometry(1, 1);
  leafGeo.rotateX(-Math.PI / 2);
  leafGeo.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(trees.length * 8), 1));
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 });
  leafMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute float aTile;\nvoid main() {')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = (vec2(mod(aTile, 4.0), floor(aTile / 4.0)) + uv) / vec2(4.0, 2.0);');
  };
  leafMat.customProgramCacheKey = () => 'fallen-leaves-v1';
  let ln = 0;
  const fallen = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, trees.length * 8));
  for (const t of trees) {
    const r = hash(Math.round(t.x * 7), Math.round(t.z * 7));
    const cnt = 4 + Math.floor(r() * 5);
    for (let k = 0; k < cnt; k++) {
      const a = r() * Math.PI * 2;
      const d = 0.6 + Math.sqrt(r()) * t.r;
      q.setFromAxisAngle(UP, r() * Math.PI * 2);
      m4.compose(v.set(t.x + Math.cos(a) * d, t.y + 0.012, t.z + Math.sin(a) * d), q, s.setScalar(0.14 + r() * 0.08));
      fallen.setMatrixAt(ln, m4);
      leafGeo.attributes.aTile.array[ln] = Math.floor(r() * 8);
      ln++;
    }
  }
  fallen.count = ln;
  fallen.frustumCulled = false;
  fallen.receiveShadow = true;
  scene.add(fallen);
  meshes.push(fallen);

  // ---------------------------------------------------------------- yangilash
  let t = 0;
  function update(dt, camera) {
    t += dt;
    grassMat.userData.time.value = t;
    flowerMat.userData.time.value = t;
    if (!grass) return;
    const cx = camera.position.x;
    const cz = camera.position.z;
    const key = `${Math.floor(cx / CELL)},${Math.floor(cz / CELL)}`;
    if (key !== lastCell) {
      lastCell = key;
      rebuildGrass(cx, cz);
    }
  }

  return { update, meshes, stats: () => ({ grass: grass?.count ?? 0, flowers: flowers.count, leaves: fallen.count }) };
}
