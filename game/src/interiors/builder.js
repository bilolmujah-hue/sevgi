import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sirt, chok, shisha } from '../core/sirt.js';

// Interyer quruvchi: protsedural teksturalar (parket, plitka, gilam, devor), mebel shakllari va
// bir xil materialli bo'laklarni bitta mesh'ga birlashtirish (har interyer ~15–25 draw call).
// Fizik to'siqlar ham shu yerda yig'iladi (dunyo koordinatasiga o'tkaziladi).

function canvasTex(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

let lib = null;
/** Materiallar (bir marta yaratiladi, hamma interyerlar uchun umumiy) */
export function materials() {
  if (lib) return lib;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const parquet = canvasTex(256, 256, (g, w, h) => {
    for (let y = 0; y < 8; y++) {
      const off = (y % 2) * 64;
      for (let x = -128; x < 256; x += 128) {
        const l = rnd(0.82, 1.08);
        g.fillStyle = `rgb(${(150 * l) | 0},${(100 * l) | 0},${(62 * l) | 0})`;
        g.fillRect(x + off, y * 32, 127, 31);
      }
    }
    g.globalAlpha = 0.08;
    for (let i = 0; i < 300; i++) {
      g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff';
      g.fillRect(Math.random() * w, Math.random() * h, rnd(10, 40), 1);
    }
  });
  const tiles = (c1, c2, n = 4) =>
    canvasTex(256, 256, (g, w) => {
      const s = w / n;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          g.fillStyle = (x + y) % 2 ? c1 : c2;
          g.fillRect(x * s, y * s, s, s);
        }
      g.strokeStyle = 'rgba(0,0,0,0.18)';
      g.lineWidth = 2;
      for (let i = 0; i <= n; i++) {
        g.beginPath();
        g.moveTo(i * s, 0);
        g.lineTo(i * s, w);
        g.moveTo(0, i * s);
        g.lineTo(w, i * s);
        g.stroke();
      }
    });
  const wallpaper = (base, line) =>
    canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = line;
      g.globalAlpha = 0.35;
      for (let x = 0; x < w; x += 16) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
    });
  const carpet = canvasTex(256, 256, (g, w, h) => {
    // o'zbek gilami: qizil fon, naqshli hoshiya va markaziy romb
    g.fillStyle = '#7a1424';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e6b84a';
    g.lineWidth = 10;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = '#1f3d6b';
    g.lineWidth = 6;
    g.strokeRect(30, 30, w - 60, h - 60);
    g.fillStyle = '#e6b84a';
    g.beginPath();
    g.moveTo(w / 2, 50);
    g.lineTo(w - 70, h / 2);
    g.lineTo(w / 2, h - 50);
    g.lineTo(70, h / 2);
    g.closePath();
    g.fill();
    g.fillStyle = '#7a1424';
    g.beginPath();
    g.arc(w / 2, h / 2, 30, 0, Math.PI * 2);
    g.fill();
  });
  carpet.wrapS = carpet.wrapT = THREE.ClampToEdgeWrapping;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.75, ...o });
  lib = {
    parquet: std({ map: parquet, roughness: 0.55 }),
    tileWhite: std({ map: tiles('#e8e6e0', '#d6d3cc'), roughness: 0.25 }),
    tileDark: std({ map: tiles('#3a3a40', '#2c2c32', 6), roughness: 0.3 }),
    marble: std({ map: tiles('#e9e4da', '#dcd5c8', 2), roughness: 0.18, metalness: 0.05 }),
    carpet: std({ map: carpet, roughness: 0.95 }),
    wallCream: std({ map: wallpaper('#e8dcc4', '#c8b48e'), roughness: 0.9 }),
    wallWhite: std({ color: '#ecebe6', roughness: 0.92 }),
    wallGreen: std({ color: '#6f8a72', roughness: 0.9 }),
    wallBrick: std({ color: '#9a5a3c', roughness: 0.95 }),
    wallPaint: std({ color: '#b9c4cc', roughness: 0.9 }),
    ceiling: std({ color: '#f4f2ee', roughness: 1 }),
    wood: std({ color: '#6b4a32', roughness: 0.6 }),
    woodLight: std({ color: '#b08a5e', roughness: 0.6 }),
    fabric: std({ color: '#3d5a7a', roughness: 1 }),
    fabricRed: std({ color: '#8a2a2a', roughness: 1 }),
    fabricBeige: std({ color: '#c8b89a', roughness: 1 }),
    linen: std({ color: '#f2efe8', roughness: 1 }),
    metal: std({ color: '#b8bcc2', metalness: 0.85, roughness: 0.3 }),
    darkMetal: std({ color: '#2b2f36', metalness: 0.7, roughness: 0.4 }),
    black: std({ color: '#141418', roughness: 0.5 }),
    white: std({ color: '#f4f4f0', roughness: 0.35 }),
    glass: std({ color: '#a8d0e0', metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }),
    plant: std({ color: '#3d7a3a', roughness: 0.9 }),
    pot: std({ color: '#a0583a', roughness: 0.85 }),
    gold: std({ color: '#c9a24a', metalness: 0.9, roughness: 0.3 }),
    lampShade: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.35, 1.0) }),
    neon: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.6, 1.4) }),
    screen: new THREE.MeshBasicMaterial({ color: '#05070a' }),
    sky: new THREE.MeshBasicMaterial({ color: '#9cc4e8' }), // derazadan ko'rinadigan osmon
  };
  for (const k of ['wood', 'woodLight']) sirt(lib[k], 'yogoch', { kuch: 0.55, rang: 0.75, gad: 0.6 });
  for (const k of ['fabric', 'fabricRed', 'fabricBeige', 'linen']) sirt(lib[k], 'toqima', { kuch: 0.7, rang: 0.45, gad: 0 });
  for (const k of ['metal', 'darkMetal', 'gold']) sirt(lib[k], 'metall', { kuch: 0.3, rang: 0.22, gad: 1.1 });
  for (const k of ['white', 'black']) sirt(lib[k], 'boyoq', { kuch: 0.12, rang: 0.05, gad: 0.7 });
  for (const k of ['wallCream', 'wallWhite', 'wallGreen', 'wallPaint', 'wallBrick', 'ceiling']) sirt(lib[k], 'suvoq', { kuch: 0.32, rang: 0.07, gad: 0.2 });
  for (const k of ['parquet', 'tileWhite', 'tileDark', 'marble']) chok(lib[k], 1.5);
  shisha(lib.glass);
  return lib;
}

