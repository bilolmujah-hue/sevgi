import { keyin, kechTex } from '../core/navbat.js';
import * as THREE from 'three';
import { SPECS } from './specs.js';

// A5 namunalaridan qurilgan mashinalar (scripts/mashina.mjs): kuzov, shisha, chiroqlar — tayyor
// geometriya, hammasining rangi bitta atlasda. Atlas A kanali: 0 = teshik (deraza, g'ildirak o'rni),
// 0.5 = detal (chiroq, panjara, salon), 1 = bo'yoq (instansiya rangi).

const YOL = 'models/mashina/';
const TART = ['taksi', 'sedan', 'avtobus', 'sport', 'hashamat', 'elektr']; // atlasdagi joyi (3×2)
/** O'yindagi model → qaysi kuzov (nomlar va do'kon narxlari o'zgarmaydi) */
const KUZOV = { taxi: 'taksi', gentra: 'taksi', spark: 'taksi', nexia: 'sedan', cobalt: 'sedan', bus: 'avtobus', sport: 'sport', hashamat: 'hashamat', elektr: 'elektr', malibu: 'elektr' };

export const carModels = new Map(); // model id → { body:[LOD0, LOD1], glass:[..], front, rear, sign, disk, uv0 }
export const atlasCell = (n) => [(TART.indexOf(n) % 3) / 3, Math.floor(TART.indexOf(n) / 3) / 2];

function geometriya(buf, [off, nv, nt, siz], cell, kerak, belgi) {
  if (siz && !belgi) nt = siz; // tomdagi taksi belgisi indekslar oxirida
  const src = new Float32Array(buf, off, nv * 11);
  const at = (k, o) => {
    const a = new Float32Array(nv * k);
    for (let i = 0; i < nv; i++) for (let j = 0; j < k; j++) a[i * k + j] = src[i * 11 + o + j];
    return a;
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at(3, 0), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(at(3, 3), 3));
  if (kerak) {
    for (const [n, o] of [['uv', 6], ['aUv2', 8]]) {
      const a = at(2, o);
      for (let i = 0; i < nv; i++) {
        a[i * 2] = cell[0] + a[i * 2] / 3;
        a[i * 2 + 1] = cell[1] + a[i * 2 + 1] / 2;
      }
      g.setAttribute(n, new THREE.BufferAttribute(a, 2));
    }
    g.setAttribute('aYon', new THREE.BufferAttribute(at(1, 10), 1));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3).fill(1), 3));
  }
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(new Uint16Array(buf, off + src.length * 4, nt * 3)), 1));
  return g;
}

const toldi = [];
/** Kuzov geometriyasi kelganda chaqiriladi */
let keldi = false;
export const mashinaKelganda = (f) => (keldi ? f() : toldi.push(f));

/** Yuklash; muvaffaqiyatsiz bo'lsa eski protsedural mashinalar qoladi */
export async function loadCarModels() {
  const man = await (await fetch(YOL + 'mashina.json')).json();
  // avval faqat o'lchamlar (json): joy ajratiladi, haqiqiy geometriya fonda shu obyektlarga to'ldiriladi
  const kuz = {};
  for (const n of TART) if (man[n]) kuz[n] = new ArrayBuffer(Math.max(...Object.values(man[n].qism).map(([off, nv, nt, siz]) => off + nv * 44 + Math.max(nt, siz || 0) * 6 + 8)));
  const quruvchi = [];
  keyin(() => Promise.all(
    TART.filter((n) => man[n]).map(async (n) => {
      const r = await fetch(`${YOL}${n}.bin`);
      if (!r.ok) throw new Error(`${n}.bin ${r.status}`);
      kuz[n] = await r.arrayBuffer();
    }),
  ).then(() => {
    for (const f of quruvchi) f();
    keldi = true;
    for (const f of toldi) f();
  })).catch((e) => console.warn('Mashina modellari yuklanmadi', e));
  for (const [id, n] of Object.entries(KUZOV)) {
    const m = man[n];
    if (!m || !SPECS[id]) continue;
    const cell = atlasCell(n);
    const belgi = id === 'taxi' || id === 'bus';
    const q = (k, uv) => {
      if (!m.qism[k]) return null;
      const qur = () => geometriya(kuz[n], m.qism[k], cell, uv, belgi);
      const g = qur();
      quruvchi.push(() => {
        const y = qur();
        for (const [nom, a] of Object.entries(y.attributes)) g.attributes[nom].array.set(a.array);
        g.index.array.set(y.index.array);
        g.boundingBox = g.boundingSphere = null;
      });
      return g;
    };
    carModels.set(id, { kuzov: n, body: [q('body0', true), q('body1', true)], glass: [q('glass0'), q('glass1')], front: q('front0', true), rear: q('rear0', true), sign: belgi ? q('sign0', true) : null, disk: m.disk, cell });
    // o'lchamlar modeldan: fizika, o'tirish joyi va g'ildiraklar shunga mos
    const s = SPECS[id];
    Object.assign(s, { len: m.uz, w: m.w, h: m.h, clear: Math.max(0.18, m.past), r: m.r, track: m.w - (n === 'avtobus' ? 0.36 : 0.25), wheelZ: m.g });
    if (n !== 'avtobus') Object.assign(s, { floor: m.past + 0.03, seats: [{ x: 0.37, y: 0.17, z: -0.12 }, { x: -0.37, y: 0.17, z: -0.12 }] });
  }
}

