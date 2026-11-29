import * as THREE from 'three';

// Mixamo personaji: model + boshqa fayldagi animatsiyalarni shu skeletga moslash (retarget)
// va harakat holatiga qarab animatsiyalarni silliq almashtirish.
//
// Retarget: suyak nomlari Mixamo'niki (mixamorig* yoki prefikssiz, masalan Ready Player Me).
// Faqat aylanish treklari ko'chiriladi. Suyaklarning rest (bind) burilishlari modellar orasida
// farq qilishi mumkin (RPM'da umurtqa, bo'yin, qo'llar boshqacha), shuning uchun har suyak uchun
// rest pozaga nisbatan qayta hisoblanadi:  q' = A · q · B,
//   A = Wt(ota)⁻¹ · Ws(ota),  B = Ws⁻¹ · Wt   (W: rest pozadagi dunyo aylanishi, s: manba, t: model).
// Ya'ni har suyakning dunyo fazosidagi "restdan farqi" manbadagidek bo'ladi. Manba va model
// har xil tomonga qaragan bo'lsa, avval manba shu farqqa buriladi (R).

const FADE = 0.22;

export function findBone(root, name) {
  let found = null;
  root.traverse((o) => {
    if (!found && (o.isBone || o.type === 'Object3D' || o.isObject3D) && o.name.replace(/^mixamorig[:_]?/, '') === name) found = o;
  });
  return found;
}

/**
 * gltf: personaj (three GLTF natijasi), animGltfs: animatsiya fayllari ro'yxati
 * height: personaj bo'yi (m)
 */
