import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadPbr, applyPbr } from '../world/city/pbr.js';
import { sirt, chok, shisha } from '../core/sirt.js';

// Uy assetlari: Poly Haven (CC0) mebel modellari va PBR teksturalar (parket, kafel, marmar,
// suvoq, baxmal, zig'ir, jun gilam, oshxona yog'ochi). Hammasi faqat uyga birinchi kirganda,
// fonda yuklanadi; tayyor bo'lguncha oddiy rangli materiallar ko'rinadi.

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map(); // nom → Promise<THREE.Object3D>

export function loadModel(name) {
  if (!models.has(name)) {
    models.set(
      name,
      loader.loadAsync(`models/home/${name}.glb`).then((g) => {
        const root = g.scene;
        root.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
          const m = o.material;
          m.envMapIntensity = 0.9;
          // soat oynasi: transmission butun sahnani ikkinchi marta chizdiradi — oddiy shaffoflik yetadi
          if (m.transmission > 0) Object.assign(m, { transmission: 0, transparent: true, opacity: 0.12, depthWrite: false });
          // ramka oynasi: teksturasida alfa yo'q, qop-qora bo'lib rasmni yopardi
          if (m.transparent && /glass/i.test(m.name)) Object.assign(m, { map: null, metalnessMap: null, roughnessMap: null, metalness: 0, roughness: 0.08, opacity: 0.1, depthWrite: false });
        });
        return root;
      }),
    );
  }
  return models.get(name);
}

/** Model nusxasi (geometriya va material umumiy) */
export async function instance(name) {
  const t = await loadModel(name);
  return t.clone(true);
}

