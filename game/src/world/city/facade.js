import * as THREE from 'three';
import { FACADE_GRID } from './textures.js';

// Fasad shader'i (MeshStandardMaterial.onBeforeCompile): kodda chizilgan fasad teksturasi endi faqat
// derazalar naqshi (shisha, parda, yonib turgan oynalar) uchun ishlatiladi, devor esa:
//  - fotosurat asosidagi PBR tekstura (albedo + normal + ARM), metrda takrorlanadi;
//  - derazalar haqiqiy chuqurlikda ko'rinadi: parallax bilan oyna devordan ~18 sm ichkarida,
//    yon/yuqori/pastki "qiyaliklar" (reveal) ko'rinadi va soyalanadi, rom chetida AO;
//  - deraza tagida qiya tokcha (normal yuqoriga-tashqariga og'gan: yorug'likni ushlaydi) va uning soyasi.
// Hammasi bitta material ichida: draw call qo'shilmaydi, geometriya o'zgarmaydi.
//
// Deraza o'lchamlari textures.js dagi FACADES bilan bir xil (winW, winH; tepasi katakning 0.82 da).

export function upgradeFacade(material, pbr, { winW, winH, bayW = 3.2, floorH = 3.5, texMeters = 2.4, tint = '#ffffff', contrast = -1, depth = 0.18, sill = true, glassMetal = 0.25, rom = null }) {
  const uniforms = {
    uWallMap: { value: pbr.map },
    uWallNor: { value: pbr.normalMap },
    uWallArm: { value: pbr.armMap },
    uWin: { value: new THREE.Vector4((1 - winW) / 2, 0.82 - winH, (1 + winW) / 2, 0.82) },
    uCell: { value: new THREE.Vector2(bayW, floorH) },
    uTexScale: { value: 1 / texMeters },
    uTint: { value: new THREE.Color(tint) },
    uContrast: { value: contrast }, // <0: tekstura rangi o'zi; 0..1: tint rangi + tekstura detali shu kuchda
    uDepth: { value: depth },
    uSill: { value: sill ? 1 : 0 },
    uGlassMetal: { value: glassMetal },
    uRom: { value: new THREE.Color(rom || '#ffffff') },
    uUy: { value: rom ? 1 : 0 }, // 1: rom, parda va xona shaderda chiziladi (A5 51)
  };
  material.userData.facade = uniforms;
  material.defines = { ...(material.defines || {}), FACADE_GRID_N: FACADE_GRID.toFixed(1) };
  material.customProgramCacheKey = () => 'facade-v4';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = fNormal;')
      .replace('#include <emissivemap_fragment>', EMISSIVE);
  };
  material.needsUpdate = true;
  return material;
}

const PARS = /* glsl */ `
  uniform sampler2D uWallMap, uWallNor, uWallArm;
  uniform vec4 uWin;
  uniform vec2 uCell;
  uniform float uTexScale, uDepth, uSill, uGlassMetal, uContrast;
  uniform vec3 uTint, uRom;
  uniform float uUy;
  float fh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
  // Deraza ichi: q — oynadagi nuqta (m), w — oyna o'lchami, d — xonaga kiruvchi nur. rgb = rang, a = parda
  vec4 xona(vec2 q, vec2 w, vec3 d, vec2 id) {
    float h1 = fh(id), h2 = fh(id + 17.0), h3 = fh(id + 31.0);
    vec2 c = q + d.xy / d.z * 0.1;
    float cw = w.x * (0.1 + 0.26 * h1);
    float fold = 0.72 + 0.28 * sin(c.x * 52.0 + 0.8 * sin(c.y * 1.7 + h2 * 6.0));
    vec3 pr = h2 < 0.4 ? vec3(0.86, 0.79, 0.66) : h2 < 0.7 ? vec3(0.9, 0.88, 0.84) : vec3(0.62, 0.42, 0.3);
    if (c.x < cw || c.x > w.x - cw * (0.6 + 0.7 * h3)) return vec4(pr * fold, 1.0);
    if (h3 > 0.62) return vec4(vec3(0.93, 0.92, 0.89) * (0.86 + 0.14 * sin(c.x * 70.0)), 0.75); // tyul
    vec2 lo = vec2(-0.7, -0.9), hi = w + vec2(0.7, 0.45);
    float tx = ((d.x > 0.0 ? hi.x : lo.x) - q.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
    float ty = ((d.y > 0.0 ? hi.y : lo.y) - q.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
    float tz = 3.4 / d.z;
    float t = min(min(tx, ty), tz);
    vec3 p = vec3(q + d.xy * t, d.z * t);
    vec3 dv = h1 < 0.5 ? vec3(0.8, 0.72, 0.6) : vec3(0.72, 0.74, 0.7);
    vec3 r = dv;
    if (t == ty) {
      r = d.y > 0.0 ? vec3(0.88) : vec3(0.42, 0.27, 0.16);
      if (d.y > 0.0 && length(vec2(p.x - w.x * 0.5, p.z - 1.6)) < 0.24) r = vec3(3.0, 2.7, 2.2);
    } else if (t == tz) {
      if (p.y < 1.1 && abs(p.x - w.x * h2) < 0.7) r = vec3(0.34, 0.2, 0.12) * (0.8 + 0.3 * step(0.5, fract(p.x * 2.0)));
      else if (abs(p.y - 1.5) < 0.24 && abs(p.x - w.x * (1.0 - h2)) < 0.34) r = mix(vec3(0.5, 0.3, 0.2), vec3(0.3, 0.45, 0.5), h1);
    }
    return vec4(r * mix(1.0, 0.62, p.z / 3.4), 0.0);
  }
`;

