# Yigitni yig'ish: xom.blend (rocketbox.py) -> bosh portretga moslanadi, silliqlanadi -> yigit.blend va o'lchov (geo.npz)
#   blender -b --factory-startup xom.blend --python scripts/blender/yigit/qur.py -- <chiqish papkasi>
import bpy, sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bosh, soch
from mathutils import Vector
from mathutils.kdtree import KDTree
OUT = sys.argv[-1]
me = next(o for o in bpy.data.objects if o.type == 'MESH')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
warp, front, side = bosh.run(me)
d = bosh.subdiv(me)
keep = [i for i, m in enumerate(d['mats']) if m != 2] # eski uzun soch kartalari olinadi
F = [d['faces'][i] for i in keep]; M = [d['mats'][i] for i in keep]; U = [d['uv'][i] for i in keep]
used = sorted({v for f in F for v in f}); re = {v: i for i, v in enumerate(used)}
F = [tuple(re[v] for v in f) for f in F]
K = [k[used] for k in d['keys']]; W = [d['w'][v] for v in used]
# tinch holat: lablar yumuq (Rocketbox'da 3.5 mm ochiq), qovoq biroz tushgan. blink/open ning oxirgi holati o'zgarmaydi
ix = {n: i for i, n in enumerate(d['names'])}; V0 = K[0].copy(); op = K[ix['open']] - V0; bl = K[ix['blink']] - V0
fmask = np.zeros(len(V0), bool); fmask[np.unique(np.array(F)[np.array(M) == 1])] = True
up = fmask & (np.abs(op).max(1) < 1e-4) & (V0[:, 1] < -.119)
g_ = np.clip(1 - (V0[:, 0] / .029) ** 2, 0, 1) * np.exp(-(np.maximum(0, V0[:, 2] - 1.6215) / .005) ** 2) * (V0[:, 2] > 1.615) * up
lipr = -.21 * op * fmask[:, None]; lipr[:, 2] -= .0024 * g_; rest = lipr + .22 * bl
for n, i in ix.items():
    K[i] = K[i] + (lipr if n == 'blink' else rest)
# oyoq: portretdagidek tizzadan pastga torayadi (tikilgan jinsi)
ty = np.zeros(len(V0), bool); ty[np.unique(np.array(F)[np.array(M) == 0])] = True
UA, FA = np.array(U), np.array(F); vy = np.zeros(len(V0)); vx = np.zeros(len(V0)); vy[FA.ravel()] = UA.reshape(-1, 2)[:, 1]; vx[FA.ravel()] = UA.reshape(-1, 2)[:, 0]
legv = ty & (vy > .54) & ((vx < .32) | (vx > .68)); tor = ty & (vx > .32) & (vx < .68) & (vy > .155)
sst = lambda a, b_, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b_ - a), 0, 1))
# bel ingichkaroq, sviter gavdaga yaqinroq
kw = .085 * sst(.95, 1.03, V0[:, 2]) * sst(1.36, 1.18, V0[:, 2]) * tor
for i in range(len(K)): K[i][:, 0] -= V0[:, 0] * kw; K[i][:, 1] -= (V0[:, 1] + .02) * kw * 1.1
# botinka: uchi balandroq va to'laroq
sh = ty & ~legv & (V0[:, 2] < .12) & (V0[:, 2] > .012)
for i in range(len(K)): K[i][sh, 2] += (V0[sh, 2] - .012) * .16 * sst(-.03, -.11, V0[sh, 1])
for s in (1, -1):
    q = legv & (V0[:, 0] * s > 0) & (V0[:, 2] < .80); zq = V0[q, 2]; b = np.linspace(.08, .80, 13); c = np.array([V0[q][np.abs(zq - z) < .05][:, :2].mean(0) for z in b])
    ce = np.stack([np.interp(zq, b, c[:, j]) for j in (0, 1)], 1)
    k = .13 * sst(.80, .45, zq) + .08 * sst(.30, .08, zq) + .04 * sst(.80, .6, zq)
    for i in range(len(K)): K[i][q, :2] -= (V0[q, :2] - ce) * k[:, None]
