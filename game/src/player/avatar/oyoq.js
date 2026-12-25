import * as THREE from 'three';

// Yalang oyoq panjasi (yotganda poyabzal yechiladi). Modellarda poyabzal ichida panja yo'q, shuning uchun
// u shu yerda yasaladi: silliq qo'shilgan sharsimon shakllar (tovon, gumbaz, 5 barmoq) sirti — surface nets.
// O'lchov metrda; boshi — to'piq bo'g'imi, +Z — barmoqlar, +Y — boldir, +X — bosh barmoq tomoni.

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Uchlari har xil qalinlikdagi kapsula (a, ra) → (b, rb), sy — balandligi siqilgan */
const kaps = (a, ra, b, rb, k) => ({ a, ra, d: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dr: rb - ra, k });

function shakl(h) {
  const y = -h; // yer
  const q = [
    kaps([0, 0.07, -0.004], 0.037, [0, -0.012, 0], 0.036, 0.03), // to'piq
    kaps([0, y + 0.034, -0.03], 0.033, [0, y + 0.05, 0.012], 0.034, 0.035), // tovon
    kaps([0.003, -0.012, 0.022], 0.033, [0.014, y + 0.03, 0.105], 0.026, 0.035), // ustki gumbaz
    kaps([-0.012, y + 0.028, 0.0], 0.026, [-0.024, y + 0.02, 0.098], 0.02, 0.03), // tashqi qirra
    kaps([0.022, y + 0.026, 0.118], 0.026, [-0.028, y + 0.02, 0.1], 0.02, 0.025), // barmoqlar tagi
  ];
  // barmoqlar: bosh barmoqdan jimjiloqqacha
  for (const [x, z0, z1, r] of [[0.026, 0.128, 0.178, 0.0135], [0.0055, 0.13, 0.176, 0.0092], [-0.0095, 0.124, 0.166, 0.0086], [-0.023, 0.114, 0.152, 0.0082], [-0.0355, 0.1, 0.134, 0.0078]])
    q.push(kaps([x * 0.94, y + r + 0.006, z0], r, [x, y + r, z1], r * 0.98, 0.007));
  return (px, py, pz) => {
    let d = 1;
    for (const c of q) {
      const x = px - c.a[0], yy = py - c.a[1], z = pz - c.a[2];
      const t = Math.max(0, Math.min(1, (x * c.d[0] + yy * c.d[1] + z * c.d[2]) / (c.d[0] ** 2 + c.d[1] ** 2 + c.d[2] ** 2)));
      const e = Math.hypot(x - c.d[0] * t, yy - c.d[1] * t, z - c.d[2] * t) - (c.ra + c.dr * t);
      d = smin(d, e, c.k);
    }
    return Math.max(d, y - py); // tagi tekis
  };
}

/** h — to'piq balandligi; ayna — chap/o'ng */
function panja(h, ayna) {
  const f = shakl(h);
  const c = 0.0052;
  const lo = [-0.062, -h - 0.008, -0.076];
  const n = [Math.ceil(0.124 / c), Math.ceil((h + 0.078) / c), Math.ceil(0.276 / c)];
  const S = (i, j, k) => i + (n[0] + 1) * (j + (n[1] + 1) * k);
  const v = new Float32Array((n[0] + 1) * (n[1] + 1) * (n[2] + 1));
  for (let k = 0; k <= n[2]; k++) for (let j = 0; j <= n[1]; j++) for (let i = 0; i <= n[0]; i++) v[S(i, j, k)] = f(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c);
  const id = new Int32Array(v.length).fill(-1);
  const p = [], uv = [], ix = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    let m = 0, x = 0, y = 0, z = 0;
    for (let e = 0; e < 12; e++) { // 12 qirra: o'q, boshqa ikki koordinata
      const o = e >> 2, a = e & 1, b = (e >> 1) & 1;
      const A = o === 0 ? [0, a, b] : o === 1 ? [a, 0, b] : [a, b, 0];
      const B = [...A];
      B[o] = 1;
      const va = v[S(i + A[0], j + A[1], k + A[2])], vb = v[S(i + B[0], j + B[1], k + B[2])];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      x += A[0] + (B[0] - A[0]) * t; y += A[1] + (B[1] - A[1]) * t; z += A[2] + (B[2] - A[2]) * t;
      m++;
    }
    if (!m) continue;
    id[S(i, j, k)] = p.length / 3;
    const X = lo[0] + (i + x / m) * c, Z = lo[2] + (k + z / m) * c;
    p.push(X * ayna, lo[1] + (j + y / m) * c, Z);
    uv.push(X * 4, Z * 4);
  }
  const quad = (a, b, cc, d, t) => ((ayna > 0) === t ? ix.push(a, b, cc, a, cc, d) : ix.push(a, cc, b, a, d, cc));
  for (let k = 1; k < n[2]; k++) for (let j = 1; j < n[1]; j++) for (let i = 1; i < n[0]; i++) {
    const s = v[S(i, j, k)] < 0;
    if (s !== v[S(i + 1, j, k)] < 0) quad(id[S(i, j - 1, k - 1)], id[S(i, j, k - 1)], id[S(i, j, k)], id[S(i, j - 1, k)], s);
    if (s !== v[S(i, j + 1, k)] < 0) quad(id[S(i - 1, j, k - 1)], id[S(i - 1, j, k)], id[S(i, j, k)], id[S(i, j, k - 1)], s);
    if (s !== v[S(i, j, k + 1)] < 0) quad(id[S(i - 1, j - 1, k)], id[S(i, j - 1, k)], id[S(i, j, k)], id[S(i - 1, j, k)], s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** Ikkala panja — suyaklarga ulangan. k — o'lcham (ayol oyog'i kichikroq) */
export function yalangOyoq(character, mat, teriUv, k = 1) {
  const out = [];
  for (const s of ['Left', 'Right']) {
    const foot = character.alive.b(s + 'Foot');
    const toe = character.alive.b(s + 'ToeBase');
    const sc = foot.getWorldScale(new THREE.Vector3()).x;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(character.footQ[s].clone().invert());
    const z = toe.position.clone();
    const h = -z.dot(up) * sc + 0.022;
    z.addScaledVector(up, -z.dot(up)).normalize();
    const g = panja(THREE.MathUtils.clamp(h / k, 0.07, 0.12), s === 'Left' ? -1 : 1);
    teriUv(g);
    const m = new THREE.Mesh(g, mat);
    m.name = 'yalangOyoq';
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, z), up, z));
    m.scale.setScalar(k / sc);
    m.castShadow = m.receiveShadow = true;
    foot.add(m);
    out.push(m);
  }
  return out;
}
