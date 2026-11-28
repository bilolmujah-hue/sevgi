import './ui/styles.css';
import { initTelegram, requestFullscreen, onActiveChange, telegramInfo } from './core/telegram.js';
import { resolveQuality } from './core/quality.js';
import { createRenderer } from './core/renderer.js';
import { createLoop } from './core/loop.js';
import { createStats } from './core/stats.js';
import { createLoadingScreen } from './ui/loading.js';
import { createEmptyScene } from './world/emptyScene.js';

const loading = createLoadingScreen();

function boot() {
  const quality = resolveQuality();
  const canvas = document.getElementById('game');
  const { renderer, resize } = createRenderer(canvas, quality);
  loading.progress(0.4);

  const world = createEmptyScene(quality);
  loading.progress(0.8);

  const stats = createStats(
    renderer,
    document.getElementById('stats'),
    () => `${quality.label}${quality.auto ? ' (avto)' : ''}  pr ${renderer.getPixelRatio()}\n${telegramInfo()}`,
  );

  const onResize = () => resize(world.camera);
  window.addEventListener('resize', onResize);
  initTelegram({ onViewportChange: onResize });
  onResize();

  // Oddiy brauzerda to'liq ekran faqat foydalanuvchi bosganda ishlaydi
  window.addEventListener('pointerdown', requestFullscreen, { once: true });
  // Brauzer gestlari (pinch-zoom, uzoq bosish menyusi) o'yinga xalaqit bermasin
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  const loop = createLoop(renderer, {
    update(dt, t) {
      world.update(dt, t);
      stats.update(dt);
    },
    render() {
      renderer.render(world.scene, world.camera);
    },
  });
  onActiveChange((active) => (active ? loop.start() : loop.stop()));

  // Shader'larni oldindan kompilyatsiya qilib, birinchi kadr qotmasin
  renderer.compile(world.scene, world.camera);
  loop.start();
  requestAnimationFrame(() => loading.done());
}

try {
  boot();
} catch (e) {
  console.error(e);
  loading.error("O'yinni ishga tushirib bo'lmadi. Qurilmangiz WebGL'ni qo'llamasligi mumkin.");
}
