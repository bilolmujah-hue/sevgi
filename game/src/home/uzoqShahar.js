import * as T from 'three';

// Balkondan ko'rinadigan uzoq shahar: yetti xil bino (balkon, tom, parapet, mo'ri bilan) va bargli
// daraxtlar. Yorug'lik shaderda (quyosh tomoni, osmon, yerga yaqin to'qlik): xona chiroqlari ta'sir
// qilmaydi, har piksel arzon. Har bino turi bitta InstancedMesh.

export const uzoqNur = {
  uQuy: { value: new T.Color() }, uOsm: { value: new T.Color() }, uTun: { value: 0 }, uVaqt: { value: 0 },
  uYon: { value: new T.Vector3(-0.5, 0.66, 0.56).normalize() },
};

/** Qutilar yig'uvchi: rang va sirt turi (0 devor, 1 derazali fasad, 2 shisha fasad, 3 cherepitsa) */
function quruvchi() {
  const P = [], N = [], C = [], K = [], rang = new T.Color();
  const uch = (a, b, c, col, tur) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    rang.set(col);
    for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(rang.r, rang.g, rang.b); K.push(tur); }
  };
  const tort = (a, b, c, d, col, tur) => { uch(a, b, c, col, tur); uch(a, c, d, col, tur); };
  /** Quti: markaz x,z; pastki y; tur — yon devorlar turi, tom doim 0 */
  const quti = (x, y, z, w, h, d, col, tur = 0, tom = col) => {
    const [a, b, e, f, g, i] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
    tort([a, e, i], [b, e, i], [b, f, i], [a, f, i], col, tur);
    tort([b, e, g], [a, e, g], [a, f, g], [b, f, g], col, tur);
    tort([b, e, i], [b, e, g], [b, f, g], [b, f, i], col, tur);
    tort([a, e, g], [a, e, i], [a, f, i], [a, f, g], col, tur);
    tort([a, f, i], [b, f, i], [b, f, g], [a, f, g], tom, 0);
  };
  /** Nishab tom: ikki (chet = 0) yoki to'rt (chet > 0) nishabli */
  const tom = (x, y, z, w, h, d, chet, col, uchlik) => {
    const [a, b, g, i] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2], [p, q] = [[a + chet, y + h, z], [b - chet, y + h, z]];
    tort([a, y, i], [b, y, i], q, p, col, 3);
    tort([b, y, g], [a, y, g], p, q, col, 3);
    uch([b, y, i], [b, y, g], q, chet ? col : uchlik, chet ? 3 : 0);
    uch([a, y, g], [a, y, i], p, chet ? col : uchlik, chet ? 3 : 0);
  };
  const tayyor = () => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    g.setAttribute('aRang', new T.Float32BufferAttribute(C, 3));
    g.setAttribute('aTur', new T.Float32BufferAttribute(K, 1));
    return g;
  };
  return { quti, tom, tayyor };
}

