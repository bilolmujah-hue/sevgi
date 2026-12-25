import plan from './passages.json' with { type: 'json' };

// To'rtta ajratuvchi o'q. Burchakdagi bo'sh joyni AABB bilan bekorga band qilmaymiz.
export function blocksPath({ kind, x, z, r = 0 }) {
  const a = r * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
  return (plan.footprints[kind] || []).some(([u, v, w, d]) =>
    plan.paths.some(([l, h, b, t]) => {
      const dx = x + c*u + s*v - (l+h)/2, dz = z - s*u + c*v - (b+t)/2;
      const hx = (h-l)/2, hz = (t-b)/2;
      return Math.abs(dx) < hx + (Math.abs(c)*w + Math.abs(s)*d)/2 &&
        Math.abs(dz) < hz + (Math.abs(s)*w + Math.abs(c)*d)/2 &&
        Math.abs(dx*c-dz*s) < w/2 + Math.abs(c)*hx + Math.abs(s)*hz &&
        Math.abs(dx*s+dz*c) < d/2 + Math.abs(s)*hx + Math.abs(c)*hz;
    }));
}