/** Bo'laklar yig'uvchi: add(material, geo) → build() bitta mesh har material uchun */
export function createBuilder(origin) {
  const parts = new Map();
  const boxes = []; // fizik to'siqlar: {x,y,z, hx,hy,hz, rotY}
  const ramps = []; // eskalator/zina: {x,y,z, hx,hy,hz, rotX}
  const api = {
    origin,
    add(mat, geo) {
      if (!parts.has(mat)) parts.set(mat, []);
      const g = geo.index ? geo.toNonIndexed() : geo;
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      parts.get(mat).push(g);
      return api;
    },
    /** Quti: pastki markaz (x, y0, z), o'lcham w×h×d. uvScale: tekstura takrori (m) */
    box(mat, x, y0, z, w, h, d, { solid = false, uv = 0, rotY = 0 } = {}) {
      const g = new THREE.BoxGeometry(w, h, d);
      if (uv) worldUV(g, w, h, d, uv);
      if (rotY) g.rotateY(rotY);
      g.translate(x, y0 + h / 2, z);
      api.add(mat, g);
      if (solid) boxes.push({ x, y: y0 + h / 2, z, hx: w / 2, hy: h / 2, hz: d / 2, rotY });
      return api;
    },
    /** Faqat to'siq (ko'rinmas) */
    solid(x, y0, z, w, h, d, rotY = 0) {
      boxes.push({ x, y: y0 + h / 2, z, hx: w / 2, hy: h / 2, hz: d / 2, rotY });
      return api;
    },
    /** Qiya tekislik (eskalator, zina): markaz, yarim o'lchamlar, X o'qi atrofida burchak */
    ramp(x, y, z, hx, hy, hz, rotX) {
      ramps.push({ x, y, z, hx, hy, hz, rotX });
      return api;
    },
    /** Pol, shift va 4 devor (eshik/deraza teshiklari bilan): xona x0..x1, z0..z1 */
    room(x0, x1, z0, z1, { y0 = 0, h = 2.8, floor, wall, ceil = lib.ceiling, holes = [], skip = [], floorUV = 2, thick = 0.12 } = {}) {
      const w = x1 - x0;
      const d = z1 - z0;
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      if (floor) api.box(floor, cx, y0 - 0.1, cz, w, 0.1, d, { solid: true, uv: floorUV });
      if (ceil) api.box(ceil, cx, y0 + h, cz, w, 0.08, d, { solid: true }); // kamera nuri shiftdan o'tmasin
      // devorlar: 'n' (z1), 's' (z0), 'e' (x1), 'w' (x0); holes: [{side, at (markaz), w, h, y}]
      const sides = { s: [x0, z0, 'x', w], n: [x0, z1, 'x', w], w: [x0, z0, 'z', d], e: [x1, z0, 'z', d] };
      for (const [side, [sx, sz, along, len]] of Object.entries(sides)) {
        if (skip.includes(side)) continue;
        const hs = holes.filter((o) => o.side === side).sort((a, b) => a.at - b.at);
        let cur = 0;
        const seg = (a, b, yb, ht) => {
          if (b - a < 0.01 || ht < 0.01) return;
          const mid = (a + b) / 2;
          if (along === 'x') api.box(wall, sx + mid, y0 + yb, sz, b - a, ht, thick, { solid: true, uv: 2.5 });
          else api.box(wall, sx, y0 + yb, sz + mid, thick, ht, b - a, { solid: true, uv: 2.5 });
        };
        for (const o of hs) {
          const a = o.at - o.w / 2;
          const b = o.at + o.w / 2;
          seg(cur, a, 0, h);
          const yb = o.y || 0;
          seg(a, b, 0, yb); // deraza osti
          seg(a, b, yb + o.h, h - yb - o.h); // teshik usti
          cur = b;
        }
        seg(cur, len, 0, h);
      }
      return api;
    },
    build(group) {
      for (const [mat, list] of parts) {
        const m = new THREE.Mesh(mergeGeometries(list, false), mat);
        m.receiveShadow = true;
        m.matrixAutoUpdate = false;
        group.add(m);
      }
      parts.clear();
      return group;
    },
    /** Fizik to'siqlarni dunyoga qo'shish (origin siljishi bilan) */
    colliders(physics) {
      const list = [];
      for (const b of boxes) list.push(physics.addBox({ x: origin.x + b.x, y: origin.y + b.y, z: origin.z + b.z }, { x: b.hx, y: b.hy, z: b.hz }, b.rotY));
      const { RAPIER, world } = physics;
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      for (const r of ramps) {
        const desc = RAPIER.ColliderDesc.cuboid(r.hx, r.hy, r.hz)
          .setTranslation(origin.x + r.x, origin.y + r.y, origin.z + r.z)
          .setRotation({ x: Math.sin(r.rotX / 2), y: 0, z: 0, w: Math.cos(r.rotX / 2) })
          .setCollisionGroups((0x0001 << 16) | 0xffff);
        list.push(world.createCollider(desc, body));
      }
      return list;
    },
  };
  return api;
}

