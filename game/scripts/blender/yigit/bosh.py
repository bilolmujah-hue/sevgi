# Yigit boshi: Rocketbox Male_Adult_02 shaklini A3 portretining old va yon ko'rinishiga moslash.
# Suyak, UV va blendshape siljishlari o'zgarmaydi: bosh verteksi silliq (RBF) maydon bilan ko'chadi, ifodalar farqi saqlanadi.
# O'lchov: portretda ko'z oralig'i 142 px = modeldagi 63.8 mm (old), yon ko'rinish 2152 px/m; z=1.6855 — qorachiq.
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# (x, y, z) model -> (x, y, z) maqsad, metr. y manfiy — oldinga. x=0 — o'rta chiziq, qolgani ikki tomonga ko'zgulanadi.
# None — nuqtaning modeldagi o'z chuqurligi (old tomondan nur bilan topiladi), maqsadda "+d" siljish
MID = [ # (y, z) -> (y, z)
    ((-.0563, 1.500), (-.0563, 1.500)), ((-.0687, 1.540), (-.0725, 1.540)), ((-.0800, 1.561), (-.0815, 1.5665)),
    ((-.1147, 1.568), (-.1150, 1.5702)), ((-.1310, 1.584), (-.1315, 1.587)), ((-.1300, 1.594), (-.1290, 1.6000)),
    ((-.1346, 1.6095), (-.1352, 1.6120)), ((-.1326, 1.6155), (-.1340, 1.6190)), ((-.1357, 1.6215), (-.1380, 1.6240)),
    ((-.1330, 1.633), (-.1370, 1.6380)), ((-.1511, 1.648), (-.1512, 1.6505)), ((-.1419, 1.664), (-.1436, 1.6640)),
    ((-.1321, 1.676), (-.1366, 1.6760)), ((-.1249, 1.692), (-.1300, 1.6890)), ((-.1264, 1.704), (-.1330, 1.7030)),
    ((-.1198, 1.720), (-.1290, 1.7200)), ((-.1100, 1.740), (-.1215, 1.7360)), ((-.1038, 1.760), (-.1170, 1.7460)),
    ((-.1080, 1.776), (-.1060, 1.7570)), ((-.0864, 1.800), (-.0840, 1.7700)), ((-.0300, 1.806), (-.0300, 1.7820)),
    ((.0378, 1.800), (.0200, 1.7770)), ((.0635, 1.780), (.0440, 1.7600)), ((.0833, 1.740), (.0610, 1.7300)),
    ((.0958, 1.700), (.0700, 1.7000)), ((.1016, 1.660), (.0690, 1.6620)), ((.0927, 1.620), (.0570, 1.6220)),
    ((.0815, 1.600), (.0430, 1.6000)), ((.0622, 1.580), (.0420, 1.5800)), ((.0600, 1.560), (.0470, 1.5600)),
]
SIDE = [ # (x, y|None, z) -> (x, dy, z)
    ((.0212, None, 1.6848), (.0180, -.0005, 1.6830)), ((.0470, None, 1.6843), (.0482, .0, 1.6866)),
    ((.0340, None, 1.6925), (.0335, -.002, 1.6918)), ((.0340, None, 1.6800), (.0335, -.0005, 1.6806)),
    ((.0175, None, 1.6450), (.0200, -.002, 1.6470)), ((.0275, None, 1.6143), (.0285, .0, 1.6205)),
    ((.0140, None, 1.6090), (.0150, .0, 1.6112)), ((.0140, None, 1.6200), (.0150, -.001, 1.6235)),
    ((.0330, None, 1.7040), (.0330, -.005, 1.7030)), ((.0400, None, 1.7250), (.0420, -.007, 1.7220)),
    ((.0400, None, 1.7550), (.0440, -.010, 1.7420)), ((.0200, None, 1.5840), (.0220, .0, 1.5860)),
]
SURF = [ # (x yo'nalishda sirt, y, z) -> (dx, y, z)
    (-.080, 1.590, -.0010, -.080, 1.591), (-.060, 1.600, .0005, -.058, 1.600), (-.040, 1.610, .0005, -.036, 1.610),
    (-.060, 1.640, .0010, -.060, 1.641), (-.060, 1.675, -.0010, -.060, 1.675), (-.040, 1.675, -.0030, -.040, 1.675),
    (-.080, 1.725, .0060, -.084, 1.722), (-.060, 1.740, -.0060, -.062, 1.728),
    (-.020, 1.730, -.0180, -.020, 1.724), (.020, 1.730, -.0190, .012, 1.724), (.050, 1.725, -.0190, .036, 1.720),
    (-.020, 1.765, -.0130, -.020, 1.748), (.030, 1.765, -.0150, .016, 1.748),
    (.060, 1.680, -.0200, .042, 1.682), (.050, 1.630, -.0230, .032, 1.630), (.050, 1.605, -.0200, .030, 1.605), (.040, 1.590, -.0130, .027, 1.590),
    (.000, 1.560, .0010, .000, 1.560), (.000, 1.510, .0, .000, 1.510),
]
EAR = [ # quloq: (y, z) -> (y, z), x sirtdan
    ((-.010, 1.683), (-.001, 1.6955)), ((-.0287, 1.627), (-.0190, 1.6380)), ((.004, 1.665), (.0135, 1.6790)), ((-.0250, 1.655), (-.0165, 1.6660)),
]

