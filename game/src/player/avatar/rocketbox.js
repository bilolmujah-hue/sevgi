import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createCharacter } from '../character.js';
import { createWardrobe, dress, skinUv } from './kiyim.js';
import { yalangOyoq } from './oyoq.js';
import { detal } from '../../core/detal.js';
import { sifatliTex } from '../../core/navbat.js';

// Microsoft Rocketbox personajlari (MIT): fotosurat asosidagi teri, soch va kiyim.
// Fayllar scripts/blender/rocketbox.py + scripts/rocketbox.mjs bilan tayyorlanadi (public/models/rb/).
//  * teri: rang fotosuratdan o'zgarishsiz (faqat ±10% och/to'q), roughness va specular xaritadan,
//    arzon subsurface: yorug'lik chegarasi yumshoq va iliq (faqat teri niqobida);
//  * ko'z: silliq shox parda (clearcoat) — bitta aniq yorug'lik nuqtasi, qovoq ostida soya;
//  * soch va kiprik: ikki o'tishli chizish — o'zagi oddiy (chuqurlik bilan), chekkasi shaffof.
//    Tanlangan sabab: composer'da MSAA yo'q (alpha-to-coverage ishlamaydi), hash esa donador ko'rinadi.

// A3 (yigit): portretdan bake qilingan yuz; mo'ylov alohida bo'lak, mato to'qimasi takrorlanuvchi plitkada (scripts/blender/yigit/)
const TEX = ['yuz', 'yuz_n', 'yuz_s', 'tana', 'tana_n', 'tana_s', 'soch', 'qobiq', 'qobiq_n', 'yumuq'];

export async function loadRocketbox(loadGLTF, renderer, quality) {
  const manifest = await (await fetch('models/rb/manifest.json')).json();
  const size = quality.rank >= 2 ? '2k' : '1k';
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const chars = {};
  await Promise.all(
    Object.entries(manifest.characters).map(async ([g, meta]) => {
      const names = meta.moylov ? [...TEX, 'moylov'] : TEX;
      const [gltf, ...tex] = await Promise.all([loadGLTF(`models/${meta.dir}model.glb`), ...names.map((n) => sifatliTex(`models/${meta.dir}${size}/${n}.webp`, `models/${meta.dir}1k/${n}.webp`))]);
      const t = {};
      tex.forEach((x, i) => {
        x.flipY = false; // glTF UV
        const n = names[i];
        x.colorSpace = /_[ns]$/.test(n) ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        x.anisotropy = aniso;
        t[n] = x;
      });
      chars[g] = { meta, gltf, tex: t };
    }),
  );
  return { chars, genders: Object.keys(chars), wardrobe: createWardrobe(loadGLTF, quality, aniso) };
}

// ---------------------------------------------------------------- materiallar
const PHYS = THREE.ShaderChunk.lights_physical_pars_fragment;
const DIRECT = PHYS.match(/reflectedLight\.directDiffuse \+= irradiance \* [^;]+;/g)?.[0];
if (!DIRECT) console.warn('three yangilangan: teri shader joyi topilmadi');
const SKIN_PARS = 'float gSkin = 0.0;\nvec3 gSoftN = vec3( 0.0 );\n' + PHYS.replace(DIRECT, /* glsl */ `
	// faqat diffuz qism: yaltirash (specular) haqiqiy dotNL bilan qoladi, aks holda chekkada uchqun chiqadi
	if ( gSkin > 0.01 ) {
		// qizil nur terida uzoqroq tarqaladi: soyaga o'tish yumshoq va iliq, mayda relyef qizilda silliqroq
		float s = dot( gSoftN, directLight.direction );
		vec3 w = vec3( 0.2, 0.1, 0.06 );
		vec3 nl = mix( vec3( dot( geometryNormal, directLight.direction ) ), vec3( s ), vec3( 0.6, 0.45, 0.35 ) );
		vec3 soft = clamp( ( nl + w ) / ( ( 1.0 + w ) * ( 1.0 + w ) ), 0.0, 1.0 );
		irradiance = mix( irradiance, soft * directLight.color, gSkin );
	}
	${DIRECT}`);