# geo.npz uchun silliq normallar (qo'shimcha qismlarsiz)
Fa, Ma = np.array(F), np.array(M); V = K[0]
fn = np.cross(V[Fa[:, 1]] - V[Fa[:, 0]], V[Fa[:, 2]] - V[Fa[:, 0]]); N = np.zeros_like(V)
for j in range(3): np.add.at(N, Fa[:, j], fn)
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
Fg, Mg, Ug, nb = F[:], M[:], U[:], len(V)

# ---- qo'shimcha qismlar: soch (2), mo'ylov (4), yoqa va tag (0)
vn = d['vg']; gi = {n: i for i, n in enumerate(vn)}; gid = lambda n: gi['mixamorig:' + n]
kt = lambda ids: (lambda t: ([t.insert(V[i], int(i)) for i in ids], t.balance(), t)[-1])(KDTree(len(ids)))
fk, tk = np.unique(Fa[Ma == 1]), np.unique(Fa[Ma == 0]); KF, KT = kt(fk), kt(tk)
nx = [list(map(tuple, N))]
def add(o, mat, wf, morph=False):
    global K
    b = len(K[0]); P = np.array(o.v)
    if mat == 0: # o'ram yo'nalishi normalga mos bo'lsin (aks holda ikki tomonlama material uni teskari yoritadi)
        o.f = [f if np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]).dot(np.array(o.n)[list(f)].sum(0)) >= 0 else f[::-1] for f in o.f]
    ex = [P]
    for k in K[1:]:
        q = P
        if morph:
            q = P.copy()
            for i, p in enumerate(P):
                r = KF.find_n(p, 6); w = np.array([1 / (x[2] + 5e-4) for x in r]); w /= w.sum(); q[i] += sum(a * (k[x[1]] - V[x[1]]) for a, x in zip(w, r))
        ex.append(q)
    K = [np.vstack([a, e]) for a, e in zip(K, ex)]
    F.extend([tuple(b + i for i in f) for f in o.f]); M.extend([mat] * len(o.f)); U.extend([[o.u[i] for i in f] for f in o.f]); W.extend([wf(p) for p in P]); nx.append([tuple(n) for n in o.n])
    print('qism', mat, len(P), 'verteks', len(o.f), 'uchburchak')
head = lambda p: {gid('Head'): 1.}
def body(p):
    r = KT.find_n(p, 4); w = [1 / (x[2] + 1e-3) for x in r]; t = {}
    for a, x in zip(w, r):
        for g, y in W[x[1]].items(): t[g] = t.get(g, 0) + a * y / sum(w)
    t = dict(sorted(t.items(), key=lambda x: -x[1])[:4]); z = sum(t.values()); return {g: y / z for g, y in t.items()}
# yoqa ostidagi eski V-yoqa cheti ichkariga botiriladi
add(soch.collar(), 0, body)
add(soch.soles(V, tk), 0, lambda p: {gid('LeftFoot' if p[0] > 0 else 'RightFoot'): .5, gid('LeftToeBase' if p[0] > 0 else 'RightToeBase'): .5} if p[1] < -.09 else {gid('LeftFoot' if p[0] > 0 else 'RightFoot'): 1.})
FF = Fa[Ma == 1]
add(soch.hair(V, FF), 2, head)
add(soch.moustache(V, FF), 4, head, True)
nx = [n for x in nx for n in x]

nm = bpy.data.meshes.new('Yigit')
nm.from_pydata(K[0].tolist(), [], F)
for m in me.data.materials: nm.materials.append(m)
nm.materials.append(bpy.data.materials.new('Moylov'))
nm.polygons.foreach_set('material_index', M); nm.polygons.foreach_set('use_smooth', [True] * len(F))
ul = nm.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv', [c for u in U for p in u for c in p])
ob = bpy.data.objects.new('Yigit', nm); bpy.context.scene.collection.objects.link(ob)
ob.parent = arm; ob.modifiers.new('Skelet', 'ARMATURE').object = arm
for n in d['vg']: ob.vertex_groups.new(name=n)
for i, w in enumerate(W):
    for g, x in w.items(): ob.vertex_groups[g].add([i], x, 'REPLACE')