const OQ = '#ffffff', KUL = '#8b8a86', TOQ = '#4b4e52';
function tomUsti(q, w, d, h, kop = 3) { // parapet, zina xonasi, ventilyatsiya, antenna
  for (const e of [-1, 1]) { q.quti(0, h, e * (d / 2 - 0.15), w, 0.9, 0.3, '#d8d3c8'); q.quti(e * (w / 2 - 0.15), h, 0, 0.3, 0.9, d, '#d8d3c8'); }
  for (let i = 0; i < kop; i++) {
    const x = ((i + 0.5) / kop - 0.5) * w * 0.8;
    q.quti(x, h, (i % 2 ? -1 : 1) * d * 0.14, 3.4, 2.5, 3, '#c9c3b6', 0, KUL);
    q.quti(x + 3.4, h, -d * 0.2, 1, 1.5, 1, KUL);
    if (i % 2 === 0) q.quti(x - 1, h + 2.5, 0, 0.12, 3.6, 0.12, TOQ);
  }
}
const balkon = (q, x, y, z, s, w, rang) => { q.quti(x, y, z + s * 0.62, w, 1.05, 1.25, rang, 0, '#77746e'); };
const TURLAR = {
  panel5(q) {
    const w = 42, d = 12.5, n = 5;
    q.quti(0, 0, 0, w, n * 3 + 0.8, d, OQ, 1, '#76736d');
    q.quti(0, 0, 0, w + 0.3, 0.9, d + 0.3, '#8f8a80');
    for (const s of [-1, 1]) for (const x of [-15.2, -5.6, 5.6, 15.2]) for (let f = 1; f < n; f++) balkon(q, x, f * 3 + 0.35, (s * d) / 2, s, 3.1, f % 2 ? '#d9cdb8' : '#c4d0d2');
    for (const x of [-10.4, 0, 10.4]) { q.quti(x, 0, d / 2 + 0.7, 2.8, 2.7, 1.5, '#a9967c', 0, TOQ); }
    tomUsti(q, w, d, n * 3 + 0.8, 3);
  },
  panel9(q) {
    const w = 30, d = 13.5, n = 9;
    q.quti(0, 0, 0, w, n * 3 + 0.8, d, OQ, 1, '#76736d');
    q.quti(0, 0, 0, w + 0.4, 3.3, d + 0.4, '#a89c8a');
    for (const s of [-1, 1]) for (const x of [-9.6, 0, 9.6]) for (let f = 1; f < n; f++) balkon(q, x, f * 3 + 0.35, (s * d) / 2, s, 3.4, x ? '#e4dccb' : '#b98d6a');
    for (const s of [-1, 1]) q.quti(s * (w / 2 + 0.05), 3, 0, 0.3, n * 3 - 2.2, 3.4, '#b5764f');
    tomUsti(q, w, d, n * 3 + 0.8, 2);
  },
  gisht(q) { // to'rt qavatli, cherepitsa tomli
    const w = 26, d = 13, h = 12.9;
    q.quti(0, 0, 0, w, h, d, '#cfa188', 1);
    q.quti(0, 0, 0, w + 0.4, 1, d + 0.4, '#9d9183');
    q.quti(0, h - 0.35, 0, w + 1, 0.45, d + 1, '#efe6d6');
    q.tom(0, h + 0.1, 0, w + 1.6, 4.4, d + 1.6, 5.2, '#8f4a36');
    for (const x of [-6.6, 0, 6.6]) for (const s of [-1, 1]) { q.quti(x, h + 0.8, s * 4.6, 1.9, 1.7, 2.4, '#efe6d6', 0, '#8c3d28'); q.quti(x, h + 1.15, s * 5.82, 1.1, 1, 0.06, '#33434c'); }
    for (const x of [-4, 5]) q.quti(x, h + 2.6, 0.8, 0.9, 3, 0.9, '#8d5038');
    for (const s of [-1, 1]) for (const x of [-9.6, 9.6]) for (let f = 1; f < 4; f++) balkon(q, x, f * 3 + 0.35, (s * d) / 2, s, 2.8, '#efe6d6');
  },
  uy(q) { // ikki qavatli hovli uylari
    q.quti(-1.5, 0, 0, 12, 6.2, 9, OQ, 1);
    q.tom(-1.5, 6.2, 0, 13.4, 3.1, 10.4, 3.6, '#9a5440');
    q.quti(7.2, 0, 1, 6, 3.3, 7, '#efe2cc', 1);
    q.tom(7.2, 3.3, 1, 7, 1.9, 8, 1.6, '#8f4a36');
    q.quti(-4, 7.4, 1.4, 0.8, 2.4, 0.8, '#94563e');
    q.quti(1, 0, 8.4, 20, 2, 0.25, '#d8c7aa');
  },
  minora(q) { // shisha ofis: oq vertikal qovurg'alar, pog'onali tepa
    q.quti(0, 0, 0, 25, 6.4, 25, '#cfc8ba', 1, KUL);
    q.quti(0, 6.4, 0, 20, 42, 20, '#9fc0cf', 2, TOQ);
    q.quti(0, 48.4, 0, 14, 7, 14, '#9fc0cf', 2, TOQ);
    for (let i = 0; i <= 4; i++) for (const s of [-1, 1]) { const t = (i / 4 - 0.5) * 20; q.quti(t, 6.4, s * 10.2, 0.5, 43, 0.6, '#eceae4'); q.quti(s * 10.2, 6.4, t, 0.6, 43, 0.5, '#eceae4'); }
    q.quti(0, 55.4, 0, 0.35, 11, 0.35, '#c9ccd0');
    q.quti(3, 48.4, 8, 5, 2.4, 2.4, KUL);
  },
  yangi(q) { // yangi turar joy: har qavatda oq plita, ikki balandlik
    for (const [x, w, n, c] of [[-7.5, 15, 14, '#cdb79c'], [7.5, 15, 11, '#a9b4b8']]) {
      q.quti(x, 0, 0, w, n * 3.1 + 1, 15, c, 1, KUL);
      for (let f = 1; f <= n; f++) q.quti(x, f * 3.1, 0, w + 0.7, 0.28, 16.6, '#f4f1ea');
      for (const s of [-1, 1]) for (let f = 1; f < n; f += 1) q.quti(x + (f % 2 ? 2.4 : -2.4), f * 3.1 + 0.28, s * 8.05, 6, 0.95, 0.1, '#8fa9b1');
      q.quti(x, n * 3.1 + 1, 0, 5, 2.6, 5, '#e6e1d6', 0, KUL);
    }
  },
  idora(q) { // uch qavatli jamoat binosi: ustunlar va fronton
    q.quti(0, 0, 0, 46, 11.4, 15, '#f0e3c8', 1);
    q.quti(0, 11.4, 0, 47.2, 0.6, 16.2, '#fbf6ea');
    q.tom(0, 12, 0, 47, 3.6, 16, 7, '#5f7f7a');
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) q.quti((i - 2.5) * 2.7, 0.8, s * 9.6, 0.85, 9.8, 0.85, '#fffaf0');
      q.quti(0, 0, s * 9, 16, 0.8, 4, '#cfc5b2');
      q.quti(0, 10.6, s * 9, 16, 1, 3.6, '#fffaf0');
      q.tom(0, 11.6, s * 9, 16, 2.4, 3.6, 0.6, '#5f7f7a');
    }
  },
};

