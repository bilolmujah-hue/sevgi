import * as THREE from 'three';
import { materials, sofa, chair, table, bed, plant, ceilingLamp, windowPane, textPanel } from './builder.js';

// Interyerlar (lokal koordinatalarda; menejer ularni shahardan uzoqdagi alohida joyga qo'yadi).
// Har biri qaytaradi:
//   spawn  — kirgandagi joy, exit — chiqish eshigi nuqtasi
//   seats  — o'tirish/yotish joylari {x,y,z,yaw,h,lie}
//   spots  — o'zaro ta'sir nuqtalari {x,y,z,r, label(), run(api)}
//   lights — yoqib-o'chiriladigan chiroqlar guruhlari, update(dt) — animatsiya (TV, eshik, ofitsiant)

export const FLOOR_H = 3.0; // turar-joy binosi qavat balandligi
export const APT_FLOOR = 5; // o'yinchi kvartirasi shu qavatda
export const APT_NO = 18;

function warmLights(scene, list, { hemi = 0.55, color = '#ffd9a8', intensity = 9, distance = 9 } = {}) {
  scene.add(new THREE.HemisphereLight('#fff4e0', '#5a4a3a', hemi));
  const out = [];
  for (const [x, y, z] of list) {
    const l = new THREE.PointLight(color, intensity, distance, 1.6);
    l.position.set(x, y, z);
    scene.add(l);
    out.push(l);
  }
  return out;
}

function door(b, x, z, rotY, y0 = 0, mat = materials().wood) {
  // eshik tabaqasi (yopiq turgan eshiklar uchun) va ramka
  b.box(mat, x, y0, z, rotY ? 0.06 : 0.95, 2.1, rotY ? 0.95 : 0.06);
  const m = materials();
  b.box(m.gold, x + (rotY ? 0.05 : 0.35), y0 + 1.0, z + (rotY ? 0.35 : 0.05), 0.05, 0.05, 0.05);
}

