import * as THREE from 'three';

// Interyer yorug'ligi: xona geometriyasi voksellanadi, Web Worker har nuqta uchun ochiqlik (AO), shift
// chirog'i ko'rinishi (yumshoq soya) va derazadan tushadigan nurni hisoblaydi. Shader bitta 3D teksturadan
// o'qiydi: hamma sifat rejimida bir xil ishlaydi, mebel surilsa qayta hisoblanadi. Quyosh dog'i (derazadan
// polga tushgan nur) analitik: deraza to'rtburchaklari bilan kesishuv.

const bosh = () => { const t = new THREE.Data3DTexture(new Uint8Array([255, 255, 0, 255]), 1, 1, 1); t.needsUpdate = true; return t; };
const U = {
  uNurA: { value: bosh() }, uNurB: { value: bosh() },
  uNurMin: { value: new THREE.Vector3() }, uNurInv: { value: new THREE.Vector3(1, 1, 1) },
  uNurOn: { value: 0 }, // 0 — ko'cha yoki hali hisoblanmagan
  uNurVox: { value: 0.1 }, // normal bo'ylab siljish (m)
  uNurTakror: { value: new THREE.Vector2(-1e6, 3) }, // x shu qiymatdan kichik joyda y har qavatda takrorlanadi
  uNurKun: { value: new THREE.Color(0, 0, 0) }, // derazadan tarqoq nur
  uNurQ: { value: new THREE.Color(0, 0, 0) }, // to'g'ri quyosh
  uNurQY: { value: new THREE.Vector3(1, 0.2, 0) },
  uNurOyna: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // z0, z1, y0, y1
  uNurOynaX: { value: new THREE.Vector4(1e6, 1e6, 1e6, 1e6) },
  uNurXona: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // x0, x1, z0, z1: nur shu xonadan chiqmaydi
  uNurSoya: { value: 0.3 }, // chiroqdan pana joyda qoladigan ulush
};
export const nurUniform = U;

const PARS = /* glsl */ `
uniform highp sampler3D uNurA, uNurB;
uniform vec3 uNurMin, uNurInv, uNurKun, uNurQ, uNurQY;
uniform float uNurOn, uNurVox, uNurSoya;
uniform vec2 uNurTakror;
uniform vec4 uNurOyna[ 4 ], uNurXona[ 4 ], uNurOynaX;
float nurQuyosh( vec3 p ) {
  float s = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    float t = ( uNurOynaX[ i ] - p.x ) / uNurQY.x;
    vec4 x = uNurXona[ i ];
    if ( t <= 0.0 || t > 30.0 || p.x < x.x || p.x > x.y || p.z < x.z || p.z > x.w ) continue;
    vec2 q = ( p + uNurQY * t ).zy;
    vec4 o = uNurOyna[ i ];
    float e = 0.012 + 0.012 * t;
    vec2 k = smoothstep( o.xz - e, o.xz + e, q ) * ( 1.0 - smoothstep( o.yw - e, o.yw + e, q ) );
    float rom = smoothstep( 0.03, 0.03 + e, abs( fract( ( q.x - o.x ) / ( o.y - o.x ) * 3.0 + 0.5 ) - 0.5 ) * ( o.y - o.x ) / 3.0 );
    s += k.x * k.y * rom;
  }
  return min( s, 1.0 );
}
`;
const KOD = /* glsl */ `#include <aomap_fragment>
if ( uNurOn > 0.0 ) {
  vec3 nurN = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
  vec3 nurD = inverseTransformDirection( normal, viewMatrix );
  vec3 nurP = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
  vec3 nurQ = nurP + nurN * uNurVox - uNurMin;
  if ( nurP.x < uNurTakror.x ) nurQ.y = mod( nurQ.y, uNurTakror.y );
  nurQ *= uNurInv;
  if ( all( greaterThan( nurQ, vec3( 0.0 ) ) ) && all( lessThan( nurQ, vec3( 1.0 ) ) ) ) {
    vec4 h = texture( uNurA, nurQ );
    vec3 yo = texture( uNurB, nurQ ).xyz * 2.0 - 1.0;
    float ao = clamp( ( h.r - 0.1 ) / 0.46, 0.0, 1.0 );
    ao = mix( 1.0, ao * ( 0.55 + 0.45 * ao ), uNurOn );
    float nurS = mix( 1.0, mix( uNurSoya, 1.0, smoothstep( 0.05, 0.95, h.g ) ), uNurOn );
    reflectedLight.indirectDiffuse *= mix( vec3( ao ), vec3( 1.0 ), 0.06 + 0.12 * material.diffuseColor * ( 1.0 - ao ) );
    reflectedLight.indirectSpecular *= ao;
    reflectedLight.directDiffuse *= nurS * mix( 0.72, 1.0, ao );
    reflectedLight.directSpecular *= nurS;
    vec3 brdf = BRDF_Lambert( material.diffuseColor );
    float yuz = max( 0.0, 0.3 + 0.7 * dot( nurD, normalize( yo + 1e-4 ) ) );
    reflectedLight.indirectDiffuse += brdf * uNurKun * h.b * h.b * yuz * uNurOn;
    #ifdef USE_SKINNING
      reflectedLight.indirectDiffuse *= 1.35; // yuz soyada ham jonli: devorlardan qaytgan nur
    #endif
    float qc = dot( nurD, uNurQY );
    if ( qc > 0.0 && uNurQ.r > 0.001 ) reflectedLight.directDiffuse += brdf * uNurQ * qc * nurQuyosh( nurP ) * smoothstep( 0.05, 0.4, ao ) * uNurOn;
  }
}`;

