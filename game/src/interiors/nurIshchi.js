// Interyer yorug'lik hajmi (Web Worker): vokselli xonada har nuqta uchun
//  A: ochiqlik (AO), chiroq ko'rinishi (yumshoq soya), derazadan tushgan nur kuchi
//  B: deraza nuri yo'nalishi. Kirish: {solid, n:[nx,ny,nz], min, vox, chiroq:[{r:[x0,x1,z0,z1], p:[[x,y,z],…]}], oyna:[{r, p:[…], n:[x,y,z], k}]}
const FIB = Array.from({ length: 22 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 22, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });

/** z0..z1 — shu ishchining bo'lagi (chetdan 3 qator ortiq hisoblanadi: devor to'ldirish chokda uzilmaydi) */
function hisob({ solid, n: [nx, ny, nz], min, vox, chiroq, oyna, z0 = 0, z1 = nz }) {
  const za = Math.max(0, z0 - 3), zb = Math.min(nz, z1 + 3);
  const NXY = nx * ny, N = NXY * nz;
  const at = (x, y, z) => x + y * nx + z * NXY;
  const A = new Uint8Array(N * 4), B = new Uint8Array(N * 4);
  /** a dan b gacha (voksel koordinatada) to'siq bormi. Uchlari hisobga olinmaydi */
  const ochiq = (ax, ay, az, bx, by, bz) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz), s = Math.ceil(L * 1.05);
    for (let i = 1; i < s - 2; i++) {
      const t = i / s, x = (ax + dx * t) | 0, y = (ay + dy * t) | 0, z = (az + dz * t) | 0;
      if (y >= ny || y < 0) continue;
      if (solid[at(x, y, z)]) return 0;
    }
    return 1;
  };
  const V = (p) => [(p[0] - min[0]) / vox, (p[1] - min[1]) / vox, (p[2] - min[2]) / vox];
  const ch = chiroq.map((c) => ({ ...c, v: c.p.map(V) }));
  const oy = oyna.map((o) => ({ ...o, v: o.p.map(V) }));
  const R = 1.25 / vox, qadam = Math.ceil(R);
  const w = new Float32Array(oy.length);
  // deraza nuri 2 baravar yirik to'rda (silliq o'zgaradi)
  const mx = Math.ceil(nx / 2) + 1, my = Math.ceil(ny / 2) + 1, mz = Math.ceil(nz / 2) + 1;
  const D = new Float32Array(mx * my * mz * 4);
  const ichida = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
  if (oy.length) for (let k = za >> 1; k < Math.min(mz, (zb >> 1) + 2); k++) for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
    const x = Math.min(nx - 1, i * 2 + 0.5), y = Math.min(ny - 1, j * 2 + 0.5), z = Math.min(nz - 1, k * 2 + 0.5);
    const X = min[0] + x * vox, Z = min[2] + z * vox;
    let s = 0, sx = 0, sy = 0, sz = 0;
    for (const o of oy) {
      if (!ichida(o.r, X, Z)) continue;
      for (const p of o.v) {
        const dx = p[0] - x, dy = p[1] - y, dz = p[2] - z, d2 = dx * dx + dy * dy + dz * dz + 9, d = Math.sqrt(d2);
        const c = -(dx * o.n[0] + dy * o.n[1] + dz * o.n[2]) / d; // oyna sirtidan chiqish burchagi
        if (c <= 0.02 || !ochiq(x, y, z, p[0], p[1], p[2])) continue;
        const e = (o.k * c) / (d2 * vox * vox) / o.v.length;
        s += e; sx += (dx / d) * e; sy += (dy / d) * e; sz += (dz / d) * e;
      }
    }
    const q = (i + j * mx + k * mx * my) * 4;
    D[q] = sx; D[q + 1] = sy; D[q + 2] = sz; D[q + 3] = s;
  }
  const f = new Float32Array(4);
  const olD = (x, y, z) => {
    const X = x / 2, Y = y / 2, Z = z / 2, i = X | 0, j = Y | 0, k = Z | 0, a = X - i, b = Y - j, c = Z - k;
    f.fill(0);
    for (let q = 0; q < 8; q++) {
      const g = (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b) * (q & 4 ? c : 1 - c);
      const u = (Math.min(mx - 1, i + (q & 1)) + Math.min(my - 1, j + ((q >> 1) & 1)) * mx + Math.min(mz - 1, k + (q >> 2)) * mx * my) * 4;
      for (let h = 0; h < 4; h++) f[h] += D[u + h] * g;
    }
    return f;
  };
  for (let z = za; z < zb; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = at(x, y, z);
    if (solid[i]) continue;
    let ao = 0;
    for (const [dx, dy, dz] of FIB) for (let s = 1; s <= qadam; s++) {
      const X = (x + 0.5 + dx * s) | 0, Y = (y + 0.5 + dy * s) | 0, Z = (z + 0.5 + dz * s) | 0;
      if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) break;
      if (solid[at(X, Y, Z)]) { ao += 1 - (s - 1) / R; break; }
    }
    A[i * 4] = 255 * (1 - ao / FIB.length);
    const X = min[0] + (x + 0.5) * vox, Z = min[2] + (z + 0.5) * vox;
    let bor = 0, jami = 0;
    for (const c of ch) if (ichida(c.r, X, Z)) for (const p of c.v) {
      const g = 1 / (4 / vox + (p[0] - x) ** 2 + (p[2] - z) ** 2);
      jami += g;
      bor += g * ochiq(x + 0.5, y + 0.5, z + 0.5, p[0], p[1], p[2]);
    }
    A[i * 4 + 1] = jami ? (255 * bor) / jami : 255;
    A[i * 4 + 3] = 255;
    if (oy.length) {
      const d = olD(x, y, z), l = Math.hypot(d[0], d[1], d[2]) || 1;
      A[i * 4 + 2] = 255 * Math.min(1, Math.sqrt(d[3]));
      B[i * 4] = 127.5 + (127.5 * d[0]) / l; B[i * 4 + 1] = 127.5 + (127.5 * d[1]) / l; B[i * 4 + 2] = 127.5 + (127.5 * d[2]) / l;
    }
    B[i * 4 + 3] = 255;
  }
  // devor ichidagi voksellar: yonidagi ochiq voksellar qiymati (chiziqli filtr qorong'i chiziq tortmasin)
  const qo = [1, -1, nx, -nx, NXY, -NXY];
  for (let t = 0; t < 2; t++) {
    const yangi = [];
    for (let i = NXY * Math.max(1, za); i < NXY * Math.min(nz - 1, zb); i++) {
      if (A[i * 4 + 3]) continue;
      let k = 0;
      const s = [0, 0, 0, 0, 0, 0];
      for (const q of qo) { const e = (i + q) * 4; if (!A[e + 3]) continue; k++; for (let h = 0; h < 3; h++) { s[h] += A[e + h]; s[h + 3] += B[e + h]; } }
      if (k) yangi.push([i, ...s.map((v) => v / k)]);
    }
    for (const [i, a, b, c, d, e, g] of yangi) { A.set([a, b, c, 255], i * 4); B.set([d, e, g, 255], i * 4); }
  }
  return { A: A.slice(z0 * NXY * 4, z1 * NXY * 4), B: B.slice(z0 * NXY * 4, z1 * NXY * 4) };
}

onmessage = (e) => { const { A, B } = hisob(e.data); postMessage({ id: e.data.id, z0: e.data.z0 || 0, A, B }, [A.buffer, B.buffer]); };