// ======================================================================== turar-joy binosi
export function buildApartmentBuilding(scene, b, ctx) {
  const m = materials();
  const seats = [];
  const spots = [];
  // ---------------- 1-qavat: podyezd (x -3..3, z -8..0)
  b.room(-3, 3, -8, 0, { h: FLOOR_H, floor: m.tileDark, wall: m.wallGreen, holes: [{ side: 'n', at: 3, w: 1.4, h: 2.2 }] });
  // pochta qutilari va zinapoya (yarim qavatgacha, deraza oldida maydoncha)
  b.box(m.darkMetal, -2.9, 1.0, -2, 0.12, 0.9, 2.2);
  for (let i = 0; i < 8; i++) b.box(m.tileWhite, 2.3, i * 0.18, -2.4 - i * 0.3, 1.2, 0.18, 0.3, { solid: true });
  b.box(m.tileWhite, 2.3, 1.26, -5.2, 1.3, 0.18, 1.2, { solid: true });
  // panjara: tutqich va tik tayoqchalar
  const rail = new THREE.BoxGeometry(0.05, 0.05, 3.2);
  rail.rotateX(Math.atan2(1.44, 2.4));
  rail.translate(1.65, 1.62, -3.6);
  b.add(m.wood, rail);
  for (let i = 0; i < 8; i++) b.box(m.darkMetal, 1.65, i * 0.18, -2.4 - i * 0.3, 0.025, 0.95, 0.025);
  b.solid(1.65, 0, -3.5, 0.06, 1.2, 3.4);
  windowPane(b, 2.3, 1.9, -7.94, 1.1, 0.9, 0);
  windowPane(b, 0, 0, 0, 1.4, 2.2, Math.PI); // kirish eshigi orqasida ko'cha yorug'i
  // lift eshigi (har qavatda bir xil joyda: x 0, z -8)
  const liftZ = -7.95;
  // ---------------- 2..9 qavat: yo'laklar
  for (let f = 2; f <= 9; f++) {
    const y = (f - 1) * FLOOR_H;
    b.room(-6, 6, -8, 0, { y0: y, h: FLOOR_H, floor: m.tileWhite, wall: m.wallPaint, holes: f === APT_FLOOR ? [{ side: 'e', at: 5, w: 1.0, h: 2.15 }] : [] });
    // kvartira eshiklari (o'yinchinikidan boshqalari yopiq)
    for (const [dx, dz, rot] of [[-5.94, -2, 1], [-5.94, -5.5, 1], [5.94, -5.5, 1], [-3, -0.06, 0], [3, -0.06, 0]]) door(b, dx, dz, rot, y);
    if (f !== APT_FLOOR) door(b, 5.94, -3, 1, y);
    const sign = textPanel(`${f}-qavat`, { w: 1.2, h: 0.4 });
    sign.position.set(-1.6, y + 2.2, liftZ + 0.07);
    scene.add(sign);
    ceilingLamp(b, 0, -4, y + FLOOR_H);
  }
  // lift eshiklari (metall), har qavatda
  for (let f = 1; f <= 9; f++) {
    const y = (f - 1) * FLOOR_H;
    b.box(m.metal, 0, y, liftZ + 0.03, 1.2, 2.2, 0.05);
    b.box(m.black, 0, y, liftZ + 0.06, 0.02, 2.2, 0.02);
  }
  // ---------------- kvartira (5-qavat, yo'lakning sharqiy eshigidan): x 6..16, z -10..1
  const ay = (APT_FLOOR - 1) * FLOOR_H;
  const R = { y0: ay, h: FLOOR_H };
  // yo'lak (dahliz): x 6..9, z -5..-1
  b.room(6, 9, -5, -1, { ...R, floor: m.parquet, wall: m.wallCream, holes: [{ side: 'w', at: 2, w: 1.0, h: 2.15 }, { side: 'e', at: 2, w: 1.4, h: 2.3 }, { side: 's', at: 1.5, w: 0.9, h: 2.15 }, { side: 'n', at: 1.5, w: 0.8, h: 2.15 }] });
  // mehmonxona: x 9..16, z -5..1
  b.room(9, 16, -5, 1, { ...R, floor: m.parquet, wall: m.wallCream, skip: ['w'], holes: [{ side: 's', at: 3.5, w: 1.2, h: 2.2 }, { side: 'e', at: 3, w: 2.2, h: 1.5, y: 0.8 }] });
  windowPane(b, 16, ay + 0.8, -2, 2.2, 1.5, -Math.PI / 2);
  b.box(m.carpet, 12.5, ay + 0.005, -1.6, 3.2, 0.01, 2.2);
  seats.push(...sofa(b, 12.5, -3.4, 0, ay, m.fabric, 2.2));
  table(b, 12.5, -1.9, 1.1, 0.6, ay, m.wood);
  // televizor (shimoliy devorda) — yoqiladi
  b.box(m.wood, 12.5, ay, 0.62, 2.0, 0.5, 0.45, { solid: true });
  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 256;
  tvCanvas.height = 144;
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  const tvMat = new THREE.MeshBasicMaterial({ color: '#05070a' });
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.85), tvMat);
  tv.rotation.y = Math.PI;
  tv.position.set(12.5, ay + 1.3, 0.86);
  scene.add(tv);
  b.box(m.black, 12.5, ay + 0.86, 0.9, 1.58, 0.92, 0.04);
  plant(b, 15.4, 0.4, ay);
  // oshxona: x 9..16, z -10..-5
  b.room(9, 16, -10, -5, { ...R, floor: m.tileWhite, wall: m.wallWhite, skip: ['n', 'w'], holes: [{ side: 'e', at: 2.5, w: 1.6, h: 1.3, y: 1.0 }] });
  windowPane(b, 16, ay + 1.0, -7.5, 1.6, 1.3, -Math.PI / 2);
  b.box(m.white, 10.4, ay, -9.6, 2.4, 0.9, 0.6, { solid: true }); // shkaf
  b.box(m.marble, 10.4, ay + 0.9, -9.6, 2.45, 0.04, 0.62);
  b.box(m.darkMetal, 12.2, ay, -9.6, 0.6, 0.9, 0.6, { solid: true }); // plita
  b.box(m.black, 12.2, ay + 0.9, -9.6, 0.55, 0.02, 0.55);
  b.box(m.white, 15.4, ay, -9.55, 0.7, 1.85, 0.7, { solid: true }); // muzlatgich
  b.box(m.metal, 15.02, ay + 0.9, -9.18, 0.03, 0.5, 0.03);
  table(b, 12.5, -7.2, 1.2, 0.8, ay, m.woodLight);
  seats.push(chair(b, 12.5, -6.45, Math.PI, ay), chair(b, 12.5, -7.95, 0, ay));
  // yotoqxona: x 6..9, z -10..-5
  b.room(6, 9, -10, -5, { ...R, floor: m.parquet, wall: m.wallCream, skip: ['n'], holes: [{ side: 's', at: 1.5, w: 1.2, h: 1.2, y: 1.0 }] });
  windowPane(b, 7.5, ay + 1.0, -10, 1.2, 1.2, 0);
  seats.push(...bed(b, 7.5, -8.75, 0, ay));
  b.box(m.wood, 8.65, ay, -9.6, 0.45, 0.55, 0.45, { solid: true }); // tumbochka
  // hammom: x 6..9, z -1..1
  b.room(6, 9, -1, 1, { ...R, floor: m.tileWhite, wall: m.tileWhite, skip: ['s'] });
  b.box(m.white, 7.0, ay, 0.55, 1.6, 0.55, 0.75, { solid: true }); // vanna
  b.box(m.tileDark, 7.0, ay + 0.45, 0.55, 1.45, 0.08, 0.6);
  b.box(m.white, 8.6, ay, 0.5, 0.45, 0.42, 0.55, { solid: true }); // unitaz
  b.box(m.white, 8.7, ay + 0.75, -0.4, 0.4, 0.12, 0.5); // rakovina
  b.box(m.metal, 8.93, ay + 1.2, -0.4, 0.02, 0.6, 0.45); // oyna
  // chiroqlar (yoqib-o'chiriladi)
  const LAMPS = [[12.5, -2], [12.5, -7.5], [7.5, -7.5], [7.5, -3], [7.5, 0]];
  const aptLights = warmLights(scene, LAMPS.map(([x, z]) => [x, ay + 2.6, z]), { hemi: 0 });
  for (const [x, z] of LAMPS) ceilingLamp(b, x, z, ay + FLOOR_H);
  // umumiy yorug'lik (podyezd, yo'laklar)
  scene.add(new THREE.HemisphereLight('#f4f0e8', '#5a5a60', 1.25));
  for (let f = 1; f <= 9; f++) {
    const l = new THREE.PointLight('#ffe8c8', 11, 12, 1.5);
    l.position.set(0, (f - 1) * FLOOR_H + 2.6, -4);
    scene.add(l);
  }

  let lightsOn = true;
  let tvOn = false;
  let tvT = 0;
  const lampMat = m.lampShade;
  spots.push(
    { x: 0, y: 0, z: -0.6, r: 1.1, label: () => 'Chiqish', run: (api) => api.exit() },
    ...Array.from({ length: 9 }, (_, i) => ({ x: 0, y: i * FLOOR_H, z: -7.2, r: 1.4, label: () => 'Lift', run: (api) => api.lift(9, (f) => ({ x: 0, y: (f - 1) * FLOOR_H, z: -7.0, yaw: 0 }), i + 1) })),
    { x: 6.8, y: ay, z: -3.6, r: 1.3, label: () => (lightsOn ? "Chiroqni o'chirish" : 'Chiroqni yoqish'), run: () => {
      lightsOn = !lightsOn;
      aptLights.forEach((l) => (l.visible = lightsOn));
    } },
    { x: 12.5, y: ay, z: -2.6, r: 1.7, label: () => (tvOn ? "Televizorni o'chirish" : 'Televizorni yoqish'), run: () => {
      tvOn = !tvOn;
      tvMat.map = tvOn ? tvTex : null;
      tvMat.color.set(tvOn ? '#ffffff' : '#05070a');
      tvMat.needsUpdate = true;
    } },
  );
  ctx.aptDoor = { x: 6, y: ay, z: -3, inside: { x: 7.2, z: -3 }, outside: { x: 5.2, z: -3 } };

  return {
    spawn: { x: 0, y: 0, z: -2.0, yaw: Math.PI },
    seats,
    spots,
    ambience: 'home',
    update(dt) {
      lampMat.color.setRGB(1.6, 1.35, 1.0);
      if (!tvOn) return;
      tvT += dt;
      const g = tvCanvas.getContext('2d');
      // "Sevgi TV": oddiy animatsiya (ko'k fon, harakatlanuvchi shakllar, yozuv)
      const hue = (tvT * 20) % 360;
      g.fillStyle = `hsl(${hue},45%,25%)`;
      g.fillRect(0, 0, 256, 144);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = `hsla(${(hue + i * 60) % 360},70%,60%,0.7)`;
        const x = 128 + Math.sin(tvT * (0.7 + i * 0.3) + i) * 90;
        const y = 72 + Math.cos(tvT * (0.5 + i * 0.2) + i * 2) * 40;
        g.beginPath();
        g.arc(x, y, 14 + i * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#fff';
      g.font = 'bold 22px system-ui';
      g.fillText('Sevgi TV', 12, 30);
      g.font = '14px system-ui';
      g.fillText(`Yangiliklar · ${new Date().toLocaleTimeString('uz', { hour: '2-digit', minute: '2-digit' })}`, 12, 130);
      tvTex.needsUpdate = true;
    },
    get lightsOn() { return lightsOn; },
  };
}

