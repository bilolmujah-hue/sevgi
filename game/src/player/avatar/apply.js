import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { findBone } from '../character.js';
import { SKIN, HAIR_COLOR, normalizeAvatar, resolveLook } from './options.js';
import { maskedGeometry, maskedIndex } from './library.js';
import { watchGeometry, bagGeometry, handbagGeometry, getDoppiTexture, getAtlasTexture, getHairNoise } from './parts.js';

// Avatarni personajga kiydirish.
//  * soch, soqol, ko'zoynak, kiyim, oyoq kiyim, do'ppi, ro'mol — haqiqiy skinned mesh'lar (library.js),
//    asosiy skeletga ulanadi. Kiyim ostidagi teri chizilmaydi (`_hide` bitlari) — teshib chiqmaydi.
//  * soat va sumka — kichik protsedural qismlar, suyakka biriktiriladi (nuqtalar manifest.json da).
//  * gavda va yuz slayderlari — suyak masshtablari.
//  * piyodalar (lod): tanlangan hamma qism BITTA mesh'ga birlashadi (1 draw call).

const lin = (hex) => new THREE.Color(hex); // sRGB → chiziqli

const batchMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });
const matCache = new Map();
const mat = (key, make) => {
  if (!matCache.has(key)) matCache.set(key, make());
  return matCache.get(key);
};
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
const geoCache = new Map();
const cached = (key, make) => {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
};

/** Soch materiali: do'ppi kiyilganda uning ichidagi tolalar chizilmaydi (uCap tekisligi, bind fazosida) */
function hairMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.58, alphaTest: 0.42, side: THREE.DoubleSide });
  const cap = { value: new THREE.Vector4(0, 0, 0, 0) };
  const rim = { value: new THREE.Vector3(1, 1, 0) }; // do'ppi jiyagi: yarim kenglik, yarim uzunlik, markaz z
  m.userData.cap = cap;
  m.userData.rim = rim;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCap = cap;
    sh.uniforms.uRim = rim;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform vec4 uCap;\nuniform vec3 uRim;\nvarying vec2 vCapYZ;\nvoid main() {\nvCapYZ = position.yz;')
      // do'ppi ostida hajmli soch bosiladi: jiyak yonida uning o'lchamiga siqiladi, pastga qarab bo'shaydi
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      if (uCap.w > 0.5) {
        float below = uCap.x + uCap.y * (position.z - uCap.z) - position.y;
        vec2 e = vec2(position.x, position.z - uRim.z) / uRim.xy;
        float r = length(e);
        float f = 1.0 - smoothstep(0.012, 0.085, below);
        if (r > 1.0) transformed.xz = vec2(0.0, uRim.z) + e * uRim.xy * mix(1.0, 1.0 / r, f);
      }`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec4 uCap;\nvarying vec2 vCapYZ;\nvoid main() {\nif (uCap.w > 0.5 && vCapYZ.x > uCap.x + uCap.y * (vCapYZ.y - uCap.z)) discard;');
  };
  m.customProgramCacheKey = () => 'soch-v2';
  return m;
}

/** Soqol: yuz sirtidan ko'tarilgan qatlamlar, tolalar shovqin bilan kesiladi; qirtishlangani — yengil soya */
function beardMaterial(stubble) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, transparent: stubble, depthWrite: !stubble });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: getHairNoise() };
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float _dens;\nattribute float _layer;\nvarying vec2 vBr;\nvarying vec2 vBrUv;\nvoid main() {\nvBr = vec2(_dens, _layer);\nvBrUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform sampler2D uNoise;\nvarying vec2 vBr;\nvarying vec2 vBrUv;\nvoid main() {\nfloat brN = texture2D(uNoise, vBrUv * 1.5).r;\n${stubble ? '' : 'if (brN < 1.0 - vBr.x * (0.95 - vBr.y * 0.6)) discard;'}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${stubble ? 'diffuseColor.a *= vBr.x * (0.18 + 0.5 * brN);' : 'diffuseColor.rgb *= 0.55 + vBr.y * 0.7;'}`);
  };
  m.customProgramCacheKey = () => 'soqol-' + stubble;
  return m;
}

/**
 * character: createCharacter() natijasi; lib: createAvatarLibrary(); g: jins.
 * lod: piyodalar varianti (bitta mesh, animatsiyasiz yuz).
 */