function worldUV(g, w, h, d, s) {
  const uv = g.attributes.uv;
  const n = g.attributes.normal;
  const p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i));
    const ny = Math.abs(n.getY(i));
    if (ny > 0.5) uv.setXY(i, (p.getX(i) + w / 2) / s, (p.getZ(i) + d / 2) / s);
    else if (nx > 0.5) uv.setXY(i, (p.getZ(i) + d / 2) / s, (p.getY(i) + h / 2) / s);
    else uv.setXY(i, (p.getX(i) + w / 2) / s, (p.getY(i) + h / 2) / s);
  }
}

// ---------------------------------------------------------------- mebel
// Hammasi: (b — builder, x, z, rotY, y0). Qaytaradi: o'tirish/yotish joylari.
const L = () => materials();

export function sofa(b, x, z, rot = 0, y0 = 0, mat = L().fabric, len = 2.1) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const put = (lx, ly, lz, w, h, d) => {
    const [px, pz] = at(lx, lz);
    b.box(mat, px, y0 + ly, pz, w, h, d, { rotY: rot });
  };
  put(0, 0.05, 0, len, 0.38, 0.9); // asos
  put(0, 0.43, 0.02, len - 0.3, 0.12, 0.8); // yostiq
  put(0, 0.43, -0.36, len, 0.5, 0.2); // suyanchiq
  put(-len / 2 + 0.1, 0.43, 0, 0.2, 0.25, 0.9);
  put(len / 2 - 0.1, 0.43, 0, 0.2, 0.25, 0.9);
  const [cx, cz] = at(0, 0);
  b.solid(cx, y0, cz, len * Math.abs(c) + 0.9 * Math.abs(s), 0.5, len * Math.abs(s) + 0.9 * Math.abs(c));
  const seats = [];
  for (const lx of [-len / 4, len / 4]) {
    const [sx, sz] = at(lx, 0.12);
    seats.push({ x: sx, z: sz, y: y0, yaw: rot, h: 0.5 });
  }
  return seats;
}

