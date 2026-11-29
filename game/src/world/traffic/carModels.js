import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Vaqtinchalik mashina modellari (protsedural): sedan va miniven (Damas uslubida).
// 2-bosqichda haqiqiy o'zbek mashinalari (Nexia, Cobalt, Gentra, Malibu, Damas...) bilan almashadi.
// Hamma mashinalar +Z ga qaragan, markazi g'ildiraklar orasida, y=0 — yer.

function extrudeSide(points, width) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 2 });
  // Shape XY tekisligida (x = uzunlik): uni Z bo'ylab uzunlikka buramiz
  g.rotateY(-Math.PI / 2);
  g.translate(width / 2, 0, 0);
  return g;
}

export function makeCarModels() {
  // [uzunlik bo'ylab z, balandlik y] — yon profil
  const sedanBody = extrudeSide([[-2.2, 0.32], [-2.24, 0.8], [-2.0, 0.92], [-1.25, 0.96], [-0.82, 1.38], [0.48, 1.42], [1.1, 0.96], [2.05, 0.84], [2.22, 0.6], [2.18, 0.32]], 1.7);
  const sedanGlass = extrudeSide([[-1.16, 0.96], [-0.8, 1.34], [0.45, 1.37], [1.02, 0.96]], 1.76);
  const vanBody = extrudeSide([[-1.75, 0.32], [-1.78, 1.82], [1.2, 1.86], [1.62, 1.1], [1.72, 0.85], [1.7, 0.32]], 1.6);
  const vanGlass = extrudeSide([[1.22, 1.78], [1.58, 1.12], [1.62, 1.1], [1.25, 1.1], [0.2, 1.12], [0.2, 1.7]], 1.66);

  const wheel = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
  wheel.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10);
  rim.rotateZ(Math.PI / 2);

  // Faralar (old) va stop chiroqlar (orqa): yupqa quadlar
  const quad = (x, y, z, w, h, back) => {
    const g = new THREE.PlaneGeometry(w, h);
    if (back) g.rotateY(Math.PI);
    g.translate(x, y, z);
    return g;
  };
  const front = (len, y) => mergeGeometries([quad(-0.58, y, len / 2 + 0.02, 0.34, 0.12), quad(0.58, y, len / 2 + 0.02, 0.34, 0.12)]);
  const rear = (len, y) => mergeGeometries([quad(-0.6, y, -len / 2 - 0.02, 0.36, 0.14, true), quad(0.6, y, -len / 2 - 0.02, 0.36, 0.14, true)]);

  return {
    variants: [
      { name: 'sedan', body: sedanBody, glass: sedanGlass, len: 4.45, front: front(4.45, 0.72), rear: rear(4.4, 0.76), wheelZ: 1.36, weight: 0.78 },
      { name: 'van', body: vanBody, glass: vanGlass, len: 3.5, front: front(3.45, 0.8), rear: rear(3.5, 0.95), wheelZ: 1.05, weight: 0.22 },
    ],
    wheel,
    rim,
  };
}

// Toshkent ko'chalari: ko'pchilik mashinalar oq, keyin kumush/qora, kam rangli
export const CAR_COLORS = [
  ['#f2f2ee', 0.46],
  ['#c9ccd0', 0.14],
  ['#1b1d21', 0.12],
  ['#7b8088', 0.08],
  ['#1f3d6b', 0.06],
  ['#7a1c1c', 0.05],
  ['#e8c547', 0.05], // taksi
  ['#2f5a43', 0.04],
];

export function pickWeighted(list, r) {
  let acc = 0;
  for (const [v, w] of list) {
    acc += w;
    if (r <= acc) return v;
  }
  return list[list.length - 1][0];
}
