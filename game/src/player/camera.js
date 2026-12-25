import * as THREE from 'three';

// Uchinchi shaxs kamerasi (GTA uslubida): o'yinchi ortidan, o'ng yelka ustidan, FOV 52.
// Yurganda yengil chayqaladi (qadam ritmida), yugurganda FOV biroz kengayadi.
// Barmoq/sichqoncha bilan aylantiriladi, devorga kirib ketmaydi (Rapier nuri),
// o'yinchi yurganda va kamera tegilmasa, sekin orqaga qaytadi.

const TARGET_HEIGHT = 1.6;
const DIST_LANDSCAPE = 3.9;
const DIST_PORTRAIT = 5.0;
const SHOULDER = 0.6;
const FOV_LANDSCAPE = 52; // GTA'dagidek 50–55
const FOV_PORTRAIT = 62; // tik ekranda gorizontal ko'rish juda tor bo'lmasin
const BOB_Y = 0.03; // qadam chayqalishi (m)
const BOB_X = 0.022;
const PITCH_MIN = -0.35;
const PITCH_MAX = 1.1;
const SENS_TOUCH = 0.0065;
const SENS_MOUSE = 0.005;
const RECENTER_DELAY = 1.6; // soniya

// yon nurlar: [burilish, ko'tarilish, ta'siri]
const YELPIGICH = [[0.1, 0, 0.92], [-0.1, 0, 0.92], [0.24, 0, 0.72], [-0.24, 0, 0.72], [0.42, 0, 0.42], [-0.42, 0, 0.42], [0, 0.12, 0.7]];
const YON = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].map((v) => new THREE.Vector3(...v));

