// O'yin sikli: update(dt) va render(). Ilova ko'rinmay qolsa to'xtaydi
// (batareya va issiqlik uchun muhim).

export function createLoop(renderer, { update, render }) {
  let last = 0;
  let running = false;
  let elapsed = 0;

  function frame(now) {
    const t = now / 1000;
    const dt = last ? Math.min(0.05, t - last) : 0;
    last = t;
    elapsed += dt;
    update(dt, elapsed);
    render();
  }

  function start() {
    if (running) return;
    running = true;
    last = 0;
    renderer.setAnimationLoop(frame);
  }

  function stop() {
    if (!running) return;
    running = false;
    renderer.setAnimationLoop(null);
  }

  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  return { start, stop, get running() { return running; } };
}
