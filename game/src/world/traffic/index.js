import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { buildLanes, signal, WRAP } from './lanes.js';
import { SPECS, TRAFFIC_MIX, pickWeighted, pickColor } from '../../vehicles/specs.js';
import { createRng } from '../city/rng.js';
import { LINES, roadWidthZ, roadWidthX, CURB_H } from '../city/layout.js';
import { GROUP, groups } from '../../core/physics.js';

// Yo'l harakati: tasmalar bo'ylab mashinalar, svetoforlar, ergashib yurish, to'siq (o'yinchi,
// o'yinchi mashinasi, sherik) oldida tormoz. Avtobuslar bulvarning chekka tasmasida yuradi va
// bekatlarda to'xtaydi. Ko'rinish: vehicles/render.js (umumiy BatchedMesh).

const ACCEL = 2.6; // m/s²
const BRAKE = 7.5;
const MIN_GAP = 2.2; // to'xtaganda oldingi mashinagacha (m)
const HEADWAY = 1.1; // s
const BUS_DWELL = 7; // bekatda turish (s)

export function createTraffic(scene, { physics, quality, renderer, getObstacles, camera }) {
  const rng = createRng(4242);
  const lanes = buildLanes();
  const driveLanes = lanes.filter((l) => !l.parking);
  const busLanes = lanes.filter((l) => l.bus);
  const count = quality.cars;
  const busCount = quality.cars >= 40 ? 4 : quality.cars >= 20 ? 3 : 2;

  // ---------------------------------------------------------------- mashinalarni joylash
  const cars = [];
  const { RAPIER, world } = physics;
  function addCar(lane, model, s) {
    const spec = SPECS[model];
    const car = {
      lane,
      model,
      spec,
      len: spec.len,
      s,
      v: 0,
      vmax: Math.min(spec.vmax, lane.speed * rng.range(0.85, 1.08)),
      braking: false,
      h: renderer.add(model, pickColor(model, rng.next())),
      body: null,
      isBus: model === 'bus',
      dwell: 0,
      served: null, // oxirgi to'xtagan bekat
    };
    car.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0));
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(spec.w / 2, (spec.h - spec.clear) / 2, car.len / 2)
        .setTranslation(0, spec.clear + (spec.h - spec.clear) / 2, 0)
        .setCollisionGroups(groups(GROUP.VEHICLE, GROUP.PLAYER | GROUP.VEHICLE)),
      car.body,
    );
    lane.cars.push(car);
    cars.push(car);
    return car;
  }
  const laneWeights = driveLanes.map((l) => (l.line === 0 && l.axis === 'x' ? 2.2 : 1));
  const wsum = laneWeights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < count; i++) {
    let r = rng.next() * wsum;
    let li = 0;
    while (r > laneWeights[li]) r -= laneWeights[li++];
    const lane = driveLanes[li];
    let s = rng.range(-WRAP, WRAP);
    if (lane.cars.some((o) => Math.abs(o.s - s) < 10)) s = ((s + WRAP + 23) % (2 * WRAP)) - WRAP;
    addCar(lane, pickWeighted(TRAFFIC_MIX, rng.next()), s);
  }
  for (let i = 0; i < busCount; i++) {
    const lane = busLanes[i % busLanes.length];
    const perLane = Math.ceil(busCount / busLanes.length);
    addCar(lane, 'bus', -WRAP + (Math.floor(i / busLanes.length) + 0.5) * ((2 * WRAP) / perLane));
  }

  // ---------------------------------------------------------------- svetoforlar
  const lights = buildTrafficLights(scene, physics);

  // ---------------------------------------------------------------- yangilash
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const YAW = { x1: Math.PI / 2, 'x-1': -Math.PI / 2, z1: 0, 'z-1': Math.PI };
  let time = 0;

  function carWorld(car, out) {
    return car.lane.axis === 'x' ? out.set(car.s, 0, car.lane.c) : out.set(car.lane.c, 0, car.s);
  }

  // "Harakat pufagi": uzoqlashgan mashina o'yinchi yaqinidagi tasmaga, kamera ko'rmaydigan joyga ko'chadi
  const BUBBLE = 150;
  const camDir = new THREE.Vector3();
  const visible = (x, z) => {
    if (!camera) return false;
    camera.getWorldDirection(camDir);
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 125) return false; // tuman ichida
    return (dx * camDir.x + dz * camDir.z) / d > 0.25;
  };
  let relocateTimer = 0;
  function relocateFar(player) {
    for (const car of cars) {
      carWorld(car, pos);
      if (Math.abs(pos.x - player.x) < BUBBLE && Math.abs(pos.z - player.z) < BUBBLE) continue;
      const pool = car.isBus ? busLanes : driveLanes;
      const near = pool.filter((l) => Math.abs(l.c - (l.axis === 'x' ? player.z : player.x)) < 130);
      if (!near.length) continue;
      const lane = near[Math.floor(rng.next() * near.length)];
      const ps = lane.axis === 'x' ? player.x : player.z;
      const sNew = ps + (rng.next() < 0.5 ? -1 : 1) * rng.range(35, 140);
      if (Math.abs(sNew) > WRAP - 5) continue;
      if (lane.axis === 'x' ? visible(sNew, lane.c) : visible(lane.c, sNew)) continue;
      if (lane.cars.some((o) => Math.abs(o.s - sNew) < 12)) continue;
      const old = car.lane.cars;
      old.splice(old.indexOf(car), 1);
      car.lane = lane;
      car.s = sNew;
      car.v = lane.speed * 0.6;
      car.vmax = Math.min(car.spec.vmax, lane.speed * rng.range(0.85, 1.08));
      car.served = null;
      lane.cars.push(car);
    }
  }

  function update(dt) {
    time += dt;
    const obstacles = getObstacles();
    const player = obstacles[0];
    if (player && (relocateTimer -= dt) <= 0) {
      relocateTimer = 0.25;
      relocateFar(player);
    }

    for (const lane of driveLanes) {
      const list = lane.cars;
      list.sort((a, b) => (a.s - b.s) * lane.dir);
      for (let i = 0; i < list.length; i++) {
        const car = list[i];
        const front = car.s + (lane.dir * car.len) / 2;
        // 1) oldingi mashina (halqa: oxirgisining oldida birinchisi)
        let gap = Infinity;
        const leader = list[i + 1] || (list.length > 1 ? list[0] : null);
        if (leader) {
          let d = (leader.s - car.s) * lane.dir;
          if (d <= 0) d += WRAP * 2;
          gap = d - (car.len + leader.len) / 2;
        }
        // 2) svetofor: eng yaqin oldindagi to'xtash chizig'i
        for (const st of lane.stops) {
          const d = (st.at - front) * lane.dir;
          if (d < -0.5 || d > 60) continue;
          const [ix, iz] = st.intersection.split(',').map(Number);
          const sig = signal(ix, iz, lane.axis, time);
          // sariqda: to'xtashga ulgurmasa o'tib ketadi
          const canStop = car.v * car.v < 2 * BRAKE * 0.6 * Math.max(0, d);
          if (sig === 'R' || (sig === 'Y' && canStop)) gap = Math.min(gap, d + 0.3);
          break;
        }
        // 3) avtobus bekati
        if (car.isBus) {
          if (car.dwell > 0) {
            car.dwell -= dt;
            gap = 0;
          } else {
            for (const bx of lane.busStops) {
              const d = (bx - front) * lane.dir;
              if (d < -1 || d > 45) continue;
              if (car.served === bx) break;
              gap = Math.min(gap, d + MIN_GAP + 0.2);
              if (d < 0.8 && car.v < 0.3) {
                car.dwell = BUS_DWELL;
                car.served = bx;
              }
              break;
            }
          }
        }
        // 4) to'siqlar yo'lda (o'yinchi, o'yinchi mashinasi, sherik)
        for (const ob of obstacles) {
          const pc = lane.axis === 'x' ? ob.z : ob.x;
          const ps = lane.axis === 'x' ? ob.x : ob.z;
          if (Math.abs(pc - lane.c) < 1.3 + (ob.r || 0.4)) {
            const d = (ps - front) * lane.dir - (ob.r || 0.4);
            if (d > -1.5 && d < 22) gap = Math.min(gap, Math.max(0, d - 1.0));
          }
        }

        // Kerakli tezlik: oldindagi bo'shliqqa qarab (xavfsiz masofa + reaksiya vaqti)
        const safe = Math.max(0, gap - MIN_GAP);
        const vSafe = Math.sqrt(2 * BRAKE * 0.55 * safe) * Math.min(1, safe / (car.v * HEADWAY + 0.01) + 0.2);
        const target = Math.min(car.vmax, vSafe);
        const prevV = car.v;
        car.v = target > car.v ? Math.min(target, car.v + ACCEL * dt) : Math.max(target, car.v - BRAKE * dt);
        if (gap < 0.3) car.v = 0;
        car.braking = car.v < prevV - 0.5 * dt || (car.v < 0.3 && gap < 8);
        car.s += lane.dir * car.v * dt;
        if (car.s * lane.dir > WRAP) {
          car.s -= lane.dir * WRAP * 2;
          car.served = null;
        }
        car.h.spin += (car.v * dt) / car.spec.r;
      }
    }

    // Ko'rinish va fizika
    for (const car of cars) {
      carWorld(car, pos);
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, YAW[car.lane.axis + car.lane.dir]);
      car.h.position.copy(pos);
      car.h.quaternion.copy(q);
      car.h.braking = car.braking;
      car.body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
      car.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    lights.update(time);
  }

  /** Shu nuqta yaqinidagi to'xtab turgan (yoki juda sekin) mashina — o'tirish uchun */
  function stoppedNear(p, maxD = 3.2) {
    let best = null;
    let bd = maxD;
    for (const car of cars) {
      if (car.v > 0.4 || car.isBus) continue;
      const d = car.h.position.distanceTo(p);
      if (d < bd + car.len / 2) {
        bd = d - car.len / 2;
        best = car;
      }
    }
    return best;
  }

  /** Mashinani yo'l harakatidan olib, o'yinchiga beradi (ko'rinish handle'i saqlanadi) */
  function take(car) {
    const i = cars.indexOf(car);
    if (i < 0) return null;
    cars.splice(i, 1);
    car.lane.cars.splice(car.lane.cars.indexOf(car), 1);
    world.removeRigidBody(car.body);
    return car.h;
  }

  return { update, cars, lanes, stoppedNear, take, signalAt: (x, z, axis) => signal(x, z, axis, time) };
}

