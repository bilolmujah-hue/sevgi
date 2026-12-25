# Soch: hajmli qobiq (kalla ustida, siluet namunadan) + tutam kartalari + (qiz) tugun va chakka tolalari + mo'ylov.
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import os
import nuqta
from umumiy import bil, blur, lin, lum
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
RI, SG = 74, 136; TH = 2.8 # halqa, bo'lak, eng katta qutb burchagi
CEN = {'f': (52, 28), 'm': (32, 24)} # markaz (y,z) mm
def field(c, g):
    S = c['S']; Z = np.array(S['z'], float)
    def F(p): # p mm (x,y,z): <1 ichkarida
        w = np.interp(p[:, 2], Z, S['w']); f = np.interp(p[:, 2], Z, S['f']); b = np.interp(p[:, 2], Z, S['b']); yc = CEN[g][0] + 0 * f; h = np.where(p[:, 1] < yc, np.maximum(yc - f, 4), np.maximum(b - yc, 4))
        r = np.abs(p[:, 0] / np.maximum(w, 2)) ** S['n'] + np.abs((p[:, 1] - yc) / h) ** S['n']; return np.where(p[:, 2] > Z[-1], 9, r)
    return F
RASM = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../assets-src/juft/rasm'); _r = {}
def relyef(n, ppm): # rasm yorug'ligidan balandlik: yorug' tutam tashqarida, qorong'i oraliq ichkarida
    if n not in _r:
        w, h, _ = map(int, open(f'{RASM}/{n}.raw.txt').read().split()); I = np.fromfile(f'{RASM}/{n}.raw', np.uint8).reshape(h, w, 3).astype(np.float32) / 255; bg = (I.max(2) - I.min(2) < .09) & (I.min(2) > .5); l = np.sqrt(lum(lin(I))); l[bg] = np.median(l[~bg]); k = ppm / 1000; a = blur(l, 1.1 * k) - blur(l, 8 * k); _r[n] = a / a[~bg].std()
    return _r[n]
def rel4(c, P, N, kal=None): # to'rt rasmdan vaznli relyef (P, N — mm, birlik)
    o, y, r, t = c['old'], c['yon'], c['orqa'], c['tepa']; ax = np.abs(P[:, 0]); L = [(o, o[1] + P[:, 0] * o[3] / 1e3, o[2] - P[:, 2] * o[4] / 1e3, -N[:, 1]), (y, y[1] + P[:, 1] * y[3] / 1e3, y[2] - P[:, 2] * y[4] / 1e3, np.abs(N[:, 0]))]
    if kal: q, u = kal['orqa'], kal['tepa']; C = kal['C']; L += [(r, q[0] - P[:, 0] * q[2] / 1e3, q[1] - (P[:, 2] - C[2]) * q[3] / 1e3, N[:, 1]), (t, u[0] + P[:, 0] * u[2] / 1e3, u[1] - (P[:, 1] - C[1]) * u[3] / 1e3, N[:, 2] * .8)]
    else: L += [(r, r[1] - P[:, 0] * r[3] / 1e3, r[2] - P[:, 2] * r[4] / 1e3, N[:, 1]), (t, t[1] + P[:, 0] * t[3] / 1e3, t[2] - (P[:, 1] - t[5]) * t[4] / 1e3, N[:, 2] * .9)]
    A = W = 0
    for (n, *_, p4), x, z, w in [((k[0], k[4]), x, z, w) for k, x, z, w in L]: w = np.clip(w, 0, 1) ** 4 + 1e-6; A = A + np.clip(bil(relyef(n, p4)[..., None], x, z)[..., 0], -2, 2) * w; W = W + w
    return A / W
