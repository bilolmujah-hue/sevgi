import './ui/styles.css';
import { installHeightFog } from './world/fog.js';
import { initTelegram, requestFullscreen, onActiveChange, telegramInfo } from './core/telegram.js';
import { resolveQuality, isMobile, QUALITY } from './core/quality.js';
import { createRenderer } from './core/renderer.js';
import { createLoop } from './core/loop.js';
import { createStats } from './core/stats.js';
import { createInput } from './core/input.js';
import { createPhysics } from './core/physics.js';
import { createPostFx } from './core/postfx.js';
import { createAdaptiveQuality } from './core/adaptive.js';
import { createLoadingScreen } from './ui/loading.js';
import { createHud } from './ui/hud.js';
import { createTimeOfDay } from './world/timeOfDay.js';
import { createCityWorld } from './world/cityWorld.js';
import { createPlayerController } from './player/controller.js';
import { createFollowCamera } from './player/camera.js';
import { createPlaceholderAvatar } from './player/placeholder.js';
import { createCharacter } from './player/character.js';
import { createAvatarRig } from './player/avatar/apply.js';
import { randomAvatar } from './player/avatar/random.js';
import { normalizeAvatar } from './player/avatar/options.js';
import { createAssetLoader } from './core/assets.js';
import { startSession, saveAvatar } from './net/api.js';
import { createCreator } from './ui/creator.js';
import { createSettings } from './ui/settings.js';

installHeightFog(); // materiallar kompilyatsiya qilinishidan oldin

const loading = createLoadingScreen();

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
  const charP = (async () => {
    const manifest = await (await fetch('models/manifest.json')).json();
    const genders = Object.keys(manifest.characters);
    const [anim, ...gltfs] = await Promise.all([
      assets.loadGLTF('models/anims/base.glb'),
      ...genders.map((g) => assets.loadGLTF('models/' + manifest.characters[g].full)),
      ...genders.map((g) => assets.loadGLTF('models/' + manifest.characters[g].lod)),
    ]);
    const full = {};
    const lod = {};
    genders.forEach((g, i) => {
      full[g] = gltfs[i];
      lod[g] = gltfs[genders.length + i];
    });
    return { genders, anim, full, lod };
  })().catch((e) => {
    console.warn("Personaj yuklanmadi, vaqtinchalik ko'rinish ishlatiladi", e);
    return null;
  });
  const physics = await createPhysics();
  const charFiles = await charP;
  const session = await sessionP;
  loading.progress(0.6);

  const tod = createTimeOfDay();
  const npcGender = charFiles?.genders[0];
  const world = createCityWorld(physics, quality, renderer, tod, {
    npcGltf: charFiles ? charFiles.lod[npcGender] : null,
    animGltf: charFiles?.anim ?? null,
    npcGenders: charFiles ? [npcGender] : ['f'],
  });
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
      const character = createCharacter(charFiles.full[g], [charFiles.anim], { height: 1.68 });
      const rig = createAvatarRig(character); // animatsiyadan oldin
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
  const postfx = createPostFx(renderer, world.scene, world.camera, quality);
  gfx.onResize((w, h) => postfx.setSize(w, h));
  const creator = charFiles
    ? createCreator({
        renderer,
        models,
        onSave: async (a) => {
          const res = await saveAvatar(normalizeAvatar(a));
          if (res.ok) useAvatar(a);
          return res;
        },
      })
    : null;
  let paused = false;
  const openCreator = async (firstRun) => {
    if (!creator) return;
    paused = true;
    const hudEl = document.getElementById('hud');
    hudEl.hidden = true; // soat, ⚙, tugmalar yaratish ekrani ustida ko'rinmasin
    await creator.show(myAvatar, { firstRun });
    useAvatar(creator.avatar);
    hudEl.hidden = false;
    paused = false;
  };
  const settings = createSettings({ quality, onEditAvatar: () => openCreator(false), onOpenChange: (v) => (paused = v) });
  if (session.offline && session.reason !== 'telegram') hud.toast(`${session.error}. Saqlash faqat shu qurilmada.`, 5000);
  const adaptive = createAdaptiveQuality({
    quality,
    applyScale: (s) => gfx.setScale(s),
    onTierDrop: (tier) => hud.toast(`Grafika keyingi safar "${QUALITY[tier].label}" rejimda ochiladi`),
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
  const loop = createLoop(renderer, {
    update(dt, t) {
      frameDt = dt;
      if (creator?.isOpen) {
        creator.update(dt);
        return;
      }
      if (paused) return;
      const inp = input.poll();
      player.setInput(inp, followCam.forwardYaw());
      const alpha = physics.step(dt);
      player.interpolate(alpha);
      avatar.update(dt, player.state);
      followCam.update(dt, player.state, inp);

      tod.update(dt);
      world.update(dt, t, player.state.position);
      renderer.toneMappingExposure = tod.state.exposure;
      postfx.setBloom(tod.state.bloom, 0.9 - tod.state.night * 0.25);
      hud.setClock(tod.clock, tod.state.label);

      stats.update(dt);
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
  window.__sevgi = { player, physics, input, tod, world, renderer, followCam, get avatar() { return avatar; }, models, creator, session, get myAvatar() { return myAvatar; } };

  renderer.compile(world.scene, world.camera);
  loop.start();
  requestAnimationFrame(() => loading.done());
  if (needCreator) openCreator(true);
}

boot().catch((e) => {
  console.error(e);
  loading.error("O'yinni ishga tushirib bo'lmadi. Qurilmangiz WebGL'ni qo'llamasligi mumkin.");
});
