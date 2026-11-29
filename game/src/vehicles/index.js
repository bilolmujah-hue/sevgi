import * as THREE from 'three';
import { SPECS } from './specs.js';
import { createDrivable, yawOf } from './drive.js';
import { createCarCamera } from './camera.js';
import { createCarHud } from '../ui/carHud.js';
import { horn as hornSound, createEngineSound } from '../audio/index.js';
import { GROUP, groups } from '../core/physics.js';

// O'yinchi va mashinalar: istalgan mashinaga (yo'l chetidagi, svetoforda turgan, o'zi qoldirgan)
// yaqinlashib o'tirish, haydash, tushish. Sherik mashinasi (multiplayer) shu yerda ko'rsatiladi va
// uning yo'lovchi o'rindig'iga o'tirish mumkin.
//
// Tarmoq: haydovchi o'z mashinasining holatini yuboradi (netState), sherik tomonida u
// kinematik "masofaviy mashina" bo'lib, interpolyatsiya bilan ko'rinadi.

const MAX_MINE = 3; // o'yinchi qoldirgan mashinalar (eng eskisi uzoqda bo'lsa yo'qoladi)
const INTERP = 0.12;
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _f = new THREE.Vector3();

/** Nuqtadan mashinaning to'g'ri to'rtburchagigacha masofa (yer tekisligida) */
function distToCar(p, pos, quat, spec) {
  _v.copy(p).sub(pos).applyQuaternion(_q.copy(quat).invert());
  const dx = Math.max(Math.abs(_v.x) - spec.w / 2, 0);
  const dz = Math.max(Math.abs(_v.z) - spec.len / 2, 0);
  return Math.hypot(dx, dz);
}

