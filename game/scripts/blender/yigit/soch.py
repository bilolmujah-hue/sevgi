# Soch va mo'ylov kartalari, yumaloq yoqa, botinka tagi. Har biri: (V, N, F, UV, vazn[{nom: w}], ifoda siljishlari|None, material)
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
nz = lambda v: v / max(np.linalg.norm(v), 1e-9)
ZL = ([-.13, -.105, -.075, -.06, -.045, -.030, .012, .02, .05], [1.7480, 1.7500, 1.745, 1.728, 1.690, 1.700, 1.705, 1.6120, 1.6035])
lerp = lambda a, b, t: a + (b - a) * t
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Out:
    def __init__(s): s.v, s.n, s.f, s.u = [], [], [], []
    def card(s, P, W, Nn, w, col, cols, v0=0., v1=1.):
        b = len(s.v); k = len(P)
        for i in range(k):
            for e in (-1, 1):
                s.v.append(P[i] + W[i] * w[i] * e / 2); s.n.append(nz(Nn[i] + W[i] * e * .35)); s.u.append(((col + .5 + e * .47) / cols, 1 - lerp(v0, v1, i / (k - 1))))
        for i in range(k - 1): a = b + 2 * i; s.f += [(a, a + 1, a + 3), (a, a + 3, a + 2)]

def hair(V, F, seed=5):
    rg = np.random.default_rng(seed); bv = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(map(int, f)) for f in F])
    T = V[F]; c = T.mean(1); ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2
    ear = (np.abs(c[:, 0]) > .081) & (c[:, 1] > -.03) & (c[:, 1] < .022) & (c[:, 2] < 1.703)
    side = sst(1.752, 1.735, c[:, 2])
    zl = np.interp(c[:, 1], *ZL)
    # chakka: soqol tomon tushgan tor bo'lak (sideburn)
    burn = (c[:, 1] > -.052) & (c[:, 1] < -.036) & (np.abs(c[:, 0]) > .05) & (c[:, 2] > 1.668)
    ok = ((c[:, 2] > zl) | burn) & ~ear & (c[:, 2] > 1.59)
    def pick(n, w):
        p = ar * ok * w; p /= p.sum(); i = rg.choice(len(F), n, p=p); r = np.sqrt(rg.random(n)); q = rg.random(n)
        return T[i, 0] * (1 - r)[:, None] + T[i, 1] * (r * (1 - q))[:, None] + T[i, 2] * (r * q)[:, None]
    def near(p): h = bv.find_nearest(Vector(p)); return np.array(h[0]), np.array(h[1])
    o = Out()
    top = sst(1.735, 1.762, c[:, 2])
    fr = top * (c[:, 1] < -.075)
    low = (c[:, 1] > .0) & (c[:, 2] < 1.648) # ensa pasti: mayda, zich — cheti tekis tugaydi
    roots = np.vstack([pick(1050, 1 - top * .9), pick(780, top), pick(330, fr), pick(620, low)])
    kind = np.r_[np.zeros(1050), np.ones(780), np.full(330, 2), np.full(620, 3)]
    for p, kd in zip(roots, kind):
        x, y, z = p; q0, n0 = near(p); ff = sst(-.045, -.080, y); t = lerp(sst(1.735, 1.765, z), sst(1.722, 1.744, z), ff); s = np.sign(x) or 1
        back = sst(.0, .05, y); front = sst(-.07, -.10, y) * t
        d_top = np.array([.42, .80, 0]) if front < .5 else np.array([.42, .62, .55])
        d_side = np.array([0, lerp(.62, .12, back), -.80 - .15 * back])
        d_side = lerp(d_side, np.array([0, .92, -.30]), ff * sst(1.70, 1.725, z))
        if z < 1.70 and y < -.03: d_side = np.array([0, .10, -1.])
        d = nz(d_top * t + d_side * (1 - t)); d = nz(d + rg.normal(size=3) * lerp(.09, .13, t)); d = nz(d - n0 * d.dot(n0))
        L = lerp(lerp(.020, .030, back), .050, t) * rg.uniform(.75, 1.15)
        lowz = sst(1.64, 1.605, z) if y > .02 else sst(1.715, 1.675, z); L *= 1 - .5 * lowz
        H = lerp(lerp(.0070, .013, back), .034, t) * rg.uniform(.35, 1.0) * (1 - .72 * lowz) * (1 - .12 * ff)
        if kd == 2: H *= 1.12; L *= 1.12
        if kd == 3: H *= .75; L *= .85
        bn = z < 1.705 and y < -.028
        if bn: H, L = .0022 * rg.uniform(.5, 1), .009
        k = 6 if t > .5 else 4
        ph, am = 95 * x + 60 * y + rg.normal() * .7, lerp(.0010, .0050, max(t, back * .6)) * rg.uniform(.5, 1.2); wv = rg.uniform(5, 7.5); am *= 1 - .8 * ff * sst(1.760, 1.742, z)
        P, Q = [], []
        q = q0; di = d
        for i in range(k):
            a = i / (k - 1)
            h = H * a ** (.42 if front > .3 else .62) * (1 - .22 * a * a)
            w = nz(np.cross(di, n0)); r = q + n0 * (h - .0012 * (i == 0)) + w * am * np.sin(ph + a * wv) + n0 * am * .7 * a * np.cos(ph + a * wv)
            if front > .3: r = r + np.array([0, -1, 0]) * .006 * front * np.sin(np.pi * min(1, a * 1.25)) * (H / .027)
            P.append(r); Q.append(n0)
            q, n0 = near(q + di * L / (k - 1)); n0 = nz(n0); di = nz(di - n0 * di.dot(n0))
        P = np.array(P); wd = lerp(.0085, .0115, t) * rg.uniform(.8, 1.2) * (.45 if bn else 1) * (1 - .5 * lowz); tl = rg.normal() * .38
        W, Nn = [], []
        for i in range(k):
            g = nz(P[min(i + 1, k - 1)] - P[max(i - 1, 0)]); w = nz(np.cross(g, Q[i])); m = np.cross(w, g)
            W.append(nz(w * np.cos(tl) + m * np.sin(tl))); Nn.append(nz(Q[i] + g * .25 + rg.normal(size=3) * .10))
        a = np.linspace(0, 1, k); o.card(P, np.array(W), Nn, wd * (1 - .45 * a ** 2), rg.integers(0, 6), 8)
    return o

