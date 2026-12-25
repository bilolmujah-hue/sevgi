import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Yengil piyodalar: sakkiz xil qiyofa (~900 uchburchak) — soch, ro'mol, do'ppi, kurtka, palto, uzun ko'ylak,
// ryukzak, sumka. Ustki kiyim rangi instansiyadan (aRang.a = 0), qolgani nuqta rangidan. Qadam shaderda.

const TERI = ['#d3a282', '#c18d6c', '#e0b496'];
function odam({ ayol, soch = 'qisqa', sochR = '#1d1512', ust = 'futbolka', past = 'shim', pastR = '#2b303b', oyoqR = '#1b1917', teri = 0, sumka, bosh }) {
  const list = [];
  const add = (g, hex, qism = 0, soya = 1) => {
    const o = g.index ? g.toNonIndexed() : g, p = o.attributes.position, n = p.count, c = new THREE.Color(hex || '#ffffff');
    const rang = new Float32Array(n * 4), qad = new Float32Array(n).fill(qism), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { rang.set([c.r, c.g, c.b, hex ? 1 : 0], i * 4); s[i] = soya; }
    o.setAttribute('aRang', new THREE.BufferAttribute(rang, 4));
    o.setAttribute('aQadam', new THREE.BufferAttribute(qad, 1));
    o.setAttribute('aSoya', new THREE.BufferAttribute(s, 1));
    o.deleteAttribute('uv');
    list.push(o);
  };
  const lathe = (pts, sx, sz, n = 12) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n).scale(sx, 1, sz);
  const T = TERI[teri], el = ayol ? 0.9 : 1, uzun = ust === 'palto' || ust === 'koylak';
  // gavda
  const bel = ayol ? 0.118 : 0.142, kok = ayol ? 0.162 : 0.182;
  if (ust === 'koylak') add(lathe([[0.2, 0.34], [0.215, 0.4], [0.168, 0.9], [bel, 1.06], [kok - 0.004, 1.27], [0.15, 1.4], [0.07, 1.47]], 1.05, 0.78), null);
  else if (ust === 'palto') add(lathe([[0.2, 0.52], [0.205, 0.56], [0.178, 0.92], [bel + 0.03, 1.07], [kok + 0.02, 1.3], [0.165, 1.41], [0.075, 1.485]], 1.08, 0.8), null);
  else add(lathe([[bel + 0.035, 0.86], [bel + 0.04, 0.92], [bel + (ust === 'kurtka' ? 0.03 : 0.004), 1.06], [kok + (ust === 'kurtka' ? 0.018 : 0), 1.29], [0.155, 1.41], [0.068, 1.475]], 1.1, 0.72), null);
  if (ust === 'kurtka' || ust === 'palto') {
    add(new THREE.BoxGeometry(0.075, uzun ? 0.8 : 0.5, 0.012).translate(0, uzun ? 1.0 : 1.13, 0.142), ayol ? '#efe6da' : '#e6e6e2');
    add(new THREE.TorusGeometry(0.075, 0.028, 5, 10).rotateX(1.35).translate(0, 1.465, 0.004), null, 0, 0.8);
  }
  if (!uzun && past === 'shim') add(lathe([[0.1, 0.78], [0.166, 0.82], [0.17, 0.9], [bel + 0.032, 0.95]], 1.02, 0.74), pastR);
  if (past === 'yubka') add(lathe([[0.225, 0.44], [0.232, 0.48], [0.18, 0.84], [bel + 0.012, 1.0]], 1.02, 0.8), pastR);
  // bo'yin va bosh
  add(new THREE.CylinderGeometry(0.042, 0.05, 0.12, 9).translate(0, 1.5, 0), T, 0, 0.75);
  add(new THREE.SphereGeometry(0.096, 14, 10).scale(0.86, 1.18, 0.98).translate(0, 1.625, 0.012), T);
  add(new THREE.SphereGeometry(0.018, 6, 5).scale(0.8, 1, 1).translate(0, 1.615, 0.108), T);
  for (const e of [-1, 1]) add(new THREE.SphereGeometry(0.012, 5, 4).translate(e * 0.034, 1.64, 0.096), '#221a16');
  const qalpoq = (r, a, tilt = -0.35) => new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, a).scale(0.94, 1.14, 1.05).rotateX(tilt).translate(0, 1.645, -0.006);
  if (bosh === 'romol') { add(qalpoq(0.113, 2.0, -0.55), '#e8d9bd'); add(new THREE.ConeGeometry(0.13, 0.26, 10).scale(1, 1, 0.7).translate(0, 1.47, -0.05), '#dccaa9'); }
  else add(qalpoq(0.106, 1.72), sochR);
  if (soch === 'uzun' && !bosh) add(lathe([[0.02, 1.28], [0.075, 1.32], [0.1, 1.5], [0.098, 1.66], [0.03, 1.7]], 0.96, 0.62).translate(0, 0, -0.055), sochR);
  if (soch === 'dum') { add(new THREE.CapsuleGeometry(0.028, 0.2, 3, 7).rotateX(0.25).translate(0, 1.54, -0.125), sochR); add(new THREE.SphereGeometry(0.036, 7, 6).translate(0, 1.67, -0.105), sochR); }
  if (bosh === 'doppi') { add(new THREE.CylinderGeometry(0.085, 0.099, 0.062, 4).rotateY(0.78).translate(0, 1.728, -0.004), '#16181c'); add(new THREE.CylinderGeometry(0.1, 0.1, 0.014, 12).translate(0, 1.7, -0.004), '#e8e4da'); }
  if (bosh === 'kepka') { add(qalpoq(0.112, 1.45, -0.12), '#b8412f'); add(new THREE.BoxGeometry(0.13, 0.014, 0.1).translate(0, 1.672, 0.13), '#8f3023'); }
  // qo'l va oyoqlar
  for (const e of [-1, 1]) {
    const q = -e * 2, x = (ayol ? 0.185 : 0.212) + (ust === 'kurtka' || ust === 'palto' ? 0.014 : 0), yal = ust === 'futbolka' && !ayol;
    add(new THREE.SphereGeometry(ust === 'kurtka' ? 0.068 : 0.058, 8, 6).translate(e * x, 1.385, 0), null, q);
    add(new THREE.CylinderGeometry(0.056 * el, 0.045 * el, 0.3, 8).rotateZ(e * 0.09).translate(e * (x + 0.012), 1.25, 0), null, q);
    add(new THREE.CylinderGeometry(0.044 * el, 0.033 * el, 0.27, 8).rotateX(-0.3).rotateZ(e * 0.06).translate(e * (x + 0.03), 0.985, 0.035), yal ? T : null, q);
    add(new THREE.SphereGeometry(0.036, 7, 5).scale(0.75, 1.35, 1).translate(e * (x + 0.036), 0.83, 0.08), T, q);
    const yalang = past === 'yubka' || ust === 'koylak', oy = yalang ? '#c49a80' : pastR;
    add(new THREE.CylinderGeometry(0.084 * el, 0.06 * el, 0.42, 9).translate(e * 0.082, 0.68, 0), oy, e, 0.92);
    add(new THREE.CylinderGeometry(0.06 * el, yalang ? 0.036 : 0.052, 0.41, 9).translate(e * 0.082, 0.27, 0), oy, e, 0.86);
    add(new THREE.SphereGeometry(0.05, 9, 6).scale(0.86, 0.75, 2.35).translate(e * 0.082, 0.042, 0.045), oyoqR, e);
    add(new THREE.BoxGeometry(0.08, 0.022, 0.235).translate(e * 0.082, 0.011, 0.045), ust === 'futbolka' ? '#ecebe6' : '#131210', e);
  }
  if (sumka === 'ryukzak') { add(new THREE.CapsuleGeometry(0.105, 0.19, 4, 9).scale(1.1, 1, 0.66).translate(0, 1.2, -0.19), '#37474f'); add(new THREE.BoxGeometry(0.15, 0.12, 0.05).translate(0, 1.13, -0.262), '#52656d'); for (const e of [-1, 1]) add(new THREE.BoxGeometry(0.032, 0.36, 0.014).rotateX(-0.12).translate(e * 0.095, 1.26, 0.128), '#37474f'); }
  if (sumka === 'yelka') { add(new THREE.BoxGeometry(0.075, 0.2, 0.25).translate(-0.27, 0.88, -0.02), '#8a4f34'); add(new THREE.TorusGeometry(0.2, 0.009, 4, 12, Math.PI).rotateY(Math.PI / 2).scale(1, 2, 0.55).translate(-0.23, 0.97, 0), '#6d3d28'); }
  if (sumka === 'paket') { add(new THREE.BoxGeometry(0.13, 0.27, 0.22).translate(0.27, 0.62, 0.08), '#f1e6cf', -2); add(new THREE.BoxGeometry(0.133, 0.08, 0.223).translate(0.27, 0.65, 0.08), '#3f8d68', -2); }
  return mergeGeometries(list);
}

