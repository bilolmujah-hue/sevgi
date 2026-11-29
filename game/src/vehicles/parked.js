import * as THREE from 'three';
import { SPECS, PARKED_MIX, pickWeighted, pickColor } from './specs.js';
import { createRng } from '../world/city/rng.js';
import { WRAP } from '../world/traffic/lanes.js';
import { GROUP, groups } from '../core/physics.js';

// Yo'l chetida turgan mashinalar: ichki ko'chalarning o'ng chekka tasmasida (lanes.parking).
// Joylar seed bilan bir xil (ikkala o'yinchida ham), har biriga statik to'siq. Faqat kameraga
// yaqinlari chiziladi. Istalganiga o'tirib haydab ketish mumkin (vehicles/index.js).

const VIEW_R = 150;
const INTERSECTION_CLEAR = 16; // chorraha chetidan shuncha masofagacha mashina qo'yilmaydi

export function createParked({ physics, renderer, lanes, density = 1 }) {
  const rng = createRng(9091);
  const { RAPIER, world } = physics;
  const spots = [];
  const YAW = { x1: Math.PI / 2, 'x-1': -Math.PI / 2, z1: 0, 'z-1': Math.PI };
  for (const lane of lanes.filter((l) => l.parking)) {
    let s = -WRAP + rng.range(5, 20);
    while (s < WRAP - 10) {
      const model = pickWeighted(PARKED_MIX, rng.next());
      const spec = SPECS[model];
      const sc = s + spec.len / 2;
      // chorrahalarga yaqin emas
      const nearCross = lane.stops.some((st) => Math.abs(sc - st.cross) < INTERSECTION_CLEAR + spec.len / 2 + 7);
      if (!nearCross && rng.next() < 0.55 * density) {
        const x = lane.axis === 'x' ? sc : lane.c;
        const z = lane.axis === 'x' ? lane.c : sc;
        const yaw = YAW[lane.axis + lane.dir] + rng.range(-0.03, 0.03);
        spots.push({ model, color: pickColor(model, rng.next()), x, z, yaw, h: null, collider: null, taken: false });
      }
      s += spec.len + rng.range(1.4, 9);
    }
  }

  const staticBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  for (const sp of spots) {
    const s = SPECS[sp.model];
    q.setFromAxisAngle(UP, sp.yaw);
    sp.quaternion = q.clone();
    sp.position = new THREE.Vector3(sp.x, 0, sp.z);
    const off = new THREE.Vector3(0, s.clear + (s.h - s.clear) / 2, 0);
    sp.collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(s.w / 2, (s.h - s.clear) / 2, s.len / 2)
        .setTranslation(sp.x + off.x, off.y, sp.z + off.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setCollisionGroups(groups(GROUP.VEHICLE, GROUP.PLAYER | GROUP.VEHICLE)),
      staticBody,
    );
  }

  /** Kameraga yaqinlar ko'rinadi (render handle faqat kerak bo'lganda yaratiladi) */
  let timer = 0;
  function update(dt, cam) {
    if ((timer -= dt) > 0) return;
    timer = 0.4;
    for (const sp of spots) {
      if (sp.taken) continue;
      const near = Math.abs(sp.x - cam.x) < VIEW_R && Math.abs(sp.z - cam.z) < VIEW_R;
      if (near && !sp.h) {
        sp.h = renderer.add(sp.model, sp.color);
        sp.h.position.copy(sp.position);
        sp.h.quaternion.copy(sp.quaternion);
        sp.h.headlights = false;
      } else if (!near && sp.h) {
        renderer.remove(sp.h);
        sp.h = null;
      }
    }
  }

  function nearest(p, maxD = 3) {
    let best = null;
    let bd = maxD;
    for (const sp of spots) {
      if (sp.taken || !sp.h) continue;
      const d = Math.hypot(sp.x - p.x, sp.z - p.z) - SPECS[sp.model].len / 2;
      if (d < bd) {
        bd = d;
        best = sp;
      }
    }
    return best;
  }

  /** O'yinchi o'tirdi: to'siq olib tashlanadi, handle o'yinchi mashinasiga o'tadi */
  function take(sp) {
    sp.taken = true;
    world.removeCollider(sp.collider, false);
    const h = sp.h || renderer.add(sp.model, sp.color);
    sp.h = null;
    h.headlights = null;
    return h;
  }

  return { spots, update, nearest, take };
}
