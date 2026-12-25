import * as T from 'three';
import { Yigma, skameyka, fonar } from '../world/city/jihoz.js';
import { loadPbr } from '../world/city/pbr.js';
import { kechTex } from '../core/navbat.js';

// 5-qavat balkonidan ko'rinadigan hovli: maydoncha, ayvon, yo'laklar, ko'cha va harakat.
// Yorug'lik geometriyaga pishiriladi (quyosh tomoni, soya, yerga yaqin to'qlik), kun va tun rangi esa
// material rangidan keladi. Shuning uchun Past rejimda ham hajm ko'rinadi va qo'shimcha nur kerak emas.

const QUYOSH = new T.Vector3(-0.42, 0.78, 0.46).normalize();

/** Yuza yo'nalishi bo'yicha yorug'likni nuqta rangiga ko'paytiradi */
function pishir(geo, past = 0.5) {
  const n = geo.attributes.normal, c = geo.attributes.color;
  for (let i = 0; i < n.count; i++) {
    const l = Math.max(0, n.getX(i) * QUYOSH.x + n.getY(i) * QUYOSH.y + n.getZ(i) * QUYOSH.z);
    const osmon = 0.5 + 0.5 * n.getY(i);
    const k = past + (1 - past) * l * 1.12 + 0.13 * osmon;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * (k + 0.05 * (1 - l)));
  }
  return geo;
}

function dogTex(ichki, chet = 0) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  q.addColorStop(0, `rgba(255,255,255,${ichki})`);
  q.addColorStop(0.5, `rgba(255,255,255,${ichki * 0.55})`);
  q.addColorStop(1, `rgba(255,255,255,${chet})`);
  g.fillStyle = q;
  g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

