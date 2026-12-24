# Kiyim generatori: har obraz tana ustiga alohida mesh bo'lib quriladi (tana sirti nurlar bilan o'lchanadi, ustiga mato erkinligi va burma).
#   blender -b --factory-startup assets-src/juft/<g>/odam.blend --python scripts/blender/juft/libos.py -- <g> <chiqish papka> [raqamlar]
# UV metrda (mato plitkasi takrorlanadi). Material nomi: "<to'qima>_<rang hex>" — o'yinda shu nomdan yasaladi. Vertex rangi: burma soyasi va yemirilish.
import bpy, sys, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
A_ = sys.argv[sys.argv.index('--') + 1:]; g, OUT = A_[:2]; ONLY = A_[2:]; os.makedirs(OUT, exist_ok=True); GEO = np.load(os.path.join(os.path.dirname(bpy.data.filepath), 'geo.npz')); M_ = g == 'm'
V, F, MT, WT = GEO['V'], GEO['F'], GEO['M'], GEO['W']; BN = [str(x) for x in GEO['bones']]; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); J = {b.name.replace('mixamorig:', ''): np.array(b.head_local) for b in arm.data.bones}; bi = {n.replace('mixamorig:', ''): i for i, n in enumerate(BN)}
nz = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); lerp = lambda a, b, t: a + (b - a) * t
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
col = lambda p: WT[:, [i for n, i in bi.items() if any(k in n for k in p)]].sum(1)
wa = col(('Arm', 'Hand')); isarm = wa[F].mean(1) > .55; low = V[F][:, :, 2].mean(1) < J['Head'][2] - .005; cen = V[F].mean(1); body = (MT == 0) | ((MT == 1) & low)
handf = (MT == 0) & (WT[:, [i for n, i in bi.items() if 'Hand' in n]].sum(1)[F].mean(1) > .5)
def bvh(m): return BVHTree.FromPolygons([Vector(v) for v in V], [tuple(map(int, f)) for f in F[m]])
SX = J['LeftArm'][0] + (.002 if M_ else .010); BT = bvh(body & (wa[F].mean(1) < .93)); BT0 = bvh(body & ~isarm); BA = {s: bvh(body & (wa[F].mean(1) > .3) & (cen[:, 0] * s > 0) & ~handf) for s in (1, -1)}; BL = {s: bvh((MT == 0) & ~isarm & (cen[:, 0] * s > 0) & (cen[:, 2] < 1.12)) for s in (1, -1)}
def kd(m):
    ids = np.unique(F[m]); t = KDTree(len(ids)); [t.insert(V[i], int(i)) for i in ids]; t.balance(); return t
KT = kd(body & ~isarm & (cen[:, 2] > .8)); KA = {s: kd(body & (wa[F].mean(1) > .1) & (cen[:, 0] * s > 0) & ~handf) for s in (1, -1)}; KL = {s: kd((MT == 0) & (cen[:, 0] * s > 0) & (cen[:, 2] < 1.05) & ~isarm) for s in (1, -1)}
def ray(b, c, d, R=.6): h = b.ray_cast(Vector(c + d * R), Vector(-d), R); return R - h[3] if h[0] else np.nan
def fillnan(a): # halqa bo'yicha bo'sh joyni to'ldirish
    for i in range(len(a)):
        k = np.isfinite(a[i])
        if k.any() and not k.all(): n = a.shape[1]; x = np.arange(n); xx = np.r_[x[k] - n, x[k], x[k] + n]; a[i] = np.interp(x, xx, np.tile(a[i][k], 3))
    for j in range(a.shape[1]):
        k = np.isfinite(a[:, j])
        if not k.all(): a[:, j] = np.interp(np.arange(len(a)), np.where(k)[0], a[k, j])
    return a
