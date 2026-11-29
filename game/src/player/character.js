import * as THREE from 'three';

// Mixamo personaji: model + boshqa fayldagi animatsiyalarni shu skeletga moslash (retarget)
// va harakat holatiga qarab animatsiyalarni silliq almashtirish.
//
// Retarget: ikkala fayl ham Mixamo skeletida (mixamorig*), faqat aylanish (quaternion)
// treklari ko'chiriladi. Son suyagi (Hips) ota-ona yo'nalishi har xil bo'lishi mumkin,
// shuning uchun unga tuzatma kvaternion qo'llanadi (prototipdagi usul).

const FADE = 0.22;

/** Animatsiya faylidagi Hips ota-onasining dunyo aylanishi (retarget tuzatmasi uchun) */
function hipsParentQuat(root) {
  root.updateMatrixWorld(true);
  const hips = findBone(root, 'Hips');
  const q = new THREE.Quaternion();
  hips?.parent?.getWorldQuaternion(q);
  return q;
}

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
export function createCharacter(gltf, animGltfs, { height = 1.68, yawOffset = Math.PI, model: givenModel = null, clips: givenClips = null, materialTint = null } = {}) {
  // yawOffset: retargetdan keyin bu model -Z ga qaraydi, o'yin esa +Z ni "oldinga" deb hisoblaydi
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
          envMapIntensity: 0.6,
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

  // Retarget tuzatmasi
  const pq = new THREE.Quaternion();
  const mq = new THREE.Quaternion();
  hips.parent.getWorldQuaternion(pq);
  model.getWorldQuaternion(mq);
  const targetParent = pq.clone().premultiply(mq.clone().invert());

  // Kliplar: berilgan bo'lsa (bir xil skeletli nusxalar uchun) qayta ishlatiladi
  let clips = givenClips;
  if (!clips) {
    clips = [];
    for (const ag of animGltfs) {
      const srcQ = hipsParentQuat(ag.scene);
      const corr = targetParent.clone().invert().multiply(srcQ);
      for (const clip of ag.animations) clips.push(retarget(clip, model, corr));
    }
    for (const clip of gltf.animations || []) clips.push(retarget(clip, model, new THREE.Quaternion()));
  }

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const c of clips) actions[c.name] = mixer.clipAction(c);
  let current = 'Idle';
  actions.Idle?.play();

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

  // ---------------------------------------------------------------- juftlik pozalari
  const cb = {
    spine2: findBone(model, 'Spine2'), head: findBone(model, 'Head'),
    lArm: findBone(model, 'LeftArm'), rArm: findBone(model, 'RightArm'),
    lFore: findBone(model, 'LeftForeArm'), rFore: findBone(model, 'RightForeArm'),
  };
  const _r = new THREE.Vector3();
  const _f = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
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
  function addAnimations(gltf) {
    const srcQ = hipsParentQuat(gltf.scene);
    const corr = targetParent.clone().invert().multiply(srcQ);
    for (const clip of gltf.animations) {
      if (actions[clip.name]) continue;
      const c = retarget(clip, model, corr);
      clips.push(c);
      actions[c.name] = mixer.clipAction(c);
    }
  }

  return {
    root, holder, model, mixer, actions, clips, play, update, applySit, applyCouplePose, addAnimations,
    setForced: (name) => (forced = name),
    get current() { return current; },
  };
}

function retarget(clip, model, hipsCorr) {
  const tracks = [];
  for (const t of clip.tracks) {
    if (!t.name.endsWith('.quaternion')) continue; // pozitsiya treklari boshqa masshtabda: olinmaydi
    const boneName = t.name.split('.')[0].replace(/^mixamorig[:_]?/, '');
    const bone = findBone(model, boneName);
    if (!bone) continue;
    const k = t.clone();
    k.name = `${bone.name}.quaternion`;
    if (boneName === 'Hips' && hipsCorr) {
      const v = k.values;
      const q = new THREE.Quaternion();
      for (let i = 0; i < v.length; i += 4) q.fromArray(v, i).premultiply(hipsCorr).toArray(v, i);
    }
    tracks.push(k);
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}
