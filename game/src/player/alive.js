import * as THREE from 'three';
import { boneMap, turn, aim } from './motion.js';

// Tiriklik qatlami — animatsiyadan (mixer) keyin har kadr qo'shiladi:
//  * ko'z yumish (2–6 s da), nafas, bosh sherikka yumshoq burilishi, tabassum, og'iz;
//  * qo'l IK: kaft aniq nuqtaga boradi (sherikning beli, yelkasi, qo'li);
//  * harakatlar: ovqatlanish, choy ichish, qo'l silkitish, telefonga qarash (buyumi bilan).

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const st = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const A = V(), E = V(), H = V(), T = V(), D = V(), P = V(), X = V(), Y = V(), Z = V();

export const GESTURES = { eat: 7, tea: 6.5, wave: 2.8, phone: Infinity };

export function createAlive(model, getYaw) {
  const B = boneMap(model);
  const b = (n) => B.get(n);
  const pos = (n, out = V()) => b(n).getWorldPosition(out);
  const fwd = (out) => out.set(Math.sin(getYaw()), 0, Math.cos(getYaw()));
  const right = (out) => out.set(-Math.cos(getYaw()), 0, Math.sin(getYaw()));
  const spin = (n, axis, ang) => Math.abs(ang) > 1e-4 && turn(b(n), _q.setFromAxisAngle(axis, ang));

  // ---------------------------------------------------------------- qo'l bazisi (rest pozada o'lchanadi)
  // kaft bazisi: X — ko'rsatkich tomonga (kenglik), Y — barmoqlar yo'nalishi, Z — kaft ichidan tashqariga
  model.updateMatrixWorld(true);
  const hands = {};
  for (const s of ['Left', 'Right']) {
    const h = b(s + 'Hand');
    const f = pos(s + 'HandMiddle1').sub(pos(s + 'Hand')).normalize();
    const across = pos(s + 'HandIndex1').sub(pos(s + 'HandPinky1'));
    across.addScaledVector(f, -across.dot(f)).normalize();
    const palm = V().crossVectors(across, f).normalize();
    if (palm.y > 0) palm.negate(); // A-pozada kaft pastga qaraydi
    const basis = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(V().crossVectors(f, palm), f, palm));
    const hq = h.getWorldQuaternion(new THREE.Quaternion()).invert();
    const fingers = [];
    for (const n of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'])
      for (const i of [1, 2, 3]) {
        const bone = b(`${s}Hand${n}${i}`);
        if (!bone) continue;
        const ax = n === 'Thumb' ? V().copy(f).negate().multiplyScalar(s === 'Left' ? 1 : -1).add(V().crossVectors(f, palm).multiplyScalar(0.4)).normalize() : V().crossVectors(f, palm).normalize();
        const pw = bone.parent.getWorldQuaternion(new THREE.Quaternion());
        ax.applyQuaternion(pw.invert());
        const rest = bone.quaternion.clone();
        fingers.push({ bone, rest, ulush: { Index: 0.8, Middle: 0.95, Ring: 1.1, Pinky: 1.25, Thumb: 1 }[n], asos: n === 'Thumb' ? 0.05 : { Index: 0.02, Middle: 0.05, Ring: 0.08, Pinky: 0.07 }[n], full: new THREE.Quaternion().setFromAxisAngle(ax, n === 'Thumb' ? 0.35 : [1.15, 1.35, 0.9][i - 1]).multiply(rest) });
      }
    hands[s] = { bone: h, basis: hq.multiply(basis), fingers, curl: -1, want: 0.22 };
  }
  function setCurl(s, c) {
    const h = hands[s];
    if (Math.abs(h.curl - c) < 0.004) return;
    h.curl = c;
    // jimjiloq tomon ko'proq bukiladi, uchi yumshoq: barmoqlar taxtadek bir tekis turmaydi
    for (const f of h.fingers) f.bone.quaternion.copy(f.rest).slerp(f.full, Math.min(1, c * f.ulush + f.asos));
  }
  setCurl('Left', 0.22);
  setCurl('Right', 0.22);

  /** Kaftni burish: fingers — barmoqlar yo'nalishi, palm — kaft qaragan tomon (dunyo) */
  function orientHand(s, fingers, palm, w = 1) {
    if (w < 0.01) return;
    const h = hands[s];
    Y.copy(fingers).normalize();
    Z.copy(palm).addScaledVector(Y, -palm.dot(Y)).normalize();
    X.crossVectors(Y, Z);
    _q2.setFromRotationMatrix(_m.makeBasis(X, Y, Z)).multiply(_q.copy(h.basis).invert()); // qo'l suyagining kerakli dunyo burilishi
    const cur = h.bone.getWorldQuaternion(new THREE.Quaternion());
    cur.slerp(_q2, w);
    h.bone.parent.getWorldQuaternion(_q).invert();
    h.bone.quaternion.copy(_q.multiply(cur));
    h.bone.updateMatrixWorld(true);
  }

  /** Ikki bo'g'imli IK: bilak target nuqtaga, tirsak pole tomonga */
  function reach(s, target, pole, w = 1, chain = ['Arm', 'ForeArm', 'Hand']) {
    if (w < 0.01) return;
    const arm = b(s + chain[0]);
    const fore = b(s + chain[1]);
    const hand = b(s + chain[2]);
    arm.getWorldPosition(A);
    fore.getWorldPosition(E);
    hand.getWorldPosition(H);
    const la = A.distanceTo(E);
    const lb = E.distanceTo(H);
    T.copy(H).lerp(target, w);
    D.copy(T).sub(A);
    const d = Math.min(la + lb - 0.004, Math.max(Math.abs(la - lb) + 0.02, D.length()));
    D.normalize();
    const c = (la * la + d * d - lb * lb) / (2 * la * d);
    // tirsak: joriy yo'nalish va pole orasida aralashadi
    P.copy(E).sub(A).normalize().lerp(X.copy(pole).normalize(), w);
    P.addScaledVector(D, -P.dot(D)).normalize();
    const elbow = E.copy(A).addScaledVector(D, la * c).addScaledVector(P, la * Math.sqrt(Math.max(0, 1 - c * c)));
    const end = T.copy(A).addScaledVector(D, d);
    aim(arm, fore, X.copy(elbow).sub(A).normalize());
    fore.getWorldPosition(E);
    aim(fore, hand, X.copy(end).sub(E).normalize());
  }

  // ---------------------------------------------------------------- yuz
  let blinkT = 1 + Math.random() * 3;
  let t = Math.random() * 10;
  let smile = 0;
  let mouth = 0;
  const face = { smile: 0.2, open: 0, closed: 0, look: null };
  const eyes = ['LeftEye', 'RightEye'].map(b).filter(Boolean).map((bone) => ({ bone, rest: bone.quaternion.clone() }));
  let eyeY = 0;
  let eyeP = 0;
  let sacT = 1;
  let sacY = 0;
  let sacP = 0;
  let yawL = 0;
  let pitL = 0;
  function morph(name, v) {
    for (const m of api.meshes()) {
      const i = m.morphTargetDictionary?.[name];
      if (i !== undefined) m.morphTargetInfluences[i] = v;
    }
  }
  let blink = 0;
  let qosh = 0;
  let qoshS = 0;
  let qoshT = 2;
  let closed = 0;

  /** mixer'dan keyin: nafas, bosh burilishi, yuz */
  function update(dt) {
    t += dt;
    model.updateMatrixWorld(true);
    // nafas: ko'krak va yelkalar (4.2 s)
    const br = Math.sin((t * Math.PI * 2) / 4.2);
    right(X);
    const rx = X.clone();
    spin('Spine2', rx, 0.012 * br);
    spin('Neck', rx, -0.01 * br);
    // boshni sherikka burish
    let wy = 0;
    let wp = 0;
    if (face.look) {
      pos('Head', H);
      D.copy(face.look).sub(H);
      const f = fwd(V());
      const side = D.dot(rx);
      const front = D.dot(f);
      const ang = Math.atan2(side, front); // o'ngga musbat
      if (Math.abs(ang) < 1.9) {
        wy = THREE.MathUtils.clamp(ang, -1.05, 1.05);
        wp = THREE.MathUtils.clamp(Math.atan2(D.y, Math.hypot(side, front)), -0.45, 0.4);
      }
    }
    const k = 1 - Math.exp(-dt * 3.5);
    yawL += (wy - yawL) * k;
    pitL += (wp - pitL) * k;
    spin('Neck', UP, -yawL * 0.4);
    spin('Head', UP, -yawL * 0.5);
    if (Math.abs(pitL) > 0.001) {
      X.copy(rx).applyAxisAngle(UP, -yawL * 0.9);
      spin('Head', X.clone(), pitL * 0.8);
    }
    // nigoh: ko'z boshdan oldin yetib boradi, orada mayda sakrashlar
    if (eyes.length) {
      if ((sacT -= dt) < 0) {
        sacT = 0.6 + Math.random() * 2;
        sacY = (Math.random() - 0.5) * 0.07;
        sacP = (Math.random() - 0.5) * 0.04;
      }
      const e = 1 - Math.exp(-dt * 18);
      eyeY += (THREE.MathUtils.clamp(wy - yawL * 0.9, -0.45, 0.45) + sacY - eyeY) * e;
      eyeP += (THREE.MathUtils.clamp(wp - pitL * 0.8, -0.25, 0.25) + sacP - eyeP) * e;
      X.copy(rx).applyAxisAngle(UP, -yawL * 0.9);
      const ax = X.clone();
      for (const { bone, rest } of eyes) {
        bone.quaternion.copy(rest);
        turn(bone, _q.setFromAxisAngle(UP, -eyeY));
        turn(bone, _q.setFromAxisAngle(ax, eyeP));
      }
    }
    // ko'z yumish
    blinkT -= dt;
    if (blinkT < 0) {
      blink = 1;
      blinkT = 2 + Math.random() * 4;
      if (Math.random() < 0.15) blinkT = 0.28; // ba'zan ketma-ket ikki marta
    }
    blink = Math.max(0, blink - dt / 0.2);
    closed += (face.closed - closed) * Math.min(1, dt * 3);
    smile += (face.smile - smile) * Math.min(1, dt * 4);
    mouth += (face.open - mouth) * Math.min(1, dt * 12);
    // jonli ifoda: tabassum sekin kuchayib-susayadi, kulganda ko'z biroz qisiladi, qosh ora-sira ko'tariladi
    const jon = 0.5 + 0.5 * Math.sin(t * 0.37 + Math.sin(t * 0.13) * 2);
    if ((qoshT -= dt) < 0) { qoshT = 3.5 + Math.random() * 6; qosh = 0.35 + Math.random() * 0.35; }
    qosh = Math.max(0, qosh - dt * 0.42);
    qoshS += (qosh - qoshS) * Math.min(1, dt * 7);
    const kul = Math.min(1, smile * (0.85 + 0.4 * jon) * api.smileGain);
    morph('blink', Math.max(closed, Math.sin(blink * Math.PI), 0.13 * kul));
    morph('smile', kul);
    morph('open', mouth);
    morph('brow', smile * 0.25 + qoshS);
    face.closed = 0; // pozalar har kadr qayta so'raydi
    face.smile = 0.2;
    for (const s of ['Left', 'Right']) {
      const h = hands[s];
      setCurl(s, h.curl + (h.want - h.curl) * Math.min(1, dt * 8));
      h.want = 0.22; // har kadr qayta so'raladi
    }
  }

  /** Og'izni nuqtaga olib borish (yonoqdan o'pish): ko'krak, bo'yin va bosh birga egiladi */
  function mouthTo(target, w = 1) {
    for (let i = 0; i < 5; i++)
      for (const [n, k] of [['Spine1', 0.35], ['Neck', 0.6], ['Head', 0.35]]) {
        pos(n, A);
        X.copy(mouthAt(E)).sub(A).normalize();
        Y.copy(target).sub(A).normalize();
        _q.setFromUnitVectors(X, Y);
        _q2.identity().slerp(_q, k * w);
        turn(b(n), _q2);
      }
  }

  // ---------------------------------------------------------------- harakatlar (gesture)
  let g = null; // {name, t, w, dur, end}
  const props = {};
  const std = (c, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  function prop(name) {
    if (props[name]) return props[name];
    const o = new THREE.Group();
    if (name === 'phone') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.148, 0.008), std('#15161a', 0.3, 0.4));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.14), new THREE.MeshStandardMaterial({ color: '#0b1020', emissive: '#7fb0ff', emissiveIntensity: 0.55, roughness: 0.2 }));
      scr.position.z = 0.0046;
      o.add(body, scr);
      o.position.set(0.004, 0.092, 0.03);
    } else if (name === 'tea') {
      // piyola: oq chinni, ko'k hoshiya; o'qi — bosh barmoq tomonga (X)
      const pts = [[0.018, 0], [0.02, 0.006], [0.034, 0.018], [0.044, 0.036], [0.048, 0.052], [0.0455, 0.052], [0.041, 0.037], [0.03, 0.02], [0, 0.012]].map((p) => new THREE.Vector2(...p));
      const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), Object.assign(std('#f7f5ef', 0.25), { side: THREE.DoubleSide }));
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0478, 0.0458, 0.009, 28, 1, true), std('#1f55a8', 0.3));
      rim.position.y = 0.041;
      const tea = new THREE.Mesh(new THREE.CircleGeometry(0.041, 24).rotateX(-Math.PI / 2), std('#a8761c', 0.1));
      tea.position.y = 0.038;
      o.add(cup, rim, tea);
      o.rotation.x = Math.PI / 2; // kaft ustida turadi
      o.position.set(0.004, 0.092, 0.024);
    } else if (name === 'eat') {
      const steel = std('#c9ccd2', 0.25, 0.9);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.004, 0.13, 8).translate(0, 0.045, 0), steel);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8).scale(1, 1.45, 0.35).translate(0, 0.128, 0), steel);
      o.add(rod, bowl);
      o.rotation.z = -Math.PI / 2; // bosh barmoq tomondan chiqadi
      o.position.set(0, 0.082, 0.024);
    }
    o.traverse((x) => (x.castShadow = !!x.isMesh));
    const holder = new THREE.Group();
    holder.quaternion.copy(hands.Right.basis);
    const s = V();
    hands.Right.bone.getWorldScale(s);
    holder.scale.setScalar(1 / s.x);
    holder.add(o);
    hands.Right.bone.add(holder);
    props[name] = holder;
    return holder;
  }

  function gesture(name) {
    if (!name) {
      if (g) g.end = true;
      return;
    }
    if (g?.name === name && !g.end) return;
    for (const p of Object.values(props)) p.visible = false;
    g = { name, t: 0, w: 0, dur: GESTURES[name] ?? 3, end: false };
    if (name !== 'wave') prop(name).visible = true;
  }

  const f = V(), r = V(), sh = V(), tgt = V(), mp = V(), v1 = V(), v2 = V();
  const mouthAt = (out) => (api.mouthLocal ? b('Head').localToWorld(out.copy(api.mouthLocal)) : pos('Head', out).addScaledVector(fwd(v1), 0.13));
  /** Pozalardan (o'tirish) keyin chaqiriladi */
  function applyGesture(dt) {
    face.open = 0;
    if (!g) return;
    g.t += dt;
    if (g.t > g.dur) g.end = true;
    g.w += ((g.end ? 0 : 1) - g.w) * Math.min(1, dt * 6);
    if (g.end && g.w < 0.02) {
      for (const p of Object.values(props)) p.visible = false;
      g = null;
      return;
    }
    model.updateMatrixWorld(true);
    fwd(f);
    right(r);
    pos('RightArm', sh);
    const w = g.w;
    if (g.name === 'wave') {
      const s = Math.sin(g.t * 9.5);
      tgt.copy(sh).addScaledVector(r, 0.2 + 0.05 * s).addScaledVector(UP, 0.22).addScaledVector(f, 0.17);
      reach('Right', tgt, v1.copy(r).multiplyScalar(0.8).addScaledVector(UP, -1), w);
      orientHand('Right', v1.copy(UP).addScaledVector(r, 0.42 * s), f, w);
      hands.Right.want = 0.05;
      face.smile = 0.75;
    } else if (g.name === 'phone') {
      tgt.copy(sh).addScaledVector(r, -0.09).addScaledVector(UP, -0.17).addScaledVector(f, 0.27);
      reach('Right', tgt, v1.copy(r).multiplyScalar(0.55).addScaledVector(UP, -1), w);
      orientHand('Right', v1.copy(UP).multiplyScalar(0.85).addScaledVector(f, 0.45).addScaledVector(r, -0.35), v2.copy(f).multiplyScalar(-1).addScaledVector(UP, 0.5), w);
      hands.Right.want = 0.34;
      spin('Neck', r, -0.16 * w);
      spin('Head', r, -0.26 * w);
    } else {
      const tea = g.name === 'tea';
      const T0 = tea ? 3 : 2.1; // bitta qultum / luqma davri
      const ph = (g.t % T0) / T0;
      const k = st(0.12, 0.42, ph) * (1 - st(tea ? 0.72 : 0.58, tea ? 0.98 : 0.86, ph)); // 0 pastda .. 1 og'izda
      mouthAt(mp);
      const low = v2.copy(sh).addScaledVector(r, -0.1).addScaledVector(UP, -0.3).addScaledVector(f, 0.33).clone();
      const tip = k * 0.75 * st(0.42, 0.62, ph);
      const fingers = tea ? v1.copy(r).multiplyScalar(-0.8).addScaledVector(f, -0.35 * k + 0.2).clone() : v1.copy(r).multiplyScalar(-0.35).addScaledVector(f, 0.75).addScaledVector(UP, 0.1).clone();
      const palm = tea ? v2.copy(UP).addScaledVector(f, -tip).clone() : v2.copy(r).multiplyScalar(-0.75).addScaledVector(UP, -0.75).clone();
      // buyumning og'izga tegadigan nuqtasi (kaft bazisida: X, Y, Z) → bilak qayerda bo'lishi kerak
      Y.copy(fingers).normalize();
      Z.copy(palm).addScaledVector(Y, -palm.dot(Y)).normalize();
      X.crossVectors(Y, Z);
      const S = b('RightHand').getWorldScale(D).x / b('Hips').getWorldScale(P).x;
      tgt.copy(mp).addScaledVector(f, tea ? 0.004 : 0.0);
      if (tea) tgt.addScaledVector(X, -0.004 * S).addScaledVector(Y, -0.092 * S).addScaledVector(Z, -0.074 * S).addScaledVector(f, 0.045);
      else tgt.addScaledVector(X, -0.128 * S).addScaledVector(Y, -0.082 * S).addScaledVector(Z, -0.024 * S);
      tgt.lerpVectors(low, tgt, k);
      reach('Right', tgt, v1.copy(r).multiplyScalar(0.75).addScaledVector(UP, -0.8).addScaledVector(f, -0.1), w);
      orientHand('Right', fingers, palm, w);
      hands.Right.want = tea ? 0.3 : 0.75;
      spin('Neck', r, -0.1 * w * (1 - k * 0.6));
      face.open = (tea ? 0.18 : 0.6) * st(0.75, 1, k) * w;
      face.smile = 0.15;
    }
  }

  /** Burilish va tezlanishda gavda: burilish tomonga engashadi, bosh oldin buriladi, ko'krak biroz kechikadi */
  let egY = 0, egT = 0, yawO = null, tezO = 0;
  function yurish(dt, speed) {
    const y = getYaw();
    if (yawO === null || dt <= 0) yawO = y;
    const d = Math.atan2(Math.sin(y - yawO), Math.cos(y - yawO));
    yawO = y;
    const k = 1 - Math.exp(-dt * 7);
    egY += (THREE.MathUtils.clamp(d / Math.max(dt, 0.004), -5, 5) * Math.min(1, speed / 1.6) - egY) * k;
    egT += (THREE.MathUtils.clamp((speed - tezO) / Math.max(dt, 0.004), -7, 7) - egT) * k * 0.6;
    tezO = speed;
    if (Math.abs(egY) < 0.01 && Math.abs(egT) < 0.05) return;
    fwd(X);
    const fx = X.clone();
    right(X);
    const rx = X.clone();
    spin('Spine', fx, -egY * 0.022);
    spin('Spine', rx, -egT * 0.011);
    spin('Spine2', UP, -egY * 0.02);
    spin('Neck', UP, egY * 0.05);
    spin('Head', UP, egY * 0.05);
    spin('Head', fx, egY * 0.016);
  }

  const api = { yurish, mouthTo, B, b, pos, fwd, right, spin, reach, orientHand, hands, face, update, gesture, applyGesture, mouthAt, meshes: () => [], thick: false, mouthLocal: null, cheekLocal: null, smileGain: 1, get gestureName() { return g && !g.end ? g.name : null; } };
  return api;
}