export function loadCarAtlas(quality, aniso = 4) {
  const t = kechTex(`${YOL}atlas_${(quality.rank ?? 0) >= 2 ? 'asl' : 'yengil'}.webp`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.premultiplyAlpha = false;
  t.anisotropy = aniso;
  return t;
}

/** Chiroqlar: yorug'lik atlasdagi linza naqshi bo'yicha; bo'yoqqa tushgan joyi o'chadi. Kuzov ustida 4 sm oldinda chiziladi */
export function carLightMaterial(atlas) {
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAtlas = { value: atlas };
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute vec2 aUv2;\nvarying vec2 vU2;\nvoid main() {\n vU2 = aUv2;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n mvPosition.xyz -= normalize(mvPosition.xyz) * 0.04;\n gl_Position = projectionMatrix * mvPosition;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform sampler2D uAtlas;\nvarying vec2 vU2;\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 lt = texture2D(uAtlas, vU2);
        float lm = max(lt.r, max(lt.g, lt.b));
        diffuseColor.rgb *= (1.0 - smoothstep(0.62, 0.88, lt.a)) * (0.05 + 1.15 * lm);`);
  };
  mat.customProgramCacheKey = () => 'mashina-chiroq-1';
  return mat;
}

/** Kuzov materiali: ikki proyeksiya (yon, old/orqa) normalga qarab aralashadi */
export function carBodyMaterial(atlas, quality) {
  const yuqori = (quality.rank ?? 0) >= 2;
  const mat = yuqori ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial();
  mat.vertexColors = true;
  mat.roughness = 0.4;
  mat.metalness = 0;
  mat.side = THREE.DoubleSide;
  mat.shadowSide = THREE.FrontSide;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAtlas = { value: atlas };
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec2 aUv2;\nattribute float aYon;\nvarying vec2 vU1;\nvarying vec2 vU2;\nvarying float vYon;\nvoid main() {\n vU1 = uv; vU2 = aUv2; vYon = aYon;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform sampler2D uAtlas;\nvarying vec2 vU1;\nvarying vec2 vU2;\nvarying float vYon;\nfloat gBoyoq;\nvoid main() {')
      .replace(
        '#include <color_fragment>',
        `{
          vec4 t = mix(texture2D(uAtlas, vU2), texture2D(uAtlas, vU1), smoothstep(0.4, 0.6, vYon));
          if (t.a < 0.25) discard;
          gBoyoq = smoothstep(0.62, 0.88, t.a);
          diffuseColor.rgb = t.rgb * mix(vec3(1.0), vColor.rgb, gBoyoq);
          if (!gl_FrontFacing) { diffuseColor.rgb = vec3(0.012); gBoyoq = 0.0; } // kuzov ichi — to'q qoplama
        }`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.55, roughness, gBoyoq);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.25 * gBoyoq;');
    if (yuqori) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= gl_FrontFacing ? 0.35 + 0.65 * gBoyoq : 0.0;');
  };
  mat.customProgramCacheKey = () => 'mashina-kuzov-1';
  return mat;
}