export function createFollowCamera(camera, physics, excludeCollider) {
  let yaw = Math.PI; // o'yinchi +Z ga qaraydi, kamera orqasida
  let pitch = 0.16;
  let dist = DIST_LANDSCAPE;
  let idle = 0;
  let indoor = false; // xonalarda kamera yaqinroq
  let sens = 1;
  let phase = 0; // qadam fazasi
  let bobAmp = 0;
  let fov = FOV_LANDSCAPE;

  const target = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const look = new THREE.Vector3();
  const right = new THREE.Vector3();
  const side = new THREE.Vector3();
  const head = new THREE.Vector3();
  const los = new THREE.Vector3();
  let shoulder = SHOULDER;
  let boy = 0; // silliqlangan balandlik
  let tayyor = false;
  const oyoq = new THREE.Vector3();
  const nur = (o, d, m) => physics.raycast(o, d, m, excludeCollider) ?? m;
  /** Yaqinlashish tez, qaytish sekin; ikkalasi ham silliq */
  const yaqin = (hozir, kerak, dt, tez, sekin) => hozir + (kerak - hozir) * (1 - Math.exp(-dt * (kerak < hozir ? tez : sekin)));
  let yotish = null; // yotganda: {yaw} — kamera oyoq/old tomondan qaraydi

  /** Kameraning yer tekisligidagi "oldinga" burchagi (o'yinchi harakati uchun) */
  const forwardYaw = () => yaw + Math.PI;

  // Tik ekranda (telefon, Telegram) gorizontal ko'rish tor: FOV va masofani kattalashtiramiz
  let portrait = null;
  function adaptToAspect(dt, speed) {
    portrait = camera.aspect < 1;
    // yugurganda tezlik hissi: FOV +4°
    const want = (portrait ? FOV_PORTRAIT : FOV_LANDSCAPE) + THREE.MathUtils.clamp((speed - 3) / 3, 0, 1) * 4;
    fov += (want - fov) * Math.min(1, dt * 3);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  function update(dt, player, input) {
    adaptToAspect(dt, player.moving ? player.speed : 0);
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

    if (yotish) {
      tayyor = false;
      // tana markazi: ildiz oyoq tomonda, bosh orqada. Nur yuqoridan otiladi — divan suyanchig'i to'smasin
      target.copy(player.position);
      target.x -= Math.sin(yotish.yaw) * 0.95;
      target.z -= Math.cos(yotish.yaw) * 0.95;
      target.y += 0.3;
      dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      desired.copy(target).addScaledVector(dir, portrait ? 2.9 : 2.3);
      desired.y = Math.max(desired.y, target.y + 0.45);
      head.copy(target);
      head.y += 0.75;
      los.subVectors(desired, head);
      const L = los.length();
      los.divideScalar(L);
      const h = physics.raycast(head, los, L + 0.25, excludeCollider);
      if (h !== null) desired.copy(head).addScaledVector(los, Math.max(0.2, h - 0.25));
      camera.position.copy(desired);
      camera.lookAt(target);
      return;
    }
    // teleport: eski holatdan sudralib kelmasin
    const sakradi = !tayyor || oyoq.distanceToSquared(player.position) > 2.2;
    oyoq.copy(player.position);
    // zinapoya va bordyur: balandlik silliq o'zgaradi
    boy = sakradi || Math.abs(player.position.y - boy) > 0.9 ? player.position.y : boy + (player.position.y - boy) * (1 - Math.exp(-dt * 13));
    right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    side.copy(right).multiplyScalar(-1);
    head.set(player.position.x, boy + TARGET_HEIGHT, player.position.z);
    // Yelka: devorgacha joy qolmasa silliq torayadi, lekin devordan hech qachon o'tmaydi
    const sh = nur(head, side, SHOULDER + 0.45);
    const shSilliq = THREE.MathUtils.clamp(sh - 0.34, 0, SHOULDER);
    shoulder = sakradi ? shSilliq : yaqin(shoulder, shSilliq, dt, 11, 2.6);
    shoulder = Math.min(shoulder, Math.max(0, sh - 0.16));
    target.copy(head).addScaledVector(side, shoulder);

    dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    // Devor oldindan seziladi: markaziy nur atrofidagi yelpig'ich kamera burilib yetmasdan masofani qisqartira boshlaydi
    const zaxira = indoor ? 0.26 : 0.32;
    const togri = nur(target, dir, DISTANCE + 0.4);
    let sezgi = togri;
    for (const [a, e, k] of YELPIGICH) {
      const y2 = yaw + a, p2 = pitch + e;
      los.set(Math.sin(y2) * Math.cos(p2), Math.sin(p2), Math.cos(y2) * Math.cos(p2));
      sezgi = Math.min(sezgi, THREE.MathUtils.lerp(DISTANCE + 0.4, nur(target, los, DISTANCE + 0.4), k));
    }
    // Bosh bilan kamera orasidagi eshik kesaki, ingichka devor
    desired.copy(target).addScaledVector(dir, Math.max(0.2, Math.min(sezgi, togri) - zaxira));
    los.subVectors(desired, head);
    const L = los.length();
    if (L > 0.05) {
      const h2 = nur(head, los.divideScalar(L), L + 0.2);
      if (h2 < L + 0.15) sezgi = Math.min(sezgi, (Math.max(0.2, sezgi - zaxira) * Math.max(0.15, h2 - 0.2)) / L + zaxira);
    }
    const kerak = THREE.MathUtils.clamp(sezgi - zaxira, 0.2, DISTANCE);
    dist = sakradi ? kerak : yaqin(dist, kerak, dt, 10, 2.4);
    dist = Math.min(dist, Math.max(0.12, togri - 0.15)); // qattiq chegara: devor ichiga kirmaydi
    tayyor = true;

    desired.copy(target).addScaledVector(dir, dist);
    const past = boy + 0.3;
    if (desired.y < past) desired.y = past;
    // yon devorlar va shift: kamera yuzaga yopishib, yaqin kesish tekisligi devorni yormasin
    for (const v of YON) {
      const h = nur(desired, v, 0.17);
      if (h < 0.17) desired.addScaledVector(v, h - 0.17);
    }
    // qadam chayqalishi: yurish/yugurish ritmida yuqori-past (2×) va yon tomonga (1×)
    const sp = player.moving && player.grounded !== false ? player.speed : 0;
    bobAmp += (THREE.MathUtils.clamp(sp / 4.5, 0, 1) - bobAmp) * Math.min(1, dt * 4);
    phase += dt * (1.6 + sp * 0.75);
    const by = Math.sin(phase * 2) * BOB_Y * bobAmp * (indoor ? 0.5 : 1);
    const bx = Math.sin(phase) * BOB_X * bobAmp * (indoor ? 0.5 : 1);
    desired.y += by;
    desired.addScaledVector(right, bx);
    camera.position.copy(desired);
    look.copy(target).addScaledVector(dir, -1);
    look.y += by * 0.4;
    camera.lookAt(look);
  }

  /** Kamerani o'yinchi orqasiga o'rnatish (spawn, teleport) */
  function setBehind(playerYaw, newPitch) {
    yaw = playerYaw + Math.PI;
    if (newPitch !== undefined) pitch = THREE.MathUtils.clamp(newPitch, PITCH_MIN, PITCH_MAX);
    idle = 0;
  }

  /** Yotish/turish: seat — {yaw, sideLie} yoki null */
  function setLying(seat) {
    if (!!seat === !!yotish) return;
    yotish = seat ? { yaw: seat.yaw } : null;
    if (!seat) return;
    yaw = seat.yaw - (seat.sideLie && !seat.seat?.bed ? Math.PI / 2 : 0); // karavotda oyoq tomondan, divanda old tomondan
    pitch = seat.seat?.bed ? 0.85 : 0.42; // karavotda balandroqdan: yuzlar yopinchiq ortida qolmaydi
  }

  return {
    update,
    setLying,
    forwardYaw,
    setBehind,
    /** Sinov: kamerani burish (rad) */
    aylantir: (v) => { yaw += v; idle = 0; },
    setIndoor: (v) => (indoor = v),
    setSensitivity: (v) => (sens = v),
  };
}