def nz2(P, d): # silliq qobiq normali (taxminan: gradient o'rniga yo'nalish va shakl o'rtachasi)
    A = P.reshape(RI + 1, SG + 1, 3); a = np.gradient(A, axis=0); b = (np.roll(A[:, :-1], -1, 1) - np.roll(A[:, :-1], 1, 1)); b = np.concatenate([b, b[:, :1]], 1); n = np.cross(a, b).reshape(-1, 3); l = np.linalg.norm(n, axis=1, keepdims=True); n = np.where(l > 1e-6, n / np.maximum(l, 1e-6), d); return n * np.sign((n * d).sum(1, keepdims=True) + 1e-9)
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
    sk = C + d * rk[:, None]; e = nuqta.soch_e(c, sk); fr_ = sst(12, -16, sk[:, 1]) * sst(0, 20, sk[:, 2]) if g == 'm' else 0; L = sst(0, c['lift'] + 11 * fr_, e) # yigit: peshona va chakkada soch ildizdan asta ko'tariladi
    if g == 'm': L = np.where((sk[:, 1] > -6) & (sk[:, 1] < 40) & (sk[:, 2] < 14), np.minimum(L, .5), L)
    r = lerp(rk - 1.2, np.maximum(rs, rk + 2.5), L)
    nn = nz2(C + d * rs[:, None], d); hh = rel4(c, C + d * rs[:, None], nn); q = hh.reshape(RI + 1, SG + 1); q[0] = q[0].mean(); q[:, -1] = q[:, 0]; top = sst(20, 75, sk[:, 2]); r = r + L * hh * (lerp(.9, 3.9, top) * lerp(1, .3, sst(-38, -60, (C + d * rs[:, None])[:, 1])) if g == 'm' else .45)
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
    """Tugun: qiya yassi shar, burama tolalari foto relyefdan; UV — qobiq xaritasining bo'sh burchagidagi doira"""
    T_ = nuqta.TUG; W = lambda p: np.array([p[0] / 1000, p[1] / 1000 + c['y0'], p[2] / 1000 + c['ez']]); C = np.array(T_['C'], float); ax = nz(np.array(T_['a'], float)); u = np.array([1., 0, 0]); v = np.cross(ax, u); n, m = 44, 84
    T, A = np.meshgrid(np.linspace(0, T_['th'], n + 1), np.arange(m + 1) / m * 2 * np.pi, indexing='ij'); ro = np.sin(T); h = np.cos(T); e = 2.25; k = (np.abs(ro) ** e + np.abs(h) ** e) ** (-1 / e); dim = 7 * np.exp(-(ro / .22) ** 2) * (h > 0)
    rad = (np.cos(A)[..., None] * u + np.sin(A)[..., None] * v); P = C + rad * (ro * k * T_['R'])[..., None] + ax * (h * k * T_['H'] - dim)[..., None]; N0 = nz3(rad * (ro / T_['R'])[..., None] + ax * (h / T_['H'])[..., None]); hh = rel4(c, P.reshape(-1, 3), N0.reshape(-1, 3), T_).reshape(n + 1, m + 1); hh[0] = hh[0].mean(); hh[:, -1] = hh[:, 0]; P = P + N0 * (hh * 2.6)[..., None]
    a = np.gradient(P, axis=0); q = P[:, :-1]; b = np.roll(q, -1, 1) - np.roll(q, 1, 1); b = np.concatenate([b, b[:, :1]], 1); N = nz3(np.cross(a, b)); N *= np.sign((N * N0).sum(-1, keepdims=True) + 1e-9); N[0] = ax; cu, cv, r0 = T_['uv']; o = Out(); t = T / T_['th'] * r0
    o.v = [W(p) for p in P.reshape(-1, 3)]; o.n = list(N.reshape(-1, 3)); o.u = [tuple(x) for x in np.stack([cu + t * np.cos(A), cv + t * np.sin(A)], -1).reshape(-1, 2)]; I = lambda i, j: i * (m + 1) + j
    for i in range(n):
        for j in range(m):
            if i: o.f.append((I(i, j), I(i + 1, j), I(i, j + 1)))
            o.f.append((I(i + 1, j), I(i + 1, j + 1), I(i, j + 1)))
    return o
