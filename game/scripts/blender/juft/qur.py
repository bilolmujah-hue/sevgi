# Juftlikdan birini yig'ish: xom.blend -> bosh namunaga moslanadi, silliqlanadi, soch/kiyim qismlari -> raw.glb va geo.npz
#   blender -b --factory-startup assets-src/rb/<g>/xom.blend --python scripts/blender/juft/qur.py -- <g> <chiqish>
import bpy, sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bosh, soch, nuqta, kiyim
from mathutils import Vector
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
g, OUT = sys.argv[-2:]; c = nuqta.G[g]; os.makedirs(OUT, exist_ok=True)
me = next(o for o in bpy.data.objects if o.type == 'MESH'); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
fp, sp = bosh.run(me, g); d = bosh.subdiv(me)
keep = [i for i, m in enumerate(d['mats']) if m != 2 and not (g == 'f' and m == 1 and min(u[0] for u in d['uv'][i]) > .45 and max(u[1] for u in d['uv'][i]) < .40 and min(d['keys'][0][v][2] for v in d['faces'][i]) > 1.55)] # eski soch kartalari, modelning o'z tuguni
F = [d['faces'][i] for i in keep]; M = [d['mats'][i] for i in keep]; U = [d['uv'][i] for i in keep]
used = sorted({v for f in F for v in f}); re = {v: i for i, v in enumerate(used)}; F = [tuple(re[v] for v in f) for f in F]
K = [k[used] for k in d['keys']]; W = [d['w'][v] for v in used]; names = list(d['names'])
ix = {n: i for i, n in enumerate(names)}; V0 = K[0].copy(); op = K[ix['open']] - V0; bl = K[ix['blink']] - V0
Fa, Ma = np.array(F), np.array(M); fmask = np.zeros(len(V0), bool); fmask[np.unique(Fa[Ma == 1])] = True
# tinch holat: lablar yumuq
ly, lz = c['lab'][0] / 1000 + c['y0'], c['lab'][1] / 1000 + c['ez']; up = fmask & (np.abs(op).max(1) < 1e-4) & (V0[:, 1] < ly + .016)
g_ = np.clip(1 - (V0[:, 0] / .026) ** 2, 0, 1) * np.exp(-(np.maximum(0, V0[:, 2] - lz - .002) / .005) ** 2) * (V0[:, 2] > lz - .005) * up
lipr = -.20 * op * fmask[:, None]; lipr[:, 2] -= .0020 * g_; rest = lipr + c.get('qovoq', .06) * bl
for n, i in ix.items(): K[i] = K[i] + (lipr if n == 'blink' else rest)
extra = kiyim.shape(g, K, V0, Fa, Ma, np.array(U), W, d['vg']) # tana shakli + kiyim morflari {nom: siljish}
for n, q in extra.items(): names.append(n); K.append(K[0] + q)
def normals(V, Fa):
    fn = np.cross(V[Fa[:, 1]] - V[Fa[:, 0]], V[Fa[:, 2]] - V[Fa[:, 0]]); N = np.zeros_like(V)
    for j in range(3): np.add.at(N, Fa[:, j], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
V = K[0]; N = normals(V, Fa); nb = len(V); FF, FT = Fa[Ma == 1], Fa[Ma == 0]
Fg, Mg, Ug = Fa.copy(), Ma.copy(), np.array(U)
gi = {n: i for i, n in enumerate(d['vg'])}; gid = lambda n: gi['mixamorig:' + n]
def kt(ids):
    t = KDTree(len(ids)); [t.insert(V[i], int(i)) for i in ids]; t.balance(); return t
KF, KT = kt(np.unique(FF)), kt(np.unique(FT)); nx = [N]; MATS = ['Tana', 'Yuz', 'Soch', 'Koz', 'Moylov', 'Qobiq']; parts = {}
def add(o, mat, wf, morph=()):
    """qism qo'shish; morph: qaysi ifoda/kiyim siljishlari eng yaqin sirtdan olinadi"""
    global K
    if not len(o.v): return
    mi = MATS.index(mat) if mat in MATS else (MATS.append(mat), len(MATS) - 1)[1]; b = len(K[0]); P = np.array(o.v); O = np.array(o.n)
    if mat not in ('Soch', 'Moylov', 'Kiprik'): o.f = [f if np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]).dot(O[list(f)].sum(0)) >= 0 else f[::-1] for f in o.f]
    ex = [P]; T = KF if mat in ('Moylov', 'Kiprik') else KT; R = [T.find_n(p, 6) for p in P] if morph else None
    for n, k in zip(names[1:], K[1:]):
        q = P
        if n in morph:
            q = P.copy(); D_ = k[:nb] - V
            for i, r in enumerate(R): w = np.array([1 / (x[2] + 5e-4) for x in r]); w /= w.sum(); q[i] += sum(a * D_[x[1]] for a, x in zip(w, r))
        if n == 'blink' and hasattr(o, 'bl'): q = q + np.array(o.bl)
        ex.append(q)
    K = [np.vstack([a, e]) for a, e in zip(K, ex)]
    F.extend([tuple(b + i for i in f) for f in o.f]); M.extend([mi] * len(o.f)); U.extend([[o.u[i] for i in f] for f in o.f]); W.extend([wf(p) for p in P]); nx.append(O); parts[mat] = parts.get(mat, 0) + len(o.f)