def run(me):
    m = me.data
    V0 = np.array([v.co[:] for v in m.vertices])
    fi = {v for p in m.polygons if p.material_index == 1 for v in p.vertices}
    ti = {v for p in m.polygons if p.material_index == 0 for v in p.vertices}
    b = BVHTree.FromPolygons([Vector(v) for v in V0], [tuple(p.vertices) for p in m.polygons if p.material_index == 1])
    src, dst = [], []
    def add(a, c, mirror=True):
        src.append(a); dst.append(c)
        if mirror and abs(a[0]) > 1e-6:
            src.append((-a[0], a[1], a[2])); dst.append((-c[0], c[1], c[2]))
    for (y, z), (y2, z2) in MID:
        add((0, y, z), (0, y2, z2))
    for (x, _, z), (x2, dy, z2) in SIDE:
        h = b.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
        add((x, h.y, z), (x2, h.y + dy, z2))
    for y, z, dx, y2, z2 in SURF:
        h = b.ray_cast(Vector((1, y, z)), Vector((-1, 0, 0)))[0]
        if h: add((h.x, y, z), (h.x + dx, y2, z2))
        else: print('sirt yo\'q', y, z)
    for (y, z), (y2, z2) in EAR:
        h = b.ray_cast(Vector((1, y, z)), Vector((-1, 0, 0)))[0]
        add((h.x, y, z), (h.x + .003, y2, z2))
    for i in fi & ti: # bo'yin tanaga ulangan joy qo'zg'almaydi
        add(tuple(V0[i]), tuple(V0[i]), False)
    S, D = np.array(src), np.array(dst)
    n = len(S)
    r = lambda A, B: np.linalg.norm(A[:, None] - B[None], axis=2)
    K = np.zeros((n + 4, n + 4)); K[:n, :n] = -r(S, S) + np.eye(n) * -2e-4
    K[:n, n] = 1; K[:n, n + 1:] = S; K[n, :n] = 1; K[n + 1:, :n] = S.T
    C = np.linalg.solve(K, np.vstack([D - S, np.zeros((4, 3))]))
    idx = np.array(sorted(fi - ti))
    P = V0[idx]
    d = -r(P, S) @ C[:n] + C[n] + P @ C[n + 1:]
    keep = 1 - np.clip((P[:, 2] - 1.49) / .03, 0, 1)
    N = V0.copy(); N[idx] = P + d * (1 - keep[:, None])
    # qovoq ko'z soqqasiga kirmasin
    ey = {v for p in m.polygons if p.material_index == 3 for v in p.vertices}
    for s in (1, -1):
        E = V0[[i for i in ey if V0[i][0] * s > 0]]
        A = np.c_[2 * E, np.ones(len(E))]
        q = np.linalg.lstsq(A, (E ** 2).sum(1), rcond=None)[0]
        c, R = q[:3], np.sqrt(q[3] + (q[:3] ** 2).sum())
        o0 = np.linalg.norm(V0 - c, axis=1); o1 = np.linalg.norm(N - c, axis=1)
        for i in idx:
            if o0[i] < R * 1.35 and o0[i] > R * 0.98 and N[i][1] < c[1]:
                need = max(o0[i], R + .0004)
                if o1[i] < need: N[i] = c + (N[i] - c) / o1[i] * need
        print('KOZ', s, c.round(4), round(R, 4))
    kb = m.shape_keys.key_blocks
    dd = N - V0
    for k in kb:
        a = np.empty(len(V0) * 3); k.data.foreach_get('co', a)
        k.data.foreach_set('co', (a.reshape(-1, 3) + dd).ravel())
    m.vertices.foreach_set('co', N.ravel())
    warp = lambda Q: Q + (-r(Q, S) @ C[:n] + C[n] + Q @ C[n + 1:])
    front = lambda x, z: b.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0][:]
    side = lambda y, z: b.ray_cast(Vector((1, y, z)), Vector((-1, 0, 0)))[0][:]
    print('BOSH siljish max mm', round(np.abs(dd).max() * 1000, 1), 'xato', round(np.abs(-r(S, S) @ C[:n] + C[n] + S @ C[n + 1:] - (D - S)).max() * 1000, 2))
    return warp, front, side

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