export function createCharacter(gltf, animGltfs, { height = 1.68, yawOffset = null, model: givenModel = null, clips: givenClips = null, materialTint = null } = {}) {
  // yawOffset: o'yin +Z ni "oldinga" deb hisoblaydi; berilmasa Idle'dagi haqiqiy yo'nalishdan o'lchanadi
  const model = givenModel || gltf.scene;
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // skinned mesh bounding box animatsiyada noto'g'ri bo'ladi
      // MeshPhysicalMaterial (specular/ior, ikki tomonlama) → MeshStandardMaterial.
      // Physical material postprocessing bilan kadrni oq qilib qo'ydi (sinab ko'rildi),
      // mobil uchun ham qimmat.
      const toStd = (m) =>
        new THREE.MeshStandardMaterial({
          name: m.name,
          color: m.color,
          map: m.map,
          normalMap: m.normalMap,
          roughnessMap: m.roughnessMap,
          metalnessMap: m.metalnessMap,
          roughness: Math.max(m.roughness ?? 1, 0.45),
          metalness: Math.min(m.metalness ?? 0, 0.2),
          envMapIntensity: 1.0,
          side: THREE.FrontSide,
        });
      o.material = Array.isArray(o.material) ? o.material.map(toStd) : toStd(o.material);
      // Piyodalar xilma-xilligi: har biriga o'z rang ko'paytmasi (yangi material nusxasi)
      if (materialTint) {
        const tint = (m) => Object.assign(m, { color: new THREE.Color(materialTint) });
        if (Array.isArray(o.material)) o.material.forEach(tint);
        else tint(o.material);
      }
    }
  });

  const root = new THREE.Group(); // o'yin pozitsiyasi/burilishi shu yerga
  const holder = new THREE.Group(); // protsedural pozalar (o'tirish, yotish) uchun
  holder.add(model);
  root.add(holder);

  // Bo'yni o'lchab, oyoqni yerga (y=0), sonni markazga keltiramiz
  model.updateMatrixWorld(true);
  const head = findBone(model, 'HeadTop_End') || findBone(model, 'Head');
  const toe = findBone(model, 'LeftToeBase') || findBone(model, 'LeftFoot');
  const hips = findBone(model, 'Hips');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  head.getWorldPosition(a);
  toe.getWorldPosition(b);
  model.scale.multiplyScalar(height / (a.y - b.y + 0.06));
  model.updateMatrixWorld(true);
  toe.getWorldPosition(b);
  hips.getWorldPosition(a);
  model.position.x -= a.x;
  model.position.z -= a.z;
  model.position.y -= b.y - 0.03;
  model.updateMatrixWorld(true);

  const restSnapshot = snapshotRest(model);

  // Kliplar: berilgan bo'lsa (bir xil skeletli nusxalar uchun) qayta ishlatiladi
  let clips = givenClips;
  if (!clips) {
    clips = [];
    for (const ag of animGltfs) {
      const rt = createRetargeter(ag.scene, model);
      for (const clip of ag.animations) clips.push(rt(clip));
    }
    if (gltf.animations?.length) {
      const rt = createRetargeter(gltf.scene, model);
      for (const clip of gltf.animations) clips.push(rt(clip));
    }
  }

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const c of clips) actions[c.name] = mixer.clipAction(c);
  let current = 'Idle';
  actions.Idle?.play();
  if (yawOffset == null) yawOffset = measureYawOffset(model, mixer);

  function play(name, timeScale = 1) {
    const next = actions[name];
    if (!next) return;
    next.timeScale = timeScale;
    if (current === name) return;
    const prev = actions[current];
    next.reset().setEffectiveWeight(1).play();
    if (prev) next.crossFadeFrom(prev, FADE, true);
    current = name;
  }

  let curYaw = 0;
  let forced = null; // tashqaridan majburlangan animatsiya (masalan raqs)

  /** Har kadr: harakat holati bo'yicha animatsiya tanlash */
  function update(dt, s) {
    root.position.copy(s.position);
    root.rotation.y = s.yaw + yawOffset;
    curYaw = s.yaw;
    if (forced && actions[forced]) {
      play(forced);
      mixer.update(dt);
      return;
    }

    if (!s.grounded && s.airborne > 0.15) {
      // Sakrash animatsiyasi hali yo'q (Mixamo'dan keladi): yugurishni sekinlatib ushlab turamiz
      play(actions.Jump ? 'Jump' : 'Run', actions.Jump ? 1 : 0.35);
    } else if (s.speed < 0.25) {
      play('Idle');
    } else if (s.speed < 2.6) {
      play('Walk', THREE.MathUtils.clamp(s.speed / 1.5, 0.6, 1.5));
    } else {
      play('Run', THREE.MathUtils.clamp(s.speed / 4.8, 0.8, 1.3));
    }
    mixer.update(dt);
  }

  // ---------------------------------------------------------------- protsedural pozalar
  const _r = new THREE.Vector3();
  const _f = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const hipsY = (() => {
    const v = new THREE.Vector3();
    model.updateMatrixWorld(true);
    hips.getWorldPosition(v);
    return v.y - root.position.y;
  })();
  const legs = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'].map((n) => findBone(model, n));
  const _pq = new THREE.Quaternion();
  const _q = new THREE.Quaternion();
  const _d = new THREE.Quaternion();
  const _axis = new THREE.Vector3();
  function rotWorld(bone, axis, ang) {
    if (!bone || Math.abs(ang) < 1e-4) return;
    bone.parent.getWorldQuaternion(_pq);
    _q.setFromAxisAngle(axis, ang);
    _d.copy(_pq).invert().multiply(_q).multiply(_pq);
    bone.quaternion.premultiply(_d);
    bone.updateMatrixWorld(true);
  }

  /** O'tirish pozasi (0..1): son pastga, sonlar oldinga, tizza bukilgan. Mixamo "Sitting" kelguncha */
  function applySit(w, seatHeight = 0.48) {
    holder.position.y = -(hipsY * holder.scale.y - seatHeight - 0.06) * w; // bo'y (holder masshtabi) hisobga olinadi
    if (w < 0.01) return;
    root.updateMatrixWorld(true);
    _axis.set(1, 0, 0).applyQuaternion(root.quaternion); // personajning yon o'qi
    rotWorld(legs[0], _axis, -1.45 * w);
    rotWorld(legs[1], _axis, -1.45 * w);
    rotWorld(legs[2], _axis, 1.5 * w);
    rotWorld(legs[3], _axis, 1.5 * w);
  }

  /**
   * Yotish (0..1): chalqancha, boshi orqa tomonga (karavot bosh tomoniga). Ildiz — oyoq tomonda.
   * side (0..1): yonboshlab (o'ng yonboshga) cho'zilish — divanda; tizzalar biroz bukiladi.
   */
  const _lieAxis = new THREE.Vector3();
  const _bodyAxis = new THREE.Vector3();
  const _qLie = new THREE.Quaternion();
  const _qRoll = new THREE.Quaternion();
  function applyLie(w, side = 0) {
    // ildiz yawOffset ga burilgan: "o'ng" o'qni shu burilish bo'yicha olamiz (boshi orqaga ketsin)
    _lieAxis.set(Math.cos(yawOffset), 0, Math.sin(yawOffset));
    _qLie.setFromAxisAngle(_lieAxis, (-Math.PI / 2) * w);
    if (side > 0.001 && w > 0.001) {
      _bodyAxis.set(0, 1, 0).applyQuaternion(_qLie).normalize(); // oyoqdan boshga (yotgandan keyin)
      _qRoll.setFromAxisAngle(_bodyAxis, (Math.PI / 2) * side * w);
      holder.quaternion.copy(_qRoll).multiply(_qLie);
    } else holder.quaternion.copy(_qLie);
    if (w > 0.001) holder.position.y = (0.12 + 0.1 * side) * w;
    if (side > 0.01 && w > 0.01) {
      root.updateMatrixWorld(true);
      _axis.set(1, 0, 0).applyQuaternion(root.quaternion).applyQuaternion(holder.quaternion);
      rotWorld(legs[0], _axis, -0.55 * side * w);
      rotWorld(legs[1], _axis, -0.75 * side * w);
      rotWorld(legs[2], _axis, 0.9 * side * w);
      rotWorld(legs[3], _axis, 1.1 * side * w);
    }
  }

  /** Divanda bag'riga bosib o'tirish: tana sherik tomonga og'adi, bir qo'l uning yelkasida. dir: 1 o'ngga, -1 chapga */
  function applyCuddle(w, dir = 1) {
    if (w < 0.01) return;
    root.updateMatrixWorld(true);
    _f.set(Math.sin(curYaw), 0, Math.cos(curYaw));
    _r.set(-Math.cos(curYaw), 0, Math.sin(curYaw));
    rotWorld(cb.spine2, _f, 0.22 * dir * w);
    rotWorld(cb.head, _f, 0.32 * dir * w);
    const arm = dir > 0 ? cb.rArm : cb.lArm;
    const fore = dir > 0 ? cb.rFore : cb.lFore;
    rotWorld(arm, _f, -1.15 * dir * w); // qo'l yon tomonga, yelka balandligiga
    rotWorld(arm, _r, 0.35 * w);
    rotWorld(fore, _up, 0.9 * dir * w);
  }

  // ---------------------------------------------------------------- juftlik pozalari
  const cb = {
    spine2: findBone(model, 'Spine2'), head: findBone(model, 'Head'),
    lArm: findBone(model, 'LeftArm'), rArm: findBone(model, 'RightArm'),
    lFore: findBone(model, 'LeftForeArm'), rFore: findBone(model, 'RightForeArm'),
  };
  /**
   * Quchoqlash / yonoqdan o'pish / qo'l ushlash (0..1 og'irliklar). Prototipdagi usul: animatsiyadan
   * keyin suyaklar dunyo o'qlari atrofida buriladi. holdSide: 1 = o'ng qo'l bilan, 0 = chap qo'l bilan.
   */
  function applyCouplePose({ hug = 0, kiss = 0, hold = 0, holdSide = 1, tilt = 1 } = {}) {
    if (hug + kiss + hold < 0.01) return;
    root.updateMatrixWorld(true);
    _f.set(Math.sin(curYaw), 0, Math.cos(curYaw));
    _r.set(-Math.cos(curYaw), 0, Math.sin(curYaw));
    const armF = 1.25 * hug + 0.95 * kiss;
    const armIn = 0.6 * hug + 0.45 * kiss;
    const fore = 0.95 * hug + 0.75 * kiss;
    rotWorld(cb.spine2, _r, 0.1 * hug + 0.18 * kiss);
    rotWorld(cb.lArm, _r, armF);
    rotWorld(cb.lArm, _up, -armIn);
    rotWorld(cb.rArm, _r, armF);
    rotWorld(cb.rArm, _up, armIn);
    rotWorld(cb.lFore, _up, -fore);
    rotWorld(cb.rFore, _up, fore);
    rotWorld(cb.rArm, _f, -0.28 * hold * holdSide);
    rotWorld(cb.lArm, _f, 0.28 * hold * (1 - holdSide));
    rotWorld(cb.head, _r, 0.22 * kiss);
    rotWorld(cb.head, _f, 0.28 * kiss * tilt);
  }

  /** Keyin yuklangan animatsiyalarni (masalan raqs) qo'shish */
  let lateRt = null;
  function addAnimations(gltf) {
    for (const clip of gltf.animations) {
      if (actions[clip.name]) continue;
      // Retarget rest pozaga bog'liq: model hozir animatsiyada, shuning uchun saqlangan rest ishlatiladi
      lateRt ??= new Map();
      if (!lateRt.has(gltf)) lateRt.set(gltf, createRetargeter(gltf.scene, model, restSnapshot));
      const c = lateRt.get(gltf)(clip);
      clips.push(c);
      actions[c.name] = mixer.clipAction(c);
    }
  }

  return {
    root, holder, model, mixer, actions, clips, play, update, applySit, applyLie, applyCuddle, applyCouplePose, addAnimations,
    setForced: (name) => (forced = name),
    get current() { return current; },
  };
}

