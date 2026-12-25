import * as THREE from 'three';

// Material tabiati: har turning o'z mayda relyefi, tusi va yaltirashi bor (yog'och tolasi, mato to'qimasi,
// silliqlangan metall izi, suvoq, sirli bo'yoq). Dunyo koordinatasidan proyeksiya qilinadi: UV kerak emas,
// shuning uchun oddiy qutilarda ham ishlaydi. Uzoqda mipmap o'zi tekislaydi. Narxi: ikkita tekstura o'qish.

const N = 256;
const h2 = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Takrorlanadigan shovqin: u bo'ylab pu, v bo'ylab pv katak */
const shovqin = (pu, pv, s) => (u, v) => {
  const X = u * pu, Y = v * pv, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j;
  const p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), h = (m, n) => h2(((m % pu) + pu) % pu, ((n % pv) + pv) % pv, s);
  return (h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q;
};

// m — bitta bo'lak necha metr; tik — relyef keskinligi; f(u, v) → balandlik 0..1 (tola u bo'ylab)
const TUR = {
  yogoch: { m: 0.62, tik: 2.2, yasa() {
    const e = shovqin(2, 7, 1), t = shovqin(5, 90, 2), g = shovqin(16, 128, 3);
    return (u, v) => { const hal = 0.5 + 0.5 * Math.sin((v * 13 + e(u, v) * 2.6) * Math.PI * 2); return 0.36 * hal + 0.36 * t(u, v) + 0.28 * (g(u, v) > 0.3 ? 1 : 0.15); };
  } },
  toqima: { m: 0.075, tik: 2.6, yasa() {
    const n = shovqin(32, 32, 4);
    return (u, v) => {
      const X = u * 24, Y = v * 24, ust = (Math.floor(X) + Math.floor(Y)) % 2, a = Math.sin((X % 1) * Math.PI), b = Math.sin((Y % 1) * Math.PI);
      return (ust ? a * (0.55 + 0.45 * b) : b * (0.55 + 0.45 * a)) * 0.8 + n(u, v) * 0.2;
    };
  } },
  metall: { m: 0.24, tik: 0.8, yasa() {
    const a = shovqin(3, 128, 5), b = shovqin(9, 64, 6), k = shovqin(4, 4, 7);
    return (u, v) => 0.5 * a(u, v) + 0.3 * b(u, v) + 0.2 * k(u, v);
  } },
  suvoq: { m: 0.9, tik: 1.5, yasa() {
    const a = shovqin(9, 9, 8), b = shovqin(26, 26, 9), c = shovqin(90, 90, 10);
    return (u, v) => 0.5 * a(u, v) + 0.32 * b(u, v) + 0.18 * c(u, v);
  } },
  boyoq: { m: 0.5, tik: 0.7, yasa() {
    const a = shovqin(5, 5, 11), b = shovqin(42, 42, 12);
    return (u, v) => 0.55 * a(u, v) + 0.45 * b(u, v);
  } },
};
const tayyor = {};
function tekstura(tur) {
  if (tayyor[tur]) return tayyor[tur];
  const f = TUR[tur].yasa(), tik = TUR[tur].tik, H = new Float32Array(N * N);
  let orta = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) orta += H[j * N + i] = f((i + 0.5) / N, (j + 0.5) / N);
  orta /= N * N;
  const q = (i, j) => H[((j + N) % N) * N + ((i + N) % N)], d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (q(i - 1, j) - q(i + 1, j)) * tik, y = (q(i, j - 1) - q(i, j + 1)) * tik, l = Math.hypot(x, y, 1), k = j * N + i;
    d.set([(x / l) * 127 + 128, (y / l) * 127 + 128, 255, Math.max(0, Math.min(255, 128 + (H[k] - orta) * 230))], k * 4);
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

function ula(m, kalit, almash) {
  const oldin = m.onBeforeCompile, eski = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => { oldin?.call(m, sh, r); almash(sh); };
  m.customProgramCacheKey = () => `${eski()}|${kalit}`;
  m.needsUpdate = true;
  return m;
}

