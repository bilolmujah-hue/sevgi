"""Namuna konturlaridan haqiqiy 3D mashina: blender --background --python qur.py -- <xom papka> [model...]
Kuzov = yon kontur (z, y) va old/orqa kontur (x, y) kesishmasining silliq maydoni. Yuza undan olinadi
(surface nets), Blender'da soddalashtiriladi, normal maydon gradiyentidan hisoblanadi."""
import bpy, bmesh, sys, json, os
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from chizma import M, R

A = sys.argv[sys.argv.index('--') + 1:]
D, NOM = A[0], A[1:] or list(M)
KATAK = 1360                       # atlasda bir mashina joyi
KENG = {0: 1340, 1: 660, 2: 660}   # yon / old / orqa kengligi (px)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def ichida(poly, X, Y):
    r = np.zeros(X.shape, bool); n = len(poly)
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % n]
        if y0 == y1: continue
        r ^= ((y0 > Y) != (y1 > Y)) & (X < (x1 - x0) * (Y - y0) / (y1 - y0) + x0)
    return r

def masofa(poly, X, Y):
    """Ishorali masofa (ichkarida musbat)"""
    P = np.asarray(poly, float); Q = np.roll(P, -1, 0); d = np.full(X.shape, 1e9)
    for (ax, ay), (bx, by) in zip(P, Q):
        vx, vy = bx - ax, by - ay; l = vx * vx + vy * vy
        if l < 1e-12: continue
        t = np.clip(((X - ax) * vx + (Y - ay) * vy) / l, 0, 1)
        d = np.minimum(d, np.hypot(X - ax - t * vx, Y - ay - t * vy))
    return np.where(ichida(poly, X, Y), d, -d)

