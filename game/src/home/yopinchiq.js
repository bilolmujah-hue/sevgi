import * as THREE from 'three';
import { sirt } from './buyum.js';

// Karavot yopinchig'i ichida odam yotganda: mato gavdalarning haqiqiy (suyaklardagi) shakli ustiga yopiladi.
// Koordinatalar — karavot markazidan (buyum.js karavot() bilan bir xil).

const [BW, ZL, TOP, OSIL] = [0.86, 1.1, 0.572, 0.34];
const Z0 = -0.45; // yelkagacha tortiladi
const NX = 70, NZ = 66, D = (2 * BW) / NX, DZ = (ZL - Z0) / NZ;
// [suyak, suyak, radius, radius]
const BOLAK = [
  ['Hips', 'Spine1', 0.175, 0.2], ['Spine1', 'Neck', 0.2, 0.125], ['LeftArm', 'RightArm', 0.1, 0.1], ['LeftUpLeg', 'RightUpLeg', 0.15, 0.15],
  ...['Left', 'Right'].flatMap((s) => [[`${s}Arm`, `${s}ForeArm`, 0.085, 0.08], [`${s}ForeArm`, `${s}Hand`, 0.075, 0.05], [`${s}Hand`, `${s}HandMiddle1`, 0.045, 0.045], [`${s}UpLeg`, `${s}Leg`, 0.135, 0.11], [`${s}Leg`, `${s}Foot`, 0.1, 0.085], [`${s}Foot`, `${s}ToeBase`, 0.085, 0.085], [`${s}ToeBase`, `${s}ToeBase`, 0.1, 0.1]]),
];

export function yotganYopinchiq(bm) {
  const H = new Float32Array((NX + 1) * (NZ + 1));
  const T = new Float32Array(H.length);
  const olchov = (a, b) => { // to'rdan silliq o'qish
    const x = THREE.MathUtils.clamp((a + BW) / D, 0, NX - 1e-4), z = THREE.MathUtils.clamp((b - Z0) / DZ, 0, NZ - 1e-4);
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, k = j * (NX + 1) + i;
    return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fz) + (H[k + NX + 1] * (1 - fx) + H[k + NX + 2] * fx) * fz;
  };
  const nuqta = (a, b, qosh) => {
    const dx = Math.max(0, Math.abs(a) - BW), dz = Math.max(0, b - ZL), t = Math.max(dx, dz);
    const burma = Math.min(1, t * 5) * 0.012;
    const x = Math.sign(a) * (Math.min(Math.abs(a), BW) + Math.min(dx, 0.03) + dx * 0.05) + (dx > 0 ? Math.sin(b * 17) * burma * Math.sign(a) : 0);
    const z = Math.min(b, ZL) + Math.min(dz, 0.03) + dz * 0.05 + (dz > 0 ? Math.sin(a * 17) * burma : 0);
    const kot = olchov(a, b) - TOP; // gavda ko'targan balandlik, osilgan qismda pastga qarab yo'qoladi
    return [x + Math.sign(x) * (t > 0 ? qosh : 0), TOP + qosh + kot * Math.max(0, 1 - t / OSIL) - (t > 0.02 ? t - 0.01 : t * t * 25) + (t ? 0 : Math.sin(a * 6 + b * 3) * 0.003), z];
  };
  // asosiy mato va bosh tomonda qaytarilgan oq choyshab yoqasi
  const qatlam = [
    { nom: 'toqima', nu: 84, nv: 72, f: (u, v) => nuqta((u * 2 - 1) * (BW + OSIL), Z0 + v * (ZL - Z0 + OSIL), 0), uv: (u, v) => [u * 2.4, (Z0 + v * (ZL - Z0 + OSIL) + 0.28) * 1.0] },
    { nom: 'choyshab', nu: 84, nv: 10, f: (u, v) => { const p = nuqta((u * 2 - 1) * (BW + OSIL * 0.8), Z0 - 0.012 + v * 0.17, 0.012); if (v === 0) p[1] -= 0.03; return p; }, uv: (u, v) => [u * 2, v * 0.2] },
  ];
  const group = new THREE.Group();
  for (const q of qatlam) {
    const m = bm[q.nom].clone();
    m.side = THREE.DoubleSide;
    q.mesh = new THREE.Mesh(sirt(q.nu, q.nv, q.f, q.uv), m);
    if (m.vertexColors) q.mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.mesh.geometry.attributes.position.count * 3).fill(1), 3));
    q.mesh.name = q.nom;
    q.mesh.castShadow = q.mesh.receiveShadow = true;
    q.mesh.frustumCulled = false;
    group.add(q.mesh);
  }
  group.visible = false;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
  function shar(p, r) {
    const j0 = Math.max(0, Math.ceil((p.z - r - Z0) / DZ)), j1 = Math.min(NZ, Math.floor((p.z + r - Z0) / DZ));
    const i0 = Math.max(0, Math.ceil((p.x - r + BW) / D)), i1 = Math.min(NX, Math.floor((p.x + r + BW) / D));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = r * r - (i * D - BW - p.x) ** 2 - (j * DZ + Z0 - p.z) ** 2;
      if (d > 0) { const k = j * (NX + 1) + i; H[k] = Math.max(H[k], p.y + Math.sqrt(d)); }
    }
  }
  /** odamlar — [{ alive, yubka }]: yotgan personajlar */
  group.userData.yop = (odamlar) => {
    group.updateWorldMatrix(true, false);
    H.fill(TOP);
    for (const { alive: o, yubka } of odamlar) for (const [a, b, ra, rb] of BOLAK) {
      const keng = yubka && /Leg$/.test(a) ? 0.06 : 0; // yubka oyoqdan kengroq
      if (!o.b(a) || !o.b(b)) continue;
      group.worldToLocal(o.pos(a, A));
      group.worldToLocal(o.pos(b, B));
      const n = Math.max(2, Math.ceil(A.distanceTo(B) / 0.03));
      for (let i = 0; i <= n; i++) shar(P.lerpVectors(A, B, i / n), ra + ((rb - ra) * i) / n + 0.02 + keng);
    }
    // mato tik tushmaydi: qiyaligi cheklangan, keyin yumshatiladi
    const W = NX + 1, qx = D * 1.5, qz = DZ * 1.5;
    for (let k = 0; k < H.length; k++) { if (k % W) H[k] = Math.max(H[k], H[k - 1] - qx); if (k >= W) H[k] = Math.max(H[k], H[k - W] - qz); }
    for (let k = H.length - 1; k >= 0; k--) { if (k % W < NX) H[k] = Math.max(H[k], H[k + 1] - qx); if (k + W < H.length) H[k] = Math.max(H[k], H[k + W] - qz); }
    for (let t = 0; t < 4; t++) {
      T.set(H);
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
        const k = j * W + i;
        const l = i ? k - 1 : k, r = i < NX ? k + 1 : k, u = j ? k - W : k, d = j < NZ ? k + W : k;
        H[k] = T[k] * 0.4 + (T[l] + T[r] + T[u] + T[d]) * 0.15;
      }
    }
    for (const q of qatlam) {
      const p = q.mesh.geometry.attributes.position;
      for (let j = 0, k = 0; j <= q.nv; j++) for (let i = 0; i <= q.nu; i++, k++) p.setXYZ(k, ...q.f(i / q.nu, j / q.nv));
      p.needsUpdate = true;
      q.mesh.geometry.computeVertexNormals();
    }
  };
  return group;
}
