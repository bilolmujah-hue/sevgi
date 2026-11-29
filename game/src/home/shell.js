import * as THREE from 'three';
import { instance } from './assets.js';

// Kvartira (5-qavat, 18-xonadon) — qo'zg'almas qismi: xonalar, devorlar, derazalar, balkon,
// oshxona (shkaflar, plita, muzlatgich), yotoqxona (karavot, shkaf, ko'zgu), hammom (dush).
// Ko'chiriladigan mebel (divan, stol, gilam, TV...) — furniture.js (bezash rejimi).
//
// Lokal koordinatalar (podyezd interyeri ichida), pol balandligi ay = 12 m:
//   dahliz  x 6..9,   z -5..-1      hammom   x 6..9,  z -1..2
//   mehmonxona x 9..18, z -5..2     balkon   x 18..19.8, z -4.6..1.6 (g'arbga qaragan)
//   yotoqxona x 6..11, z -11..-5    oshxona  x 11..18, z -11..-5

export const ROOMS = {
  hall: [6, 9, -5, -1],
  bath: [6, 9, -1, 2],
  living: [9, 18, -5, 2],
  bed: [6, 11, -11, -5],
  kitchen: [11, 18, -11, -5],
  balcony: [18, 19.8, -4.6, 1.6],
};
export const H = 3.0;

export function roomAt(x, z) {
  for (const [k, [x0, x1, z0, z1]] of Object.entries(ROOMS)) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return k;
  return null;
}

/** Ichki devor qoplamasi (podyezd devori bilan bir tekislikda turmasin: z-fighting bo'lmaydi) */
function lining(b, mat, x, ay, z0, z1, holes = []) {
  let cur = z0;
  for (const [a, w, h] of holes) {
    if (a - w / 2 > cur) b.box(mat, x, ay, (cur + a - w / 2) / 2, 0.02, H, a - w / 2 - cur, { uv: 2.5 });
    b.box(mat, x, ay + h, a, 0.02, H - h, w, { uv: 2.5 });
    cur = a + w / 2;
  }
  if (z1 > cur) b.box(mat, x, ay, (cur + z1) / 2, 0.02, H, z1 - cur, { uv: 2.5 });
}

function frame(b, m, x, y, z, w, h, alongZ) {
  const t = 0.07;
  const d = 0.16;
  if (alongZ) {
    b.box(m.cabinetWhite, x, y - t, z, d, t, w + t * 2);
    b.box(m.cabinetWhite, x, y + h, z, d, t, w + t * 2);
    b.box(m.cabinetWhite, x, y, z - w / 2 - t / 2, d, h, t);
    b.box(m.cabinetWhite, x, y, z + w / 2 + t / 2, d, h, t);
  } else {
    b.box(m.cabinetWhite, x, y - t, z, w + t * 2, t, d);
    b.box(m.cabinetWhite, x, y + h, z, w + t * 2, t, d);
    b.box(m.cabinetWhite, x - w / 2 - t / 2, y, z, t, h, d);
    b.box(m.cabinetWhite, x + w / 2 + t / 2, y, z, t, h, d);
  }
}

function glassPane(group, m, x, y, z, w, h, alongZ) {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m.glass);
  g.position.set(x, y + h / 2, z);
  if (alongZ) g.rotation.y = Math.PI / 2;
  g.renderOrder = 2;
  group.add(g);
  // o'rta ramka
  return g;
}

/**
 * Qaytaradi: anchors — xususiyatlar uchun nuqtalar va harakatlanuvchi qismlar (muzlatgich eshigi,
 * shkaf eshiklari, plita, dush), fixedSeats — karavot va ovqat stoli stullari.
 */
