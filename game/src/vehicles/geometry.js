import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPECS } from './specs.js';

// Mashina geometriyalari (protsedural). Har model uchun 4 bo'lak, har biri o'z BatchedMesh'iga tushadi:
//   body  — kuzov + ichki qism; vertex rangi: 1 = bo'yoq (instansiya rangi bilan ko'paytiriladi),
//           to'q = plastmassa/rezina/ichki qism (bo'yoqdan qat'i nazar to'q qoladi)
//   glass — oynalar (yarim shaffof: ichida o'rindiqlar va odamlar ko'rinadi)
//   front — faralar, rear — stop chiroqlar, sign — taksi/avtobus yozuvi (instansiya rangi = yorqinlik)
// Hamma geometriya indekssiz, bir xil atributlar bilan (BatchedMesh talabi).

const PAINT = 1;
const TRIM = 0.07; // qora plastmassa
const INNER = 0.13; // salon
const CHROME = 0.55;

function finish(geo, shade = null) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  if (shade !== null) {
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3).fill(shade);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  return g;
}

/** Yon profil [[z, y], ...] ni x0 markazda `width` qalinlikda cho'zish */
function extrude(points, width, x0 = 0, bevel = 0.04) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const d = Math.max(0.01, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 4 });
  // shape XY (x = uzunlik) → z bo'ylab uzunlik
  g.rotateY(-Math.PI / 2);
  g.translate(x0 + d / 2, 0, 0);
  return g;
}

