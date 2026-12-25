import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carModels, loadCarAtlas, mashinaKelganda } from '../vehicles/models.js';
import { wheelGeometries } from '../vehicles/geometry.js';
import { SPECS } from '../vehicles/specs.js';
import { qiyofalar, qadamUla } from '../world/people/qiyofa.js';
import { daraxtNamuna } from '../world/trees/index.js';

// Hovlidagi mashinalar (o'yin mashinalarining yengil varianti), piyodalar va chinorlar.
// Yorug'lik shaderda: nur — hovlining umumiy rangi (kun/shom/tun), osmon — aks rangi.

export const hovliNur = { uRang: { value: new T.Color(1, 1, 1) }, uOsmonR: { value: new T.Color(0.6, 0.7, 0.8) }, uChiroq: { value: 0 }, uVaqt: { value: 0 }, uYonD: { value: new T.Vector3(-0.42, 0.78, 0.46).normalize() } };

const tekis = (g, n, tur, cell) => { // bitta mashina bo'laklarini bir xil atributga keltirish
  const o = g.index ? g : g.clone(), k = o.attributes.position.count, r = new T.BufferGeometry();
  r.setAttribute('position', o.attributes.position.clone());
  r.setAttribute('normal', o.attributes.normal.clone());
  const uv = o.attributes.uv ? o.attributes.uv.clone() : new T.BufferAttribute(new Float32Array(k * 2), 2);
  if (cell) for (let i = 0; i < k; i++) uv.setXY(i, uv.getX(i) + cell[0], uv.getY(i) + cell[1]);
  r.setAttribute('uv', uv);
  r.setAttribute('aUv2', o.attributes.aUv2 ? o.attributes.aUv2.clone() : uv.clone());
  r.setAttribute('aYon', o.attributes.aYon ? o.attributes.aYon.clone() : new T.BufferAttribute(new Float32Array(k).fill(1), 1));
  r.setAttribute('aTur', new T.BufferAttribute(new Float32Array(k).fill(tur), 1));
  r.setIndex(o.index ? o.index.clone() : Array.from({ length: k }, (_, i) => i));
  return r;
};
function mashinaGeo(id) {
  const m = carModels.get(id), w = wheelGeometries(), g = [tekis(m.body[1], 0, 0), tekis(m.glass[1], 0, 1)];
  const spec = SPECS[id], cell = m.cell;
  for (const s of [-1, 1]) for (const z of [].concat(spec.wheelZ)) {
    const x = (s * spec.track) / 2;
    g.push(tekis(w.tire.clone().scale(1, spec.r, spec.r).translate(x, spec.r, z), 0, 2));
    g.push(tekis(w.rim.clone().scale(1, spec.r * m.disk, spec.r * m.disk).translate(x, spec.r, z), 0, 3, cell));
  }
  for (const [k, tur] of [['front', 4], ['rear', 5]]) if (m[k]) g.push(tekis(m[k], 0, tur));
  return mergeGeometries(g);
}
function mashinaMat(atlas) {
  const m = new T.MeshBasicMaterial({ side: T.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, hovliNur, { uAtlas: { value: atlas } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aUv2; attribute float aYon, aTur; varying vec2 vU1, vU2; varying float vYon, vTur; varying vec3 vNw, vWp;')
      .replace('#include <project_vertex>', `
        vU1 = uv; vU2 = aUv2; vYon = aYon; vTur = aTur;
        mat4 im = modelMatrix * instanceMatrix; vNw = mat3( im ) * normal; vWp = ( im * vec4( transformed, 1.0 ) ).xyz;
        #include <project_vertex>
        if ( aTur > 3.5 ) { mvPosition.xyz -= normalize( mvPosition.xyz ) * 0.05; gl_Position = projectionMatrix * mvPosition; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uAtlas; uniform vec3 uRang, uOsmonR, uYonD; uniform float uChiroq; varying vec2 vU1, vU2; varying float vYon, vTur; varying vec3 vNw, vWp;')
      .replace('#include <color_fragment>', `
        vec4 t = mix( texture2D( uAtlas, vU2 ), texture2D( uAtlas, vU1 ), smoothstep( 0.4, 0.6, vYon ) );
        vec3 N = normalize( vNw ), E = normalize( cameraPosition - vWp ), c; float boyoq = 0.0, sil = 0.0;
        if ( dot( N, E ) < 0.0 ) N = -N;
        if ( vTur > 3.5 ) { // chiroq linzasi
          float lm = max( t.r, max( t.g, t.b ) );
          if ( t.a > 0.8 || lm < 0.12 ) discard;
          diffuseColor.rgb = t.rgb * uRang + ( vTur > 4.5 ? vec3( 1.0, 0.06, 0.03 ) : vec3( 1.0, 0.86, 0.62 ) ) * lm * ( 0.12 + 1.9 * uChiroq );
        } else {
          if ( vTur < 0.5 ) { if ( t.a < 0.25 ) discard; boyoq = smoothstep( 0.62, 0.88, t.a ); c = t.rgb * mix( vec3( 1.0 ), vColor.rgb, boyoq ); sil = 0.25 + 0.75 * boyoq; if ( ! gl_FrontFacing ) { c = vec3( 0.012 ); sil = 0.0; } }
          else if ( vTur < 1.5 ) { c = vec3( 0.03, 0.04, 0.05 ); sil = 1.6; }
          else if ( vTur < 2.5 ) c = vec3( 0.022 );
          else { c = texture2D( uAtlas, vU1 ).rgb; sil = 0.4; }
          float l = max( dot( N, uYonD ), 0.0 );
          vec3 nur = uRang * ( 0.42 + 0.2 * N.y + 0.66 * l ) * mix( 0.45, 1.0, smoothstep( 0.0, 0.55, vWp.y + 0.05 ) );
          vec3 R = reflect( -E, N );
          float fr = 0.05 + 0.6 * pow( 1.0 - max( dot( N, E ), 0.0 ), 4.0 );
          vec3 aks = mix( uRang * vec3( 0.2, 0.22, 0.18 ), uOsmonR, smoothstep( -0.08, 0.25, R.y ) );
          float yal = pow( max( dot( R, uYonD ), 0.0 ), 90.0 );
          diffuseColor.rgb = c * nur + ( aks * fr + uRang * yal * 1.6 ) * sil;
        }`);
  };
  return m;
}

/** Mashinalar. joylar(i) — har kadr matritsa beruvchi tashqarida. Modellar kelganda tayyor(meshlar) chaqiriladi */
export function hovliMashinalari(root, quality, soni, tayyor) {
  const XIL = ['cobalt', 'taxi', 'elektr', 'hashamat', 'gentra', 'sport'];
  mashinaKelganda(() => {
    if (!carModels.size) return;
    const mat = mashinaMat(loadCarAtlas(quality, 8)), n = Math.ceil(soni / XIL.length), set = [];
    const RANG = ['#f3f3f0', '#1f3f70', '#a9adb0', '#7d1f26', '#e9e4d6', '#24272b', '#f6f6f3', '#4c6a5b', '#c9ccce', '#8f3b2c', '#30343a', '#f0efe9', '#5c7ea6', '#d8c9a8'];
    XIL.forEach((id, k) => {
      const geo = mashinaGeo(id), im = new T.InstancedMesh(geo, mat, n);
      im.count = 0;
      im.frustumCulled = false;
      for (let i = k; i < soni; i += XIL.length) { im.setColorAt(im.count, new T.Color(id === 'taxi' ? '#f2b91d' : RANG[i % RANG.length])); set[i] = [im, im.count++]; }
      root.add(im);
    });
    tayyor(set);
  });
}

function odamMat() {
  const m = new T.MeshBasicMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, hovliNur);
    qadamUla(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNw; varying vec4 vR; varying float vS;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vNw = mat3( modelMatrix * instanceMatrix ) * normal; vR = aRang; vS = aSoya * mix( 0.7, 1.0, smoothstep( 0.0, 0.9, position.y ) );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRang, uYonD; varying vec3 vNw; varying vec4 vR; varying float vS;')
      .replace('#include <color_fragment>', 'vec3 N = normalize( vNw ); diffuseColor.rgb = mix( vColor.rgb, vR.rgb, vR.a ) * uRang * vS * ( 0.46 + 0.16 * N.y + 0.72 * max( dot( N, uYonD ), 0.0 ) );');
  };
  return m;
}
export function hovliPiyodalari(root, soni) {
  const mat = odamMat(), G = qiyofalar(), n = Math.ceil(soni / G.length), set = [];
  const KIY = ['#e7dcc6', '#a9423f', '#3f6186', '#7c8f5a', '#d99a3c', '#59606b', '#c9707e', '#2f5d57', '#efeae0', '#7a5a86', '#b5653c', '#8fb0c4'];
  G.forEach((g, k) => {
    const im = new T.InstancedMesh(g, mat, n);
    im.count = 0;
    im.frustumCulled = false;
    for (let i = k; i < soni; i += G.length) { im.setColorAt(im.count, new T.Color(KIY[(i * 5) % KIY.length])); set[i] = [im, im.count++]; }
    root.add(im);
  });
  return set;
}

/** Chinor va jo'kalar: ko'chadagi daraxtlarning yengil (LOD1) geometriyasi */
export function hovliDaraxtlari(root, joylar, quality) {
  daraxtNamuna(['chinor', 'akatsiya'], 1, quality).then((namuna) => {
    const pose = new T.Object3D();
    namuna.forEach(({ tana, barg, tanaTex, bargTex, tint }, k) => {
      const L = joylar.filter((_, i) => i % namuna.length === k);
      const mk = (geo, tex, leaf) => {
        const m = new T.MeshBasicMaterial({ map: tex, color: '#ffffff', side: leaf ? T.DoubleSide : T.FrontSide, alphaTest: leaf ? 0.4 : 0, vertexColors: !!geo.attributes.color });
        m.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, hovliNur, { uTint: { value: new T.Color(leaf ? tint : '#d9cfbe') } });
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uVaqt; varying vec3 vNw; varying float vH;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              { float h = clamp( position.y, 0.0, 1.0 ), ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17; vH = h;
                transformed.x += ( sin( uVaqt * 1.2 + ph ) * 0.6 + sin( uVaqt * 2.4 + ph * 1.7 ) * 0.4 ) * h * h * 0.016;
                transformed.z += cos( uVaqt * 1.05 + ph ) * h * h * 0.011;
                ${leaf ? 'transformed += normal * sin( uVaqt * 4.6 + dot( position, vec3( 37.0, 17.0, 23.0 ) ) ) * 0.0042;' : ''} }`)
            .replace('#include <project_vertex>', '#include <project_vertex>\n vNw = mat3( modelMatrix * instanceMatrix ) * normal;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRang, uYonD, uTint; varying vec3 vNw; varying float vH;')
            .replace('#include <map_fragment>', leaf ? `#include <map_fragment>
              { vec2 tx = vMapUv * vec2( textureSize( map, 0 ) ); float lod = 0.5 * log2( max( dot( dFdx( tx ), dFdx( tx ) ), dot( dFdy( tx ), dFdy( tx ) ) ) ); diffuseColor.a *= 1.0 + max( 0.0, lod ) * 0.28; }` : '#include <map_fragment>')
            .replace('#include <color_fragment>', `#include <color_fragment>
              { vec3 N = normalize( vNw ); float l = dot( N, uYonD );
                diffuseColor.rgb *= uTint * uRang * ${leaf ? 'mix( vec3( 0.42, 0.52, 0.5 ), vec3( 2.05, 1.95, 1.35 ), smoothstep( -0.55, 0.95, l ) ) * mix( 0.62, 1.1, smoothstep( 0.3, 0.95, vH ) )' : '( 0.75 + 0.8 * max( l, 0.0 ) )'}; }`);
        };
        const im = new T.InstancedMesh(geo, m, L.length);
        L.forEach(([x, z, s], i) => {
          const h = 8.8 * s;
          pose.position.set(x, -0.08, z); pose.rotation.y = i * 2.17 + k; pose.scale.set(h * 0.96, h, h * 0.96); pose.updateMatrix();
          im.setMatrixAt(i, pose.matrix);
          im.setColorAt(i, new T.Color().setHSL(0.15 + (i % 5) * 0.035, 0.22, 0.86 + (i % 3) * 0.05));
        });
        im.frustumCulled = false;
        root.add(im);
      };
      mk(tana, tanaTex, false);
      mk(barg, bargTex, true);
    });
  }).catch((e) => console.warn('[hovli] daraxt', e));
}
