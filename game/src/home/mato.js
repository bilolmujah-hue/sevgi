import { sirt } from '../core/sirt.js';
import * as THREE from 'three';
import { loadPbr, applyPbr } from '../world/city/pbr.js';

// buyum.js materiallari. So'zana, gilam, parket — namunadagi haqiqiy piksellar (46–48);
// ikat, chinni, to'qima va o'yma naqsh kodda chiziladi (yaqindan ham tiniq, choksiz).

const h1 = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function piksel(w, h, f, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const d = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const p = f(x, y); d.data[i] = p[0]; d.data[i + 1] = p[1]; d.data[i + 2] = p[2]; d.data[i + 3] = p[3] ?? 255; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function normalTex(w, h, H, k) {
  const a = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = H(x / w, y / h);
  const at = (x, y) => a[((y + h) % h) * w + ((x + w) % w)];
  return piksel(w, h, (x, y) => {
    const n = [(at(x - 1, y) - at(x + 1, y)) * k, (at(x, y + 1) - at(x, y - 1)) * k, 1];
    const l = Math.hypot(...n);
    return n.map((v) => (v / l) * 127.5 + 127.5);
  }, false);
}

/** Ikat (abr): romb medalyonlar, qirralari ip bo'ylab "oqqan" */
function ikat(W, H, och, toq, urg) {
  const col = Array.from({ length: W }, (_, x) => (h1(Math.floor(x / 3)) - 0.5) * 0.07 + (h1(Math.floor(x / 11) + 77) - 0.5) * 0.075);
  return piksel(W, H, (px, py) => {
    const x = px / W, y = py / H + col[px];
    let d = 9;
    for (const [cx, cy] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) {
      const [dx, dy] = [Math.abs(x - cx), Math.min(Math.abs(y - cy), Math.abs(y - cy - 1), Math.abs(y - cy + 1))];
      d = Math.min(d, dx * 2 + dy * 2);
    }
    const q = (a, b) => smooth(a - 0.018, a + 0.018, d) * (1 - smooth(b - 0.018, b + 0.018, d));
    const n = Math.max(1 - smooth(0.1, 0.14, d), q(0.27, 0.5), q(0.66, 0.84));
    const u = urg ? q(0.14, 0.25) : 0;
    const ip = 0.9 + 0.1 * h1(px * 3.7 + Math.floor(py / 2) * 1.3) - ((px + py) % 2) * 0.04;
    return [0, 1, 2].map((i) => ((och[i] * (1 - n) + toq[i] * n) * (1 - u) + (urg ? urg[i] : 0) * u) * ip);
  });
}

/** O'yma to'r (jali): yaproqli to'rt barg; alfa = yog'och/jez qolgan joy */
function oymaTex() {
  return piksel(256, 256, (px, py) => {
    const [x, y] = [(px / 256) * 2 % 1 - 0.5, (py / 256) * 2 % 1 - 0.5];
    const r = Math.hypot(x, y), a = Math.atan2(y, x);
    const gul = Math.abs(r - (0.2 + 0.13 * Math.abs(Math.cos(a * 2)))) < 0.045;
    const ich = Math.abs(r - 0.085) < 0.035;
    const [X, Y] = [0.5 - Math.abs(x), 0.5 - Math.abs(y)];
    const r2 = Math.hypot(X, Y), a2 = Math.atan2(Y, X);
    const chet = Math.abs(r2 - (0.17 + 0.08 * Math.abs(Math.cos(a2 * 2)))) < 0.04;
    const chiz = Math.min(Math.abs(x), Math.abs(y)) < 0.022 && r > 0.1;
    const bor = gul || ich || chet || chiz;
    return [255, 255, 255, bor ? 255 : 0];
  });
}

let M = null;
export function buyumMatlari(quality) {
  if (M) return M;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, ...o });
  const oy = oymaTex();
  const toq = normalTex(512, 512, (u, v) => {
    // arqonli to'qima: romb to'r + mayda halqalar
    const s = Math.sin(v * Math.PI * 8) * 0.045;
    const f = (x) => { const d = Math.abs(((u + x + 1) * 4) % 1 - 0.5); return Math.max(0, 1 - Math.abs(d - 0.0) * 7); };
    const arq = Math.max(f(s), f(-s));
    const halqa = Math.abs(Math.sin(u * Math.PI * 72 + (Math.floor(v * 60) % 2) * 1.57)) * Math.abs(Math.sin(v * Math.PI * 60));
    return arq * 0.9 + halqa * 0.35 + arq * Math.sin(v * Math.PI * 96 + u * 40) * 0.12;
  }, 1.5);
  const chin = ikat(256, 256, [238, 238, 232], [26, 48, 112], [178, 44, 36]);
  chin.repeat.set(5, 1.6);
  const matoN = normalTex(256, 256, (u, v) => Math.abs(Math.sin(u * Math.PI * 32 + Math.floor(v * 32) * 1.57)) * 0.5 + h1(Math.floor(u * 128) + Math.floor(v * 128) * 131) * 0.55, 0.8);
  matoN.repeat.set(5, 5);
  M = {
    mato: std({ color: '#c9ae92', normalMap: matoN, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.96 }),
    choyshab: std({ color: '#f1e9dd', normalMap: matoN, normalScale: new THREE.Vector2(0.12, 0.12), roughness: 0.92 }),
    baxmal: new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, color: '#66170f', roughness: 0.9, sheen: 0.5, sheenRoughness: 0.45, sheenColor: new THREE.Color('#a8402e') }),
    ikat: std({ map: ikat(512, 640, [222, 203, 172], [38, 58, 98]), normalMap: matoN, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.92 }),
    sozana: std({ color: '#f3e6cf', roughness: 0.94 }),
    sozanaY: std({ color: '#f3e6cf', roughness: 0.94 }),
    gilamcha: std({ color: '#b03028', roughness: 0.94 }),
    toqima: std({ color: '#dcc7a8', normalMap: toq, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.97 }),
    yogoch: std({ color: '#ffffff', roughness: 0.42 }),
    oymaY: std({ map: oy, alphaTest: 0.5, roughness: 0.5 }),
    oymaJ: std({ map: oy, alphaTest: 0.5, roughness: 0.32, metalness: 0.85, emissive: new THREE.Color('#5a2f0c'), emissiveIntensity: 0.6 }),
    jez: std({ roughness: 0.28, metalness: 0.9 }),
    jezT: new THREE.MeshStandardMaterial({ color: '#c79a55', roughness: 0.28, metalness: 0.9 }),
    temir: std({ roughness: 0.5, metalness: 0.45 }),
    chinni: std({ map: chin, roughness: 0.12 }),
    loy: std({ roughness: 0.85 }),
    ovqat: std({ roughness: 0.45 }),
    barg: std({ roughness: 0.55 }),
    gul: std({ roughness: 0.75 }),
    oyna: new THREE.MeshStandardMaterial({ color: '#fff0d0', roughness: 0.1, transparent: true, opacity: 0.18, depthWrite: false }),
    chiroq: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.6, 1.8, 1.0) }),
    soya: std({ color: '#fbe9cc', emissive: new THREE.Color('#ffb866'), emissiveIntensity: 1.3, roughness: 1 }),
    nur: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.4, 2.0, 1.5) }),
  };
  sirt(M.mato, 'toqima', { kuch: 0.75, rang: 0.5, gad: 0, k: 1.5 });
  for (const k of ['baxmal', 'gilamcha']) sirt(M[k], 'toqima', { kuch: 0.45, rang: 0.35, gad: 0 });
  for (const k of ['jez', 'jezT', 'temir']) sirt(M[k], 'metall', { kuch: 0.25, rang: 0.2, gad: 1 });
  M.barg.customProgramCacheKey = () => 'uy-barg';
  M.barg.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal * (normal.z < 0.0 ? -1.0 : 1.0));'); };
  const yukla = (nom, mats, opt = {}) => loadPbr(nom, quality).then((s) => mats.forEach((m, i) => { applyPbr(m, s, { repeat: 1, color: '#ffffff', ...(Array.isArray(opt) ? opt[i] : opt) }); })).catch((e) => console.warn('[uy] naqsh', nom, e));
  yukla('a5/sozana', [M.sozana, M.sozanaY], { color: '#d2c6b2' }).then(() => {
    // yostiq: so'zananing hoshiyasiz o'rtasi
    for (const k of ['map', 'normalMap', 'aoMap']) { const t = M.sozanaY[k]; if (!t) continue; t.repeat.set(0.62, 0.6); t.offset.set(0.19, 0.3); }
  });
  yukla('a5/gilam', [M.gilamcha], { color: '#d2c6b2' });
  // yog'och tolasi: rang — vertex rangi, tekstura faqat naqsh beradi
  loadPbr('kitchen_wood', quality).then((s) => applyPbr(M.yogoch, s, { repeat: 1.2, color: '#ffffff', yorug: 2.6 })).catch(() => {});
  return M;
}

/** Yigma natijasi → Mesh'lar guruhi. alohida: nusxalanadigan materiallar (chiroq qalpog'i yonib-o'chadi) */
export function meshlar(map, mats, { alohida = [], soya = true } = {}) {
  const g = new THREE.Group();
  g.userData.alohida = {};
  for (const [nom, geo] of map) {
    let m = mats[nom];
    if (alohida.includes(nom)) m = g.userData.alohida[nom] = m.clone();
    const o = new THREE.Mesh(geo, m);
    o.name = nom;
    o.castShadow = soya && !['nur', 'soya', 'oymaJ'].includes(nom);
    o.receiveShadow = true;
    g.add(o);
  }
  return g;
}

/** 47: gilam materiali (gorizontal) — mebel gilami uchun */
export function gilamMat(quality) {
  const m = new THREE.MeshStandardMaterial({ color: '#a83a30', roughness: 0.96 });
  loadPbr('a5/gilam', quality).then((s) => applyPbr(m, s, { repeat: 1, color: '#c9bda9', normalScale: 1.2 })).catch(() => {});
  return m;
}