const boneKey = (name) => name.replace(/^mixamorig[:_]?/, '');

/** Suyak nomi → tugun (prefikssiz). onlyBones: faqat haqiqiy Bone (skinned model uchun) */
function nodeMap(root, onlyBones) {
  const m = new Map();
  root.traverse((o) => {
    if (onlyBones && !o.isBone) return;
    const k = boneKey(o.name);
    if (k && !m.has(k)) m.set(k, o);
  });
  return m;
}

/** Rest pozadagi dunyo aylanishlari (model keyin animatsiyaga tushsa ham shular ishlatiladi) */
function snapshotRest(model) {
  model.updateMatrixWorld(true);
  const snap = new Map();
  for (const [k, b] of nodeMap(model, true)) {
    snap.set(k, {
      w: b.getWorldQuaternion(new THREE.Quaternion()),
      pw: b.parent.getWorldQuaternion(new THREE.Quaternion()),
      pos: b.getWorldPosition(new THREE.Vector3()),
    });
  }
  return snap;
}

const _UP = new THREE.Vector3(0, 1, 0);
/** Gorizontal "oldinga" yo'nalish: chap son − o'ng son → chap × yuqori */
function facingOf(lpos, rpos) {
  const left = lpos.clone().sub(rpos);
  left.y = 0;
  left.normalize();
  return new THREE.Vector3().crossVectors(left, _UP).normalize();
}