const PARS = `uniform vec3 uQuy, uOsm, uYon; uniform float uTun;
varying vec3 vL, vNl, vNw, vR, vWp; varying float vTur; varying float vUr;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`;
function binoMat() {
  const m = new T.MeshBasicMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uzoqNur);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRang; attribute float aTur;\nvarying vec3 vL, vNl, vNw, vR, vWp; varying float vTur; varying float vUr;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vL = position; vNl = normal; vR = aRang; vTur = aTur;
        mat4 im = modelMatrix * instanceMatrix;
        vNw = mat3( im ) * normal; vWp = ( im * vec4( position, 1.0 ) ).xyz; vUr = fract( im[3].x * 0.137 + im[3].z * 0.071 );`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', `
        vec3 inst = vec3( 1.0 );
        #ifdef USE_COLOR
          inst = vColor.rgb;
        #endif
        #ifdef USE_INSTANCING_COLOR
          inst = vColor.rgb;
        #endif
        vec3 N = normalize( vNw ), c = vR * ( vTur > 0.5 && vTur < 1.5 ? inst : mix( inst, vec3( 1.0 ), 0.7 ) );
        float yonik = 0.0; vec3 chiroq = vec3( 0.0 );
        vec2 q = abs( vNl.x ) > 0.5 ? vL.zy : vL.xy;
        vec3 E = normalize( cameraPosition - vWp );
        vec3 osmonAks = mix( uOsm * 1.5, uQuy + uOsm, 0.25 );
        if ( vTur > 0.5 && vTur < 2.5 ) {
          bool sh2 = vTur > 1.5;
          vec2 ol = sh2 ? vec2( 1.7, 3.5 ) : vec2( 3.2, 3.0 );
          vec2 u = q / ol + vec2( 0.5, sh2 ? 0.17 : -0.1 ), id = floor( u ), f = fract( u );
          vec2 aa = fwidth( u ) * 0.75 + 0.001;
          vec4 o = sh2 ? vec4( 0.05, 0.95, 0.2, 0.97 ) : vec4( 0.24, 0.76, 0.24, 0.76 );
          #define ORAL(a, b, x, e) ( smoothstep( a - e, a + e, x ) * ( 1.0 - smoothstep( b - e, b + e, x ) ) )
          float oy = ORAL( o.x, o.y, f.x, aa.x ) * ORAL( o.z, o.w, f.y, aa.y );
          float rom = ORAL( o.x - 0.045, o.y + 0.045, f.x, aa.x ) * ORAL( o.z - 0.06, o.w + 0.05, f.y, aa.y ) - oy;
          float tok = ORAL( 0.485, 0.515, f.x, aa.x ) * oy * ( sh2 ? 0.0 : 1.0 );
          float r = h2( id + floor( vUr * 91.0 ) + vNl.xz * 7.0 );
          // deraza osti va qavatlararo choklar
          c *= 1.0 - 0.16 * ( 1.0 - smoothstep( 0.0, 0.03 + aa.y, abs( f.y - 0.06 ) ) ) - 0.14 * ORAL( o.x - 0.06, o.y + 0.06, f.x, aa.x ) * ORAL( 0.02, o.z - 0.06, f.y, aa.y );
          c *= 0.95 + 0.1 * h2( id * 3.1 + vUr );
          c = mix( c, sh2 ? vec3( 0.55, 0.58, 0.6 ) : vec3( 0.93, 0.92, 0.88 ), clamp( rom + tok, 0.0, 1.0 ) * 0.85 );
          vec3 par = mix( vec3( 0.045, 0.06, 0.075 ), vec3( 0.34, 0.3, 0.25 ), sh2 ? 0.0 : step( 0.6, r ) * 0.75 * smoothstep( 0.3, 0.36, abs( f.x - 0.5 ) * 2.0 ) );
          c = mix( c, par, oy * ( 1.0 - tok ) );
          yonik = oy * ( 1.0 - tok );
          float yoq = step( sh2 ? 0.7 : 0.58, fract( r * 7.31 ) ) * smoothstep( 0.25, 0.9, uTun + fract( r * 3.7 ) * 0.2 );
          chiroq = mix( vec3( 1.15, 0.6, 0.2 ), vec3( 0.75, 0.78, 0.74 ), step( 0.86, fract( r * 13.7 ) ) ) * ( 0.45 + 0.75 * fract( r * 5.1 ) ) * yoq * yonik * ( 0.75 + 0.35 * f.y );
        } else if ( vTur > 2.5 ) {
          float t = fract( vL.y * 3.0 ), a3 = fwidth( vL.y * 3.0 );
          c *= mix( 0.72 + 0.4 * t, 0.92, clamp( a3 * 2.0, 0.0, 1.0 ) ) * ( 0.88 + 0.2 * h2( floor( vec2( vL.x * 2.2 + vL.z * 2.2, vL.y * 3.0 ) ) ) );
        }
        float qy = max( dot( N, uYon ), 0.0 );
        vec3 nur = uOsm * ( 0.62 + 0.38 * N.y ) * mix( 0.62, 1.0, smoothstep( -1.0, 7.0, vL.y ) ) + uQuy * qy;
        nur += vec3( 1.0, 0.62, 0.3 ) * uTun * 0.11 * ( 1.0 - smoothstep( 0.0, 9.0, vL.y ) ); // ko'cha fonarlari pastdan
        float fr = 0.1 + 0.75 * pow( 1.0 - max( dot( N, E ), 0.0 ), 3.0 );
        diffuseColor.rgb = c * nur + osmonAks * fr * yonik * ( 1.0 - 0.7 * uTun ) * ( vTur > 1.5 ? 0.85 : 0.5 ) + chiroq;`);
  };
  return m;
}

/** Barg tojini kanvasda chizish: minglab barg dog'i, yorug'i quyosh tomonda, oralari ochiq */
function tojKanvas(rnd) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  // to'rt daraxt: yoyiq chinor, dumaloq jo'ka, terak, siyrak qayin
  const S = [
    { tup: 150, toj: [[0, -300, 84], [-62, -262, 62], [64, -254, 64], [-34, -352, 58], [40, -358, 56], [0, -224, 62], [-88, -214, 42], [90, -208, 42]], h: 92 },
    { tup: 128, toj: [[0, -280, 92], [-40, -230, 70], [44, -226, 68], [0, -346, 66], [-52, -318, 52], [54, -312, 50]], h: 86 },
    { tup: 60, toj: [[0, -120, 34], [0, -180, 42], [2, -240, 44], [-2, -300, 40], [0, -360, 32], [0, -412, 22], [0, -450, 12]], h: 96 },
    { tup: 170, toj: [[-30, -330, 52], [36, -300, 54], [-54, -262, 46], [58, -238, 44], [0, -386, 42], [4, -250, 50], [-20, -204, 40]], h: 80 },
  ];
  S.forEach((s, k) => {
    const X = 128 + k * 256, Y = 508;
    g.strokeStyle = k === 3 ? '#b9b2a2' : '#5a4a38'; g.lineCap = 'round';
    g.lineWidth = k === 2 ? 9 : 14; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - s.tup); g.stroke();
    for (const [x, y, r] of s.toj) { g.lineWidth = 5; g.beginPath(); g.moveTo(X, Y - s.tup * 0.8); g.quadraticCurveTo(X + x * 0.3, Y + y * 0.6, X + x * 0.8, Y + y + r * 0.3); g.stroke(); }
    const dog = [];
    for (const [x, y, r] of s.toj) for (let i = 0, n = r * r * 0.3; i < n; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r * (0.84 + rnd() * rnd() * 0.5), px = (x + Math.cos(a) * d) * (k === 2 ? 1 : 0.72), py = y + Math.sin(a) * d * 0.88;
      if (Math.abs(px) > 120) continue;
      const l = -((px - x * 0.72) * 0.45 + (py - y) * 0.9) / r, um = (-y - 200) / 260; // to'da ichida va butun tojda yuqori yorug'
      dog.push([px, py, l * 0.4 + um * 0.3 + rnd() * 0.75 - 0.2 + 0.22 * Math.sin(px * 0.16 + x) * Math.sin(py * 0.19 + y), rnd()]);
    }
    dog.sort((a, b) => a[2] - b[2]);
    for (const [px, py, l, q] of dog) {
      const L = Math.max(5, Math.min(40, 15 + l * 23));
      g.fillStyle = `hsl(${92 - l * 14 + q * 12 + (k === 2 ? 12 : 0)},${27 + q * 13}%,${L}%)`;
      g.save(); g.translate(X + px, Y + py); g.rotate(q * 6.28); g.beginPath(); g.ellipse(0, 0, 3.4 + q * 2.2, 1.9 + q * 1.2, 0, 0, 6.283); g.fill(); g.restore();
    }
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function tojMat(tex) {
  const m = new T.MeshBasicMaterial({ map: tex, alphaTest: 0.3, side: T.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uzoqNur);
    // kameraga vertikal o'q atrofida qaraydi; tepasi shamolda chayqaladi
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uVaqt; attribute float aTur; varying float vB;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = ( vMapUv.x + aTur ) * 0.25; vB = uv.y;')
      .replace('#include <project_vertex>', `
        vec3 jy = ( modelMatrix * vec4( instanceMatrix[3].xyz, 1.0 ) ).xyz;
        vec3 qr = cameraPosition - jy; qr.y = 0.0; qr = normalize( qr );
        float ke = length( instanceMatrix[0].xyz ), ba = length( instanceMatrix[1].xyz ), oyn = instanceMatrix[0].x < 0.0 ? -1.0 : 1.0;
        float sh = sin( uVaqt * 1.3 + jy.x * 0.21 + jy.z * 0.13 ) * 0.022 + sin( uVaqt * 2.9 + jy.x * 0.7 ) * 0.008;
        vec3 wp = jy + vec3( qr.z, 0.0, -qr.x ) * ( position.x * ke * oyn + sh * uv.y * uv.y * ba ) + vec3( 0.0, position.y * ba, 0.0 );
        vec4 mvPosition = viewMatrix * vec4( wp, 1.0 );
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uQuy, uOsm; varying float vB;')
      // uzoqda mip alfa siyraklashadi: qamrov saqlansin
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 + 0.45 * clamp( log2( max( length( dFdx( vMapUv ) ), length( dFdy( vMapUv ) ) ) * 1024.0 ), 0.0, 4.0 );\n#include <alphatest_fragment>\n diffuseColor.a = 1.0; diffuseColor.rgb *= uOsm * 0.8 + uQuy * ( 0.45 + 0.65 * smoothstep( 0.35, 0.95, vB ) );');
  };
  return m;
}