/** Material yorug'lik hajmini o'qiydigan bo'ladi (bir marta) */
export function nurUla(m) {
  if (!m || !m.isMeshStandardMaterial || m.userData.nur) return;
  m.userData.nur = true;
  const oldin = m.onBeforeCompile, kalit = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    oldin?.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', PARS + 'void main() {').replace('#include <aomap_fragment>', KOD);
  };
  m.customProgramCacheKey = () => kalit() + '|nur1';
  m.needsUpdate = true;
}
export function nurUlaHamma(o) {
  if (o.userData.nurOtkaz) return;
  if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) nurUla(m);
  for (const c of o.children) nurUlaHamma(c);
}

// Xona z bo'yicha bo'laklanadi, har bo'lak alohida oqimda: uy hisobi bir necha baravar tez tugaydi
const SONI = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) >> 1));
const ishchilar = [];
const kutmoqda = new Map();
let raqam = 0;
function bolak(k, d) {
  ishchilar[k] ??= Object.assign(new Worker(new URL('./nurIshchi.js', import.meta.url), { type: 'module' }), { onmessage: (e) => { kutmoqda.get(e.data.id)?.(e.data); kutmoqda.delete(e.data.id); } });
  return new Promise((ok) => { const id = ++raqam; kutmoqda.set(id, ok); ishchilar[k].postMessage({ id, ...d }); });
}
/** Tayyor bo'laklar A va B massivlarga yoziladi */
async function hisobla(d, A, B) {
  const nz = d.n[2], NXY4 = d.n[0] * d.n[1] * 4;
  const r = await Promise.all(Array.from({ length: SONI }, (_, k) => bolak(k, { ...d, z0: Math.round((nz * k) / SONI), z1: Math.round((nz * (k + 1)) / SONI) })));
  for (const q of r) { A.set(q.A, q.z0 * NXY4); B.set(q.B, q.z0 * NXY4); }
}

const OTKAZ = /^(nur|soya|oymaJ|chiroq|uy-nur|uy-soya|uy-oymaJ|uy-oyna|oyna)$/;
/**
 * Bitta interyer hajmi. tavsif: {min, max, vox, chiroq, oyna, takror, quyosh:[{x, z0, z1, y0, y1, xona}]} — lokal koordinatada.
 */