// map_fragment o'rniga: devor/deraza/qiyalik/tokchani hisoblaydi va keyingi bo'laklar uchun
// fRough, fMetal, fNormal, fEmUv, fEmK o'zgaruvchilarini qoldiradi.
const MAP = /* glsl */ `
  vec2 cellUv = vMapUv * FACADE_GRID_N;          // katak birligida (bay × qavat)
  vec2 cellId = floor(cellUv);
  vec2 pm = fract(cellUv) * uCell;                // katak ichida, metrda
  vec2 r0 = uWin.xy * uCell;
  vec2 r1 = uWin.zw * uCell;

  // Ko'rinish vektorining tangent fazodagi ko'rinishi (ekran hosilalaridan, tangent atributisiz)
  vec3 fN = normalize(vNormal);
  vec3 fV = normalize(vViewPosition);             // sirtdan kameraga
  vec3 dpx = dFdx(-vViewPosition);
  vec3 dpy = dFdy(-vViewPosition);
  vec2 dux = dFdx(cellUv * uCell);
  vec2 duy = dFdy(cellUv * uCell);
  vec3 dp2 = cross(dpy, fN);
  vec3 dp1 = cross(fN, dpx);
  vec3 fT = dp2 * dux.x + dp1 * duy.x;
  vec3 fB = dp2 * dux.y + dp1 * duy.y;
  float fInv = inversesqrt(max(max(dot(fT, fT), dot(fB, fB)), 1e-12));
  fT *= fInv;
  fB *= fInv;
  vec3 Vt = vec3(dot(fV, fT), dot(fV, fB), max(dot(fV, fN), 0.08));

  vec2 wallUv = (cellUv * uCell) * uTexScale;
  vec3 wallTex = texture2D(uWallMap, wallUv).rgb;
  vec3 wallCol = wallTex * uTint;
  if (uContrast >= 0.0) {
    // eng kichik mip = teksturaning o'rtacha rangi: dog'lar kuchini cheklaymiz, rang tint'dan
    vec3 avg = textureLod(uWallMap, vec2(0.5), 12.0).rgb;
    float d = dot(wallTex, vec3(0.2126, 0.7152, 0.0722)) / max(dot(avg, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
    wallCol = uTint * mix(1.0, d, uContrast);
  }
  vec3 wallArm = texture2D(uWallArm, wallUv).rgb;
  vec3 wn = texture2D(uWallNor, wallUv).xyz * 2.0 - 1.0;

  vec3 col = wallCol;
  float fRough = wallArm.g;
  float fMetal = 0.0;
  float ao = wallArm.r;
  vec3 fNormal = normalize(fT * wn.x + fB * wn.y + fN * wn.z);
  vec2 fEmUv = vMapUv;
  float fEmK = 0.0;
  vec3 fEm = vec3(0.0);

  bool inHole = pm.x > r0.x && pm.x < r1.x && pm.y > r0.y && pm.y < r1.y;
  if (inHole) {
    // nur oyna tekisligigacha (uDepth ichkarida)
    vec2 hit = pm - Vt.xy / Vt.z * uDepth;
    vec2 m0 = r0 + 0.012;
    vec2 m1 = r1 - 0.012;
    if (hit.x > m0.x && hit.x < m1.x && hit.y > m0.y && hit.y < m1.y) {
      vec2 uvHit = (cellId + hit / uCell) / FACADE_GRID_N;
      vec4 g = texture2D(map, uvHit);
      col = g.rgb;
      fEmUv = uvHit;
      fEmK = 1.0;
      // rom chetlari va tepadagi peshtoq soyasi
      vec2 e = min(hit - r0, r1 - hit);
      float edge = min(e.x, e.y);
      ao = mix(0.45, 1.0, smoothstep(0.0, 0.22, edge)) * mix(0.7, 1.0, smoothstep(0.0, 0.45, r1.y - hit.y));
      fRough = 0.06;
      fMetal = uGlassMetal;
      fNormal = fN;
      if (uUy > 0.5) {
        vec2 q = hit - r0, w = r1 - r0;
        float px = max(length(vec2(dux.x, duy.x)), 0.002) * 0.7;
        float e2 = min(min(q.x, w.x - q.x), min(q.y, w.y - q.y));
        float m = 1.0 - smoothstep(0.06 - px, 0.06 + px, e2);
        m = max(m, 1.0 - smoothstep(0.036 - px, 0.036 + px, abs(q.x - w.x * 0.5)));
        m = max(m, 1.0 - smoothstep(0.024 - px, 0.024 + px, abs(q.y - w.y * 0.7)));
        vec4 x = xona(q, w, vec3(-Vt.xy, Vt.z), cellId);
        float yoniq = step(fh(cellId + 5.0), 0.5) * (0.6 + 0.6 * fh(cellId + 11.0));
        // har xonadonning o'z chirog'i: iliq, oq, sariq, televizor ko'ki
        float ch = fh(cellId + 23.0);
        vec3 chiroq = ch < 0.45 ? vec3(1.15, 0.78, 0.44) : ch < 0.72 ? vec3(1.05, 0.92, 0.72) : ch < 0.9 ? vec3(1.2, 0.66, 0.34) : vec3(0.45, 0.66, 1.05);
        col = mix(mix(x.rgb * 0.09, x.rgb * 0.42, x.a), uRom, m);
        fEm = x.rgb * mix(1.0, 0.7, x.a) * chiroq * yoniq * (1.0 - m);
        fRough = mix(0.05, 0.45, m);
        fMetal *= 1.0 - m;
      }
    } else {
      // qiyalik (reveal): qaysi devoriga tushdi
      vec3 rn;
      float shade;
      if (hit.y <= m0.y) { rn = fB; shade = 0.95; }          // pastki (tokcha usti): yuqoriga qaragan
      else if (hit.y >= m1.y) { rn = -fB; shade = 0.42; }    // yuqori (peshtoq osti)
      else if (hit.x <= m0.x) { rn = fT; shade = 0.7; }
      else { rn = -fT; shade = 0.7; }
      col = wallCol * 0.92;
      ao = shade;
      fNormal = normalize(rn);
      fRough = 0.85;
    }
  } else if (uSill > 0.5 && pm.x > r0.x - 0.06 && pm.x < r1.x + 0.06) {
    float below = r0.y - pm.y;
    if (below >= 0.0 && below < 0.07) {
      // qiya tokcha: ochiq rangli beton, normal yuqoriga va tashqariga
      col = vec3(0.62, 0.6, 0.57);
      fNormal = normalize(fN * 0.55 + fB * 0.85);
      fRough = 0.6;
      ao = 1.0;
    } else if (below >= 0.07 && below < 0.3) {
      ao *= mix(0.6, 1.0, smoothstep(0.07, 0.3, below)); // tokcha soyasi
    }
  }
  diffuseColor.rgb *= col * mix(1.0, ao, 0.85);
`;