export function uzoqShahar(group, { cx, cz, boy, rnd }) {
  const mat = binoMat(), o = new T.Object3D(), col = new T.Color();
  const N = boy ? 430 : 300, joy = Object.fromEntries(Object.keys(TURLAR).map((k) => [k, []]));
  const band = new Set(), YOLAK = [[540, -95, 0.05], [300, -190, 0.06]];
  const TUS = ['#efe4cf', '#e6d3b3', '#d9c3a2', '#e9e6df', '#cfd6d4', '#e8cdb4', '#d8d2c4', '#c8b79c'];
  for (let n = 0, urin = 0; n < N && urin < 9000; urin++) {
    const a = rnd() * Math.PI * 2, r = 92 + Math.pow(rnd(), 0.72) * 640;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (Math.abs((((x % 60) + 60) % 60) - 30) > 15 || Math.abs((((z % 60) + 60) % 60) - 30) > 20) continue;
    // teleminora va gumbaz ochiq ko'rinsin: ular tomonga qaragan yo'lakda bino yo'q
    if (YOLAK.some(([dx, dz, b]) => Math.abs(Math.atan2(Math.sin(a - Math.atan2(dz, dx)), Math.cos(a - Math.atan2(dz, dx)))) < b + 14 / r)) continue;
    const kv = `${Math.floor(x / 60)}:${Math.floor(z / 60)}`; // har kvartalda bitta-ikkita bino, ustma-ust emas
    if (band.has(kv)) continue;
    const t = rnd();
    const tur = r < 170 ? (t < 0.34 ? 'uy' : t < 0.7 ? 'gisht' : 'idora')
      : r < 330 ? (t < 0.28 ? 'panel5' : t < 0.5 ? 'gisht' : t < 0.68 ? 'panel9' : t < 0.82 ? 'uy' : t < 0.92 ? 'idora' : 'yangi')
      : (t < 0.24 ? 'panel9' : t < 0.44 ? 'panel5' : t < 0.66 ? 'yangi' : t < 0.84 ? 'minora' : 'gisht');
    if (tur !== 'uy' || rnd() < 0.5) band.add(kv);
    joy[tur].push([x, z, Math.floor(rnd() * 2) * Math.PI / 2 + (rnd() - 0.5) * 0.06, 0.92 + rnd() * 0.2, TUS[Math.floor(rnd() * TUS.length)]]);
    n++;
  }
  for (const [tur, L] of Object.entries(joy)) {
    if (!L.length) continue;
    const q = quruvchi();
    TURLAR[tur](q);
    const im = new T.InstancedMesh(q.tayyor(), mat, L.length);
    L.forEach(([x, z, ry, k, c], i) => {
      o.position.set(x, -0.2, z); o.rotation.set(0, ry, 0); o.scale.set(k, k * (tur === 'minora' ? 0.8 + ((i * 37) % 10) * 0.05 : 1), k); o.updateMatrix();
      im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.set(c));
    });
    im.frustumCulled = false;
    group.add(im);
  }
  // daraxtlar: har biri bitta kartochka (eski sharlardan 150 marta arzon)
  const TN = boy ? 5200 : 3400, tg = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), at = new Float32Array(TN);
  const toj = new T.InstancedMesh(tg, tojMat(tojKanvas(rnd)), TN);
  for (let i = 0; i < TN; i++) {
    let x, z;
    do {
      const a = rnd() * Math.PI * 2, r = 82 + Math.pow(rnd(), 0.8) * 520;
      x = cx + Math.cos(a) * r; z = cz + Math.sin(a) * r;
    } while (Math.abs((((x % 60) + 60) % 60) - 0) < 6 || Math.abs((((z % 60) + 60) % 60) - 0) < 6);
    const t = rnd() < 0.36 ? 0 : rnd() < 0.55 ? 1 : rnd() < 0.55 ? 2 : 3, h = [9.5, 8.2, 13, 9][t] * (0.72 + rnd() * 0.5);
    at[i] = t;
    o.position.set(x, -0.3, z); o.rotation.set(0, 0, 0); o.scale.set(h * (t === 2 ? 0.5 : 0.62) * (rnd() < 0.5 ? -1 : 1), h, 1); o.updateMatrix();
    toj.setMatrixAt(i, o.matrix);
    toj.setColorAt(i, col.setHSL(0.2 + rnd() * 0.08, 0.2 + rnd() * 0.25, 0.72 + rnd() * 0.22));
  }
  tg.setAttribute('aTur', new T.InstancedBufferAttribute(at, 1));
  toj.frustumCulled = false;
  group.add(toj);
  const KUN = new T.Color(0.98, 0.9, 0.74), OSM = new T.Color(0.5, 0.57, 0.68), TUNQ = new T.Color(0.05, 0.07, 0.12), TUNO = new T.Color(0.1, 0.13, 0.21);
  return (s) => {
    const shom = Math.min(1, s.dusk) * (1 - s.night);
    uzoqNur.uTun.value = Math.max(s.night, shom * 0.55);
    uzoqNur.uQuy.value.lerpColors(KUN, TUNQ, s.night).lerp(col.copy(s.sunColor).multiplyScalar(0.62), shom);
    uzoqNur.uOsm.value.lerpColors(OSM, TUNO, s.night).lerp(col.copy(s.hor).multiplyScalar(0.4), shom * 0.75);
    uzoqNur.uVaqt.value = performance.now() * 0.001;
  };
}
