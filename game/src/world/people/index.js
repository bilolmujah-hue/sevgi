import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCharacter } from '../../player/character.js';
import { createAvatarRig } from '../../player/avatar/apply.js';
import { uniqueAvatars, randomAvatar } from '../../player/avatar/random.js';
import { avatarKey, CLOTH } from '../../player/avatar/options.js';
import { createRng } from '../city/rng.js';
import { CURB_H } from '../city/layout.js';
import { GROUP, groups } from '../../core/physics.js';

// Piyodalar.
//  * "Virtual" piyodalar: har kvartal atrofidagi trotuar halqasida yuradi / turadi / skameykada o'tiradi.
//    Simulyatsiya juda arzon (faqat son va yo'nalish).
//  * O'yinchiga eng yaqin N tasi animatsiyali (skinned) modelni pool'dan oladi.
//  * 140 m gacha qolganlari: instanced siluet (1 draw call).
// Har piyoda seed bilan noyob ko'rinish oladi (bo'y, gavda, soch, aksessuar, kiyim): ikki bir xil odam
// bo'lmaydi va hech biri o'yinchiga o'xshamaydi. Mixamo NPC modellari kelganda asos model ham har xil bo'ladi.

const PATH_INSET = 3.6; // bordyurdan (m): chiroq/daraxtlardan ichkarida, fasaddan 1.4 m
const NEAR_R = 48; // shu masofagacha skinned
const FAR_R = 140; // shu masofagacha siluet