/** Yuz qatlamlari: mo'ylov (uMo = 0 — mo'ylovsiz) va yumuq qovoq (uYum = pirpiratish kuchi). Har biri UV bo'lagi */
function faceLayers(m, tex, meta) {
  const prev = m.onBeforeCompile;
  const L = [['Yum', tex.yumuq, meta.yumuq, 0], ...(tex.moylov ? [['Mo', tex.moylov, meta.moylov, 1]] : [])];
  const on = (m.userData.layers = {});
  for (const [n, , , v] of L) on[n] = { value: v };
  m.onBeforeCompile = (sh) => {
    prev(sh);
    let decl = '';
    let code = '';
    for (const [n, t, box] of L) {
      Object.assign(sh.uniforms, { [`u${n}Tex`]: { value: t }, [`u${n}Box`]: { value: new THREE.Vector4(...box) }, [`u${n}`]: on[n] });
      decl += `uniform sampler2D u${n}Tex; uniform vec4 u${n}Box; uniform float u${n};\n`;
      code += `{ vec2 q = ( vMapUv - u${n}Box.xy ) / ( u${n}Box.zw - u${n}Box.xy );
        vec4 h = textureGrad( u${n}Tex, clamp( q, 0.0, 1.0 ), dFdx( q ), dFdy( q ) );
        if ( q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, h.rgb, h.a * u${n} ); }`;
    }
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', decl + 'void main() {').replace('#include <map_fragment>', '#include <map_fragment>\n' + code);
  };
  m.customProgramCacheKey = () => 'rb-yuz-' + L.length;
  return m;
}

/** Soch qobig'i: to'rt tomondan proyeksiya qilingan hajm; chetida tolali alfa. Ikki o'tish: o'zak + shaffof chet */
function shellMaterials(tex) {
  const base = { map: tex.qobiq, normalMap: tex.qobiq_n, normalScale: new THREE.Vector2(1, 1), roughness: 0.6 };
  const core = new THREE.MeshStandardMaterial({ ...base, alphaTest: 0.6, alphaToCoverage: true });
  const edge = new THREE.MeshStandardMaterial({ ...base, transparent: true, depthWrite: false, alphaTest: 0.02 });
  for (const m of [core, edge]) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.35; material.specularColorBlended *= 0.35; material.specularF90 *= 0.3;');
    };
    m.customProgramCacheKey = () => 'rb-qobiq';
  }
  return [core, edge];
}

/** Teri/mato: _s xarita — R teri niqobi, G roughness, B specular */
function surface(map, normalMap, packed, normalScale) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: packed, roughness: 1, side: THREE.DoubleSide, normalScale: new THREE.Vector2(normalScale, normalScale) });
  const tone = { value: 1 };
  m.userData.tone = tone;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTone = tone;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform float uTone;\nvoid main() {')
      .replace('#include <lights_physical_pars_fragment>', SKIN_PARS)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        vec4 pk = texture2D( roughnessMap, vRoughnessMapUv );
        float roughnessFactor = roughness * pk.g;
        gSkin = pk.r;
        diffuseColor.rgb *= mix( 1.0, uTone, gSkin );`)
      .replace('#include <lights_physical_fragment>', /* glsl */ `#include <lights_physical_fragment>
        gSoftN = normalize( nonPerturbedNormal );
        material.specularColor *= pk.b;
        material.specularColorBlended *= pk.b;
        material.specularF90 *= pk.b;`)
      // atrof yorug'ligi ham terida biroz iliqroq (chekkada)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        { float rimS = pow( 1.0 - saturate( dot( gSoftN, geometryViewDir ) ), 3.0 ) * gSkin;
          reflectedLight.indirectDiffuse *= vec3( 1.0 ) + rimS * vec3( 0.25, 0.08, 0.02 ); }`);
  };
  m.customProgramCacheKey = () => 'rb-surface-3';
  return detal(m, { tur: 'teri', k: 34, kuch: 0.2, rang: 0.07, niqob: 'gSkin' });
}