export function nurHajm(content, origin, tavsif) {
  const { min, max, vox = 0.1 } = tavsif;
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / vox));
  const [nx, ny, nz] = n, NXY = nx * ny;
  const tex = () => { const t = new THREE.Data3DTexture(new Uint8Array(nx * ny * nz * 4), nx, ny, nz); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; return t; };
  const A = tex(), B = tex();
  let tayyor = 0, yurmoqda = false, yana = false;
  function voksel() {
    const solid = new Uint8Array(NXY * nz);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), T = new THREE.Matrix4().makeTranslation(-origin.x - min[0], -origin.y - min[1], -origin.z - min[2]);
    const qoy = (x, y, z) => { const i = (x / vox) | 0, j = (y / vox) | 0, k = (z / vox) | 0; if (x >= 0 && y >= 0 && z >= 0 && i < nx && j < ny && k < nz) solid[i + j * nx + k * NXY] = 1; };
    const W = nx * vox, Hh = ny * vox, D = nz * vox, qad = vox * 0.6;
    content.updateMatrixWorld(true);
    const kez = (o) => {
      if (o.userData.nurOtkaz) return;
      ol1(o);
      for (const c of o.children) kez(c);
    };
    const ol1 = (o) => {
      const m = o.material;
      if (!o.isMesh || !m || m.transparent || m.isShaderMaterial || OTKAZ.test(o.name) || !o.visible || o.isSkinnedMesh || m.side === THREE.BackSide) return;
      const p = o.geometry.attributes.position, ix = o.geometry.index;
      if (!p) return;
      const soni = o.isInstancedMesh ? o.count : 1;
      for (let s = 0; s < soni; s++) {
        M.copy(o.matrixWorld);
        if (o.isInstancedMesh) { o.getMatrixAt(s, I); M.multiply(I); }
        M.premultiply(T);
        if (soni > 40) { // mayda mollar: markaz yetarli
          o.geometry.boundingBox || o.geometry.computeBoundingBox();
          o.geometry.boundingBox.getCenter(a).applyMatrix4(M); qoy(a.x, a.y, a.z);
          continue;
        }
        const N = ix ? ix.count : p.count;
        for (let i = 0; i < N; i += 3) {
          const g = ix ? [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] : [i, i + 1, i + 2];
          a.fromBufferAttribute(p, g[0]).applyMatrix4(M); b.fromBufferAttribute(p, g[1]).applyMatrix4(M); c.fromBufferAttribute(p, g[2]).applyMatrix4(M);
          if (Math.max(a.x, b.x, c.x) < 0 || Math.min(a.x, b.x, c.x) > W || Math.max(a.y, b.y, c.y) < 0 || Math.min(a.y, b.y, c.y) > Hh || Math.max(a.z, b.z, c.z) < 0 || Math.min(a.z, b.z, c.z) > D) continue;
          const e1 = a.distanceTo(b), e2 = a.distanceTo(c), nu = Math.min(600, Math.ceil(e1 / qad)) || 1, nv = Math.min(600, Math.ceil(e2 / qad)) || 1;
          for (let u = 0; u <= nu; u++) for (let v = 0, vm = Math.ceil(nv * (1 - u / nu)); v <= vm; v++) {
            const U1 = u / nu, V1 = Math.min(v / nv, 1 - U1);
            qoy(a.x + (b.x - a.x) * U1 + (c.x - a.x) * V1, a.y + (b.y - a.y) * U1 + (c.y - a.y) * V1, a.z + (b.z - a.z) * U1 + (c.z - a.z) * V1);
          }
        }
      }
    };
    kez(content);
    return solid;
  }
  async function pishir() {
    nurUlaHamma(content); // yangi kelgan mebel darhol yoritiladi, soyasi hisob tugagach qo'shiladi
    if (yurmoqda) return void (yana = true);
    yurmoqda = true;
    const t0 = performance.now();
    const solid = voksel(), t1 = performance.now();
    await hisobla({ solid, n, min, vox, chiroq: tavsif.chiroq || [], oyna: tavsif.oyna || [] }, A.image.data, B.image.data);
    A.needsUpdate = B.needsUpdate = true;
    tayyor ||= 1e-3;
    console.info(`[nur] ${n.join('×')}: voksel ${Math.round(t1 - t0)} ms, hisob ${Math.round(performance.now() - t1)} ms`);
    yurmoqda = false;
    if (yana) { yana = false; pishir(); }
  }
  return {
    pishir,
    /** Interyer faol: uniformlar shu hajmga ulanadi */
    ol(dt) {
      if (!tayyor) { U.uNurOn.value = 0; return; }
      tayyor = 1;
      U.uNurOn.value = tayyor;
      U.uNurA.value = A; U.uNurB.value = B;
      U.uNurMin.value.set(origin.x + min[0], origin.y + min[1], origin.z + min[2]);
      U.uNurInv.value.set(1 / (nx * vox), 1 / (ny * vox), 1 / (nz * vox));
      U.uNurVox.value = vox * 1.15;
      U.uNurSoya.value = tavsif.soya ?? 0.3;
      U.uNurTakror.value.set(tavsif.takror ? origin.x + tavsif.takror[0] : -1e6, tavsif.takror?.[1] ?? 3);
      const q = tavsif.quyosh || [];
      for (let i = 0; i < 4; i++) {
        const o = q[i];
        U.uNurOynaX.value.setComponent(i, o ? origin.x + o.x : 1e6);
        if (!o) { U.uNurXona.value[i].set(1, 0, 1, 0); continue; }
        U.uNurOyna.value[i].set(origin.z + o.z0, origin.z + o.z1, origin.y + o.y0, origin.y + o.y1);
        U.uNurXona.value[i].set(origin.x + o.xona[0], origin.x + o.xona[1], origin.z + o.xona[2], origin.z + o.xona[3]);
      }
      if (!tavsif.oyna) U.uNurKun.value.setRGB(0, 0, 0);
      if (!q.length) U.uNurQ.value.setRGB(0, 0, 0);
    },
    och() { U.uNurOn.value = 0; },
  };
}