export function createVehicles({ world, physics, player, input, hud, camera, getMyId, quality, tod, followCam }) {
  const renderer = world.carRenderer;
  const carCam = createCarCamera(camera, physics);
  const engine = createEngineSound();
  const mine = []; // {id, model, spec, h, drv}
  const remote = new Map(); // id → {id, model, spec, h, body, buffer, pose, speed, d}
  let driving = null;
  let riding = null; // sherik mashinasida yo'lovchi
  let seq = 0;
  let manualLights = null;
  let stopHorn = null;
  let remoteHornStop = null;
  let clock = 0;

  const carHud = createCarHud({
    input,
    onExit: () => exit(),
    onCamera: () => hud.toast(carCam.toggle() === 'hood' ? 'Kamera: salondan' : 'Kamera: orqadan', 1500),
    onLights: () => {
      if (!driving) return;
      const on = !(manualLights ?? tod.state.night > 0.25);
      manualLights = on;
      driving.h.headlights = on;
      carHud.setLights(on);
      hud.toast(on ? 'Faralar yoqildi' : "Faralar o'chirildi", 1200);
    },
    onReset: () => driving?.drv.reset(),
  });

  physics.onFixed((dt) => {
    for (const c of mine) c.drv.fixedUpdate(dt);
  });

  // ---------------------------------------------------------------- drift tutuni
  const smoke = createSmoke(world.scene, quality.rank >= 1 ? 90 : 40);

  // ---------------------------------------------------------------- o'tirish / tushish
  function newId() {
    return `${getMyId() || 'm'}-${++seq}`;
  }

  function adopt(h) {
    const drv = createDrivable(physics, h.spec, { position: h.position, quaternion: h.quaternion });
    const c = { id: newId(), model: h.model, spec: h.spec, h, drv };
    mine.push(c);
    // eski qoldirilgan mashinalar: uzoqdagisi yo'qoladi
    while (mine.length > MAX_MINE) {
      const old = mine.find((m) => m !== c && !m.ownedId && m.h.position.distanceTo(player.state.position) > 40);
      if (!old) break;
      mine.splice(mine.indexOf(old), 1);
      old.drv.dispose();
      renderer.remove(old.h);
    }
    return c;
  }

  function enter(c) {
    driving = c;
    riding = null;
    player.setEnabled(false);
    manualLights = null;
    c.h.headlights = null;
    carHud.show(c.spec.label);
    carHud.setLights(tod.state.night > 0.25);
    carCam.reset();
    hud.toast(`${c.spec.label}: W/joystik — gaz, Space — qo'l tormozi`, 2500);
  }

  function enterRemote(r) {
    riding = r;
    driving = null;
    player.setEnabled(false);
    carHud.show(`${r.spec.label} (yo'lovchi)`);
    carCam.reset();
  }

  /** Eshik oldidagi bo'sh joy (devor ichiga tushmasin) */
  function doorSpot(pos, quat, spec, side) {
    for (const sx of [side, -side]) {
      _v.set(sx * (spec.w / 2 + 0.75), 0, spec.seats[0].z).applyQuaternion(quat).add(pos);
      const from = new THREE.Vector3(pos.x, pos.y + 1.0, pos.z);
      const dir = new THREE.Vector3(_v.x - from.x, 0, _v.z - from.z);
      const len = dir.length();
      dir.normalize();
      const hit = physics.raycast(from, dir, len + 0.4);
      if (hit === null) return _v.clone();
    }
    _v.set(0, 0, -(spec.len / 2 + 1)).applyQuaternion(quat).add(pos); // orqasida
    return _v.clone();
  }

  function exit() {
    const car = driving || riding;
    if (!car) return;
    const spec = car.spec;
    const pos = car === driving ? car.drv.pose.position : car.pose.position;
    const quat = car === driving ? car.drv.pose.quaternion : car.pose.quaternion;
    if (car === driving && Math.abs(car.drv.speed) > 4) {
      hud.toast('Avval to\'xtang', 1500);
      return;
    }
    const spot = doorSpot(pos, quat, spec, car === driving ? 1 : -1);
    player.teleport({ x: spot.x, y: Math.max(pos.y, 0) + 0.02, z: spot.z });
    player.setYaw(yawOf(quat));
    player.setEnabled(true);
    if (driving) {
      driving.drv.controls.throttle = 0;
      driving.drv.controls.steer = 0;
      driving.drv.controls.handbrake = true;
      driving.h.headlights = false;
      driving.h.braking = false;
    }
    stopHorn?.();
    stopHorn = null;
    engine.stop();
    driving = null;
    riding = null;
    carHud.hide();
    followCam.setBehind(yawOf(quat), 0.15);
  }

  /** Sotib olingan mashinani o'yinchi yonidagi yo'l chetiga keltirish (avval to'xtash tasmasi) */
  function spawnOwned(v) {
    const old = mine.find((c) => c.ownedId === v.id);
    if (old) {
      if (old === driving) return old;
      mine.splice(mine.indexOf(old), 1);
      old.drv.dispose();
      renderer.remove(old.h);
    }
    const p = player.state.position;
    const YAW = { x1: Math.PI / 2, 'x-1': -Math.PI / 2, z1: 0, 'z-1': Math.PI };
    const lanes = [...world.traffic.lanes].sort((a, b) => (b.parking - a.parking) || 0);
    let best = null;
    let bd = 1e9;
    for (const lane of lanes) {
      const across = Math.abs(lane.c - (lane.axis === 'x' ? p.z : p.x));
      const ps = lane.axis === 'x' ? p.x : p.z;
      const score = across + (lane.parking ? 0 : 25);
      if (score >= bd) continue;
      for (const off of [0, 6, -6, 12, -12, 18, -18]) {
        const sc = ps + off;
        if (lane.stops.some((st) => Math.abs(sc - st.cross) < 14)) continue;
        const x = lane.axis === 'x' ? sc : lane.c;
        const z = lane.axis === 'x' ? lane.c : sc;
        if (world.parked.spots.some((sp) => !sp.taken && Math.hypot(sp.x - x, sp.z - z) < 5.5)) continue;
        if (mine.some((c) => c.h.position.distanceTo(new THREE.Vector3(x, 0, z)) < 5.5)) continue;
        bd = score;
        best = { x, z, yaw: YAW[lane.axis + lane.dir] };
        break;
      }
    }
    if (!best) best = { x: p.x + 3, z: p.z, yaw: 0 };
    const h = renderer.add(v.model, v.color);
    h.position.set(best.x, 0.05, best.z);
    h.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), best.yaw);
    h.headlights = false;
    const c = adopt(h);
    c.ownedId = v.id;
    c.drv.controls.handbrake = true;
    return c;
  }

  // ---------------------------------------------------------------- yaqin mashinalar (o'zaro ta'sir)
  function interactions() {
    if (driving || riding) return []; // tushish — haydash panelida (E yoki 🚪)
    if (!player.enabled) return [];
    const p = player.state.position;
    let best = null;
    let bd = 1.5;
    const consider = (d, opt) => {
      if (d < bd) {
        bd = d;
        best = opt;
      }
    };
    for (const c of mine) consider(distToCar(p, c.drv.pose.position, c.drv.pose.quaternion, c.spec), { id: 'car-' + c.id, label: `Mashinaga o'tirish (${c.spec.label})`, run: () => enter(c) });
    const sp = world.parked.nearest(p, 3);
    if (sp) consider(distToCar(p, sp.position, sp.quaternion, SPECS[sp.model]), { id: 'park', label: `Mashinaga o'tirish (${SPECS[sp.model].label})`, run: () => enter(adopt(world.parked.take(sp))) });
    const tc = world.traffic.stoppedNear(p, 3);
    if (tc) consider(distToCar(p, tc.h.position, tc.h.quaternion, tc.spec), { id: 'tr', label: `Mashinaga o'tirish (${tc.spec.label})`, run: () => tc.v < 0.5 && enter(adopt(world.traffic.take(tc))) });
    for (const r of remote.values()) consider(distToCar(p, r.pose.position, r.pose.quaternion, r.spec) - 0.3, { id: 'rem-' + r.id, label: "Yo'lovchi o'rindig'iga o'tirish", run: () => enterRemote(r) });
    return best ? [best] : [];
  }

  // ---------------------------------------------------------------- har kadr
  const seatTmp = { position: new THREE.Vector3(), yaw: 0, seatY: 0.3 };
  /** Mashinadagi o'rindiqning dunyodagi joyi (personaj oyog'i pol sathida) */
  function seatOf(pose, spec, idx, out = seatTmp) {
    const s = spec.seats[idx];
    out.position.set(s.x, spec.floor, s.z).applyQuaternion(pose.quaternion).add(pose.position);
    out.yaw = yawOf(pose.quaternion);
    out.seatY = s.y;
    return out;
  }

  let hornWas = false;
  function update(dt, alpha) {
    clock += dt;
    // o'z mashinalarim
    for (const c of mine) {
      c.drv.interpolate(alpha);
      c.h.position.copy(c.drv.pose.position);
      c.h.quaternion.copy(c.drv.pose.quaternion);
      c.drv.wheelState(c.h);
    }
    if (driving) {
      const inp = input.state;
      const ctl = driving.drv.controls;
      ctl.throttle = inp.move.y;
      ctl.steer = -inp.move.x;
      ctl.handbrake = inp.handbrake;
      driving.h.braking = (ctl.throttle < -0.05 && driving.drv.speed > 0.5) || ctl.handbrake;
      carHud.setSpeed(driving.drv.speed);
      const rpm = Math.min(1, Math.abs(driving.drv.speed) / driving.spec.vmax);
      engine.update(rpm, Math.max(0, Math.abs(ctl.throttle)), driving.drv.slip, true);
      if (inp.horn && !hornWas) stopHorn = hornSound();
      if (!inp.horn && hornWas) {
        stopHorn?.();
        stopHorn = null;
      }
      hornWas = inp.horn;
      if (driving.drv.flipped && Math.abs(driving.drv.speed) < 1) {
        driving.flipT = (driving.flipT || 0) + dt;
        if (driving.flipT > 2) {
          driving.drv.reset();
          driving.flipT = 0;
          hud.toast("Mashina g'ildirakka qo'yildi", 1500);
        }
      }
      // drift tutuni: orqa g'ildiraklardan
      if (driving.drv.slip > 0.15) {
        for (const sx of [1, -1]) {
          _v.set((sx * driving.spec.track) / 2, 0.15, driving.spec.wheelZ[1]).applyQuaternion(driving.h.quaternion).add(driving.h.position);
          smoke.emit(_v, driving.drv.slip);
        }
      }
    } else hornWas = false;

    // sherik mashinalari
    for (const r of remote.values()) updateRemote(r);
    if (riding) carHud.setSpeed(riding.speed);
    smoke.update(dt);
  }

  // ---------------------------------------------------------------- tarmoq
  const _qa = new THREE.Quaternion();
  const _qb = new THREE.Quaternion();
  function updateRemote(r) {
    const buf = r.buffer;
    if (!buf.length) return;
    const rt = clock - INTERP;
    let a = buf[0];
    let b = buf[buf.length - 1];
    for (let i = 0; i < buf.length - 1; i++) {
      if (buf[i].t <= rt && buf[i + 1].t >= rt) {
        a = buf[i];
        b = buf[i + 1];
        break;
      }
    }
    const span = b.t - a.t;
    const k = span > 1e-4 ? THREE.MathUtils.clamp((rt - a.t) / span, 0, 1.3) : 1;
    r.pose.position.lerpVectors(a.p, b.p, k);
    _qa.fromArray(a.q);
    _qb.fromArray(b.q);
    r.pose.quaternion.slerpQuaternions(_qa, _qb, Math.min(1, k));
    r.speed = b.v;
    const h = r.h;
    h.position.copy(r.pose.position);
    h.quaternion.copy(r.pose.quaternion);
    h.steer = b.st;
    h.spin += (b.v * (1 / 60)) / r.spec.r;
    h.headlights = b.l ? true : b.d ? null : false;
    h.braking = !!b.b;
    r.body.setNextKinematicTranslation(h.position);
    r.body.setNextKinematicRotation(h.quaternion);
    if (b.hn && !remoteHornStop) remoteHornStop = hornSound(0.25);
    if (!b.hn && remoteHornStop) {
      remoteHornStop();
      remoteHornStop = null;
    }
  }

  function applyRemote(c) {
    if (!c || typeof c.id !== 'string' || !SPECS[c.m] || !Array.isArray(c.p) || !Array.isArray(c.q)) return;
    let r = remote.get(c.id);
    if (!r) {
      const spec = SPECS[c.m];
      const { RAPIER, world: w } = physics;
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(c.p[0], c.p[1], c.p[2]));
      w.createCollider(
        RAPIER.ColliderDesc.cuboid(spec.w / 2, (spec.h - spec.clear) / 2, spec.len / 2)
          .setTranslation(0, spec.clear + (spec.h - spec.clear) / 2, 0)
          .setCollisionGroups(groups(GROUP.VEHICLE, GROUP.PLAYER | GROUP.VEHICLE)),
        body,
      );
      r = { id: c.id, model: c.m, spec, h: renderer.add(c.m, /^#[0-9a-f]{6}$/i.test(c.col) ? c.col : '#ffffff'), body, buffer: [], pose: { position: new THREE.Vector3(...c.p), quaternion: new THREE.Quaternion(...c.q) }, speed: 0 };
      remote.set(c.id, r);
    }
    r.buffer.push({ t: clock, p: new THREE.Vector3(+c.p[0], +c.p[1], +c.p[2]), q: c.q.map(Number), v: +c.v || 0, st: +c.st || 0, l: c.l ? 1 : 0, b: c.b ? 1 : 0, hn: c.hn ? 1 : 0, d: c.d ? 1 : 0 });
    if (r.buffer.length > 30) r.buffer.shift();
  }

  function clearRemote() {
    if (riding) exit();
    for (const r of remote.values()) {
      renderer.remove(r.h);
      physics.world.removeRigidBody(r.body);
    }
    remote.clear();
    remoteHornStop?.();
    remoteHornStop = null;
  }

  /** Mening mashinam holati (sherikka yuboriladi). Mashinam bo'lmasa null */
  function netState() {
    const c = driving || mine[mine.length - 1];
    if (!c) return null;
    const p = c.drv.pose.position;
    const q = c.drv.pose.quaternion;
    const on = c.h.headlights ?? tod.state.night > 0.25;
    return {
      id: c.id,
      m: c.model,
      col: '#' + c.h.color.getHexString(),
      p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)],
      q: [+q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3)],
      v: +c.drv.speed.toFixed(1),
      st: +c.h.steer.toFixed(2),
      l: on ? 1 : 0,
      b: c.h.braking ? 1 : 0,
      hn: c === driving && input.state.horn ? 1 : 0,
      d: c === driving ? 1 : 0,
    };
  }

  /** Sherik qayerda o'tiribdi: 'drv:<id>' — o'z mashinasini haydayapti, 'pas:<id>' — mening mashinamda */
  function partnerSeat(code) {
    if (!code) return null;
    const [kind, id] = [code.slice(0, 3), code.slice(4)];
    if (kind === 'drv') {
      const r = remote.get(id);
      return r ? seatOf(r.pose, r.spec, 0, { position: new THREE.Vector3(), yaw: 0, seatY: 0 }) : null;
    }
    if (kind === 'pas') {
      const c = mine.find((m) => m.id === id);
      return c ? seatOf(c.drv.pose, c.spec, 1, { position: new THREE.Vector3(), yaw: 0, seatY: 0 }) : null;
    }
    return null;
  }

  /** Mening holatim kodi (sherikka) */
  const actionCode = () => (driving ? `drv:${driving.id}` : riding ? `pas:${riding.id}` : '');

  /** Mening o'rindig'im (personajni joylashtirish uchun) */
  function mySeat() {
    if (driving) return seatOf(driving.drv.pose, driving.spec, 0);
    if (riding) return seatOf(riding.pose, riding.spec, 1);
    return null;
  }

  /** Yo'l harakati uchun to'siqlar: o'yinchi (yoki mashinasi), qoldirilgan mashinalar, sherik mashinalari */
  function obstacles(out) {
    for (const c of mine) out.push({ x: c.h.position.x, z: c.h.position.z, r: c.spec.len / 2 });
    for (const r of remote.values()) out.push({ x: r.h.position.x, z: r.h.position.z, r: r.spec.len / 2 });
    return out;
  }

  /** Piyodalar qochishi uchun harakatlanayotgan mashinalar */
  function movingCars() {
    const list = [];
    for (const c of mine) {
      if (Math.abs(c.drv.speed) < 1.5) continue;
      _f.set(0, 0, 1).applyQuaternion(c.h.quaternion);
      list.push({ x: c.h.position.x, z: c.h.position.z, vx: _f.x * c.drv.speed, vz: _f.z * c.drv.speed });
    }
    return list;
  }

  return {
    update,
    interactions,
    spawnOwned,
    exit,
    netState,
    applyRemote,
    clearRemote,
    partnerSeat,
    actionCode,
    mySeat,
    obstacles,
    movingCars,
    updateCamera: (dt) => {
      const car = driving ? { spec: driving.spec, pose: driving.drv.pose, speed: driving.drv.speed } : riding ? riding : null;
      if (car) carCam.update(dt, car, input.state, driving?.drv.collider);
      return !!car;
    },
    /** Salon kamerasida o'z personajimiz ko'rinmaydi (bosh kamerani to'sadi) */
    get hideSelf() { return !!(driving || riding) && carCam.mode === 'hood'; },
    setSensitivity: (v) => carCam.setSensitivity(v),
    get occupied() { return !!(driving || riding); },
    get driving() { return driving; },
    get riding() { return riding; },
    get focus() { return driving ? driving.h.position : riding ? riding.pose.position : null; },
    mine,
    remote,
  };
}