def smooth(a, n, per=True):
    for _ in range(n): q = np.vstack([a[:1], a, a[-1:]]); h = (np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 2 if per else np.hstack([a[:, :1], (a[:, :-2] + a[:, 2:]) / 2, a[:, -1:]]); a = a * .4 + h * .3 + (q[:-2] + q[2:]) * .15
    return a
class Mesh:
    def __init__(s): s.v, s.f, s.u, s.c, s.w, s.m, s.mats, s.n = [], [], [], [], [], [], [], 0
    def add(s, P, faces, uv, c, W, mat):
        P = np.asarray(P, float).reshape(-1, 3); k = len(P); mi = s.mats.index(mat) if mat in s.mats else (s.mats.append(mat), len(s.mats) - 1)[1]
        s.v.append(P); s.u.append(np.asarray(uv, float).reshape(-1, 2)); s.c.append(np.broadcast_to(np.asarray(c, float).reshape(-1), (k,)) if np.ndim(c) else np.full(k, float(c))); s.w.append(W if W.ndim == 2 else np.tile(W, (k, 1))); s.f += [tuple(s.n + i for i in f) for f in faces]; s.m += [mi] * len(faces); s.n += k
one = lambda n: np.eye(len(BN))[bi[n]]
def quads(r, c, wrap=False): # r x c panjara; yo'nalish: ustun o'ngga, qator yuqoriga -> tashqariga
    o = []
    for i in range(r - 1):
        for j in range(c - (0 if wrap else 1)): a, b = i * c + j, i * c + (j + 1) % c; o.append((a, b, b + c, a + c))
    return o
def wsm(W, r, c, n=2, wrap=False):
    A = W.reshape(r, c, -1)
    for _ in range(n): q = np.concatenate([A[:1], A, A[-1:]]); h = (np.roll(A, 1, 1) + np.roll(A, -1, 1)) / 2 if wrap else np.concatenate([A[:, :1], (A[:, :-2] + A[:, 2:]) / 2, A[:, -1:]], 1); A = A * .4 + h * .3 + (q[:-2] + q[2:]) * .15
    A = A.reshape(r * c, -1); k = np.sort(A, 1)[:, -4][:, None]; A = np.where(A >= k, A, 0); return A / A.sum(1, keepdims=True)
def wnear(t, P, k=6):
    W = np.zeros((len(P), len(BN)))
    for i, p in enumerate(P):
        r = t.find_n(Vector(p), k); q = np.array([1 / (x[2] + .004) for x in r]); W[i] = (q[:, None] * WT[[x[1] for x in r]]).sum(0) / q.sum()
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
rg = np.random.default_rng(5)
def noise(u, v, seed, f=1.): # silliq shovqin (-1..1): bir necha yo'nalgan to'lqin
    r = np.random.default_rng(seed); o = 0
    for i in range(7): a = r.uniform(0, 6.28); k = r.uniform(14, 42) * f; o = o + np.sin(u * k * np.cos(a) + v * k * np.sin(a) + r.uniform(0, 6.28) + 1.3 * np.sin(u * k * .31 + v * k * .27 + r.uniform(0, 6)))
    return o / 3.2
# ------------------------------------------------------------------ yoqa chiziqlari (burchak bo'yicha: old, yon, orqa)
if M_: NK = dict(top=[(0, -.0655, 1.5085), (.0235, -.0600, 1.5125), (.0495, -.0440, 1.5250), (.0665, -.0200, 1.5400), (.0700, .0140, 1.5530), (.0480, .0500, 1.5620), (0, .0660, 1.5645)], bot=[(0, -.0905, 1.4805), (.0330, -.0840, 1.4850), (.0650, -.0590, 1.5005), (.0830, -.0240, 1.5200), (.0855, .0190, 1.5405), (.0590, .0660, 1.5470), (0, .0855, 1.5470)])
else: NK = dict(top=[(0, -.0060, 1.4300), (.0300, .0010, 1.4340), (.0530, .0200, 1.4460), (.0665, .0450, 1.4600), (.0680, .0760, 1.4700), (.0470, .1080, 1.4735), (0, .1230, 1.4730)], bot=[(0, -.0310, 1.4080), (.0370, -.0230, 1.4120), (.0690, .0020, 1.4300), (.0890, .0350, 1.4530), (.0880, .0780, 1.4620), (.0570, .1190, 1.4550), (0, .1370, 1.4530)])
def curve(K, a): # a: 0 old, pi orqa, davriy
    a = np.mod(a, 2 * np.pi); m = np.where(a > np.pi, 2 * np.pi - a, a); s = np.where(a > np.pi, -1, 1); key = np.array([0, .4, .85, 1.3, 1.8, 2.45, np.pi]); K = np.array(K); kk = np.r_[-key[:0:-1], key, 2 * np.pi - key[-2::-1]]; mir = lambda j, sg: np.r_[sg * K[:0:-1, j], K[:, j], sg * K[-2::-1, j]]
    f = lambda j, sg: sum(w * np.interp(m + e, kk, mir(j, sg)) for e, w in ((-.3, .1), (-.15, .2), (0, .4), (.15, .2), (.3, .1))); return np.stack([f(0, -1) * s, f(1, 1), f(2, 1)], -1)
NECKC = np.array([0, .004, 1.53]) if M_ else np.array([0, .066, 1.46])
class Torso:
    NP, ZP = 96, (1.30 if M_ else 1.255)
    def __init__(s, z0, ease, drape=.35, blous=0., hemw=.06, tight=.006, fold=.0025, seed=1, neck='bot', lift=0., nl=0.):
        s.z0 = z0; ph = np.arange(s.NP) / s.NP * 2 * np.pi; s.ph = ph; hemw = max(hemw, .002); n1, n2 = 44, 24; s.n1, s.n2 = n1, n2; zz = np.linspace(z0, s.ZP, n1); yc = []
        for z in zz: a, b = ray(BT, np.array([0, .02, z]), np.array([0, -1., 0])), ray(BT, np.array([0, .02, z]), np.array([0, 1., 0])); yc.append(.02 + ((b if b == b else .1) - (a if a == a else .1)) / 2)
        s.yc = np.convolve(np.pad(yc, 4, 'edge'), np.ones(9) / 9, 'valid'); s.zz = zz; pv = np.array([0, s.yc[-1], s.ZP]); s.pv = pv; a = np.linspace(0, 2 * np.pi, 400, endpoint=False); N = curve(NK[neck], a) - pv; N = N + nz(N * [1, 1, 0]) * nl; az = np.mod(np.arctan2(N[:, 0], -N[:, 1]), 2 * np.pi); o = np.argsort(az); el = np.arctan2(N[:, 2], np.hypot(N[:, 0], N[:, 1])); rr = np.linalg.norm(N, axis=1); s.el = np.interp(ph, az[o], el[o], period=2 * np.pi); s.re = np.interp(ph, az[o], rr[o], period=2 * np.pi)
        R = np.full((n1 + n2, s.NP), np.nan); s.D = np.zeros((n1 + n2, s.NP, 3)); s.C = np.zeros((n1 + n2, 3)); h = np.stack([np.sin(ph + .004), -np.cos(ph + .004), 0 * ph], 1)
        for i in range(n1 + n2):
            if i < n1: s.C[i] = [0, s.yc[i], zz[i]]; D = h
            else: t = (i - n1 + 1) / n2; e = s.el * t; s.C[i] = pv; D = h * np.cos(e)[:, None] + np.array([0, 0, 1.]) * np.sin(e)[:, None]
            s.D[i] = D
            for j in range(s.NP):
                r = ray(BT, s.C[i], D[j], .5)
                if r != r: continue
                lim = SX / max(abs(D[j][0]), 1e-6)
                if s.C[i][2] + D[j][2] * r < s.ZP - .005 and i < n1: r = ray(BT0, s.C[i], D[j], .5)
                if r == r and not (i < n1 and abs(D[j][0]) > .6 and r > (.235 if M_ else .205)): R[i, j] = min(r, lim)
        R = fillnan(R); R = smooth(R, 5); dz = (s.ZP - z0) / (n1 - 1); lvl = np.r_[zz, s.ZP + .2 * np.arange(1, n2 + 1) / n2]; s.lvl = lvl; k = sst(0, hemw * .4, lvl - z0 - hemw)[:, None]
        for i in range(n1 + 2, -1, -1): R[i] = np.maximum(R[i], R[i + 1] - drape * dz) if drape else R[i]
        R0 = R.copy(); U, Lv = np.meshgrid(ph * .16, lvl, indexing='xy'); fo = noise(U * 1.6, Lv, seed) * fold * (.6 + .9 * np.exp(-((Lv - (z0 + hemw + .06)) / .07) ** 2)); fo += np.sin((Lv - z0) * 70 + 3.2 * noise(U, Lv * .6, seed + 9, .7)) * np.clip(noise(U, Lv * .3, seed + 5, .8) + .2, 0, 1) * fold * .9 * np.exp(-((Lv - z0 - hemw - .05) / .05) ** 2)
        s.fo = fo * k * sst(0, .5, 1 - (lvl[:, None] - s.ZP) / .2); bl = blous * np.exp(-((lvl - z0 - hemw - .022) / .035) ** 2)[:, None] * k; R = R0 + lerp(tight, ease, k) + bl + s.fo
        t = np.clip((np.arange(n1 + n2) - n1 + 1) / n2, 0, 1)[:, None]; b = sst(.62, 1, t); s.R = smooth(R * (1 - b) + s.re * b, 1); s.R += lift * sst(0, .3, t) * (1 - b); s.S = np.r_[0, np.cumsum(np.linalg.norm(np.diff((s.C[:, None] + s.D * s.R[..., None])[:, 0], axis=0), axis=1))]
    def at(s, ph, r, off=0.): # r — qator (kasr), ph — burchak
        ph, r = np.broadcast_arrays(np.asarray(ph, float), np.asarray(r, float)); j = np.mod(ph, 2 * np.pi) / (2 * np.pi) * s.NP; i = np.clip(r, 0, s.n1 + s.n2 - 1.001); i0, j0 = i.astype(int), j.astype(int) % s.NP; fi, fj = (i - i0)[..., None], (j - np.floor(j))[..., None]; j1 = (j0 + 1) % s.NP; off = np.asarray(off)[..., None] if np.ndim(off) else off
        P = s.C[:, None] + s.D * s.R[..., None]; b = lambda A: (A[i0, j0] * (1 - fj) + A[i0, j1] * fj) * (1 - fi) + (A[i0 + 1, j0] * (1 - fj) + A[i0 + 1, j1] * fj) * fi; return b(P) + b(s.D) * off
    def sh(s, ph, r): j = (np.mod(ph, 2 * np.pi) / (2 * np.pi) * s.NP).astype(int) % s.NP; i = np.clip(np.asarray(r), 0, s.n1 + s.n2 - 1).astype(int); return 1 + np.clip(s.fo[i, j] * 34, -.16, .10)
    def row(s, z): return np.interp(z, s.lvl[:s.n1], np.arange(s.n1))
def grid(ms, P, uv, c, W, mat, wrap=False): r, k = P.shape[:2]; ms.add(P, quads(r, k, wrap), uv, c, W, mat)
def torso(ms, T, mat, rib=None, op=None, ribw=.06, nc=100, lip=.022):
    """op: old ochiqligi (qator -> yarim burchak). Ichki cheti qayrilgan (qalinlik)"""
    rows = np.r_[np.linspace(0, T.n1 + T.n2 - 1, T.n1 + T.n2 + 10)]; L = [(3, -.006), (0, -.006)] + [(r, 0.) for r in rows]; L += [(rows[-1], -.004), (rows[-1] - 3, -.007)]; r = np.array([x[0] for x in L], float); o = np.array([x[1] for x in L])
    if op: t = np.linspace(0, 1, nc); po = np.array([op(x) for x in r]); ph = po[:, None] + (2 * np.pi - 2 * po[:, None]) * t; ph = np.hstack([ph[:, :1] + .10, ph[:, :1], ph, ph[:, -1:], ph[:, -1:] - .10]); oo = np.hstack([np.full((len(r), 2), -.007), np.repeat(o[:, None], nc, 1), np.full((len(r), 2), -.007)]); wrap = False
    else: ph = np.broadcast_to(np.arange(nc + 1) / nc * 2 * np.pi, (len(r), nc + 1)); oo = np.broadcast_to(o[:, None], ph.shape); wrap = False
    rr = np.broadcast_to(r[:, None], ph.shape); P = T.at(ph, rr, oo); sv = np.interp(r, np.arange(len(T.S)), T.S); uv = np.stack([ph * .165, np.broadcast_to(sv[:, None], ph.shape)], -1); c = T.sh(ph, rr) * np.where(oo < -.001, .55, 1); W = wsm(wnear(KT, P.reshape(-1, 3)), *ph.shape)
    if rib: k = int(np.argmin(np.abs(np.interp(r[2:], np.arange(len(T.lvl)), T.lvl) - T.z0 - ribw))) + 2; q = lambda a, b: (P[a:b], uv[a:b], c.reshape(ph.shape)[a:b], W.reshape(*ph.shape, -1)[a:b].reshape(-1, len(BN))); grid(ms, *q(0, k + 1), rib); grid(ms, *q(k, len(r)), mat)
    else: grid(ms, P, uv, c, W, mat)
class Arm:
    def __init__(s, sd, ease, cuff=.055, tight=.005, fold=.004, end=1., seed=2, puff=0., cuffr=0.):
        s.sd = sd; S, E, H = (J[n] * [sd, 1, 1] for n in ('LeftArm', 'LeftForeArm', 'LeftHand')); a0 = S + nz(S - E) * (.035 if M_ else .030); pts = [a0, S, E, H]; d = np.r_[0, np.cumsum([np.linalg.norm(pts[i + 1] - pts[i]) for i in range(3)])]; s.L = d[-1] * end + (.012 if end > .9 else 0); H2 = H + nz(H - E) * .03; pts[-1] = H2; d[-1] += .03; n = 46; s.n = n; t = np.linspace(0, s.L, n); s.t = t; ax = np.stack([np.interp(t, d, [p[k] for p in pts]) for k in range(3)], 1)
        for _ in range(3): q = np.vstack([ax[:1], ax, ax[-1:]]); ax = q[:-2] * .25 + ax * .5 + q[2:] * .25
        tg = nz(np.gradient(ax, axis=0)); up = np.array([0, -1., 0]); u = nz(up - tg * (tg @ up)[:, None]); v = np.cross(tg, u) * sd; s.NA = 32; th = np.arange(s.NA) / s.NA * 2 * np.pi; s.ax, s.D = ax, np.cos(th)[None, :, None] * u[:, None] + np.sin(th)[None, :, None] * v[:, None]; R = np.full((n, s.NA), np.nan)
        for i in range(n):
            for j in range(s.NA):
                r = ray(BA[sd], ax[i], s.D[i, j], .14)
                if r == r and r < (.105 if M_ else .085): R[i, j] = r
        R = smooth(fillnan(R), 5); wr = np.array(R[-1].mean()); el = d[2]; te = s.L - t; k = sst(0, .022, te - cuff)[:, None]; U = th * .06; Lt = t[:, None]
        g1, g2, n1_ = np.clip(noise(U[None] * 2, Lt * .5, seed + 4) + .35, 0, 1), np.clip(noise(U[None] * 2, Lt * .5, seed + 6) + .35, 0, 1), noise(U[None], Lt, seed + 8, .8); fo = noise(U[None] * 2, Lt * 1.1, seed) * fold * .55 + np.sin((Lt - el) * 95 + 2.6 * np.sin(th + 1) + 2.5 * n1_) * fold * .85 * g1 * np.exp(-((Lt - el) / .055) ** 2) + np.sin(te[:, None] * 100 + 2.6 * np.sin(th + seed) + 2.5 * n1_) * fold * .95 * g2 * np.exp(-((te[:, None] - cuff - .045) / .045) ** 2); s.fo = fo * k * sst(.02, .09, Lt)
        e = lerp(tight, ease * lerp(1, .8, sst(0, s.L, t))[:, None] + puff * np.exp(-((te - cuff - .035) / .045) ** 2)[:, None], k); s.R = R + e + s.fo; s.R -= ((.006 if M_ else .013) * (1 - sst(.02, .10, t)))[:, None]; s.R[0] -= .02; s.R[1] -= .006
        if cuffr: s.R = np.where(te[:, None] < cuff, np.maximum(s.R, cuffr), s.R)
        s.cuff = cuff
    def mesh(s, ms, mat, rib=None):
        i = np.r_[s.n - 4, s.n - 1, np.arange(s.n - 1, -1, -1)]; off = np.r_[-.006, -.005, np.zeros(s.n)]; th = np.r_[np.arange(s.NA), 0]; P = s.ax[i][:, None] + s.D[i][:, th] * (s.R[i][:, th] + off[:, None])[..., None]; uv = np.stack([np.broadcast_to(np.arange(s.NA + 1) / s.NA * .34, P.shape[:2]), np.broadcast_to((s.L - s.t[i])[:, None], P.shape[:2])], -1); c = (1 + np.clip(s.fo[i][:, th] * 30, -.18, .10)) * np.where(off[:, None] < -.001, .5, 1); W = wnear(KA[s.sd], P.reshape(-1, 3)); W = wsm(W, *P.shape[:2]); 
        if s.sd < 0: P, uv, c = P[:, ::-1], uv[:, ::-1], c[:, ::-1]; W = W.reshape(*P.shape[:2], -1)[:, ::-1].reshape(-1, len(BN))
        P, uv, c = P[:, ::-1], uv[:, ::-1], c[:, ::-1]; W = W.reshape(*P.shape[:2], -1)[:, ::-1].reshape(-1, len(BN)); 
        if s.sd > 0: pass
        k = int(np.argmin(np.abs(s.L - s.t[i[2:]] - s.cuff))) + 2; WW = W.reshape(*P.shape[:2], -1)
        for a, b, m in ((0, k + 1, rib or mat), (k, len(i), mat)): grid(ms, P[a:b], uv[a:b], c[a:b], WW[a:b].reshape(-1, len(BN)), m)
class Leg:
    def __init__(s, sd, z1, z0, ease, wide=None, cuff=0., fold=.004, seed=3, drape=0.):
        s.sd = sd; n = 74; s.n = n; s.z = np.linspace(z0, z1, n); H, Kn, A = (J[k] for k in ('LeftUpLeg', 'LeftLeg', 'LeftFoot')); zc = [0, A[2], Kn[2], H[2], 1.2]; s.C = np.stack([np.interp(s.z, zc, [A[0], A[0], Kn[0], H[0], H[0]]) * sd, np.interp(s.z, zc, [A[1], A[1], Kn[1], .02, .02]), s.z], 1); s.NA = 44; th = np.arange(s.NA) / s.NA * 2 * np.pi; s.th = th; s.D = np.stack([np.sin(th) * sd, -np.cos(th), 0 * th], 1); R = np.full((n, s.NA), np.nan); s.inn = np.zeros((n, s.NA), bool); foot = J['LeftFoot'][2] + .05
        for i in range(n):
            for j in range(s.NA):
                c = s.C[i].copy(); c[2] = max(c[2], foot); r = ray(BL[sd], c, s.D[j], .3); mx = abs(c[0]) / max(-s.D[j][0] * sd, 1e-6) if s.D[j][0] * sd < 0 else 9
                if r != r and mx < .5: r = mx; s.inn[i, j] = True
                R[i, j] = min(r, mx) if r == r else np.nan
        R = smooth(fillnan(R), 3); crotch = H[2] - .085; Lz = s.z[:, None]; kn = Kn[2]; n1_ = noise(th[None] * .06, Lz, seed + 8, .7); g1, g2 = np.clip(noise(th[None] * .09, Lz * .4, seed + 4) + .3, 0, 1), np.clip(noise(th[None] * .09, Lz * .4, seed + 6) + .3, 0, 1); fo = noise(th[None] * .09, Lz * .8, seed, .9) * fold * .5 + np.sin((Lz - kn) * 70 + 2.4 * np.sin(th + sd) + 2.4 * n1_) * fold * .9 * g1 * np.exp(-((Lz - kn) / .07) ** 2) * (.5 + .5 * np.cos(th - np.pi)) + np.sin((Lz - z0) * 80 + 2.6 * np.sin(th + seed) + 2.6 * n1_) * fold * 1.1 * g2 * np.exp(-((Lz - z0 - cuff - .05) / .055) ** 2) + np.sin((Lz - crotch) * 70 + 4 * np.abs(np.sin(th / 2))) * fold * .7 * np.exp(-((Lz - crotch) / .05) ** 2) * np.maximum(0, np.cos(th)); s.fo = fo * sst(z1, z1 - .09, s.z)[:, None]
        if drape:
            for i in range(n - 2, -1, -1): R[i] = np.maximum(R[i], R[i + 1] - drape * (s.z[1] - s.z[0]))
        e = np.array([ease(z) for z in s.z])[:, None]; R = R + e
        if wide: q = np.array([wide(z) for z in s.z])[:, None]; R = np.maximum(R, q * (1 - .12 * np.cos(2 * th)))
        R = R + s.fo; lim = np.abs(s.C[:, :1]) / np.maximum(-np.sin(th)[None], 1e-6); R = smooth(R, 3); s.R = np.where(np.sin(th)[None] < -1e-6, np.minimum(R, lim - .0004), R); s.cuff = cuff
    def at(s, th, z, off=0.): th, z = np.broadcast_arrays(np.asarray(th, float), np.asarray(z, float)); i = np.interp(z, s.z, np.arange(s.n)); i0 = np.clip(i.astype(int), 0, s.n - 2); f = i - i0; j = np.mod(th, 2 * np.pi) / 2 / np.pi * s.NA; j0 = j.astype(int) % s.NA; g_ = j - np.floor(j); j1 = (j0 + 1) % s.NA; r = (s.R[i0, j0] * (1 - g_) + s.R[i0, j1] * g_) * (1 - f) + (s.R[i0 + 1, j0] * (1 - g_) + s.R[i0 + 1, j1] * g_) * f; C = s.C[i0] * (1 - f)[..., None] + s.C[i0 + 1] * f[..., None]; return C + np.stack([np.sin(th) * s.sd, -np.cos(th), 0 * th], -1) * (r + off)[..., None]
    def w(s, P): return wnear(KL[s.sd], P)
    def mesh(s, ms, mat, rib=None, wear=0.):
        i = np.r_[4, 0, np.arange(s.n)]; off = np.r_[-.006, -.005, np.zeros(s.n)]; j = np.r_[np.arange(s.NA), 0]; P = s.C[i][:, None] + s.D[j][None] * (s.R[i][:, j] + off[:, None])[..., None]; uv = np.stack([np.broadcast_to(np.arange(s.NA + 1) / s.NA * .46, P.shape[:2]), np.broadcast_to(s.z[i][:, None], P.shape[:2])], -1); th = s.th[j][None]; zz = s.z[i][:, None]; c = (1 + np.clip(s.fo[i][:, j] * 26, -.17, .10)) * np.where(off[:, None] < -.001, .5, 1) * (1 + wear * np.exp(-((np.mod(th + np.pi, 2 * np.pi) - np.pi) / .6) ** 2) * (np.exp(-((zz - .70) / .12) ** 2) + .7 * np.exp(-((zz - .48) / .06) ** 2))); W = wsm(s.w(P.reshape(-1, 3)), *P.shape[:2], 3)
        if s.sd < 0: P, uv, c = P[:, ::-1], uv[:, ::-1], c[:, ::-1]; W = W.reshape(*P.shape[:2], -1)[:, ::-1].reshape(-1, len(BN))
        k = int(np.argmin(np.abs(s.z - s.z[0] - s.cuff))) + 2; WW = W.reshape(*P.shape[:2], -1)
        for a, b, m in (((0, k + 1, rib), (k, len(i), mat)) if rib else ((0, len(i), mat),)): grid(ms, P[a:b], uv[a:b], c[a:b], WW[a:b].reshape(-1, len(BN)), m)
def flip(ms, k): ms.f[k:] = [f[::-1] for f in ms.f[k:]]
def out_fix(ms, k, c): # yuzlar tashqariga qarasin
    A = np.vstack(ms.v)
    for i in range(k, len(ms.f)):
        f = ms.f[i]; n = np.cross(A[f[1]] - A[f[0]], A[f[2]] - A[f[0]]); m = A[list(f)].mean(0)
        if n @ (m - (c(m) if callable(c) else c)) < 0: ms.f[i] = f[::-1]
def tube(ms, path, r, mat, W, n=7, c=1., cap=True):
    P = np.array(path, float); k = len(P); r = np.broadcast_to(np.asarray(r, float), (k,)); t = nz(np.gradient(P, axis=0)); u = np.array([.13, .21, .97]); O = []
    for i in range(k): u = nz(u - t[i] * (u @ t[i])); v = np.cross(t[i], u); O.append([P[i] + (u * np.cos(a) + v * np.sin(a)) * r[i] for a in np.arange(n + 1) / n * 2 * np.pi])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; uv = np.stack([np.broadcast_to(np.arange(n + 1) / n * 2 * np.pi * r.max(), (k, n + 1)), np.broadcast_to(L[:, None], (k, n + 1))], -1); O = np.array(O); W = np.repeat(W, n + 1, 0) if W.ndim == 2 else W; grid(ms, O, uv, np.full(O.shape[:2], c), W, mat)
def patch(ms, f, a0, a1, b0, b1, mat, W, h=.003, na=10, nb=10, sh=None, c=1., bulge=0.): # sirt ustidagi yamoq: cho'ntak, qopqoq, planka
    a = np.r_[0, 0, np.linspace(0, 1, na), 1, 1]; b = np.r_[0, 0, np.linspace(0, 1, nb), 1, 1]; B, A = np.meshgrid(b, a, indexing='ij'); o = np.full(A.shape, h); o[0] = o[-1] = o[:, 0] = o[:, -1] = -.002; o = o + bulge * np.clip(np.sin(np.pi * A) * np.sin(np.pi * B), 0, 1) ** .4 * (o > 0); dz = sh(A) * (1 - B) if sh else 0
    P = f(lerp(a0, a1, A), lerp(b0, b1, B) + dz, o); u = np.linalg.norm(np.diff(P[2], axis=0), axis=1).sum(); v = np.linalg.norm(np.diff(P[:, 2], axis=0), axis=1).sum(); e = np.minimum(np.minimum(A, 1 - A) * u, np.minimum(B, 1 - B) * v); grid(ms, P, np.stack([A * u, B * v], -1), c * (1 - .32 * np.exp(-((e - .004) / .0016) ** 2)) * np.where(o < 0, .5, 1), W(P.reshape(-1, 3)), mat)
def disc(ms, p, n, r, h, mat, W, k=12): # tugma
    n = nz(n); u = nz(np.cross(n, [.1, .2, 1])); v = np.cross(n, u); pr = [(1, 0), (1, h * .7), (.86, h), (.66, h * .8), (0, h * .75)]; O = np.array([[p + n * z + (u * np.cos(a) + v * np.sin(a)) * r * q for a in np.arange(k + 1) / k * 2 * np.pi] for q, z in pr]); grid(ms, O, np.zeros((*O.shape[:2], 2)), np.ones(O.shape[:2]), W, mat)
def band(ms, prof, mat, W, a0=0., a1=2 * np.pi, n=72, c=None, sc=1.): # yoqa: prof(a) -> [(nuqta)...] kesim
    A = np.linspace(a0, a1, n + 1); P = np.array([prof(a) for a in A]).transpose(1, 0, 2); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, n // 2], axis=0), axis=1))]; uv = np.stack([np.broadcast_to(A * .075, P.shape[:2]), np.broadcast_to(L[:, None], P.shape[:2])], -1); C = np.broadcast_to((np.ones(len(P)) if c is None else np.asarray(c, float))[:, None], P.shape[:2]); k = len(ms.f); grid(ms, P, uv, C, wsm(W(P.reshape(-1, 3)), *P.shape[:2]), mat)
WTn = lambda P: wnear(KT, np.asarray(P).reshape(-1, 3))
def ax2(a): T_, B_ = curve(NK['top'], a), curve(NK['bot'], a); d = nz(B_ - T_); o = nz(np.array([np.sin(a), -np.cos(a), .25])); return T_, B_, nz(o - d * (o @ d))
def crew(ms, rib, th=.0052, down=-.001): # yumaloq rezinka yoqa
    def pr(a): t, b, n = ax2(a); o = nz(t * [1, 1, 0] - NECKC * [1, 1, 0]); return [t - o * .004 - [0, 0, .014], t - o * .002, t + n * th * .6 + [0, 0, .001], lerp(t, b, .33) + n * th, lerp(t, b, .7) + n * th, b + n * th * .7, lerp(t, b, 1.12) - n * down]
    band(ms, pr, rib, WTn, c=[.6, .9, 1, 1, 1, .92, .62])
def stand(ms, mat, op, h=.034, th=.004, flare=.004): # tik yoqa (bomber, charm)
    def pr(a): t, b, n = ax2(a); o = nz(b * [1, 1, 0] - NECKC * [1, 1, 0]); b = b + o * .004; q = b + [0, 0, h] - o * (.012 - flare); return [b - o * .004 - [0, 0, .008], q - o * .0035, q + [0, 0, .002], q + o * .002, lerp(b, q, .5) + o * th, b + o * th, b + o * .001 - [0, 0, .010]]
    band(ms, pr, mat, WTn, op, 2 * np.pi - op, c=[.5, .8, 1, 1, 1, .95, .6])
def lapel(ms, mat, op, h=.030, w=.052): # qaytarma yoqa (jinsi kurtka)
    def pr(a):
        t, b, n = ax2(a); o = nz(b * [1, 1, 0] - NECKC * [1, 1, 0]); f = np.exp(-((min(a, 2 * np.pi - a) - op) / .30) ** 2); tp = b + [0, 0, h] + o * .002; e = tp + o * (.030 + .010 * f) + np.array([0, 0, -w - .016 * f]) + np.array([0, -1, 0]) * .018 * f; m = lerp(tp, e, .5) + o * .008 + [0, 0, .008]; return [b - o * .002, lerp(b, tp, .6) - o * .004, tp, tp + o * .007 - [0, 0, .001], m, e, e - o * .005 - [0, 0, -.002], lerp(m, b, .4) - [0, 0, .004]]
    band(ms, pr, mat, WTn, op, 2 * np.pi - op, c=[.5, .7, 1.05, 1.08, 1, .95, .5, .5])
def hood(ms, mat, cord): # bo'yin atrofida yotgan kapyushon
    def pr(a):
        t, b, n = ax2(a); k = (1 - np.cos(a)) / 2; k = k ** 1.3; o = nz(b * [1, 1, 0] - NECKC * [1, 1, 0]); r1, r2 = lerp(.013, .040, k), lerp(.016, .030, k); c = b + o * lerp(.004, .034, k) + np.array([0, 0, lerp(.016, .020, k)]); w = nz(o * lerp(.5, .9, k) + np.array([0, 0, -lerp(.8, .55, k)])); u = np.cross(w, nz(np.cross(o, [0, 0, 1.]))); R = []
        for q in np.linspace(0, 2 * np.pi, 15): f = 1 + .10 * np.sin(3 * q + 5 * a) * k + .05 * np.sin(11 * a + q) * k; R.append(c + w * np.cos(q) * r1 * f * 1.15 + u * np.sin(q) * r2 * f)
        return R
    band(ms, pr, mat, WTn, .22, 2 * np.pi - .22, n=84, c=.84 + .18 * np.cos(np.linspace(0, 2 * np.pi, 15) + .8)); 
    for a in (.34, -.34):
        t, b, n = ax2(a); p = b + n * .016 + [0, -.010, .004]; pts = [p + np.array([.002 * np.sin(k * 1.4) * np.sign(a), -.004 * min(k, 3), -.020 * k]) for k in range(9)]
        for i in range(1, 9): q = ray(BT, np.array([pts[i][0], .02, pts[i][2]]), np.array([0, -1., 0]), .4); pts[i][1] = min(pts[i][1], .02 - (q if q == q else .1) - .024)
        tube(ms, pts, .0026, cord, WTn(pts)); tube(ms, [pts[-1], pts[-1] - [0, 0, .008]], .0034, 'metall_b9b9b9', WTn(pts[-1:] * 2)[0])
def belt(ms, z, mat, off, buckle=True, h=.032):
    P = []; A = np.arange(97) / 96 * 2 * np.pi; R = [ray(BT, np.array([0, .02, z]), np.array([np.sin(a), -np.cos(a), 0]), .4) for a in A]; R = smooth(fillnan(np.array([R[:-1]])), 3)[0]; R = np.r_[R, R[0]] + off
    for dz, o in ((-.5, -.004), (-.5, .001), (-.42, .003), (.42, .003), (.5, .001), (.5, -.004)): P.append([[np.sin(a) * (r + o), .02 - np.cos(a) * (r + o), z + dz * h] for a, r in zip(A, R)])
    P = np.array(P); grid(ms, P, np.stack([np.broadcast_to(A * .16, P.shape[:2]), np.broadcast_to(np.linspace(0, h, 6)[:, None], P.shape[:2])], -1), np.ones(P.shape[:2]), wsm(WTn(P), *P.shape[:2]), mat)
    if buckle: y = .02 - R[0] - .006; w = one('Hips'); q = [np.array([x, y, z + zz]) for x, zz in ((-.022, -.019), (.022, -.019), (.022, .019), (-.022, .019), (-.022, -.019))]; [tube(ms, [q[i], q[i + 1]], .0028, 'metall_c9c7c0', w) for i in range(4)]; tube(ms, [np.array([-.022, y - .001, z]), np.array([.016, y - .003, z])], .002, 'metall_c9c7c0', w)
# ------------------------------------------------------------------ poyabzal
def shoe(ms, sd, kind, up, sole, acc=None, lace='mato_f2f0ea'):
    Q = V[np.unique(F[(MT == 0) & (cen[:, 0] * sd > 0) & (cen[:, 2] < .045)])][:, :2]; c0 = Q.mean(0); u, s_, vt = np.linalg.svd(Q - c0); fw = vt[0] * np.sign(-vt[0][1]); rt = np.array([-fw[1], fw[0]]) * sd * -1 # rt: tashqi (kichik barmoq) tomon
    if rt[0] * sd < 0: rt = -rt
    a = (Q - c0) @ fw; b = (Q - c0) @ rt; L0, L1 = a.min(), a.max(); L = L1 - L0 + (.014 if M_ else .012); c = c0 + fw * (L0 + L1) / 2 + rt * (b.min() + b.max()) / 2 * .5; wd = (b.max() - b.min()) / 2 + .003; AN = J['LeftFoot'] * [sd, 1, 1]; boot = kind == 'botinka'; hs = .030 if boot else .028; N = 48; th = np.arange(N + 1) / N * 2 * np.pi # 0 — uch, pi/2 tashqi
    def outl(t, e=0.): # taglik konturi
        x = np.cos(t); y = np.sin(t); fx = np.sign(x) * np.abs(x) ** .88; w = np.interp(fx, [-1, -.75, -.35, .1, .5, .8, 1], [.62, .74, .72, .84, 1.0, .93, .80]); bend = .010 * np.clip(fx, 0, 1) ** 2 * -1; q = np.sign(y) * np.abs(y) ** .82 * w; return c + np.outer(fx * (L / 2 + e), fw) + np.outer(q * (wd + e) + bend, rt)
    toe = lambda P2: np.clip((P2 - c) @ fw / (L / 2), -1, 1); wf = lambda P: np.array([lerp(one(('Left' if sd > 0 else 'Right') + 'Foot'), one(('Left' if sd > 0 else 'Right') + 'ToeBase'), sst(.25, .55, t)) for t in toe(np.asarray(P).reshape(-1, 3)[:, :2])]); spr = lambda P2: .010 * sst(.45, 1., toe(P2)) ** 1.5
    pr = [(-.012, .000), (.000, .000), (.004, .004), (.0045, hs * .55), (.0035, hs), (-.001, hs + .001), (-.010, hs + .001)]; P = []
    for e, z in pr: q = outl(th, e); P.append(np.c_[q, z + spr(q) * (1.2 if z < .01 else .8)])
    P = np.array(P); f0 = len(ms.f); grid(ms, P, np.stack([np.broadcast_to(th * .06, P.shape[:2]), np.broadcast_to(np.array([p[1] for p in pr])[:, None], P.shape[:2])], -1), np.broadcast_to(np.array([.5, .7, .95, 1, 1, .8, .7])[:, None], P.shape[:2]), wf(P), sole); b_ = outl(th[:-1], -.012); ms.add(np.c_[b_, 0 * b_[:, 0] + .0002], [tuple(range(N))[::-1]], b_, .6, wf(np.c_[b_, 0 * b_[:, 0]]), sole)
    # ustki qism: kontur -> to'piq teshigi
    zt = (.118 if boot else .088) if M_ else .078; ar = np.array([.047, .038]) if M_ else np.array([.043, .037]); oc = AN[:2] - fw * .004; opn = oc + np.outer(np.cos(th) * ar[0], fw) + np.outer(np.sin(th) * ar[1], rt); base = outl(th, -.001); k = 15; S = np.linspace(0, 1, k); P = []; fr = np.maximum(0, np.cos(th)); top = zt + (.012 * np.cos(th) ** 2 - .010 * np.abs(np.sin(th)) if not boot else 0)
    hz = .050 if M_ else .043 # uch balandligi
    for s in S:
        m = np.where(fr > 0, 1 - (1 - s) ** lerp(1.25, 1.0, fr), s ** 1.0); xy = base * (1 - m[:, None]) + opn * m[:, None]; bl = np.sin(np.pi * np.clip(s * 1.1, 0, 1)) * .004 * (1 - fr); xy += nz(base - oc) * bl[:, None]; zf = np.interp(s, [0, .10, .25, .45, .7, 1], [0, .55, .80, 1.02, 1.35, 9]); zc_ = hs - .004 + lerp(s ** .85, 0, 0) * (top - hs); zf_ = np.where(s < .7, hs - .004 + zf * (hz - hs + .012), 0); q7 = hs - .004 + 1.35 * (hz - hs + .012); zf_ = zf_ if s < .7 else q7 + (top - q7) * ((s - .7) / .3) ** 1.15; z = zc_ * (1 - fr ** .7) + zf_ * fr ** .7; P.append(np.c_[xy, z + spr(xy) * (1 - s)])
    P.append(P[-1] - np.c_[nz(opn - oc) * .005, 0 * th + .002]); P.append(P[-1] - np.c_[nz(opn - oc) * .002, 0 * th + .03]); P = np.array(P); C = np.ones(P.shape[:2]); C[0] = .75; C[-2:] = .55; uv = np.stack([np.broadcast_to(th * .06, P.shape[:2]), np.broadcast_to(np.linspace(0, .12, len(P))[:, None], P.shape[:2])], -1); W = wf(P)
    if boot: h_ = sst(.09, .15, P.reshape(-1, 3)[:, 2])[:, None]; W = W * (1 - .45 * h_) + one(('Left' if sd > 0 else 'Right') + 'Leg') * .45 * h_
    grid(ms, P, uv, C, W, up); T_ = P[:k]; bot = np.array([(hs - .004)]); 
    def at(t, s, off): t, s = np.broadcast_arrays(np.asarray(t, float), np.asarray(s, float)); j = np.mod(t, 2 * np.pi) / 2 / np.pi * N; j0 = np.clip(j.astype(int), 0, N - 1); g_ = (j - j0)[..., None]; i = np.clip(s, 0, 1) * (k - 1.001); i0 = i.astype(int); f = (i - i0)[..., None]; p = (T_[i0, j0] * (1 - g_) + T_[i0, j0 + 1] * g_) * (1 - f) + (T_[i0 + 1, j0] * (1 - g_) + T_[i0 + 1, j0 + 1] * g_) * f; n = nz(p - np.r_[oc * .55 + c * .45, hs + .012]); return p + n * (off[..., None] if np.ndim(off) else off)
    # uch qoplama, tovon, bog'ich
    if acc: patch(ms, lambda a, b, o: at(a, b, o), -.62, .62, .02, .22, acc, wf, .0016, 16, 5); patch(ms, lambda a, b, o: at(a, b, o), np.pi - .75, np.pi + .75, .02, .62, acc, wf, .0016, 14, 7); [patch(ms, lambda a, b, o: at(a, b, o), x0, x1, .05, .55, acc, wf, .0014, 9, 6) for x0, x1 in ((1.0, 1.9), (2 * np.pi - 1.9, 2 * np.pi - 1.0))]
    patch(ms, lambda a, b, o: at(a, b, o), -.34, .34, .40, .985, up, wf, .003, 8, 10, c=.93); nl = 7 if boot else 6
    for i in range(nl):
        s0 = lerp(.46, .95, i / (nl - 1)); s1 = lerp(.46, .95, min(1, (i + .8) / (nl - 1)))
        for q in (1, -1): t = np.linspace(-1, 1, 7); tube(ms, at(q * t * .40, lerp(s0, s1, (t + 1) / 2), .0062 + .0014 * np.cos(t * 1.5) + .0006 * q), .0019 if M_ else .0017, lace, wf(at(q * t * .40, s0 + 0 * t, 0.)), 6)
    kn = at(0., .97, .008); [tube(ms, [kn, kn + np.r_[rt * q * .014 + fw * .006, .006], kn + np.r_[rt * q * .024 + fw * .010, -.004], kn + np.r_[rt * q * .012 + fw * .008, -.002]], .0017, lace, wf(np.array([kn] * 4)), 6) for q in (1, -1)]
def shins(ms, sd, z1=.50): # yalang'och boldir
    H, A = J['LeftLeg'], J['LeftFoot']; z = np.linspace(.055, z1, 26); r = np.interp(z, [.05, .085, .12, .17, .23, .30, .36, .43, .50], [.037, .0335, .0325, .0365, .044, .0515, .0535, .0505, .053]); x = np.interp(z, [A[2], H[2]], [A[0], H[0]]) * sd; y = np.interp(z, [A[2], H[2]], [A[1], H[1] + .004]) + .010 * np.exp(-((z - .34) / .09) ** 2); th = np.arange(33) / 32 * 2 * np.pi; P = np.array([[[x[i] + np.sin(a) * r[i] * .94 * 1, y[i] - np.cos(a) * r[i] * (1.04 + .05 * np.cos(a)), z[i]] for a in th] for i in range(len(z))]); grid(ms, P, np.stack([np.broadcast_to(th * .05, P.shape[:2]), np.broadcast_to(z[:, None], P.shape[:2])], -1), np.ones(P.shape[:2]), wsm(wnear(KL[sd], P.reshape(-1, 3)), *P.shape[:2], 3), 'teri_0')
def forearm(ms, sd): # yalang'och bilak (yengi qayrilgan)
    a = Arm(sd, 0., cuff=0., tight=0., fold=0.); E, H = J['LeftForeArm'] * [sd, 1, 1], J['LeftHand'] * [sd, 1, 1]; t = np.linspace(.12, 1.10, 18); r = np.interp(t, [0, .25, .6, .85, 1, 1.1], [.043, .045, .037, .0305, .0295, .031]); C = E + (H - E) * t[:, None]; ax = nz(H - E); u = nz(np.cross(ax, [0, 0, 1.])); v = np.cross(ax, u); P = np.array([[C[i] + (u * np.cos(q) * 1.08 + v * np.sin(q) * .92) * r[i] for q in np.arange(25) / 24 * 2 * np.pi] for i in range(len(t))]); f0 = len(ms.f); grid(ms, P, np.stack(np.meshgrid(np.arange(25) * .01, t * .25), -1), np.ones(P.shape[:2]), wsm(wnear(KA[sd], P.reshape(-1, 3)), *P.shape[:2], 3), 'teri_0'); out_fix(ms, f0, lambda m: E + ax * ((m - E) @ ax))
# ------------------------------------------------------------------ yubka: haqiqiy burmalar va o'z suyaklari (o'yinda prujina)
NCH, NJ = 16, 6; SK = []
def skirt(ms, mat, z1, z0, np_=46):
    global BN, SK
    A = np.arange(96) / 96 * 2 * np.pi; Z = np.linspace(z1, z0, 26); yc = np.interp(Z, [z0, .75, z1], [.045, .035, .03]); R = np.array([[ray(BT, np.array([0, yc[i], max(z, .60)]), np.array([np.sin(a), -np.cos(a), 0]), .4) for a in A] for i, z in enumerate(Z)]); R = smooth(fillnan(R), 4)
    for i in range(len(Z)): t = (z1 - Z[i]) / (z1 - z0); e = np.stack([.150 + .070 * t, 0 * t + .105 + .058 * t]); ell = 1 / np.sqrt((np.sin(A) / e[0]) ** 2 + (np.cos(A) / e[1]) ** 2); R[i] = np.maximum(R[i] + lerp(.002, .009, sst(z1 - .03, z1 - .12, Z[i])), ell * sst(z1 + .02, z1 - .16, Z[i])) if Z[i] > .80 else np.maximum(np.maximum(R[i - 1] + .0006, ell), 0)
    R = smooth(R, 2); q = 6; nc = np_ * q; a = np.arange(nc + 1) / nc * 2 * np.pi; f = np.arange(nc + 1) % q; prof = np.array([-1, .55, .95, 1.0, .9, -.2])[f]; sk = np.array([.0, -.12, 0, .1, .28, .36])[f] / np_ * 2 * np.pi * .5; P, C = [], []
    for i in range(len(Z)): t = (z1 - Z[i]) / (z1 - z0); am = lerp(.0012, .0105, sst(0, .75, t)); r = np.interp(np.mod(a + sk, 2 * np.pi), np.r_[A, 2 * np.pi], np.r_[R[i], R[i][0]]) + am * prof; P.append(np.stack([np.sin(a + sk) * r, yc[i] - np.cos(a + sk) * r, np.full(nc + 1, Z[i]) + .002 * prof * t], 1)); C.append(np.where(prof < 0, lerp(.75, .42, t), lerp(.9, 1.04, t) + .05 * (prof > .9)))
    P.append(P[-1] - np.c_[P[-1][:, 0] * .02, (P[-1][:, 1] - .04) * .02, 0 * a - .012]); C.append(C[-1] * .4); P, C = np.array(P), np.array(C); base = len(BN); SK = []
    for k in range(NCH):
        ph = k / NCH * 2 * np.pi; jo = []
        for j in range(NJ): z = lerp(z1 - .10, z0, j / (NJ - 1)); i = np.interp(-z, -Z, np.arange(len(Z))); i0 = min(int(i), len(Z) - 2); r = lerp(np.interp(ph, A, R[i0]), np.interp(ph, A, R[i0 + 1]), i - i0); jo.append(np.array([np.sin(ph) * r, np.interp(-z, -Z, yc) - np.cos(ph) * r, z]))
        SK.append(jo)
    nb = base + NCH * (NJ - 1); W = np.zeros((P.shape[0] * P.shape[1], nb)); ph = np.mod(np.arctan2(P[..., 0], -(P[..., 1] - .035)), 2 * np.pi).ravel() / 2 / np.pi * NCH; zz = P[..., 2].ravel(); jn = np.clip((z1 - .10 - zz) / (z1 - .10 - z0) * (NJ - 1), -1, NJ - 1); k0 = ph.astype(int) % NCH; fk = ph - np.floor(ph); idx = np.arange(len(zz))
    for kk, w in ((k0, 1 - fk), ((k0 + 1) % NCH, fk)):
        s = np.clip(jn - .5, -1, NJ - 2); s0 = np.floor(s).astype(int); fs = s - s0
        for ss_, w2 in ((s0, 1 - fs), (np.minimum(s0 + 1, NJ - 2), fs)): h = ss_ < 0; np.add.at(W, (idx[h], np.full(h.sum(), bi['Hips'])), (w * w2)[h]); np.add.at(W, (idx[~h], base + kk[~h] * (NJ - 1) + ss_[~h]), (w * w2)[~h])
    ms.w = [np.hstack([w, np.zeros((len(w), nb - base))]) for w in ms.w]; ms.pad = nb; BN = BN + [f'yubka_{k}_{j}' for k in range(NCH) for j in range(NJ - 1)]; grid(ms, P, np.stack([np.broadcast_to(a * .16, P.shape[:2]), np.broadcast_to(np.r_[Z, z0][:, None], P.shape[:2])], -1), C, W / W.sum(1, keepdims=True), mat); flip(ms, len(ms.f) - (P.shape[0] - 1) * nc)
# ------------------------------------------------------------------ kurtka tafsilotlari
def tdir(T, a, r): p = T.at(a, r); q = T.at(a, r, .01); return nz(q - p)
def zipper(ms, T, op, r0, r1, sg, mat='metall_a8a49a'):
    n = 150; r = np.linspace(r0, r1, n); a = np.array([sg * (op(x) - .012) for x in r]); a2 = np.array([sg * (op(x) + .034) for x in r]); P = np.array([T.at(a, r, .0015), T.at(a2, r, .0042)]).transpose(1, 0, 2); f0 = len(ms.f); grid(ms, P, np.stack(np.meshgrid([0, .008], r * .01), -1), np.repeat(np.where(np.arange(n) % 2, 1., .35)[:, None], 2, 1), WTn(P), mat); out_fix(ms, f0, lambda m: np.array([0, T.pv[1], m[2]]))
def jacket(ms, T, op, mat, kind, but='metall_b0a890', thr=None):
    f = lambda a, r, o: T.at(a, r, o); R = T.row; W = WTn; tin = lambda m: np.array([0, T.pv[1], min(m[2], T.ZP)]); z0 = T.z0; w_ = .30 if M_ else .32
    if kind == 'jinsi':
        for s in (1, -1): # ko'krak cho'ntagi, qopqog'i, planka, etak belbog'i choki
            kf = len(ms.f); a0, a1 = s * (.42), s * (.42 + .62); zt = 1.345 if M_ else 1.285; q = R(min(zt, T.ZP)) + max(0, (zt - T.ZP) / .2 * T.n2); h = 7.; patch(ms, f, a0, a1, q - 11, q - 1.5, mat, W, .0022, 12, 10, sh=lambda A: -1.8 * (1 - np.abs(2 * A - 1))); patch(ms, f, a0 - s * .015, a1 + s * .015, q - 3.2, q, mat, W, .0048, 12, 6, sh=lambda A: -1.7 * (1 - np.abs(2 * A - 1)), c=1.04); m = (a0 + a1) / 2; disc(ms, T.at(m, q - 3.6, .005), tdir(T, m, q - 3), .0075, .003, but, W(T.at(m, q - 3.6)[None])[0])
            out_fix(ms, kf, tin); pl = 34; r = np.linspace(R(z0 + .012), T.n1 + T.n2 - 3, pl); a = np.array([op(x) for x in r]); P = np.stack([T.at(s * (a - .012), r, .002), T.at(s * (a + .002), r, .0045), T.at(s * (a + .16), r, .0042), T.at(s * (a + .168), r, .0005)], 1); k = len(ms.f); grid(ms, P, np.stack(np.meshgrid([0, .003, .03, .033], r * .01), -1), np.broadcast_to([.7, 1.04, 1., .6], P.shape[:2]), W(P), mat); out_fix(ms, k, lambda m: np.array([0, T.pv[1], m[2]]))
            for r_ in np.linspace(R(z0 + .03), T.n1 + T.n2 - 9, 6): a_ = s * (op(r_) + .08); disc(ms, T.at(a_, r_, .0045), tdir(T, a_, r_), .0085, .0035, but, W(T.at(a_, r_)[None])[0])
            for da in (.72, 1.12): a_ = np.full(24, s * da); rr = np.linspace(R(z0 + .05), q - (11.5 if da < 1 else 1), 24); [tube(ms, T.at(a_ + s * o * (.4 + .6 * np.linspace(0, 1, 24)), rr, .0008), .0011, thr or mat, W(T.at(a_, rr)), 5, c=1.) for o in (0, .035)] # vertikal choklar
        P = lambda o, z: T.at(np.linspace(op(1) + .02, 2 * np.pi - op(1) - .02, 90), np.full(90, R(z)), o); [tube(ms, P(.001, z0 + d), .0011, thr or mat, W(P(0., z0 + d)), 5) for d in (.004, .044)]
        c = lambda d: T.at(np.linspace(op(40) + .17, 2 * np.pi - op(40) - .17, 90), np.full(90, T.n1 + d), .001); [tube(ms, c(d), .0011, thr or mat, W(c(d)), 5) for d in (2.4, 3.2)]
    if kind == 'charm':
        for s in (1, -1):
            zipper(ms, T, op, 2, T.n1 + T.n2 - 3, s); q = T.n1 - 1.; a = np.linspace(.50, 1.02, 60) * s; r = np.linspace(q + 1.2, q, 60); P = np.stack([T.at(a, r - .28, .0022), T.at(a, r + .28, .0022)], 1); k = len(ms.f); grid(ms, P, np.stack(np.meshgrid([0, .006], a), -1), np.repeat(np.where(np.arange(60) % 2, 1., .4)[:, None], 2, 1), W(P), 'metall_b8b5ae'); out_fix(ms, k, lambda m: np.array([0, T.pv[1], m[2]])); tube(ms, [T.at(a[0], r[0], .004), T.at(a[0] - s * .01, r[0] - 1.6, .005)], .0022, 'metall_b8b5ae', W(T.at(a[:1], r[:1]))[0])
            for a_, rr in ((s * .30, np.linspace(3, q + 8, 40)), (s * 1.12, np.linspace(3, q - 6, 40))): tube(ms, T.at(np.full(40, a_), rr, .0006), .0014, mat, W(T.at(np.full(40, a_), rr)), 5, c=.6)
            a = np.linspace(.85, .62, 40) * s; r = np.linspace(R(z0 + .08), R(z0 + .21), 40); tube(ms, T.at(a, r, .0014), .0022, 'metall_b8b5ae', W(T.at(a, r)), 5)
    if kind == 'bomber':
        for s in (1, -1): zipper(ms, T, op, 2, T.n1 + T.n2 - 3, s, 'metall_b9a27a'); a = np.linspace(.92, .70, 40) * s; r = np.linspace(R(z0 + .09), R(z0 + .20), 40); tube(ms, T.at(a, r, .0012), .0026, mat, W(T.at(a, r)), 5, c=.55)
def cargo(ms, L, mat, z=.66, h=.17):
    f = lambda a, zz, o: L.at(a, zz, o); W = L.w; k = len(ms.f); patch(ms, f, np.pi / 2 - .62, np.pi / 2 + .62, z - h / 2, z + h / 2 - .02, mat, W, .006, 12, 12, bulge=.013); patch(ms, f, np.pi / 2 - .66, np.pi / 2 + .66, z + h / 2 - .055, z + h / 2, mat, W, .021, 12, 6, c=1.05); [disc(ms, L.at(np.pi / 2 + a, z + h / 2 - .042, .021), nz(np.array([L.sd, 0, 0]) + [0, .6 * np.sin(a), 0]), .006, .003, 'metall_8b8578', W(L.at(np.pi / 2 + a, z)[None])[0]) for a in (-.45, .45)]
    if L.sd < 0: out_fix(ms, k, lambda m: L.at(0., m[2]) * .5 + L.at(np.pi, m[2]) * .5)
def pants_details(ms, Ls, z1, mat, thr, waist=True):
    for L in Ls:
        k = len(ms.f); a = np.linspace(.55, 1.45, 24); z = z1 - .03 - .075 * np.sin(np.linspace(0, 1, 24) * np.pi / 2) ** 2; [tube(ms, L.at(a, z - d, .0008), .0010, thr, L.w(L.at(a, z)), 5) for d in (0, .006)] # old cho'ntak choki
        patch(ms, lambda A, Z, o: L.at(A, Z, o), np.pi - .95, np.pi - .20, z1 - .20, z1 - .075, mat, L.w, .0022, 10, 10, sh=lambda A: -.018 * (1 - np.abs(2 * A - 1)))
        zz = np.linspace(L.z[0] + .01, z1 - .11, 60); tube(ms, L.at(np.full(60, np.pi / 2), zz, .0004), .0013, mat, L.w(L.at(np.full(60, np.pi / 2), zz)), 5, c=.7)
        if L.sd < 0: out_fix(ms, k, lambda m: L.at(0., m[2]) * .5 + L.at(np.pi, m[2]) * .5)
# ------------------------------------------------------------------ obrazlar
def jeans(ms, mat, z1, z0, ez, thr, bel=True, wide=None, cuff=0., rib=None, wear=.35, cg=None, fold=.004, drape=0.):
    Ls = [Leg(s, z1, z0, ez, wide, cuff, fold, seed=3 + s, drape=drape) for s in (1, -1)]; [L.mesh(ms, mat, rib, wear) for L in Ls]; pants_details(ms, Ls, z1, mat, thr); cg and [cargo(ms, L, mat, *cg) for L in Ls]
    if not bel: return Ls
    belt(ms, z1 - .016, mat, .010, False, .036); w = one('Hips'); y = -ray(BT, np.array([0, .02, z1 - .016]), np.array([0, -1., 0]), .4) + .02 - .016; disc(ms, np.array([0, y, z1 - .016]), np.array([0, -1., 0]), .0085, .004, 'metall_a59a84', w); return Ls
def build(i):
    ms = Mesh()
    if M_:
        W1 = 1.0
        if i == 1: T = Torso(.935, .014, .30, .012, .062, .006, .0028, 1); torso(ms, T, 'trikotaj_1a2f66', 'rezinka_182b5e'); crew(ms, 'rezinka_182b5e'); [Arm(s, .008, .062, .004, .0046, seed=2 + s).mesh(ms, 'trikotaj_1a2f66', 'rezinka_182b5e') for s in (1, -1)]; jeans(ms, 'jins_26272b', .985, .062, lambda z: lerp(.008, .001, sst(.2, .8, z)), 'ip_3a3a3d', bel=False); [shoe(ms, s, 'botinka', 'charm_121214', 'rezina_0f0f10', lace='ip_1a1a1a') for s in (1, -1)]
        if i == 2:
            T = Torso(.945, .010, .30, .006, .05, .008, .002, 4); torso(ms, T, 'mato_d9d0bf', 'rezinka_d3cab8', nc=72); hood(ms, 'mato_ddd4c4', 'ip_efe8da'); op = lambda r: .36 + .05 * np.cos(r * .05); T2 = Torso(.905, .021, .25, .006, .045, .022, .0045, 6, lift=.003, nl=.010); torso(ms, T2, 'jins_464330', op=op); lapel(ms, 'jins_464330', .50); jacket(ms, T2, op, 'jins_464330', 'jinsi', 'metall_6f6a5c', 'ip_6b6748'); [Arm(s, .014, .055, .012, .0062, seed=7 + s, end=1.02, cuffr=.040).mesh(ms, 'jins_464330') for s in (1, -1)]
            jeans(ms, 'mato_2a2a2d', W1, .060, lambda z: lerp(.020, .010, sst(.2, .9, z)), 'ip_3a3a3d', cg=(.62, .19), wear=.12, fold=.0062); [shoe(ms, s, 'krossovka', 'charm_d8d4ca', 'rezina_e9e6de', 'charm_74767a') for s in (1, -1)]
        if i == 3:
            T = Torso(.955, .006, .22, 0., .0, .006, .0022, 8, neck='top', nl=.007); torso(ms, T, 'mato_38393d', nc=72); crew(ms, 'rezinka_35363a', .003); op = lambda r: .40 + .10 * np.cos(np.clip(r, 0, 60) * .07); T2 = Torso(.935, .017, .22, .004, .04, .017, .0045, 9, lift=.004, nl=.017, neck='top'); torso(ms, T2, 'charm_141416', op=op); stand(ms, 'charm_141416', .46); jacket(ms, T2, op, 'charm_141416', 'charm'); [Arm(s, .011, .045, .012, .0070, end=.70, seed=11 + s, cuffr=.052).mesh(ms, 'charm_141416') for s in (1, -1)]; [forearm(ms, s) for s in (1, -1)]
            jeans(ms, 'jins_26272b', W1, .085, lambda z: lerp(.005, .003, sst(.2, .8, z)), 'ip_3a3a3d'); belt(ms, W1 - .016, 'charm_1a1614', .013); [shoe(ms, s, 'botinka', 'charm_101012', 'rezina_0c0c0d', lace='ip_1a1a1a') for s in (1, -1)]
    else:
        W1 = 1.045
        if i == 1: T = Torso(.975, .015, .28, .014, .060, .014, .0030, 1); torso(ms, T, 'trikotaj_98434f', 'rezinka_8f3d49'); crew(ms, 'rezinka_8f3d49'); [Arm(s, .015, .060, .004, .0046, seed=2 + s, puff=.008).mesh(ms, 'trikotaj_98434f', 'rezinka_8f3d49') for s in (1, -1)]; [shins(ms, s) for s in (1, -1)]; [shoe(ms, s, 'krossovka', 'charm_f1efeb', 'rezina_f4f2ee', lace='mato_f6f4f0') for s in (1, -1)]; skirt(ms, 'mato_641022', 1.04, .335)
        if i == 2:
            T = Torso(1.0, .010, .28, .006, .045, .008, .002, 4); torso(ms, T, 'mato_e6dfd2', 'rezinka_dfd7c8', nc=72); hood(ms, 'mato_e6dfd2', 'ip_f3eee2'); op = lambda r: .40 + .07 * np.cos(r * .05); T2 = Torso(.985, .028, .22, .004, .042, .024, .0045, 6, lift=.007, nl=.009); torso(ms, T2, 'jins_456083', op=op); lapel(ms, 'jins_456083', .52, .026, .045); jacket(ms, T2, op, 'jins_456083', 'jinsi', 'metall_b98d58', 'ip_c79a5c'); [Arm(s, .024, .050, .014, .0060, seed=7 + s, end=.97, cuffr=.040).mesh(ms, 'jins_456083', 'jins_7389a3') for s in (1, -1)]
            jeans(ms, 'mato_9c886a', W1, .085, lambda z: lerp(.022, .008, sst(.25, .95, z)), 'ip_c3ae8c', cg=(.66, .16), cuff=.035, rib='mato_8f7b5e', wear=.05, fold=.0062, wide=lambda z: np.interp(z, [.08, .13, .17, .30, .5, .7, .9], [.046, .050, .074, .084, .086, .092, .05])); [shoe(ms, s, 'krossovka', 'charm_e4d9c5', 'rezina_ece6d9', 'charm_cdbfa5') for s in (1, -1)]
        if i == 3:
            T = Torso(1.02, .004, .10, 0., .0, .005, .0012, 8, neck='top', nl=.006); torso(ms, T, 'rezinka_141416', nc=72); crew(ms, 'rezinka_141416', .003); op = lambda r: .46 + .14 * np.cos(np.clip(r, 0, 60) * .065); T2 = Torso(1.0, .028, .10, .016, .050, .026, .0060, 9, lift=.005, nl=.016, neck='top'); torso(ms, T2, 'neylon_4d1022', 'rezinka_3d0b18', op=op, ribw=.05); stand(ms, 'rezinka_3d0b18', .50, .030); jacket(ms, T2, op, 'neylon_4d1022', 'bomber'); [Arm(s, .028, .055, .005, .0085, seed=11 + s, puff=.016).mesh(ms, 'neylon_4d1022', 'rezinka_3d0b18') for s in (1, -1)]
            jeans(ms, 'jins_2b2c30', W1, .035, lambda z: lerp(.02, .003, sst(.5, .85, z)), 'ip_4a4a4e', wide=lambda z: np.interp(z, [.03, .3, .5, .7, .85], [.112, .104, .097, .080, .04])); belt(ms, W1 - .016, 'charm_161314', .013); [shoe(ms, s, 'krossovka', 'charm_f1efeb', 'rezina_f4f2ee', lace='mato_f6f4f0') for s in (1, -1)]
    return ms
def export(i):
    global BN, SK
    n0 = len(BN); SK = []; ms = build(i); Va, Ua, Ca, Wa = np.vstack(ms.v), np.vstack(ms.u), np.concatenate(ms.c), np.vstack(ms.w); nm = bpy.data.meshes.new('Kiyim'); nm.from_pydata(Va.tolist(), [], ms.f); nm.polygons.foreach_set('use_smooth', [True] * len(nm.polygons))
    for k in ms.mats: nm.materials.append(bpy.data.materials.get(k) or bpy.data.materials.new(k))
    nm.polygons.foreach_set('material_index', ms.m); ul = nm.uv_layers.new(name='UVMap'); li = np.empty(len(nm.loops), int); nm.loops.foreach_get('vertex_index', li); ul.data.foreach_set('uv', Ua[li].ravel()); ca = nm.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[np.repeat(np.clip(Ca, 0, 1.3)[:, None] / 1.3, 3, 1), np.ones(len(Ca))].ravel()); nm.color_attributes.active_color = ca
    ob = bpy.data.objects.new('Kiyim', nm); bpy.context.scene.collection.objects.link(ob); ob.parent = arm; ob.modifiers.new('Skelet', 'ARMATURE').object = arm; new = []
    if SK:
        bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); eb = arm.data.edit_bones
        for k, jo in enumerate(SK):
            p = eb['mixamorig:Hips']
            for j in range(NJ - 1): b = eb.new(f'yubka_{k}_{j}'); b.head, b.tail = jo[j], jo[j + 1]; b.parent = p; p = b; new.append(b.name)
        bpy.ops.object.mode_set(mode='OBJECT')
    for n in BN: ob.vertex_groups.new(name=n)
    for v, w in enumerate(Wa):
        for q in np.nonzero(w > .004)[0]: ob.vertex_groups[int(q)].add([v], float(w[q]), 'REPLACE')
    for o in bpy.data.objects: o.select_set(o in (ob, arm))
    arm.data.pose_position = 'REST'; p = f'{OUT}/{g}{i}.glb'; bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_animations=False, export_morph=False, export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE', export_def_bones=False, export_yup=True); print('LIBOS', g, i, len(Va), 'verteks', sum(len(f) - 2 for f in ms.f), 'uchburchak', ms.mats, os.path.getsize(p) // 1024, 'KB')
    bpy.data.objects.remove(ob); 
    if new: bpy.ops.object.mode_set(mode='EDIT'); [arm.data.edit_bones.remove(arm.data.edit_bones[n]) for n in new]; bpy.ops.object.mode_set(mode='OBJECT')
    BN = BN[:n0]
for o in [o for o in bpy.data.objects if o.type == 'MESH']: bpy.data.objects.remove(o)
for i in (map(int, ONLY) if ONLY else (1, 2, 3)): export(i)
