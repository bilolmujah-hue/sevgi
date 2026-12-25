import './ui/styles.css';
import { installHeightFog } from './world/fog.js';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { initTelegram, requestFullscreen, onActiveChange, telegramInfo, getRoomParam } from './core/telegram.js';
import { resolveQuality, isMobile, QUALITY } from './core/quality.js';
import { createRenderer } from './core/renderer.js';
import { createLoop } from './core/loop.js';
import { createStats } from './core/stats.js';
import { createInput } from './core/input.js';
import { createPhysics } from './core/physics.js';
import { createPostFx } from './core/postfx.js';
import { createAdaptiveQuality } from './core/adaptive.js';
import { foto4k, yukla } from './core/foto4k.js';
import { fonniOch, shaharTayyor } from './core/navbat.js';
import { isit, isitXona } from './core/isitish.js';
import { createHud } from './ui/hud.js';
import { createTimeOfDay } from './world/timeOfDay.js';
import { createCityWorld } from './world/cityWorld.js';
import { loadCarModels } from './vehicles/models.js';
import { createPlayerController } from './player/controller.js';
import { createFollowCamera } from './player/camera.js';
import { createPlaceholderAvatar } from './player/placeholder.js';
import { createCharacter } from './player/character.js';
import { createAvatarRig } from './player/avatar/apply.js';
import { loadRocketbox, createRocketboxCharacter } from './player/avatar/rocketbox.js';
import { createAvatarLibrary } from './player/avatar/library.js';
import { randomAvatar } from './player/avatar/random.js';
import { normalizeAvatar, juftlik } from './player/avatar/options.js';
import { createAssetLoader } from './core/assets.js';
import { startSession, saveAvatar } from './net/api.js';
import { createCreator } from './ui/creator.js';
import { createSettings } from './ui/settings.js';
import { createCoop } from './net/coop.js';
import { createCoopUi } from './ui/coop.js';
import { createGestureUi } from './ui/gesture.js';
import { createInteract } from './ui/interact.js';
import { createVehicles } from './vehicles/index.js';
import { createInteriors } from './interiors/index.js';
import { createEconomy } from './economy/index.js';
import { createLife } from './economy/life.js';
import { createHomeLife } from './home/life.js';
import { createAmbience } from './audio/ambience.js';
import { tovushYangila, tovushHolati } from './audio/tovush.js';

installHeightFog(); // materiallar kompilyatsiya qilinishidan oldin

const loading = window.__yuklash;
const kochada = new URLSearchParams(location.search).has('street'); // test: ko'chada boshlash