def moustache(V, F, seed=2):
    rg = np.random.default_rng(seed); bv = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(map(int, f)) for f in F]); o = Out()
    for i in range(330):
        u = rg.uniform(-1, 1); a = abs(u); s = np.sign(u); x = u * .0312
        zc = 1.6325 - .0062 * a ** 1.5; th = .0052 * (1 - .5 * a * a) * (.75 + .25 * sst(0, .12, a))
        z = zc + rg.uniform(-.55, 1) * th
        h = bv.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
        if h[0] is None: continue
        n = np.array(h[1]); p = np.array(h[0]); d = nz(np.array([s * lerp(.25, .85, a ** .6), 0, -.75]) + rg.normal(size=3) * .13); d = nz(d - n * d.dot(n))
        L = lerp(.0068, .0085, a) * rg.uniform(.8, 1.1); lf = rg.uniform(.10, .30); P = [p - n * .0004, p + d * L * .5 + n * L * lf, p + d * L + n * L * lf * 1.1]
        for j in (1, 2): # lab ustiga tushganda sirt ichiga kirmasin
            q = bv.find_nearest(Vector(P[j])); m = np.array(q[1]); e = (P[j] - np.array(q[0])).dot(m)
            if e < .0007: P[j] = P[j] + m * (.0007 - e)
        w = nz(np.cross(d, n) + n * rg.normal() * .25); o.card(P, [w] * 3, [n] * 3, np.array([1, .95, .6]) * .0030, 6 + rg.integers(0, 2), 8)
    return o

