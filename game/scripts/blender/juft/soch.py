# Soch: hajmli qobiq (kalla ustida, siluet namunadan) + tutam kartalari + (qiz) tugun va chakka tolalari + mo'ylov.
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import nuqta
nz = lambda v: v / max(np.linalg.norm(v), 1e-9)
lerp = lambda a, b, t: a + (b - a) * t
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class Out:
    def __init__(s): s.v, s.n, s.f, s.u = [], [], [], []
    def card(s, P, W, Nn, w, uv): # uv: (u0, u1, v0, v1) atlasda, v pastga
        b = len(s.v); k = len(P)
        for i in range(k):
            for e in (-1, 1):
                s.v.append(P[i] + W[i] * w[i] * e / 2); s.n.append(nz(Nn[i] + W[i] * e * .35)); s.u.append((lerp(uv[0], uv[1], .5 + e * .5), 1 - lerp(uv[2], uv[3], i / (k - 1))))
        for i in range(k - 1): a = b + 2 * i; s.f += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
def pdist(poly, P): # belgili masofa: ko'pburchak ichida (soch) musbat
    P = np.asarray(P, float); A = np.array(poly, float); B = np.roll(A, -1, 0); d = np.full(len(P), 1e9); ins = np.zeros(len(P), bool)
    for a, b in zip(A, B):
        e = b - a; t = np.clip(((P - a) @ e) / (e @ e), 0, 1); d = np.minimum(d, np.linalg.norm(P - a - t[:, None] * e, axis=1))
        c = (a[1] > P[:, 1]) != (b[1] > P[:, 1]); ins ^= c & (P[:, 0] < (b[0] - a[0]) * (P[:, 1] - a[1]) / ((b[1] - a[1]) or 1e-9) + a[0])
    return np.where(ins, d, -d)
def zone(c): # soch egallagan soha (yon ko'rinish, mm)
    return c['hl'] + [(230, -90), (230, 260), (-160, 260), (-160, c['hl'][0][1])]
RI, SG = 60, 112; TH = 2.45 # halqa, bo'lak, eng katta qutb burchagi
CEN = {'f': (52, 28), 'm': (32, 24)} # markaz (y,z) mm
def field(c, g):
    S = c['S']; Z = np.array(S['z'], float)
    def F(p): # p mm (x,y,z): <1 ichkarida
        w = np.interp(p[:, 2], Z, S['w']); f = np.interp(p[:, 2], Z, S['f']); b = np.interp(p[:, 2], Z, S['b']); yc = CEN[g][0] + 0 * f; h = np.where(p[:, 1] < yc, np.maximum(yc - f, 4), np.maximum(b - yc, 4))
        r = np.abs(p[:, 0] / np.maximum(w, 2)) ** S['n'] + np.abs((p[:, 1] - yc) / h) ** S['n']; return np.where(p[:, 2] > Z[-1], 9, r)
    return F