class Model:
    def __init__(s, nom):
        s.nom, s.m = nom, M[nom]; m = s.m
        s.rasm, s.fon = [], []
        for i, k in enumerate(['yon', 'old', 'orqa'][:len(m['quti'])]):
            W, H = m['olcham'][i]
            s.rasm.append(np.fromfile(f'{D}/{nom}_{k}.raw', np.uint8).reshape(H, W, 3).astype(np.float32))
            s.fon.append(np.fromfile(f'{D}/{nom}_{k}_fon.raw', np.uint8).reshape(H, W) > 0)
        q = m['quti'][0]; s.ky = (q[2] - q[0] + 1) / 1800
        a, b = m.get('tana', (0, 1800)); s.a, s.b = a, b
        s.mpp = m['uz'] / (b - a)                      # varaq pikseli -> metr (yon)
        s.t1 = round(1800 * (q[3] - q[1] + 1) / (q[2] - q[0] + 1))
        s.yon_kontur(); s.old_kontur()

    # --- varaq <-> metr
    def z(s, x): return ((x - s.a) - (s.b - s.a) / 2) * s.mpp * (1 if s.m.get('teskari') else -1)
    def y(s, v): return (s.m['yer'] - v) * s.mpp
    def asl(s, i, X, Y):
        """varaq nuqtasi -> asl rasm pikseli"""
        q = s.m['quti'][i]; w = 1800 if i == 0 else 900; k = (q[2] - q[0] + 1) / w
        return (np.asarray(X, float) - (900 if i == 2 else 0)) * k + q[0], (np.asarray(Y, float) - (0 if i == 0 else s.t1)) * k + q[1]

    def yon_kontur(s):
        q = s.m['quti'][0]; f = ~s.fon[0]; xs = np.arange(s.a + 2, s.b - 1, 4.0); top, bot = [], []
        for x in xs:
            px, _ = s.asl(0, x, 0); c = np.flatnonzero(f[:, int(np.clip(round(px), 0, f.shape[1] - 1))])
            top.append((c[0] - q[1]) / s.ky if len(c) else np.nan); bot.append((c[-1] - q[1]) / s.ky if len(c) else np.nan)
        top, bot = np.array(top), np.array(bot); ok = ~np.isnan(top)
        for x0, x1 in s.m['bosh']: ok &= ~((xs > x0) & (xs < x1))
        top = np.interp(xs, xs[ok], top[ok])
        # pastki chiziq: g'ildiraklar va soya hisobga olinmaydi
        E = s.m['etak']; okb = ~np.isnan(bot)
        for gx, _ in s.m['g']: okb &= abs(xs - gx) > s.m['r'] * 1.42
        ek = max(E + 35, E); bot = np.where(bot > ek, E, bot)
        bot = np.interp(xs, xs[okb], np.minimum(bot, E + 30)[okb])
        k = np.ones(5) / 5; sil = lambda v: np.convolve(np.pad(v, 2, mode='edge'), k, 'valid')
        top, bot = sil(top), sil(bot)
        s.yonP = [(s.z(x), s.y(v)) for x, v in zip(xs, top)] + [(s.z(x), s.y(v)) for x, v in zip(xs[::-1], bot[::-1])]
        s.xs, s.top = xs, top; s.H = s.y(top.min()); s.past = s.y(np.median(bot))

    def old_kontur(s):
        s.half, s.mk, s.cx = [], [], []
        for j in range(1, len(s.rasm)):
            f = ~s.fon[j]; ty = s.m['tomoq'][j - 1]; by = s.m['bamper'][j - 1]
            ys = np.arange(ty + 1, by, 3.0); L, Rr = [], []
            for v in ys:
                _, py = s.asl(j, 0, v); c = np.flatnonzero(f[int(round(py))]); L.append(c[0]); Rr.append(c[-1])
            L, Rr = np.array(L, float), np.array(Rr, float)
            a, b = s.m['kozgu'][j - 1]; ok = ~((ys > a) & (ys < b))
            L, Rr = np.interp(ys, ys[ok], L[ok]), np.interp(ys, ys[ok], Rr[ok])
            cx = np.median((L + Rr) / 2)
            # balandlik bo'yicha masshtab: tomning tepasi va yer yon ko'rinish bilan mos
            q = s.m['quti'][j]; _, pt = s.asl(j, 0, ty); g = q[3] - (6 if s.nom == 'taksi' else 0)
            mk = s.H / (g - pt); s.mk.append((mk, g)); s.cx.append(cx)
            _, py = s.asl(j, 0, ys); hy = (g - py) * mk; hw = (Rr - L) / 2 * mk
            k = np.ones(5) / 5; hw = np.convolve(np.pad(hw, 2, mode='edge'), k, 'valid')
            s.half.append((hy[::-1], hw[::-1]))
        s.kx = [s.m['eni'] / 2 / h[1].max() for h in s.half]   # namunalarda en/bo'y nisbati bir-biriga to'liq mos emas
        s.half = [(a, b * k) for (a, b), k in zip(s.half, s.kx)]; s.W = s.m['eni'] / 2
        print(s.nom, 'uzunlik %.2f balandlik %.2f kenglik %.2f' % (s.m['uz'], s.H, 2 * s.W), 'old/orqa', [round(2 * float(h[1].max()), 2) for h in s.half])

    # --- maydon
    def tayyor(s):
        s.gz = np.linspace(-s.m['uz'] / 2 - .5, s.m['uz'] / 2 + .5, 700); s.gy = np.linspace(-.1, s.H + .3, 260)
        Z, Y = np.meshgrid(s.gz, s.gy); s.dS = masofa(s.yonP, Z, Y)
        s.gx = np.linspace(0, s.W + .3, 200); s.dF = []
        for hy, hw in s.half:
            P = [(w, h) for h, w in zip(hy, hw)]
            P = [(-w, h) for w, h in P[::-1]] + [(-P[0][0], -.5), (P[0][0], -.5)] + P
            X, Y = np.meshgrid(s.gx, s.gy); s.dF.append(masofa(P, X, Y))
        if len(s.dF) == 1: s.dF.append(s.dF[0])
    def bil(s, T, gu, gv, u, v):
        a = np.clip((u - gu[0]) / (gu[1] - gu[0]), 0, len(gu) - 1.001); b = np.clip((v - gv[0]) / (gv[1] - gv[0]), 0, len(gv) - 1.001)
        i, j = a.astype(int), b.astype(int); a -= i; b -= j
        return (T[j, i] * (1 - a) + T[j, i + 1] * a) * (1 - b) + (T[j + 1, i] * (1 - a) + T[j + 1, i + 1] * a) * b
    def F(s, p):
        x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; L = s.m['uz'] / 2; t = x / s.W
        egri = s.m['bow'] * np.clip(np.abs(z) / L, 0, 1.2) ** 2 * t ** 2.6 + .03 * t * t
        d1 = s.bil(s.dS, s.gz, s.gy, z + np.sign(z) * egri, y + .045 * t * t * (y > s.past + .2))
        w = sm(-L * .5, L * .5, z)
        d2 = s.bil(s.dF[0], s.gx, s.gy, x, y) * w + s.bil(s.dF[1], s.gx, s.gy, x, y) * (1 - w)
        k = .055 if s.nom != 'avtobus' else .09
        h = np.clip(.5 + .5 * (d2 - d1) / k, 0, 1)
        return d2 * (1 - h) + d1 * h - k * h * (1 - h)
    def grad(s, p, e=.012):
        g = np.stack([s.F(p + e * v) - s.F(p - e * v) for v in np.eye(3)], -1) / (2 * e)
        return g
    def yuzaga(s, p, n=5):
        for _ in range(n):
            g = s.grad(p); p = p - (s.F(p) / np.maximum((g * g).sum(-1), .05))[..., None] * g
        return p
    def normal(s, p):
        g = -(s.grad(p, .02) + s.grad(p, .05) + s.grad(p, .09)); return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-6)

    def tur(s, q):
        """Surface nets, faqat x >= 0 yarmi"""
        L = s.m['uz'] / 2 + .1; ax = [np.arange(-q * 1.5, s.W + .1, q), np.arange(s.past - .15, s.H + .1, q), np.arange(-L, L, q)]
        G = np.stack(np.meshgrid(*ax, indexing='ij'), -1); f = s.F(G)
        S = f > 0; n = np.array(S.shape); idx = -np.ones(n - 1, int)
        c = np.zeros(n - 1, int); acc = np.zeros((*(n - 1), 3)); cnt = np.zeros(n - 1)
        for i in range(8): c += S[i & 1:n[0] - 1 + (i & 1), i >> 1 & 1:n[1] - 1 + (i >> 1 & 1), i >> 2:n[2] - 1 + (i >> 2)]
        act = (c > 0) & (c < 8); idx[act] = np.arange(act.sum())
        for a in range(3):
            o = [b for b in range(3) if b != a]
            for i in range(4):
                sl = [slice(0, -1)] * 3; sl[o[0]] = slice(i & 1, n[o[0]] - 1 + (i & 1)); sl[o[1]] = slice(i >> 1, n[o[1]] - 1 + (i >> 1))
                s2 = list(sl); s2[a] = slice(1, None); f0, f1 = f[tuple(sl)], f[tuple(s2)]
                cr = (f0 > 0) != (f1 > 0); t = np.where(cr, f0 / np.where(cr, f0 - f1, 1), 0)
                P = G[tuple(sl)].copy(); P[..., a] += t * q; acc += P * cr[..., None]; cnt += cr
        V = acc[act] / cnt[act][:, None]; Fs = []
        for a in range(3):
            o = [(a + 1) % 3, (a + 2) % 3]; s0 = [slice(1, -1)] * 3; s0[a] = slice(0, -1); s1 = list(s0); s1[a] = slice(1, None)
            A0, B0 = S[tuple(s0)], S[tuple(s1)]; e = np.argwhere(A0 != B0); inv = A0[tuple(e.T)]
            e = e + 1; e[:, a] -= 1
            def k(du, dv): h = e.copy(); h[:, o[0]] -= du; h[:, o[1]] -= dv; return idx[tuple(h.T)]
            qd = np.stack([k(1, 1), k(0, 1), k(0, 0), k(1, 0)], 1); qd[~inv] = qd[~inv][:, ::-1]; Fs.append(qd)
        return V, np.concatenate(Fs)

def soddalash(V, Fc, son):
    me = bpy.data.meshes.new('t'); me.from_pydata(V.tolist(), [], Fc.tolist()); bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
    for v in bm.verts:
        if abs(v.co.x) < 1e-3: v.co.x = 0
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.to_mesh(me); n = len(me.polygons); bm.free()
    ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, son / 2 / n)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    P = np.array([v.co[:] for v in ev.vertices]); T = np.array([p.vertices[:] for p in ev.polygons])
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return P, T

exec(open(os.path.join(os.path.dirname(__file__), 'qism.py'), encoding='utf8').read())