export function buildShell(scene, b, m, ay) {
  const R = { y0: ay, h: H };
  const group = new THREE.Group();
  scene.add(group);

  // ---------------- xonalar
  // dahliz: g'arbiy devor podyezd devori bilan bir joyda (skip), ichkaridan qoplama
  b.room(6, 9, -5, -1, { ...R, floor: m.parquet, wall: m.wall, skip: ['w', 'e'], holes: [{ side: 's', at: 1.5, w: 0.9, h: 2.15 }, { side: 'n', at: 1.5, w: 0.8, h: 2.15 }], floorUV: 1.6 });
  lining(b, m.wall, 6.07, ay, -5, -1, [[-3, 1.0, 2.15]]);
  // dahliz ↔ mehmonxona: keng ochiq o'tish (x = 9)
  b.box(m.wall, 9, ay, -4.6, 0.12, H, 0.8, { solid: true, uv: 2.5 });
  b.box(m.wall, 9, ay, -1.4, 0.12, H, 0.8, { solid: true, uv: 2.5 });
  b.box(m.wall, 9, ay + 2.4, -3, 0.12, H - 2.4, 2.4, { solid: true, uv: 2.5 });
  // hammom
  b.room(6, 9, -1, 2, { ...R, floor: m.tile, wall: m.wall, skip: ['s', 'w'], floorUV: 0.6 });
  b.box(m.tile, 8.93, ay, 0.5, 0.02, H, 2.9, { uv: 0.6 }); // ichki kafel qoplamasi
  b.box(m.tile, 7.5, ay, 1.93, 2.9, H, 0.02, { uv: 0.6 });
  b.box(m.tile, 6, ay, 1, 0.12, H, 2, { solid: true, uv: 0.6 });
  lining(b, m.tile, 6.07, ay, -1, 0);
  // mehmonxona: sharqiy devorda balkon eshigi va katta deraza
  b.room(9, 18, -5, 2, {
    ...R, floor: m.parquet, wall: m.wall, skip: ['w', 's'], floorUV: 1.6,
    holes: [{ side: 'e', at: 1.8, w: 1.0, h: 2.25 }, { side: 'e', at: 5.2, w: 2.4, h: 1.6, y: 0.75 }],
  });
  // mehmonxona ↔ oshxona/yotoqxona devori (z = -5): oshxonaga keng arka
  b.box(m.wall, 10.9, ay, -5, 3.8, H, 0.12, { solid: true, uv: 2.5 });
  b.box(m.wall, 14.3, ay + 2.4, -5, 3.0, H - 2.4, 0.12, { solid: true, uv: 2.5 });
  b.box(m.wallAccent, 16.9, ay, -5, 2.2, H, 0.12, { solid: true, uv: 2.5 });
  // yotoqxona (g'arbiy devorning podyezdga tegadigan qismi qoplama)
  b.room(6, 11, -11, -5, { ...R, floor: m.parquet, wall: m.wall, skip: ['n', 'w'], floorUV: 1.6, holes: [{ side: 's', at: 2.6, w: 1.6, h: 1.4, y: 0.9 }] });
  b.box(m.wall, 6, ay, -9.5, 0.12, H, 3, { solid: true, uv: 2.5 });
  lining(b, m.wall, 6.07, ay, -8, -5);
  // oshxona
  b.room(11, 18, -11, -5, { ...R, floor: m.tile, wall: m.wall, skip: ['n', 'w'], floorUV: 0.6, holes: [{ side: 'e', at: 3, w: 1.6, h: 1.2, y: 1.0 }] });

  // ---------------- derazalar (oyna + ramka)
  frame(b, m, 18, ay + 0.75, 0.2, 2.4, 1.6, true);
  glassPane(group, m, 18.02, ay + 0.75, 0.2, 2.4, 1.6, true);
  b.box(m.marble, 17.82, ay + 0.72, 0.2, 0.32, 0.04, 2.6); // deraza tokchasi
  frame(b, m, 18, ay, -3.2, 1.0, 2.25, true); // balkon eshigi ramkasi
  frame(b, m, 18, ay + 1.0, -8, 1.6, 1.2, true);
  glassPane(group, m, 18.02, ay + 1.0, -8, 1.6, 1.2, true);
  frame(b, m, 8.6, ay + 0.9, -11, 1.6, 1.4, false);
  glassPane(group, m, 8.6, ay + 0.9, -11.02, 1.6, 1.4, false);
  b.box(m.marble, 8.6, ay + 0.87, -10.84, 1.8, 0.04, 0.3);

  // ---------------- balkon (g'arbga, quyosh botishi tomonga)
  const [bx0, bx1, bz0, bz1] = ROOMS.balcony;
  b.box(m.balconyFloor, (bx0 + bx1) / 2, ay - 0.25, (bz0 + bz1) / 2, bx1 - bx0, 0.25, bz1 - bz0, { solid: true, uv: 1 });
  b.box(m.balconyFloor, (bx0 + bx1) / 2, ay + H, (bz0 + bz1) / 2, bx1 - bx0, 0.15, bz1 - bz0); // tepada soyabon
  for (const [x, z, w, d] of [[bx1 - 0.03, (bz0 + bz1) / 2, 0.05, bz1 - bz0], [(bx0 + bx1) / 2, bz0 + 0.03, bx1 - bx0, 0.05], [(bx0 + bx1) / 2, bz1 - 0.03, bx1 - bx0, 0.05]]) {
    b.box(m.rail, x, ay + 1.05, z, Math.max(w, 0.06), 0.06, Math.max(d, 0.06)); // tutqich
    b.solid(x, ay, z, Math.max(w, 0.1), 1.1, Math.max(d, 0.1));
    const pane = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.012), 0.95, Math.max(d, 0.012)), m.glass);
    pane.position.set(x, ay + 0.55, z);
    pane.renderOrder = 2;
    group.add(pane);
  }
  for (let z = bz0 + 0.05; z <= bz1; z += 1.03) b.box(m.rail, bx1 - 0.03, ay, z, 0.05, 1.05, 0.05);

  // ---------------- oshxona
  const kz = -10.62; // shkaflar janubiy devor bo'ylab
  b.box(m.cabinetWhite, 13.6, ay, kz, 4.8, 0.86, 0.6, { solid: true });
  b.box(m.marble, 13.6, ay + 0.86, kz, 4.85, 0.05, 0.64, { uv: 1 });
  b.box(m.kitchenWood, 13.6, ay + 0.06, kz + 0.301, 4.8, 0.78, 0.01, { uv: 1 }); // eshiklar old qismi
  for (let x = 11.5; x < 16.0; x += 0.6) b.box(m.steel, x, ay + 0.7, kz + 0.32, 0.18, 0.025, 0.02); // tutqichlar
  b.box(m.kitchenWood, 13.6, ay + 1.55, -10.8, 4.8, 0.72, 0.36, { uv: 1 }); // osma shkaflar
  b.box(m.tile, 13.6, ay + 0.91, -10.96, 4.8, 0.64, 0.02, { uv: 0.3 }); // fartuk kafeli
  // rakovina
  b.box(m.steel, 12.3, ay + 0.83, kz, 0.6, 0.06, 0.45);
  b.box(m.steel, 12.3, ay + 0.91, kz - 0.22, 0.04, 0.32, 0.04);
  b.box(m.steel, 12.3, ay + 1.21, kz - 0.12, 0.04, 0.03, 0.22);
  // plita (4 konforka)
  const stove = { x: 14.3, z: kz, y: ay + 0.915 };
  b.box(m.black, stove.x, ay + 0.905, kz, 0.62, 0.012, 0.56);
  b.box(m.darkSteel, stove.x, ay + 0.06, kz + 0.305, 0.6, 0.7, 0.01); // duxovka eshigi
  const burnerMat = new THREE.MeshStandardMaterial({ color: '#221c1c', emissive: new THREE.Color('#ff3a12'), emissiveIntensity: 0, roughness: 0.6 });
  const burners = new THREE.Group();
  for (const [dx, dz] of [[-0.15, -0.13], [0.15, -0.13], [-0.15, 0.13], [0.15, 0.13]]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 20), burnerMat);
    r.rotation.x = Math.PI / 2;
    r.position.set(stove.x + dx, ay + 0.918, kz + dz);
    burners.add(r);
  }
  group.add(burners);
  // muzlatgich (eshigi ochiladi, ichida mahsulotlar)
  const fridge = { x: 17.25, z: -10.55, w: 0.78, d: 0.72, h: 1.9 };
  b.box(m.cabinetWhite, fridge.x, ay, fridge.z - 0.03, fridge.w, fridge.h, fridge.d - 0.06, { solid: true });
  const fInside = new THREE.Group();
  const innerMat = new THREE.MeshStandardMaterial({ color: '#eef3f6', roughness: 0.3, emissive: new THREE.Color('#dfefff'), emissiveIntensity: 0 });
  const inner = new THREE.Mesh(new THREE.BoxGeometry(fridge.w - 0.08, fridge.h - 0.1, 0.02), innerMat);
  inner.position.set(fridge.x, ay + fridge.h / 2, fridge.z + fridge.d / 2 - 0.06);
  fInside.add(inner);
  const foods = [['#e8432a', 0.12], ['#f2d23a', 0.1], ['#7cc242', 0.14], ['#f4f0e0', 0.16], ['#d97a2a', 0.1], ['#b02a4a', 0.09], ['#3a7bd5', 0.12]];
  for (let sh = 0; sh < 4; sh++) {
    const y = ay + 0.35 + sh * 0.4;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(fridge.w - 0.1, 0.015, 0.5), m.glass);
    shelf.position.set(fridge.x, y, fridge.z + 0.05);
    fInside.add(shelf);
    for (let k = 0; k < 3; k++) {
      const [c, s] = foods[(sh * 3 + k) % foods.length];
      const f = new THREE.Mesh(sh % 2 ? new THREE.CylinderGeometry(s * 0.4, s * 0.4, s * 1.6, 10) : new THREE.BoxGeometry(s, s * 0.9, s), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
      f.position.set(fridge.x - 0.22 + k * 0.22, y + s * 0.6, fridge.z + 0.12);
      fInside.add(f);
    }
  }
  group.add(fInside);
  const fridgeDoor = new THREE.Group(); // o'q — chap chetda (x - w/2)
  fridgeDoor.position.set(fridge.x - fridge.w / 2, ay, fridge.z + fridge.d / 2 - 0.03);
  const door = new THREE.Mesh(new THREE.BoxGeometry(fridge.w, fridge.h - 0.02, 0.06), m.cabinetWhite);
  door.position.set(fridge.w / 2, fridge.h / 2, 0.03);
  door.castShadow = true;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.6, 0.03), m.steel);
  handle.position.set(fridge.w - 0.08, 1.1, 0.08);
  fridgeDoor.add(door, handle);
  group.add(fridgeDoor);
  // ovqatlanish stoli va stullar (model; yuklanguncha to'siq bor)
  const dining = { x: 14.5, z: -7.7, top: 0.76 };
  b.solid(dining.x, ay, dining.z, 0.95, 0.76, 0.95);
  const fixedSeats = [];
  const chairs = [
    { x: dining.x, z: dining.z + 0.78, yaw: Math.PI },
    { x: dining.x, z: dining.z - 0.78, yaw: 0 },
  ];
  for (const c of chairs) fixedSeats.push({ key: 'chair' + fixedSeats.length, x: c.x, z: c.z, y: ay, yaw: c.yaw, h: 0.47, dining: true });
  const models = [];
  const place = (name, x, y, z, yaw = 0, s = 1, sy = s) =>
    instance(name)
      .then((o) => {
        o.position.set(x, y, z);
        o.rotation.y = yaw;
        o.scale.set(s, sy, s);
        group.add(o);
        models.push(o);
        return o;
      })
      .catch((e) => console.warn('[uy] model', name, e));
  place('round_wooden_table_01', dining.x, ay, dining.z, 0, 0.72, 0.76);
  for (const c of chairs) place('dining_chair_02', c.x - Math.sin(c.yaw) * 0.08, ay, c.z - Math.cos(c.yaw) * 0.08, c.yaw);
  const kettle = { x: 13.3, z: kz, y: ay + 0.885 };
  place('vintage_electric_kettle', kettle.x, kettle.y, kettle.z, 0.4, 0.85);
  const potP = place('pot_enamel_01', stove.x - 0.15, stove.y, kz + 0.13, 0, 1.3);
  place('wall_clock', 13.0, ay + 2.15, -4.93, 0, 1.2);

  // ---------------- yotoqxona: karavot, tumbochkalar, shkaf, ko'zgu
  const bed = { x: 8.6, z: -9.86 };
  b.box(m.woodDark, bed.x, ay, bed.z, 1.72, 0.3, 2.15, { solid: true });
  b.box(m.linen, bed.x, ay + 0.3, bed.z, 1.62, 0.22, 2.06, { uv: 1 });
  b.box(m.blanket, bed.x, ay + 0.52, bed.z + 0.32, 1.66, 0.05, 1.36, { uv: 1 });
  b.box(m.blanket, bed.x, ay + 0.22, bed.z + 1.0, 1.66, 0.32, 0.04, { uv: 1 });
  b.box(m.velvet, bed.x, ay, bed.z - 1.06, 1.8, 1.15, 0.1, { uv: 1 }); // bosh tomondagi yumshoq suyanchiq
  for (const lx of [-0.4, 0.4]) b.box(m.linen, bed.x + lx, ay + 0.52, bed.z - 0.78, 0.62, 0.14, 0.36);
  b.solid(bed.x, ay, bed.z, 1.72, 0.56, 2.15);
  for (const lx of [-0.38, 0.38]) fixedSeats.push({ key: 'bed' + (lx > 0 ? 'r' : 'l'), x: bed.x + lx, z: bed.z + 0.82, y: ay + 0.55, yaw: 0, h: 0, lie: true, side: lx > 0 ? 1 : -1, bed: true });
  place('painted_wooden_nightstand', 7.25, ay, -10.6);
  place('painted_wooden_nightstand', 9.95, ay, -10.6);
  b.solid(7.25, ay, -10.6, 0.5, 0.62, 0.5);
  b.solid(9.95, ay, -10.6, 0.5, 0.62, 0.5);
  // shkaf: sharqiy devor (x=11) bo'ylab, oldi -X ga
  const ward = { x: 10.62, z: -6.75, w: 1.7, h: 2.25, d: 0.62 };
  b.box(m.kitchenWood, ward.x, ay, ward.z, ward.d, ward.h, ward.w, { solid: true, uv: 1 });
  const wInside = new THREE.Group();
  const wardBack = new THREE.Mesh(new THREE.BoxGeometry(0.02, ward.h - 0.1, ward.w - 0.08), new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.8 }));
  wardBack.position.set(ward.x - ward.d / 2 + 0.03, ay + ward.h / 2, ward.z);
  wInside.add(wardBack);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, ward.w - 0.12, 8), m.steel);
  rod.rotation.x = Math.PI / 2;
  rod.position.set(ward.x - ward.d / 2 - 0.02, ay + 1.85, ward.z);
  wInside.add(rod);
  const hangers = new THREE.Group(); // ichidagi kiyimlar (shkafdagi narsalar rangida, menyu ochilganda yangilanadi)
  wInside.add(hangers);
  group.add(wInside);
  const wardDoors = [];
  for (const sgn of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(ward.x - ward.d / 2 - 0.01, ay + 0.02, ward.z + sgn * (ward.w / 2));
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.03, ward.h - 0.04, ward.w / 2 - 0.01), m.kitchenWood);
    d.position.set(0, (ward.h - 0.04) / 2, -sgn * (ward.w / 4));
    d.castShadow = true;
    const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.025), m.steel);
    hnd.position.set(-0.03, 1.1, -sgn * (ward.w / 2 - 0.08));
    pivot.add(d, hnd);
    pivot.userData.sgn = sgn;
    group.add(pivot);
    wardDoors.push(pivot);
  }
  // ko'zgu: yotoqxonada (g'arbiy devor) va hammomda
  const mirrorBed = { x: 6.1, z: -7.0, y: ay + 0.35, yaw: Math.PI / 2 };
  place('ornate_mirror_01', mirrorBed.x, mirrorBed.y + 1.35 * 0.41 * 2.2 / 2 + 0.5, mirrorBed.z, mirrorBed.yaw, 2.2);
  // hammom: dush kabinasi, rakovina, unitaz, ko'zgu
  const shower = { x: 6.6, z: 1.45 };
  b.box(m.cabinetWhite, shower.x, ay, shower.z, 1.0, 0.08, 0.95, { solid: false });
  b.solid(shower.x + 0.5, ay, shower.z, 0.04, 2.0, 0.95);
  b.box(m.steel, shower.x, ay + 2.05, shower.z, 0.2, 0.02, 0.2);
  b.box(m.steel, 6.12, ay + 1.2, shower.z, 0.03, 0.9, 0.03);
  const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.012, 2.0, 0.95), m.glass);
  sGlass.position.set(shower.x + 0.5, ay + 1.0, shower.z);
  sGlass.renderOrder = 2;
  group.add(sGlass);
  b.box(m.cabinetWhite, 8.7, ay, 0.4, 0.5, 0.8, 0.9, { solid: true });
  b.box(m.marble, 8.7, ay + 0.8, 0.4, 0.55, 0.04, 0.95);
  b.box(m.steel, 8.85, ay + 0.84, 0.4, 0.02, 0.22, 0.02);
  b.box(m.cabinetWhite, 7.9, ay, -0.6, 0.42, 0.42, 0.6, { solid: true });
  const mirrorBath = { x: 8.94, z: 0.4, y: ay + 1.2, yaw: -Math.PI / 2 };
  place('ornate_mirror_01', mirrorBath.x, mirrorBath.y + 0.3, mirrorBath.z, mirrorBath.yaw, 1.3);
  // dahliz: kiyim ilgich, poyabzal javoni
  b.box(m.kitchenWood, 7.0, ay, -1.25, 1.1, 0.5, 0.35, { solid: true });
  b.box(m.steel, 7.0, ay + 1.7, -1.1, 0.9, 0.04, 0.04);

  return {
    group,
    models,
    fixedSeats,
    anchors: {
      stove, burners, burnerMat, fridge, fridgeDoor, fridgeLight: innerMat, kettle, potP, dining,
      ward, wardDoors, hangers, mirrorBed, mirrorBath, shower, bed,
      livingWindow: { x: 18, z: 0.2, w: 2.4, y: ay + 0.75, h: 1.6 },
      bedWindow: { x: 8.6, z: -11, w: 1.6, y: ay + 0.9, h: 1.4 },
      balconyDoor: { x: 18, z: -3.2 },
      balcony: { x: 19.2, z: -1.5 },
      switches: { living: { x: 9.5, z: -2.2 }, kitchen: { x: 12.0, z: -5.6 }, bed: { x: 7.0, z: -5.6 }, bath: { x: 7.0, z: -1.6 }, hall: { x: 6.8, z: -3.9 } },
    },
  };
}
