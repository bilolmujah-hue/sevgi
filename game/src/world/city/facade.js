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

export function upgradeFacade(material, pbr, { winW, winH, bayW = 3.2, floorH = 3.5, texMeters = 2.4, tint = '#ffffff', contrast = -1, depth = 0.18, sill = true, glassMetal = 0.25 }) {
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
  };
  material.userData.facade = uniforms;
  material.defines = { ...(material.defines || {}), FACADE_GRID_N: FACADE_GRID.toFixed(1) };
  material.customProgramCacheKey = () => 'facade-v2';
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
  uniform vec3 uTint;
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
    totalEmissiveRadiance *= texture2D(emissiveMap, fEmUv).rgb * fEmK;
  #endif
`;

// ---------------------------------------------------------------- vitrinalar: interior mapping
// Birinchi qavat do'kon oynalari ortida "haqiqiy" xona ko'rinadi: nur xona qutisi (orqa devor, yon
// devorlar, pol, shift) bilan kesishtiriladi. Har vitrina o'z rangi, javonlari va mahsulotlari bilan
// (katak raqamidan hash). Xona o'z chirog'i bilan yoritiladi (emissive: shomda kuchayadi), oynada
// esa atrof (IBL) aksi qoladi. Teksturalar o'qilmaydi, faqat matematika: telefon uchun ham arzon.
export function upgradeShopfront(material, { bayW = 4.5, floorH = 4.2, grid = [4, 2], depth = 4.5 } = {}) {
  const uniforms = {
    uShopCell: { value: new THREE.Vector2(bayW, floorH) },
    uShopGrid: { value: new THREE.Vector2(grid[0], grid[1]) },
    uRoomDepth: { value: depth },
  };
  material.customProgramCacheKey = () => 'shopfront-v1';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHOP_PARS}`)
      .replace('#include <map_fragment>', SHOP_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= sEm;');
  };
  material.needsUpdate = true;
  return material;
}

const SHOP_PARS = /* glsl */ `
  uniform vec2 uShopCell, uShopGrid;
  uniform float uRoomDepth;
  float sh1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 shopPal(float h) {
    if (h < 0.2) return vec3(0.85, 0.78, 0.68);   // iliq bej
    if (h < 0.4) return vec3(0.92, 0.92, 0.9);    // oq
    if (h < 0.6) return vec3(0.55, 0.62, 0.7);    // ko'kish
    if (h < 0.8) return vec3(0.75, 0.6, 0.5);     // yog'och
    return vec3(0.35, 0.33, 0.36);                // to'q (butik)
  }
`;

const SHOP_MAP = /* glsl */ `
  vec4 sBase = texture2D(map, vMapUv);
  vec2 sCellUv = vMapUv * uShopGrid;
  vec2 sId = floor(sCellUv);
  vec2 sp = fract(sCellUv) * uShopCell;
  vec2 g0 = vec2(0.0625, 0.047) * uShopCell;
  vec2 g1 = vec2(0.9375, 0.828) * uShopCell;
  vec3 sCol = sBase.rgb;
  float sRough = 0.45;
  float sMetal = 0.2;
  vec3 sEm = vec3(0.0);
  if (sp.x > g0.x && sp.x < g1.x && sp.y > g0.y && sp.y < g1.y) {
    // ko'rinish vektori tangent fazoda (facade bilan bir xil usul)
    vec3 sN = normalize(vNormal);
    vec3 sV = normalize(vViewPosition);
    vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
    vec2 dux = dFdx(sCellUv * uShopCell), duy = dFdy(sCellUv * uShopCell);
    vec3 dp2 = cross(dpy, sN), dp1 = cross(sN, dpx);
    vec3 T = dp2 * dux.x + dp1 * duy.x;
    vec3 B = dp2 * dux.y + dp1 * duy.y;
    float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
    T *= inv; B *= inv;
    vec3 d = -vec3(dot(sV, T), dot(sV, B), max(dot(sV, sN), 0.05)); // xona ichiga
    d.z = -d.z;
    float tx = ((d.x > 0.0 ? g1.x : g0.x) - sp.x) / d.x;
    float ty = ((d.y > 0.0 ? g1.y : g0.y) - sp.y) / d.y;
    float tz = uRoomDepth / d.z;
    float t = min(min(tx, ty), tz);
    vec2 h = sp + d.xy * t;
    float z = d.z * t;
    float hsh = sh1(sId + 3.7);
    vec3 wall = shopPal(hsh);
    vec3 room;
    if (t == tz) {
      // orqa devor: javonlar va mahsulotlar
      room = wall;
      float row = (h.y - g0.y) * 1.7;
      if (fract(row) < 0.1 && h.y < g1.y - 0.6) room = vec3(0.25);
      else if (h.y < g1.y - 0.7) {
        float c = sh1(vec2(floor(h.x * 5.0), floor(row)) + sId * 7.0);
        if (c > 0.35) room = mix(wall, shopPal(fract(c * 7.3)) * (0.6 + 0.6 * fract(c * 13.1)), 0.85);
      }
    } else if (t == ty) {
      if (d.y < 0.0) {
        vec2 tile = floor(vec2(h.x, z) * 1.6);
        room = mix(vec3(0.42, 0.4, 0.38), vec3(0.6, 0.58, 0.55), mod(tile.x + tile.y, 2.0)) * 0.9;
      } else {
        room = vec3(0.8);
        vec2 lp = fract(vec2(h.x * 0.6, z * 0.5));
        if (lp.x > 0.3 && lp.x < 0.7 && lp.y > 0.35 && lp.y < 0.65) room = vec3(6.0, 5.6, 5.0); // shift chiroqlari
      }
    } else {
      room = wall * 0.8;
      float row = (h.y - g0.y) * 1.7;
      if (fract(row) < 0.1 && h.y < g1.y - 0.6) room = vec3(0.22);
    }
    // chuqurlikda xira (yorug'lik chiroqlar ostida), manekenlar/stellajlar silueti
    room *= mix(1.0, 0.55, clamp(z / uRoomDepth, 0.0, 1.0));
    float hm = sh1(sId + 11.0);
    if (hm > 0.45 && t == tz) {
      float mx = g0.x + (g1.x - g0.x) * (0.3 + 0.4 * hm);
      if (abs(h.x - mx) < 0.25 && h.y < g0.y + 1.7) room *= 0.35; // ichkaridagi peshtaxta/mijoz silueti
    }
    sEm = room * 0.6;
    sCol = vec3(0.02);
    sRough = 0.05;
    sMetal = 0.35;
  }
  diffuseColor.rgb *= sCol;
`;
