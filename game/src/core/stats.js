// Unumdorlik paneli (?debug): FPS, kadr vaqti, draw call, uchburchak, xotira.
// Byudjet (spec 4-bo'lim): <= 150 draw call, <= 300k uchburchak.

const BUDGET = { calls: 150, triangles: 300_000 };

export function createStats(renderer, el, extra = () => '') {
  const enabled = new URLSearchParams(location.search).has('debug');
  el.hidden = !enabled;
  document.body.classList.toggle("debug", enabled);

  let frames = 0;
  let acc = 0;
  let worst = 0;
  const snapshot = { fps: 0, frameMs: 0, worstMs: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, heapMB: null };

  function update(dt) {
    frames++;
    acc += dt;
    worst = Math.max(worst, dt);
    if (acc < 0.5) return;

    const info = renderer.info;
    snapshot.fps = Math.round(frames / acc);
    snapshot.frameMs = +((acc / frames) * 1000).toFixed(1);
    snapshot.worstMs = +(worst * 1000).toFixed(1);
    snapshot.calls = info.render.calls;
    snapshot.triangles = info.render.triangles;
    snapshot.geometries = info.memory.geometries;
    snapshot.textures = info.memory.textures;
    snapshot.heapMB = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    frames = 0;
    acc = 0;
    worst = 0;

    if (!enabled) return;
    const s = snapshot;
    const warn = (v, max) => (v > max ? ' !' : '');
    el.textContent =
      `FPS ${s.fps}  ${s.frameMs} ms (eng yomon ${s.worstMs})\n` +
      `draw ${s.calls}${warn(s.calls, BUDGET.calls)}  tri ${(s.triangles / 1000).toFixed(1)}k${warn(s.triangles, BUDGET.triangles)}\n` +
      `geo ${s.geometries}  tex ${s.textures}${s.heapMB != null ? `  heap ${s.heapMB} MB` : ''}\n` +
      extra();
  }

  // Avtomatik sinovlar uchun (Playwright skrinshot skripti o'qiydi)
  window.__sevgiStats = snapshot;

  return { update, snapshot };
}