const EMISSIVE = /* glsl */ `
  #ifdef USE_EMISSIVEMAP
    totalEmissiveRadiance *= uUy > 0.5 ? fEm : texture2D(emissiveMap, fEmUv).rgb * fEmK;
  #endif
`;

// ---------------------------------------------------------------- vitrinalar: interior mapping
// Birinchi qavat do'kon oynalari ortida "haqiqiy" xona ko'rinadi: nur xona qutisi (orqa devor, yon
// devorlar, pol, shift) bilan kesishtiriladi. Har vitrina o'z rangi, javonlari va mahsulotlari bilan
// (katak raqamidan hash). Xona o'z chirog'i bilan yoritiladi (emissive: shomda kuchayadi), oynada
// esa atrof (IBL) aksi qoladi. Teksturalar o'qilmaydi, faqat matematika: telefon uchun ham arzon.
export function upgradeShopfront(material, { bayW = 4.5, floorH = 4.2, grid = [4, 2], depth = 4.2, gisht } = {}) {
  const uniforms = {
    uShopCell: { value: new THREE.Vector2(bayW, floorH) },
    uShopGrid: { value: new THREE.Vector2(grid[0], grid[1]) },
    uRoomDepth: { value: depth },
    uGisht: { value: gisht.map },
    uGishtNor: { value: gisht.normalMap },
  };
  material.customProgramCacheKey = () => 'shopfront-v2';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHOP_PARS}`)
      .replace('#include <map_fragment>', SHOP_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = sNor;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= sEm;');
  };
  material.needsUpdate = true;
  return material;
}

const SHOP_PARS = /* glsl */ `
  uniform vec2 uShopCell, uShopGrid;
  uniform float uRoomDepth;
  uniform sampler2D uGisht, uGishtNor;
  float sh1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // tovar ranglari: sopol ko'k, moviy, atlas qizil, sariq, yashil, sut rang
  vec3 molRang(float h) {
    if (h < 0.18) return vec3(0.1, 0.22, 0.5);
    if (h < 0.34) return vec3(0.12, 0.48, 0.52);
    if (h < 0.5) return vec3(0.6, 0.13, 0.1);
    if (h < 0.66) return vec3(0.78, 0.5, 0.12);
    if (h < 0.8) return vec3(0.2, 0.38, 0.18);
    return vec3(0.86, 0.8, 0.68);
  }
  float quti(vec2 p, vec2 c, vec2 b) { vec2 q = abs(p - c) - b; return max(q.x, q.y); }
  // vaza silueti: y bo'yicha yarim kenglik
  float vaza(vec2 p, float w, float h) {
    float t = clamp(p.y / h, 0.0, 1.0);
    float r = w * (0.45 + 0.55 * sin(t * 2.6 + 0.25)) * (t > 0.82 ? 0.62 + (t - 0.82) * 1.6 : 1.0);
    return max(abs(p.x) - r, max(-p.y, p.y - h));
  }
  // Maneken: atlas (ikat) naqshli ko'ylak yoki kostyum
  vec4 maneken(vec2 p, float h) {
    float y = p.y;
    if (length((p - vec2(0.0, 1.66)) * vec2(1.25, 1.0)) < 0.105) return vec4(0.82, 0.74, 0.64, 1.0);
    if (y > 1.5 && y < 1.6 && abs(p.x) < 0.045) return vec4(0.82, 0.74, 0.64, 1.0);
    float w = y > 1.05 ? mix(0.15, 0.23, smoothstep(1.05, 1.42, y)) * (y > 1.46 ? 1.0 - (y - 1.46) * 7.0 : 1.0) : mix(0.33, 0.15, smoothstep(0.42, 1.05, y));
    if (y > 0.42 && y < 1.54 && abs(p.x) < w) {
      vec3 a = molRang(h), b = molRang(fract(h * 5.7 + 0.31));
      float z = abs(fract(p.y * 3.2) - 0.5) * 2.0;
      float n = abs(fract(p.x * 5.0 + 0.5) - 0.5) * 2.0;
      vec3 c = mix(a, b, smoothstep(0.42, 0.58, z * 0.6 + n * 0.5));
      if (abs(z - n) < 0.14) c = vec3(0.9, 0.84, 0.7);
      return vec4(c * (0.72 + 0.28 * cos(p.x / w * 1.4)), 1.0);
    }
    if (y > 0.02 && y <= 0.42 && abs(p.x) < 0.018) return vec4(0.12, 0.1, 0.09, 1.0);
    if (y <= 0.04 && abs(p.x) < 0.17) return vec4(0.12, 0.1, 0.09, 1.0);
    return vec4(0.0);
  }
  // Oldingi qatlam (vitrina stoli, manekenlar, kafe stoli). p: x — vitrina ichida (0..w), y — poldan
  vec4 qatlam(vec2 p, float w, float tur, vec2 id) {
    if (tur < 0.4) { // butik
      for (int i = 0; i < 3; i++) {
        float h = sh1(id + float(i) * 3.1);
        vec4 m = maneken(p - vec2(w * (0.2 + 0.3 * float(i)) + (h - 0.5) * 0.25, 0.12), h);
        if (m.a > 0.0) return m;
      }
      if (p.y < 0.12) return vec4(vec3(0.3, 0.19, 0.11) * (0.85 + 0.15 * sin(p.x * 60.0)), 1.0);
    } else if (tur < 0.7) { // sopol va stol chirog'i
      if (p.y < 0.78 && p.y > 0.7) return vec4(0.36, 0.22, 0.12, 1.0);
      if (p.y <= 0.7) return vec4(vec3(0.27, 0.16, 0.09) * (quti(vec2(fract(p.x / 0.9) * 0.9, p.y), vec2(0.45, 0.36), vec2(0.37, 0.26)) > 0.0 ? 1.0 : 0.72), 1.0);
      float n = floor(p.x / 0.52);
      float h = sh1(id + n * 1.7);
      vec2 q = vec2(fract(p.x / 0.52) * 0.52 - 0.26, p.y - 0.78);
      if (h > 0.8) { // stol chirog'i
        if (q.y > 0.26 && q.y < 0.5 && abs(q.x) < 0.19 - (q.y - 0.26) * 0.34) return vec4(3.4, 2.4, 1.3, 1.0);
        if (vaza(q, 0.07, 0.26) < 0.0) return vec4(0.62, 0.45, 0.16, 1.0);
      } else if (vaza(q, 0.1 + 0.07 * h, 0.26 + 0.34 * h) < 0.0) {
        vec3 c = mix(vec3(0.88, 0.86, 0.8), molRang(h * 0.5), step(0.35, fract(q.y * 9.0 + 0.5 * sin(q.x * 40.0))));
        return vec4(c * (0.6 + 0.4 * cos(q.x * 9.0)) + 0.08, 1.0);
      }
    } else { // kafe: stol, stul, gul
      float n = floor(p.x / 1.9);
      vec2 q = vec2(fract(p.x / 1.9) * 1.9 - 0.95, p.y);
      if (abs(q.x) < 0.42 && q.y > 0.7 && q.y < 0.75) return vec4(0.5, 0.3, 0.15, 1.0);
      if (abs(q.x) < 0.03 && q.y < 0.7) return vec4(0.1, 0.08, 0.07, 1.0);
      if (vaza(q - vec2(0.0, 0.75), 0.045, 0.13) < 0.0) return vec4(0.8, 0.85, 0.85, 1.0);
      if (length(q - vec2(0.0, 0.97)) < 0.1 + 0.012 * sin(atan(q.y - 0.97, q.x) * 9.0)) return vec4(0.88, 0.9, 0.78, 1.0);
      vec2 c = vec2(abs(q.x) - 0.68, q.y);
      if (abs(c.x) < 0.2 && abs(c.y - 0.45) < 0.03) return vec4(0.32, 0.17, 0.08, 1.0);
      if (abs(length((c - vec2(0.13, 0.66)) * vec2(1.6, 0.85)) - 0.2) < 0.02 && c.y > 0.45) return vec4(0.32, 0.17, 0.08, 1.0);
      if (c.y < 0.45 && abs(abs(c.x) - 0.17 - (0.45 - c.y) * 0.07) < 0.016) return vec4(0.26, 0.14, 0.07, 1.0);
    }
    return vec4(0.0);
  }
