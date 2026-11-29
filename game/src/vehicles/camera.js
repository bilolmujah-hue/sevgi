import * as THREE from 'three';

// Mashina kameralari: 'chase' — orqadan kuzatuvchi (tezlikda biroz uzoqlashadi), 'hood' — haydovchi
// ko'zi (salon ichidan). Barmoq/sichqoncha bilan atrofga qarash mumkin, qo'yib yuborilganda
// asta oldinga qaytadi. Kamera devorga kirib ketmaydi (Rapier nuri).

const _f = new THREE.Vector3();
const _up = new THREE.Vector3();
const _d = new THREE.Vector3();
const _t = new THREE.Vector3();
const _p = new THREE.Vector3();

export function createCarCamera(camera, physics) {
  let mode = 'chase';
  let lookYaw = 0;
  let lookPitch = 0;
  let idle = 0;
  let sens = 1;
  const pos = new THREE.Vector3();
  let first = true;
  let dist = 6;
  let fov = 54;

  function update(dt, car, input, excludeCollider) {
    const s = car.spec;
    const q = car.pose.quaternion;
    const touch = input.usingTouch;
    const k = (touch ? 0.0065 : 0.005) * sens;
    if (input.look.dx || input.look.dy) {
      lookYaw -= input.look.dx * k;
      lookPitch = THREE.MathUtils.clamp(lookPitch + input.look.dy * k * 0.7, -0.5, 0.9);
      idle = 0;
    } else if (!input.lookActive) idle += dt;
    if (idle > 1.4) {
      lookYaw *= Math.exp(-dt * 2.5);
      lookPitch *= Math.exp(-dt * 2.5);
    }

    _f.set(0, 0, 1).applyQuaternion(q);
    const carYaw = Math.atan2(_f.x, _f.z);
    if (mode === 'hood') {
      const seat = s.seats[0];
      _p.set(seat.x, s.floor + seat.y + 0.78, seat.z + 0.05).applyQuaternion(q).add(car.pose.position);
      camera.position.copy(_p);
      const yaw = carYaw + lookYaw;
      const pitch = -0.06 + lookPitch * 0.6;
      _t.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).add(_p);
      camera.lookAt(_t);
      if (camera.fov !== 70) {
        camera.fov = 70; // salon ichidan kengroq
        camera.updateProjectionMatrix();
      }
      first = true;
      return;
    }
    // chase (GTA uslubida): tezlik oshganda orqaga uzoqlashadi, biroz pastlaydi va FOV kengayadi
    const speed = Math.abs(car.speed);
    const sk = Math.min(speed, 40) / 40;
    const want = s.len * 0.9 + 3.0 + sk * sk * 3.4 + sk * 0.8;
    const height = s.h * 0.75 + 1.1;
    const yaw = carYaw + Math.PI + lookYaw;
    const pitch = 0.22 - sk * 0.07 + lookPitch;
    const wantFov = (camera.aspect < 1 ? 64 : 54) + sk * 10;
    fov += (wantFov - fov) * Math.min(1, dt * 2);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    _t.copy(car.pose.position);
    _t.y += s.h * 0.7;
    _d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).normalize();
    const hit = physics.raycast(_t, _d, want + 0.5, excludeCollider);
    const allowed = hit === null ? want : Math.max(1.2, hit - 0.3);
    dist = allowed < dist ? allowed : dist + (allowed - dist) * Math.min(1, dt * 2.5);
    _p.copy(_t).addScaledVector(_d, dist);
    _p.y = Math.max(_p.y, car.pose.position.y + height * 0.55);
    if (first) {
      pos.copy(_p);
      first = false;
    } else pos.lerp(_p, 1 - Math.exp(-dt * 9));
    camera.position.copy(pos);
    _up.copy(_t).addScaledVector(_f, 2.5);
    camera.lookAt(_up);
  }

  return {
    update,
    toggle() {
      mode = mode === 'chase' ? 'hood' : 'chase';
      first = true;
      return mode;
    },
    reset() {
      first = true;
      lookYaw = lookPitch = 0;
    },
    setSensitivity: (v) => (sens = v),
    get mode() { return mode; },
  };
}