async function boot() {
  const quality = resolveQuality();
  const canvas = document.getElementById('game');
  const gfx = createRenderer(canvas, quality);
  const { renderer } = gfx;
  renderer.info.autoReset = false; // composer bir kadrda bir necha marta chizadi: o'zimiz tozalaymiz
  initTelegram({ onViewportChange: () => gfx.resize() });
  loading.progress(0.15);

  // Fizika (wasm), sessiya (server) va personaj fayllari parallel yuklanadi
  const assets = createAssetLoader((p) => {
    loading.progress(0.15 + p * 0.45);
  });
  const sessionP = startSession();
  // Juftlik: fotorealistik modellar (A5). Yuklanmasa oldingi modellar bilan davom etadi (?eski — sinov uchun)
  const rbP = new URLSearchParams(location.search).has('eski')
    ? null
    : loadRocketbox(assets.loadGLTF, renderer, quality).catch((e) => {
        console.warn('Juftlik modeli yuklanmadi, oldingi model ishlatiladi', e);
        return null;
      });
  const charP = (async () => {
    const manifest = await (await fetch('models/manifest.json')).json();
    const [anim, kerak] = [assets.loadGLTF('models/anims/base.glb'), createAvatarLibrary(assets.loadGLTF, manifest, !rbP)];
    let lib = await kerak;
    if (rbP && !(await rbP)) lib = await createAvatarLibrary(assets.loadGLTF, manifest); // zaxira: oldingi to'liq modellar
    return { genders: lib.genders, anim: await anim, lib };
  })().catch((e) => {
    console.warn("Personaj yuklanmadi, vaqtinchalik ko'rinish ishlatiladi", e);
    return null;
  });
  const carP = loadCarModels().catch((e) => console.warn('Mashina modellari yuklanmadi, soddasi ishlatiladi', e));
  const physics = await createPhysics();
  const charFiles = await charP;
  const rb = await rbP;
  await carP;
  juftlik.on = !!rb;
  const session = await sessionP;
  loading.progress(0.6);

  const tod = createTimeOfDay();
  const world = createCityWorld(physics, quality, renderer, tod, {
    avatarLib: charFiles?.lib ?? null,
    animGltf: charFiles?.anim ?? null,
    npcGenders: charFiles ? charFiles.genders : ['f'],
  });
  if (kochada) {
    fonniOch();
    await world.ready; // daraxtlar (Web Worker) tayyor bo'lsin
  }
  loading.progress(0.75);
  const sp = world.spawn;
  const player = createPlayerController(physics, sp);
  player.setYaw(sp.yaw);
  // O'yinchi personajlari: har bir mavjud jins uchun bitta (yaratish ekranida almashtiriladi)
  const models = {};
  let avatar;
  let myAvatar = null;
  if (charFiles) {
    for (const g of charFiles.genders) {
      if (rb) {
        models[g] = createRocketboxCharacter(rb, g);
        models[g].character.root.visible = false;
        world.scene.add(models[g].character.root);
        continue;
      }
      const c = charFiles.lib.chars[g];
      const character = createCharacter(c.full, [charFiles.anim], { model: cloneSkinned(c.full.scene), height: c.meta.height, modelHeight: c.meta.modelHeight });
      const rig = createAvatarRig(character, { lib: charFiles.lib, gender: g });
      character.root.visible = false;
      world.scene.add(character.root);
      models[g] = { character, rig };
    }
  }
  const useAvatar = (a) => {
    myAvatar = normalizeAvatar(a);
    if (!models[myAvatar.gender]) myAvatar.gender = Object.keys(models)[0];
    for (const [g, m] of Object.entries(models)) m.character.root.visible = g === myAvatar.gender;
    avatar = models[myAvatar.gender].character;
    models[myAvatar.gender].rig.apply(myAvatar);
    world.people.reserve([myAvatar]); // hech bir piyoda o'yinchiga o'xshamasin
  };
  const testSeed = parseInt(new URLSearchParams(location.search).get('avatarTest'), 10);
  let needCreator = false;
  if (!charFiles) avatar = createPlaceholderAvatar(world.scene);
  else if (Number.isFinite(testSeed)) useAvatar(randomAvatar(testSeed, charFiles.genders));
  else if (session.avatar) useAvatar(session.avatar);
  else {
    useAvatar(randomAvatar(Date.now() & 0xffff, charFiles.genders)); // vaqtincha: yaratish ekrani ochiladi
    needCreator = true;
  }
  const followCam = createFollowCamera(world.camera, physics, player.collider);
  followCam.setBehind(sp.yaw);
  const input = createInput(canvas);
  const hud = createHud({ onJump: () => input.pressJump() });
  hud.setTouchMode(isMobile);
  const interact = createInteract();
  const vehicles = createVehicles({
    world, physics, player, input, hud, camera: world.camera, quality, tod, followCam,
    getMyId: () => session.chatId || 'solo',
  });
  world.setObstacleSource((list) => {
    if (vehicles.occupied) list.length = 0; // o'yinchi mashinada: mashinaning o'zi to'siq sifatida qo'shiladi
    return vehicles.obstacles(list);
  });
  world.setCarSource(() => vehicles.movingCars());
  const postfx = createPostFx(renderer, world.scene, world.camera, quality);
  gfx.onResize((w, h) => postfx.setSize(w, h));
  // Interyerlardagi NPC'lar (ofitsiant, qabulxona): piyodalar modeli + noyob ko'rinish
  const makeNpc = (seed, patch = {}) => {
    if (!charFiles) return null;
    const g = charFiles.lib.chars[patch.gender] ? patch.gender : charFiles.genders[0];
    const c = charFiles.lib.chars[g];
    const ch = createCharacter(c.lod, [charFiles.anim], { model: cloneSkinned(c.lod.scene), height: c.meta.height - 0.02, modelHeight: c.meta.modelHeight });
    createAvatarRig(ch, { lib: charFiles.lib, gender: g, lod: true, castShadow: false }).apply({ ...randomAvatar(seed, [g]), ...patch, gender: g });
    return ch;
  };
  let coopRef = null;
  let lifeRef = null;
  const economy = createEconomy({ getRoomId: () => coopRef?.roomId || '' });
  let homeRef = null;
  const interiors = createInteriors({
    physics, world, player, followCam, postfx, tod, hud, makeNpc, quality,
    getAvatar: () => avatar,
    getPartnerRoot: () => coopRef?.partner?.character.root,
    getCoop: () => coopRef,
    getPartner: () => coopRef?.partnerOnline ? coopRef.partner?.character : null,
    actions: {
      openWardrobe: () => openCreator(false, { shop: true, price: economy.state.online ? (o, n) => economy.clothCost(o, n) : null }),
      openMenu: (kind,target) => /^(goods:|furniture:|checkout$)/.test(kind) ? homeRef?.store(kind,target) : (kind === 'gift' ? homeRef?.giftShop() : lifeRef?.openMenu(kind)),
    },
  });
  canvas.addEventListener('click', e => interiors.lift?.click(e, world.camera));
  const creator = charFiles
    ? createCreator({
        renderer,
        models,
        onSave: async (a, { shop } = {}) => {
          if (shop && economy.state.online) {
            // kiyim do'koni: narxni server hisoblaydi va pulni yechadi
            try {
              const d = await economy.buyClothes(normalizeAvatar(a));
              useAvatar(d.avatar);
              if (d.cost) hud.toast(`🛍 Xarid: ${economy.fmt(d.cost)}`, 2500);
              return { ok: true };
            } catch (e) {
              return { error: e.message };
            }
          }
          const res = await saveAvatar(normalizeAvatar(a));
          if (res.ok) useAvatar(a);
          return res;
        },
      })
    : null;
  let paused = false;
  const openCreator = async (firstRun, opts = {}) => {
    if (!creator) return;
    if (!firstRun && !opts.shop && economy.state.online) opts.price = (o, n) => economy.clothCost(o, n); // kiyim bo'limi yashirinadi
    paused = true;
    const hudEl = document.getElementById('hud');
    hudEl.hidden = true; // soat, ⚙, tugmalar yaratish ekrani ustida ko'rinmasin
    await creator.show(myAvatar, { firstRun, ...opts });
    useAvatar(creator.avatar);
    hudEl.hidden = false;
    paused = false;
  };
  const settings = createSettings({ quality, onEditAvatar: () => openCreator(false), onOpenChange: (v) => (paused = v), onFoto: async () => {
    loop.stop(); // kadr oralig'ida o'lcham almashmasin
    try {
      const f = await foto4k({ gfx, camera: world.camera, postfx });
      yukla(f.blob, `sevgi-shahri-4k-${Date.now()}.png`);
      hud.toast(`📷 4K foto saqlandi (${f.w}×${f.h})`, 3000);
      return f;
    } catch (e) {
      hud.toast(e.message, 3000);
    } finally {
      loop.start();
    }
  } });

  // ---------------------------------------------------------------- birga o'ynash
  const coopUi = createCoopUi(hud);
  const gestureUi = createGestureUi((name) => avatar.gesture?.(name));
  let dancePromise = null;
  const coop = charFiles
    ? createCoop({
        player,
        ui: coopUi,
        benches: world.city.benches,
        vehicles,
        interiors,
        onServer: (m) => interiors.onServer(m) || homeRef?.onServer(m) || lifeRef?.onServer(m),
        onHome: (d) => homeRef?.onHome(d),
        partnerPose: (ch, code, dt) => homeRef?.partnerPose(ch, code, dt),
        placesPartner: true, // uyda mezbon va mehmon joyi alohida (home/life.js)
        getMyCharacter: () => avatar,
        loadDance: () => (dancePromise ??= assets.loadGLTF('models/anims/dance.glb')),
        addDanceTo: (g) => {
          for (const m of Object.values(models)) m.character.addAnimations(g);
          coop.partner?.character.addAnimations(g);
        },
        createPartner: (partnerAvatar, ism) => {
          const a = partnerAvatar ? normalizeAvatar(partnerAvatar) : randomAvatar(ism.length * 7919, charFiles.genders);
          const g = models[a.gender] ? a.gender : charFiles.genders[0];
          if (rb) {
            const made = createRocketboxCharacter(rb, g);
            made.rig.apply(a);
            made.character.root.add(nameTag(ism));
            world.scene.add(made.character.root);
            return { ...made, gender: g };
          }
          const c = charFiles.lib.chars[g];
          const character = createCharacter(c.full, [charFiles.anim], { model: cloneSkinned(c.full.scene), clips: models[g].character.clips, height: c.meta.height, modelHeight: c.meta.modelHeight });
          const rig = createAvatarRig(character, { lib: charFiles.lib, gender: g });
          rig.apply({ ...a, gender: g });
          character.root.add(nameTag(ism));
          world.scene.add(character.root);
          return { character, rig, gender: g };
        },
      })
    : null;
  coopUi.bind(coop);
  coopRef = coop;
  const life = createLife({ economy, world, player, vehicles, interiors, hud, coop, makeNpc, fade: interiors.fade });
  lifeRef = life;
  interiors.addProvider((local, id, seat) => life.interiorActions(local, id, seat));
  // uy hayoti: o'yin o'z uyida boshlanadi (birga o'ynaganda — taklif qilganning uyida)
  const homeLife = createHomeLife({
    economy, interiors, player, coop, hud, tod, renderer, camera: world.camera, postfx, fade: interiors.fade, quality, canvas,
    getAvatar: () => avatar,
    getMyAvatar: () => myAvatar,
    previewAvatar: (a) => models[myAvatar.gender]?.rig.apply({ ...normalizeAvatar(a), gender: myAvatar.gender }),
    setMyAvatar: (a) => useAvatar(a),
  });
  homeRef = homeLife;
  life.setHome(homeLife);
  const ambience = createAmbience();
  economy.refresh();
  const roomId = session.room || getRoomParam(); // brauzerda parol bilan kirilgan xona; start_param, ?room= yoki hash (qaysi yo'l bilan ochilganidan qat'i nazar)
  if (session.offline && session.reason !== 'telegram') hud.toast(`${session.error}. Saqlash faqat shu qurilmada.`, 5000);
  let oldSahna = null;
  const adaptive = createAdaptiveQuality({
    quality,
    mobile: isMobile,
    applyScale: (s) => gfx.setScale(s),
    onTierDrop: (tier) => hud.toast(`Grafika keyingi safar "${QUALITY[tier].label}" rejimda ochiladi`),
    shed: () => postfx.shed(),
  });
  loading.progress(0.85);

  const stats = createStats(
    renderer,
    document.getElementById('stats'),
    () =>
      `${quality.label}${quality.auto ? ' (avto)' : ''}  pr ${renderer.getPixelRatio().toFixed(2)}  x${adaptive.scale}\n` +
      `${telegramInfo()}\n` +
      `soat ${tod.clock}  tun ${tod.state.night.toFixed(2)}  ${player.state.speed.toFixed(1)} m/s`,
  );

  gfx.resize(world.camera);
  window.addEventListener('resize', () => gfx.resize());

  window.addEventListener('pointerdown', requestFullscreen, { once: true });
  window.addEventListener('pointerdown', (e) => hud.setTouchMode(e.pointerType !== 'mouse'));
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  let frameDt = 0;
  // Kamera turi almashganda (yotish, turish, ko'zgu, mashina) kadr sakramaydi: 0.55 s silliq o'tadi
  const kam = { tur: '', q: 1, p: new THREE.Vector3(), r: new THREE.Quaternion(), op: new THREE.Vector3(), or: new THREE.Quaternion(), sahna: null };
  function kamOtish(dt, tur) {
    const c = world.camera;
    if (tur !== kam.tur || interiors.inside !== kam.sahna) {
      const yaqinmi = kam.sahna === interiors.inside && kam.op.distanceTo(c.position) < 6;
      if (yaqinmi && kam.tur) { kam.p.copy(kam.op); kam.r.copy(kam.or); kam.q = 0; } else kam.q = 1;
      kam.tur = tur;
      kam.sahna = interiors.inside;
    }
    if (kam.q < 1) {
      kam.q = Math.min(1, kam.q + dt / 0.55);
      const k = kam.q * kam.q * (3 - 2 * kam.q);
      c.position.lerpVectors(kam.p, c.position, k);
      c.quaternion.slerpQuaternions(kam.r, c.quaternion, k);
      c.updateMatrixWorld();
    }
    kam.op.copy(c.position);
    kam.or.copy(c.quaternion);
  }
  const camDir = new THREE.Vector3();
  const loop = createLoop(renderer, {
    update(dt, t) {
      frameDt = dt;
      if (creator?.isOpen) {
        creator.update(dt);
        return;
      }
      if (paused) return;
      const inp = input.poll();
      const inCar = vehicles.occupied;
      const handYaw=homeLife.hands.approach(!!(inp.move.x || inp.move.y || inp.jump));
      const doorYaw = !inp.move.x && !inp.move.y ? handYaw ?? interiors.doorInput() : null;
      if (coop?.inputLocked() || inCar || interiors.seated || interiors.busy || homeLife.decorActive) {
        player.setInput({ ...inp, move: { x: 0, y: 0 }, jump: false, run: false }, followCam.forwardYaw());
      } else if (doorYaw != null) player.setInput({move:{x:0,y:1},run:false}, doorYaw);
      else player.setInput(inp, followCam.forwardYaw());
      const alpha = physics.step(dt);
      player.interpolate(alpha);
      vehicles.update(dt, alpha);
      const seat = vehicles.mySeat() || interiors.myPose();
      if (seat) {
        // o'yinchi tanasi mashina bilan birga (sherikka yuboriladigan pozitsiya ham shu)
        player.teleport({ x: seat.position.x, y: seat.position.y, z: seat.position.z });
        player.setYaw(seat.yaw);
        player.interpolate(1);
      }
      coop?.update(dt);
      const fs = coop?.followSpeed();
      if (seat) avatar.update(dt, { position: seat.position, yaw: seat.yaw, speed: 0, grounded: true, airborne: 0 });
      else avatar.update(dt, fs == null ? player.state : { ...player.state, speed: fs, grounded: true, airborne: 0 });
      coop?.applyMyPose(dt, avatar);
      if (seat) {
        avatar.applySit?.(seat.lie ? 0 : 1, seat.seatY);
        avatar.applyLie?.(seat.lie ? 1 : 0, seat.sideLie, !!seat.seat?.bed);
      } else avatar.applyLie?.(0);
      homeLife.applyMyPose(avatar, dt);
      if (inCar || (avatar.alive?.gestureName === 'wave' && !player.state.grounded)) avatar.gesture?.(null);
      if (coop) coop.finishPoses(dt, avatar);
      else avatar.applyGesture?.(dt);
      gestureUi.update(avatar.alive?.gestureName);
      coopUi.update();
      followCam.setLying(seat?.lie ? seat : null);
      const kamTur = vehicles.updateCamera(dt) ? 'mashina' : homeLife.updateCamera(dt, world.camera) ? 'uy' : (followCam.update(dt, player.state, inp), seat?.lie ? 'yot' : seat ? 'otir' : 'yur');
      kamOtish(dt, kamTur);
      if (avatar.root) avatar.root.visible = !vehicles.hideSelf;
      interiors.update(dt);
      world.camera.getWorldDirection(camDir);
      life.update(dt, Math.atan2(camDir.x, camDir.z));
      homeLife.update(dt);
      tovushYangila(dt, { camera: world.camera, avatar, sherik: coop?.partnerOnline ? coop.partner?.character : null, joy: interiors.inside, origin: interiors.origin, home: interiors.uy, liftda: interiors.liftda, jim: inCar || !!seat });
      ambience.update(dt, { isInside: !!interiors.inside, openAir: homeLife.openAir(), n: tod.state.night });
      interact.set(homeLife.decorActive || homeLife.hands.active ? [] : interiors.inside ? interiors.interactions() : [...vehicles.interactions(), ...interiors.interactions()],world.camera,homeLife.cameraBusy);

      tod.update(dt);
      world.update(dt, t, interiors.outsideFocus ?? vehicles.focus ?? player.state.position);
      renderer.toneMappingExposure = tod.state.exposure * (interiors.inside ? 1 + 0.08 * tod.state.night : 1); // kechqurun xonada ko'z moslashadi
      postfx.setBloom(tod.state.bloom, 0.9 - tod.state.night * 0.25);
      postfx.setFocus(world.camera.position.distanceTo(avatar.root?.position ?? player.state.position) + 0.2);
      hud.setClock(tod.clock, tod.state.label);

      stats.update(dt);
      if (!window.__shaharIsidi && !noHome) adaptive.kut(3); // shahar hali fonda tayyorlanyapti
      if (oldSahna !== interiors.inside) adaptive.kut(4);
      oldSahna = interiors.inside;
      adaptive.update(dt);
      input.endFrame();
    },
    render() {
      renderer.info.reset();
      if (creator?.isOpen) creator.draw();
      else postfx.render(frameDt);
    },
  });
  onActiveChange((active) => (active ? loop.start() : loop.stop()));

  // Test va debug uchun (?debug bilan Playwright skriptlari ishlatadi)
  window.__sevgi = { tovushHolati, postfx, gfx, quality, player, physics, input, tod, world, renderer, followCam, vehicles, interact, interiors, economy, life, homeLife, get avatar() { return avatar; }, models, creator, session, coop, get myAvatar() { return myAvatar; } };

  if (kochada) renderer.compile(world.scene, world.camera);
  // o'yin uyda boshlanadi: avval mezbon joyida (taklif qilingan bo'lsa — xonaga kirgach mehmon joyi)
  const noHome = kochada;
  if (!noHome) await homeLife.spawn('inviter');
  // uy teksturalari: chiziq bilan kutamiz (sekin internetda ko'pi bilan 8 s, qolgani o'yin ichida keladi)
  const M = THREE.DefaultLoadingManager;
  const uyTayyor = new Promise((ok) => {
    let [n, k] = [1, 0];
    M.onProgress = (_, a, b) => {
      [k, n] = [a, b];
      loading.progress(0.85 + 0.15 * (k / n));
    };
    M.onLoad = ok;
    M.itemStart('uy'); // hozir hech narsa yuklanmayotgan bo'lsa ham onLoad kelsin
    M.itemEnd('uy');
  });
  // kiyimsiz (faqat bosh va qo'l) ko'rinmasin: kiyim albatta kutiladi
  await Promise.race([models[myAvatar?.gender]?.rig.dressed, new Promise((r) => setTimeout(r, 30000))]);
  if (!noHome) await Promise.race([uyTayyor, new Promise((r) => setTimeout(r, 8000))]);
  loop.start();
  requestAnimationFrame(() => loading.done());
  const isitUy = () => isitXona(renderer, interiors.sceneOf('home'), world.camera, postfx.composer);
  interiors.setIsitgich((sahna) => isitXona(renderer, sahna, world.camera, postfx.composer, 4000));
  // shahar endi, fonda; tayyor bo'lgach shaderlari oldindan tuziladi (ko'chaga chiqqanda tutilmasin)
  Promise.race([uyTayyor, new Promise((r) => setTimeout(r, 12000))])
    .then(() => noHome || isitUy())
    .then(() => shaharTayyor())
    .then(() => noHome || isit(renderer, world.scene, world.camera, postfx.composer, { teksturalar: !quality.integr }))
    .then(() => noHome || isitUy()) // shu orada yuklangan jihozlar
    .then(() => (window.__shaharIsidi = true))
    .catch((e) => console.warn('[fon]', e));
  if (needCreator) await openCreator(true);
  let role = 'inviter';
  if (roomId && coop) {
    if (session.offline) hud.toast("Yolg'iz o'ynayapsiz. Birga o'ynash uchun havolani qayta ochib, parolni kiriting", 6000);
    else if (await coop.join(roomId)) {
      role = coop.room.role;
      economy.refresh(); // sherigingiz mulki (birga kirish uchun)
    }
  }
  if (!noHome && role === 'invitee') await homeLife.spawn('invitee', { fadeIn: true }); // sherigim mening oldimda paydo bo'ladi
  await homeLife.start(role);
  if (!noHome) hud.toast(role === 'invitee' ? `🏠 ${coop.room.partner.ism}ning uyidasiz` : '🏠 Uyingizdasiz. Eshikdan podyezd va ko\'chaga chiqasiz', 4000);
}

/** Sherik ismi boshi ustida */
function nameTag(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,16,38,0.72)';
  g.beginPath();
  g.roundRect(8, 8, 240, 48, 24);
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = '600 28px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(`💞 ${text}`.slice(0, 18), 128, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false, fog: false }));
  s.scale.set(1.1, 0.28, 1);
  s.position.y = 2.05;
  s.renderOrder = 10;
  return s;
}

boot().catch((e) => {
  console.error(e);
  loading.error("O'yinni ishga tushirib bo'lmadi. Qurilmangiz WebGL'ni qo'llamasligi mumkin.");
});