/**
 * tur: yogoch | toqima | metall | suvoq | boyoq. kuch — relyef, rang — tus farqi, gad — yaltirash farqi,
 * k — bo'lak kattaligi (1 = turning o'zi).
 */
export function sirt(m, tur, { kuch = 0.5, rang = 0.3, gad = 0.4, k = 1 } = {}) {
  if (m.userData.sirt) return m;
  m.userData.sirt = tur;
  const o = 1 / (TUR[tur].m * k);
  return ula(m, `sirt-${tur}-${kuch}-${rang}-${gad}-${k}`, (sh) => {
    sh.uniforms.uSirt = { value: tekstura(tur) };
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform sampler2D uSirt;\nvoid main() {')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      { vec3 sP = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
        vec3 sN = abs( inverseTransformDirection( nonPerturbedNormal, viewMatrix ) ), sX = dFdx( sP ), sY = dFdy( sP );
        vec3 sT = vec3( 0.0, 0.0, 1.0 ), sB = vec3( 0.0, 1.0, 0.0 );
        vec2 su = sP.zy, sa = sX.zy, sb = sY.zy;
        if ( sN.y > sN.x && sN.y > sN.z ) { sB = vec3( 1.0, 0.0, 0.0 ); su = sP.zx; sa = sX.zx; sb = sY.zx; }
        else if ( sN.z > sN.x ) { sT = vec3( 1.0, 0.0, 0.0 ); su = sP.xy; sa = sX.xy; sb = sY.xy; }
        float so = ${o.toFixed(4)};
        vec4 st = textureGrad( uSirt, su * so, sa * so, sb * so );
        // katta miqyosdagi xilma-xillik: takror ko'zga tashlanmaydi
        float sk = textureGrad( uSirt, su * so * 0.137 + 0.31, sa * so * 0.137, sb * so * 0.137 ).a - 0.5;
        vec2 sd = ( st.xy * 2.0 - 1.004 ) * ${kuch.toFixed(3)};
        normal = normalize( normal + mat3( viewMatrix ) * ( sT * sd.x + sB * sd.y ) );
        float sh = st.a - 0.5 + sk * ${tur === 'toqima' ? '0.0' : '0.6'};
        diffuseColor.rgb *= 1.0 + sh * ${rang.toFixed(3)};
        roughnessFactor = clamp( roughnessFactor * ( 1.0 - sh * ${gad.toFixed(3)} ), 0.04, 1.0 ); }`);
  });
}

/** Rasmning o'zidan relyef: chok va reyka oralig'i chuqurroq, shu yerda yaltirash ham uziladi */
export function chok(m, kuch = 1.5) {
  if (m.map && !m.normalMap) { m.bumpMap = m.map; m.bumpScale = kuch; m.needsUpdate = true; }
  return m;
}

/** Shisha: tik qaraganda tiniq, qiya qaraganda xonani aks ettiradi; diagonal yorug' yo'llar */
export function shisha(m) {
  if (m.userData.sirt) return m;
  m.userData.sirt = 'shisha';
  return ula(m, 'shisha', (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      { vec3 sP = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
        float fr = pow( 1.0 - abs( dot( normalize( vViewPosition ), normal ) ), 3.0 );
        float d = ( sP.x + sP.z ) * 1.1 + sP.y * 0.9 - ( cameraPosition.x + cameraPosition.z ) * 0.35;
        float yol = smoothstep( 0.72, 0.8, sin( d * 2.3 ) ) * ( 1.0 - smoothstep( 0.93, 0.97, sin( d * 2.3 ) ) * 0.7 );
        vec3 xona = reflectedLight.indirectDiffuse / max( diffuseColor.rgb, vec3( 0.05 ) );
        outgoingLight += xona * ( 0.55 * fr + 0.5 * yol );
        diffuseColor.a = clamp( diffuseColor.a + 0.55 * fr + 0.07 * yol, 0.0, 0.85 ); }
      #include <opaque_fragment>`);
  });
}