/** Oq marmar: mayin kulrang tomirlar (50) */
function marmarTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#efebe4';
  g.fillRect(0, 0, 512, 512);
  let s = 5;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = `rgba(${150 + r() * 30},${138 + r() * 20},${124 + r() * 20},${0.06 + r() * 0.2})`;
    g.lineWidth = 0.6 + r() * (i < 6 ? 7 : 1.6);
    g.filter = i < 6 ? 'blur(5px)' : 'blur(0.6px)';
    let [x, y] = [r() * 512, r() * 512];
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 14; k++) g.lineTo((x += 14 + r() * 34), (y += (r() - 0.35) * 46));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Balkon poli: 0.4 m li pishiq loy plitka, choklari bilan (52) */
function koshinTex([R, G, B] = [178, 136, 106], chok = '#6e5a4a') {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = chok;
  g.fillRect(0, 0, 512, 512);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const k = 0.94 + r() * 0.1;
    g.fillStyle = `rgb(${(R * k) | 0},${(G * k) | 0},${(B * k) | 0})`;
    g.fillRect(i * 256 + 3, j * 256 + 3, 250, 250);
    for (let n = 0; n < 1500; n++) { g.fillStyle = r() < 0.5 ? 'rgba(80,50,34,.09)' : 'rgba(255,230,205,.08)'; g.fillRect(i * 256 + 3 + r() * 246, j * 256 + 3 + r() * 246, 1 + r() * 5, 1 + r() * 3); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

let mats = null;
/** Uy materiallari: darhol yaratiladi (rang bilan), PBR teksturalar yuklangach almashadi */
export function homeMaterials(quality) {
  if (mats) return mats;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  mats = {
    parquet: std({ color: '#b08458', roughness: 0.5 }),
    tile: std({ color: '#e6e2da', roughness: 0.25 }),
    marble: std({ color: '#ece8e2', roughness: 0.15 }),
    wall: std({ color: '#efe6d6', roughness: 0.92 }),
    wallAccent: std({ color: '#8fa79a', roughness: 0.9 }),
    wallBath: std({ color: '#e9eef0', roughness: 0.3 }),
    velvet: std({ color: '#3f5f70', roughness: 0.9 }),
    linen: std({ color: '#f1ece2', roughness: 0.95 }),
    blanket: std({ color: '#9a3b3b', roughness: 0.95 }),
    curtain: std({ color: '#b59676', roughness: 0.95, side: THREE.DoubleSide }),
    kitchenWood: std({ color: '#c09a6e', roughness: 0.55 }),
    cabinetWhite: std({ color: '#f3f1ec', roughness: 0.35 }),
    steel: std({ color: '#c8ccd0', metalness: 0.9, roughness: 0.28 }),
    darkSteel: std({ color: '#2a2d33', metalness: 0.75, roughness: 0.35 }),
    black: std({ color: '#121316', roughness: 0.4 }),
    glass: std({ color: '#cfe6ee', metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.22, depthWrite: false }),
    rail: std({ color: '#3a3d42', metalness: 0.8, roughness: 0.35 }),
    balconyFloor: std({ color: '#9a958c', roughness: 0.9 }),
    woodDark: std({ color: '#5e4330', roughness: 0.55 }),
    qoraRom: std({ color: '#17181a', metalness: 0.5, roughness: 0.42 }),
    karniz: std({ color: '#f6efe2', roughness: 0.7 }),
    tyul: std({ color: '#fffaf0', roughness: 1, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
    plitkaBalkon: std({ color: '#b98a68', roughness: 0.6 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 1.1) }),
    lampShade: new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 1.2, roughness: 1, side: THREE.DoubleSide }),
    bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 1.2) }),
    shadow: null, // kontakt soyasi (pastda)
  };
  // kontakt soyasi teksturasi: mebel ostida yumshoq qorong'i dog' (har sifatda ishlaydi)
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const st = new THREE.CanvasTexture(c);
  mats.shadow = new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });

  const set = (name, mat, opts) =>
    loadPbr(name, quality)
      .then((s) => applyPbr(mat, s, opts))
      .catch((e) => console.warn('[uy] tekstura', name, e));
  // 48: archa parket, 1.13 × 1.37 m bo'lak (UV: 1.6 m = 1)
  set('a5/parket', mats.parquet, { repeat: [1.6 / 1.13, 1.6 / 1.37], color: '#b9aa94' });
  mats.tile.map = koshinTex([232, 228, 218], '#b9b2a4');
  mats.tile.color.set('#ffffff');
  mats.marble.map = marmarTex();
  mats.plitkaBalkon.map = koshinTex();
  mats.plitkaBalkon.color.set('#ffffff');
  // Oqartirilgan suvoq. Eski albedo tasviridagi iflos dog'lar ko'rinmaydi.
  mats.wall.color.set('#f6efe5');
  set('plastered_wall_04', mats.wallAccent, { repeat: 0.8, color: '#a9c1b3', normalScale: 0.6 });
  set('velour_velvet', mats.velvet, { repeat: 2, color: '#6f93a8' });
  set('rough_linen', mats.linen, { repeat: 2, color: '#ffffff' });
  set('rough_linen', mats.blanket, { repeat: 2, color: '#c25252' });
  set('kitchen_wood', mats.kitchenWood, { repeat: 1, color: '#ffffff' });
  chok(mats.tile, 2.2); chok(mats.plitkaBalkon, 2.2);
  sirt(mats.tile, 'boyoq', { kuch: 0.14, rang: 0.06, gad: 1 });
  sirt(mats.marble, 'boyoq', { kuch: 0.05, rang: 0.04, gad: 0.8 });
  for (const k of ['wall', 'wallAccent']) sirt(mats[k], 'suvoq', { kuch: 0.34, rang: 0.06, gad: 0.2 });
  sirt(mats.cabinetWhite, 'boyoq', { kuch: 0.12, rang: 0.05, gad: 0.7 });
  for (const k of ['steel', 'darkSteel', 'rail', 'qoraRom']) sirt(mats[k], 'metall', { kuch: 0.3, rang: 0.2, gad: 1.1 });
  sirt(mats.curtain, 'toqima', { kuch: 0.6, rang: 0.4, gad: 0, k: 1.3 });
  sirt(mats.woodDark, 'yogoch', { kuch: 0.5, rang: 0.7, gad: 0.6 });
  shisha(mats.glass);
  return mats;
}

