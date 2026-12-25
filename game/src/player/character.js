import * as THREE from 'three';
import { boneMap, makeIdleClip, groundClip, FINGER } from './motion.js';
import { createAlive } from './alive.js';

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
 * height: personaj bo'yi (m), modelHeight: modelning o'z bo'yi (manifest.json). Materiallar — avatar/apply.js da.
 */
export function createCharacter(gltf, animGltfs, { height = 1.68, modelHeight = 1.68, model: givenModel = null, clips: givenClips = null, lively = true, native = null } = {}) {
  // o'yin +Z ni "oldinga" deb hisoblaydi; kliplar ham +Z ga keltiriladi (motion.js)
  const model = givenModel || gltf.scene;
  const root = new THREE.Group(); // o'yin pozitsiyasi/burilishi shu yerga
  const holder = new THREE.Group(); // protsedural pozalar (o'tirish, yotish) uchun
  holder.add(model);
  root.add(holder);

  // Model oyog'i y=0 da, bo'yi ma'lum: masshtab aniq. Son markazga keltiriladi
  const hips = findBone(model, 'Hips');
  model.updateMatrixWorld(true);
  model.scale.multiplyScalar(height / modelHeight);
  model.updateMatrixWorld(true);
  const a = hips.getWorldPosition(new THREE.Vector3());
  model.position.x -= a.x;
  model.position.z -= a.z;
  model.updateMatrixWorld(true);

  const restSnapshot = snapshotRest(model);
  const BM = boneMap(model);
  const footRest = ['Left', 'Right'].map((s) => ['Foot', 'ToeBase'].map((n) => BM.get(s + n).getWorldPosition(new THREE.Vector3()).y));

  const footQ = Object.fromEntries(['Left', 'Right'].map((s) => [s, BM.get(s + 'Foot').getWorldQuaternion(new THREE.Quaternion())]));

  // Kliplar: berilgan bo'lsa (bir xil skeletli nusxalar uchun) qayta ishlatiladi
  let clips = givenClips;
  // native: model o'z harakatlari bilan keladi (Rocketbox) — tezlik va balandlik oldindan o'lchangan
  if (native) {
    clips = gltf.animations.map((c) => {
      const n = new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => !FINGER.test(t.name)));
      n.speed = (native.clips[c.name]?.speed || 0) * (height / modelHeight);
      return n;
    });
  }
  if (!clips) {
    clips = [];
    clips.push(groundClip(makeIdleClip(model, BM), model, BM, footRest));
    for (const ag of animGltfs) {
      const rt = createRetargeter(ag.scene, model);
      for (const clip of ag.animations) if (clip.name !== 'Idle') clips.push(groundClip(rt(clip), model, BM, footRest));
    }
  }

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const c of clips) actions[c.name] = mixer.clipAction(c);
  let current = 'Idle';
  actions.Idle?.play();
  const speedOf = (n) => (actions[n]?.getClip().speed || 0) * (holder.scale.y || 1);
  const alive = createAlive(model, () => curYaw);

  let spd = 0; // silliqlangan tezlik
  let gaitPhase = 0; // oxirgi qadam fazasi: qisqa to'xtalishdan keyin yurish shu joydan davom etadi
  let gaitAge = 9;
  function play(name, timeScale = 1) {
    const next = actions[name];
    if (!next) return;
    next.timeScale = timeScale;
    if (current === name) return;
    const prev = actions[current];
    next.enabled = true;
    // Yurish ↔ yugurish: qadam fazasi saqlanadi (oyoqlar almashib ketmaydi)
    const gait = (n) => n === 'Walk' || n === 'Run';
    const phase = gait(name) ? (gait(current) ? prev.time / prev.getClip().duration : gaitAge < 0.4 ? gaitPhase : null) : null;
    next.reset().setEffectiveWeight(1).play();
    next.timeScale = timeScale;
    if (phase !== null) next.time = phase * next.getClip().duration;
    if (prev) next.crossFadeFrom(prev, name === 'Idle' ? 0.38 : Math.max(FADE, 0.26), false);
    current = name;
  }

  let curYaw = 0;
  let sitting = false; // applySit so'ragan: 'Sit' klipi bor modelda o'sha chalinadi
  let forced = null; // tashqaridan majburlangan animatsiya (masalan raqs)

  /** Har kadr: harakat holati bo'yicha animatsiya tanlash */
  function update(dt, s) {
    root.position.copy(s.position);
    root.rotation.y = s.yaw;
    curYaw = s.yaw;
    if (forced && actions[forced]) {
      play(forced);
      mixer.update(dt);
      alive.update(dt);
      return;
    }

    // bir kadrlik tezlik uzilishi (bordyur, to'siq) klipni almashtirmasin
    spd += (s.speed - spd) * Math.min(1, dt * 14);
    if (current === 'Walk' || current === 'Run') {
      gaitPhase = actions[current].time / actions[current].getClip().duration;
      gaitAge = 0;
    } else gaitAge += dt;
    if (!s.grounded && s.airborne > 0.15) {
      // Sakrash animatsiyasi hali yo'q (Mixamo'dan keladi): yugurishni sekinlatib ushlab turamiz
      play(actions.Jump ? 'Jump' : 'Run', actions.Jump ? 1 : 0.35);
    } else if (spd < 0.2) {
      play(sitting && actions.Sit ? 'Sit' : 'Idle');
    } else if (spd < (current === 'Run' ? 2.4 : 2.8)) {
      // qadam tezligi = tananing haqiqiy tezligi: oyoq sirpanmaydi
      play('Walk', THREE.MathUtils.clamp(spd / (speedOf('Walk') || 1.5), 0.45, 1.9));
    } else {
      play('Run', THREE.MathUtils.clamp(spd / (speedOf('Run') || 4.8), 0.6, 1.6));
    }
    mixer.update(dt);
    if (lively) {
      alive.update(dt);
      alive.yurish(dt, spd);
    }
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
  const _q0 = new THREE.Vector3();
  function rotWorld(bone, axis, ang) {
    if (!bone || Math.abs(ang) < 1e-4) return;
    bone.parent.getWorldQuaternion(_pq);
    _q.setFromAxisAngle(axis, ang);
    _d.copy(_pq).invert().multiply(_q).multiply(_pq);
    bone.quaternion.premultiply(_d);
    bone.updateMatrixWorld(true);
  }

  /** Tayyor o'tirish klipi: tos o'rindiq balandligiga keltiriladi, panjalar IK bilan yerda qoladi */
  function applySitClip(w, seatHeight) {
    holder.position.y = 0;
    if (w < 0.01) return;
    root.updateMatrixWorld(true);
    const y = hips.getWorldPosition(_r).y - root.position.y;
    // qo'l sonda turadi: past divanda son qiyalaydi, qo'l ham u bilan birga siljiydi (kiyim ichiga kirmaydi)
    const onThigh = (s) => {
      const a = alive.pos(s + 'UpLeg');
      const k = alive.pos(s + 'Leg').sub(a);
      return { a, k };
    };
    const hand = ['Left', 'Right'].map((s) => {
      const { a, k } = onThigh(s);
      const p = alive.pos(s + 'Hand').sub(a);
      const t = THREE.MathUtils.clamp(p.dot(k) / k.lengthSq(), 0, 1);
      return { t: Math.max(t, 0.55), off: p.addScaledVector(k, -t) }; // kaft son o'rtasidan tizzaga yaqin
    });
    const feet = ['Left', 'Right'].map((s) => alive.pos(s + 'Foot'));
    const quats = ['Left', 'Right'].map((s) => BM.get(s + 'Foot').getWorldQuaternion(new THREE.Quaternion()));
    holder.position.y = (seatHeight + 0.1 - y) * w;
    root.updateMatrixWorld(true);
    ['Left', 'Right'].forEach((s, i) => {
      _q0.set(Math.sin(curYaw), 0.6, Math.cos(curYaw));
      alive.reach(s, feet[i], _q0, w, ['UpLeg', 'Leg', 'Foot']);
      const ft = BM.get(s + 'Foot');
      ft.quaternion.slerp(quats[i].premultiply(ft.parent.getWorldQuaternion(_pq).invert()), w);
      ft.updateMatrixWorld(true);
      const { a, k } = onThigh(s);
      const h = hand[i];
      const p = a.addScaledVector(k, h.t).add(h.off);
      p.y += 0.02;
      if (h.off.length() < 0.3) alive.reach(s, p, _q0.set(i ? -Math.cos(curYaw) : Math.cos(curYaw), -0.6, i ? Math.sin(curYaw) : -Math.sin(curYaw)), w);
    });
  }

  /** O'tirish pozasi (0..1): son pastga, sonlar oldinga, tizza bukilgan. Mixamo "Sitting" kelguncha */
  function applySit(w, seatHeight = 0.48) {
    sitting = w > 0.5;
    if (actions.Sit) return applySitClip(w, seatHeight);
    holder.position.y = -(hipsY * holder.scale.y - seatHeight - 0.09) * w; // bo'y (holder masshtabi) hisobga olinadi
    if (w < 0.01) return;
    root.updateMatrixWorld(true);
    _axis.set(-Math.cos(curYaw), 0, Math.sin(curYaw)); // personajning o'ng tomoni
    rotWorld(legs[0], _axis, 1.45 * w);
    rotWorld(legs[1], _axis, 1.45 * w);
    rotWorld(legs[2], _axis, -1.5 * w);
    rotWorld(legs[3], _axis, -1.5 * w);
    // panjalar yerdan pastga tushmaydi: tizza ko'tariladi, panja tekis turadi
    const fl = root.position.y + footRest[0][0] * holder.scale.y;
    for (const s of ['Left', 'Right']) {
      alive.pos(s + 'Foot', _r);
      if (_r.y < fl) {
        _r.y += (fl - _r.y) * w;
        _q0.set(Math.sin(curYaw), 0.6, Math.cos(curYaw));
        alive.reach(s, _r, _q0, 1, ['UpLeg', 'Leg', 'Foot']);
      }
      _d.setFromAxisAngle(_up, root.rotation.y).multiply(footQ[s]);
      const ft = BM.get(s + 'Foot');
      _d.premultiply(ft.parent.getWorldQuaternion(_pq).invert());
      ft.quaternion.slerp(_d, w);
      ft.updateMatrixWorld(true);
    }
    // kaftlar son ustida
    for (const [s, o, up, kn] of [['Left', -1, legs[0], legs[2]], ['Right', 1, legs[1], legs[3]]]) {
      up.getWorldPosition(_f);
      kn.getWorldPosition(_r).lerp(_f, 0.42);
      _r.y += 0.118 * holder.scale.y;
      _q0.copy(_axis).multiplyScalar(o * 0.7).addScaledVector(_up, -1);
      alive.reach(s, _r, _q0, w);
      _r.copy(kn.getWorldPosition(_r)).sub(_f).normalize();
      alive.orientHand(s, _r, _q0.set(0, -1, 0), w);
    }
  }

  /**
   * Yotish (0..1): chalqancha, boshi orqa tomonga (karavot bosh tomoniga). Ildiz — oyoq tomonda.
   * side (-1..1): yonboshlab — divanda yuzi xonaga, karavotda sherigiga; ishorasi — qaysi yonga. Tizzalar biroz bukiladi.
   * karavot: uxlash pozasi — ko'z yumiq, bir kaft yostiqda, ikkinchi qo'l oldinda.
   */
  const _lieAxis = new THREE.Vector3();
  const _bodyAxis = new THREE.Vector3();
  const _qLie = new THREE.Quaternion();
  const _qRoll = new THREE.Quaternion();
  function applyLie(w, side = 0, karavot = false) {
    const ch = Math.sign(side) || 1;
    side = Math.abs(side);
    api.karavotda = karavot && w > 0.5;
    api.yalang?.(w > 0.5); // yotganda poyabzal yechiladi
    if (w > 0.9 && (karavot || side < 0.5)) alive.face.closed = 1; // uxlaganda ko'z yumiq
    _lieAxis.set(1, 0, 0); // boshi orqaga ketadi
    _qLie.setFromAxisAngle(_lieAxis, (-Math.PI / 2) * w);
    if (side > 0.001 && w > 0.001) {
      _bodyAxis.set(0, 1, 0).applyQuaternion(_qLie).normalize(); // oyoqdan boshga (yotgandan keyin)
      _qRoll.setFromAxisAngle(_bodyAxis, (-Math.PI / 2) * side * ch * w); // yuzi xonaga (televizorga) qaraydi
      holder.quaternion.copy(_qRoll).multiply(_qLie);
    } else holder.quaternion.copy(_qLie);
    if (w > 0.001) holder.position.y = (0.12 + 0.1 * side) * w;
    if (side > 0.01 && w > 0.01) {
      root.updateMatrixWorld(true);
      _axis.set(-1, 0, 0).applyQuaternion(holder.quaternion).applyQuaternion(root.quaternion);
      const [u, p] = ch > 0 ? [0, 1] : [1, 0]; // ustki va pastki oyoq
      rotWorld(legs[u], _axis, -0.55 * side * w);
      rotWorld(legs[p], _axis, -0.75 * side * w);
      rotWorld(legs[2 + u], _axis, 0.9 * side * w);
      rotWorld(legs[2 + p], _axis, 1.1 * side * w);
      if (karavot) uxlashQoli(w, ch);
    }
    api.yubkaKut?.(false);
    if (w > 0.5) {
      root.updateMatrixWorld(true); // yubka tayyor pozaga ergashadi
      api.yubkaKut?.(true);
    }
  }
  /** Karavotda yonboshlab: pastki kaft yostiqda, yuz oldida; ustki qo'l sherik tomonga, choyshabda */
  function uxlashQoli(w, ch) {
    const old = new THREE.Vector3(0, 0, 1).applyQuaternion(holder.quaternion).applyQuaternion(root.quaternion);
    const bosh = new THREE.Vector3(0, 1, 0).applyQuaternion(holder.quaternion).applyQuaternion(root.quaternion);
    const [ust, past] = ch > 0 ? ['Left', 'Right'] : ['Right', 'Left'];
    const y = root.position.y; // to'shak usti
    alive.pos('Head', _r).addScaledVector(old, 0.2).addScaledVector(bosh, -0.02);
    _r.y = y + 0.125;
    alive.reach(past, _r, _f.copy(old).addScaledVector(bosh, -0.9), w);
    alive.orientHand(past, _f.copy(bosh).addScaledVector(old, -0.35), _q0.set(0, -1, 0), w);
    alive.pos(ust + 'Arm', _r).addScaledVector(old, 0.27).addScaledVector(bosh, -0.24);
    _r.y = y + 0.07;
    alive.reach(ust, _r, _f.copy(bosh).multiplyScalar(-1).addScaledVector(_up, 0.4), w);
    alive.orientHand(ust, _f.copy(old).addScaledVector(bosh, 0.2), _q0.set(0, -1, 0), w);
  }

  /**
   * Divanda bag'riga bosib o'tirish. dir: sherik qaysi tomonda (1 — o'ngda emas, chapda; -1 — o'ngda).
   * Yigit bir qo'lini sherikning yelkasiga qo'yadi, qiz boshini uning yelkasiga suyaydi.
   */
  function applyCuddle(w, dir = 1, other = null) {
    if (w < 0.01) return;
    root.updateMatrixWorld(true);
    _f.set(Math.sin(curYaw), 0, Math.cos(curYaw));
    _r.set(-Math.cos(curYaw), 0, Math.sin(curYaw));
    const side = -dir; // +1: sherik o'ngimda
    if (native) root.position.addScaledVector(_r, side * 0.075 * w); // yelkama-yelka
    root.updateMatrixWorld(true);
    const hugger = api.gender === 'm' || (other && other.gender === api.gender && side > 0);
    alive.spin('Spine', _f, 0.07 * side * w);
    alive.spin('Neck', _f, (hugger ? 0.08 : 0.16) * side * w);
    alive.spin('Head', _f, (hugger ? 0.12 : 0.24) * side * w);
    alive.face.smile = 0.45;
    if (!hugger || !other) return;
    const s = side > 0 ? 'Right' : 'Left';
    other.alive.pos(s + 'Arm', _axis); // sherikning narigi yelkasi
    _axis.addScaledVector(_r, side * (native ? 0.035 : 0.05)).addScaledVector(_up, native ? 0.05 : 0.035).addScaledVector(_f, -0.02);
    const pole = new THREE.Vector3().copy(_f).multiplyScalar(-1).addScaledVector(_up, 0.3);
    alive.reach(s, _axis, pole, w);
    alive.orientHand(s, new THREE.Vector3().copy(_r).multiplyScalar(side).addScaledVector(_up, -0.8).addScaledVector(_f, 0.5), new THREE.Vector3().copy(_up).multiplyScalar(-1).addScaledVector(_r, -side * 0.6), w);
  }

  /** Keyin yuklangan animatsiyalarni (masalan raqs) qo'shish */
  let lateRt = null;
  function addAnimations(gltf) {
    for (const clip of gltf.animations) {
      if (actions[clip.name]) continue;
      // Retarget rest pozaga bog'liq: model hozir animatsiyada, shuning uchun saqlangan rest ishlatiladi
      lateRt ??= new Map();
      if (!lateRt.has(gltf)) lateRt.set(gltf, createRetargeter(gltf.scene, model, restSnapshot));
      const pose = [...BM.values()].map((b) => [b, b.quaternion.clone(), b.position.clone()]);
      const c = groundClip(lateRt.get(gltf)(clip), model, BM, footRest);
      for (const [b, q, p] of pose) {
        b.quaternion.copy(q);
        b.position.copy(p);
      }
      clips.push(c);
      actions[c.name] = mixer.clipAction(c);
    }
  }

  const api = {
    root, holder, model, mixer, actions, clips, play, update, applySit, applyLie, applyCuddle, addAnimations, alive, footQ,
    hugSide: native ? 0.1 : 0.045, // quchoqlashda har kim o'z o'ngiga shuncha siljiydi
    hugGap: native ? 0.3 : null, // yuzma-yuz quchoqda gavdalar orasi
    gender: null, // avatar/apply.js qo'yadi
    /** Boshni shu nuqtaga burish (Vector3) yoki null */
    setLook: (v) => (alive.face.look = v),
    /** 'eat' | 'tea' | 'wave' | 'phone' | null */
    gesture: alive.gesture,
    /** Har kadr, o'tirish/juftlik pozalaridan keyin */
    applyGesture: alive.applyGesture,
    setForced: (name) => (forced = name),
    get current() { return current; },
  };
  return api;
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