// ---------------------------------------------------------------- svetofor ustunlari

function buildTrafficLights(scene, physics) {
  // Har chorrahada 4 ta: har yo'nalishning o'ng tomonida, to'xtash chizig'i yonida
  const heads = []; // {x,y,z,yaw, ix, iz, axis}
  for (const x of LINES) {
    for (const z of LINES) {
      const hw = roadWidthX() / 2;
      const hz = roadWidthZ(z) / 2;
      heads.push({ x: x - hw - 1.2, z: z - hz - 0.9, yaw: -Math.PI / 2, ix: x, iz: z, axis: 'x' });
      heads.push({ x: x + hw + 1.2, z: z + hz + 0.9, yaw: Math.PI / 2, ix: x, iz: z, axis: 'x' });
      heads.push({ x: x + hw + 0.9, z: z - hz - 1.2, yaw: Math.PI, ix: x, iz: z, axis: 'z' });
      heads.push({ x: x - hw - 0.9, z: z + hz + 1.2, yaw: 0, ix: x, iz: z, axis: 'z' });
    }
  }
  const metal = new THREE.MeshStandardMaterial({ color: '#23272d', metalness: 0.6, roughness: 0.5 });
  const pole = new THREE.InstancedMesh(new THREE.LatheGeometry([[.2,-1.8],[.2,-1.58],[.14,-1.55],[.105,-1.18],[.075,-1.13],[.062,1.7]].map(v=>new THREE.Vector2(...v)),12), metal, heads.length);
  const head=[new RoundedBoxGeometry(.37,1.04,.26,2,.045)];
  for(const y of [.32,.01,-.30]){
    head.push(new THREE.TorusGeometry(.123,.015,5,18).translate(0,y,.134).toNonIndexed());
    head.push(new THREE.CylinderGeometry(.132,.132,.19,12,1,true,-1.75,3.5).rotateX(-Math.PI/2).translate(0,y,.217).toNonIndexed());
  }
  const box = new THREE.InstancedMesh(mergeGeometries(head,false), metal, heads.length);
  const lampGeo = new THREE.CircleGeometry(0.111, 20);
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, heads.length * 3);
  const o = new THREE.Object3D();
  heads.forEach((h, i) => {
    o.rotation.set(0, h.yaw, 0);
    o.position.set(h.x, CURB_H + 1.8, h.z);
    o.updateMatrix();
    pole.setMatrixAt(i, o.matrix);
    o.position.set(h.x, CURB_H + 3.3, h.z);
    o.updateMatrix();
    box.setMatrixAt(i, o.matrix);
    const fx = Math.sin(h.yaw);
    const fz = Math.cos(h.yaw);
    for (let k = 0; k < 3; k++) {
      o.position.set(h.x + fx * 0.135, CURB_H + 3.62 - k * 0.31, h.z + fz * 0.135);
      o.updateMatrix();
      lamps.setMatrixAt(i * 3 + k, o.matrix);
    }
    physics.addCylinder({ x: h.x, y: CURB_H + 1.8, z: h.z }, 0.12, 1.8);
  });
  for (const m of [pole, box, lamps]) {
    m.frustumCulled = false;
    m.castShadow = m !== lamps;
    scene.add(m);
  }

  const ON = { R: new THREE.Color(5, 0.35, 0.2), Y: new THREE.Color(5, 3.2, 0.3), G: new THREE.Color(0.3, 5, 1.6) };
  const OFF = [new THREE.Color(0.12, 0.02, 0.02), new THREE.Color(0.12, 0.09, 0.02), new THREE.Color(0.02, 0.12, 0.05)];
  const ORDER = ['R', 'Y', 'G'];
  const last = new Array(heads.length).fill('');
  for (let i = 0; i < heads.length * 3; i++) lamps.setColorAt(i, OFF[i % 3]);

  function update(t) {
    let changed = false;
    heads.forEach((h, i) => {
      const s = signal(h.ix, h.iz, h.axis, t);
      if (s === last[i]) return;
      last[i] = s;
      changed = true;
      for (let k = 0; k < 3; k++) lamps.setColorAt(i * 3 + k, ORDER[k] === s ? ON[s] : OFF[k]);
    });
    if (changed) lamps.instanceColor.needsUpdate = true;
  }
  return { update, heads };
}