def nz3(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)
def tola(r, P, Q, w, rg): # bitta ingichka tola: atlas tutamining o'zagidan (shaffof emas), eni w m
    k = len(P); W = [nz(np.cross(nz(P[min(j + 1, k - 1)] - P[max(j - 1, 0)]), Q[j])) for j in range(k)]; u = (rg.integers(0, 8) + .5) / 8; v0 = rg.uniform(.02, .3); r.card(np.array(P), W, Q, w * (1 - .75 * np.linspace(0, 1, k) ** 2), (u - .012, u + .012, v0, v0 + .5))
def atlas(i, v0=0., v1=1., m=.0): # 8 tutam, eni 1/8
    return ((i + .04 + m) / 8, (i + .96 - m) / 8, v0, v1)
def near(bv, p): h = bv.find_nearest(Vector(p)); return np.array(h[0]), np.array(h[1])
def shell_bv(o): return BVHTree.FromPolygons([Vector(v) for v in o.v], o.f)
def cards_m(o, c, seed=4):
    """Yigit: qobiq ustida ingichka jingalak tolalar — siluetni tabiiy buzadi, qalin tutam yo'q"""
    rg = np.random.default_rng(seed); bv = shell_bv(o); r = Out(); V = np.array(o.v); mm = (V - [0, c['y0'], c['ez']]) * 1000; F = np.array(o.f); T = V[F]; ce = mm[F].mean(1); ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    e = nuqta.soch_e(c, ce); topk = sst(35, 80, ce[:, 2])
    for n, w in ((560, (e > 12) * topk), (260, (e > 4) * (1 - topk)), (260, (e > 1) * (e < 8) * (ce[:, 2] < -55) * (ce[:, 2] > -88))):
        p = ar * w; p /= p.sum()
        for i in rg.choice(len(F), n, p=p):
            q = rg.dirichlet((1, 1, 1)) @ T[i]; q, nn = near(bv, q); m = (q - [0, c['y0'], c['ez']]) * 1000; t = sst(35, 80, m[2]); s = np.sign(m[0]) or 1; fr = sst(-30, -60, m[1]) * t
            d = nz(lerp(np.array([0, .45 if m[1] < 60 else .1, -.9]), np.array([.55 * s + .5 * np.sin(m[1] * .06), lerp(.75, -.35, fr), lerp(.0, .8, fr)]), t) + rg.normal(size=3) * .16)
            L = lerp(.012, .036, t) * rg.uniform(.6, 1.3); k = 6; am = lerp(.0004, .0036, t) * rg.uniform(.4, 1.2); ph = rg.uniform(0, 6); H = lerp(.0008, .0034, t) * rg.uniform(.2, 1) ** 1.4; P, Q = [], []
            for j in range(k):
                a = j / (k - 1); d = nz(d - nn * d.dot(nn)); w_ = np.cross(d, nn); P.append(q + nn * (-.0010 + H * np.sin(np.pi * (a * .8 + .1))) + w_ * am * np.sin(ph + a * 6)); Q.append(nn); q, nn = near(bv, q + d * L / (k - 1))
            if min(p_[2] for p_ in P) - c['ez'] < -.100: continue # bo'yinga tushib qolmasin
            tola(r, P, Q, rg.uniform(.0006, .0011), rg)
    # peshona chizig'i: terining o'zidan chiqib qobiqqa qo'shiladigan ingichka tolalar (chegara keskin bo'lmaydi)
    y, z, ax = ce[:, 1], ce[:, 2], np.abs(ce[:, 0]); ch = (e > -1.5) * (e < 7) * np.exp(-((e - 1.5) / 3.) ** 2)
    for n, w, old in ((330, ch * (y < -22) * (z > 48), True), (260, ch * (y >= -26) * (y < 6) * (z > -18) * (z < 66), False)):
        p = ar * w; p /= p.sum()
        for i in rg.choice(len(F), n, p=p):
            q = rg.dirichlet((1, 1, 1)) @ T[i]; q, nn = near(bv, q); m = (q - [0, c['y0'], c['ez']]) * 1000; s = np.sign(m[0]) or 1; k = 6; a_ = min(1, abs(m[0]) / 60)
            d = nz((np.array([s * lerp(.12, .75, a_), .1, lerp(1., .55, a_)]) if old else np.array([.1 * s, .75, -.45])) + rg.normal(size=3) * .24); L = rg.uniform(.010, .026) if old else rg.uniform(.007, .014); H = rg.uniform(.0004, .0016); P, Q = [], []
            for j in range(k): a = j / (k - 1); d = nz(d - nn * d.dot(nn)); P.append(q + nn * (.0005 + H * np.sin(np.pi * a * .9))); Q.append(nn); q, nn = near(bv, q + d * L / (k - 1))
            tola(r, P, Q, rg.uniform(.0004, .0008), rg)
    return r