// ======================================================================== "Oqshom" kafesi
export function buildCafe(scene, b, ctx) {
  const m = materials();
  const seats = [];
  // zal: x -8..8, z -12..0
  b.room(-8, 8, -12, 0, { h: 3.4, floor: m.parquet, wall: m.wallBrick, holes: [{ side: 'n', at: 8, w: 1.8, h: 2.4 }, { side: 'n', at: 3, w: 3, h: 1.8, y: 0.6 }, { side: 'n', at: 13, w: 3, h: 1.8, y: 0.6 }] });
  windowPane(b, -5, 0.6, 0.0, 3, 1.8, Math.PI);
  windowPane(b, 0, 0, 0, 1.8, 2.4, Math.PI);
  windowPane(b, 5, 0.6, 0.0, 3, 1.8, Math.PI);
  // bar peshtaxtasi va javonlar
  b.box(m.wood, -2, 0, -10.2, 7, 1.08, 0.7, { solid: true });
  b.box(m.marble, -2, 1.08, -10.2, 7.1, 0.05, 0.8);
  b.box(m.wood, -2, 0, -11.75, 7.5, 2.6, 0.4, { solid: true });
  for (let i = 0; i < 3; i++) b.box(m.darkMetal, -2, 1.1 + i * 0.5, -11.5, 7.2, 0.03, 0.3);
  for (let i = 0; i < 26; i++) {
    const bottle = new THREE.CylinderGeometry(0.04, 0.05, 0.28, 6);
    bottle.translate(-5.4 + (i % 13) * 0.55, 1.27 + Math.floor(i / 13) * 0.5, -11.5);
    b.add(i % 3 ? m.gold : m.glass, bottle);
  }
  for (const x of [-4.5, -3, -1.5, 0, 1.5]) seats.push(chair(b, x, -9.4, Math.PI, 0, m.darkMetal));
  // stollar (har birida 2 ta qarama-qarshi stul)
  for (const x of [-5, 0, 5]) {
    for (const z of [-3.2, -6.6]) {
      table(b, x, z, 0.8, 0.8, 0, m.wood, true);
      seats.push(chair(b, x, z + 0.75, Math.PI, 0), chair(b, x, z - 0.75, 0, 0));
      ceilingLamp(b, x, z, 3.4);
    }
  }
  plant(b, -7.4, -0.6);
  plant(b, 7.4, -0.6);
  plant(b, 7.4, -11.4, 0, 1.3);
  const sign = textPanel('Oqshom', { w: 3.2, h: 0.8, bg: '#2a1a14', fg: '#ffcf7a' });
  sign.position.set(-2, 2.75, -11.53);
  scene.add(sign);
  const menu = textPanel('Menyu: osh · somsa · choy', { w: 2.6, h: 0.45, bg: '#1d140f', fg: '#f4e2c0', font: 500 });
  menu.position.set(5.5, 1.9, -11.93);
  scene.add(menu);
  warmLights(scene, [[-5, 2.9, -4.9], [0, 2.9, -4.9], [5, 2.9, -4.9], [-2, 2.9, -10]], { hemi: 0.45, intensity: 8 });

  // ofitsiant: bar va stollar orasida yuradi
  const waiter = ctx.makeNpc?.(424242, { gender: 'f', top: 0, bottom: 1, bottomType: 'shim' });
  const path = [[-2, -9.2], [-5, -4.9], [0, -4.9], [5, -4.9], [3, -9.2]];
  let wi = 0;
  const wp = new THREE.Vector3(-2, 0, -9.2);
  let wyaw = 0;
  let pause = 2;
  if (waiter) scene.add(waiter.root);

  return {
    spawn: { x: 0, y: 0, z: -2.0, yaw: Math.PI },
    seats,
    spots: [
      { x: 0, y: 0, z: -0.6, r: 1.1, label: () => 'Chiqish', run: (api) => api.exit() },
      { x: -2, y: 0, z: -9.3, r: 1.6, kind: 'menu', label: () => 'Menyu (ovqat buyurish)', run: (api) => api.openMenu('cafe') },
    ],
    ambience: 'cafe',
    update(dt) {
      if (!waiter) return;
      let speed = 0;
      if (pause > 0) pause -= dt;
      else {
        const [tx, tz] = path[wi];
        const dx = tx - wp.x;
        const dz = tz - wp.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.1) {
          wi = (wi + 1) % path.length;
          pause = wi === 0 ? 4 : 1.5;
        } else {
          speed = 1.1;
          wp.x += (dx / d) * speed * dt;
          wp.z += (dz / d) * speed * dt;
          wyaw = Math.atan2(dx, dz);
        }
      }
      waiter.update(dt, { position: wp, yaw: wyaw, speed, grounded: true, airborne: 0 });
    },
  };
}