/** Gilam teksturasi (o'zbek naqshi) — jun to'qima normal xaritasi PBR'dan */
export function rugMaterial(design, quality) {
  const pal = {
    red: ['#7a1424', '#e6b84a', '#1f3d6b', '#f1e3c0'],
    blue: ['#1d3552', '#d8c08a', '#8a2a2a', '#e8e1d0'],
    beige: ['#c9b48e', '#6b4a32', '#8a5a3a', '#f4ead8'],
  }[design] || ['#7a1424', '#e6b84a', '#1f3d6b', '#f1e3c0'];
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 352;
  const g = c.getContext('2d');
  const [bg, a, b, d] = pal;
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 352);
  g.strokeStyle = a;
  g.lineWidth = 14;
  g.strokeRect(14, 14, 484, 324);
  g.strokeStyle = b;
  g.lineWidth = 7;
  g.strokeRect(36, 36, 440, 280);
  // hoshiyadagi mayda naqsh
  g.fillStyle = d;
  for (let x = 50; x < 470; x += 26) {
    g.beginPath();
    g.moveTo(x, 24);
    g.lineTo(x + 7, 31);
    g.lineTo(x, 38);
    g.lineTo(x - 7, 31);
    g.fill();
    g.beginPath();
    g.moveTo(x, 314);
    g.lineTo(x + 7, 321);
    g.lineTo(x, 328);
    g.lineTo(x - 7, 321);
    g.fill();
  }
  // markaziy medalyon (gul)
  g.save();
  g.translate(256, 176);
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4);
    g.fillStyle = i % 2 ? a : b;
    g.beginPath();
    g.ellipse(0, -46, 18, 44, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = d;
  g.beginPath();
  g.arc(0, 0, 24, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // burchak romblari
  for (const [x, y] of [[100, 90], [412, 90], [100, 262], [412, 262]]) {
    g.fillStyle = a;
    g.beginPath();
    g.moveTo(x, y - 30);
    g.lineTo(x + 26, y);
    g.lineTo(x, y + 30);
    g.lineTo(x - 26, y);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
  loadPbr('poly_wool_herringbone', quality)
    .then((s) => {
      const n = s.normalMap.clone();
      n.repeat.set(3, 2);
      n.needsUpdate = true;
      m.normalMap = n;
      m.normalScale.set(0.8, 0.8);
      m.needsUpdate = true;
    })
    .catch(() => {});
  return m;
}

/** Devordagi rasm (moybo'yoq uslubida protsedural): Registon, Chorvoq, lola */
export function paintingTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 288;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 200);
  if (kind === 'registon') {
    sky.addColorStop(0, '#f2a65a');
    sky.addColorStop(1, '#f7d9a0');
    g.fillStyle = sky;
    g.fillRect(0, 0, 384, 288);
    g.fillStyle = '#c99a62';
    g.fillRect(0, 210, 384, 78);
    for (const [x, w] of [[40, 90], [147, 90], [254, 90]]) {
      g.fillStyle = '#b5824e';
      g.fillRect(x, 110, w, 100);
      g.fillStyle = '#2f6f9a';
      g.fillRect(x + 25, 125, w - 50, 70);
      g.fillStyle = '#3d86b8';
      g.beginPath();
      g.ellipse(x + w / 2, 110, 26, 30, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = '#a87448';
      g.fillRect(x - 6, 80, 10, 130);
      g.fillRect(x + w - 4, 80, 10, 130);
    }
  } else if (kind === 'chorvoq') {
    sky.addColorStop(0, '#7fb2e0');
    sky.addColorStop(1, '#d8ecf6');
    g.fillStyle = sky;
    g.fillRect(0, 0, 384, 288);
    g.fillStyle = '#6d7f8f';
    g.beginPath();
    g.moveTo(0, 170);
    for (let x = 0; x <= 384; x += 32) g.lineTo(x, 100 + Math.sin(x * 0.03) * 40 + (x % 64 ? 20 : -10));
    g.lineTo(384, 200);
    g.lineTo(0, 200);
    g.fill();
    g.fillStyle = '#f4f6f8';
    g.beginPath();
    g.moveTo(150, 110);
    g.lineTo(176, 74);
    g.lineTo(202, 112);
    g.fill();
    g.fillStyle = '#2e7d9a';
    g.fillRect(0, 190, 384, 98);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 12; i++) {
      g.beginPath();
      g.moveTo(Math.random() * 384, 200 + Math.random() * 80);
      g.lineTo(Math.random() * 384, 200 + Math.random() * 80);
      g.stroke();
    }
  } else {
    g.fillStyle = '#f3ecdc';
    g.fillRect(0, 0, 384, 288);
    g.fillStyle = '#5f8a4a';
    g.fillRect(0, 220, 384, 68);
    for (let i = 0; i < 14; i++) {
      const x = 20 + i * 26 + (i % 3) * 5;
      const y = 140 + (i % 4) * 18;
      g.strokeStyle = '#4b7a3a';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 3, 250);
      g.stroke();
      g.fillStyle = i % 3 ? '#c8202a' : '#e04a2a';
      g.beginPath();
      g.ellipse(x, y, 13, 11, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1a1010';
      g.beginPath();
      g.arc(x, y + 1, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  // mo'yqalam izlari
  g.globalAlpha = 0.08;
  for (let i = 0; i < 400; i++) {
    g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff';
    g.fillRect(Math.random() * 384, Math.random() * 288, 6 + Math.random() * 10, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // ramka modeli glTF UV'sida: aks holda rasm teskari turadi
  return t;
}