`;

const SHOP_MAP = /* glsl */ `
  vec2 sCellUv = vMapUv * uShopGrid;
  vec2 sId = floor(sCellUv);
  vec2 sp = fract(sCellUv) * uShopCell;
  vec2 g0 = vec2(0.34, 0.42);
  vec2 g1 = vec2(uShopCell.x - 0.34, 3.4);
  vec3 sN = normalize(vNormal);
  vec3 sV = normalize(vViewPosition);
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  vec2 dux = dFdx(sCellUv * uShopCell), duy = dFdy(sCellUv * uShopCell);
  vec3 dp2 = cross(dpy, sN), dp1 = cross(sN, dpx);
  vec3 T = dp2 * dux.x + dp1 * duy.x;
  vec3 B = dp2 * dux.y + dp1 * duy.y;
  float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
  T *= inv; B *= inv;
  float spx = max(length(vec2(dux.x, duy.x)), 0.002) * 0.7;
  // devor: g'isht ustun, granit poydevor, tosh karniz
  vec2 gUv = sCellUv * uShopCell / 0.96;
  vec3 sCol = texture2D(uGisht, gUv).rgb;
  vec3 gn = texture2D(uGishtNor, gUv).xyz * 2.0 - 1.0;
  vec3 sNor = normalize(T * gn.x + B * gn.y + sN * gn.z);
  float sRough = 0.85;
  float sMetal = 0.0;
  vec3 sEm = vec3(0.0);
  if (sp.y < 0.3) { sCol = vec3(0.4, 0.38, 0.36) * (0.86 + 0.28 * sh1(floor(sp * 90.0))); sNor = sN; sRough = 0.6; }
  else if (sp.y > 3.72) { sCol = vec3(0.62, 0.58, 0.51) * (sp.y > 3.8 && sp.y < 3.84 ? 0.55 : 1.0); sNor = sN; sRough = 0.75; }
  else if (sp.y < 0.42 && sp.x > g0.x - 0.08 && sp.x < g1.x + 0.08) { sCol = vec3(0.58, 0.55, 0.5); sNor = normalize(sN + B * 0.5); }
  if (sp.x > g0.x && sp.x < g1.x && sp.y > g0.y && sp.y < g1.y) {
    vec3 d = -vec3(dot(sV, T), dot(sV, B), max(dot(sV, sN), 0.05)); // xona ichiga
    d.z = -d.z;
    vec2 cs = sp + d.xy / d.z * 0.1; // oyna devordan 10 sm ichkarida
    // rom: qora temir, uch tabaqa, tepada mayda katak
    vec2 w = g1 - g0, q = cs - g0;
    float e = min(min(q.x, w.x - q.x), min(q.y, w.y - q.y));
    float u3 = w.x / 3.0;
    float vx = abs(mod(q.x + u3 * 0.5, u3) - u3 * 0.5);
    float m = 1.0 - smoothstep(0.075 - spx, 0.075 + spx, e);
    m = max(m, 1.0 - smoothstep(0.032 - spx, 0.032 + spx, vx));
    m = max(m, 1.0 - smoothstep(0.032 - spx, 0.032 + spx, abs(q.y - 2.22)));
    if (q.y > 2.22) {
      float u9 = u3 / 2.0;
      m = max(m, 1.0 - smoothstep(0.012 - spx * 0.6, 0.012 + spx, abs(mod(q.x + u9 * 0.5, u9) - u9 * 0.5)));
      m = max(m, 1.0 - smoothstep(0.012 - spx * 0.6, 0.012 + spx, abs(q.y - 2.58)));
    }
    float hsh = sh1(floor(sId * 0.5) + 3.7); // yonma-yon ikki vitrina — bitta do'kon
    float bx = mod(sId.x, 2.0) * uShopCell.x;
    vec3 wall = hsh < 0.4 ? vec3(0.66, 0.56, 0.44) : hsh < 0.7 ? vec3(0.42, 0.28, 0.17) : vec3(0.5, 0.24, 0.17);
    vec2 r0 = vec2(-bx, 0.05), r1 = vec2(uShopCell.x * 2.0 - bx, 3.55);
    float tx = ((d.x > 0.0 ? r1.x : r0.x) - cs.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
    float ty = ((d.y > 0.0 ? r1.y : r0.y) - cs.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
    float tz = uRoomDepth / d.z;
    float t = min(min(tx, ty), tz);
    vec2 h = cs + d.xy * t;
    float z = d.z * t;
    vec3 room;
    if (t == ty) {
      if (d.y < 0.0) room = vec3(0.4, 0.25, 0.14) * (0.75 + 0.35 * sh1(vec2(floor(h.x * 6.0), floor(z * 1.1 + sh1(vec2(floor(h.x * 6.0), 1.0)))))) * (fract(h.x * 6.0) < 0.05 ? 0.6 : 1.0);
      else room = vec3(0.34, 0.25, 0.17) * (fract(z * 1.2) < 0.16 ? 0.55 : 1.0);
    } else {
      // orqa va yon devorlar: yog'och javonlar, tovarlar
      vec2 s = vec2(t == tz ? h.x + bx : z, h.y - 0.05);
      room = wall * (hsh >= 0.7 ? (fract(s.y * 13.0) < 0.12 || fract(s.x * 4.2 + 0.5 * floor(s.y * 13.0)) < 0.05 ? 0.75 : 1.0) : 1.0);
      if (s.y > 0.75 && s.y < 2.65 && fract(s.x / 3.0) < 0.86) {
        float ry = (s.y - 0.75) / 0.475;
        vec2 k = vec2(floor(s.x / 0.24), floor(ry));
        vec2 o = vec2(fract(s.x / 0.24) * 0.24 - 0.12, fract(ry) * 0.475 - 0.03);
        float c = sh1(k + sId.y * 9.0 + hsh);
        room = vec3(0.17, 0.1, 0.06) * (0.7 + 0.5 * fract(ry));
        if (o.y < 0.0) room = vec3(0.45, 0.28, 0.15);
        else if (c > 0.16) {
          bool bor = c > 0.6 ? vaza(o, 0.05 + 0.05 * fract(c * 7.0), 0.16 + 0.16 * fract(c * 11.0)) < 0.0
            : quti(o, vec2(0.0, 0.11), vec2(0.075 + 0.03 * fract(c * 9.0), 0.11 - 0.05 * fract(c * 5.0))) < 0.0;
          if (bor) room = molRang(fract(c * 13.7)) * (0.7 + 0.5 * cos(o.x * 11.0));
        }
      } else if (s.y <= 0.75) room = wall * 0.5 * (fract(s.x / 0.75) < 0.05 ? 0.6 : 1.0);
      // devor chiroqlari yorug'i
      room *= 0.75 + 0.8 * exp(-3.0 * pow(length(vec2(fract(s.x / 1.5) * 1.5 - 0.75, (s.y - 2.75) * 0.7)), 2.0));
    }
    room *= mix(1.05, 0.6, clamp(z / uRoomDepth, 0.0, 1.0));
    // osma chiroqlar (jez qalpoq), 1.9 m ichkarida
    vec2 lp = cs + d.xy / d.z * 1.9;
    float ln = floor((lp.x + bx) / 1.5);
    vec2 lq = vec2(fract((lp.x + bx) / 1.5) * 1.5 - 0.75, lp.y - 2.35 - 0.16 * sh1(vec2(ln, hsh)));
    if (t * d.z > 1.9 && lp.x > r0.x && lp.x < r1.x) {
      if (abs(lq.x) < 0.007 && lq.y > 0.1) room = vec3(0.04);
      if (lq.y > 0.0 && lq.y < 0.17 && abs(lq.x) < 0.22 * sqrt(max(1.0 - lq.y / 0.17, 0.0)) + 0.02) room = vec3(0.75, 0.45, 0.14) * (0.6 + 0.8 * exp(-60.0 * pow(lq.x - 0.05, 2.0)));
      if (abs(lq.x) < 0.19 && lq.y > -0.035 && lq.y <= 0.0) room = vec3(5.0, 3.6, 1.9);
      room += vec3(0.5, 0.32, 0.14) * exp(-9.0 * dot(lq, lq)) * 0.7;
    }
    // vitrina oldi: maneken, sopol yoki kafe stoli, 0.75 m ichkarida
    vec2 op = cs + d.xy / d.z * 0.75;
    if (t * d.z > 0.75 && op.x > 0.12 && op.x < uShopCell.x - 0.12) {
      vec4 o = qatlam(op - vec2(0.12, 0.05), uShopCell.x - 0.24, hsh, sId);
      if (o.a > 0.0) room = o.rgb;
    }
    float ao = mix(0.35, 1.0, smoothstep(0.0, 0.3, e));
    sEm = room * vec3(1.12, 0.92, 0.7) * 0.85 * ao * (1.0 - m);
    sCol = mix(vec3(0.015), vec3(0.035, 0.037, 0.04), m);
    sNor = sN;
    sRough = mix(0.04, 0.45, m);
    sMetal = mix(0.3, 0.4, m);
  }
  diffuseColor.rgb *= sCol;
`;
