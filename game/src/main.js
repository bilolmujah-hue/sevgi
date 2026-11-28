import './ui/styles.css';
import { initTelegram, requestFullscreen, onActiveChange, telegramInfo } from './core/telegram.js';
import { resolveQuality, isMobile } from './core/quality.js';
import { createRenderer } from './core/renderer.js';
import { createLoop } from './core/loop.js';
import { createStats } from './core/stats.js';
import { createInput } from './core/input.js';
import { createPhysics } from './core/physics.js';
import { createLoadingScreen } from './ui/loading.js';
import { createHud } from './ui/hud.js';
import { createSandbox } from './world/sandbox.js';
import { createPlayerController } from './player/controller.js';
import { createFollowCamera } from './player/camera.js';
import { createPlaceholderAvatar } from './player/placeholder.js';

const loading = createLoadingScreen();

async function boot() {
  const quality = resolveQuality();
  const canvas = document.getElementById('game');
  const { renderer, resize } = createRenderer(canvas, quality);
  let world = null;
  initTelegram({ onViewportChange: () => resize(world?.camera) });
  loading.progress(0.15);

  const physics = await createPhysics();
  loading.progress(0.6);

  world = createSandbox(physics, quality);
  const player = createPlayerController(physics, { x: 0, y: 0, z: 0 });
  const avatar = createPlaceholderAvatar(world.scene);
  const followCam = createFollowCamera(world.camera, physics, player.collider);
  const input = createInput(canvas);
  const hud = createHud({ onJump: () => input.pressJump() });
  hud.setTouchMode(isMobile);
  loading.progress(0.85);

  const stats = createStats(
    renderer,
    document.getElementById('stats'),
    () =>
      `${quality.label}${quality.auto ? ' (avto)' : ''}  pr ${renderer.getPixelRatio()}\n` +
      `${telegramInfo()}\n` +
      `o'yinchi ${player.state.position.x.toFixed(1)}, ${player.state.position.z.toFixed(1)}  ${player.state.speed.toFixed(1)} m/s`,
  );

  const onResize = () => resize(world.camera);
  window.addEventListener('resize', onResize);
  onResize();

  window.addEventListener('pointerdown', requestFullscreen, { once: true });
  window.addEventListener('pointerdown', (e) => hud.setTouchMode(e.pointerType !== 'mouse'));
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  const loop = createLoop(renderer, {
    update(dt, t) {
      const inp = input.poll();
      player.setInput(inp, followCam.forwardYaw());
      const alpha = physics.step(dt);
      player.interpolate(alpha);
      avatar.update(dt, player.state);
      followCam.update(dt, player.state, inp);
      world.update(dt, t, player.state.position);
      stats.update(dt);
      input.endFrame();
    },
    render() {
      renderer.render(world.scene, world.camera);
    },
  });
  onActiveChange((active) => (active ? loop.start() : loop.stop()));

  // Test va debug uchun (?debug bilan Playwright skriptlari ishlatadi)
  window.__sevgi = { player, physics, input };

  renderer.compile(world.scene, world.camera);
  loop.start();
  requestAnimationFrame(() => loading.done());
}

boot().catch((e) => {
  console.error(e);
  loading.error("O'yinni ishga tushirib bo'lmadi. Qurilmangiz WebGL'ni qo'llamasligi mumkin.");
});