def cards_f(o, c, bn, seed=6):
    """Qiz: silliq sochdan chiqib turgan yakka tolalar, tugun atrofidagi tolalar, chakkadan osilgan uzun to'lqinli tolalar (05, 08-rasm)"""
    rg = np.random.default_rng(seed); bv = shell_bv(o); r = Out(); V = np.array(o.v); mm = (V - [0, c['y0'], c['ez']]) * 1000; F = np.array(o.f); T = V[F]; ce = mm[F].mean(1); ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); e = nuqta.soch_e(c, ce); knot = np.array([0, .112 + c['y0'], .098 + c['ez']])
    w = ar * (e > 3) * np.where(e < 14, 1.6, 1); w /= w.sum()
    for i in rg.choice(len(F), 320, p=w):
        q = rg.dirichlet((1, 1, 1)) @ T[i]; q, nn = near(bv, q); P, Q = [], []; k = 7; L = rg.uniform(.02, .06); H = .0004 + .0052 * rg.random() ** 3; ph = rg.uniform(0, 6)
        for j in range(k):
            a = j / (k - 1); d = nz(knot - q); d = nz(d - nn * d.dot(nn)); w_ = np.cross(d, nn); P.append(q + nn * (-.0008 + H * np.sin(np.pi * (a * .8 + .1))) + w_ * .0014 * np.sin(ph + 4 * a)); Q.append(nn); q, nn = near(bv, q + d * L / (k - 1))
        tola(r, P, Q, rg.uniform(.0006, .0010), rg)
    BV = np.array(bn.v); BN = np.array(bn.n); C = BV.mean(0)
    for i in rg.choice(len(BV), 150):
        q, nn = BV[i], BN[i]; ax = nz(np.array(nuqta.TUG['a'], float)); d = nz(np.cross(ax, nz(q - C)) * rg.choice([-1, 1]) + rg.normal(size=3) * .5); P, Q = [], []; L = rg.uniform(.02, .055); H = .001 + .008 * rg.random() ** 2
        for j in range(7): a = j / 6; d = nz(d - nz(q - C) * .25); P.append(q + nn * (-.001 + H * np.sin(np.pi * a * .9))); Q.append(nn); q = q + d * L / 6
        tola(r, P, Q, rg.uniform(.0006, .0010), rg)
    mmv = lambda x, y, z: np.array([x / 1000, y / 1000 + c['y0'], z / 1000 + c['ez']])
    A = [(-8, 50), (-10, 40), (-6, 24), (2, 8), (10, -10), (18, -28), (22, -46), (20, -64), (24, -84), (30, -102), (28, -122), (32, -138)]; X = [57, 64, 72, 75, 77, 78, 78, 77, 77, 76, 75, 74]
    B = [(16, 8), (22, -4), (28, -18), (33, -34), (31, -50), (27, -64), (29, -80), (34, -96), (32, -110)]; XB = [76, 78, 81, 82, 82, 81, 80, 79, 78]; sm = lambda a: np.convolve(np.pad(a, 3, 'edge'), np.ones(7) / 7, 'valid')
    for s in (1, -1):
        for pa, xs, n in ((A, X, 9), (B, XB, 6)):
            for i in range(n):
                k = 30; t = np.linspace(0, 1, len(pa)); te = np.linspace(0, rg.uniform(.55, 1), k); of = rg.normal(size=3) * [2.4, 4.0, 2.0]; ph = rg.uniform(0, 6); wv = rg.uniform(1.2, 3.6); fq = rg.uniform(9, 14)
                y = sm(np.interp(te, t, [p[0] for p in pa])); z = sm(np.interp(te, t, [p[1] for p in pa])); x = sm(np.interp(te, t, xs)); g_ = sst(0, .35, te)
                P = [mmv(s * (x[j] + max(of[0], -1.5) * g_[j] + wv * g_[j] * (.6 + np.sin(ph + te[j] * fq))), y[j] + of[1] * (.4 + .6 * g_[j]) + wv * 1.3 * g_[j] * np.cos(ph + te[j] * fq), z[j]) for j in range(k)]
                tola(r, P, [nz(np.array([s * .8, -.6, 0]))] * k, rg.uniform(.0010, .0017), rg)
    return r