def shell(V, FF, g):
    c = nuqta.G[g]; bv = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(map(int, f)) for f in FF]); F = field(c, g); C = np.array([0, *CEN[g]], float)
    th = np.linspace(0, 1, RI + 1) ** .92 * TH; ph = np.arange(SG + 1) / SG * 2 * np.pi
    T, Ph = np.meshgrid(th, ph, indexing='ij'); d = np.stack([np.sin(T) * np.sin(Ph), -np.sin(T) * np.cos(Ph), np.cos(T)], -1).reshape(-1, 3) # ph=0 — old
    lo, hi = np.zeros(len(d)), np.full(len(d), 220.)
    for _ in range(30): m = (lo + hi) / 2; i = F(C + d * m[:, None]) < 1; lo = np.where(i, m, lo); hi = np.where(i, hi, m)
    rs = lo; rk = np.zeros(len(d)); W = lambda p: np.array([p[0] / 1000, p[1] / 1000 + c['y0'], p[2] / 1000 + c['ez']]); o3 = W(C)
    # silliq siluet
    a = rs.reshape(RI + 1, SG + 1)[:, :-1]
    for _ in range(2): q = np.vstack([a[:1], a, a[-1:]]); a = (np.roll(a, 1, 1) + np.roll(a, -1, 1) + q[:-2] + q[2:] + 2 * a) / 6; a[0] = a[0].mean()
    rs = np.hstack([a, a[:, :1]]).ravel()
    for i, e in enumerate(d):
        far = o3 + e * .3; h = bv.ray_cast(Vector(far), Vector(-e)); rk[i] = np.linalg.norm(np.array(h[0]) - o3) * 1000 if h[0] else rs[i] - 6
    sk = C + d * rk[:, None]; e = pdist(zone(c), sk[:, 1:]); L = sst(0, c['lift'], e)
    if g == 'm': L = np.where((sk[:, 1] > -6) & (sk[:, 1] < 40) & (sk[:, 2] < 14), np.minimum(L, .5), L)
    r = lerp(rk - 1.2, np.maximum(rs, rk + 2.5), L)
    P = C + d * r[:, None]; o = Out(); idx = lambda i, j: i * (SG + 1) + j; keep = e > -5
    for i in range(RI):
        for j in range(SG):
            q = [idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)]
            if not keep[q].any(): continue
            if i: o.f.append((q[0], q[1], q[2])); o.f.append((q[0], q[2], q[3]))
            else: o.f.append((q[0], q[1], q[2]))
    N = np.zeros_like(P); fa = np.array(o.f); fn = np.cross(P[fa[:, 1]] - P[fa[:, 0]], P[fa[:, 2]] - P[fa[:, 0]])
    for k in range(3): np.add.at(N, fa[:, k], fn)
    N = N.reshape(RI + 1, SG + 1, 3); s = N[:, 0] + N[:, -1]; N[:, 0] = N[:, -1] = s; N[0] = N[0].sum(0); N = N.reshape(-1, 3); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    if (N * d).sum(1).mean() < 0: N = -N; o.f = [f[::-1] for f in o.f]
    uv = np.stack([.5 + .49 * (T / TH) * np.sin(Ph), .5 - .49 * (T / TH) * np.cos(Ph)], -1).reshape(-1, 2)
    u = sorted({i for f in o.f for i in f}); re = {i: k for k, i in enumerate(u)}
    o.v = [W(P[i]) for i in u]; o.n = [N[i] for i in u]; o.u = [(uv[i][0], uv[i][1]) for i in u]; o.f = [tuple(re[i] for i in f) for f in o.f]
    o.full = P; o.lift = L; return o, bv
def bun(c):
    """Tugun: yon ko'rinishda ellips (markaz (128,103), qiya), old/orqada yarim kengligi 52 mm. UV: burama bo'ylab (atlas tutamlari)"""
    W = lambda p: np.array([p[0] / 1000, p[1] / 1000 + c['y0'], p[2] / 1000 + c['ez']]); o = Out()
    C = np.array([0, 127, 104.]); ax = nz(np.array([0, .62, .78])); u = np.array([1., 0, 0]); v = np.cross(ax, u); rg = np.random.default_rng(8)
    A = lambda a: np.cos(a) * u + np.sin(a) * v
    def tube(path, rad, uv, n=9, flat=.8):
        k = len(path); b = len(o.v); P = np.array(path)
        for i in range(k):
            t = nz(P[min(i + 1, k - 1)] - P[max(i - 1, 0)]); q = nz(P[i] - C); w = nz(np.cross(t, q)); q = np.cross(w, t)
            for j in range(n + 1):
                a = 2 * np.pi * j / n; e = w * np.cos(a) + q * np.sin(a) * flat; o.v.append(W(P[i] + e * rad[i])); o.n.append(nz(w * np.cos(a) * flat + q * np.sin(a))); o.u.append((lerp(uv[0], uv[1], abs(2 * j / n - 1)), 1 - lerp(uv[2], uv[3], i / (k - 1))))
        for i in range(k - 1):
            for j in range(n): a = b + i * (n + 1) + j; o.f += [(a, a + 1, a + n + 2), (a, a + n + 2, a + n + 1)]
    # o'zak va uch qavat burama: yo'g'on tutamlar bir-birining ustidan o'tadi
    lay = [(9, 33, 15, -8, 1.5), (8, 27, 15, 12, 1.35), (6, 15, 13, 24, 1.2), (3, 6, 11, 30, 1.1)]
    for L_, (n, R0, rr, h, sp) in enumerate(lay):
        for i in range(n):
            a0 = 2 * np.pi * i / n + L_ * .5 + rg.normal() * .1; k = 13; p, r = [], []
            for s in np.linspace(0, 1, k):
                a = a0 + s * 2.1 * sp; rad = R0 * (1 + .10 * np.sin(3 * s + i)) + 5 * np.sin(np.pi * s); hh = h + 9 * np.sin(np.pi * s) * (1 if L_ < 3 else .4) - 6 * abs(2 * s - 1) ** 2
                p.append(C + A(a) * rad * (1.04) + ax * hh); r.append(rr * (.45 + .55 * np.sin(np.pi * min(1, max(0, s * 1.0))) ** .6) * rg.uniform(.92, 1.05))
            q = rg.integers(0, 8); tube(p, r, atlas(q, .06, .55))
    return o