/** Drift tutuni: kichik zarrachalar (bitta draw call) */
function createSmoke(scene, n) {
  const pos = new Float32Array(n * 3).fill(-999);
  const age = new Float32Array(n).fill(1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aAge', new THREE.BufferAttribute(age, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uScale: { value: innerHeight * 0.9 } },
    vertexShader: `attribute float aAge; varying float vAge; uniform float uScale;
      void main(){ vAge = aAge; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = (0.6 + aAge * 2.6) * uScale / -mv.z; }`,
    fragmentShader: `varying float vAge; void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c,c);
      if (d > 0.25) discard; gl_FragColor = vec4(vec3(0.82), (1.0 - vAge) * 0.45 * (1.0 - d * 4.0)); }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  let next = 0;
  const vel = new Float32Array(n * 3);
  return {
    emit(p, strength) {
      if (Math.random() > strength) return;
      const i = next++ % n;
      pos[i * 3] = p.x + (Math.random() - 0.5) * 0.3;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.3;
      vel[i * 3] = (Math.random() - 0.5) * 0.8;
      vel[i * 3 + 1] = 0.5 + Math.random() * 0.5;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
      age[i] = 0;
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        if (age[i] >= 1) continue;
        age[i] = Math.min(1, age[i] + dt / 1.6);
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aAge.needsUpdate = true;
    },
  };
}