def lashes(V, FF, EF, c, g, seed=9):
    """Kipriklar: qovoq qirrasidan chiqadigan egri ingichka tolalar (old nur bilan ko'z soqqasi chegarasi topiladi)"""
    r = Out(); r.bl = []; rg = np.random.default_rng(seed); A = [tuple(map(int, f)) for f in FF]; B = [tuple(map(int, f)) for f in EF]; bv = BVHTree.FromPolygons([Vector(v) for v in V], A + B); na = len(A)
    hit = lambda x, z: bv.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0))); x0, x1 = (.0195, .0445) if g == 'm' else (.0185, .0445)
    for s in (1, -1):
        for up in (1, -1):
            R = []
            for x in np.linspace(x0, x1, 26):
                p = None
                for z in np.arange(.010, -.010, -.0003)[::up]:
                    h = hit(s * x, c['ez'] + z)
                    if h[0] is None: continue
                    if h[2] >= na: break
                    p = np.array(h[0])
                else: p = None
                if p is not None: R.append((x, p))
            if len(R) < 5: print('kiprik topilmadi', s, up); continue
            xs = np.array([q[0] for q in R]); Ps = np.array([q[1] for q in R]); Ps[:, 2] = np.convolve(np.pad(Ps[:, 2], 2, 'edge'), np.ones(5) / 5, 'valid'); n = (95 if up > 0 else 40) if g == 'f' else (60 if up > 0 else 26)
            for i in range(n):
                x = rg.uniform(xs[0], xs[-1]); a = (x - xs[0]) / (xs[-1] - xs[0]); p = np.array([np.interp(x, xs, Ps[:, j]) for j in range(3)]); L = (.0068 if g == 'f' else .0042) * (.55 + .45 * np.sin(np.pi * min(1, .25 + a * .75))) * rg.uniform(.7, 1.1) * (1 if up > 0 else .45); d = nz(np.array([s * lerp(-.25, .75, a) + rg.normal() * .12, -1., up * (-.05)])); u = np.array([0, 0, up * 1.]); P = [p + d * L * t + u * L * .62 * t ** 2 for t in (0, .35, .7, 1)]; yp = [p + d * L * .8 * t + np.array([0, 0, -1.]) * L * (.45 if up > 0 else .8) * t for t in (0, .35, .7, 1)]; r.bl += [y_ - x_ for x_, y_ in zip(P, yp) for _ in (0, 1)]
                k = 4; W = [nz(np.cross(d, u))] * k; r.card(np.array(P) + [0, -.0002, 0], W, [np.array([0, -1., 0])] * k, np.array([1, .8, .5, .12]) * (.00034 if up > 0 else .00022), (0, 1, 0, 1))
    return r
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
