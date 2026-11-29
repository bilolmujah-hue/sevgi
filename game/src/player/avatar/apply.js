import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { findBone } from '../character.js';
import { SKIN, HAIR_COLOR, CLOTH, SHOES, ROMOL_COLORS, normalizeAvatar } from './options.js';
import {
  hairGeometry, beardGeometry, glassesGeometry, doppiGeometry, romolGeometry, watchGeometry,
  bagGeometry, handbagGeometry, skirtGeometry, getDoppiTexture, getAtlasTexture,
} from './parts.js';

// Avatarni Mixamo personajiga qo'llash:
//  * suyak masshtablari: bo'y, yelka kengligi, tana to'laligi, yuz eni/bo'yi
//  * protsedural qismlar suyaklarga biriktiriladi: soch, soqol, ko'zoynak, do'ppi, ro'mol (Head),
//    soat (LeftHand), sumka (Spine2 / RightHand), yubka (Hips)
//  * modelning alohida materiallari (teri, soch, ust, shim, oyoq kiyim) qayta bo'yaladi.
//    Bitta materialli modelda (masalan Michelle) qismlarga bo'yash imkoni yo'q: o'tkazib yuboriladi.

const PART_RULES = [
  ['ignore', /eye|lash|brow|teeth|tooth|tongue|cornea|iris/i],
  ['beard', /beard|moustache|mustache/i], // modelning o'z soqoli: tanlangan soqol bilan almashadi
  ['hair', /hair|soch|headwear|hat|cap/i], // bosh kiyimi (masalan RPM shlyapasi) ham soch o'rniga yashiriladi
  ['shoes', /shoe|boot|sneaker|feet|foot/i],
  ['bottom', /bottom|pant|trouser|jean|short|skirt/i],
  ['top', /top|shirt|jacket|hoodie|sweater|coat|blouse|vest|torso|cloth/i],
  ['skin', /body|skin|head|face|hand|arm/i],
];

function classify(name) {
  for (const [part, re] of PART_RULES) if (re.test(name)) return part;
  return null;
}

