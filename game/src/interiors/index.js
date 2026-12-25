import { chal } from '../audio/tovush.js';
import { createLift, LIFTS } from './lift.js';
import { apartmentDoors } from './doors.js';
import { shaharTayyor, shaharYuklandi } from '../core/navbat.js';
import { chiqishgaTayyorla } from '../core/isitish.js';
import * as THREE from 'three';
import { createBuilder, materials } from './builder.js';
import { buildApartmentBuilding, buildCafe, buildMall, buildOffice, FLOOR_H } from './defs.js';
import { showMenu, createFade } from '../ui/menu.js';

// Interyerlar (GTA uslubida): eshik oldida "Kirish" → qorayish → alohida sahna yuklanadi.
//  * Har interyer alohida THREE.Scene (kirganda faqat u chiziladi: shahar draw call'lari yo'q)
//  * Fizik to'siqlar shahardan uzoqda (x = 6000+), o'yinchi o'sha joyga ko'chiriladi
//  * Birinchi kirishda quriladi, keyin keshda turadi
//  * Sherik ham shu interyerda bo'lsa, uning personaji shu sahnaga o'tadi (bir-biringizni ko'rasiz)
//  * O'tirish/yotish: 'seat:<id>:<n>' kodi sherikka yuboriladi

import { buildMarket } from './market.js';
import { nurHajm, nurUniform, nurUlaHamma } from './nurHajm.js';
const DEFS = {
  home: { label: 'Podyezd', build: buildApartmentBuilding },
  cafe: { label: '"Oqshom" kafesi', build: buildCafe },
  mall: { label: "\"Navro'z\" savdo markazi", build: buildMall },
  office: { label: 'Ofis', build: buildOffice },
  market: { label: 'Supermarket', build: buildMarket },
};
const IDS = Object.keys(DEFS);
const originOf = (id) => new THREE.Vector3(6000 + IDS.indexOf(id) * 400, 0, 6000);

