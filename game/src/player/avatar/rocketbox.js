import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createCharacter } from '../character.js';

// Microsoft Rocketbox personajlari (MIT): fotosurat asosidagi teri, soch va kiyim.
// Fayllar scripts/blender/rocketbox.py + scripts/rocketbox.mjs bilan tayyorlanadi (public/models/rb/).
//  * teri: rang fotosuratdan o'zgarishsiz (faqat ±10% och/to'q), roughness va specular xaritadan,
//    arzon subsurface: yorug'lik chegarasi yumshoq va iliq (faqat teri niqobida);
//  * ko'z: silliq shox parda (clearcoat) — bitta aniq yorug'lik nuqtasi, qovoq ostida soya;
//  * soch va kiprik: ikki o'tishli chizish — o'zagi oddiy (chuqurlik bilan), chekkasi shaffof.
//    Tanlangan sabab: composer'da MSAA yo'q (alpha-to-coverage ishlamaydi), hash esa donador ko'rinadi.

const TEX = ['yuz', 'yuz_n', 'yuz_s', 'tana', 'tana_n', 'tana_s', 'soch'];

export async function loadRocketbox(loadGLTF, renderer, quality) {
  const manifest = await (await fetch('models/rb/manifest.json')).json();
  const size = quality.rank >= 2 ? '2k' : '1k';
  const tl = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const chars = {};
  await Promise.all(
    Object.entries(manifest.characters).map(async ([g, meta]) => {
      const [gltf, ...tex] = await Promise.all([loadGLTF(`models/${meta.dir}model.glb`), ...TEX.map((n) => tl.loadAsync(`models/${meta.dir}${size}/${n}.webp`))]);
      const t = {};
      tex.forEach((x, i) => {
        x.flipY = false; // glTF UV
        x.colorSpace = /_[ns]$/.test(TEX[i]) ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        x.anisotropy = aniso;
        t[TEX[i]] = x;
      });
      chars[g] = { meta, gltf, tex: t };
    }),
  );
  return { chars, genders: Object.keys(chars) };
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
  return m;
}

/** Ko'z: iris rangi teksturadan, ustida silliq shox parda. Yuqori qovoq soyasi — ko'zning UV'sida */
function eyeMaterial(map) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.03 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
      vec2 e = ( vMapUv - vec2( 0.2625, 0.932 ) ) / 0.05; // iris markazi
      float lid = smoothstep( 0.15, -0.75, e.y );
      float side = smoothstep( 0.7, 1.5, abs( e.x ) );
      diffuseColor.rgb *= ( 1.0 - 0.6 * lid ) * ( 1.0 - 0.35 * side ) * 0.92;`);
    // shox pardadagi yorug'lik nuqtasi: osmonning yorqin joyi (kamera ustidan, biroz chapda)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
      float glint = pow( saturate( dot( reflect( - geometryViewDir, normalize( nonPerturbedNormal ) ), normalize( vec3( - 0.42, 0.55, 0.72 ) ) ) ), 260.0 );
      reflectedLight.directSpecular += glint * 2.2 * ( reflectedLight.indirectDiffuse * 2.0 + reflectedLight.directDiffuse + 0.03 );`);
  };
  m.customProgramCacheKey = () => 'rb-eye-2';
  return m;
}

const CUT = 0.55;
function hairMaterials(map) {
  const base = { map, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 1 };
  const core = new THREE.MeshStandardMaterial({ ...base, alphaTest: CUT });
  const edge = new THREE.MeshStandardMaterial({ ...base, transparent: true, depthWrite: false, alphaTest: 0.02 });
  for (const m of [core, edge]) {
    m.onBeforeCompile = (sh) => {
      // soch kartasining orqasi ham oldidek yoritiladi (qora tasma bo'lib qolmaydi)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        // soch osmonni ko'zgudek qaytarmaydi: aks kuchi teridagidan 4 marta kam
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.25; material.specularColorBlended *= 0.25; material.specularF90 *= 0.25;');
    };
    m.customProgramCacheKey = () => 'rb-hair-2';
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
  const mats = { Tana: surface(tex.tana, tex.tana_n, tex.tana_s, 1), Yuz: surface(tex.yuz, tex.yuz_n, tex.yuz_s, 1), Koz: eyeMaterial(tex.yuz) };
  const [core, edge] = hairMaterials(tex.soch);
  const meshes = [];
  model.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  for (const o of [...meshes]) {
    const n = o.material.name;
    o.frustumCulled = false;
    o.receiveShadow = true;
    o.castShadow = castShadow && n !== 'Koz';
    if (n === 'Soch') {
      o.material = core;
      const e = new THREE.SkinnedMesh(o.geometry, edge);
      e.bind(o.skeleton, o.bindMatrix);
      e.position.copy(o.position);
      e.quaternion.copy(o.quaternion);
      e.scale.copy(o.scale);
      e.frustumCulled = false;
      e.receiveShadow = true;
      e.renderOrder = 2;
      o.parent.add(e);
      meshes.push(e);
    } else o.material = mats[n];
  }
  character.gender = g;
  character.alive.smileGain = 1.7; // Rocketbox yuzi jiddiyroq: tabassum shunga mos kuchaytiriladi
  character.alive.thick = true; // kiyim qalinligi bilan: kaft sirt ustida qoladi
  character.alive.meshes = () => meshes;
  model.updateMatrixWorld(true);
  const inv = character.alive.b('Head').matrixWorld.clone().invert().multiply(model.matrixWorld);
  character.alive.mouthLocal = new THREE.Vector3(...meta.points.mouth).applyMatrix4(inv);
  character.alive.cheekLocal = new THREE.Vector3(...meta.points.cheekL).applyMatrix4(inv);
  contactShadows(character);
  const rig = {
    gender: g,
    parts: { body: meshes[0], face: meshes },
    ready: Promise.resolve(),
    apply(a) {
      const t = 1 + THREE.MathUtils.clamp((3 - (a?.skin ?? 3)) / 4, -1, 1) * 0.1; // teri tusi: ko'pi bilan ±10%
      mats.Yuz.userData.tone.value = mats.Tana.userData.tone.value = t;
      return a;
    },
  };
  return { character, rig };
}