/** Ko'z: iris rangi teksturadan, ustida silliq shox parda. Yuqori qovoq soyasi — ko'zning UV'sida */
function eyeMaterial(map, coat = 1, spot = 1) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: coat, clearcoatRoughness: 0.03, specularIntensity: coat < 1 ? 0.25 : 1 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
      vec2 e = ( vMapUv - vec2( 0.2625, 0.932 ) ) / 0.05; // iris markazi
      float lid = smoothstep( 0.15, -0.75, e.y );
      float side = smoothstep( 0.7, 1.5, abs( e.x ) );
      diffuseColor.rgb *= ( 1.0 - 0.6 * lid ) * ( 1.0 - 0.35 * side ) * 0.92;`);
    // shox pardadagi yorug'lik nuqtasi: osmonning yorqin joyi (kamera ustidan, biroz chapda)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
      // yorug'lik nuqtasi ko'zning o'zida (iris ustida, tepada) — har burchakdan ko'rinadi; pastda shox parda jilosi
      float glint = 1.0 - smoothstep( 0.055, 0.1, length( e - vec2( 0.11, - 0.1 ) ) );
      float jilo = ( 1.0 - smoothstep( 0.28, 0.62, length( e - vec2( 0.0, 0.1 ) ) ) ) * smoothstep( 0.05, 0.42, e.y );
      vec3 atrof = reflectedLight.indirectDiffuse * 2.2 + reflectedLight.directDiffuse * 1.4 + 0.1;
      reflectedLight.directSpecular += glint * ( atrof * 3.0 + 0.45 ) + jilo * diffuseColor.rgb * atrof * 1.5;`);
  };
  m.customProgramCacheKey = () => 'rb-eye-4-' + spot;
  return m;
}

/** Soch kartasida tola yo'nalishi (dP/dv) verteksda: shader yaltirashni tola bo'ylab silliq cho'zadi */
function strandTangents(g) {
  if (g.attributes.aStrand) return;
  const { position: p, uv, index } = { ...g.attributes, index: g.index };
  const out = new Float32Array(p.count * 3);
  const P = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < index.count; i += 3) {
    const v = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    v.forEach((k, j) => P[j].fromBufferAttribute(p, k));
    const u1 = uv.getX(v[1]) - uv.getX(v[0]), v1 = uv.getY(v[1]) - uv.getY(v[0]), u2 = uv.getX(v[2]) - uv.getX(v[0]), v2 = uv.getY(v[2]) - uv.getY(v[0]);
    const s = Math.sign(u1 * v2 - u2 * v1);
    P[1].sub(P[0]).multiplyScalar(-u2 * s);
    P[2].sub(P[0]).multiplyScalar(u1 * s).add(P[1]).normalize();
    for (const k of v) for (let a = 0; a < 3; a++) out[k * 3 + a] += P[2].getComponent(a);
  }
  g.setAttribute('aStrand', new THREE.BufferAttribute(out, 3));
}

const CUT = 0.55;
function hairMaterials(map, strands = false) {
  const base = { map, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 1 };
  const core = new THREE.MeshStandardMaterial({ ...base, alphaTest: CUT, alphaToCoverage: true });
  const edge = new THREE.MeshStandardMaterial({ ...base, transparent: true, depthWrite: false, alphaTest: 0.02 });
  for (const m of [core, edge]) {
    m.onBeforeCompile = (sh) => {
      // soch kartasining orqasi ham oldidek yoritiladi (qora tasma bo'lib qolmaydi)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        // soch osmonni ko'zgudek qaytarmaydi: aks kuchi teridagidan 4 marta kam
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.25; material.specularColorBlended *= 0.25; material.specularF90 *= 0.25;');
      // A3: tola bo'ylab cho'zilgan yaltirash (Kajiya–Kay): alohida tutamlar ko'rinadi, umumiy tus qora qoladi
      // Yakka ingichka tolalar qattiq kesilganda yuz yonida qora nuqtalarga bo'linardi: atrofi siyrak
      // joyni (xira mip bo'yicha) faqat yumshoq o'tish chizadi, rangi ham qo'shni tolalardan olinadi
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec4 keng = texture2D( map, vMapUv, 3.0 );
          ${m === core ? 'if ( keng.a < 0.42 ) discard;' : 'diffuseColor.a *= mix( 0.5, 1.0, smoothstep( 0.12, 0.5, keng.a ) );'}
          diffuseColor.rgb = mix( max( diffuseColor.rgb, keng.rgb * diffuse * 0.8 ), diffuseColor.rgb, smoothstep( 0.3, 0.8, keng.a ) ); }`);
      if (strands) sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec3 aStrand;\nvarying vec3 vStrand;\nvoid main() {')
        .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvStrand = normalMatrix * ( skinMatrix * vec4( aStrand, 0.0 ) ).xyz;');
      if (strands) sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vStrand;\nvoid main() {').replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        { vec3 T = normalize( vStrand + 1e-6 );
          float lm = dot( diffuseColor.rgb, vec3( 0.33 ) ) / 0.009;
          vec3 irr = reflectedLight.directDiffuse / max( diffuseColor.rgb, vec3( 0.002 ) );
          #if NUM_DIR_LIGHTS > 0
            vec3 H = normalize( directionalLights[ 0 ].direction + geometryViewDir );
            float th = dot( T, H ) + ( lm - 1.0 ) * 0.06;
            float k = pow( max( 0.0, 1.0 - th * th ), 36.0 );
            reflectedLight.directSpecular = reflectedLight.directSpecular * 0.3 + irr * k * 0.03 * clamp( lm, 0.1, 2.5 ) * vec3( 1.0, 0.86, 0.74 );
          #endif
          reflectedLight.indirectSpecular *= 0.35; }`);
    };
    m.customProgramCacheKey = () => (strands ? 'rb-hair-a4' : 'rb-hair-3') + (m === core);
  }
  return [core, edge];
}