// ======================================================================== "Navro'z" savdo markazi
export const MALL_UP = 5;
export function buildMall(scene, b, ctx) {
  const m = materials();
  const seats = [];
  const H = 10;
  // katta zal x -20..20, z -30..0 (ikki qavat balandligida)
  b.room(-20, 20, -30, 0, { h: H, floor: m.marble, wall: m.wallWhite, floorUV: 4, holes: [{ side: 'n', at: 20, w: 4, h: 3.2 }] });
  windowPane(b, 0, 0, 0, 4, 3.2, Math.PI);
  // 2-qavat (antresol): z -30..-14, y = 5; o'rtada ochiq atrium yo'q, oldida shisha panjara
  b.box(m.marble, 0, MALL_UP - 0.25, -22, 40, 0.25, 16, { solid: true, uv: 4 });
  b.box(m.glass, -11, MALL_UP, -14.05, 18, 1.05, 0.04, { solid: true });
  b.box(m.glass, 11, MALL_UP, -14.05, 18, 1.05, 0.04, { solid: true });
  b.box(m.metal, 0, MALL_UP + 1.05, -14.05, 40, 0.05, 0.08);
  // eskalator (x -1..1): z -3 dan -14 gacha ko'tariladi (5 m)
  const len = Math.hypot(11, MALL_UP);
  const ang = Math.atan2(MALL_UP, 11);
  const esc = new THREE.BoxGeometry(2, 0.3, len);
  esc.rotateX(ang);
  esc.translate(0, MALL_UP / 2 - 0.1, -8.5);
  b.add(m.darkMetal, esc);
  for (const sx of [-1.05, 1.05]) {
    const rail = new THREE.BoxGeometry(0.08, 1.0, len);
    rail.rotateX(ang);
    rail.translate(sx, MALL_UP / 2 + 0.4, -8.5);
    b.add(m.glass, rail);
    b.solid(sx, 0, -8.5, 0.08, MALL_UP + 1, 11);
  }
  b.ramp(0, MALL_UP / 2 - 0.05, -8.5, 0.95, 0.12, len / 2, ang);
  // do'konlar (shisha vitrina) — 1-qavat: kiyim (chap), telefonlar (o'ng)
  const shop = (x0, x1, z0, z1, y, name, wallMat) => {
    const front = x0 < 0 ? x1 : x0;
    b.room(x0, x1, z0, z1, { y0: y, h: 4, wall: wallMat, ceil: null, skip: [x0 < 0 ? 'e' : 'w', 'n', ...(y > 0 ? [] : [])] });
    b.box(m.glass, front, y, (z0 + z1) / 2 - 1.5, 0.04, 3, z1 - z0 - 3.4, { solid: true });
    b.box(m.metal, front, y + 3, (z0 + z1) / 2, 0.1, 0.1, z1 - z0);
    const t = textPanel(name, { w: 3.6, h: 0.6, bg: '#1a1630', fg: '#ffb648' });
    t.position.set(front + (x0 < 0 ? 0.06 : -0.06), y + 3.5, (z0 + z1) / 2);
    t.rotation.y = x0 < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(t);
  };
  shop(-20, -10, -13, -2, 0, 'Kiyim do\'koni', m.wallCream);
  shop(10, 20, -13, -2, 0, 'Telefonlar', m.wallPaint);
  shop(-20, -10, -29.8, -16, MALL_UP, 'Poyabzal', m.wallCream);
  shop(10, 20, -29.8, -16, MALL_UP, 'Kitoblar', m.wallGreen);
  // kiyim do'koni ichi: osma kiyimlar (rangli), oyna, kiyinish xonasi
  const cols = ['#c0392b', '#1f3d6b', '#2f5a43', '#e8c547', '#f2f2ee', '#1c1d22', '#d98aa8', '#7a5230'];
  const clothMats = cols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
  for (let r = 0; r < 3; r++) {
    b.box(m.metal, -17.5, 1.6, -4 - r * 3, 0.04, 0.04, 2.2);
    for (let i = 0; i < 8; i++) b.box(clothMats[(i + r * 3) % 8], -17.5, 0.75, -4 - r * 3 - 1 + i * 0.27, 0.45, 0.85, 0.05);
    b.solid(-17.5, 0, -4 - r * 3, 0.6, 1.6, 2.3);
  }
  b.box(m.metal, -19.9, 0.2, -11, 0.05, 2.0, 1.0); // oyna
  b.box(m.wood, -13, 0, -12, 2, 0.95, 0.6, { solid: true }); // kassa
  // telefonlar do'koni: vitrina stollari
  for (const z of [-5, -9]) {
    b.box(m.white, 15, 0, z, 3, 0.95, 1.0, { solid: true });
    for (let i = 0; i < 5; i++) b.box(m.black, 13.9 + i * 0.55, 0.95, z, 0.3, 0.02, 0.16);
  }
  // poyabzal va kitoblar: javonlar
  for (let i = 0; i < 4; i++) {
    b.box(m.woodLight, -19.6, MALL_UP, -18 - i * 3, 0.5, 2.2, 2.4, { solid: true });
    b.box(m.wood, 19.6, MALL_UP, -18 - i * 3, 0.5, 2.2, 2.4, { solid: true });
  }
  // food court: 2-qavat ostida (z -29..-15), stollar
  for (const x of [-6, 0, 6]) {
    for (const z of [-18, -22, -26]) {
      if (x === 0 && z === -18) continue;
      table(b, x, z, 0.8, 0.8, 0, m.white, true);
      seats.push(chair(b, x, z + 0.75, Math.PI, 0, m.darkMetal), chair(b, x, z - 0.75, 0, 0, m.darkMetal));
    }
  }
  b.box(m.wood, 0, 0, -29.2, 10, 1.1, 1.0, { solid: true }); // oshxona peshtaxtasi
  const fc = textPanel('Food court · Lavash · Shashlik · Choy', { w: 8, h: 0.7, bg: '#2a1a14', fg: '#ffcf7a' });
  fc.position.set(0, 3.6, -29.88);
  scene.add(fc);
  // lift (ikki qavat): x -5, z -14.6 old tomoni +z
  b.box(m.darkMetal, -5, 0, -14.5, 1.6, MALL_UP + 2.5, 0.9, { solid: true }); // lift shaxtasi
  b.box(m.metal, -5, 0, -14.03, 1.2, 2.3, 0.05);
  b.box(m.metal, -5, MALL_UP, -14.97, 1.2, 2.3, 0.05);
  // o'simliklar, yoritish
  for (const [x, z] of [[-6, -1.5], [6, -1.5], [-6, -12], [6, -12]]) plant(b, x, z, 0, 1.4);
  const title = textPanel("NAVRO'Z", { w: 6, h: 1.2, bg: '#0e0b1e', fg: '#ffcf4a' });
  title.position.set(0, 7.6, -29.85);
  scene.add(title);
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8070', 1.3));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.2);
  sun.position.set(5, 20, 10);
  scene.add(sun);
  for (const [x, y, z] of [[-14, 3.6, -7], [14, 3.6, -7], [0, 4.2, -22], [-14, 8.6, -22], [14, 8.6, -22]]) {
    const l = new THREE.PointLight('#fff0d8', 10, 14, 1.4);
    l.position.set(x, y, z);
    scene.add(l);
  }
  // avtomatik eshik (shisha tabaqalar ochiladi)
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.95, 3.1, 0.05), m.glass);
  const doorR = doorL.clone();
  doorL.position.set(-1, 1.55, -0.05);
  doorR.position.set(1, 1.55, -0.05);
  scene.add(doorL, doorR);
  let open = 0;

  return {
    spawn: { x: 0, y: 0, z: -3, yaw: Math.PI },
    seats,
    spots: [
      { x: 0, y: 0, z: -1.0, r: 1.4, label: () => 'Chiqish', run: (api) => api.exit() },
      { x: -5, y: 0, z: -13.4, r: 1.4, label: () => 'Lift (2-qavat)', run: (api) => api.teleport({ x: -5, y: MALL_UP, z: -15.7, yaw: Math.PI }) },
      { x: -5, y: MALL_UP, z: -15.6, r: 1.4, label: () => 'Lift (1-qavat)', run: (api) => api.teleport({ x: -5, y: 0, z: -13.2, yaw: 0 }) },
      { x: -16, y: 0, z: -9, r: 3.2, kind: 'shop', label: () => 'Kiyim tanlash', run: (api) => api.openWardrobe() },
      { x: 0, y: 0, z: -28.2, r: 1.8, kind: 'menu', label: () => 'Food court (ovqat buyurish)', run: (api) => api.openMenu('foodcourt') },
    ],
    ambience: 'mall',
    update(dt, local) {
      const near = local && Math.abs(local.x) < 3 && local.z > -4 && local.z < 0.5 && local.y < 1;
      open += ((near ? 1 : 0) - open) * Math.min(1, dt * 6);
      doorL.position.x = -1 - open * 1.9;
      doorR.position.x = 1 + open * 1.9;
    },
  };
}