/** lib: createAvatarLibrary() — piyodalar uning yengil (LOD) variantini ishlatadi, har biri 1 draw call */
export function createPeople(scene, { physics, quality, blocks, benches, lib, animGltf, getPlayer, getCars = () => [], camera, genders = ['f'] }) {
  const rng = createRng(31337);
  const total = quality.pedsNear + quality.pedsFar;

  // ---------------------------------------------------------------- yo'llar (kvartal halqalari)
  const loops = blocks
    .filter((b) => !b.outer)
    .map((b) => {
      const x0 = b.x0 + PATH_INSET;
      const x1 = b.x1 - PATH_INSET;
      const z0 = b.z0 + PATH_INSET;
      const z1 = b.z1 - PATH_INSET;
      const w = x1 - x0;
      const d = z1 - z0;
      return { x0, x1, z0, z1, w, d, len: 2 * (w + d), boulevard: Math.abs(b.z0 - 12) < 1 || Math.abs(b.z1 + 12) < 1 };
    });
  const loopWeights = loops.map((l) => (l.boulevard ? 3 : 1));
  const lwSum = loopWeights.reduce((a, b) => a + b, 0);
  const pickLoop = () => {
    let r = rng.next() * lwSum;
    let i = 0;
    while (r > loopWeights[i]) r -= loopWeights[i++];
    return loops[i];
  };

  /** Halqa ustidagi nuqta: u (0..len) → x, z, yo'nalish (yaw) */
  function along(l, u, dir, out) {
    u = ((u % l.len) + l.len) % l.len;
    let x;
    let z;
    let hx;
    let hz;
    if (u < l.w) [x, z, hx, hz] = [l.x0 + u, l.z0, 1, 0];
    else if (u < l.w + l.d) [x, z, hx, hz] = [l.x1, l.z0 + (u - l.w), 0, 1];
    else if (u < 2 * l.w + l.d) [x, z, hx, hz] = [l.x1 - (u - l.w - l.d), l.z1, -1, 0];
    else [x, z, hx, hz] = [l.x0, l.z1 - (u - 2 * l.w - l.d), 0, -1];
    out.x = x;
    out.z = z;
    out.yaw = Math.atan2(hx * dir, hz * dir);
    return out;
  }

  // ---------------------------------------------------------------- virtual piyodalar
  const peds = [];
  const benchSeats = [];
  for (const [bx, by, bz, yaw] of benches) {
    for (const side of [-0.45, 0.45]) {
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      benchSeats.push({ x: bx + rx * side + Math.sin(yaw) * 0.08, z: bz + rz * side + Math.cos(yaw) * 0.08, y: by, yaw, taken: false });
    }
  }
  const looks = uniqueAvatars(total, 900001, genders);
  for (let i = 0; i < total; i++) {
    const r = rng.next();
    const kind = r < 0.12 && benchSeats.length ? 'sit' : r < 0.24 ? 'stand' : 'walk';
    const p = {
      kind,
      loop: pickLoop(),
      u: rng.range(0, 400),
      dir: rng.chance(0.5) ? 1 : -1,
      speed: rng.range(1.05, 1.5),
      side: rng.range(-0.9, 0.9), // yo'ldan yon siljish
      x: 0,
      z: 0,
      yaw: 0,
      y: CURB_H,
      look: looks[i],
      cloth: new THREE.Color(CLOTH[looks[i].top]),
      scale: 1 + looks[i].height * 0.0075,
      phase: rng.range(0, 10),
      pause: 0,
      avatar: null,
      dist: Infinity,
    };
    if (kind === 'sit') {
      const free = benchSeats.filter((s) => !s.taken);
      if (free.length) {
        const s = free[Math.floor(rng.next() * free.length)];
        s.taken = true;
        Object.assign(p, { x: s.x, z: s.z, y: s.y, yaw: s.yaw, seat: s });
      } else p.kind = 'walk';
    }
    if (p.kind !== 'sit') {
      p.u = rng.range(0, p.loop.len);
      along(p.loop, p.u, p.dir, p);
    }
    peds.push(p);
  }

  // ---------------------------------------------------------------- skinned pool
  // Har jins uchun alohida pool (har xil skelet/model): yaqin piyoda o'z jinsidagi bo'sh modelni oladi
  const pool = [];
  const modelGenders = lib ? genders.filter((g) => lib.chars[g]) : [];
  if (modelGenders.length && quality.pedsNear > 0) {
    const perGender = Math.max(1, Math.ceil(quality.pedsNear / modelGenders.length));
    for (const g of modelGenders) {
      const { lod: gltf, meta } = lib.chars[g];
      let clips = null;
      for (let i = 0; i < perGender; i++) {
        const model = cloneSkinned(gltf.scene);
        const av = createCharacter(gltf, [animGltf], { model, clips, height: meta.height - 0.02, modelHeight: meta.modelHeight });
        clips = av.clips;
        av.gender = g;
        av.rig = createAvatarRig(av, { lib, gender: g, lod: true, castShadow: false });
        av.root.visible = false;
        scene.add(av.root);
        // o'yinchi ichidan o'tib ketmasin
        av.body = physics.world.createRigidBody(physics.RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0));
        physics.world.createCollider(
          physics.RAPIER.ColliderDesc.capsule(0.55, 0.28).setTranslation(0, 0.86, 0).setCollisionGroups(groups(GROUP.NPC, GROUP.PLAYER | GROUP.VEHICLE)),
          av.body,
        );
        av.owner = null;
        pool.push(av);
      }
    }
  }

  // ---------------------------------------------------------------- uzoq siluetlar
  // Yengil odam shakli (~400 uchburchak): kiyim — instance rangi, teri/soch/shim — vertex rangi (a = 1).
  // Oyoq-qo'l qadami shaderda, fazasi yurilgan yo'ldan: turgan odam oyog'ini qimirlatmaydi.
  const figGeo = (() => {
    const list = [];
    const add = (g, hex, qism = 0) => {
      const o = g.index ? g.toNonIndexed() : g;
      const n = o.attributes.position.count;
      const c = new THREE.Color(hex || '#ffffff');
      const rang = new Float32Array(n * 4);
      const qad = new Float32Array(n).fill(qism);
      for (let i = 0; i < n; i++) rang.set([c.r, c.g, c.b, hex ? 1 : 0], i * 4);
      o.setAttribute('aRang', new THREE.BufferAttribute(rang, 4));
      o.setAttribute('aQadam', new THREE.BufferAttribute(qad, 1));
      o.deleteAttribute('uv');
      list.push(o);
    };
    const lathe = (pts, sx, sz) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 9).scale(sx, 1, sz);
    add(lathe([[0.15, 0.82], [0.165, 0.95], [0.14, 1.08], [0.175, 1.28], [0.185, 1.38], [0.12, 1.46], [0.05, 1.49]], 1.12, 0.72));
    add(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 7).translate(0, 1.51, 0), '#b98768');
    add(new THREE.SphereGeometry(0.098, 9, 7).scale(0.9, 1.18, 1).translate(0, 1.62, 0.01), '#c29274');
    add(new THREE.SphereGeometry(0.106, 9, 6, 0, Math.PI * 2, 0, 1.75).scale(0.95, 1.12, 1.03).rotateX(-0.35).translate(0, 1.645, -0.012), '#1d1512');
    for (const e of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.082, 0.052, 0.82, 7).translate(e * 0.085, 0.47, 0), '#23262e', e);
      add(new THREE.BoxGeometry(0.085, 0.07, 0.24).translate(e * 0.085, 0.035, 0.04), '#15130f', e);
      add(new THREE.CylinderGeometry(0.05, 0.036, 0.56, 6).rotateZ(e * 0.1).translate(e * 0.23, 1.13, 0), null, -e * 2);
      add(new THREE.SphereGeometry(0.04, 6, 5).translate(e * 0.258, 0.83, 0.01), '#c29274', -e * 2);
    }
    return mergeGeometries(list);
  })();
  const figMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
  figMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRang;\nattribute float aQadam;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(vColor.rgb, aRang.rgb, aRang.a);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aQadam != 0.0) {
          float faza = (instanceMatrix[3].x + instanceMatrix[3].z) * 4.4;
          float qol = step(1.5, abs(aQadam));
          float b = sin(faza) * sign(aQadam) * mix(0.42, 0.34, qol);
          float oq = mix(0.88, 1.4, qol);
          float y = transformed.y - oq;
          transformed.z += -y * sin(b);
          transformed.y = oq + y * cos(b);
        }`);
  };
  const figures = new THREE.InstancedMesh(figGeo, figMat, Math.max(1, total));
  figures.frustumCulled = false;
  figures.castShadow = false;
  figures.receiveShadow = true;
  figures.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  figures.count = total;
  figures.setColorAt(0, new THREE.Color('#ffffff')); // odam bo'lmasa ham rang buferi bo'lsin: shader vColor ga tayanadi
  for (let i = 0; i < total; i++) figures.setColorAt(i, peds[i].cloth);
  scene.add(figures);

  // ---------------------------------------------------------------- yangilash
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let time = 0;

  // Piyodalar "pufagi": uzoqlashgan (yuruvchi/turgan) piyoda o'yinchi yaqinidagi trotuarga,
  // 55–130 m masofaga (u yerda faqat siluet bo'lib ko'rinadi) ko'chiriladi
  let relocateTimer = 0;
  let placed = false;
  const tmp = { x: 0, z: 0, yaw: 0 };
  const camDir = new THREE.Vector3();
  const inView = (x, z) => {
    camera.getWorldDirection(camDir);
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    return (dx * camDir.x + dz * camDir.z) / Math.hypot(dx, dz) > 0.2;
  };
  function relocate(px, pz, initial = false) {
    const nearLoops = loops.filter((l) => Math.abs((l.x0 + l.x1) / 2 - px) < 150 && Math.abs((l.z0 + l.z1) / 2 - pz) < 150);
    if (!nearLoops.length) return;
    for (const p of peds) {
      if (p.kind === 'sit' || (!initial && p.dist < 150)) continue;
      const l = nearLoops[Math.floor(rng.next() * nearLoops.length)];
      for (let k = 0; k < 6; k++) {
        const u = rng.range(0, l.len);
        along(l, u, p.dir, tmp);
        const d = Math.hypot(tmp.x - px, tmp.z - pz);
        // kamera ko'rmaydigan joyga yaqinroq (25 m), ko'rinadigan joyga faqat uzoqroq (55 m)
        const minD = initial ? 8 : camera && !inView(tmp.x, tmp.z) ? 25 : 45;
        if (d > minD && d < 130) {
          p.loop = l;
          p.u = u;
          p.x = tmp.x;
          p.z = tmp.z;
          p.dist = d;
          break;
        }
      }
    }
  }

  function update(dt) {
    time += dt;
    const player = getPlayer();
    const px = player?.x ?? 0;
    const pz = player?.z ?? 0;
    if (player && !placed) {
      placed = true;
      relocate(px, pz, true); // birinchi kadr: hammasi o'yinchi atrofida (yuklash ekrani ortida)
    } else if (player && (relocateTimer -= dt) <= 0) {
      relocateTimer = 0.5;
      relocate(px, pz);
    }

    // 0) yaqinlashayotgan mashinadan qochish (trotuarga chiqqan o'yinchi mashinasi)
    const movingCars = getCars();
    // 1) harakat
    for (const p of peds) {
      for (const c of movingCars) {
        const dx = p.x - c.x;
        const dz = p.z - c.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 144) continue;
        const sp = Math.hypot(c.vx, c.vz);
        const along = (dx * c.vx + dz * c.vz) / sp; // mashina oldida qancha
        const lat = (dx * c.vz - dz * c.vx) / sp; // yon masofa
        if (along > -1 && Math.abs(lat) < 2.6 && p.kind !== 'sit') {
          p.side = THREE.MathUtils.clamp(p.side + (lat >= 0 ? 1 : -1) * dt * 6 * (p.dir || 1), -2.2, 2.2);
          p.pause = Math.max(p.pause, 0.8);
        }
      }
      if (p.kind === 'walk') {
        if (p.pause > 0) p.pause -= dt;
        else {
          // o'yinchiga juda yaqin kelsa, biroz to'xtab, yon tomonga o'tadi
          const dpx = px - p.x;
          const dpz = pz - p.z;
          const near = dpx * dpx + dpz * dpz < 1.2;
          if (near) p.side = THREE.MathUtils.clamp(p.side + (p.side >= 0 ? 1 : -1) * dt * 2, -1.3, 1.3);
          p.u += p.dir * p.speed * dt * (near ? 0.3 : 1);
          if (rng.next() < dt * 0.01) p.pause = rng.range(2, 6); // ba'zan to'xtab qoladi
        }
        along(p.loop, p.u, p.dir, p);
        // yon siljish: yurish yo'nalishiga perpendikulyar
        p.x += Math.cos(p.yaw) * p.side;
        p.z -= Math.sin(p.yaw) * p.side;
      }
      p.dist = Math.hypot(p.x - px, p.z - pz);
    }

    // 2) eng yaqinlarga skinned model
    const wanted = peds.filter((p) => p.dist < NEAR_R).sort((a, b) => a.dist - b.dist).slice(0, pool.length);
    const wantedSet = new Set(wanted);
    for (const av of pool) {
      if (av.owner && !wantedSet.has(av.owner)) {
        av.owner.avatar = null;
        av.owner = null;
        av.root.visible = false;
        av.body.setNextKinematicTranslation({ x: 0, y: -60, z: 0 });
      }
    }
    for (const p of wanted) {
      if (p.avatar) continue;
      const av = pool.find((a) => !a.owner && a.gender === p.look.gender);
      if (!av) continue; // shu jinsdagi bo'sh model yo'q
      av.owner = p;
      p.avatar = av;
      av.root.visible = true;
      av.rig.apply(p.look); // shu odamning noyob ko'rinishi
      av.mixer.setTime(p.phase);
    }

    // 3) skinned modellarni yangilash
    for (const av of pool) {
      const p = av.owner;
      if (!p) continue;
      const moving = p.kind === 'walk' && p.pause <= 0;
      av.update(dt, {
        position: v.set(p.x, p.y, p.z),
        yaw: p.yaw,
        grounded: true,
        airborne: 0,
        speed: moving ? p.speed : 0,
      });
      av.applySit(p.kind === 'sit' ? 1 : 0);
      av.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    }

    // 4) uzoq siluetlar (skinned bo'lmaganlar)
    let n = 0;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.avatar || p.dist > FAR_R) continue;
      const bob = p.kind === 'walk' && p.pause <= 0 ? Math.abs(Math.sin((time + p.phase) * p.speed * 3.2)) * 0.05 : 0;
      const sit = p.kind === 'sit';
      v.set(p.x, p.y + bob - (sit ? 0.42 : 0), p.z);
      q.setFromAxisAngle(UP, p.yaw);
      sc.set(p.scale, p.scale * (sit ? 0.82 : 1), p.scale);
      m4.compose(v, q, sc);
      figures.setMatrixAt(n, m4);
      figures.setColorAt(n, p.cloth);
      n++;
    }
    figures.count = n;
    figures.instanceMatrix.needsUpdate = true;
    if (figures.instanceColor) figures.instanceColor.needsUpdate = true;
  }

  /** O'yinchi(lar) ko'rinishiga o'xshagan piyodani boshqa ko'rinishga almashtiradi */
  function reserve(avatars) {
    const taken = new Set(avatars.filter(Boolean).map(avatarKey));
    const used = new Set(peds.map((p) => avatarKey(p.look)));
    let seed = 777001;
    for (const p of peds) {
      if (!taken.has(avatarKey(p.look))) continue;
      let a;
      do a = randomAvatar(seed++, genders);
      while (a.gender !== p.look.gender || taken.has(avatarKey(a)) || used.has(avatarKey(a))); // jins o'zgarmaydi: model pool'i jinsga bog'liq
      used.add(avatarKey(a));
      p.look = a;
      p.cloth.set(CLOTH[a.top]);
      if (p.avatar) p.avatar.rig.apply(a);
    }
  }

  return { update, peds, pool, reserve };
}