def atlas(i, v0=0., v1=1., m=.0): # 8 tutam, eni 1/8
    return ((i + .04 + m) / 8, (i + .96 - m) / 8, v0, v1)
def near(bv, p): h = bv.find_nearest(Vector(p)); return np.array(h[0]), np.array(h[1])
def shell_bv(o): return BVHTree.FromPolygons([Vector(v) for v in o.v], o.f)
def cards_m(o, c, seed=4):
    """Yigit: qobiq ustidagi to'lqinli mayda tutamlar — siluetni buzadi, tepada jingalak hajm"""
    rg = np.random.default_rng(seed); bv = shell_bv(o); r = Out(); V = np.array(o.v); mm = (V - [0, c['y0'], c['ez']]) * 1000; F = np.array(o.f); T = V[F]; ce = mm[F].mean(1); ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    e = pdist(zone(c), ce[:, 1:]); topk = sst(55, 85, ce[:, 2])
    for n, w in ((520, (e > 7) * topk), (420, (e > 3) * (1 - topk)), (150, (e > 1) * (e < 9) * (ce[:, 2] > 50)), (150, (e > .5) * (e < 8) * (ce[:, 2] < -55))):
        p = ar * w; p /= p.sum()
        for i in rg.choice(len(F), n, p=p):
            q = rg.dirichlet((1, 1, 1)) @ T[i]; q, nn = near(bv, q); m = (q - [0, c['y0'], c['ez']]) * 1000; t = sst(50, 80, m[2]); s = np.sign(m[0]) or 1; fr = sst(-30, -60, m[1]) * t
            # tepada oldinga-yonga to'lqin, yon va orqada pastga
            d = nz(lerp(np.array([0, .45 if m[1] < 60 else .1, -.9]), np.array([.55 * s + .3 * np.sin(m[1] * .06), lerp(.75, -.35, fr), lerp(.0, .8, fr)]), t) + rg.normal(size=3) * .16)
            L = lerp(.016, .034, t) * rg.uniform(.7, 1.2); k = 6; am = lerp(.0008, .0042, t) * rg.uniform(.5, 1.2); ph = m[0] * .09 + m[1] * .07 + rg.normal() * .5; H = lerp(.0012, .0052, t) * rg.uniform(.3, 1); P, Q = [], []
            for j in range(k):
                a = j / (k - 1); d = nz(d - nn * d.dot(nn)); w = np.cross(d, nn); P.append(q + nn * (-.0022 + H * np.sin(np.pi * (a * .86 + .1))) + w * am * np.sin(ph + a * 5)); Q.append(nn); q, nn = near(bv, q + d * L / (k - 1))
            P = np.array(P); W, N = [], []; tl = rg.normal() * .3
            for j in range(k): g_ = nz(P[min(j + 1, k - 1)] - P[max(j - 1, 0)]); w = nz(np.cross(g_, Q[j])); W.append(nz(w * np.cos(tl) + np.cross(w, g_) * np.sin(tl))); N.append(Q[j])
            wd = lerp(.0085, .0135, t) * rg.uniform(.7, 1.2); v0 = rg.uniform(.05, .45); r.card(P, W, N, wd * (1 - .55 * np.linspace(0, 1, k) ** 2), atlas(rg.integers(0, 8), v0, min(1, v0 + rg.uniform(.35, .5)) if rg.random() < .5 else 1.))
    return r