export function chair(b, x, z, rot = 0, y0 = 0, mat = L().wood) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  b.box(mat, x, y0 + 0.43, z, 0.44, 0.05, 0.44, { rotY: rot });
  for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
    const [px, pz] = at(lx, lz);
    b.box(mat, px, y0, pz, 0.04, 0.43, 0.04);
  }
  const [bx, bz] = at(0, -0.2);
  b.box(mat, bx, y0 + 0.48, bz, 0.44, 0.45, 0.04, { rotY: rot });
  return { x, z, y: y0, yaw: rot, h: 0.47 };
}

export function table(b, x, z, w = 0.9, d = 0.9, y0 = 0, mat = L().woodLight, round = false) {
  if (round) {
    const g = new THREE.CylinderGeometry(w / 2, w / 2, 0.04, 20);
    g.translate(x, y0 + 0.74, z);
    b.add(mat, g);
    const leg = new THREE.CylinderGeometry(0.05, 0.05, 0.72, 8);
    leg.translate(x, y0 + 0.36, z);
    b.add(L().darkMetal, leg);
  } else {
    b.box(mat, x, y0 + 0.72, z, w, 0.04, d);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(mat, x + sx * (w / 2 - 0.05), y0, z + sz * (d / 2 - 0.05), 0.05, 0.72, 0.05);
  }
  b.solid(x, y0, z, w * 0.9, 0.76, d * 0.9);
}

export function bed(b, x, z, rot = 0, y0 = 0) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const m = L();
  // karavot: bosh tomoni -Z (lokal), oyoq tomoni +Z; 1.6 × 2.1 m
  b.box(m.wood, x, y0, z, 1.7, 0.32, 2.15, { rotY: rot });
  b.box(m.linen, x, y0 + 0.32, z, 1.6, 0.2, 2.05, { rotY: rot });
  const [hx, hz] = at(0, -1.07);
  b.box(m.wood, hx, y0, hz, 1.75, 1.05, 0.08, { rotY: rot });
  const [bx, bz] = at(0, 0.35);
  b.box(m.fabricRed, bx, y0 + 0.53, bz, 1.62, 0.05, 1.3, { rotY: rot }); // adyol
  for (const lx of [-0.4, 0.4]) {
    const [px, pz] = at(lx, -0.8);
    b.box(m.white, px, y0 + 0.52, pz, 0.6, 0.12, 0.35, { rotY: rot });
  }
  b.solid(x, y0, z, 1.7 * Math.abs(c) + 2.15 * Math.abs(s), 0.55, 1.7 * Math.abs(s) + 2.15 * Math.abs(c));
  // yotish joylari: personaj ildizi oyoq tomonda, boshi -Z ga (lokal)
  return [-0.38, 0.38].map((lx) => {
    const [px, pz] = at(lx, 0.82);
    return { x: px, z: pz, y: y0 + 0.55, yaw: rot, h: 0, lie: true, side: lx > 0 ? 1 : -1 };
  });
}

export function plant(b, x, z, y0 = 0, s = 1) {
  const m = L();
  const pot = new THREE.CylinderGeometry(0.2 * s, 0.15 * s, 0.4 * s, 10);
  pot.translate(x, y0 + 0.2 * s, z);
  b.add(m.pot, pot);
  const leaves = new THREE.IcosahedronGeometry(0.42 * s, 1);
  leaves.scale(1, 1.4, 1);
  leaves.translate(x, y0 + 0.95 * s, z);
  b.add(m.plant, leaves);
  b.solid(x, y0, z, 0.4 * s, 0.6 * s, 0.4 * s);
}

export function ceilingLamp(b, x, z, y) {
  const g = new THREE.CylinderGeometry(0.28, 0.36, 0.12, 16);
  g.translate(x, y - 0.1, z);
  b.add(L().lampShade, g);
}

/** Deraza: tashqarida osmon ko'rinadi (sky plane), ramka */
export function windowPane(b, x, y, z, w, h, rot = 0) {
  const g = new THREE.PlaneGeometry(w, h);
  g.rotateY(rot);
  const ox = Math.sin(rot) * -0.08;
  const oz = Math.cos(rot) * -0.08;
  g.translate(x + ox, y + h / 2, z + oz);
  b.add(L().sky, g);
  b.box(L().white, x, y - 0.04, z, Math.abs(Math.cos(rot)) * w + 0.1, 0.06, Math.abs(Math.sin(rot)) * w + 0.1);
}

/** Tekst yozilgan panel (do'kon nomi, qavat raqami) */
export function textPanel(text, { w = 2, h = 0.5, bg = '#1a1630', fg = '#ffb648', font = 700 } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg;
  g.font = `${font} ${Math.round(c.height * 0.55)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  return m;
}