export function courtyard(parent, quality) {
  const boy = (quality?.rank ?? 0) >= 2;
  const root = new T.Group();
  parent.add(root);
  let seed = 193;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const v = (...a) => new T.Vector3(...a);
  const yard = new Yigma();
  const box = (x, y, z, w, h, d, c, o = {}) => yard.quti('tosh', [x, y, z], [w, h, d], c, o);
  const rod = (a, b, r, c) => {
    const d = b.clone().sub(a), g = new T.CylinderGeometry(r, r, d.length(), 7);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0, 1, 0), d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    yard.qosh('tosh', g, c);
  };
  const disk = (key, x, y, z, r, c, h = 0.05) => yard.qosh(key, new T.CylinderGeometry(r, r, h, 32).translate(x, y, z), c);
  const model = (map, x, z, angle) => { for (const g of map.values()) yard.qosh('tosh', g.clone().rotateY(angle).translate(x, 0, z)); };
  const soyalar = [], nurlar = [];

  // ---------------- yer: o't, plitka yo'laklar, asfalt (metrda takrorlanadigan tekstura)
  yard.quti('ot', [37.5, -0.19, -3], [35, 0.2, 128], '#ffffff', { uv: 3 });
  yard.quti('ot', [77, -0.19, -3], [17, 0.2, 190], '#ffffff', { uv: 3 });
  yard.quti('asfalt', [60, -0.15, -3], [11, 0.16, 190], '#ffffff', { uv: 4 });
  yard.quti('asfalt', [51, -0.13, 4], [5.4, 0.17, 50], '#ffffff', { uv: 4 }); // to'xtash joyi
  for (let i = -92; i < 90; i += 6) box(60, -0.062, i, 0.15, 0.012, 2.65, '#f1efe2');
  for (const x of [54.75, 65.25]) box(x, -0.062, -3, 0.12, 0.012, 190, '#e6e4d8');
  for (let i = 0; i < 9; i++) box(51, -0.04, -20 + i * 6, 5, 0.012, 0.1, '#f1efe2');
  for (const z of [-26, 32]) for (let i = 0; i < 9; i++) box(55.4 + i * 1.15, -0.06, z, 0.6, 0.014, 3.4, '#f4f2e8'); // o'tish joyi
  const yolak = (x, z, w, d) => {
    yard.quti('plitka', [x, -0.05, z], [w, 0.13, d], '#ffffff', { uv: 1.6 });
    for (const e of [-1, 1]) w > d ? box(x, -0.02, z + e * d / 2, w, 0.14, 0.13, '#cfc8bb') : box(x + e * w / 2, -0.02, z, 0.13, 0.14, d, '#cfc8bb');
  };
  yolak(25.4, -3, 2.4, 126); yolak(47.2, -3, 2, 126); yolak(67.4, -3, 2.8, 190);
  for (const z of [-34, -15, 9.5, 29]) yolak(36.4, z, 19.6, 2.2);

  // ---------------- bolalar maydonchasi: rezina qoplama va o'yin qurilmalari
  const mx = 36.6, mz = -3;
  yard.quti('tosh', [mx, 0, mz], [16, 0.1, 19], '#d9a184');
  for (const [x, z, r, c] of [[-4.6, -5.4, 3.1, '#5fae9f'], [3.8, 4.9, 3.4, '#e4bd62'], [4.4, -5.6, 2.3, '#c96f55'], [-4.2, 5.4, 2.7, '#6f9ec4']]) disk('tosh', mx + x, 0.055, mz + z, r, c, 0.012);
  for (const [x, z, w, d] of [[0, -9.55, 16.2, 0.16], [0, 9.55, 16.2, 0.16], [-8.05, 0, 0.16, 19.2], [8.05, 0, 0.16, 19.2]]) box(mx + x, 0.05, mz + z, w, 0.2, d, '#efe6d4');
  // minora: ikki supacha, tom, zinapoya, sirpanchiq
  const tx = mx - 4.4, tz = mz - 5.4;
  for (const [ox, oz, bal] of [[-1, 0, 1.5], [1.15, 0, 1.1]]) {
    box(tx + ox, bal, tz + oz, 1.75, 0.12, 1.75, '#c98f52');
    for (const a of [-0.82, 0.82]) for (const b of [-0.82, 0.82]) rod(v(tx + ox + a, 0, tz + oz + b), v(tx + ox + a, ox < 0 ? 3.1 : 2.1, tz + oz + b), 0.065, '#3f7f8f');
    for (const b of [-0.82, 0.82]) for (let i = 0; i < 6; i++) rod(v(tx + ox - 0.7 + i * 0.28, bal + 0.1, tz + oz + b), v(tx + ox - 0.7 + i * 0.28, bal + 0.85, tz + oz + b), 0.022, '#eec35a');
    for (const b of [-0.82, 0.82]) rod(v(tx + ox - 0.82, bal + 0.88, tz + oz + b), v(tx + ox + 0.82, bal + 0.88, tz + oz + b), 0.035, '#d9583c');
  }
  yard.qosh('tosh', new T.ConeGeometry(1.6, 1.15, 4).rotateY(Math.PI / 4).translate(tx - 1, 3.62, tz), '#d4543a');
  yard.qosh('tosh', new T.SphereGeometry(0.12, 8, 6).translate(tx - 1, 4.25, tz), '#f3cd62');
  for (let i = 0; i < 6; i++) box(tx - 2.15 - (5 - i) * 0.12, 0.2 + i * 0.25, tz, 0.16, 0.05, 1, '#c98f52');
  for (const b of [-0.52, 0.52]) rod(v(tx - 2.95, 0.05, tz + b), v(tx - 1.9, 1.75, tz + b), 0.04, '#d9583c');
  const sir = [[2.05, 1.12], [2.7, 0.8], [3.4, 0.42], [4.1, 0.2], [4.7, 0.18]];
  for (let i = 0; i < 4; i++) {
    const [x0, y0] = sir[i], [x1, y1] = sir[i + 1], L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    box(tx + (x0 + x1) / 2, (y0 + y1) / 2, tz, L + 0.04, 0.05, 0.72, '#f2c84f', { rz: a });
    for (const e of [-1, 1]) box(tx + (x0 + x1) / 2, (y0 + y1) / 2 + 0.11, tz + e * 0.37, L + 0.04, 0.2, 0.05, '#e06a3a', { rz: a });
  }
  // arg'imchoq: A shaklidagi ustunlar, zanjir, o'rindiq
  const ax = mx + 3.8, az = mz + 4.9;
  for (const e of [-1, 1]) for (const s of [-1, 1]) rod(v(ax + s * 0.75, 0, az + e * 2.1), v(ax, 2.55, az + e * 2.1), 0.06, '#3f86a8');
  rod(v(ax, 2.55, az - 2.25), v(ax, 2.55, az + 2.25), 0.065, '#e3a63d');
  for (const [z, og] of [[-1, 0.22], [1, -0.3]]) {
    for (const s of [-0.24, 0.24]) rod(v(ax, 2.52, az + z + s), v(ax + og, 0.62, az + z + s), 0.014, '#565b62');
    box(ax + og, 0.6, az + z, 0.26, 0.05, 0.56, '#d9583c');
  }
  // karusel
  const kx = mx + 4.4, kz = mz - 5.6;
  disk('tosh', kx, 0.3, kz, 1.25, '#d8dfe0', 0.09);
  disk('tosh', kx, 0.352, kz, 0.95, '#4f9fb0', 0.012);
  rod(v(kx, 0.05, kz), v(kx, 1.05, kz), 0.07, '#d9583c');
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; rod(v(kx, 1, kz), v(kx + Math.sin(a) * 1.1, 0.95, kz + Math.cos(a) * 1.1), 0.028, '#f2c84f'); rod(v(kx + Math.sin(a) * 1.1, 0.33, kz + Math.cos(a) * 1.1), v(kx + Math.sin(a) * 1.1, 0.95, kz + Math.cos(a) * 1.1), 0.028, '#f2c84f'); }
  // qumloq va tebrangich
  const qx = mx - 4.2, qz = mz + 5.4;
  box(qx, 0.09, qz, 3.1, 0.1, 3.1, '#e6cf9c');
  for (const e of [-1, 1]) { box(qx + e * 1.6, 0.17, qz, 0.24, 0.26, 3.44, '#b9793f'); box(qx, 0.17, qz + e * 1.6, 3.44, 0.26, 0.24, '#b9793f'); }
  yard.qosh('tosh', new T.ConeGeometry(0.42, 0.34, 12).translate(qx + 0.5, 0.29, qz - 0.4), '#d9bd84');
  rod(v(mx, 0, mz), v(mx, 0.55, mz), 0.1, '#3f7f8f');
  box(mx, 0.6, mz, 0.24, 0.07, 3.1, '#e06a3a', { rx: 0.14 });

  // ---------------- ayvon (soyabon), stol
  const px = 36, pz = 19.5;
  yard.quti('plitka', [px, 0, pz], [6, 0.14, 6], '#ffffff', { uv: 1.6 });
  for (const a of [-1.9, 1.9]) for (const b of [-1.9, 1.9]) { rod(v(px + a, 0, pz + b), v(px + a, 2.7, pz + b), 0.09, '#7a4d2c'); box(px + a, 2.55, pz + b, 0.34, 0.16, 0.34, '#94633a'); }
  yard.qosh('tosh', new T.ConeGeometry(3.7, 1.25, 4).rotateY(Math.PI / 4).translate(px, 3.35, pz), '#9a5138');
  box(px, 2.72, pz, 4.9, 0.12, 4.9, '#7a4d2c');
  box(px, 0.75, pz, 1.7, 0.08, 1, '#a8703f'); box(px, 0.38, pz, 0.24, 0.7, 0.7, '#5d3b22');
  for (const e of [-1, 1]) box(px, 0.45, pz + e * 1.05, 1.8, 0.09, 0.4, '#a8703f');
  soyalar.push([px + 0.8, pz + 0.6, 4.2]);

  // ---------------- skameykalar, fonarlar, butalar, gulzorlar
  for (const z of [-28, -12.4, 6, 14, 24]) {
    model(skameyka(), 27.4, z, Math.PI / 2);
    model(skameyka(), 45.4, z, -Math.PI / 2);
    soyalar.push([27.4, z, 1.2], [45.4, z, 1.2]);
  }
  for (const z of [-31, -17.4, 1, 11.9, 26.4]) for (const x of [26.95, 45.9, 53.9]) {
    model(fonar(), x, z, 0);
    yard.qosh('nur', new T.IcosahedronGeometry(0.17, 1).translate(x, 3.76, z), '#ffd9a0');
    nurlar.push([x, z, 5.2]);
  }
  for (const z of [-40, -24, -8, 8, 24, 40]) { model(fonar(), 68.4, z, Math.PI); yard.qosh('nur', new T.IcosahedronGeometry(0.17, 1).translate(68.4, 3.76, z), '#ffd9a0'); nurlar.push([67.6, z, 5.2]); }
  nurlar.push([px, pz, 3.6]);
  const buta = (x, z, w, d) => { // qirqilgan devor-buta: ustida mayda barg bo'rtmalari
    box(x, 0.36, z, w, 0.66, d, '#4d7436');
    const n = Math.round(Math.max(w, d) * 3.2);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5;
      yard.qosh('tosh', new T.IcosahedronGeometry(0.2 + random() * 0.1, 0).rotateY(random() * 6).translate(x + (w > d ? t * w : (random() - 0.5) * d * 0.7 * (w / d)), 0.62 + random() * 0.1, z + (w > d ? (random() - 0.5) * d * 0.7 : t * d)), ['#5b8640', '#6a9649', '#4c7535'][i % 3]);
    }
  };
  for (const [z, L] of [[-45, 17], [-24.5, 14], [19.5, 14]]) { buta(23.7, z, 0.75, L); buta(48.7, z - (z > 0 ? 0 : 3), 0.7, z > 0 ? 0.01 + L * 0.35 : L * 0.8); }
  for (const x of [30.8, 42.4]) buta(x, 11.6, 7, 0.7);
  const gulzor = (x, z, r, ranglar) => {
    disk('tosh', x, 0.02, z, r, '#6a4c36', 0.14);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; yard.qosh('tosh', new T.IcosahedronGeometry(0.17, 0).translate(x + Math.sin(a) * r, 0.1, z + Math.cos(a) * r), '#cbc3b4'); }
    const n = boy ? 130 : 80;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, q = Math.sqrt((i + 0.5) / n) * (r - 0.2), X = x + Math.sin(a) * q, Z = z + Math.cos(a) * q, h = 0.26 + random() * 0.16 + (1 - q / r) * 0.2;
      yard.qosh('tosh', new T.IcosahedronGeometry(0.13, 0).scale(1, 0.8, 1).translate(X, h * 0.55, Z), '#4f7d3a');
      yard.qosh('tosh', new T.OctahedronGeometry(0.085 + random() * 0.03).rotateY(random() * 3).translate(X, h, Z), ranglar[i % ranglar.length]);
    }
  };
  gulzor(31.4, -24.4, 2, ['#e25564', '#f6ecd9', '#d13f55']);
  gulzor(41.6, -24.4, 2, ['#f0b93c', '#e98a3c', '#fff2cf']);
  gulzor(30.6, 24, 1.6, ['#b86bc0', '#f2dff0', '#8d58b5']);
  gulzor(42, 24, 1.6, ['#e25564', '#ffd8dc', '#f6ecd9']);

  // ---------------- hovli materiallari
  const mat = new T.MeshBasicMaterial({ vertexColors: true });
  const lights = new T.MeshBasicMaterial({ vertexColors: true });
  const yer = {};
  const yerMat = (key, rang) => (yer[key] = { m: new T.MeshBasicMaterial({ vertexColors: true, color: rang }), rang: new T.Color(rang) });
  yerMat('ot', '#a9c088'); yerMat('plitka', '#d8c8ae'); yerMat('asfalt', '#7f8286');
  const otT = kechTex('textures/ground/grass_color.webp');
  otT.colorSpace = T.SRGBColorSpace;
  otT.wrapS = otT.wrapT = T.RepeatWrapping;
  otT.anisotropy = 4;
  yer.ot.m.map = otT;
  yer.ot.rang.set('#e6f2c4').multiplyScalar(1.7);
  for (const [key, nom, rang, k] of [['plitka', 'a5/plitka', '#e6d8c2', 2.1], ['asfalt', 'a5/asfalt', '#b9bcc2', 1.7]])
    loadPbr(nom, quality).then((s) => { yer[key].m.map = s.map; yer[key].rang.set(rang).multiplyScalar(k); yer[key].m.needsUpdate = true; }).catch(() => {});
  for (const [key, g] of yard.tayyor()) {
    if (key === 'tosh') pishir(g);
    root.add(new T.Mesh(g, key === 'nur' ? lights : yer[key]?.m || mat));
  }

  // ---------------- chinorlar
  const tree = new Yigma();
  tree.truba('t', [v(0, 0, 0), v(0.11, 1.7, 0.15), v(0, 3, 0), v(0.16, 5, 0.1)], 0.165, '#a39680', 6, 7);
  for (let i = 0; i < 12; i++) tree.shar('t', [Math.sin(i * 2.1) * 0.1 + 0.05, 0.5 + i * 0.3, Math.cos(i * 2.1) * 0.1 + 0.07], 0.09, i % 2 ? '#c9bfa8' : '#867a66', 5, 4);
  const barg = boy ? 135 : 100;
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, r = i > 9 ? 0.4 : 1.25 + random() * 0.95;
    const x = Math.sin(a) * r, z = Math.cos(a) * r, h = 3.9 + i * 0.26;
    tree.truba('t', [v(0, h * 0.5, 0), v(x * 0.7, h * 0.8, z * 0.7), v(x, h, z)], 0.055, '#8f8169', 4, 5);
    for (let j = 0; j < barg; j++) {
      // shar bo'ylab: barglar to'da chetida zich, ichki va pastkilari soyada
      const u = random() * 6.283, q = Math.acos(1 - 2 * random()), d = 1.45 * Math.cbrt(0.25 + 0.75 * random());
      const o = v(Math.sin(q) * Math.sin(u), Math.cos(q), Math.sin(q) * Math.cos(u));
      const g = new T.PlaneGeometry(0.5 + random() * 0.3, 0.42 + random() * 0.24);
      g.rotateX(0.3 + random() * 2.1).rotateY(u + random()).translate(x + o.x * d, h + 0.55 + o.y * d * 0.78, z + o.z * d);
      const nur = Math.max(0, o.dot(QUYOSH)) * (d / 1.45);
      const k = 0.1 + 0.25 * nur + 0.045 * Math.max(0, o.y) + random() * 0.05 + (h - 3.9) * 0.012;
      tree.qosh('t', g, new T.Color().setHSL(0.225 + random() * 0.05 - nur * 0.025, 0.42 + random() * 0.16, k));
    }
  }
  const leaves = document.createElement('canvas');
  leaves.width = leaves.height = 128;
  const paint = leaves.getContext('2d');
  paint.fillStyle = '#fff';
  for (let i = 0; i < 30; i++) {
    const x = random() * 100 + 14, y = random() * 100 + 14, a = random() * 6.283;
    paint.beginPath();
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 6 : 14, t = a + (k * Math.PI) / 5; paint.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); } // besh qirrali chinor bargi
    paint.fill();
  }
  const leafMat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, map: new T.CanvasTexture(leaves), alphaTest: 0.36 });
  leafMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', 'if(vColor.g>vColor.r*1.12 && diffuseColor.a<.36)discard;\n diffuseColor.a=1.;');
  };
  const treeGeo = tree.tayyor().get('t');
  const joylar = [];
  for (let i = 0; i < 48; i++) {
    const x = [22.4, 50.4, 70.6, 56.9][i % 4] + (i % 4 === 3 ? -2.7 : random() * 0.8);
    const z = Math.floor(i / 4) * 9.4 - 56 + random() * 2.4 + (i % 4) * 2;
    if (i % 4 === 1 && z > -22 && z < 30) continue; // to'xtash joyi
    if (i % 4 === 0 && z > -13 && z < 9) continue; // balkon ro'parasi ochiq
    joylar.push([x, z, 0.72 + random() * 0.4]);
  }
  for (const q of [[30, -19.6, 0.85], [43.6, -19.4, 0.8], [29.8, 14.6, 0.8], [43.4, 15.4, 0.9], [30.4, 34.5, 1], [42, 35, 0.9], [36, -29.6, 0.95], [31, -40, 1], [42, -41, 1.05], [36, 44, 1]]) joylar.push(q);
  const trees = new T.InstancedMesh(treeGeo, leafMat, joylar.length);
  const pose = new T.Object3D();
  joylar.forEach(([x, z, k], i) => {
    pose.position.set(x, -0.05, z);
    pose.rotation.y = i * 2.17;
    pose.scale.set(k, k * (0.94 + (i % 3) * 0.07), k);
    pose.updateMatrix();
    trees.setMatrixAt(i, pose.matrix);
    trees.setColorAt(i, new T.Color().setHSL(0.18 + (i % 5) * 0.025, 0.25, 0.9));
    soyalar.push([x + 0.9 * k, z - 0.9 * k, 3.3 * k]);
  });
  trees.frustumCulled = false;
  root.add(trees);
  pose.rotation.set(0, 0, 0);

  // ---------------- soyalar (kunduz) va fonar yorug'i (tun): yassi yumshoq dog'lar
  soyalar.push([tx + 0.6, tz - 0.6, 3], [kx + 0.3, kz - 0.3, 1.7], [ax + 0.4, az - 0.4, 2]);
  const yassi = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const dog = (list, m, y) => {
    const o = new T.InstancedMesh(yassi, m, list.length);
    list.forEach(([x, z, r], i) => { pose.position.set(x, y + (i % 7) * 0.002, z); pose.scale.set(r, 1, r); pose.updateMatrix(); o.setMatrixAt(i, pose.matrix); });
    o.frustumCulled = false;
    o.renderOrder = 1;
    root.add(o);
    return o;
  };
  const soyaMat = new T.MeshBasicMaterial({ map: dogTex(0.62), color: '#0c1410', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const nurMat = new T.MeshBasicMaterial({ map: dogTex(0.9), color: '#ffb765', transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, fog: false });
  dog(soyalar, soyaMat, 0.075);
  const nurDog = dog(nurlar, nurMat, 0.1);

  // ---------------- mashinalar va odamlar
  const car = new Yigma();
  const kuzov = (pts, w, c) => { // yon ko'rinishdan siqib chiqarilgan kuzov
    const s = new T.Shape(pts.map(([a, b]) => new T.Vector2(a, b)));
    car.qosh('car', new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 4 }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), c);
  };
  kuzov([[-2.1, 0.32], [2.08, 0.32], [2.14, 0.62], [1.95, 0.8], [0.95, 0.9], [-1.55, 0.92], [-2.12, 0.86]], 1.62, '#ffffff');
  kuzov([[-1.6, 0.9], [0.98, 0.88], [0.32, 1.36], [-0.95, 1.38]], 1.36, '#36444d');
  kuzov([[-0.98, 1.36], [0.34, 1.34], [0.24, 1.42], [-0.86, 1.44]], 1.26, '#ffffff');
  for (const s of [-1, 1]) {
    for (const z of [-1.32, 1.34]) { car.qosh('car', new T.CylinderGeometry(0.33, 0.33, 0.2, 14).rotateZ(Math.PI / 2).translate(s * 0.8, 0.33, z), '#1f2123'); car.qosh('car', new T.CylinderGeometry(0.19, 0.19, 0.215, 10).rotateZ(Math.PI / 2).translate(s * 0.8, 0.33, z), '#a9adb1'); }
    for (const end of [-1, 1]) car.quti('lamp', [s * 0.58, 0.68, 2.15 * end], [0.42, 0.15, 0.08], end > 0 ? '#fff7ca' : '#ff3838');
  }
  const batch = (g, m, n) => { const mesh = new T.InstancedMesh(g, m, n); mesh.frustumCulled = false; root.add(mesh); return mesh; };
  const cars = [...car.tayyor()].map(([key, g]) => batch(key === 'lamp' ? g : pishir(g, 0.55), key === 'lamp' ? lights : mat, 14));
  const walker = new Yigma();
  walker.qosh('w', new T.SphereGeometry(0.115, 8, 6).scale(1, 1.15, 1).translate(0, 1.6, 0), '#c59a7c');
  walker.qosh('w', new T.SphereGeometry(0.125, 8, 6).scale(1, 0.8, 1.05).translate(0, 1.67, -0.02), '#3a2a20');
  walker.qosh('w', new T.CapsuleGeometry(0.17, 0.36, 4, 8).scale(1.12, 1, 0.75).translate(0, 1.17, 0), '#ffffff');
  for (const s of [-1, 1]) {
    walker.qosh('w', new T.CapsuleGeometry(0.052, 0.5, 3, 6).rotateX(s * 0.22).translate(s * 0.235, 1.12, -s * 0.06), '#ffffff');
    walker.qosh('w', new T.CapsuleGeometry(0.075, 0.66, 3, 6).rotateX(-s * 0.2).translate(s * 0.09, 0.45, s * 0.03), '#39465c');
  }
  const people = batch(pishir(walker.tayyor().get('w'), 0.6), mat, 12);
  for (let i = 0; i < 14; i++) cars[0].setColorAt(i, new T.Color(['#f4f4f2', '#3f5f8c', '#cfcfcb', '#9c3a3f', '#6f7b80', '#e8e2d2'][i % 6]));
  for (let i = 0; i < 12; i++) people.setColorAt(i, new T.Color(['#e8dcc8', '#7c93b8', '#c9727c', '#8fae8a', '#efe7dd', '#5f6a80'][i % 6]));

  let previous = -1;
  const KUN = new T.Color(0.86, 0.85, 0.8), TUN = new T.Color(0.13, 0.155, 0.22), rang = new T.Color();
  return (s) => {
    const t = performance.now() * 0.001;
    if (t - previous < 1 / 24) return;
    previous = t;
    const { night } = s, shom = Math.min(1, s.dusk) * (1 - night);
    // shomda quyosh rangi tushadi, tunda oy nuri: pastki qism qop-qora bo'lib qolmaydi
    rang.lerpColors(KUN, TUN, night).lerp(s.sunColor, 0.22 * shom).multiplyScalar(1 - 0.3 * shom);
    mat.color.copy(rang);
    leafMat.color.copy(rang).multiplyScalar(1.25);
    for (const y of Object.values(yer)) y.m.color.copy(rang).multiply(y.rang);
    lights.color.setScalar(0.85 + Math.max(night, shom * 0.6) * 1.9);
    soyaMat.opacity = 0.75 * (1 - 0.65 * night);
    nurMat.opacity = Math.max(night, shom * 0.5) * 0.42;
    nurDog.visible = nurMat.opacity > 0.01;
    pose.scale.setScalar(1);
    pose.rotation.set(0, 0, 0);
    for (let i = 0; i < 14; i++) {
      const y = i % 2 ? 1 : -1;
      pose.position.set(i < 8 ? 60 + y * 2.5 : 51, -0.05, i < 8 ? y * (((i * 19 + t * 9) % 170) - 85) : -17 + (i - 8) * 6 + (i > 11 ? 6 : 0));
      pose.rotation.y = i < 8 ? (y > 0 ? 0 : Math.PI) : Math.PI / 2;
      pose.updateMatrix();
      for (const mesh of cars) mesh.setMatrixAt(i, pose.matrix);
    }
    for (let i = 0; i < 12; i++) {
      const dir = i % 2 ? -1 : 1;
      pose.position.set([47.2, 67.4, 25.4][i % 3] + (i % 2 ? 0.5 : -0.4), 0.02 + 0.03 * Math.abs(Math.sin(t * 5 + i)), dir * (((i * 11 + t * 1.24) % 96) - 48));
      pose.rotation.y = dir > 0 ? 0 : Math.PI;
      pose.updateMatrix();
      people.setMatrixAt(i, pose.matrix);
    }
    for (const mesh of [...cars, people]) mesh.instanceMatrix.needsUpdate = true;
  };
}