// ======================================================================== ofis lobbisi
export const OFFICE_UP = 20;
export function buildOffice(scene, b) {
  const m = materials();
  const seats = [];
  b.room(-10, 10, -14, 0, { h: 4.5, floor: m.marble, wall: m.wallWhite, floorUV: 3, holes: [{ side: 'n', at: 10, w: 2.4, h: 2.8 }, { side: 'n', at: 4, w: 4, h: 3, y: 0.3 }, { side: 'n', at: 16, w: 4, h: 3, y: 0.3 }] });
  windowPane(b, -6, 0.3, 0, 4, 3, Math.PI);
  windowPane(b, 0, 0, 0, 2.4, 2.8, Math.PI);
  windowPane(b, 6, 0.3, 0, 4, 3, Math.PI);
  // resepshn
  b.box(m.wood, 0, 0, -7, 4.2, 1.1, 0.8, { solid: true });
  b.box(m.marble, 0, 1.1, -7, 4.3, 0.05, 0.9);
  const logo = textPanel('SEVGI GROUP', { w: 4, h: 0.7, bg: '#0e1a2e', fg: '#9fd8ff' });
  logo.position.set(0, 3, -13.93);
  scene.add(logo);
  seats.push(...sofa(b, -7, -4, Math.PI / 2, 0, m.black, 2.2));
  plant(b, -9.2, -1, 0, 1.5);
  plant(b, 9.2, -1, 0, 1.5);
  // liftlar
  for (const x of [5, 7.5]) b.box(m.metal, x, 0, -13.9, 1.4, 2.4, 0.06);
  // ofis qavati (y = 20): ochiq ofis
  b.room(-10, 10, -14, 0, { y0: OFFICE_UP, h: 3.2, floor: m.tileDark, wall: m.wallWhite, holes: [{ side: 'n', at: 10, w: 16, h: 2.2, y: 0.6 }, { side: 'w', at: 7, w: 8, h: 2.2, y: 0.6 }] });
  windowPane(b, 0, OFFICE_UP + 0.6, 0, 16, 2.2, Math.PI);
  windowPane(b, -10, OFFICE_UP + 0.6, -7, 8, 2.2, Math.PI / 2);
  for (const x of [-6, -2, 2]) {
    for (const z of [-4, -8]) {
      b.box(m.white, x, OFFICE_UP + 0.72, z, 1.6, 0.04, 0.8);
      b.box(m.darkMetal, x, OFFICE_UP, z, 1.5, 0.72, 0.05, { solid: true });
      b.box(m.black, x, OFFICE_UP + 0.76, z - 0.25, 0.6, 0.38, 0.03);
      seats.push(chair(b, x, z + 0.65, Math.PI, OFFICE_UP, m.black));
    }
  }
  b.box(m.metal, 6.25, OFFICE_UP, -13.9, 1.4, 2.4, 0.06);
  b.box(m.white, 7, OFFICE_UP, -5, 2.5, 0.75, 1.2, { solid: true }); // majlis stoli
  scene.add(new THREE.HemisphereLight('#ffffff', '#707880', 1.4));
  for (const [x, y, z] of [[0, 3.8, -5], [-6, 3.8, -10], [0, OFFICE_UP + 2.8, -6], [-6, OFFICE_UP + 2.8, -6]]) {
    const l = new THREE.PointLight('#f2f6ff', 9, 14, 1.4);
    l.position.set(x, y, z);
    scene.add(l);
  }
  return {
    spawn: { x: 0, y: 0, z: -2.4, yaw: Math.PI },
    seats,
    spots: [
      { x: 0, y: 0, z: -0.8, r: 1.2, label: () => 'Chiqish', run: (api) => api.exit() },
      { x: 6.25, y: 0, z: -13, r: 1.6, label: () => 'Lift (ofis qavati)', run: (api) => api.teleport({ x: 6.25, y: OFFICE_UP, z: -12.6, yaw: 0 }) },
      { x: 6.25, y: OFFICE_UP, z: -13, r: 1.6, label: () => 'Lift (lobbi)', run: (api) => api.teleport({ x: 6.25, y: 0, z: -12.6, yaw: 0 }) },
    ],
    receptionist: { x: 0, z: -7.8, yaw: 0 },
    ambience: 'office',
    update() {},
  };
}