ob.shape_key_add(name='Basis')
for n, k in zip(d['names'][1:], K[1:]):
    s = ob.shape_key_add(name=n); s.value = 0; s.data.foreach_set('co', k.ravel())
bpy.data.objects.remove(me)
nm.update()
nm.normals_split_custom_set_from_vertices(nx)
# portret nuqtalari: modeldagi joyi -> piksel (old: x>0 / x<0; yon)
w3 = lambda p: warp(np.array([p]))[0]
fp = [((x * s, z), px) for x, z, a, b in ((.0212, 1.6848, (344, 316), (265, 316)), (.047, 1.6843, (412, 309), (198, 304)), (.034, 1.6908, (376, 300), (232, 297.5)),
      (.034, 1.6813, (376, 319), (236, 316)), (.0175, 1.645, (352, 395), (263, 393)), (.0275, 1.6143, (365, 455), (240, 452))) for s, px in ((1, a), (-1, b))]
fp += [((.0003, 1.6155), (302, 461)), ((.0003, 1.648), (309, 388)), ((.0003, 1.634), (306, 414)), ((.0003, 1.6213), (303, 446)), ((.0003, 1.607), (302, 486)), ((.0003, 1.5675), (300, 563))]
F3 = np.array([w3(front(*a)) for a, _ in fp]); FP = np.array([p for _, p in fp], float)
sp = [(front(.047, 1.6843), (962, 309)), (front(.0175, 1.645), (1014, 393)), (front(.0275, 1.6143), (997, 449)), (front(.0003, 1.6155), (1040, 449)), (front(.0003, 1.648), (1077, 383)),
      (front(.0003, 1.634), (1047, 410)), (front(.0003, 1.594), (1030, 491)), (side(-.010, 1.683), (752, 285)), (side(-.0287, 1.627), (790, 412)), (side(.004, 1.665), (722, 320))]
S3 = np.array([w3(a) for a, _ in sp]); SP = np.array([p for _, p in sp], float)
kr = KDTree(nb); [kr.insert(v, i) for i, v in enumerate(V0)]; kr.balance(); F3, S3 = (np.array([np.array(p) + rest[kr.find(p)[1]] for p in Q]) for Q in (F3, S3)) if 'F3' in globals() else (None, None)
np.savez(f'{OUT}/geo.npz', V=V, N=N, F=np.array(Fg), M=np.array(Mg), U=np.array(Ug), F3=F3, FP=FP, S3=S3, SP=SP, open=d['keys'][d['names'].index('open')][used] - V)
print('YIGIT', len(K[0]), 'verteks', len(F), 'uchburchak')
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/yigit.blend')
for mt in nm.materials: mt.use_nodes = False
bpy.ops.export_scene.gltf(filepath=f'{OUT}/raw.glb', export_format='GLB', export_animation_mode='NLA_TRACKS', export_morph=True, export_morph_normal=True, export_tangents=False,
                          export_materials='EXPORT', export_image_format='NONE', export_optimize_animation_size=True, export_def_bones=False, export_yup=True)
import json
from mathutils.bvhtree import BVHTree
nb_ = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(map(int, f)) for f in FF]); g3 = lambda v: [round(float(v[0]), 4), round(float(v[2]), 4), round(-float(v[1]), 4)]
def cheek(s): return nb_.ray_cast(Vector((s * .4, -.35, 1.643)), Vector((-s * .72, .69, 0)))[0]
info = json.load(open(f'{OUT}/info.json')); info['points'].update(mouth=g3((0, -.1345, 1.619)), cheekL=g3(cheek(1)), cheekR=g3(cheek(-1))); info['tris'] = len(F)
json.dump(info, open(f'{OUT}/info.json', 'w'))
