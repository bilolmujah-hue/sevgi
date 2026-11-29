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
import { createAssetLoader } from './core/assets.js';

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

  // Fizika (wasm) va personaj fayllari parallel yuklanadi
  const assets = createAssetLoader((p) => {
    loading.progress(0.15 + p * 0.45);
  });
  const charP = Promise.all([assets.loadGLTF('models/characters/qiz.glb'), assets.loadGLTF('models/anims/base.glb'), assets.loadGLTF('models/characters/qiz_lod.glb')]).catch((e) => {
    console.warn("Personaj yuklanmadi, vaqtinchalik ko'rinish ishlatiladi", e);
    return null;
  });
  const physics = await createPhysics();
  const charFiles = await charP;
  loading.progress(0.6);

  const tod = createTimeOfDay();
  const world = createCityWorld(physics, quality, renderer, tod, { npcGltf: charFiles?.[2] ?? null, animGltf: charFiles?.[1] ?? null });
  loading.progress(0.75);
  const sp = world.spawn;
  const player = createPlayerController(physics, sp);
  player.setYaw(sp.yaw);
  let avatar;
  if (charFiles) {
    const [charGltf, animGltf] = charFiles;
    avatar = createCharacter(charGltf, [animGltf], { height: 1.68 });
    world.scene.add(avatar.root);
  } else {
    avatar = createPlaceholderAvatar(world.scene);
  }
  const followCam = createFollowCamera(world.camera, physics, player.collider);
  followCam.setBehind(sp.yaw);
  const input = createInput(canvas);
  const hud = createHud({ onJump: () => input.pressJump() });
  hud.setTouchMode(isMobile);
  const postfx = createPostFx(renderer, world.scene, world.camera, quality);
  gfx.onResize((w, h) => postfx.setSize(w, h));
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
      postfx.render(frameDt);
    },
  });
  onActiveChange((active) => (active ? loop.start() : loop.stop()));

  // Test va debug uchun (?debug bilan Playwright skriptlari ishlatadi)
  window.__sevgi = { player, physics, input, tod, world, renderer, followCam, avatar };

  renderer.compile(world.scene, world.camera);
  loop.start();
  requestAnimationFrame(() => loading.done());
}

boot().catch((e) => {
  console.error(e);
  loading.error("O'yinni ishga tushirib bo'lmadi. Qurilmangiz WebGL'ni qo'llamasligi mumkin.");
});
