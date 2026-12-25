import * as THREE from 'three';

// Yaqindagi aniqlik (4K uchun): asosiy tekstura namunaning haqiqiy piksellarida qoladi, ustiga mayda
// takrorlanuvchi relyef qo'shiladi (teri g'ovagi, tosh donasi). Piksel 1 dan ko'p nuqtani qamrasa so'nadi,
// shuning uchun uzoqda na shovqin, na farq bor. Narxi: bitta tekstura o'qish.

const N = 256;
const tayyor = {};

/** Takrorlanadigan shovqin: davri p katak */
function shovqin(p, seed) {
  const h = (x, y) => { const s = Math.sin((((x % p) + p) % p) * 127.1 + (((y % p) + p) % p) * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  return (x, y) => {
    const X = x * p, Y = y * p, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j;
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
}
/** Takrorlanadigan kataklar (Voronoy): eng yaqin va ikkinchi masofa */
function katak(p, seed) {
  const h = (x, y, k) => { const s = Math.sin((((x % p) + p) % p) * 269.5 + (((y % p) + p) % p) * 183.3 + k * 61.3 + seed) * 43758.5453; return s - Math.floor(s); };
  return (x, y) => {
    const X = x * p, Y = y * p, i = Math.floor(X), j = Math.floor(Y);
    let a = 9, b = 9;
    for (let m = -1; m <= 1; m++) for (let n = -1; n <= 1; n++) {
      const d = Math.hypot(i + m + h(i + m, j + n, 1) - X, j + n + h(i + m, j + n, 2) - Y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return [a, b];
  };
}

const BALANDLIK = {
  teri() { // g'ovak chuqurchalari va ular orasidagi mayin chiziqlar
    const c = katak(26, 3), n = shovqin(9, 5);
    return (x, y) => { const [a, b] = c(x, y); return Math.min(1, (b - a) * 2.4) * 0.55 + Math.min(1, a * 2.6) * 0.3 + n(x, y) * 0.25; };
  },
  tosh() { // turli kattalikdagi donalar
    const n1 = shovqin(64, 1), n2 = shovqin(31, 2), n3 = shovqin(11, 3), c = katak(22, 8);
    return (x, y) => n1(x, y) * 0.35 + n2(x, y) * 0.3 + n3(x, y) * 0.2 + Math.min(1, c(x, y)[0] * 1.8) * 0.3;
  },
};

function tekstura(tur) {
  if (tayyor[tur]) return tayyor[tur];
  const f = BALANDLIK[tur]();
  const H = new Float32Array(N * N);
  let orta = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) orta += H[j * N + i] = f(i / N, j / N);
  orta /= N * N;
  const d = new Uint8Array(N * N * 4);
  const q = (i, j) => H[((j + N) % N) * N + ((i + N) % N)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (q(i - 1, j) - q(i + 1, j)) * 2.2, y = (q(i, j - 1) - q(i, j + 1)) * 2.2, k = j * N + i;
    const l = Math.hypot(x, y, 1);
    d.set([(x / l * 0.5 + 0.5) * 255, (y / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, Math.max(0, Math.min(255, 128 + (H[k] - orta) * 200))], k * 4);
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return (tayyor[tur] = t);
}

/**
 * material: normalMap'i bor standart material. tur: 'teri' | 'tosh'; k — asosiy uv'ga nisbatan takror;
 * kuch — relyef; rang — yorug'lik farqi; niqob — shaderdagi 0..1 ifoda (masalan teri niqobi).
 */
export function detal(material, { tur, k, kuch = 0.5, rang = 0.12, niqob = '1.0' }) {
  const oldin = material.onBeforeCompile;
  const kalit = material.customProgramCacheKey.bind(material);
  const eski = kalit();
  material.onBeforeCompile = (sh, r) => {
    oldin?.call(material, sh, r);
    sh.uniforms.uDetal = { value: tekstura(tur) };
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform sampler2D uDetal;\nvoid main() {')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      #ifdef USE_NORMALMAP_TANGENTSPACE
      { vec2 dq = vNormalMapUv * ${k.toFixed(2)};
        float dz = 1.0 - smoothstep( 0.6, 2.2, max( length( dFdx( dq ) ), length( dFdy( dq ) ) ) * ${N}.0 );
        dz *= ${niqob};
        vec4 dt = texture2D( uDetal, dq );
        normal = normalize( normal + tbn * vec3( ( dt.xy * 2.0 - 1.0 ) * ${kuch.toFixed(3)} * dz, 0.0 ) );
        diffuseColor.rgb *= 1.0 + ( dt.a - 0.5 ) * ${rang.toFixed(3)} * dz; }
      #endif`);
  };
  material.customProgramCacheKey = () => `${eski}|detal-${tur}-${k}-${kuch}-${rang}`;
  material.needsUpdate = true;
  return material;
}