// ---------------------------------------------------------------- juftlik: ikkala tana birga hisoblanadi
const f1 = V(), r1 = V(), f2 = V(), r2 = V(), a1 = V(), a2 = V(), a3 = V();

/**
 * me, other — ikki personaj (character.alive). w: {hug, kiss, hold}. low: qo'llari pastda (bel) — yigit;
 * ikkinchisi yelkadan quchadi. Avval ikkalasining tanasi (lean), keyin qo'llari (arms) chaqiriladi.
 */
export function coupleLean(me, { hug = 0, kiss = 0, tall = false }) {
  if (me.thick && hug > 0.01) {
    // namuna 28: yuzma-yuz, bir-biriga qarab, jilmayib (qarash — coop.js setLook)
    me.fwd(f1);
    me.right(r1);
    // butun gavda to'piqdan bir-biriga qiyalaydi (oyoqlar joyida): qorin va ko'krak tegadi, boshlar esa ozgina orqada
    const q = 0.036 * hug;
    const hips = me.b('Hips');
    hips.getWorldPosition(a1).addScaledVector(f1, q * 0.95);
    hips.position.copy(hips.parent.worldToLocal(a1));
    hips.updateMatrixWorld(true);
    me.spin('Hips', r1, -q);
    me.spin('Spine2', r1, (tall ? 0.03 : 0.07) * hug);
    me.spin('Neck', r1, (tall ? -0.04 : 0.05) * hug);
    me.face.smile = 0.62;
    // boshlar bir-biriga mehr bilan engashadi
    me.spin('Neck', f1, (tall ? 0.05 : 0.09) * hug);
    me.spin('Head', f1, (tall ? 0.06 : 0.1) * hug);
    hug = 0;
  }
  const w = Math.max(hug, kiss);
  if (w < 0.01) return;
  me.fwd(f1);
  me.right(r1);
  // boshlar bir-birining chap yelkasi ustiga o'tadi (har kim o'z o'ngiga): yuzlar kesishmaydi
  me.spin('Spine', r1, -0.04 * w);
  me.spin('Spine1', f1, 0.07 * hug + 0.02 * kiss);
  me.spin('Neck', f1, 0.2 * hug + 0.04 * kiss);
  if (tall) me.spin('Neck', r1, -0.1 * hug);
  me.spin('Head', UP, (tall ? 0.45 : 0.25) * hug - (tall ? 0 : 0.35) * kiss);
  me.spin('Head', r1, (tall ? -0.12 : 0.02) * hug);
  me.face.smile = 0.5;
  me.face.closed = hug > 0.8 || (kiss > 0.8 && !tall) ? 1 : 0;
}

