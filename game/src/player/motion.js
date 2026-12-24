import * as THREE from 'three';

// Kliplarni tayyorlash (bir marta, model yaratilganda):
//  * hamma klip +Z ga qaraydi (yawOffset kerak emas);
//  * tayanch oyoq yerga tegib turadi (Hips balandligi treki) — oyoq havoda qolmaydi, yerga kirmaydi;
//  * klipning haqiqiy tezligi o'lchanadi (tayanch oyoqning orqaga siljishi) — oyoq sirpanmaydi;
//  * "Idle" — bo'shashgan tik turish (Soldier'niki jangovar bukilgan holat edi).

const V = () => new THREE.Vector3();
const key = (n) => n.replace(/^mixamorig[:_]?/, '');
export const FINGER = /Hand(Thumb|Index|Middle|Ring|Pinky)/;

export function boneMap(model) {
  const m = new Map();
  model.traverse((o) => o.isBone && !m.has(key(o.name)) && m.set(key(o.name), o));
  return m;
}

const _p = new THREE.Quaternion();
const _w = new THREE.Quaternion();
const _s = new THREE.Quaternion();
const _a = V();
const _b = V();
/** Suyakni dunyo fazosida buradi: q (dunyo) */
export function turn(bone, q) {
  bone.parent.getWorldQuaternion(_p);
  bone.getWorldQuaternion(_w).premultiply(q);
  bone.quaternion.copy(_p.invert().multiply(_w));
  bone.updateMatrixWorld(true);
}
/** bone → child yo'nalishini dir ga qaratadi (swing), w — og'irlik */
export function aim(bone, child, dir, w = 1) {
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  _s.setFromUnitVectors(_b.sub(_a).normalize(), dir);
  if (w < 1) _s.slerp(IDENT, 1 - w);
  turn(bone, _s);
}
const IDENT = new THREE.Quaternion();