def cards_f(o, c, seed=6):
    """Qiz: silliq taralgan sochdan chiqib turgan juda ingichka tolalar + chakka tolalari (05, 06-rasm)"""
    rg = np.random.default_rng(seed); bv = shell_bv(o); r = Out(); V = np.array(o.v); mm = (V - [0, c['y0'], c['ez']]) * 1000; F = np.array(o.f); T = V[F]; ce = mm[F].mean(1); ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); e = pdist(zone(c), ce[:, 1:]); knot = np.array([0, .112 + c['y0'], .098 + c['ez']])
    w = ar * (e > 2) * np.where(e < 14, 2.2, 1); w /= w.sum()
    for i in rg.choice(len(F), 330, p=w):
        q = rg.dirichlet((1, 1, 1)) @ T[i]; q, nn = near(bv, q); P, Q = [], []; k = 6; L = rg.uniform(.025, .055); H = rg.uniform(.0006, .0030); ph = rg.uniform(0, 6)
        for j in range(k):
            a = j / (k - 1); d = nz(knot - q); d = nz(d - nn * d.dot(nn)); w_ = np.cross(d, nn); P.append(q + nn * (-.0012 + H * np.sin(np.pi * (a * .8 + .1))) + w_ * .0012 * np.sin(ph + 4 * a)); Q.append(nn); q, nn = near(bv, q + d * L / (k - 1))
        P = np.array(P); W = [nz(np.cross(nz(P[min(j + 1, k - 1)] - P[max(j - 1, 0)]), Q[j])) for j in range(k)]; r.card(P, W, Q, np.full(k, rg.uniform(.004, .008)), atlas(rg.integers(0, 8), .0, .75))
    # chakka tolalari: (y, z) yo'li yon rasmdan, x old rasmdan (mm); eni atlasdan ingichka bo'lak
    mmv = lambda x, y, z: np.array([x / 1000, y / 1000 + c['y0'], z / 1000 + c['ez']])
    A = [(-22, 60), (-14, 40), (-2, 22), (6, 5), (12, -12), (24, -30), (30, -48), (25, -66), (30, -86), (38, -104), (34, -122)]; X = [58, 66, 70, 71, 71, 71, 69, 68, 66, 62, 60]
    B = [(18, 6), (24, -8), (30, -20), (33, -34), (30, -50), (24, -64), (27, -80), (33, -94)]; XB = [75, 75, 74, 73, 73, 71, 69, 66]
    for s in (1, -1):
        for pa, xs, n, w0 in ((A, X, 7, .0042), (B, XB, 4, .0030)):
            for i in range(n):
                k = 26; t = np.linspace(0, 1, len(pa)); te = np.linspace(0, rg.uniform(.72, 1), k); of = rg.normal(size=3) * [1.6, 2.6, 2.0]; ph = rg.uniform(0, 6); wv = rg.uniform(1.0, 2.6)
                y = np.interp(te, t, [p[0] for p in pa]); z = np.interp(te, t, [p[1] for p in pa]); x = np.interp(te, t, xs); sm = lambda a: np.convolve(np.pad(a, 3, 'edge'), np.ones(7) / 7, 'valid'); y, z, x = sm(y), sm(z), sm(x); g_ = sst(0, .3, te)
                P = [mmv(s * (x[j] + of[0] * g_[j] + wv * g_[j] * np.sin(ph + te[j] * 9)), y[j] + of[1] * g_[j] + wv * 1.4 * g_[j] * np.cos(ph + te[j] * 11), z[j]) for j in range(k)]
                nn = nz(np.array([s * .9, -.45, 0])); W = [nz(np.cross(nz(P[min(j + 1, k - 1)] - P[max(j - 1, 0)]), nn)) for j in range(k)]; q = rg.integers(0, 8); u0 = (q + rg.uniform(.2, .6)) / 8; r.card(np.array(P), W, [nn] * k, w0 * rg.uniform(.5, 1.1) * (1 - .4 * te), (u0, u0 + .028, .0, 1.))
    return r
def lashes(V, FF, eyes, c, dens=1.):
    """Kipriklar: qovoq chetidan chiqadigan egri kartalar; vazn va ifoda qovoqdan olinadi"""
    r = Out(); rg = np.random.default_rng(9); return r
def moustache(V, F, c, seed=2):
    rg = np.random.default_rng(seed); bv = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(map(int, f)) for f in F]); o = Out()
    for i in range(420): # 01/30-rasm: burun tagidan boshlanib lab burchagiga tushadi
        u = rg.uniform(-1, 1); a = abs(u); s = np.sign(u); x = u * .0330; zc = -.0565 - .0075 * a ** 1.7; th = .0056 * (1 - .55 * a * a) * (.72 + .28 * sst(0, .12, a)); h = bv.ray_cast(Vector((x, -1, zc + rg.uniform(-.8, 1) * th + c['ez'])), Vector((0, 1, 0)))
        if h[0] is None: continue
        n = np.array(h[1]); p = np.array(h[0]); d = nz(np.array([s * lerp(.22, .9, a ** .6), 0, -.72]) + rg.normal(size=3) * .13); d = nz(d - n * d.dot(n)); L = lerp(.0066, .0088, a) * rg.uniform(.8, 1.1); lf = rg.uniform(.10, .26); P = [p - n * .0004, p + d * L * .5 + n * L * lf, p + d * L + n * L * lf * 1.1]
        for j in (1, 2):
            q = bv.find_nearest(Vector(P[j])); m = np.array(q[1]); e = (P[j] - np.array(q[0])).dot(m)
            if e < .0007: P[j] = P[j] + m * (.0007 - e)
        w = nz(np.cross(d, n) + n * rg.normal() * .25); q = rg.integers(0, 8); o.card(np.array(P), [w] * 3, [n] * 3, np.array([1, .95, .6]) * .0030, atlas(q, .80, 1.) if rg.random() < .6 else ((q + .3) / 8, (q + .7) / 8, .72, .98))
    return o