/** Bo'yi baland sherik ikkinchisining chap yonog'idan o'padi */
export function kissCheek(me, other, w) {
  if (w < 0.01 || !other?.cheekLocal) return;
  other.b('Head').localToWorld(a1.copy(other.cheekLocal));
  me.mouthTo(a1, w);
}

export function coupleArms(me, other, { hug = 0, kiss = 0, low = true }) {
  const w = Math.max(hug, kiss);
  if (w < 0.01 || !other) return;
  me.fwd(f1);
  me.right(r1);
  other.fwd(f2);
  other.right(r2);
  for (const s of ['Left', 'Right']) {
    const o = s === 'Left' ? -1 : 1; // mening o'ng tomonimga
    if (low) {
      // belidan: kaftlar orqasida
      if (other.thick) other.pos(s === 'Left' ? 'Spine' : 'Spine1', a1).addScaledVector(f2, -0.147).addScaledVector(r1, o * 0.125).addScaledVector(UP, s === 'Left' ? 0.0 : 0.05);
      else other.pos(s === 'Left' ? 'Spine1' : 'Spine2', a1).addScaledVector(f2, -0.125).addScaledVector(r1, o * 0.075);
      me.reach(s, a1, a2.copy(r1).multiplyScalar(o).addScaledVector(UP, -0.35), w);
      // kaft orqa bo'ylab yotadi: barmoqlar o'rtaga va ozgina tashqariga (kiyim ichiga kirmaydi)
      me.orientHand(s, a2.copy(r1).multiplyScalar(-o).addScaledVector(UP, 0.12).addScaledVector(f2, other.thick ? -0.22 : 0), a3.copy(f2).addScaledVector(r1, other.thick ? -o * 0.2 : 0), w);
    } else if (other.thick && hug >= kiss) {
      // o'ng qo'l uning yelkasi ustidan bo'yin ortiga, chap qo'l qo'ltiq ostidan kurak suyagiga
      if (s === 'Right') {
        other.pos('Neck', a1).addScaledVector(f2, -0.112).addScaledVector(r1, 0.112).addScaledVector(UP, 0.04);
        me.spin('RightShoulder', f1, -0.3 * w);
        me.reach(s, a1, a2.copy(r1).multiplyScalar(0.75).addScaledVector(UP, 0.5).addScaledVector(f1, 0.15), w);
        me.orientHand(s, a2.copy(r1).multiplyScalar(-1).addScaledVector(UP, -0.42).addScaledVector(f2, -0.3), a3.copy(f2).addScaledVector(UP, -0.5), w);
      } else {
        other.pos('Spine2', a1).addScaledVector(f2, -0.15).addScaledVector(r1, -0.105).addScaledVector(UP, -0.035);
        me.reach(s, a1, a2.copy(r1).multiplyScalar(-1).addScaledVector(UP, -0.75), w);
        me.orientHand(s, a2.copy(r1).addScaledVector(UP, 0.5).addScaledVector(f2, -0.1), a3.copy(f2).addScaledVector(r1, 0.12), w);
      }
      me.hands[s].want = 0.3;
      continue;
    } else {
      // yelka ustidan bo'yin orqasiga
      other.pos('Neck', a1).addScaledVector(f2, other.thick ? -0.115 : -0.085).addScaledVector(r1, o * (other.thick ? 0.095 : 0.075)).addScaledVector(UP, other.thick ? 0.05 : -0.015);
      me.reach(s, a1, a2.copy(r1).multiplyScalar(o * (other.thick ? 0.55 : 1)).addScaledVector(UP, other.thick ? 1.7 : 0.15), w); // tirsak baland: yeng sherikning yelkasi ustidan o'tadi
      me.orientHand(s, a2.copy(r1).multiplyScalar(-o).addScaledVector(UP, -0.25), a3.copy(f2).addScaledVector(UP, -0.3), w);
    }
    me.hands[s].want = 0.15;
  }
}

