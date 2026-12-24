# Boshni namunaga moslash: silliq (RBF) maydon. Suyak va UV o'zgarmaydi, ifoda siljishlari saqlanadi.
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import nuqta
R = lambda A, B: np.linalg.norm(A[:, None] - B[None], axis=2)
class Rbf:
    def __init__(s, S, D, reg=2e-4):
        n, k = S.shape; K = np.zeros((n + k + 1,) * 2); K[:n, :n] = -R(S, S) + np.eye(n) * -reg; K[:n, n] = 1; K[:n, n + 1:] = S; K[n:, :n] = K[:n, n:].T
        s.S, s.n, s.C = S, n, np.linalg.solve(K, np.vstack([D, np.zeros((k + 1, D.shape[1]))]))
    def __call__(s, P): return np.vstack([-R(P[i:i + 50000], s.S) @ s.C[:s.n] + s.C[s.n] + P[i:i + 50000] @ s.C[s.n + 1:] for i in range(0, len(P), 50000)])

def run(me, g):
    c = nuqta.G[g]; m = me.data; V0 = np.array([v.co[:] for v in m.vertices]); pg = [(tuple(p.vertices), p.material_index) for p in m.polygons]
    fi = {v for p, k in pg if k == 1 for v in p}; ti = {v for p, k in pg if k == 0 for v in p}
    b = BVHTree.FromPolygons([Vector(v) for v in V0], [p for p, k in pg if k == 1])
    y = lambda q: q / 1000 + c['y0']; z = lambda q: q / 1000 + c['ez']
    fr = lambda x, zz: np.array(b.ray_cast(Vector((x / 1000, -1, z(zz))), Vector((0, 1, 0)))[0]); sd = lambda yy, zz: np.array(b.ray_cast(Vector((1, y(yy), z(zz))), Vector((-1, 0, 0)))[0] or (np.nan,) * 3)
    src, dst, F3, S3 = [], [], [], []
    for (a, e), (a2, e2) in c['M']: src.append((0, y(a), z(e))); dst.append((0, y(a2), z(e2)))
    late = []
    for (x, e), r, l, s in c['F']:
        p = fr(x, e); tx, tz = (r[0] - l[0]) / 2000, z((r[1] + l[1]) / 2)
        if s: src.append(p); dst.append(np.array([tx, y(s[0]), tz]))
        else: late.append((p, tx, tz))
    for (a, e), (x2, a2, e2) in c['X']:
        p = sd(a, e)
        if np.isnan(p[0]): print('sirt yo\'q', a, e); continue
        src.append(p); dst.append(np.array([x2 / 1000, y(a2), z(e2)]))
    for (a, e), (a2, e2) in c['Q']: p = sd(a, e); src.append(p); dst.append(np.array([p[0] - (.001 if g == 'f' else -.003), y(a2), z(e2)]))
    def full(S, D):
        S, D = np.array(S, float), np.array(D, float); k = np.abs(S[:, 0]) > 1e-6; f = np.array([-1, 1, 1]); return np.vstack([S, S[k] * f]), np.vstack([D, D[k] * f])
    pin = np.array([V0[i] for i in fi & ti])
    S, D = full(src, dst); pre = Rbf(np.vstack([S, pin]), np.vstack([D, pin]) - np.vstack([S, pin]))
    for p, tx, tz in late: src.append(p); dst.append(np.array([tx, p[1] + pre(p[None])[0, 1] * .8, tz]))
    S, D = full(src, dst); S, D = np.vstack([S, pin]), np.vstack([D, pin]); f = Rbf(S, D - S)
    idx = np.array(sorted(fi - ti)); P = V0[idx]; N = V0.copy(); zp = pin[:, 2].max() if len(pin) else 1.45; N[idx] = P + f(P)
    ey = {v for p, k in pg if k == 3 for v in p}
    for s in (1, -1): # ko'z soqqasi shakli buzilmaydi, qovoq unga kirmaydi
        ei = np.array([i for i in ey if V0[i][0] * s > 0]); E = V0[ei]; q = np.linalg.lstsq(np.c_[2 * E, np.ones(len(E))], (E ** 2).sum(1), rcond=None)[0]; ce, rr = q[:3], np.sqrt(q[3] + (q[:3] ** 2).sum()); N[ei] = V0[ei]
        o0 = np.linalg.norm(V0 - ce, axis=1); o1 = np.linalg.norm(N - ce, axis=1); isE = np.zeros(len(V0), bool); isE[ei] = True
        for i in idx:
            if not isE[i] and rr * .98 < o0[i] < rr * 1.35 and N[i][1] < ce[1]:
                need = max(min(o0[i], rr + .0025), rr + .0005)
                if o1[i] < need: N[i] = ce + (N[i] - ce) / o1[i] * need
        print('KOZ', s, ce.round(4), round(rr, 4))
    dd = N - V0
    for k in m.shape_keys.key_blocks:
        a = np.empty(len(V0) * 3); k.data.foreach_get('co', a); k.data.foreach_set('co', (a.reshape(-1, 3) + dd).ravel())
    m.vertices.foreach_set('co', N.ravel())
    # proyeksiya uchun: maqsad nuqta (mm) -> rasmdagi haqiqiy joy (mm); farq rasm assimmetriyasini yopadi
    fp, sp = [], []
    for (x, e), r, l, s in c['F']:
        tx, tz = (r[0] - l[0]) / 2, (r[1] + l[1]) / 2; fp += [((tx, tz), r), ((-tx, tz), l)]
        if s: sp.append(((s[0], tz), s))
    print('BOSH siljish max mm', round(np.abs(dd).max() * 1000, 1), 'nuqta xatosi', round(np.abs(f(S) - (D - S)).max() * 1000, 2))
    return np.array(fp, float), np.array(sp, float)