const boxAt = (cx, cy, cz, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(cx, cy, cz);

/** Profilning pastki qismi: g'ildirak o'rinlari (arka) bilan, orqadan oldinga */
function bottomWithArches(s, zRear, zFront) {
  const pts = [[zRear, s.clear]];
  const R = s.r + 0.06;
  for (const zc of [...s.wheelZ].sort((a, b) => a - b)) {
    pts.push([zc - R, s.clear]);
    for (let k = 1; k < 8; k++) {
      const a = Math.PI - (k / 8) * Math.PI;
      pts.push([zc + Math.cos(a) * R, s.r + Math.sin(a) * R]);
    }
    pts.push([zc + R, s.clear]);
  }
  pts.push([zFront, s.clear]);
  return pts;
}

/** Tepasining shakli (oldidan orqaga) va oyna ("greenhouse") chegaralari */
function shapeFor(s) {
  const L = s.len / 2;
  const H = s.h;
  const b = s.belt;
  switch (s.kind) {
    case 'van': {
      const zf0 = L - 0.16;
      return {
        top: [[L, s.clear + 0.1], [L + 0.02, b - 0.25], [zf0, b], [zf0 - 0.36, H - 0.05], [zf0 - 0.5, H], [-L + 0.05, H], [-L, H - 0.06], [-L, s.clear + 0.1]],
        glass: { zr0: -L + 0.04, zr1: -L + 0.06, zf0: zf0 - 0.02, zf1: zf0 - 0.42, top: H - 0.1 },
        bPillars: [zf0 - 0.95, -0.35],
      };
    }
    case 'hatch': {
      const zf0 = L - s.hood;
      const zr0 = -L + 0.12;
      return {
        top: [[L, s.clear + 0.12], [L - 0.04, b - 0.16], [zf0, b], [-L + 0.08, b + 0.02], [-L, b - 0.1], [-L - 0.02, s.clear + 0.12]],
        glass: { zr0, zr1: zr0 + 0.22, zf0, zf1: zf0 - 0.78, top: H - 0.04 },
        bPillars: [zf0 - 1.25],
      };
    }
    default: {
      // sedan turlari
      const ws = s.kind === 'sedanBoxy' ? 0.55 : s.kind === 'sedanSleek' ? 0.92 : 0.75;
      const rw = s.kind === 'sedanBoxy' ? 0.45 : s.kind === 'sedanSleek' ? 0.85 : 0.62;
      const zf0 = L - s.hood;
      const zr0 = -L + s.trunk;
      const trunkY = b + (s.kind === 'sedanSleek' ? 0.06 : 0.02);
      return {
        top: [[L, s.clear + 0.14], [L - 0.03, b - 0.18], [L - 0.2, b - 0.05], [zf0, b], [zr0, trunkY], [-L + 0.08, trunkY - 0.02], [-L, b - 0.14], [-L - 0.02, s.clear + 0.14]],
        glass: { zr0, zr1: zr0 + rw, zf0, zf1: zf0 - ws, top: H - 0.04 },
        bPillars: [(zf0 - ws + zr0 + rw) / 2 + 0.05],
      };
    }
  }
}

/** Parallelogramm tasma (ustun): (z0,y0)→(z1,y1), x da qalinligi t */
function strip(z0, y0, z1, y1, x, t = 0.06, wdt = 0.08) {
  const dz = z1 - z0;
  const dy = y1 - y0;
  const l = Math.hypot(dz, dy);
  const nz = (-dy / l) * (wdt / 2);
  const ny = (dz / l) * (wdt / 2);
  return extrude([[z0 - nz, y0 - ny], [z1 - nz, y1 - ny], [z1 + nz, y1 + ny], [z0 + nz, y0 + ny]], t, x, 0);
}

function carParts(s) {
  const L = s.len / 2;
  const W = s.w;
  const sh = shapeFor(s);
  const body = [];
  const glass = [];
  const paint = (g) => body.push(finish(g, PAINT));
  const trim = (g, c = TRIM) => body.push(finish(g, c));

  // ---------------- kuzov (pastki qism)
  const prof = [...bottomWithArches(s, -L + 0.06, L - 0.06), ...sh.top];
  paint(extrude(prof, W));
  // ---------------- oynalar va tom
  const gl = sh.glass;
  const gw = W - 0.16;
  glass.push(finish(extrude([[gl.zr0, s.belt], [gl.zr1, gl.top], [gl.zf1, gl.top], [gl.zf0, s.belt]], gw, 0, 0.02)));
  paint(extrude([[gl.zr1 - 0.04, gl.top - 0.02], [gl.zr1, gl.top + 0.05], [gl.zf1, gl.top + 0.05], [gl.zf1 + 0.04, gl.top - 0.02]], W - 0.2, 0, 0.02));
  // ustunlar (A, C — bo'yoq; B — qora)
  for (const sx of [-1, 1]) {
    const x = sx * (gw / 2 - 0.01);
    paint(strip(gl.zf0, s.belt, gl.zf1, gl.top + 0.02, x, 0.05, 0.09));
    paint(strip(gl.zr0, s.belt, gl.zr1, gl.top + 0.02, x, 0.05, 0.11));
    for (const zb of sh.bPillars) trim(boxAt(x, (s.belt + gl.top) / 2, zb, 0.05, gl.top - s.belt, 0.09));
    // oyna ramkasi pastda (qora tasma)
    trim(boxAt(x, s.belt + 0.015, (gl.zf0 + gl.zr0) / 2, 0.05, 0.03, gl.zf0 - gl.zr0));
    // ko'zgu
    paint(boxAt(sx * (W / 2 + 0.05), s.belt + 0.06, gl.zf0 - 0.12, 0.12, 0.09, 0.14));
    // eshik tutqichlari va ostona
    trim(boxAt(sx * (W / 2 - 0.02), s.clear + 0.06, 0, 0.05, 0.1, s.len * 0.5));
  }
  // ---------------- bamperlar, panjara
  const bumperShade = s.kind === 'sedanBoxy' || s.kind === 'van' ? TRIM : PAINT;
  trim(boxAt(0, s.clear + 0.14, L + 0.02, W * 0.96, 0.18, 0.1), bumperShade);
  trim(boxAt(0, s.clear + 0.14, -L - 0.02, W * 0.96, 0.18, 0.1), bumperShade);
  trim(boxAt(0, s.clear + 0.04, L + 0.03, W * 0.7, 0.07, 0.08)); // pastki lab
  trim(boxAt(0, s.kind === 'van' ? 0.72 : s.belt - 0.24, L + 0.025, W * 0.42, 0.12, 0.04));
  trim(boxAt(0, s.clear + 0.3, -L - 0.03, 0.5, 0.13, 0.03), CHROME); // raqam joyi
  trim(boxAt(0, s.clear + 0.3, L + 0.075, 0.5, 0.12, 0.02), CHROME);
  // ---------------- salon: o'rindiqlar, panel, rul
  const [d, p] = s.seats;
  for (const seat of [d, p]) {
    trim(boxAt(seat.x, s.floor + seat.y - 0.05, seat.z, 0.48, 0.12, 0.5), INNER);
    trim(boxAt(seat.x, s.floor + seat.y + 0.32, seat.z - 0.24, 0.46, 0.62, 0.1), INNER);
  }
  if (s.kind !== 'van') trim(boxAt(0, s.floor + d.y - 0.02, d.z - 0.85, W - 0.3, 0.14, 0.5), INNER); // orqa o'rindiq
  trim(boxAt(0, s.belt - 0.04, gl.zf0 - 0.18, W - 0.26, 0.16, 0.34), INNER);
  const wheel = new THREE.TorusGeometry(0.17, 0.025, 5, 12);
  wheel.rotateX(-0.35);
  trim(wheel.translate(d.x, s.belt + 0.04, d.z + 0.45), 0.05);

  // ---------------- chiroqlar
  const fy = s.kind === 'van' ? 0.82 : s.belt - 0.13;
  const ry = s.kind === 'van' ? 0.9 : s.belt - 0.1;
  const lw = s.kind === 'sedanSleek' ? 0.42 : 0.32;
  const front = mergeGeometries([0, 1].map((k) => finish(new THREE.PlaneGeometry(lw, 0.12).translate((k ? 1 : -1) * (W / 2 - 0.26), fy, L + 0.012))));
  const rear = mergeGeometries([0, 1].map((k) => finish(new THREE.PlaneGeometry(0.34, 0.13).rotateY(Math.PI).translate((k ? 1 : -1) * (W / 2 - 0.24), ry, -L - 0.012))));

  // ---------------- taksi: shashka tasmasi va tomdagi belgi
  let sign = null;
  if (s.taxi) {
    const q = 0.09;
    for (const sx of [-1, 1]) {
      for (let z = gl.zr0 + 0.05, i = 0; z < gl.zf0 - 0.05; z += q, i++) {
        for (let row = 0; row < 2; row++) {
          if ((i + row) % 2) continue;
          const pl = new THREE.PlaneGeometry(q, q).rotateY((sx * Math.PI) / 2).translate(sx * (W / 2 + 0.006), s.belt - 0.12 - row * q, z + q / 2);
          trim(pl, 0.02);
        }
      }
    }
    sign = finish(boxAt(0, gl.top + 0.13, (gl.zf1 + gl.zr1) / 2, 0.55, 0.15, 0.22));
  }
  return { body: mergeGeometries(body), glass: mergeGeometries(glass), front, rear, sign };
}

function busParts(s) {
  const L = s.len / 2;
  const W = s.w;
  const body = [];
  const paint = (g) => body.push(finish(g, PAINT));
  const trim = (g, c = TRIM) => body.push(finish(g, c));
  const prof = [...bottomWithArches(s, -L + 0.05, L - 0.05), [L, s.clear + 0.1], [L + 0.04, s.belt - 0.3], [L - 0.06, s.h - 0.25], [L - 0.3, s.h], [-L + 0.2, s.h], [-L, s.h - 0.15], [-L, s.clear + 0.1]];
  paint(extrude(prof, W, 0, 0.08));
  const wTop = s.h - 0.42;
  const glass = finish(extrude([[-L + 0.35, s.belt], [-L + 0.35, wTop], [L - 0.12, wTop], [L + 0.03, s.belt - 0.35], [L - 0.2, s.belt - 0.35], [L - 0.2, s.belt]], W + 0.02, 0, 0));
  // deraza ustunlari
  for (const sx of [-1, 1]) {
    for (let z = -L + 0.35; z < L - 0.5; z += 1.3) trim(boxAt(sx * (W / 2 + 0.02), (s.belt + wTop) / 2, z, 0.03, wTop - s.belt, 0.1), 0.1);
    trim(boxAt(sx * (W / 2 + 0.01), s.belt - 0.12, 0, 0.03, 0.12, s.len - 0.4), 0.35); // yon tasma
  }
  // o'ng tomondagi eshiklar (yo'lovchi tomoni: -X)
  for (const z of [L - 1.1, -0.6]) trim(boxAt(-W / 2 - 0.02, (s.clear + wTop) / 2 + 0.05, z, 0.03, wTop - s.clear - 0.1, 1.1), 0.12);
  trim(boxAt(0, s.clear + 0.14, L + 0.04, W * 0.96, 0.22, 0.1));
  trim(boxAt(0, s.clear + 0.14, -L - 0.04, W * 0.96, 0.22, 0.1));
  // salon (deraza orqali ko'rinadi)
  for (let z = -L + 1; z < L - 2; z += 0.9) for (const x of [-0.65, 0.65]) trim(boxAt(x, s.floor + 0.45, z, 0.85, 0.5, 0.45), INNER);
  const front = mergeGeometries([-1, 1].map((k) => finish(new THREE.PlaneGeometry(0.34, 0.16).translate(k * (W / 2 - 0.3), 0.72, L + 0.06))));
  const rear = mergeGeometries([-1, 1].map((k) => finish(new THREE.PlaneGeometry(0.22, 0.4).rotateY(Math.PI).translate(k * (W / 2 - 0.2), 1.0, -L - 0.012))));
  // marshrut tablosi (oldida)
  const sign = finish(new THREE.PlaneGeometry(1.5, 0.24).translate(0, s.h - 0.31, L - 0.08));
  return { body: mergeGeometries(body), glass, front, rear, sign };
}

function truckParts(s) {
  const L = s.len / 2;
  const W = s.w;
  const body = [];
  const paint = (g) => body.push(finish(g, PAINT));
  const trim = (g, c = TRIM) => body.push(finish(g, c));
  const cab0 = L - 1.7;
  // kabina
  const cab = [[cab0, s.clear + 0.2], [L - 0.05, s.clear + 0.2], [L + 0.02, s.belt - 0.35], [L - 0.05, s.h - 0.75], [L - 0.35, s.h - 0.55], [cab0, s.h - 0.55]];
  paint(extrude(cab, W, 0, 0.06));
  const glass = finish(extrude([[cab0 + 0.6, s.belt], [cab0 + 0.6, s.h - 0.7], [L - 0.38, s.h - 0.64], [L - 0.05, s.h - 0.82], [L + 0.035, s.belt - 0.05]], W - 0.04, 0, 0.02));
  // yuk qutisi (fazo: kabina ortidan)
  const boxL = cab0 - 0.12 - (-L);
  paint(boxAt(0, (s.floor + s.h) / 2 + 0.05, -L + boxL / 2, W + 0.06, s.h - s.floor, boxL));
  trim(boxAt(0, s.floor - 0.1, -L + boxL / 2, W - 0.4, 0.2, boxL), 0.06); // rama
  trim(boxAt(0, s.floor - 0.03, -L - 0.02, W, 0.06, 0.06), 0.2);
  for (const sx of [-1, 1]) {
    trim(boxAt(sx * (W / 2 + 0.035), s.floor + 0.4, -L + boxL / 2, 0.01, 0.12, boxL - 0.2), 0.35); // yon tasma
    trim(boxAt(sx * (W / 2 + 0.06), s.belt + 0.05, L - 0.3, 0.06, 0.32, 0.12), 0.1); // ko'zgu
  }
  trim(boxAt(0, s.clear + 0.15, L + 0.03, W * 0.98, 0.22, 0.1));
  trim(boxAt(0, s.belt - 0.15, L + 0.025, W * 0.6, 0.2, 0.04), 0.12);
  for (const seat of s.seats) {
    trim(boxAt(seat.x, s.floor + seat.y - 0.05, seat.z, 0.5, 0.12, 0.5), INNER);
    trim(boxAt(seat.x, s.floor + seat.y + 0.32, seat.z - 0.26, 0.48, 0.62, 0.1), INNER);
  }
  const front = mergeGeometries([-1, 1].map((k) => finish(new THREE.PlaneGeometry(0.3, 0.16).translate(k * (W / 2 - 0.28), s.clear + 0.45, L + 0.09))));
  const rear = mergeGeometries([-1, 1].map((k) => finish(new THREE.PlaneGeometry(0.22, 0.14).rotateY(Math.PI).translate(k * (W / 2 - 0.2), s.floor - 0.12, -L - 0.06))));
  return { body: mergeGeometries(body), glass, front, rear, sign: null };
}

const cache = new Map();
/** Model uchun geometriyalar (keshlanadi) */
export function partsFor(model) {
  if (!cache.has(model)) {
    const s = SPECS[model];
    cache.set(model, s.kind === 'bus' ? busParts(s) : s.kind === 'truck' ? truckParts(s) : carParts(s));
  }
  return cache.get(model);
}

/** G'ildirak: radius 1, o'q X bo'ylab (instansiyada (1, r, r) masshtab) */
export function wheelGeometries() {
  // shina: yumaloq yelkali kesim, X o'qi atrofida
  const kesim = [[0.5, 0.075], [0.66, 0.1], [0.84, 0.112], [0.95, 0.104], [0.99, 0.085], [1, 0.05], [1, -0.05], [0.99, -0.085], [0.95, -0.104], [0.84, -0.112], [0.66, -0.1], [0.5, -0.075]];
  const tire = new THREE.LatheGeometry(kesim.map(([r, x]) => new THREE.Vector2(r, x)), 28);
  tire.rotateZ(-Math.PI / 2);
  // disk: ikki tomoni ham (o'ng va chap g'ildirak uchun), markazi biroz ichkarida; UV atlasdagi 256 px doira
  const pos = [];
  const uv = [];
  const idx = [];
  const N = 28;
  const halqa = [[0, 0.104], [0.22, 0.106], [0.5, 0.098], [0.86, 0.106], [0.97, 0.12], [1, 0.108]];
  for (const s of [1, -1]) {
    const b0 = pos.length / 3;
    for (const [r, x] of halqa)
      for (let k = 0; k <= N; k++) {
        const a = (k / N) * Math.PI * 2;
        const [c, d] = [Math.cos(a) * r, Math.sin(a) * r];
        pos.push(s * x, d, c);
        uv.push((138 + c * 124 * -s) / 4080, (1360 - 132 - d * 124) / 2720);
      }
    for (let i = 0; i < halqa.length - 1; i++)
      for (let k = 0; k < N; k++) {
        const a = b0 + i * (N + 1) + k;
        const b = a + N + 1;
        idx.push(...(s > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]));
      }
  }
  const rim = new THREE.BufferGeometry();
  rim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rim.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  rim.setIndex(idx);
  rim.computeVertexNormals();
  return { tire, rim };
}