head = lambda p: {gid('Head'): 1.}
def body(p):
    r = KT.find_n(p, 4); w = [1 / (x[2] + 1e-3) for x in r]; t = {}
    for a, x in zip(w, r):
        for q, y in W[x[1]].items(): t[q] = t.get(q, 0) + a * y / sum(w)
    t = dict(sorted(t.items(), key=lambda x: -x[1])[:4]); z = sum(t.values()); return {q: y / z for q, y in t.items()}
sh, bv = soch.shell(V, FF, g); add(sh, 'Qobiq', head)
if g == 'm': add(soch.cards_m(sh, c), 'Soch', head); add(soch.moustache(V, FF, c), 'Moylov', head, ('blink', 'smile', 'open', 'brow'))
else: bn = soch.bun(c); add(bn, 'Qobiq', head); add(soch.cards_f(sh, c, bn), 'Soch', head)
add(soch.lashes(V, FF, Fa[Ma == 3], c, g), 'Kiprik', head, ('blink', 'smile', 'open', 'brow'))
WM = np.zeros((nb, len(d['vg'])))
for i in range(nb):
    for q, x in W[i].items(): WM[i, q] = x
hq = WM[:, [i for n, i in gi.items() if 'Hand' in n]].sum(1); kp = [i for i, f in enumerate(F) if M[i] != 0 or (hq[list(f)].mean() > .5 and i < len(Fg) and not (.37 < Ug[i][:, 0].mean() < .63) and (Ug[i][:, 1].max() < .172 if g == 'm' else Ug[i][:, 1].min() > .76))]; F = [F[i] for i in kp]; M = [M[i] for i in kp]; U = [U[i] for i in kp] # kiyim alohida fayllarda (libos.py)
nm = bpy.data.meshes.new('Odam'); nm.from_pydata(K[0].tolist(), [], F)
for n in MATS: nm.materials.append(bpy.data.materials.get(n) or bpy.data.materials.new(n))
nm.polygons.foreach_set('material_index', M); nm.polygons.foreach_set('use_smooth', [True] * len(F))
ul = nm.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv', [q for u in U for p in u for q in p])
ob = bpy.data.objects.new('Odam', nm); bpy.context.scene.collection.objects.link(ob); ob.parent = arm; ob.modifiers.new('Skelet', 'ARMATURE').object = arm
for n in d['vg']: ob.vertex_groups.new(name=n)
for i, w in enumerate(W):
    for q, x in w.items(): ob.vertex_groups[q].add([i], x, 'REPLACE')
ob.shape_key_add(name='Basis')
for n, k in zip(names[1:], K[1:]): s = ob.shape_key_add(name=n); s.value = 0; s.data.foreach_set('co', k.ravel())
bpy.data.objects.remove(me); nm.update(); nm.normals_split_custom_set_from_vertices(np.vstack(nx).tolist())
np.savez(f'{OUT}/geo.npz', W=WM, bones=np.array(d['vg']), V=V, N=N, F=Fg, M=Mg, U=Ug, fp=fp, sp=sp, blink=K[names.index('blink')][:nb], sv=np.array(sh.v), sn=np.array(sh.n), sf=np.array(sh.f), su=np.array(sh.u), **(dict(bv=np.array(bn.v), bn=np.array(bn.n), bf=np.array(bn.f), bu=np.array(bn.u)) if g == 'f' else {}))
print('JUFT', g, len(K[0]), 'verteks', len(F), 'uchburchak', parts, 'morflar', names)
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/odam.blend')
for mt in nm.materials: mt.use_nodes = False
bpy.ops.export_scene.gltf(filepath=f'{OUT}/raw.glb', export_format='GLB', export_animation_mode='NLA_TRACKS', export_morph=True, export_morph_normal=True, export_tangents=False, export_materials='EXPORT', export_image_format='NONE', export_optimize_animation_size=True, export_def_bones=False, export_yup=True)
b2 = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(map(int, f)) for f in FF]); g3 = lambda v: [round(float(v[0]), 4), round(float(v[2]), 4), round(-float(v[1]), 4)]
ck = lambda s: b2.ray_cast(Vector((s * .4, ly - .2, lz + .024)), Vector((-s * .72, .69, 0)))[0]
info = json.load(open(f'{OUT}/../../rb/{g}/info.json')); info['points'].update(mouth=g3((0, ly - .001, lz)), cheekL=g3(ck(1)), cheekR=g3(ck(-1))); info['tris'] = len(F); info['name'] = c['name']
info['parts'] = parts; json.dump(info, open(f'{OUT}/info.json', 'w'))