export function createInteriors({ physics, world, player, followCam, postfx, tod, hud, makeNpc, getAvatar, getPartnerRoot, getPartner, getCoop, quality, actions = {} }) {
  const doors = world.city.doors;
  const built = new Map();
  const trips = new Map();
  const fade = createFade();
  let inside = null; // {id, def, scene, origin, door}
  let seated = null; // {seat, idx}
  let busy = false;
  const _v = new THREE.Vector3();

  function build(id) {
    if (built.has(id)) return built.get(id);
    const t0 = performance.now();
    const origin = originOf(id);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0d0a14');
    scene.environment = world.scene.environment;
    const content = new THREE.Group();
    content.position.copy(origin);
    scene.add(content);
    const b = createBuilder(origin);
    const ctx = { makeNpc, quality, physics };
    const def = DEFS[id].build(content, b, ctx);
    b.build(content);
    b.colliders(physics);
    if (def.castShadows) content.traverse((o) => o.isMesh && !o.material.transparent && (o.castShadow = true));
    if (def.provider) providers.push((local, inId, seat) => (inId === id ? def.provider(local, inId, seat) : []));
    // qabulxona xodimi (ofis)
    if (def.receptionist && makeNpc) {
      const r = makeNpc(31337, { gender: 'f', top: 1 });
      if (r) {
        content.add(r.root);
        const p = new THREE.Vector3(def.receptionist.x, 0, def.receptionist.z);
        const prev = def.update;
        def.update = (dt, local) => {
          prev?.(dt, local);
          r.update(dt, { position: p, yaw: def.receptionist.yaw, speed: 0, grounded: true, airborne: 0 });
        };
      }
    }
    const nur = def.nur ? nurHajm(content, origin, def.nur) : null;
    if (nur) {
      nur.birinchi = nur.pishir();
      def.nurYangila = nur.pishir;
    }
    const it = { id, def, scene, content, origin, ctx, nur };
    if (id === 'home') it.doors = apartmentDoors(it, player, getAvatar, getPartner, () => aptAccess, (s,ms) => hud.toast(s,ms));
    if (LIFTS[id]) {
      it.lift = createLift(it,player,getAvatar,getCoop,hud);
      if (trips.has(id)) it.lift.receive(trips.get(id));
    }
    built.set(id, it);
    console.info(`[interyer] ${id}: ${Math.round(performance.now() - t0)} ms`);
    return it;
  }

  let aptAccess = false;
  /** Lokal (interyer) → dunyo koordinata */
  const toWorld = (it, p) => new THREE.Vector3(it.origin.x + p.x, it.origin.y + (p.y || 0), it.origin.z + p.z);

  function teleportLocal(it, p) {
    const w = toWorld(it, p);
    player.teleport({ x: w.x, y: w.y + 0.02, z: w.z });
    player.setYaw(p.yaw ?? 0);
    followCam.setBehind(p.yaw ?? 0, 0.12);
  }

  function activeScene() {
    return inside ? inside.scene : world.scene;
  }

  /** Soya hajmi tayyor bo'lguncha qorong'i ekranda kutamiz (ko'pi bilan 2.5 s) */
  const nurKut = (it) => Promise.race([it.nur?.birinchi, new Promise((r) => setTimeout(r, 2500))]);

  let ulaT = 0;
  function moveCharacters(dt = 0) {
    const sc = activeScene();
    const me = getAvatar()?.root;
    if (me && me.parent !== sc) sc.add(me);
    const pr = getPartnerRoot();
    if (pr && pr.parent !== sc) sc.add(pr);
    // personajlar ham xona soyasini oladi (kiyim almashsa, yangi material ham ulanadi)
    if (inside && (ulaT -= dt) <= 0) {
      ulaT = 1;
      if (me) nurUlaHamma(me);
      if (pr) nurUlaHamma(pr);
    }
  }

  async function enter(door) {
    if (busy || inside) return;
    busy = true;
    chal(door.id === 'home' ? 'ochil' : 'shishaEshik', 0.6);
    await fade.out();
    const it = build(door.id);
    await nurKut(it);
    await isitgich?.(it.scene);
    inside = { ...it, door };
    followCam.setIndoor(true);
    postfx.setScene(it.scene);
    moveCharacters();
    teleportLocal(it, it.def.spawn);
    hud.toast(DEFS[door.id].label, 1800);
    if (door.id === 'market' || door.id === 'cafe') chal('qongiroq', 0.7);
    await fade.in();
    busy = false;
  }

  /** Interyerga to'g'ridan-to'g'ri kirish (eshiksiz): masalan o'yin uyda boshlanadi */
  async function enterAt(id, p, { fadeIn = false } = {}) {
    const door = doors.find((d) => d.id === id);
    if (!door) return false;
    if (inside) {
      if (inside.id === id) {
        teleportLocal(inside, p);
        return true;
      }
      return false;
    }
    busy = true;
    if (fadeIn) await fade.out(1);
    const it = build(id);
    await nurKut(it);
    inside = { ...it, door };
    followCam.setIndoor(true);
    postfx.setScene(it.scene);
    moveCharacters();
    teleportLocal(it, p);
    if (fadeIn) await fade.in(500);
    busy = false;
    return true;
  }

  async function exit() {
    if (busy || !inside) return;
    busy = true;
    standUp(false);
    if (!shaharYuklandi()) {
      hud.toast("🏙 Shahar yuklanmoqda, bir oz kuting…", 30000);
      await Promise.race([shaharTayyor(), new Promise((r) => setTimeout(r, 40000))]);
      hud.toast('🏙 Shahar tayyor', 1500);
    }
    await chiqishgaTayyorla();
    await fade.out();
    const d = inside.door;
    chal(inside.id === 'home' ? 'yopil' : 'shishaEshik', 0.6);
    inside = null;
    followCam.setIndoor(false);
    postfx.setScene(world.scene);
    moveCharacters();
    const yaw = Math.atan2(d.nx, d.nz);
    player.teleport({ x: d.x + d.nx * 0.8, y: 0.17, z: d.z + d.nz * 0.8 });
    player.setYaw(yaw);
    followCam.setBehind(yaw, 0.12);
    await fade.in();
    busy = false;
  }

  async function teleport(p) {
    if (!inside) return;
    busy = true;
    await fade.out(250);
    teleportLocal(inside, p);
    await fade.in(250);
    busy = false;
  }

  // ---------------------------------------------------------------- o'tirish / yotish
  let partnerCode = '';
  function seatTaken(idx) {
    if (!partnerCode.startsWith(`seat:${inside.id}:`)) return false;
    const j = Number(partnerCode.split(':')[2]);
    if (j === idx) return true;
    const a = inside.def.seats[idx];
    const b = inside.def.seats[j];
    return !!(a && b && ((a.blocks || []).includes(b.key) || (b.blocks || []).includes(a.key)));
  }

  function sit(idx) {
    seated = { idx, seat: inside.def.seats[idx] };
    player.setEnabled(false);
  }

  function standUp(snap = true) {
    if (!seated) return;
    const s = seated.seat;
    seated = null;
    getAvatar()?.applyLie?.(0);
    if (snap && inside) {
      // o'rindiq oldiga, karavotdan — yoniga, divandan (yotgan bo'lsa) — oldiga turamiz
      const floorY = s.lie ? s.y - (s.bed ? 0.55 : 0.38) : s.y;
      const p = s.standAt
        ? { x: s.standAt.x, z: s.standAt.z, y: floorY, yaw: s.standAt.yaw }
        : s.bed
          ? { x: s.x + s.side * 0.98, z: s.z + 0.1, y: floorY, yaw: s.yaw + Math.PI + s.side * 0.35 } // karavot yonida, unga qarab: kamera xona tomonda
        : s.lie
          ? { x: s.x + Math.cos(s.yaw) * s.side * 1.3, z: s.z - Math.sin(s.yaw) * s.side * 1.3, y: floorY, yaw: s.yaw }
          : { x: s.x + Math.sin(s.yaw) * 0.65, z: s.z + Math.cos(s.yaw) * 0.65, y: s.y, yaw: s.yaw };
      teleportLocal(inside, p);
    }
    player.setEnabled(true);
  }

  /** Mening pozam (o'tirgan/yotgan bo'lsam) */
  function myPose() {
    if (!seated || !inside) return null;
    const s = seated.seat;
    const pos = toWorld(inside, s);
    if (seated.offset) pos.add(seated.offset);
    return { position: pos, yaw: s.yaw, seatY: s.h, lie: !!s.lie, sideLie: Number(s.sideLie) || 0, seat: s };
  }

  // ---------------------------------------------------------------- o'zaro ta'sir
  const api = {
    exit,
    teleport,
    openWardrobe: () => actions.openWardrobe?.(),
    openMenu: (kind,target) => actions.openMenu?.(kind,target),
  };

  const providers = [];
  function interactions() {
    if (busy) return [];
    const extra = () => {
      if (!inside) return [];
      const local = _v.copy(player.state.position).sub(inside.origin);
      return providers.flatMap((f) => f(local, inside.id, seated?.seat || null));
    };
    const p = player.state.position;
    if (!inside) {
      if (!player.enabled) return [];
      for (const d of doors) {
        if (Math.hypot(p.x - d.x, p.z - d.z) < 1.9 && p.y < 1.5) return [{ id: 'door-' + d.id, label: `Kirish: ${d.label}`, run: () => enter(d) }];
      }
      return [];
    }
    if (seated) return [{ id: 'stand', label: seated.seat.lie ? "O'rnidan turish" : 'Turish', run: () => standUp() }, ...extra()];
    const seatOpts = [];
    const list = extra();
    const local = _v.copy(p).sub(inside.origin);
    if (inside.lift) list.unshift(...inside.lift.interactions(local));
    if (inside.doors) list.unshift(...inside.doors.interactions(local));
    for (const s of inside.def.spots) {
      if (s.kind === 'menu' && !actions.openMenu) continue;
      if (s.kind === 'shop' && !actions.openWardrobe) continue;
      if (Math.abs(local.y - s.y) < 1.4 && Math.hypot(local.x - s.x, local.z - s.z) < s.r) list.push({ id: `spot-${s.label()}`, label: s.label(), point: s.kind==='menu' ? new THREE.Vector3(s.x,s.y+1,s.z).add(inside.origin) : null, run: () => s.run(api) });
    }
    // eng yaqin bo'sh o'tirish va yotish joyi (divanda ikkalasi ham taklif qilinadi)
    for (const lie of [false, true]) {
      let best = -1;
      let bd = lie ? 1.3 : 1.1;
      inside.def.seats.forEach((s, i) => {
        if (!!s.lie !== lie || Math.abs(local.y - s.y) > 1.2 || seatTaken(i)) return;
        const d = Math.hypot(local.x - s.x, local.z - s.z);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best >= 0) {
        const st = inside.def.seats[best];
        const label = lie ? (st.sofa ? '🛋 Divanda yotish' : '🛏 Yotish') : st.sofa ? "🛋 Divanga o'tirish" : "🪑 O'tirish";
        seatOpts.push({ id: 'seat' + best, label, run: () => sit(best) });
      }
    }
    const score=o=>{
      const dx=o.point.x-p.x,dz=o.point.z-p.z;
      const d=Math.hypot(dx,dz);
      const facing=(dx*Math.sin(player.state.yaw)+dz*Math.cos(player.state.yaw))/Math.max(.001,d);
      return d-.73*facing;
    };
    const targets=list.filter(o=>o.point).sort((a,b)=>score(a)-score(b));
    const choices=list.filter(o=>!o.point);
    if(targets.length){
      const first=targets[0];
      const same=targets.filter(o=>o.point.distanceTo(first.point)<.01);
      if(same.length>1){
        const run=first.run;
        first.run=async()=>{
          const v=await showMenu({title:'Tanlang',items:same.map((o,i)=>({label:o.label,value:String(i)}))});
          if(v!=null)(v==='0'?run:same[Number(v)].run)();
        };
      }
      choices.push(first);
    }
    return [...seatOpts,...choices];
  }

  function update(dt) {
    // derazadagi osmon rangi kun/tunga qarab
    const n = tod.state.night;
    materials().sky.color.setRGB(0.61 * (1 - n) + 0.05 * n, 0.77 * (1 - n) + 0.08 * n, 0.91 * (1 - n) + 0.2 * n);
    if (!inside) return void (nurUniform.uNurOn.value = 0);
    moveCharacters(dt);
    inside.nur ? inside.nur.ol(dt) : (nurUniform.uNurOn.value = 0);
    const local = _v.copy(player.state.position).sub(inside.origin);
    const cam = _c.copy(world.camera.position).sub(inside.origin);
    inside.def.update?.(dt, local, { tod, cam, ...updateExtra });
    inside.doors?.update(dt, local);
    inside.lift?.update(dt, local);
  }
  const updateExtra = {};
  let isitgich = null; // xona shaderlarini parda ortida tayyorlaydi
  const _c = new THREE.Vector3();
  let partnerOffset = null;

  return {
    update,
    interactions,
    myPose,
    standUp,
    get inside() { return inside ? inside.id : null; },
    get origin() { return inside?.origin; },
    /** Uy ichida: uy holati va mebeli (qadam gilamdami, parketdami) */
    get uy() { return inside?.id === 'home' ? inside.ctx.home : null; },
    /** Lift kabinasi ichidami (aks-sado uchun) */
    get liftda() { return !!inside?.lift?.ichida; },
    get seated() { return !!seated; },
    get busy() { return busy; },
    /** Ichkarida bo'lsam: tashqi dunyo shu nuqta atrofida "yashaydi" (eshik oldi) */
    get outsideFocus() { return inside ? new THREE.Vector3(inside.door.x, 0, inside.door.z) : null; },
    actionCode: () => (seated && inside ? `seat:${inside.id}:${seated.idx}` : ''),
    setPartnerCode: (c) => (partnerCode = String(c || '').split('|')[0]),
    /** Sherik shu interyerdagi o'rindiqda bo'lsa, uning pozasi */
    partnerSeat(code) {
      code = String(code || '').split('|')[0]; // 'seat:home:3|cuddle' — qo'shimcha poza belgisi
      if (!code.startsWith('seat:')) return null;
      const [, id, n] = code.split(':');
      const it = built.get(id) || (DEFS[id] ? build(id) : null);
      const s = it?.def.seats[Number(n)];
      if (!s) return null;
      const pos = toWorld(it, s);
      if (partnerOffset) pos.add(partnerOffset);
      return { position: pos, yaw: s.yaw, seatY: s.h, lie: !!s.lie, sideLie: Number(s.sideLie) || 0, seat: s };
    },
    activeScene,
    enterAt,
    sit,
    /** O'rindiqdagi siljish (masalan divanda bag'riga bosib o'tirganda bir-biriga yaqinlashish) */
    setSeatOffset(v) {
      if (seated) seated.offset = v ? new THREE.Vector3(v.x, v.y || 0, v.z) : null;
    },
    setPartnerOffset: (v) => (partnerOffset = v ? new THREE.Vector3(v.x, v.y || 0, v.z) : null),
    get seat() { return seated ? { ...seated.seat, idx: seated.idx } : null; },
    ctxOf: (id) => (DEFS[id] ? build(id).ctx : null),
    defOf: (id) => (DEFS[id] ? build(id).def : null),
    toWorld: (id, p) => toWorld(build(id), p),
    exit,
    teleportLocal: (p) => inside && teleportLocal(inside, p),
    onServer(m) {
      if (m.t !== 'lift' || !Object.hasOwn(LIFTS,m.building)) return false;
      trips.set(m.building,m);
      built.get(m.building)?.lift?.receive(m);
      return true;
    },
    get lift(){return inside?.lift},
    doorInput: () => inside?.doors?.approach() ?? inside?.lift?.approach(),
    updateExtra,
    setIsitgich: (f) => (isitgich = f),
    FLOOR_H,
    fade,
    addProvider: (f) => providers.push(f),
    sceneOf: (id) => built.get(id)?.scene || null,
    setAptAccess(v) {
      aptAccess = !!v;

    },
  };
}
