import * as THREE from 'three';
import { wallQuad, tint } from './geometry.js';

// Neon vivesklar. Hamma yozuvlar BITTA atlas teksturada, hamma vivesklar BITTA mesh'da
// (additive, HDR rang → bloom). Ho'l asfaltdagi aksi ham bitta mesh.
// Nomlar o'ylab topilgan yoki umumiy o'zbekcha so'zlar: haqiqiy brendlar ishlatilmaydi.

export const NEON = {
  pink: [1.0, 0.18, 0.55],
  cyan: [0.1, 0.85, 1.0],
  gold: [1.0, 0.62, 0.18],
  green: [0.25, 1.0, 0.45],
  purple: [0.62, 0.3, 1.0],
  red: [1.0, 0.16, 0.12],
  white: [0.95, 0.92, 1.0],
  blue: [0.25, 0.45, 1.0],
};

// [matn, uslub]. Uslub: 'sans' | 'serif' | 'script' | 'wide'. vertical: pichoq vivesk uchun
export const SIGNS = {
  market: ['SUPERMARKET', 'wide'],
  uy18: ['CHINOR  •  1', 'wide'],
  lazzat: ['Lazzat kafe', 'script'],
  oqshom: ['Oqshom', 'script'],
  navroz: ["NAVRO'Z", 'wide'],
  savdo: ['savdo markazi', 'sans'],
  grand: ['GRAND TASHKENT', 'serif'],
  hotel: ['MEHMONXONA', 'wide'],
  choyxona: ['Choyxona 24', 'sans'],
  somsa: ['Somsa markazi', 'script'],
  neon: ['NEON', 'wide'],
  dorixona: ['DORIXONA', 'sans'],
  bahor: ['Bahor gullari', 'script'],
  yulduz: ['Kino YULDUZ', 'wide'],
  shirin: ['Shirinliklar', 'script'],
  osh: ['Osh markazi', 'serif'],
  city: ['TASHKENT CITY', 'wide'],
  park: ['City Park', 'script'],
  kofe: ['Kofe', 'script'],
  open: ['OCHIQ', 'sans'],
  bar: ['Tungi bar', 'script'],
  valyuta: ['VALYUTA', 'sans'],
  sevgi: ['Sevgi', 'script'],
  ipak: ['Ipak ko\'cha', 'serif'],
  kitob: ['Kitob dunyosi', 'serif'],
  sport: ['SPORT', 'wide'],
};

const FONTS = {
  sans: '700 76px system-ui, "Segoe UI", Roboto, sans-serif',
  serif: '700 72px Georgia, "Times New Roman", serif',
  script: 'italic 700 80px "Segoe Script", "Brush Script MT", "Comic Sans MS", cursive',
  wide: '800 74px system-ui, "Segoe UI", Roboto, sans-serif',
};

const COLS = 2;
const ROWS = 16;
const SLOT_W = 512;
const SLOT_H = 128;