/** Qo'l ushlash: ikkala bilak bir nuqtada uchrashadi. meRight: men o'ng qo'lim bilan ushlayman */
export function holdHands(me, other, w, meRight) {
  if (w < 0.01 || !other) return;
  const ms = meRight ? 'Right' : 'Left';
  const os = meRight ? 'Left' : 'Right';
  me.fwd(f1);
  // uchrashuv nuqtasi: ikki yelka o'rtasi, tabiiy pastda
  me.pos(ms + 'Arm', a1);
  other.pos(os + 'Arm', a2);
  const reachable = a1.distanceTo(a2) < 1.05;
  if (!reachable) return;
  const y = Math.min(a1.y, a2.y) - 0.5;
  const mid = a1.clone().add(a2).multiplyScalar(0.5).setY(y).addScaledVector(f1, 0.05);
  for (const [c, s, from] of [[me, ms, a1.clone()], [other, os, a2.clone()]]) {
    const side = a3.copy(from).sub(mid).setY(0).normalize().clone(); // o'z tomonimga
    const wrist = mid.clone().addScaledVector(side, 0.034).addScaledVector(UP, 0.085);
    c.fwd(f2);
    c.reach(s, wrist, a2.copy(f2).multiplyScalar(-1).addScaledVector(side, 0.25), w);
    c.orientHand(s, a2.copy(UP).multiplyScalar(-1).addScaledVector(f2, 0.3).addScaledVector(side, -0.12), a3.copy(side).multiplyScalar(-1), w);
    c.hands[s].want = 0.55;
  }
}
