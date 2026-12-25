import * as THREE from 'three';
import { GROUP, groups } from '../core/physics.js';

// O'yinchi harakati: Rapier KinematicCharacterController (kapsula).
// Kamera yo'nalishiga nisbatan yuradi, zinapoyaga chiqadi, yerga yopishadi, sakraydi.

const RADIUS = 0.32;
const HALF_HEIGHT = 0.56; // kapsula silindr qismining yarmi: umumiy bo'y ~1.76 m
export const FOOT_OFFSET = HALF_HEIGHT + RADIUS; // markazdan oyoqqacha

const SPEED = { walk: 1.7, run: 5.0 };
const ACCEL = 12; // tezlikka yetish keskinligi
const JUMP_SPEED = 4.6;
const GRAVITY = 9.81 * 1.6; // arkada uslubi: tezroq tushadi
const TURN_SPEED = 12;
const STEP_PROBE = 0.03; // m, autostep uchun minimal sinov siljishi

export function createPlayerController(physics, spawn = { x: 0, y: 0, z: 0 }) {
  const { RAPIER, world } = physics;

  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + FOOT_OFFSET + 0.05, spawn.z),
  );
  const collider = world.createCollider(
    RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS).setCollisionGroups(groups(GROUP.PLAYER, GROUP.STATIC | GROUP.VEHICLE | GROUP.NPC)),
    body,
  );

  const kcc = world.createCharacterController(0.02);
  kcc.setUp({ x: 0, y: 1, z: 0 });
  kcc.enableAutostep(0.35, 0.2, false); // trotuar bordyuri, zinapoya
  kcc.enableSnapToGround(0.3);
  kcc.setMaxSlopeClimbAngle((45 * Math.PI) / 180);
  kcc.setMinSlopeSlideAngle((50 * Math.PI) / 180);
  kcc.setSlideEnabled(true);

  const vel = new THREE.Vector3(); // gorizontal tezlik
  let vy = 0;
  let grounded = false;
  let yaw = 0;
  let wantJump = false;
  let blocked = false;

  // Interpolyatsiya uchun: oldingi va hozirgi fizika pozitsiyasi
  const prev = new THREE.Vector3().copy(body.translation());
  const curr = prev.clone();
  const tmp = new THREE.Vector3();

  const state = {
    position: new THREE.Vector3(), // oyoq nuqtasi (vizual, interpolyatsiyalangan)
    yaw: 0,
    speed: 0, // gorizontal m/s
    grounded: true,
    moving: false,
    running: false,
    airborne: 0, // havoda qancha vaqt
  };

  let input = { move: { x: 0, y: 0 }, run: false };
  let camYaw = 0;

  /** Har kadrda: kiritish va kamera burchagini beradi */
  function setInput(inp, cameraYaw) {
    input = inp;
    camYaw = cameraYaw;
    if (inp.jump) wantJump = true;
  }

  let enabled = true;

  /** Qat'iy qadam (60 Hz) */
  function fixedUpdate(dt) {
    if (!enabled) return; // mashinada yoki boshqa joyda (pozitsiyani tashqi tizim boshqaradi)
    prev.copy(curr);

    // Kamera yo'nalishiga nisbatan istalgan yo'nalish
    const mx = input.move.x;
    const my = input.move.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    const fwdX = Math.sin(camYaw);
    const fwdZ = Math.cos(camYaw);
    // o'ng vektor = (-fwdZ, fwdX) ni teskari: ekranda o'ngga = kameradan qaraganda o'ng
    const dirX = fwdX * my - fwdZ * mx;
    const dirZ = fwdZ * my + fwdX * mx;
    const running = input.run && mag > 0.2;
    const target = mag > 0.12 ? (running ? SPEED.run : SPEED.walk * Math.max(0.55, mag / 0.85)) : 0;

    tmp.set(dirX, 0, dirZ);
    if (tmp.lengthSq() > 1e-6) tmp.normalize();
    tmp.multiplyScalar(target);
    const k = 1 - Math.exp(-ACCEL * dt * (grounded ? 1 : 0.25));
    vel.lerp(tmp, k);

    if (target > 0) {
      const want = Math.atan2(dirX, dirZ);
      let d = want - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * Math.min(1, TURN_SPEED * dt);
    }

    if (grounded) {
      vy = -1; // yerga bosib turish
      if (wantJump) {
        vy = JUMP_SPEED;
        grounded = false;
      }
    } else {
      vy -= GRAVITY * dt;
    }
    wantJump = false;

    const desired = { x: vel.x * dt, y: vy * dt, z: vel.z * dt };
    // Rapier autostep qadamdagi gorizontal siljish ~0.02 m dan kichik bo'lsa ishlamaydi
    // (sekin yurganda bordyurga chiqolmay qolardi, sinab ko'rildi). To'siqqa urilgan bo'lsak,
    // kamida STEP_PROBE siljish so'raymiz: pog'ona bo'lsa chiqadi, devor bo'lsa baribir to'xtaydi.
    const h = Math.hypot(desired.x, desired.z);
    if (blocked && grounded && target > 0 && h > 1e-5 && h < STEP_PROBE) {
      desired.x *= STEP_PROBE / h;
      desired.z *= STEP_PROBE / h;
    }
    kcc.computeColliderMovement(collider, desired);
    const m = kcc.computedMovement();
    // mashina yoki piyoda bilan ustma-ust tushib qolsa, bir kadrda uloqtirmaydi: asta suradi
    const uz = Math.hypot(m.x, m.z), chek = Math.hypot(desired.x, desired.z) + 0.12;
    if (uz > chek) { m.x *= chek / uz; m.z *= chek / uz; }
    const hWanted = Math.hypot(desired.x, desired.z);
    blocked = hWanted > 1e-5 && Math.hypot(m.x, m.z) < 0.5 * hWanted;
    const t = body.translation();
    body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    curr.set(t.x + m.x, t.y + m.y, t.z + m.z);

    const wasGrounded = grounded;
    grounded = kcc.computedGrounded();
    if (grounded && vy < 0) vy = -1;
    if (!wasGrounded && grounded) state.airborne = 0;

    // Animatsiya uchun haqiqiy tezlik (devorga tiralganda ~0)
    state.speed = dt > 0 ? Math.hypot(m.x, m.z) / dt : 0;
    state.moving = state.speed > 0.15;
    state.running = running && state.speed > SPEED.walk + 0.5;
    state.grounded = grounded;
    if (!grounded) state.airborne += dt;
  }

  /** Render oldidan: fizika qadamlari orasida silliq pozitsiya */
  function interpolate(alpha) {
    state.position.lerpVectors(prev, curr, alpha);
    state.position.y -= FOOT_OFFSET;
    state.yaw = yaw;
  }

  /** O'yinchini boshqa joyga ko'chirish (teleport) */
  function teleport(p) {
    body.setTranslation({ x: p.x, y: p.y + FOOT_OFFSET + 0.05, z: p.z }, true);
    curr.copy(body.translation());
    prev.copy(curr);
    vel.set(0, 0, 0);
    vy = 0;
  }

  physics.onFixed(fixedUpdate);
  interpolate(1);

  function setYaw(y) {
    yaw = y;
    state.yaw = y;
  }

  /** O'chirilganda: to'qnashmaydi, harakatlanmaydi (mashinada o'tirganda) */
  function setEnabled(v) {
    if (enabled === v) return;
    enabled = v;
    collider.setEnabled(v);
    vel.set(0, 0, 0);
    vy = 0;
    state.speed = 0;
    state.moving = false;
  }

  // Kabina ichida X/Z saqlanadi. Kabina balandligi vaqt bo'yicha uzluksiz.
  function ride(y) {
    curr.y = y + FOOT_OFFSET + .022;
    prev.copy(curr);
    body.setTranslation(curr, true);
    body.setNextKinematicTranslation(curr);
    interpolate(1);
  }
  return { ride, state, collider, setInput, interpolate, teleport, setYaw, setEnabled, get enabled() { return enabled; } };
}
