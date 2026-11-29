import * as THREE from 'three';
import { GROUP, groups } from '../core/physics.js';

// Haydaladigan mashina: Rapier DynamicRayCastVehicleController (arkada uslubidagi fizika).
//  * 4 g'ildirak raycast osma (bordyurga chiqadi, chuqurda tebranadi)
//  * old g'ildirak buriladi (tezlikka qarab burilish burchagi kamayadi)
//  * qo'l tormozi: orqa g'ildirak qulflanadi va yon ishqalanish kamayadi → drift
//  * massa markazi past: to'ntarilib ketmaydi
// Mashina fazosi: +Z oldinga, nol nuqta — yer sathida, g'ildiraklar orasida.

const SUSP_REST = 0.18;
const SUSP_TRAVEL = 0.14;
const STIFF = 30;
// Og'irlik ostida osma g'/(4·k) ga siqiladi: ulanish nuqtasini shuncha pasaytiramiz, kuzov modeldagi balandlikda tursin
const SAG = 9.81 / (4 * STIFF);

export function createDrivable(physics, spec, { position, quaternion }) {
  const { RAPIER, world } = physics;
  const s = spec;
  const bodyH = s.h - s.clear;
  // Massa markazi pastda (g'ildirak o'qlari balandligida): mashina barqaror
  const inertia = {
    x: (s.mass / 12) * (bodyH * bodyH + s.len * s.len),
    y: (s.mass / 12) * (s.w * s.w + s.len * s.len),
    z: (s.mass / 12) * (s.w * s.w + bodyH * bodyH),
  };
  const desc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(position.x, position.y + 0.05, position.z)
    .setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w })
    .setAdditionalMassProperties(s.mass, { x: 0, y: s.r * 0.9, z: 0 }, inertia, { x: 0, y: 0, z: 0, w: 1 })
    .setLinearDamping(0.05)
    .setAngularDamping(0.6)
    .setCanSleep(true)
    .setCcdEnabled(true);
  const body = world.createRigidBody(desc);
  const collider = world.createCollider(
    RAPIER.ColliderDesc.cuboid(s.w / 2 - 0.02, bodyH / 2 - 0.05, s.len / 2)
      .setTranslation(0, s.clear + bodyH / 2, 0)
      .setDensity(0)
      .setFriction(0.3)
      .setRestitution(0.05)
      .setCollisionGroups(groups(GROUP.VEHICLE, GROUP.STATIC | GROUP.VEHICLE | GROUP.PLAYER)),
    body,
  );

  const vc = world.createVehicleController(body);
  vc.indexUpAxis = 1;
  vc.setIndexForwardAxis = 2;
  // g'ildiraklar: [old chap (+X), old o'ng, orqa chap, orqa o'ng]
  const wheels = [];
  for (const zc of s.wheelZ) {
    for (const sx of [1, -1]) {
      const i = wheels.length;
      vc.addWheel({ x: (sx * s.track) / 2, y: s.r + SUSP_REST - SAG, z: zc }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, SUSP_REST, s.r);
      vc.setWheelSuspensionStiffness(i, STIFF);
      vc.setWheelSuspensionCompression(i, 2.6);
      vc.setWheelSuspensionRelaxation(i, 3.4);
      vc.setWheelMaxSuspensionTravel(i, SUSP_TRAVEL);
      vc.setWheelMaxSuspensionForce(i, s.mass * 40);
      vc.setWheelFrictionSlip(i, 2.4);
      vc.setWheelSideFrictionStiffness(i, 1.0);
      wheels.push({ front: zc > 0 });
    }
  }
  const drivenIdx = wheels.map((w, i) => ((s.drive === 'F') === w.front ? i : -1)).filter((i) => i >= 0);

  // Interpolyatsiya
  const prevP = new THREE.Vector3().copy(body.translation());
  const currP = prevP.clone();
  const prevQ = new THREE.Quaternion().copy(body.rotation());
  const currQ = prevQ.clone();
  const pose = { position: currP.clone(), quaternion: currQ.clone() };

  const controls = { throttle: 0, steer: 0, handbrake: false };
  let steer = 0;
  let speed = 0; // m/s (+ oldinga)
  let slip = 0; // drift darajasi (0..1): tutun va ovoz uchun
  const filter = groups(GROUP.VEHICLE, GROUP.STATIC);
  const _fwd = new THREE.Vector3();
  const _vel = new THREE.Vector3();

  function fixedUpdate(dt) {
    prevP.copy(currP);
    prevQ.copy(currQ);
    const v = vc.currentVehicleSpeed();
    speed = v;
    const t = controls.throttle;
    const absV = Math.abs(v);
    // Burilish: past tezlikda 0.6 rad, 30 m/s da ~0.17 rad
    const maxSteer = 0.6 / (1 + absV * 0.085);
    const want = controls.steer * maxSteer;
    steer += (want - steer) * Math.min(1, dt * 8);
    vc.setWheelSteering(0, steer);
    vc.setWheelSteering(1, steer);

    // Gaz / tormoz / orqaga
    let engine = 0;
    let brake = 0;
    if (t > 0.05) {
      if (v < -0.8) brake = 1.6 * s.mass / 100 * t; // orqaga ketyapti: avval tormoz
      else engine = absV < s.vmax ? s.power * t * (1 - Math.max(0, v) / (s.vmax * 1.15)) : 0;
    } else if (t < -0.05) {
      if (v > 0.8) brake = 1.6 * s.mass / 100 * -t;
      else engine = v > -7 ? s.power * 0.6 * t : 0; // orqaga sekin
    } else {
      brake = 0.04 * s.mass / 100; // dvigatel tormozi / dumalash ishqalanishi
    }
    for (let i = 0; i < 4; i++) {
      vc.setWheelEngineForce(i, drivenIdx.includes(i) ? engine : 0);
      vc.setWheelBrake(i, brake);
    }
    // Qo'l tormozi: orqa g'ildiraklar qulf + yon ushlash kamayadi (drift)
    const hb = controls.handbrake;
    for (const i of [2, 3]) {
      if (hb) vc.setWheelBrake(i, 1.4 * s.mass / 100);
      vc.setWheelSideFrictionStiffness(i, hb ? 0.22 : 1.0);
      vc.setWheelFrictionSlip(i, hb ? 1.1 : 2.4);
    }
    if (Math.abs(t) > 0.05 || Math.abs(controls.steer) > 0.05 || hb) body.wakeUp();
    vc.updateVehicle(dt, undefined, filter, (c) => c.handle !== collider.handle);

    // Drift darajasi: yon tezlik
    const lv = body.linvel();
    _vel.set(lv.x, 0, lv.z);
    _fwd.set(0, 0, 1).applyQuaternion(currQ);
    _fwd.y = 0;
    _fwd.normalize();
    const side = Math.abs(_vel.x * _fwd.z - _vel.z * _fwd.x);
    slip = THREE.MathUtils.clamp((side - 2) / 6, 0, 1) * (absV > 4 ? 1 : 0);

    const tr = body.translation();
    currP.set(tr.x, tr.y, tr.z);
    const r = body.rotation();
    currQ.set(r.x, r.y, r.z, r.w);
  }

  function interpolate(alpha) {
    pose.position.lerpVectors(prevP, currP, alpha);
    pose.quaternion.slerpQuaternions(prevQ, currQ, alpha);
  }

  /** Render holatiga: g'ildirak aylanishi, burilish, osma */
  function wheelState(h) {
    h.steer = steer;
    h.spin = vc.wheelRotation(0) ?? h.spin;
    for (let i = 0; i < 4; i++) {
      const len = vc.wheelSuspensionLength(i);
      h.susp[i] = len == null ? 0 : SUSP_REST - SAG - len;
    }
  }

  /** To'ntarilib qolsa yoki tiqilsa: g'ildirakka qo'yish */
  function reset() {
    const yaw = yawOf(currQ);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    body.setTranslation({ x: currP.x, y: Math.max(currP.y, 0) + 0.6, z: currP.z }, true);
    body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    currQ.copy(q);
    prevQ.copy(q);
  }

  function dispose() {
    world.removeVehicleController(vc);
    world.removeRigidBody(body);
  }

  const up = new THREE.Vector3();
  return {
    body,
    collider,
    controls,
    pose,
    fixedUpdate,
    interpolate,
    wheelState,
    reset,
    dispose,
    get speed() { return speed; },
    get slip() { return slip; },
    get yaw() { return yawOf(pose.quaternion); },
    /** Mashina ag'darilganmi (tom tepaga qaramayapti) */
    get flipped() { return up.set(0, 1, 0).applyQuaternion(currQ).y < 0.3; },
  };
}

export function yawOf(q) {
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  return Math.atan2(f.x, f.z);
}