// ---------------------------------------------------------------- oyoq ostidagi kontakt soya
let blobTex = null;
function blob() {
  if (!blobTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
  mesh.renderOrder = -0.5;
  return mesh;
}
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
function contactShadows(character) {
  for (const s of ['Left', 'Right']) {
    const m = blob();
    const foot = character.alive.b(s + 'Foot');
    const toe = character.alive.b(s + 'ToeBase');
    const restY = foot.getWorldPosition(_a).y - character.root.position.y;
    m.onBeforeRender = () => {
      foot.getWorldPosition(_a);
      toe.getWorldPosition(_b);
      const y = character.root.position.y;
      const lift = Math.max(0, Math.min(_a.y - restY, _b.y - 0.02) - y);
      m.material.opacity = 0.62 * Math.max(0, 1 - lift / 0.14);
      _q.setFromAxisAngle(UP, Math.atan2(_b.x - _a.x, _b.z - _a.z));
      _a.lerp(_b, 0.62).setY(y + 0.008);
      m.matrixWorld.compose(_a, _q, _s.set(0.21, 1, 0.42));
    };
    character.root.add(m);
  }
}

// ---------------------------------------------------------------- personaj
/** createCharacter + materiallar. Qaytaradi {character, rig}; rig.apply eski avatar maydonlarini xatosiz qabul qiladi */
export function createRocketboxCharacter(rb, g, { castShadow = true } = {}) {
  const { meta, gltf, tex } = rb.chars[g];
  const model = cloneSkinned(gltf.scene);
  const character = createCharacter(gltf, [], { model, height: meta.height, modelHeight: meta.modelHeight, native: meta });
  const mats = { Tana: surface(tex.tana, tex.tana_n, tex.tana_s, 1), Yuz: surface(tex.yuz, tex.yuz_n, tex.yuz_s, 1), Koz: eyeMaterial(tex.yuz, 0.25, 0.5), Kiprik: new THREE.MeshStandardMaterial({ color: g === 'f' ? '#1a0d08' : '#0d0a09', roughness: 0.8, side: THREE.DoubleSide }) };
  faceLayers(mats.Yuz, tex, meta);
  const hair = hairMaterials(tex.soch, true);
  const shell = shellMaterials(tex);
  const mo = [];
  const meshes = [];
  model.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  for (const o of [...meshes]) {
    const n = o.material.name;
    o.frustumCulled = false;
    o.receiveShadow = true;
    o.castShadow = castShadow && !['Koz', 'Soch', 'Kiprik', 'Moylov'].includes(n); // ingichka tolalar soyada dog' bo'lib ko'rinadi
    if (n === 'Soch' || n === 'Moylov' || n === 'Qobiq') {
      const [core, edge] = n === 'Qobiq' ? shell : hair;
      if (n !== 'Qobiq') strandTangents(o.geometry);
      o.material = core;
      const e = new THREE.SkinnedMesh(o.geometry, edge);
      if (o.morphTargetInfluences) {
        e.morphTargetDictionary = o.morphTargetDictionary;
        e.morphTargetInfluences = o.morphTargetInfluences;
      }
      e.bind(o.skeleton, o.bindMatrix);
      e.position.copy(o.position);
      e.quaternion.copy(o.quaternion);
      e.scale.copy(o.scale);
      e.frustumCulled = false;
      e.receiveShadow = true;
      e.renderOrder = n === 'Qobiq' ? 1 : 2;
      o.parent.add(e);
      meshes.push(e);
      if (n === 'Moylov') mo.push(o, e);
    } else o.material = mats[n];
  }
  const face = meshes.find((o) => o.material === mats.Yuz);
  const bi = face?.morphTargetDictionary?.blink;
  if (bi !== undefined) face.onBeforeRender = () => { const k = THREE.MathUtils.clamp(face.morphTargetInfluences[bi], 0, 1); mats.Yuz.userData.layers.Yum.value = k * k * (3 - 2 * k); };
  character.gender = g;
  character.alive.smileGain = 1.7; // Rocketbox yuzi jiddiyroq: tabassum shunga mos kuchaytiriladi
  character.alive.thick = true; // kiyim qalinligi bilan: kaft sirt ustida qoladi
  character.alive.meshes = () => meshes;
  model.updateMatrixWorld(true);
  const inv = character.alive.b('Head').matrixWorld.clone().invert().multiply(model.matrixWorld);
  character.alive.mouthLocal = new THREE.Vector3(...meta.points.mouth).applyMatrix4(inv);
  character.alive.cheekLocal = new THREE.Vector3(...meta.points.cheekL).applyMatrix4(inv);
  contactShadows(character);
  const skin = surface(tex.yuz, tex.yuz_n, tex.yuz_s, 1); // yalang'och bilak va boldir
  let worn = null;
  let want = 0;
  let yalang = false;
  let oyoq = null;
  character.yubkaKut = (on) => worn?.skirt && (worn.skirt.root.userData.kut = on);
  character.yubkada = () => !!worn?.skirt;
  character.yalang = (on) => {
    if (on === yalang) return;
    yalang = on;
    if (on) oyoq ??= yalangOyoq(character, skin, skinUv, g === 'f' ? 0.9 : 1.02);
    for (const m of oyoq || []) m.visible = on;
    for (const m of worn?.poyabzal || []) m.visible = !on;
  };
  const rig = {
    gender: g,
    /** Obraz almashtirish (1..3): yangisi yuklangach eskisi yechiladi */
    async setObraz(n) {
      n = [1, 2, 3].includes(n) ? n : 1;
      if (want === n) return rig.dressed;
      want = n;
      rig.dressed = (async () => {
        const parts = await rb.wardrobe.load(g, n);
        if (want !== n) return;
        const next = dress(model, parts, skin, { castShadow });
        worn?.dispose();
        worn = next;
        if (yalang) for (const m of worn.poyabzal) m.visible = false;
      })().catch((e) => {
        console.warn('Kiyim yuklanmadi', e);
        want = 0;
      });
      return rig.dressed;
    },
    get kiyim() { return worn; },
    parts: { body: meshes[0], face: meshes },
    ready: Promise.resolve(),
    apply(a) {
      const t = 1 + THREE.MathUtils.clamp((3 - (a?.skin ?? 3)) / 4, -1, 1) * 0.1; // teri tusi: ko'pi bilan ±10%
      mats.Yuz.userData.tone.value = mats.Tana.userData.tone.value = skin.userData.tone.value = t;
      rig.setObraz(a?.obraz ?? 1);
      if (a && 'moylov' in a) rig.setMoylov(a.moylov);
      return a;
    },
    /** Mo'ylovni yoqish/o'chirish (faqat A3 yigitda) */
    setMoylov(v) {
      const l = mats.Yuz.userData.layers.Mo;
      if (!l) return;
      l.value = v ? 1 : 0;
      for (const m of mo) m.visible = !!v;
    },
  };
  return { character, rig };
}