/** Tabiiy turish: qo'llar yonda, tizza yumshoq, vazn sekin ko'chadi. 6 s, takrorlanadi */
export function makeIdleClip(model, B) {
  const saved = [...B.values()].map((b) => [b, b.quaternion.clone()]);
  const names = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap((s) => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot'].map((n) => s + n))].filter((n) => B.get(n));
  const N = 48;
  const D = 6;
  const times = Float32Array.from({ length: N + 1 }, (_, i) => (i / N) * D);
  const vals = Object.fromEntries(names.map((n) => [n, new Float32Array((N + 1) * 4)]));
  model.updateMatrixWorld(true);
  const foot0 = ['Left', 'Right'].map((s) => B.get(s + 'Foot').getWorldQuaternion(new THREE.Quaternion()));
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  const rot = (n, ax, a) => turn(B.get(n), q.setFromAxisAngle(ax, a));
  for (let i = 0; i <= N; i++) {
    for (const [b, r] of saved) b.quaternion.copy(r);
    model.updateMatrixWorld(true);
    const t = (i / N) * Math.PI * 2;
    const sway = Math.sin(t);
    rot('Hips', Z, 0.012 * sway + 0.02);
    rot('Spine', Z, -0.016 * sway - 0.03);
    rot('Spine1', X, -0.012);
    rot('Spine2', Z, -0.006 * sway + 0.012);
    rot('Neck', X, 0.02);
    rot('Head', Y, 0.05 * Math.sin(t + 0.8));
    rot('Head', X, 0.015 * Math.sin(2 * t));
    ['Left', 'Right'].forEach((s, k) => {
      const o = k ? -1 : 1; // tashqariga (+X chap)
      const free = k ? 1 : 0; // o'ng oyoq "dam oladi": oldinga va tashqariga
      aim(B.get(s + 'Shoulder'), B.get(s + 'Arm'), V().set(o * 0.95, 0.03 + 0.006 * Math.sin(2 * t), -0.14).normalize(), 0.5);
      aim(B.get(s + 'Arm'), B.get(s + 'ForeArm'), V().set(o * (0.135 + 0.008 * sway * o), -1, -0.05 + 0.012 * Math.sin(t + k)).normalize());
      aim(B.get(s + 'ForeArm'), B.get(s + 'Hand'), V().set(o * 0.02, -1, 0.24 + 0.015 * Math.sin(t + 1 + k)).normalize());
      const m = B.get(s + 'HandMiddle1');
      if (m) aim(B.get(s + 'Hand'), m, V().set(-o * 0.05, -1, 0.18).normalize());
      aim(B.get(s + 'UpLeg'), B.get(s + 'Leg'), V().set(o * (0.05 + free * 0.045) - 0.01 * sway, -1, 0.045 + free * 0.1).normalize());
      aim(B.get(s + 'Leg'), B.get(s + 'Foot'), V().set(o * (0.02 + free * 0.03) - 0.01 * sway, -1, -0.05 - free * 0.02).normalize());
      // panja yerga tekis, uchi biroz tashqariga
      const f = B.get(s + 'Foot');
      f.parent.getWorldQuaternion(_p);
      q.setFromAxisAngle(Y, o * (0.1 + free * 0.16)).multiply(foot0[k]);
      f.quaternion.copy(_p.invert().multiply(q));
      f.updateMatrixWorld(true);
    });
    for (const n of names) B.get(n).quaternion.toArray(vals[n], i * 4);
  }
  for (const [b, r] of saved) b.quaternion.copy(r);
  model.updateMatrixWorld(true);
  return new THREE.AnimationClip('Idle', D, names.map((n) => new THREE.QuaternionKeyframeTrack(`${B.get(n).name}.quaternion`, times, vals[n])));
}

const DROP = 0.2; // radian
/** Yelkalar pastga (MakeHuman tanasida ko'tarilib qoladi); qo'lning dunyo yo'nalishi o'zgarmaydi */
function lowerShoulders(clip, B) {
  const R = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  const n = new THREE.Quaternion();
  const a = new THREE.Quaternion();
  for (const [s, o] of [['Left', -1], ['Right', 1]]) {
    const sh = B.get(s + 'Shoulder');
    const ts = clip.tracks.find((t) => t.name === `${sh.name}.quaternion`);
    const ta = clip.tracks.find((t) => t.name === `${B.get(s + 'Arm').name}.quaternion`);
    if (!ts || !ta) continue;
    sh.parent.getWorldQuaternion(_p);
    R.setFromAxisAngle(V().set(0, 0, 1).applyQuaternion(_p.invert()), o * DROP);
    const at = ts.createInterpolant();
    for (let i = 0; i < ta.times.length; i++) {
      q.fromArray(at.evaluate(ta.times[i]));
      n.copy(R).multiply(q).invert().multiply(q);
      a.fromArray(ta.values, i * 4).premultiply(n).toArray(ta.values, i * 4);
    }
    for (let i = 0; i < ts.values.length; i += 4) q.fromArray(ts.values, i).premultiply(R).toArray(ts.values, i);
  }
}

/** Klipni +Z ga qaratadi, tayanch oyoqni yerga qo'yadi va tabiiy tezligini o'lchaydi (clip.speed, m/s) */
export function groundClip(clip, model, B, footRest) {
  clip.tracks = clip.tracks.filter((t) => !FINGER.test(t.name));
  lowerShoulders(clip, B);
  const hips = B.get('Hips');
  const ends = ['Left', 'Right'].map((s) => [B.get(s + 'Foot'), B.get(s + 'ToeBase')]);
  const saved = [...B.values()].map((b) => [b, b.quaternion.clone(), b.position.clone()]);
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  const n = Math.max(8, Math.round(clip.duration * 30));
  const l = V();
  const r = V();
  const p = V();
  let sx = 0;
  let sz = 0;
  const frames = [];
  for (let i = 0; i <= n; i++) {
    mixer.setTime(Math.min(clip.duration * 0.9999, (clip.duration * i) / n));
    model.updateMatrixWorld(true);
    B.get('LeftUpLeg').getWorldPosition(l);
    B.get('RightUpLeg').getWorldPosition(r);
    l.sub(r).setY(0).normalize(); // chap tomon; oldinga = chap × yuqori
    if (clip.name !== 'Dance' || i === 0) {
      sx += -l.z;
      sz += l.x;
    }
    frames.push(ends.map((f) => f.map((b) => b.getWorldPosition(new THREE.Vector3()))));
  }
  let yaw = Math.atan2(sx, sz);
  if (clip.name === 'Dance') yaw = Math.round(yaw / Math.PI) * Math.PI;
  const turnBack = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
  if (Math.abs(yaw) > 0.002) {
    hips.parent.getWorldQuaternion(_p);
    const local = _p.clone().invert().multiply(turnBack).multiply(_p);
    const tr = clip.tracks.find((t) => t.name === `${hips.name}.quaternion`);
    const q = new THREE.Quaternion();
    if (tr) for (let i = 0; i < tr.values.length; i += 4) q.fromArray(tr.values, i).premultiply(local).toArray(tr.values, i);
  }
  // panja balandligi: to'piq va barmoq uchi rest holatidagiga nisbatan
  const low = frames.map((f) => Math.min(...f.map((e, k) => Math.min(e[0].y - footRest[k][0], e[1].y - footRest[k][1]))));
  const floor = Math.min(...low);
  // yurishda tayanch oyoq doim yerda; yugurish va raqsda uchish fazasi saqlanadi
  const always = clip.name === 'Walk' || clip.name === 'Idle';
  let off = low.map((y) => (always ? -y : -floor));
  for (let k = 0; k < 2; k++) off = off.map((_, i) => (off[(i - 1 + n) % n] + 2 * off[i % n] + off[(i + 1) % n]) / 4);
  const s = V().setFromMatrixScale(hips.parent.matrixWorld).y;
  const up = V().set(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(_p).invert()).divideScalar(s);
  const times = Float32Array.from(frames, (_, i) => (clip.duration * i) / n);
  const pos = new Float32Array(times.length * 3);
  const h0 = hips.userData.rest ?? (hips.userData.rest = hips.position.clone());
  off.forEach((y, i) => p.copy(h0).addScaledVector(up, y).toArray(pos, i * 3));
  clip.tracks = clip.tracks.filter((t) => t.name !== `${hips.name}.position`);
  clip.tracks.push(new THREE.VectorKeyframeTrack(`${hips.name}.position`, times, pos));
  // tabiiy tezlik: yerdagi panjaning tanaga nisbatan orqaga tezligi (mediana)
  const v = [];
  const dt = clip.duration / n;
  for (let i = 1; i <= n; i++)
    for (let k = 0; k < 2; k++) {
      const hgt = frames[i][k][1].y - footRest[k][1] + off[i];
      const other = frames[i][1 - k][1].y - footRest[1 - k][1] + off[i];
      if (hgt < 0.035 && hgt <= other) v.push(Math.hypot(frames[i][k][1].x - frames[i - 1][k][1].x, frames[i][k][1].z - frames[i - 1][k][1].z) / dt);
    }
  v.sort((x, y) => x - y);
  clip.speed = v.length ? v[Math.floor(v.length / 2)] : 0;
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  for (const [b, q, ps] of saved) {
    b.quaternion.copy(q);
    b.position.copy(ps);
  }
  model.updateMatrixWorld(true);
  return clip;
}
