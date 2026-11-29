import * as THREE from 'three';

// Uchinchi shaxs kamerasi: o'yinchi ortidan, biroz yelka ustidan.
// Barmoq/sichqoncha bilan aylantiriladi, devorga kirib ketmaydi (Rapier nuri),
// o'yinchi yurganda va kamera tegilmasa, sekin orqaga qaytadi.

const TARGET_HEIGHT = 1.55;
const DIST_LANDSCAPE = 4.6;
const DIST_PORTRAIT = 5.6;
const SHOULDER = 0.45;
const PITCH_MIN = -0.35;
const PITCH_MAX = 1.1;
const SENS_TOUCH = 0.0065;
const SENS_MOUSE = 0.005;
const RECENTER_DELAY = 1.6; // soniya

export function createFollowCamera(camera, physics, excludeCollider) {
  let yaw = Math.PI; // o'yinchi +Z ga qaraydi, kamera orqasida
  let pitch = 0.16;
  let dist = DIST_LANDSCAPE;
  let idle = 0;
  let indoor = false; // xonalarda kamera yaqinroq
  let sens = 1;

  const target = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const look = new THREE.Vector3();
  const right = new THREE.Vector3();

  /** Kameraning yer tekisligidagi "oldinga" burchagi (o'yinchi harakati uchun) */
  const forwardYaw = () => yaw + Math.PI;

  // Tik ekranda (telefon, Telegram) gorizontal ko'rish tor: FOV va masofani kattalashtiramiz
  let portrait = null;
  function adaptToAspect() {
    const p = camera.aspect < 1;
    if (p === portrait) return;
    portrait = p;
    camera.fov = p ? 68 : 55;
    camera.updateProjectionMatrix();
  }

  function update(dt, player, input) {
    adaptToAspect();
    const DISTANCE = (portrait ? DIST_PORTRAIT : DIST_LANDSCAPE) * (indoor ? 0.55 : 1);
    const s = (input.usingTouch ? SENS_TOUCH : SENS_MOUSE) * sens;
    if (input.look.dx || input.look.dy) {
      yaw -= input.look.dx * s;
      pitch = THREE.MathUtils.clamp(pitch + input.look.dy * s * 0.8, PITCH_MIN, PITCH_MAX);
      idle = 0;
    } else if (!input.lookActive) {
      idle += dt;
    }

    // Yurganda va kamera tegilmaganda: asta o'yinchi orqasiga qaytadi
    if (idle > RECENTER_DELAY && player.moving) {
      const behind = player.yaw + Math.PI;
      let d = behind - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * Math.min(1, dt * 1.2 * Math.min(1, player.speed / 3));
      pitch += (0.16 - pitch) * Math.min(1, dt * 0.8);
    }

    target.copy(player.position);
    target.y += TARGET_HEIGHT;
    right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    target.addScaledVector(right, -SHOULDER);

    dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

    // Devor to'sib qo'ysa, kamera yaqinlashadi (darhol), keyin sekin qaytadi
    const hit = physics.raycast(target, dir, DISTANCE + 0.3, excludeCollider);
    const allowed = hit === null ? DISTANCE : Math.max(0.6, hit - 0.3);
    dist = allowed < dist ? allowed : dist + (allowed - dist) * Math.min(1, dt * 3);

    desired.copy(target).addScaledVector(dir, dist);
    desired.y = Math.max(desired.y, player.position.y + 0.3);
    camera.position.copy(desired);
    look.copy(target).addScaledVector(dir, -1);
    camera.lookAt(look);
  }

  /** Kamerani o'yinchi orqasiga o'rnatish (spawn, teleport) */
  function setBehind(playerYaw, newPitch) {
    yaw = playerYaw + Math.PI;
    if (newPitch !== undefined) pitch = THREE.MathUtils.clamp(newPitch, PITCH_MIN, PITCH_MAX);
    idle = 0;
  }

  return {
    update,
    forwardYaw,
    setBehind,
    setIndoor: (v) => (indoor = v),
    setSensitivity: (v) => (sens = v),
  };
}
