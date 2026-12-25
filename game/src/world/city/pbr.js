import * as THREE from 'three';
import { sifatliTex } from '../../core/navbat.js';

// Fotosurat asosidagi PBR teksturalar (Poly Haven, CC0): albedo + normal + ARM (AO, roughness, metall).
// Telefon (Past/O'rta) 1K, Yuqori/Ultra 2K. Fonda yuklanadi: tayyor bo'lguncha eski material ko'rinadi.

const cache = new Map();
let maxAniso = 8;
export const setPbrAnisotropy = (a) => (maxAniso = Math.min(8, a));

export const pbrSize = (quality) => ((quality.rank ?? 0) >= 2 ? '2k' : '1k');

/** name: public/textures/pbr/<name>_*.webp; resolves {map, normalMap, armMap} */
export function loadPbr(name, quality) {
  // a5/...: A5 namunalaridan (scripts/kocha_tex.mjs), o'lchami namunaning haqiqiy piksellari
  const a5 = name.startsWith('a5/');
  const size = a5 ? ((quality.rank ?? 0) >= 2 ? 'asl' : 'yengil') : pbrSize(quality);
  const key = `${name}_${size}`;
  if (cache.has(key)) return cache.get(key);
  const one = (map, srgb) =>
    sifatliTex(...[size, a5 ? 'yengil' : '1k'].map((s) => `textures/${a5 ? '' : 'pbr/'}${name}_${map}_${s}.webp`)).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = maxAniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
  const p = Promise.all([one('diff', true), one('nor', false), one('arm', false)]).then(([map, normalMap, armMap]) => ({ map, normalMap, armMap }));
  cache.set(key, p);
  return p;
}

/** Oddiy (UV metrda) material uchun: repeat = 1 / tekstura qoplagan metr (uvScale hisobga olingan) */
export function applyPbr(material, set, { repeat = 1, normalScale = 1, aoIntensity = 1, color = null, yorug = 1 } = {}) {
  const clone = (t) => {
    const c = t.clone();
    c.repeat.set(...(Array.isArray(repeat) ? repeat : [repeat, repeat]));
    c.needsUpdate = true;
    return c;
  };
  material.map = clone(set.map);
  material.normalMap = clone(set.normalMap);
  material.normalScale.set(normalScale, normalScale);
  const arm = clone(set.armMap);
  material.roughnessMap = arm;
  material.aoMap = arm;
  material.aoMapIntensity = aoIntensity;
  if (set.metal) material.metalnessMap = arm;
  // yorug: to'q teksturani o'rtacha yorqinligiga bo'lish (aks holda rang ikki marta qorayadi)
  if (color) material.color.set(color).multiplyScalar(yorug);
  material.needsUpdate = true;
  return material;
}