/** Manba (animatsiya fayli sahnasi) → model uchun klip o'giruvchi */
function createRetargeter(srcRoot, model, rest = snapshotRest(model)) {
  srcRoot.updateMatrixWorld(true);
  const src = nodeMap(srcRoot, false);
  const wp = (o) => o.getWorldPosition(new THREE.Vector3());
  // manba va model qarab turgan tomon orasidagi farq (Y o'qi atrofida)
  let R = new THREE.Quaternion();
  if (src.get('LeftUpLeg') && src.get('RightUpLeg') && rest.get('LeftUpLeg') && rest.get('RightUpLeg')) {
    const fs = facingOf(wp(src.get('LeftUpLeg')), wp(src.get('RightUpLeg')));
    const ft = facingOf(rest.get('LeftUpLeg').pos, rest.get('RightUpLeg').pos);
    R = new THREE.Quaternion().setFromUnitVectors(fs, ft);
  }
  const conv = new Map(); // suyak nomi → {A, B, name}
  const modelBones = nodeMap(model, true);
  for (const [k, r] of rest) {
    const s = src.get(k);
    if (!s) continue;
    const Ws = s.getWorldQuaternion(new THREE.Quaternion()).premultiply(R);
    const Wsp = s.parent ? s.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(R) : R.clone();
    const A = r.pw.clone().invert().multiply(Wsp);
    const B = Ws.invert().multiply(r.w);
    conv.set(k, { A, B, name: modelBones.get(k).name });
  }
  const q = new THREE.Quaternion();
  return (clip) => {
    const tracks = [];
    for (const t of clip.tracks) {
      if (!t.name.endsWith('.quaternion')) continue; // pozitsiya treklari boshqa masshtabda: olinmaydi
      const c = conv.get(boneKey(t.name.split('.')[0]));
      if (!c) continue;
      const k = t.clone();
      k.name = `${c.name}.quaternion`;
      const v = k.values;
      for (let i = 0; i < v.length; i += 4) q.fromArray(v, i).premultiply(c.A).multiply(c.B).toArray(v, i);
      tracks.push(k);
    }
    return bakeLimbs(srcRoot, clip, R, model, new THREE.AnimationClip(clip.name, clip.duration, tracks));
  };
}