def collar():
    """Yumaloq yoqa: 3 sm rezinka, pastda sviterga qo'shilib ketadi. UV: tananing bo'sh yuqori yo'lagi (yarmi ko'zgu)"""
    o = Out(); n = 64
    # burchak: 0 — old, pi — orqa. Kesim nuqtalari: (r tashqariga mm, z mm) ichkaridan tashqariga
    key = [0, .35, .8, 1.25, 1.75, 2.4, np.pi]
    top = [(0, -.0655, 1.5085), (.0235, -.0600, 1.5125), (.0495, -.0440, 1.5250), (.0665, -.0200, 1.5400), (.0700, .0140, 1.5530), (.0480, .0500, 1.5620), (0, .0660, 1.5645)]
    bot = [(0, -.0905, 1.4805), (.0330, -.0840, 1.4850), (.0650, -.0590, 1.5005), (.0830, -.0240, 1.5200), (.0855, .0190, 1.5405), (.0590, .0660, 1.5470), (0, .0855, 1.5470)]
    end = [(0, -.1040, 1.4550), (.0370, -.0970, 1.4640), (.0720, -.0680, 1.4860), (.0890, -.0260, 1.5135), (.0905, .0200, 1.5365), (.0630, .0710, 1.5415), (0, .0920, 1.5390)]
    I = lambda K, a: np.array([np.interp(a, key, [k[j] for k in K]) for j in range(3)])
    rows = 8
    for i in range(n + 1):
        a = i / n * 2 * np.pi; m = a if a <= np.pi else 2 * np.pi - a; s = 1 if a <= np.pi else -1
        # silliqroq: qo'shni burchaklar o'rtachasi
        sm = lambda K: sum(I(K, abs(m + e) if m + e <= np.pi else 2 * np.pi - m - e) * [np.sign(m + e) if abs(m + e) > 1e-6 and m + e < np.pi else (1 if m + e < np.pi else -1), 1, 1] for e in (-.24, -.12, 0, .12, .24)) / 5
        A, B, C = sm(top), sm(bot), sm(end)
        ax = nz(B - A); out = nz(np.array([A[0], A[1] - .002, .0]) + 1e-6); nr = nz(out - ax * out.dot(ax)); 
        pr = [(A - out * .006 - np.array([0, 0, .010]), -out, 0.0), (A - out * .0015 + ax * -.001, nz(-out + [0, 0, 1.2]), .06), (A + nr * .0030, nz(nr + [0, 0, .9]), .14), (lerp(A, B, .33) + nr * .0052, nr, .32), (lerp(A, B, .67) + nr * .0052, nr, .5), (B + nr * .0036, nr, .68), (B + nr * .0012 + ax * .001, nr, .72), (C - nr * .0015, nr, 1.0)]
        for q, nn, v in pr:
            o.v.append(q * [s, 1, 1]); o.n.append(nz(nn) * [s, 1, 1]); o.u.append((.315 + .37 * m / np.pi, 1 - (.004 + .046 * v)))
        if i:
            b = (i - 1) * rows
            for r in range(rows - 1): c = b + r; o.f += [(c, c + rows, c + rows + 1), (c, c + rows + 1, c + 1)]
    return o

def soles(V, tana):
    """Botinka tagi: poyabzal konturidan 4 mm chiqib turgan qalin rezina"""
    o = Out(); S = V[tana]
    for s in (1, -1):
        P = S[(S[:, 0] * s > 0) & (S[:, 2] < .045)][:, :2]; P = P[np.lexsort((P[:, 1], P[:, 0]))]
        def half(Q):
            h = []
            for p in Q:
                while len(h) > 1 and np.cross(h[-1] - h[-2], p - h[-2]) <= 0: h.pop()
                h.append(p)
            return h[:-1]
        H = np.array(half(P) + half(P[::-1])); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([H, H[:1]]), axis=0), axis=1))]
        t = np.linspace(0, d[-1], 41)[:-1]; C = np.stack([np.interp(t, d, np.r_[H[:, k], H[0, k]]) for k in (0, 1)], 1)
        for _ in range(3): C = (np.roll(C, 1, 0) + 2 * C + np.roll(C, -1, 0)) / 4
        c = C.mean(0); b0 = len(o.v); n = len(C)
        prof = [(-.004, .000), (.0030, .001), (.0055, .005), (.0055, .024), (.0035, .0285), (-.006, .030)]
        for r, (e, z) in enumerate(prof):
            for i in range(n):
                tg = nz(C[(i + 1) % n] - C[i - 1]); nn = np.array([tg[1], -tg[0]]); toe = sst(c[1] - .05, c[1] - .14, C[i][1]) * .006
                q = C[i] + nn * e; o.v.append(np.array([q[0], q[1], z + toe * (1 if z < .015 else .5)])); o.n.append(nz(np.array([nn[0], nn[1], [-1, -.4, 0, 0, .6, 1][r]]))); o.u.append((.47 + .06 * i / n, 1 - (.965 + .02 * z / .030)))
        for r in range(len(prof) - 1):
            for i in range(n): a, b = b0 + r * n + i, b0 + r * n + (i + 1) % n; o.f += [(a, b, b + n), (a, b + n, a + n)]
        o.v.append(np.array([c[0], c[1], .001])); o.n.append(np.array([0, 0, -1.])); o.u.append((.5, .03)); k = len(o.v) - 1
        o.f += [(b0 + (i + 1) % n, b0 + i, k) for i in range(n)]
    return o