const TUR = [
  { ust: 'futbolka', pastR: '#34435c', oyoqR: '#e9e7e1', sumka: 'ryukzak' },
  { ayol: 1, soch: 'uzun', sochR: '#3b2418', ust: 'koylak', oyoqR: '#a5553f', teri: 2, sumka: 'yelka' },
  { ust: 'kurtka', pastR: '#1f2227', teri: 1, bosh: 'doppi' },
  { ayol: 1, ust: 'palto', bosh: 'romol', pastR: '#2a2428', teri: 0, sumka: 'paket' },
  { ayol: 1, soch: 'dum', sochR: '#7a4526', ust: 'futbolka', pastR: '#5c7396', oyoqR: '#f0eeea', teri: 2 },
  { ust: 'palto', pastR: '#23262b', sochR: '#5e554c', teri: 0 },
  { ust: 'kurtka', pastR: '#6b5b45', teri: 1, bosh: 'kepka', oyoqR: '#d8d2c6' },
  { ayol: 1, soch: 'uzun', sochR: '#15100e', ust: 'kurtka', past: 'yubka', pastR: '#7d3346', oyoqR: '#1c1716', teri: 0 },
];
let tayyor = null;
/** Sakkiz qiyofa geometriyasi */
export const qiyofalar = () => (tayyor ??= TUR.map(odam));

/** Vertex shader: qadam (tizza bukiladi, qo'l tebranadi); faza yurilgan yo'ldan — turgan odam qimirlamaydi */
export function qadamUla(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 aRang;\nattribute float aQadam, aSoya;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float faza = ( instanceMatrix[3].x + instanceMatrix[3].z ) * 4.4;
        transformed.y += 0.018 * abs( cos( faza ) ) - 0.014;
        if ( aQadam != 0.0 ) {
          float qol = step( 1.5, abs( aQadam ) ), sn = sin( faza ) * sign( aQadam );
          if ( qol < 0.5 && transformed.y < 0.48 ) { // tizza
            float k = 0.12 + 0.62 * max( 0.0, cos( faza ) * sign( aQadam ) ), yy = transformed.y - 0.47, zz = transformed.z;
            transformed.y = 0.47 + yy * cos( k ) + zz * sin( k );
            transformed.z = yy * sin( k ) + zz * cos( k );
          }
          float b = sn * mix( 0.44, 0.36, qol ), oq = mix( 0.88, 1.4, qol ), y = transformed.y - oq, z = transformed.z;
          transformed.z = z * cos( b ) - y * sin( b );
          transformed.y = oq + y * cos( b ) + z * sin( b );
        }
      }`);
}