// Oyoq-qo'l korreksiyasi ("bake"). Yuqoridagi retarget har suyakning "restdan farqi"ni ko'chiradi,
// lekin rest pozalar har xil: Ready Player Me A-pozada (qo'llar 45° pastga), Soldier T-pozada.
// Natijada qo'llar oldinga bukilib, oyoqlar kerilib qolardi. Shuning uchun klip 30 kadr/s da
// namuna olinadi va har kadrda:
//  1) yelka, qo'l, bilak, son, boldir, panja suyaklari manba suyagi YO'NALISHIGA buriladi (swing;
//     o'z o'qi atrofidagi burilish retargetdagidek qoladi);
//  2) Soldier "askar" turishida (oyoqlar orasi ~0.6 m): har oyoqning tashqariga og'ishi o'rtacha
//     tabiiy qiymatga keltiriladi (tebranish o'zgarmaydi), panja yerga tekisligicha qoladi.
// Natija klipga yoziladi: runtime xarajat yo'q, kliplar bir xil skeletli nusxalarga ulashiladi.
const NATURAL_SPLAY = { Idle: 0.035, Walk: 0.03, Run: 0.025 }; // radian, har oyoq tashqariga
const BAKE_FPS = 30;
// [suyak, yo'nalish beruvchi bola] ota-onadan bolaga tartibda
const LIMBS = [
  ['LeftShoulder', 'LeftArm'], ['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'],
  ['RightShoulder', 'RightArm'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'],
  ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['LeftFoot', 'LeftToeBase'],
  ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot'], ['RightFoot', 'RightToeBase'],
];

function bakeLimbs(srcRoot, srcClip, R, model, clip) {
  const src = nodeMap(srcRoot, false);
  const dst = nodeMap(model, true);
  const limbs = LIMBS.filter(([b, c]) => src.get(b) && src.get(c) && dst.get(b) && dst.get(c)).map(([b, c]) => ({
    sb: src.get(b), sc: src.get(c), b: dst.get(b), c: dst.get(c), vals: null,
  }));
  if (!limbs.length) return clip;
  const legs = ['Left', 'Right'].map((s) => ({ up: dst.get(s + 'UpLeg'), leg: dst.get(s + 'Leg'), foot: dst.get(s + 'Foot') }));
  const natural = NATURAL_SPLAY[clip.name];
  const doSplay = natural !== undefined && legs.every((l) => l.up && l.leg && l.foot);

  const savedSrc = [];
  srcRoot.traverse((o) => savedSrc.push([o, o.quaternion.clone(), o.position.clone()]));
  const savedDst = [...dst.values()].map((b) => [b, b.quaternion.clone()]);
  const ms = new THREE.AnimationMixer(srcRoot);
  const md = new THREE.AnimationMixer(model);
  ms.clipAction(srcClip).play();
  md.clipAction(clip).play();

  const n = Math.max(2, Math.round(clip.duration * BAKE_FPS) + 1);
  const times = new Float32Array(n);
  for (const l of limbs) l.vals = new Float32Array(n * 4);
  const V = () => new THREE.Vector3();
  const Q = () => new THREE.Quaternion();
  const a = V(), c = V(), ds = V(), dt = V(), pL = V(), pR = V(), pF = V(), out = V(), axis = V();
  const DOWN = new THREE.Vector3(0, -1, 0);
  const W = Q(), P = Q(), S = Q(), qFoot = Q(), qLeg = Q();
  const splay = [[], []];

  const dirOf = (bone, child, target, rot) => {
    bone.getWorldPosition(a);
    child.getWorldPosition(c);
    target.copy(c).sub(a);
    if (rot) target.applyQuaternion(rot);
    return target.normalize();
  };

  for (let i = 0; i < n; i++) {
    const t = (clip.duration * i) / (n - 1);
    times[i] = t;
    ms.setTime(t);
    md.setTime(t);
    srcRoot.updateMatrixWorld(true);
    model.updateMatrixWorld(true);
    // 1) yo'nalish bo'yicha moslash
    for (const l of limbs) {
      dirOf(l.sb, l.sc, ds, R);
      dirOf(l.b, l.c, dt, null);
      S.setFromUnitVectors(dt, ds);
      l.b.getWorldQuaternion(W).premultiply(S);
      l.b.parent.getWorldQuaternion(P);
      l.b.quaternion.copy(P.invert().multiply(W));
      l.b.updateMatrixWorld(true);
    }
    // 2) oyoq og'ishini o'lchash (keyin o'rtacha bo'yicha tuzatiladi)
    if (doSplay) {
      legs[0].up.getWorldPosition(pL);
      legs[1].up.getWorldPosition(pR);
      legs.forEach((l, k) => {
        out.copy(k === 0 ? pL : pR).sub(k === 0 ? pR : pL).setY(0).normalize();
        l.foot.getWorldPosition(pF);
        a.copy(pF).sub(k === 0 ? pL : pR);
        splay[k].push(Math.atan2(a.dot(out), -a.y));
      });
    }
    for (const l of limbs) l.b.quaternion.toArray(l.vals, i * 4);
  }

  // 3) og'ish korreksiyasi: son buriladi, panja dunyo burilishi saqlanadi
  if (doSplay) {
    const off = splay.map((arr) => Math.max(0, arr.reduce((s, x) => s + x, 0) / arr.length - natural));
    if (off[0] > 0.005 || off[1] > 0.005) {
      const val = (bone) => limbs.find((l) => l.b === bone)?.vals;
      for (let i = 0; i < n; i++) {
        // shu kadrning yo'nalish-moslangan pozasini qayta qo'yamiz
        md.setTime(times[i]);
        for (const l of limbs) l.b.quaternion.fromArray(l.vals, i * 4);
        model.updateMatrixWorld(true);
        legs[0].up.getWorldPosition(pL);
        legs[1].up.getWorldPosition(pR);
        legs.forEach((l, k) => {
          out.copy(k === 0 ? pL : pR).sub(k === 0 ? pR : pL).setY(0).normalize();
          axis.crossVectors(DOWN, out).normalize();
          l.foot.getWorldQuaternion(qFoot);
          l.up.getWorldQuaternion(W);
          l.up.parent.getWorldQuaternion(P);
          S.setFromAxisAngle(axis, -off[k]);
          W.premultiply(S);
          const upLocal = P.clone().invert().multiply(W);
          qLeg.copy(W).multiply(l.leg.quaternion);
          const footLocal = qLeg.invert().multiply(qFoot);
          const vu = val(l.up);
          const vf = val(l.foot);
          if (vu) upLocal.toArray(vu, i * 4);
          if (vf) footLocal.toArray(vf, i * 4);
        });
      }
    }
  }

  ms.stopAllAction();
  md.stopAllAction();
  ms.uncacheRoot(srcRoot);
  md.uncacheRoot(model);
  for (const [o, q, p] of savedSrc) {
    o.quaternion.copy(q);
    o.position.copy(p);
  }
  for (const [b, q] of savedDst) b.quaternion.copy(q);
  srcRoot.updateMatrixWorld(true);
  model.updateMatrixWorld(true);

  const replace = new Map(limbs.map((l) => [`${l.b.name}.quaternion`, new THREE.QuaternionKeyframeTrack(`${l.b.name}.quaternion`, times, l.vals)]));
  const tracks = clip.tracks.filter((t) => !replace.has(t.name));
  return new THREE.AnimationClip(clip.name, clip.duration, [...tracks, ...replace.values()]);
}

/** Idle'ning birinchi kadrida model qaysi tomonga qaraydi → o'yinda +Z ga qaratish uchun burilish.
 *  Suyaklar keyin rest holatiga qaytariladi (avatar qismlari bind pozada biriktiriladi). */
function measureYawOffset(model, mixer) {
  const bones = nodeMap(model, true);
  const l = bones.get('LeftUpLeg');
  const r = bones.get('RightUpLeg');
  if (!l || !r) return Math.PI;
  const saved = [...bones.values()].map((b) => [b, b.quaternion.clone()]);
  mixer.update(0);
  model.updateMatrixWorld(true);
  const f = facingOf(l.getWorldPosition(new THREE.Vector3()), r.getWorldPosition(new THREE.Vector3()));
  for (const [b, q] of saved) b.quaternion.copy(q);
  model.updateMatrixWorld(true);
  return -Math.atan2(f.x, f.z);
}