function buildAtlas() {
  const c = document.createElement('canvas');
  c.width = SLOT_W * COLS;
  c.height = SLOT_H * ROWS;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  const slots = {};
  Object.entries(SIGNS).forEach(([key, [text, style]], i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x0 = col * SLOT_W;
    const y0 = row * SLOT_H;
    g.save();
    g.beginPath();
    g.rect(x0, y0, SLOT_W, SLOT_H);
    g.clip();
    g.font = FONTS[style];
    if (style === 'wide') g.letterSpacing = '6px';
    const w = g.measureText(text).width;
    const scale = Math.min(1, (SLOT_W - 40) / w);
    g.translate(x0 + SLOT_W / 2, y0 + SLOT_H / 2 + 4);
    g.scale(scale, 1);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Gal (keng, xira) → trubka (oq, ingichka yadro)
    g.shadowColor = 'rgba(255,255,255,0.9)';
    g.shadowBlur = 22;
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillText(text, 0, 0);
    g.shadowBlur = 8;
    g.fillStyle = '#ffffff';
    g.fillText(text, 0, 0);
    g.shadowBlur = 0;
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.strokeText(text, 0, 0);
    g.restore();
    slots[key] = {
      u0: col / COLS,
      v1: 1 - row / ROWS,
      u1: (col + 1) / COLS,
      v0: 1 - (row + 1) / ROWS,
      aspect: Math.min(SLOT_W, w * scale + 40) / SLOT_H,
    };
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, slots };
}

export function createSignSystem() {
  const { tex, slots } = buildAtlas();
  const signGeos = [];
  const reflGeos = [];
  const flickerGeos = [];
  const bladeGeos = [];

  /**
   * Devordagi vivesk.
   * key: SIGNS kaliti; x,y,z: markaz; nx,nz: devordan tashqariga; height: metr; color: NEON.*
   * opts.reflect: yerda aks (ho'l asfalt); opts.flicker: lipillaydi; opts.vertical: pichoq vivesk
   */
  function add(key, x, y, z, nx, nz, height, color, opts = {}) {
    const s = slots[key];
    if (!s) throw new Error(`Vivesk yo'q: ${key}`);
    const rect = [s.u0, s.v0, s.u1, s.v1];
    // Slotning bo'sh joyini kesib, matnga moslaymiz
    const fullAspect = SLOT_W / SLOT_H;
    const used = Math.min(1, s.aspect / fullAspect);
    const du = ((s.u1 - s.u0) * (1 - used)) / 2;
    rect[0] += du;
    rect[2] -= du;
    const width = height * s.aspect;
    const [r, g, b] = color;
    const k = opts.intensity ?? 1;

    let geo;
    let list = opts.flicker ? flickerGeos : signGeos;
    if (opts.vertical) {
      // Pichoq vivesk: devorga perpendikulyar, matn vertikal, ikki tomonlama material
      geo = new THREE.PlaneGeometry(width, height);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, rect[0] + uv.getX(i) * (rect[2] - rect[0]), rect[1] + uv.getY(i) * (rect[3] - rect[1]));
      geo.rotateZ(Math.PI / 2); // matn tik
      geo.rotateY(Math.atan2(-nz, nx)); // qisqa tomoni devordan tashqariga
      geo.translate(x + nx * (height / 2 + 0.25), y, z + nz * (height / 2 + 0.25));
      list = bladeGeos;
    } else {
      geo = wallQuad(x + nx * 0.06, y, z + nz * 0.06, width, height, nx, nz, rect);
    }
    tint(geo, r * k, g * k, b * k);
    list.push(geo);

    if (opts.reflect && !opts.vertical) {
      // Yerdagi aks: vivesk ostidan ko'cha tomon cho'zilgan, teskari matn, uzoq uchi o'chadi
      const len = Math.min(14, y * 1.4 + 3);
      const gq = new THREE.PlaneGeometry(width * 1.05, len);
      gq.rotateX(-Math.PI / 2);
      const uv = gq.attributes.uv;
      const pos = gq.attributes.position;
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < uv.count; i++) {
        const tz = uv.getY(i); // 1 = devor yonida, 0 = uzoq
        uv.setXY(i, rect[0] + uv.getX(i) * (rect[2] - rect[0]), rect[3] - tz * (rect[3] - rect[1])); // devor yonida matn pasti
        const fade = tz * tz;
        col[i * 3] = r * fade;
        col[i * 3 + 1] = g * fade;
        col[i * 3 + 2] = b * fade;
      }
      gq.setAttribute('color', new THREE.BufferAttribute(col, 3));
      gq.rotateY(Math.atan2(nx, nz)); // lokal -Z (devor tomoni) → -n
      gq.translate(x + nx * (len / 2 + 0.3), 0.03, z + nz * (len / 2 + 0.3));
      reflGeos.push(gq);
    }
  }

  const signMat = new THREE.MeshBasicMaterial({
    map: tex,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const flickerMat = signMat.clone();
  const bladeMat = signMat.clone();
  bladeMat.side = THREE.DoubleSide;
  const reflMat = new THREE.MeshBasicMaterial({
    map: tex,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const meshes = [];
  function build(mergeGeometries) {
    for (const [list, mat, name] of [
      [signGeos, signMat, 'signs'],
      [flickerGeos, flickerMat, 'signsFlicker'],
      [bladeGeos, bladeMat, 'signsBlade'],
      [reflGeos, reflMat, 'signReflections'],
    ]) {
      if (!list.length) continue;
      const geo = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.renderOrder = 2;
      m.matrixAutoUpdate = false;
      meshes.push(m);
    }
    return meshes;
  }

  /** night: 0..1, wet: 0..1 (ho'llik), t: vaqt */
  function update(night, wet, t) {
    const base = 0.6 + night * 5.5;
    signMat.color.setScalar(base);
    bladeMat.color.setScalar(base);
    // Lipillash: ba'zan qisqa o'chib-yonadi (eski neon trubka)
    const f = Math.sin(t * 13.0) * Math.sin(t * 7.3 + 1.0) > 0.82 ? 0.15 : 1;
    flickerMat.color.setScalar(base * f);
    reflMat.color.setScalar(night * (0.25 + wet * 0.55));
    reflMat.visible = night > 0.05;
  }

  return { add, build, update, slots };
}