export function createAvatarRig(character, { lib, gender: g, lod = false, castShadow = true }) {
  const { model, holder } = character;
  const C = lib.chars[g];
  const { meta } = C;
  const B = (n) => findBone(model, n);
  const bones = {
    spine: B('Spine'), spine2: B('Spine2'), neck: B('Neck'), head: B('Head'),
    lShoulder: B('LeftShoulder'), rShoulder: B('RightShoulder'), lUpLeg: B('LeftUpLeg'), rUpLeg: B('RightUpLeg'),
    lForeArm: B('LeftForeArm'), lHand: B('LeftHand'), rHand: B('RightHand'),
  };
  const rest = new Map();
  for (const b of Object.values(bones)) if (b) rest.set(b, { pos: b.position.clone(), scale: b.scale.clone() });

  const base = {};
  model.traverse((o) => {
    if (o.isSkinnedMesh) base[o.material.name === 'Lod' ? 'Tana' : o.material.name || o.name] = o;
  });
  const bodyMesh = base.Teri || base.Tana;
  const { skeleton } = bodyMesh;
  const parentOf = bodyMesh.parent;
  const bodyGeo = bodyMesh.geometry;
  const skinTint = (i) => {
    const c = lin(SKIN[i]);
    return c.setRGB(c.r / meta.skinMean[0], c.g / meta.skinMean[1], c.b / meta.skinMean[2]);
  };
  const cloth = (hex) => lin(hex).multiplyScalar(1 / meta.grey);

  // ---- asosiy materiallar
  const M = {};
  if (!lod) {
    M.skin = new THREE.MeshStandardMaterial({ map: bodyMesh.material.map, roughness: 0.62 });
    bodyMesh.material = M.skin;
    base.Koz.material = new THREE.MeshStandardMaterial({ map: base.Koz.material.map, roughness: 0.18 });
    base.Tish.material = new THREE.MeshStandardMaterial({ map: base.Tish.material.map, roughness: 0.35 });
    const soft = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.8, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    base.Kiprik.material = soft(base.Kiprik.material.map);
    M.brow = base.Qosh.material = soft(base.Qosh.material.map);
    base.Kiprik.renderOrder = base.Qosh.renderOrder = 2;
    for (const o of Object.values(base)) {
      o.frustumCulled = false;
      o.receiveShadow = true;
      o.castShadow = castShadow && o === bodyMesh;
    }
  } else {
    bodyMesh.material = C.lodMaterial ??= Object.assign(new THREE.MeshStandardMaterial({ map: C.lodParts.material.map, vertexColors: true, alphaTest: 0.4, roughness: 0.75, side: THREE.DoubleSide }), { name: 'Lod' });
    bodyMesh.frustumCulled = false;
    bodyMesh.castShadow = castShadow;
    bodyMesh.receiveShadow = true;
  }

  // ---- kiyilgan qismlar (skinned)
  const worn = []; // {mesh, own: [materiallar]}
  const pool = {}; // kind → material (rig'ga tegishli, qayta ishlatiladi)
  const material = (kind, make) => (pool[kind] ??= make());

  function materialFor(id, part, spec) {
    const slot = meta.items[id].slot;
    if (slot === 'hair') {
      const m = material('hair', hairMaterial);
      m.map = part.map;
      m.color.copy(cloth(spec.color));
      return m;
    }
    if (slot === 'beard') {
      const st = id === 'soqol_qirtish';
      const m = material('beard' + st, () => beardMaterial(st));
      m.color.copy(lin(spec.color)).multiplyScalar(1.15);
      return m;
    }
    if (slot === 'glasses') return mat('koz' + id, () => std('#ffffff', { map: part.map, roughness: 0.25, metalness: 0.35, side: THREE.DoubleSide }));
    if (id === 'doppi') return mat('doppi', () => std('#ffffff', { map: getDoppiTexture(), roughness: 0.85, side: THREE.DoubleSide }));
    const inner = /_ichki$/.test(part.name);
    const key = slot + (inner ? '-ichki' : '') + (part.map ? '' : '-tekis');
    const m = material(key, () => new THREE.MeshStandardMaterial({ roughness: slot === 'shoes' ? 0.55 : 0.85, side: THREE.DoubleSide, alphaTest: 0.3 }));
    if (spec.atlas) {
      m.map = getAtlasTexture(spec.id === 'romol' ? null : spec.color, spec.id === 'romol' ? 1 : 3);
      m.color.set('#ffffff');
    } else {
      m.map = part.map;
      const c = inner ? spec.inner : spec.color;
      m.color.copy(part.map ? cloth(c) : lin(c));
    }
    return m;
  }

  function clear() {
    for (const w of worn) w.parent?.remove(w);
    worn.length = 0;
    for (const o of attached) {
      o.parent?.remove(o);
      o.geometry.dispose(); // birlashtirilgan geometriya har safar yangi
    }
    attached.length = 0;
  }

  // ---- suyakka biriktiriladigan mayda qismlar. Bind fazosidagi matritsa → suyak lokal (boneInverse),
  // shuning uchun animatsiya o'rtasida ham to'g'ri joyga tushadi.
  const attached = [];
  const boneIx = new Map(skeleton.bones.map((b, i) => [b, i]));
  const bindPos = (b) => new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[boneIx.get(b)].clone().invert());
  function attach(bone, geos, pos, quat = new THREE.Quaternion(), scale = 1) {
    const local = skeleton.boneInverses[boneIx.get(bone)].clone().multiply(new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(scale, scale, scale)));
    const list = geos.map(([geo, color]) => {
      const q = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const n of Object.keys(q.attributes)) if (n !== 'position' && n !== 'normal') q.deleteAttribute(n);
      q.applyMatrix4(local);
      const n = q.attributes.position.count;
      const col = new Float32Array(n * 3);
      const c = lin(color);
      for (let i = 0; i < n; i++) c.toArray(col, i * 3);
      return q.setAttribute('color', new THREE.BufferAttribute(col, 3));
    });
    const mesh = new THREE.Mesh(mergeGeometries(list, false), batchMat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    bone.add(mesh);
    attached.push(mesh);
    return mesh;
  }

  function accessories(a, look) {
    character.handbag = null;
    const S = 1 / (meta.height / meta.modelHeight); // protsedural qismlar metrda, model esa o'z masshtabida
    if (a.watch) {
      const W = new THREE.Vector3(...meta.points.wristL);
      const dir = W.clone().sub(bindPos(bones.lForeArm)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const band = ['', '#8d9299', '#c79a3a', '#18181c'][a.watch];
      const [b, f] = cached('watch', watchGeometry);
      attach(bones.lForeArm, [[b, band], [f, a.watch === 3 ? '#2b6cff' : '#f4f2ea']], W.addScaledVector(dir, -0.012), q, S * (g === 'm' ? 1.0 : 0.86));
    }
    const bagCol = ['#4a2e1c', '#1a1a1c', '#7a5a3a', '#6a1c2a'][a.bottom % 4];
    if (a.bag === 1 || a.bag === 2) {
      // tasma aynan kiyilgan kiyim sirtiga yotqiziladi (har kiyim uchun bir marta hisoblanadi)
      const over = look.list.find((x) => ['outer', 'top', 'dress'].includes(meta.items[x.id].slot));
      const geo = cached(`bag${a.bag}${g}${over.id}`, () => {
        const src = lod ? [C.lodParts[over.id]] : lib.get(g, over.id).map((x) => x.geometry);
        const targets = src.filter(Boolean).map((x) => new THREE.Mesh(x, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
        const ray = new THREE.Raycaster();
        const hit = (o, d) => {
          ray.set(o, d);
          return ray.intersectObjects(targets)[0]?.distance ?? null;
        };
        const sh = bindPos(B('LeftArm'));
        return bagGeometry(a.bag, hit, { shoulder: sh.y + 0.02, hip: bindPos(B('Hips')).y + 0.06, z: bindPos(bones.spine2).z });
      });
      attach(bones.spine2, [[geo, bagCol]], new THREE.Vector3());
    }
    if (a.bag === 3) {
      // qo'l pastga tushganda sumka osilib tursin: "past" yo'nalishi — bilakdan kaftga
      const H = bindPos(bones.rHand);
      const dir = H.clone().sub(bindPos(B('RightForeArm'))).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      character.handbag = attach(bones.rHand, [[cached('handbag', handbagGeometry), bagCol]], H.addScaledVector(dir, 0.055), q, S);
    }
  }

  // ---------------------------------------------------------------- kiydirish
  const parts = { body: bodyMesh, face: Object.values(base) };
  function dressFull(a, look) {
    clear();
    let mask = 0;
    for (const s of look.list) mask |= C.bits[s.id] || 0;
    bodyMesh.geometry = maskedGeometry(bodyGeo, mask);
    M.skin.color.copy(skinTint(a.skin));
    M.brow.color.copy(cloth(HAIR_COLOR[a.hairColor])).multiplyScalar(0.55);
    parts.face = Object.values(base);
    const covered = look.list.some((s) => EAR_COVER.has(s.id));
    for (const s of look.list) {
      for (const part of lib.get(g, s.id)) {
        const geo = covered && meta.items[s.id].slot === 'glasses' ? frontOnly(part.geometry, meta.points.eyeL[2] + 0.004) : maskedGeometry(part.geometry, mask);
        const mesh = new THREE.SkinnedMesh(geo, materialFor(s.id, part, s));
        mesh.name = s.id;
        mesh.bind(skeleton, bodyMesh.bindMatrix);
        mesh.frustumCulled = false;
        mesh.castShadow = castShadow && meta.items[s.id].slot !== 'beard';
        mesh.receiveShadow = true;
        if (meta.items[s.id].slot === 'beard') mesh.renderOrder = 1;
        parentOf.add(mesh);
        worn.push(mesh);
        if (mesh.morphTargetDictionary) parts.face.push(mesh); // soqol yuz bilan birga harakatlanadi
      }
    }
    if (pool.hair) pool.hair.userData.cap.value.set(...meta.points.cap, a.doppi ? 1 : 0);
    if (a.doppi && pool.hair) {
      const d = lib.get(g, 'doppi')[0].geometry;
      if (!d.boundingBox) d.computeBoundingBox();
      const { min, max } = d.boundingBox;
      pool.hair.userData.rim.value.set(((max.x - min.x) / 2) * 1.02, ((max.z - min.z) / 2) * 1.02, (max.z + min.z) / 2);
    }
    accessories(a, look);
  }

  function dressLod(a, look) {
    clear();
    let mask = 0;
    for (const s of look.list) mask |= C.bits[s.id] || 0;
    const L = C.lodParts;
    const white = lin('#ffffff');
    const add = [[L.Tana, skinTint(a.skin)], [L.Koz, white], [L.Qosh, cloth(HAIR_COLOR[a.hairColor]).multiplyScalar(0.55)]];
    const cap = a.doppi ? meta.points.cap : null;
    for (const s of look.list) {
      const slot = meta.items[s.id].slot;
      const c = s.color == null ? white : cloth(s.id === 'doppi' ? '#1c1c1c' : slot === 'beard' && s.id === 'soqol_qirtish' ? '#7a5c48' : s.color);
      add.push([L[s.id], c, slot === 'hair' ? cap : null]);
      if (L[s.id + '_ichki']) add.push([L[s.id + '_ichki'], cloth(s.inner)]);
    }
    if (bodyMesh.geometry !== bodyGeo) bodyMesh.geometry.dispose();
    bodyMesh.geometry = mergeTinted(add, mask);
    accessories(a, look);
  }

  let sole = 0;
  /** Gavda va yuz slayderlari: suyak masshtablari (animatsiya faqat aylanishni o'zgartiradi) */
  function shape(a, look) {
    for (const [b, r] of rest) {
      b.position.copy(r.pos);
      b.scale.copy(r.scale);
    }
    holder.scale.setScalar(1 + a.height * 0.0075);
    const f = 1 + a.weight * 0.009;
    bones.spine.scale.setScalar(f);
    for (const b of [bones.neck, bones.lShoulder, bones.rShoulder]) b.scale.setScalar(1 / f);
    const sh = 1 + a.shoulders * 0.014;
    for (const b of [bones.lShoulder, bones.rShoulder]) b.position.copy(rest.get(b).pos).multiplyScalar(sh);
    const hipW = 1 + a.weight * 0.012;
    for (const b of [bones.lUpLeg, bones.rUpLeg]) b.position.copy(rest.get(b).pos).multiplyScalar(hipW);
    bones.head.scale.set(1 + a.faceWidth * 0.0065, 1 + a.faceLength * 0.0075, 1 + a.faceWidth * 0.0065);
    // poyafzal tagi yerda tursin
    const s = Math.min(0, ...look.list.map((x) => meta.items[x.id].sole ?? 0));
    model.position.y += (sole - s) * model.scale.y;
    sole = s;
  }

  let token = 0;
  /**
   * Avatarni qo'llaydi. Qismlar hali yuklanmagan bo'lsa, eski ko'rinish yuklanguncha qoladi
   * (birinchi marta — model ko'rsatilmaydi). Qaytaradi: normallangan avatar; tayyorligi — rig.ready.
   */
  function apply(input) {
    const a = normalizeAvatar({ ...input, gender: g });
    const look = resolveLook(a);
    const my = ++token;
    const put = () => {
      (lod ? dressLod : dressFull)(a, look);
      shape(a, look);
      model.visible = true;
    };
    const ids = look.list.map((s) => s.id);
    if (lod || ids.every((id) => lib.get(g, id))) {
      put();
      rig.ready = Promise.resolve();
    } else {
      if (!worn.length) model.visible = false;
      rig.ready = lib.preload(g, ids).then(() => my === token && put()).catch((e) => console.warn('Kiyim yuklanmadi', e));
    }
    return a;
  }

  const rig = { apply, parts, gender: g, ready: Promise.resolve() };
  character.gender = g;
  if (character.alive) {
    character.alive.meshes = () => (lod ? [] : parts.face); // ko'z yumish, tabassum shu mesh'larda
    const [mo, ear] = [meta.points.mouth, meta.points.earL];
    character.alive.cheekLocal = new THREE.Vector3(mo[0] + (ear[0] - mo[0]) * 0.62, mo[1] + 0.018, mo[2] + (ear[2] - mo[2]) * 0.4).applyMatrix4(skeleton.boneInverses[boneIx.get(bones.head)]);
    character.alive.mouthLocal = new THREE.Vector3(...meta.points.mouth).applyMatrix4(skeleton.boneInverses[boneIx.get(bones.head)]);
  }
  return rig;
}

/** Quloqni yopadigan sochlar: ko'zoynak bandi soch ostida qoladi, shuning uchun chizilmaydi */
const EAR_COVER = new Set(['soch_kare', 'soch_uzun', 'soch_buyra', 'soch_tolqin', 'soch_orim']);
const fronts = new WeakMap();
function frontOnly(geo, z) {
  if (fronts.has(geo)) return fronts.get(geo);
  const p = geo.attributes.position;
  const ix = geo.index.array;
  const keep = [];
  for (let i = 0; i < ix.length; i += 3) if (Math.max(p.getZ(ix[i]), p.getZ(ix[i + 1]), p.getZ(ix[i + 2])) > z) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  const out = geo.clone();
  out.setIndex(keep);
  fronts.set(geo, out);
  return out;
}

/** Tanlangan LOD qismlarini bitta geometriyaga: rang — vertex rangi, tekstura — umumiy atlas */
function mergeTinted(list, mask) {
  let nv = 0;
  const ixs = list.map(([geo, , cap]) => {
    let ix = maskedIndex(geo, mask);
    if (cap) {
      const p = geo.attributes.position;
      const inside = (i) => p.getY(i) > cap[0] + cap[1] * (p.getZ(i) - cap[2]);
      const keep = [];
      for (let i = 0; i < ix.length; i += 3) if (!(inside(ix[i]) && inside(ix[i + 1]) && inside(ix[i + 2]))) keep.push(ix[i], ix[i + 1], ix[i + 2]);
      ix = keep;
    }
    nv += geo.attributes.position.count;
    return ix;
  });
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const col = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const si = new Uint8Array(nv * 4);
  const sw = new Float32Array(nv * 4);
  const index = [];
  let o = 0;
  list.forEach(([geo, c], k) => {
    const A = geo.attributes;
    const n = A.position.count;
    for (let i = 0; i < n; i++) {
      const j = o + i;
      pos[j * 3] = A.position.getX(i); pos[j * 3 + 1] = A.position.getY(i); pos[j * 3 + 2] = A.position.getZ(i);
      nor[j * 3] = A.normal.getX(i); nor[j * 3 + 1] = A.normal.getY(i); nor[j * 3 + 2] = A.normal.getZ(i);
      uv[j * 2] = A.uv.getX(i); uv[j * 2 + 1] = A.uv.getY(i);
      col[j * 3] = c.r; col[j * 3 + 1] = c.g; col[j * 3 + 2] = c.b;
      si[j * 4] = A.skinIndex.getX(i); si[j * 4 + 1] = A.skinIndex.getY(i); si[j * 4 + 2] = A.skinIndex.getZ(i); si[j * 4 + 3] = A.skinIndex.getW(i);
      sw[j * 4] = A.skinWeight.getX(i); sw[j * 4 + 1] = A.skinWeight.getY(i); sw[j * 4 + 2] = A.skinWeight.getZ(i); sw[j * 4 + 3] = A.skinWeight.getW(i);
    }
    for (const i of ixs[k]) index.push(o + i);
    o += n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(index);
  return g;
}
