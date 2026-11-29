import * as THREE from 'three';
import { buildLanes, signal, WRAP } from './lanes.js';
import { makeCarModels, CAR_COLORS, pickWeighted } from './carModels.js';
import { createRng } from '../city/rng.js';
import { LINES, roadWidthZ, roadWidthX, CURB_H } from '../city/layout.js';
import { GROUP, groups } from '../../core/physics.js';

// Yo'l harakati: tasmalar bo'ylab mashinalar, svetoforlar, ergashib yurish, o'yinchi oldida tormoz.
// Ko'rinish: hamma mashinalar bir necha InstancedMesh'da (sedan/miniven kuzov+oyna, g'ildiraklar,
// faralar, stop chiroqlar, tungi fara nuri) — mashinalar soniga bog'liq bo'lmagan ~8 draw call.

const ACCEL = 2.6; // m/s²
const BRAKE = 7.5;
const MIN_GAP = 2.2; // to'xtaganda oldingi mashinagacha (m)
const HEADWAY = 1.1; // s

export function createTraffic(scene, { physics, quality, glowTex, getPlayer, camera }) {
  const rng = createRng(4242);
  const lanes = buildLanes();
  const models = makeCarModels();
  const count = quality.cars;

  // ---------------------------------------------------------------- mashinalarni joylash
  const cars = [];
  // Tasmalarga teng taqsimlaymiz; bulvar tasmalariga ko'proq
  const laneWeights = lanes.map((l) => (l.line === 0 && l.axis === 'x' ? 2.2 : 1));
  const wsum = laneWeights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < count; i++) {
    let r = rng.next() * wsum;
    let li = 0;
    while (r > laneWeights[li]) r -= laneWeights[li++];
    const lane = lanes[li];
    const variant = rng.next() < models.variants[0].weight ? 0 : 1;
    const car = {
      lane,
      variant,
      len: models.variants[variant].len,
      s: rng.range(-WRAP, WRAP),
      v: 0,
      vmax: lane.speed * rng.range(0.85, 1.08),
      braking: false,
      wheelRot: 0,
      color: new THREE.Color(pickWeighted(CAR_COLORS, rng.next())),
      body: null,
      index: -1,
    };
    // bir-birining ustiga tushmasin
    if (lane.cars.some((o) => Math.abs(o.s - car.s) < 9)) car.s = (car.s + 23) % WRAP;
    car.gi = cars.length; // umumiy indeks (g'ildirak, fara nuri instansiyalari)
    lane.cars.push(car);
    cars.push(car);
  }

  // Fizik to'siqlar: o'yinchi mashina ichidan o'tib ketmasin (kinematik qutilar)
  const { RAPIER, world } = physics;
  for (const car of cars) {
    car.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0));
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.86, 0.7, car.len / 2).setTranslation(0, 0.75, 0).setCollisionGroups(groups(GROUP.VEHICLE, GROUP.PLAYER)),
      car.body,
    );
  }

  // ---------------------------------------------------------------- ko'rinish
  const paintMat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.55, roughness: 0.32, envMapIntensity: 1.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0c1218', metalness: 0.9, roughness: 0.06, envMapIntensity: 1.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#c8ccd0', metalness: 1, roughness: 0.3 });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.85) });
  const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.08, 0.05) });

  const byVariant = models.variants.map((_, vi) => cars.filter((c) => c.variant === vi));
  const meshes = [];
  const mk = (geo, mat, n, cast = true) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.count = n;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
    meshes.push(m);
    return m;
  };
  const bodyMeshes = models.variants.map((v, vi) => mk(v.body, paintMat, byVariant[vi].length));
  const glassMeshes = models.variants.map((v, vi) => mk(v.glass, glassMat, byVariant[vi].length, false));
  const frontMeshes = models.variants.map((v, vi) => mk(v.front, headMat, byVariant[vi].length, false));
  const rearMeshes = models.variants.map((v, vi) => mk(v.rear, tailMat, byVariant[vi].length, false));
  const tires = mk(models.wheel, tireMat, cars.length * 4);
  const rims = mk(models.rim, rimMat, cars.length * 4, false);
  byVariant.forEach((list, vi) =>
    list.forEach((c, i) => {
      c.index = i;
      bodyMeshes[vi].setColorAt(i, c.color);
      rearMeshes[vi].setColorAt(i, new THREE.Color(1, 1, 1));
    }),
  );
  bodyMeshes.forEach((m) => m.instanceColor && (m.instanceColor.needsUpdate = true));

  // Tungi fara nuri yerda (additive)
  const beamGeo = new THREE.PlaneGeometry(2.6, 9);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0.04, 6.8);
  const beamMat = new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(1, 0.9, 0.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const beams = mk(beamGeo, beamMat, cars.length, false);
  beams.renderOrder = 1;

  // ---------------------------------------------------------------- svetoforlar
  const lights = buildTrafficLights(scene, physics);

  // ---------------------------------------------------------------- yangilash
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qSpin = new THREE.Quaternion();
  const qw = new THREE.Quaternion();
  const AXIS_X = new THREE.Vector3(1, 0, 0);
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const off = new THREE.Vector3();
  const YAW = { x1: Math.PI / 2, 'x-1': -Math.PI / 2, z1: 0, 'z-1': Math.PI };
  const brakeCol = new THREE.Color();
  let time = 0;

  function carWorld(car, out) {
    return car.lane.axis === 'x' ? out.set(car.s, 0, car.lane.c) : out.set(car.lane.c, 0, car.s);
  }

  // "Harakat pufagi": mashinalar o'yinchi atrofida to'planadi. Uzoqlashgan mashina o'yinchi
  // yaqinidagi tasmaga ko'chiriladi: kamera ko'rmaydigan joyga (orqa/yon) yoki tuman ichiga.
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
      const near = lanes.filter((l) => Math.abs(l.c - (l.axis === 'x' ? player.z : player.x)) < 130);
      if (!near.length) return;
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
      car.vmax = lane.speed * rng.range(0.85, 1.08);
      lane.cars.push(car);
    }
  }

  function update(dt, night) {
    time += dt;
    const player = getPlayer();
    if (player && (relocateTimer -= dt) <= 0) {
      relocateTimer = 0.25;
      relocateFar(player);
    }

    for (const lane of lanes) {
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
        // 3) o'yinchi yo'lda
        if (player) {
          const pc = lane.axis === 'x' ? player.z : player.x;
          const ps = lane.axis === 'x' ? player.x : player.z;
          if (Math.abs(pc - lane.c) < 1.7) {
            const d = (ps - front) * lane.dir;
            if (d > -1 && d < 18) gap = Math.min(gap, Math.max(0, d - 1.2));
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
        if (car.s * lane.dir > WRAP) car.s -= lane.dir * WRAP * 2;
        car.wheelRot += (car.v * dt) / 0.33;
      }
    }

    // Instansiyalar
    for (const car of cars) {
      const vi = car.variant;
      const i = car.index;
      carWorld(car, pos);
      const yaw = YAW[car.lane.axis + car.lane.dir];
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      m4.compose(pos, q, one);
      bodyMeshes[vi].setMatrixAt(i, m4);
      glassMeshes[vi].setMatrixAt(i, m4);
      frontMeshes[vi].setMatrixAt(i, m4);
      rearMeshes[vi].setMatrixAt(i, m4);
      beams.setMatrixAt(car.gi, m4);
      brakeCol.setScalar(car.braking ? 3.2 : 1);
      rearMeshes[vi].setColorAt(i, brakeCol);
      // g'ildiraklar
      const wz = models.variants[vi].wheelZ;
      qSpin.setFromAxisAngle(AXIS_X, car.wheelRot);
      qw.copy(q).multiply(qSpin);
      const k = car.gi * 4;
      let w = 0;
      for (const sx of [-0.8, 0.8]) {
        for (const sz of [wz, -wz]) {
          off.set(sx, 0.33, sz).applyQuaternion(q).add(pos);
          m4.compose(off, qw, one);
          tires.setMatrixAt(k + w, m4);
          rims.setMatrixAt(k + w, m4);
          w++;
        }
      }
      // fizika
      car.body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
      car.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    rearMeshes.forEach((m) => m.instanceColor && (m.instanceColor.needsUpdate = true));

    headMat.color.setRGB(1, 0.95, 0.85).multiplyScalar(0.8 + night * 4.5);
    tailMat.color.setRGB(1, 0.08, 0.05).multiplyScalar(0.7 + night * 2.2);
    beamMat.opacity = night * 0.22;
    beams.visible = night > 0.05;

    lights.update(time);
  }

  return { update, cars, lanes };
}

// ---------------------------------------------------------------- svetofor ustunlari

function buildTrafficLights(scene, physics) {
  // Har chorrahada 4 ta: har yo'nalishning o'ng tomonida, to'xtash chizig'i yonida
  const heads = []; // {x,y,z,yaw, ix, iz, axis}
  for (const x of LINES) {
    for (const z of LINES) {
      const hw = roadWidthX() / 2;
      const hz = roadWidthZ(z) / 2;
      // sharqqa ketayotganlar uchun (g'arbdan keladi): janubi-g'arbiy burchak, g'arbga qaragan
      heads.push({ x: x - hw - 1.2, z: z - hz - 0.9, yaw: -Math.PI / 2, ix: x, iz: z, axis: 'x' });
      heads.push({ x: x + hw + 1.2, z: z + hz + 0.9, yaw: Math.PI / 2, ix: x, iz: z, axis: 'x' });
      heads.push({ x: x + hw + 0.9, z: z - hz - 1.2, yaw: Math.PI, ix: x, iz: z, axis: 'z' });
      heads.push({ x: x - hw - 0.9, z: z + hz + 1.2, yaw: 0, ix: x, iz: z, axis: 'z' });
    }
  }
  const metal = new THREE.MeshStandardMaterial({ color: '#23272d', metalness: 0.6, roughness: 0.5 });
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), metal, heads.length);
  const box = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 1.0, 0.26), metal, heads.length);
  const lampGeo = new THREE.CircleGeometry(0.1, 10);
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