/** Yorqinlik bo'yicha qayta bo'yash: tekstura detallari saqlanadi, rang istalgancha */
function makeRecolorable(mat) {
  if (mat.userData.recolor) return mat.userData.recolor;
  const u = { value: new THREE.Color(1, 1, 1) };
  const on = { value: 0 };
  mat.userData.recolor = { tint: u, on };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTint = u;
    sh.uniforms.uRecolor = on;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uTint;\nuniform float uRecolor;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float lumR = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint * (0.3 + 1.4 * lumR), uRecolor);`,
      );
  };
  mat.customProgramCacheKey = () => 'recolor-v1';
  mat.needsUpdate = true;
  return mat.userData.recolor;
}

// Geometriyalar keshlanadi: piyodalar modeli boshqa odamga o'tganda qayta yaratilmaydi
const geoCache = new Map();
const cached = (key, make) => {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
};

const batchMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });

const matCache = new Map();
function mat(key, make) {
  if (!matCache.has(key)) matCache.set(key, make());
  return matCache.get(key);
}
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

/**
 * character: createCharacter() natijasi. MUHIM: animatsiya boshlanishidan OLDIN chaqiriladi
 * (bind pozadagi suyaklar bo'yicha bosh/qo'l "fazolari" o'lchanadi).
 */
export function createAvatarRig(character, { castShadow = true } = {}) {
  const { model, holder } = character;
  const B = (n) => findBone(model, n);
  const bones = {
    hips: B('Hips'), spine: B('Spine'), spine2: B('Spine2'), neck: B('Neck'), head: B('Head'), headTop: B('HeadTop_End'),
    lShoulder: B('LeftShoulder'), rShoulder: B('RightShoulder'), lUpLeg: B('LeftUpLeg'), rUpLeg: B('RightUpLeg'),
    lForeArm: B('LeftForeArm'), lHand: B('LeftHand'), rHand: B('RightHand'), lLeg: B('LeftLeg'),
  };
  const rest = new Map();
  for (const b of Object.values(bones)) if (b) rest.set(b, { pos: b.position.clone(), scale: b.scale.clone() });
  // Bind pozadagi hamma suyak burilishlari (qayta qo'llashda biriktirish shu holatda qilinadi)
  const bindQ = new Map();
  model.traverse((o) => {
    if (o.isBone || /mixamorig/.test(o.name)) bindQ.set(o, o.quaternion.clone());
  });

  // ---- materiallarni qismlarga ajratish
  const parts = { skin: [], hair: [], top: [], bottom: [], shoes: [] };
  const hairMeshes = [];
  const beardMeshes = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      const p = classify(m.name) || classify(o.name);
      if (p && parts[p]) parts[p].push(m);
      if (p === 'hair') hairMeshes.push(o);
      if (p === 'beard') beardMeshes.push(o);
    }
  });
  const partCount = Object.values(parts).filter((l) => l.length).length;
  const canRecolor = partCount >= 2; // bitta materialli modelda butun tana bo'yalib qolmasin

  // ---- bind pozadagi "fazolar" (dunyo koordinatalarida)
  model.updateMatrixWorld(true);
  const wp = (b) => b.getWorldPosition(new THREE.Vector3());
  const H = wp(bones.head);
  const T = bones.headTop ? wp(bones.headTop) : H.clone().add(new THREE.Vector3(0, 0.18, 0));
  const up = T.clone().sub(H).normalize();
  // Bind pozada (animatsiyasiz) Mixamo modeli +Z ga qaraydi. O'yinda uni 180° burgan narsa —
  // retarget qilingan Hips aylanishi; qismlar suyaklarga biriktirilgani uchun ular ham birga buriladi.
  const fwd = new THREE.Vector3(0, 0, 1);
  fwd.sub(up.clone().multiplyScalar(fwd.dot(up))).normalize();
  const right = up.clone().cross(fwd).normalize();
  const headQuat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, fwd));
  const headDist = H.distanceTo(T);
  const headR = headDist * 0.5;
  const headCenter = H.clone().addScaledVector(up, headDist * 0.48).addScaledVector(fwd, -headDist * 0.06);
  // Tana fazosi: +Y tepaga, +Z model oldi (bind pozada +Z) → aylanishsiz
  const bodyQuat = new THREE.Quaternion();

  // Tana qismlari (soat, sumka, yubka) metrda quriladi: personaj bo'yi 1.68 m ga normallangan
  const BODY_SCALE = 1;
  const attached = [];
  // Draw call tejash: bir suyakka biriktirilgan teksturasiz, shaffof bo'lmagan qismlar (soch, soqol,
  // ko'zoynak, soat, sumka, yubka) vertex rangi bilan BITTA mesh'ga birlashtiriladi.
  // Teksturali (do'ppi, atlas ro'mol) va shaffof (qirtishlangan soqol) qismlar alohida qoladi.
  const batches = new Map(); // bone → BufferGeometry[]

  /** obj (lokal fazoda qurilgan) ni dunyodagi pos/quat/scale bo'yicha suyakka biriktirish */
  function attach(bone, obj, pos, quat, scale = 1) {
    if (!bone) return;
    bone.updateWorldMatrix(true, false);
    const world = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(scale, scale, scale));
    const local = bone.matrixWorld.clone().invert().multiply(world);
    const loose = [];
    obj.updateMatrixWorld(true); // obj o'zi identitet; bolalarining nisbiy matritsalari kerak
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.map || m.transparent) {
        loose.push(o);
        return;
      }
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
      g.applyMatrix4(local.clone().multiply(o.matrixWorld));
      const n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) m.color.toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (!batches.has(bone)) batches.set(bone, []);
      batches.get(bone).push(g);
    });
    for (const o of loose) {
      const lone = new THREE.Mesh(o.geometry, o.material);
      local.clone().multiply(o.matrixWorld).decompose(lone.position, lone.quaternion, lone.scale);
      lone.castShadow = castShadow;
      lone.receiveShadow = true;
      lone.frustumCulled = false;
      bone.add(lone);
      attached.push(lone);
    }
  }

  function flushBatches() {
    for (const [bone, list] of batches) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), batchMat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      bone.add(mesh);
      attached.push(mesh);
    }
    batches.clear();
  }

  function clear() {
    for (const o of attached) {
      o.parent?.remove(o);
      if (o.material === batchMat) o.geometry.dispose(); // birlashtirilgan geometriya har safar yangi
    }
    attached.length = 0;
    for (const [b, r] of rest) {
      b.position.copy(r.pos);
      b.scale.copy(r.scale);
    }
    holder.scale.setScalar(1);
  }

  function apply(input) {
    const a = normalizeAvatar(input);
    clear();
    // Biriktirishdan oldin bosh fazosini qayta hisoblash shart emas: bind poza o'zgarmaydi,
    // lekin suyak matritsalari bind holatida bo'lishi kerak
    // Bind pozaga vaqtincha qaytamiz (animatsiya o'rtasida qayta qo'llanganda ham to'g'ri biriktirilsin).
    // skeleton.pose() ishlatilmaydi: Mixamo armature masshtabida suyaklarni bir nuqtaga yig'ardi.
    const savedQ = new Map();
    for (const [b, q] of bindQ) {
      savedQ.set(b, b.quaternion.clone());
      b.quaternion.copy(q);
    }
    // ildiz (o'yindagi pozitsiya/burilish) ham bind holatiga: fazolar o'shanda o'lchangan
    const rp = character.root.position.clone();
    const rq = character.root.quaternion.clone();
    const rs = character.root.scale.clone();
    character.root.position.set(0, 0, 0);
    character.root.quaternion.identity();
    character.root.scale.set(1, 1, 1);
    holder.position.set(0, 0, 0);
    model.updateMatrixWorld(true);
    character.root.updateMatrixWorld(true);

    // ---------------- soch
    const hairColor = HAIR_COLOR[a.hairColor];
    const hg = cached(`hair${a.hairStyle}`, () => hairGeometry(a.hairStyle));
    if (hg && !a.romol) attach(bones.head, new THREE.Mesh(hg, mat(`hair${a.hairColor}`, () => std(hairColor, { roughness: 0.5 }))), headCenter, headQuat, headR);
    for (const m of hairMeshes) m.visible = false; // modelning o'z sochi o'rniga tanlangan soch
    for (const m of beardMeshes) m.visible = false; // o'z soqoli o'rniga tanlangan soqol (yoki yo'q)

    // ---------------- soqol
    const beardType = a.gender === 'm' ? a.beard : 0;
    const bd = cached(`beard${beardType}`, () => beardGeometry(beardType));
    if (bd)
      attach(
        bones.head,
        new THREE.Mesh(bd.geo, mat(`beard${a.hairColor}-${bd.opacity}`, () => std(hairColor, { roughness: 0.8, transparent: bd.opacity < 1, opacity: bd.opacity, depthWrite: bd.opacity >= 1 }))),
        headCenter,
        headQuat,
        headR,
      );

    // ---------------- ko'zoynak
    const gl = cached(`glasses${a.glasses}`, () => glassesGeometry(a.glasses));
    if (gl) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(gl.frame, mat('glassFrame', () => std('#111114', { metalness: 0.6, roughness: 0.3 }))));
      if (gl.lenses) g.add(new THREE.Mesh(gl.lenses, mat('sunLens', () => std('#050608', { metalness: 0.8, roughness: 0.05 }))));
      attach(bones.head, g, headCenter, headQuat, headR);
    }

    // ---------------- bosh kiyimi
    if (a.doppi) {
      const tex = getDoppiTexture();
      attach(bones.head, new THREE.Mesh(cached('doppi', doppiGeometry), mat('doppi', () => std('#ffffff', { map: tex, roughness: 0.85 }))), headCenter, headQuat, headR);
    } else if (a.romol) {
      const c = ROMOL_COLORS[a.romol];
      const m = mat(`romol${a.romol}`, () => (c === 'atlas' ? std('#ffffff', { map: getAtlasTexture(), roughness: 0.75 }) : std(c, { roughness: 0.75 })));
      attach(bones.head, new THREE.Mesh(cached('romol', romolGeometry), m), headCenter, headQuat, headR);
    }

    // ---------------- soat (chap bilak)
    if (a.watch && bones.lHand && bones.lForeArm) {
      const W = wp(bones.lHand);
      const dir = W.clone().sub(wp(bones.lForeArm)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const col = ['', '#c8ccd2', '#d8b04a', '#18181c'][a.watch];
      attach(bones.lForeArm, new THREE.Mesh(cached('watch', watchGeometry), mat(`watch${a.watch}`, () => std(col, { metalness: 0.9, roughness: 0.25 }))), W.clone().addScaledVector(dir, -0.05), q, BODY_SCALE);
    }

    // ---------------- sumka
    const bagMat = mat(`bag${a.bottom % 4}`, () => std(['#4a2e1c', '#1a1a1c', '#7a5a3a', '#6a1c2a'][a.bottom % 4], { roughness: 0.55 }));
    if (a.bag === 1 || a.bag === 2) {
      const S = wp(bones.spine2);
      attach(bones.spine2, new THREE.Mesh(cached(`bag${a.bag}`, () => bagGeometry(a.bag)), bagMat), S, bodyQuat, BODY_SCALE);
    } else if (a.bag === 3 && bones.rHand) {
      attach(bones.rHand, new THREE.Mesh(cached('handbag', handbagGeometry), bagMat), wp(bones.rHand), new THREE.Quaternion(), BODY_SCALE);
    }

    // ---------------- yubka
    if (a.bottomType === 'yubka') {
      // O'lchamlar suyaklardan: yuqori cheti sondan biroz yuqori, uzunligi tizzagacha ~85%,
      // beli son bo'g'imlari orasiga qarab (stilizatsiyalangan modellarda ham to'g'ri chiqadi)
      const Hp = wp(bones.hips);
      const knee = bones.lLeg ? wp(bones.lLeg).y : Hp.y - 0.45;
      const hipSpan = bones.lUpLeg && bones.rUpLeg ? wp(bones.lUpLeg).distanceTo(wp(bones.rUpLeg)) : 0.2;
      const sw = hipSpan * 0.5 + 0.075;
      const sl = (Hp.y - knee) * 0.85;
      const geo = cached(`skirt${sw.toFixed(3)}-${sl.toFixed(3)}`, () => skirtGeometry(sw, sl));
      attach(bones.hips, new THREE.Mesh(geo, mat(`skirt${a.bottom}`, () => std(CLOTH[a.bottom], { roughness: 0.7, side: THREE.DoubleSide }))), Hp.clone().add(new THREE.Vector3(0, 0.035, 0)), bodyQuat, BODY_SCALE);
    }

    // ---------------- ustki kiyim (kurtka / palto): yeng va gavda — ust kiyim materiali palto
    // rangiga bo'yaladi, ko'krakda ichki ko'ylak ko'rinadi (ochiq old), palto — tizzagacha etak
    if (a.outer && bones.spine2) {
      const S = wp(bones.spine2);
      const Hp = wp(bones.hips);
      const N = bones.neck ? wp(bones.neck) : S.clone().add(new THREE.Vector3(0, 0.2, 0));
      // gavda kengligi: qo'l bo'g'imlari (LeftArm/RightArm) orasi — yelka (klavikula) suyaklari bo'yin yonida
      const la = B('LeftArm');
      const ra = B('RightArm');
      const armW = la && ra ? wp(la).distanceTo(wp(ra)) : 0.34;
      const r = armW * 0.5;
      const shirtMat = mat(`shirt${a.top}`, () => std(CLOTH[a.top], { roughness: 0.8 }));
      const coatMat = mat(`coat${a.outerColor}`, () => std(CLOTH[a.outerColor], { roughness: 0.75 }));
      // ichki ko'ylak: ko'krak oldidagi tor bo'lak (ochiq kurtka orasidan)
      const front = new THREE.CylinderGeometry(r * 0.98, r * 0.9, N.y - Hp.y + 0.02, 10, 1, true, -0.4, 0.8);
      front.scale(1, 1, 0.8);
      attach(bones.spine2, new THREE.Mesh(front, shirtMat), new THREE.Vector3(S.x, (N.y + Hp.y) / 2 + 0.01, S.z + 0.012), bodyQuat, BODY_SCALE);
      // yoqa
      const collar = new THREE.TorusGeometry(r * 0.55, 0.022, 6, 16, Math.PI * 1.4);
      collar.rotateX(Math.PI / 2);
      collar.rotateY(Math.PI * 0.8);
      attach(bones.spine2, new THREE.Mesh(collar, coatMat), new THREE.Vector3(N.x, N.y - 0.02, N.z - 0.005), bodyQuat, BODY_SCALE);
      if (!canRecolor) {
        // ust kiyim materiali alohida bo'lmagan model: gavdaga ochiq oldli kurtka qobig'i
        const shell = new THREE.CylinderGeometry(r * 1.38, r * 1.2, N.y - Hp.y + 0.08, 18, 1, true, 0.5, Math.PI * 2 - 1.0);
        shell.scale(1, 1, 0.78); // gavda oldi-orqasi yonidan yupqaroq
        const sMat = mat(`coatShell${a.outerColor}`, () => std(CLOTH[a.outerColor], { roughness: 0.75, side: THREE.DoubleSide }));
        attach(bones.spine2, new THREE.Mesh(shell, sMat), new THREE.Vector3(S.x, (N.y + Hp.y) / 2 - 0.01, S.z - 0.01), bodyQuat, BODY_SCALE);
        // yelka qismi (yeng boshi)
        for (const sh of [la, ra]) {
          if (!sh) continue;
          const P = wp(sh);
          attach(bones.spine2, new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 10, 8), sMat), new THREE.Vector3(P.x, P.y - 0.02, P.z - 0.01), bodyQuat, BODY_SCALE);
        }
      }
      if (a.outer === 2) {
        const knee = bones.lLeg ? wp(bones.lLeg).y : Hp.y - 0.45;
        const hipSpan = bones.lUpLeg && bones.rUpLeg ? wp(bones.lUpLeg).distanceTo(wp(bones.rUpLeg)) : 0.2;
        const sw = hipSpan * 0.5 + 0.095;
        const sl = (Hp.y - knee) * 1.05;
        const geo = cached(`coat${sw.toFixed(3)}-${sl.toFixed(3)}`, () => skirtGeometry(sw, sl));
        attach(bones.hips, new THREE.Mesh(geo, mat(`coatTail${a.outerColor}`, () => std(CLOTH[a.outerColor], { roughness: 0.75, side: THREE.DoubleSide }))), Hp.clone().add(new THREE.Vector3(0, 0.06, 0)), bodyQuat, BODY_SCALE);
      }
    }

    flushBatches();

    // Suyaklarni va ildizni animatsiya/o'yin holatiga qaytaramiz
    for (const [b, q] of savedQ) b.quaternion.copy(q);
    character.root.position.copy(rp);
    character.root.quaternion.copy(rq);
    character.root.scale.copy(rs);

    // ---------------- gavda va yuz (suyak masshtablari; animatsiya faqat aylanishni o'zgartiradi)
    holder.scale.setScalar(1 + a.height * 0.0075);
    const f = 1 + a.weight * 0.009;
    if (bones.spine) bones.spine.scale.setScalar(f);
    for (const b of [bones.neck, bones.lShoulder, bones.rShoulder]) if (b) b.scale.setScalar(1 / f);
    const sh = 1 + a.shoulders * 0.014;
    for (const b of [bones.lShoulder, bones.rShoulder]) if (b) b.position.copy(rest.get(b).pos).multiplyScalar(sh);
    const hipW = 1 + a.weight * 0.012;
    for (const b of [bones.lUpLeg, bones.rUpLeg]) if (b) b.position.copy(rest.get(b).pos).multiplyScalar(hipW);
    if (bones.head) bones.head.scale.set(1 + a.faceWidth * 0.0065, 1 + a.faceLength * 0.0075, 1 + a.faceWidth * 0.0065);

    // ---------------- model materiallarini bo'yash
    if (canRecolor) {
      const set = (list, color) => list.forEach((m) => {
        const r = makeRecolorable(m);
        r.tint.value.set(color);
        r.on.value = 1;
      });
      set(parts.skin, SKIN[a.skin]);
      set(parts.hair, hairColor);
      set(parts.top, CLOTH[a.outer ? a.outerColor : a.top]); // kurtka/palto kiyilsa yeng va gavda uning rangida
      set(parts.bottom, a.bottomType === 'yubka' ? '#1c1c20' : CLOTH[a.bottom]); // yubka ostida qora kolgotka
      set(parts.shoes, SHOES[a.shoes]);
    }
    return a;
  }

  return { apply, canRecolor, parts, hasOwnHair: hairMeshes.length > 0 };
}