def subdiv(me):
    """Bosh meshini bir marta silliq bo'lish (Loop): UV chiziqli, ifodalar va vaznlar ham shu matritsa bilan."""
    m = me.data
    kb = m.shape_keys.key_blocks
    nk = len(kb)
    keys = []
    for k in kb:
        a = np.empty(len(m.vertices) * 3); k.data.foreach_get('co', a); keys.append(a.reshape(-1, 3))
    faces = [tuple(p.vertices) for p in m.polygons]
    mats = [p.material_index for p in m.polygons]
    uv = m.uv_layers[0].data
    fuv = [[tuple(uv[l].uv) for l in p.loop_indices] for p in m.polygons]
    w = [{g.group: g.weight for g in v.groups} for v in m.vertices]
    vg = [g.name for g in me.vertex_groups]
    ed = {}
    for f, mt in zip(faces, mats):
        if mt == 1:
            for i in range(3):
                e = tuple(sorted((f[i], f[(i + 1) % 3]))); ed.setdefault(e, []).append(f[(i + 2) % 3])
    n = len(keys[0]); mid = {e: n + i for i, e in enumerate(ed)}
    nb, bd = {}, {}
    for (a, b), o in ed.items():
        nb.setdefault(a, set()).add(b); nb.setdefault(b, set()).add(a)
        if len(o) == 1: bd.setdefault(a, []).append(b); bd.setdefault(b, []).append(a)
    shared = {v for f, mt in zip(faces, mats) if mt != 1 for v in f}
    out = []
    for K in keys:
        R = np.zeros((n + len(ed), 3)); R[:n] = K
        for (a, b), o in ed.items():
            R[mid[(a, b)]] = (K[a] + K[b]) * .5 if len(o) == 1 else (K[a] + K[b]) * .375 + (K[o[0]] + K[o[1]]) * .125
        for v, s in nb.items():
            if v in shared: continue
            if v in bd:
                if len(bd[v]) == 2: R[v] = K[v] * .75 + (K[bd[v][0]] + K[bd[v][1]]) * .125
            else:
                k = len(s); be = (5 / 8 - (3 / 8 + np.cos(2 * np.pi / k) / 4) ** 2) / k
                R[v] = K[v] * (1 - k * be) + sum(K[x] for x in s) * be
        out.append(R)
    for (a, b) in ed:
        d = {}
        for x in (w[a], w[b]):
            for g, q in x.items(): d[g] = d.get(g, 0) + q / 2
        w.append(d)
    F, M, U = [], [], []
    for f, mt, u in zip(faces, mats, fuv):
        if mt != 1: F.append(f); M.append(mt); U.append(u); continue
        e = [mid[tuple(sorted((f[i], f[(i + 1) % 3])))] for i in range(3)]
        h = [tuple((np.array(u[i]) + u[(i + 1) % 3]) / 2) for i in range(3)]
        for a, b in (((f[0], e[0], e[2]), (u[0], h[0], h[2])), ((e[0], f[1], e[1]), (h[0], u[1], h[1])), ((e[2], e[1], f[2]), (h[2], h[1], u[2])), (tuple(e), tuple(h))):
            F.append(a); M.append(1); U.append(b)
    return dict(keys=out, names=[k.name for k in kb], faces=F, mats=M, uv=U, w=w, vg=vg)
