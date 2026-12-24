import math
"""
Yigit va qiz modellarini yig'ish (Blender 4.5 + MPFB 2.0.18, MakeHuman CC0/CC-BY assetlari).

    blender -b --python scripts/blender/odam.py -- <packs papkasi> <chiqish papkasi> <m|f> [qism ...]

Har jins uchun chiqadi:
    base.glb          skelet (mixamorig), tana, ko'z, kiprik, qosh, tish — alohida mesh va material
    <qism>.glb        bitta soch / kiyim / oyoq kiyim (shu skeletga bog'langan)
    info.json         biriktirish nuqtalari (ko'z, quloq, lab, bosh tepasi, bilak), qism bitlari
Tana va yuz qismlarida `blink`, `smile`, `open` morflari bor. Tana vertekslarida `_hide` atributi:
bit i yoqilgan bo'lsa, i-kiyim shu joyni yopadi (o'yin kiyim ostidagi uchburchaklarni chizmaydi).
"""
import json
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector, kdtree
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

from bl_ext.user_default.mpfb.entities.clothes.mhclo import Mhclo
from bl_ext.user_default.mpfb.services.clothesservice import ClothesService
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.locationservice import LocationService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from katalog import HUMANS, ITEMS, MORPHS  # noqa: E402

PACKS, OUT, G = sys.argv[sys.argv.index("--") + 1:][:3]
ONLY = sys.argv[sys.argv.index("--") + 4:]
H = HUMANS[G]
OUT = os.path.join(OUT, G)
os.makedirs(OUT, exist_ok=True)
TARGETS = LocationService.get_mpfb_data("targets")

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")


def find(rel):
    """packs/<istalgan to'plam>/<rel> ichidagi .mhclo"""
    for p in sorted(os.listdir(PACKS)):
        d = os.path.join(PACKS, p, rel)
        if os.path.isdir(d):
            return next(os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(".mhclo"))
    raise IOError("topilmadi: " + rel)


# ------------------------------------------------------------------ odam
body = HumanService.create_human(mask_helpers=False, macro_detail_dict=H["macro"])
for name, w in H["detail"].items():
    TargetService.load_target(body, os.path.join(TARGETS, name + ".target.gz"), weight=w)
TargetService.bake_targets(body)
# oyoq yerda
low = min(v.co.z for v in body.data.vertices if any(g.group == body.vertex_groups["body"].index for g in v.groups))
for v in body.data.vertices:
    v.co.z -= low
if body.data.shape_keys is None:
    body.shape_key_add(name="Basis")
rig = HumanService.add_builtin_rig(body, "mixamo")
rig.name = "Armature"

face = {}
for m, parts in MORPHS.items():
    face[m] = []
    for t, w in parts:
        k = TargetService.load_target(body, os.path.join(PACKS, "faceunits01", "targets", "faceunits", t + ".target"), weight=0.0, name=f"fu_{m}_{t}")
        face[m].append((k.name, w))


def set_morph(m):
    for keys in face.values():
        for n, _ in keys:
            body.data.shape_keys.key_blocks[n].value = 0
    if m:
        for n, w in face[m]:
            body.data.shape_keys.key_blocks[n].value = w


def coords(o):
    a = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get("co", a)
    return a


def material(o, tex, normal=None, alpha=False, name=None):
    o.data.materials.clear()
    m = bpy.data.materials.new(name or o.name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Roughness"].default_value = 0.7
    p.inputs["Metallic"].default_value = 0
    if tex:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(tex, check_existing=True)
        nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
        if alpha:
            nt.links.new(t.outputs["Alpha"], p.inputs["Alpha"])
            m.surface_render_method = "DITHERED"
    if normal:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(normal, check_existing=True)
        t.image.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    o.data.materials.append(m)
    return m


def mhmat(path):
    """.mhmat dan tekstura yo'llari"""
    out = {}
    if path and os.path.exists(path):
        for line in open(path, errors="ignore"):
            w = line.strip().split(None, 1)
            if len(w) == 2 and w[0] in ("diffuseTexture", "normalmapTexture"):
                f = os.path.join(os.path.dirname(path), os.path.basename(w[1].replace("\\", "/")))
                if os.path.exists(f):
                    out[w[0]] = f
    return out


def add(rel, name, kind="Clothes", morphs=False, alpha=False, tex=None):
    f = find(rel)
    o = HumanService.add_mhclo_asset(f, body, asset_type=kind, subdiv_levels=0)
    mc = Mhclo()
    mc.load(f)
    mc.clothes = o
    if morphs:
        base = coords(o)
        shapes = {}
        for m in MORPHS:
            set_morph(m)
            ClothesService.fit_clothes_to_human(o, body, mc)
            shapes[m] = coords(o)
        set_morph(None)
        o.data.vertices.foreach_set("co", base)
        o.shape_key_add(name="Basis")
        for m, c in shapes.items():
            o.shape_key_add(name=m).data.foreach_set("co", c)
    t = mhmat(mc.material)
    material(o, tex or t.get("diffuseTexture"), t.get("normalmapTexture"), alpha, name)
    o.name = o.data.name = name
    dele = "Delete." + os.path.basename(f).replace(".mhclo", "").replace(" ", "_")
    for mod in list(o.modifiers):
        if mod.type != "ARMATURE":
            o.modifiers.remove(mod)
    return o, dele, mc


def normals_out(o):
    """Ikki tomonlama yupqa mato: ustma-ust vertekslarni birlashtiramiz (silliq normal)"""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(o.data)
    bm.free()
    o.data.shade_smooth()


# ------------------------------------------------------------------ yuz qismlari
def dark_iris(src, out, k=0.55):
    """Och jigarrang qorachiqni to'q jigarrangga (MakeHuman'ning "brown" teksturasi qizil)"""
    im = bpy.data.images.load(src)
    px = np.array(im.pixels[:], dtype=np.float32).reshape(-1, 4)
    hi, lo = px[:, :3].max(1), px[:, :3].min(1)
    m = np.clip(((hi - lo) / np.maximum(hi, 1e-3) - 0.3) / 0.2, 0, 1)[:, None]
    px[:, :3] *= 1 - m * (1 - np.array([k, k * 0.98, k * 1.05], dtype=np.float32))
    im.pixels[:] = px.ravel()
    im.filepath_raw, im.file_format = out, "PNG"
    im.save()
    bpy.data.images.remove(im)
    return out


eyes, _, _ = add("eyes/low-poly", "Koz", "Eyes", morphs=False, tex=dark_iris(os.path.join(PACKS, "makehuman_system_assets_cc0/eyes/materials", H["eyes"]), os.path.join(OUT, "koz.png")))
lash, _, _ = add("eyelashes/" + H["lashes"], "Kiprik", "Eyelashes", morphs=True, alpha=True)
brow, _, _ = add("eyebrows/" + H["brows"], "Qosh", "Eyebrows", morphs=True, alpha=True)
teeth, _, _ = add("teeth/teeth_base", "Tish", "Teeth", morphs=True)

# ------------------------------------------------------------------ kiyim va sochlar
def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def decimate(o, target):
    """Uchburchaklarni kamaytirish; morflar eski sirtdagi eng yaqin uchburchakdan ko'chiriladi"""
    t = tris(o)
    if t <= target:
        return
    old = None
    if o.data.shape_keys:
        kb = o.data.shape_keys.key_blocks
        old = [(k.name, coords_k(k)) for k in kb]
        o.data.calc_loop_triangles()
        tri = [tuple(x.vertices) for x in o.data.loop_triangles]
        o.shape_key_clear()
    bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new("dec", "DECIMATE")
    mod.ratio = target / t
    bpy.ops.object.modifier_move_to_index(modifier="dec", index=0)
    bpy.ops.object.modifier_apply(modifier="dec")
    if old:
        b0 = [Vector(c) for c in old[0][1]]
        tree = BVHTree.FromPolygons(b0, tri)
        hit = []
        for v in o.data.vertices:
            loc, _, i, _ = tree.find_nearest(v.co)
            hit.append((i, loc))
        o.shape_key_add(name="Basis")
        for name, c in old[1:]:
            k = o.shape_key_add(name=name)
            for v, (i, loc) in zip(o.data.vertices, hit):
                a = tri[i]
                p1 = barycentric_transform(loc, *(b0[j] for j in a), *(Vector(c[j]) for j in a))
                k.data[v.index].co = v.co + (p1 - loc)


def coords_k(k):
    a = np.empty(len(k.data) * 3)
    k.data.foreach_get("co", a)
    return a.reshape(-1, 3)


decimate(teeth, 1600)
items = {}
bits = {}
src_tris = {}
for it in [x for x in ITEMS if G in x["g"]]:
    try:
        find(it["src"])
    except IOError as e:
        print("OGOHLANTIRISH", e)
        continue
    o, dele, mc = add(it["src"], it["id"], morphs=it["slot"] == "beard", alpha=it["slot"] in ("hair", "beard") or it.get("alpha", False), tex=it.get("tex") and os.path.join(PACKS, it["tex"]))
    keep = it.get("keep") or (it.get("drop") and (lambda z0, z1, n: True))  # to'plam (kostyum) dan faqat bir qismi: lambda(markaz, o'lcham)
    if keep:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        seen = set()
        kill = []
        for v0 in bm.verts:
            if v0 in seen:
                continue
            st, comp = [v0], []
            seen.add(v0)
            while st:
                v = st.pop()
                comp.append(v)
                for e in v.link_edges:
                    w = e.other_vert(v)
                    if w not in seen:
                        seen.add(w)
                        st.append(w)
            if it.get("inner") and it["inner"](len(comp)):  # ichki qatlam (ko'ylak): alohida material
                for v in comp:
                    for f in v.link_faces:
                        f.material_index = 1
            zs = [v.co.z for v in comp]
            w = [max(v.co[k] for v in comp) - min(v.co[k] for v in comp) for k in range(3)]
            if (it.get("drop") and it["drop"](*w)) or not keep(min(zs) / H["h"], max(zs) / H["h"], len(comp)):
                kill += comp
        bmesh.ops.delete(bm, geom=kill, context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
        if it.get("inner"):
            m2 = o.data.materials[0].copy()
            m2.name = it["id"] + "_ichki"
            o.data.materials.append(m2)
    if it.get("push"):  # qatlam: pastki kiyim ustidan tushishi uchun tashqariga (m)
        normals_out(o)
        for v in o.data.vertices:
            v.co += v.normal * it["push"]
    items[it["id"]] = (o, dele, it)
    if it["slot"] not in ("hair", "glasses"):
        bits[it["id"]] = len(bits)
    src_tris[it["id"]] = tris(o)
    decimate(o, it.get("tris", 4500))

# ------------------------------------------------------------------ qatlamlar bir-birini kesmasin
def bvh_of(o):
    return BVHTree.FromPolygons([v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons])


def slot(*names):
    return [x for x in items.values() if x[2]["slot"] in names]


crotch = 0.47 * H["h"]
bpos = lambda b: rig.matrix_world @ rig.data.bones["mixamorig:" + b].head_local
axis_y = bpos("Hips").y


def ring(co, z, leg=False):
    """z balandlikda tana (yoki oyoq) o'qidan co tomonga gorizontal nur: (boshi, yo'nalishi)"""
    if leg:
        a, k = bpos("LeftFoot" if co.x > 0 else "RightFoot"), bpos("LeftLeg" if co.x > 0 else "RightLeg")
        t = min(1, max(0, (z - a.z) / (k.z - a.z)))
        o = a.lerp(k, t)
    else:
        o = Vector((0, axis_y, 0))
    d = Vector((co.x - o.x, co.y - o.y, 0))
    return Vector((o.x, o.y, z)), d.normalized() if d.length > 1e-5 else Vector((0, 1, 0))


def wraps(bvh, co, z, leg=False, reach=0.3):
    o, d = ring(co, z, leg)
    return bvh.ray_cast(o, d, reach)[0] is not None


def add_bits(o, over, margin, zlo, leg=False):
    """o ning ustidagi kiyim yopgan vertekslariga `_hide` bitlari (ustki kiyim chetidan margin m ichkarida)"""
    h = np.zeros(len(o.data.vertices), dtype=np.int64)
    for x, _, it in over:
        b = bvh_of(x)
        for v in o.data.vertices:
            if v.co.z > zlo and wraps(b, v.co, v.co.z, leg) and wraps(b, v.co, v.co.z - margin, leg):
                h[v.index] |= 1 << bits[it["id"]]
    o.data.attributes.new("_hide", "FLOAT", "POINT").data.foreach_set("value", h.astype(np.float32))


def hem_out(o, bottoms, gap=0.014):
    """Ustki kiyim etagining oxirgi 5-8 sm i pastki kiyim sirtidan tashqarida tursin"""
    me = bvh_of(o)
    # siljish azimut bo'yicha bitta (qavatlar bir-biridan o'tib ketmasin: astar va hoshiya birga suriladi)
    N = 48
    need = [0.0] * N
    cand = []
    for v in o.data.vertices:
        if not (0.42 * H["h"] < v.co.z < 0.68 * H["h"]) or abs(v.co.x) > 0.16 * H["h"]:
            continue
        w = 1.0 if not wraps(me, v.co, v.co.z - 0.09) else 0.5 if not wraps(me, v.co, v.co.z - 0.12) else 0
        if not w:
            continue
        og, d = ring(v.co, v.co.z)
        r = (Vector((v.co.x, v.co.y, 0)) - Vector((og.x, og.y, 0))).length
        far = 0
        for b in bottoms:
            for dz in (-0.012, 0, 0.012):
                hit = b.ray_cast(og + Vector((0, 0, dz)) + d * 0.4, -d, 0.4)
                if hit[0] is not None:
                    far = max(far, 0.4 - hit[3])
        t = (math.atan2(d.y, d.x) / (2 * math.pi) % 1) * N
        i = int(t) % N
        if w == 1.0 and far + gap > r:
            need[i] = max(need[i], min(0.035, far + gap - r))
        cand.append((v.index, d, w, t))
    wide = [max(need[(i + k) % N] for k in (-1, 0, 1)) for i in range(N)]
    soft = [sum(wide[(i + k) % N] for k in (-1, 0, 1)) / 3 for i in range(N)]
    for ix, d, w, t in cand:
        i = int(t)
        m = soft[i % N] * (1 - t + i) + soft[(i + 1) % N] * (t - i)
        o.data.vertices[ix].co += d * (m * w)


def waist_out(o, tops, gap=0.005):
    """Yubka beli ichiga solingan ko'ylak sirtidan tashqarida tursin (azimut bo'yicha bitta siljish)"""
    N = 48
    zt = max(v.co.z for v in o.data.vertices)
    need = [0.0] * N
    cand = []
    for v in o.data.vertices:
        w = min(1, max(0, (v.co.z - (zt - 0.13)) / 0.05))
        if w <= 0:
            continue
        og, d = ring(v.co, v.co.z)
        r = (Vector((v.co.x, v.co.y, 0)) - Vector((og.x, og.y, 0))).length
        far = 0
        for b in tops:
            for dz in (-0.012, 0, 0.012):
                hit = b.ray_cast(og + Vector((0, 0, dz)) + d * 0.2, -d, 0.2)
                if hit[0] is not None:
                    far = max(far, 0.2 - hit[3])
        t = (math.atan2(d.y, d.x) / (2 * math.pi) % 1) * N
        if v.co.z > zt - 0.06:
            need[int(t) % N] = max(need[int(t) % N], min(0.03, far + gap - r))
        cand.append((v.index, d, w, t))
    wide = [max(need[(i + k) % N] for k in (-1, 0, 1)) for i in range(N)]
    soft = [sum(wide[(i + k) % N] for k in (-1, 0, 1)) / 3 for i in range(N)]
    for ix, d, w, t in cand:
        i = int(t)
        o.data.vertices[ix].co += d * ((soft[i % N] * (1 - t + i) + soft[(i + 1) % N] * (t - i)) * w)


def tuck_bits(o, skirts):
    """Yubka ichiga solingan ko'ylak: yubka beli chizig'idan pastdagi hamma vertekslar yashiriladi"""
    N = 32
    h = np.zeros(len(o.data.vertices))
    o.data.attributes["_hide"].data.foreach_get("value", h)
    h = h.astype(np.int64)
    ang = lambda c: int((math.atan2(c.y - axis_y, c.x) / (2 * math.pi) % 1) * N) % N
    for x, _, it in skirts:
        top = [-9.0] * N
        for v in x.data.vertices:
            k = ang(v.co)
            top[k] = max(top[k], v.co.z)
        for v in o.data.vertices:
            k = ang(v.co)
            line = min(top[(k + j) % N] for j in (-1, 0, 1))
            if abs(v.co.x) < 0.125 * H["h"] and v.co.z < line - 0.004:
                h[v.index] |= 1 << bits[it["id"]]
            else:
                h[v.index] &= ~(1 << bits[it["id"]])
    o.data.attributes["_hide"].data.foreach_set("value", h.astype(np.float32))


uppers = slot("top", "outer")
for o, _, it in uppers:
    hem_out(o, [bvh_of(x[0]) for x in slot("bottom") if it["slot"] == "outer" or "yubka" not in x[2]["id"]])
skirts = [x for x in slot("bottom") if "yubka" in x[2]["id"]]
for o, _, it in skirts:
    waist_out(o, [bvh_of(x[0]) for x in slot("top")])
for o, _, it in slot("bottom"):
    # shim ustidan ko'ylak tushadi; yubkaga esa ko'ylak ichiga solinadi (yubkani faqat kurtka/palto yopadi)
    add_bits(o, slot("outer") if "yubka" in it["id"] else uppers, 0.03, 0.4 * H["h"])
if skirts:
    for o, _, it in slot("top"):
        add_bits(o, skirts, -0.012, 0.4 * H["h"])
        tuck_bits(o, skirts)
for o, _, it in slot("shoes"):
    add_bits(o, [x for x in slot("bottom") if "yubka" not in x[2]["id"]], 0.012, 0.045 * H["h"], leg=True)

# ------------------------------------------------------------------ tana: yopilgan joylar (bitlar)
n = len(body.data.vertices)
hide = np.zeros(n, dtype=np.int64)
gi = {g.name: g.index for g in body.vertex_groups}


def group_verts(name):
    k = gi.get(name)
    return [v.index for v in body.data.vertices if any(g.group == k and g.weight > 0 for g in v.groups)] if k is not None else []


def covered(o, maxd=0.05):
    """Tana vertekslaridan normal bo'ylab nur: kiyim yopganlari (chetidan 1 halqa qoldiriladi)"""
    bvh = bvh_of(o)
    bv = set(group_verts("body"))
    nb = {}
    for e in body.data.edges:
        a, b = e.vertices
        nb.setdefault(a, []).append(b)
        nb.setdefault(b, []).append(a)
    c = set()
    for i in bv:
        v = body.data.vertices[i]
        if bvh.ray_cast(v.co - v.normal * 0.004, v.normal, maxd)[0] is not None:
            c.add(i)
    return [i for i in c if all(j in c for j in nb.get(i, ()) if j in bv)]


info_hide = {}
for iid, (o, dele, it) in items.items():
    if iid not in bits:
        continue
    vs = group_verts(dele)
    if it.get("keep") and it["slot"] in ("outer", "top"):
        vs = [i for i in vs if body.data.vertices[i].co.z > 0.5 * H["h"]]
    if it.get("keep") and it["slot"] == "bottom":
        vs = [i for i in vs if body.data.vertices[i].co.z < 0.6 * H["h"]]
    vs = set(vs) | set(covered(o, 0.12 if "yubka" in iid or it["slot"] == "dress" else 0.05))
    for i in vs:
        hide[i] |= 1 << bits[iid]
    info_hide[iid] = len(vs)

# Har qanday kiyimda yopiq joy (tors, chanoq) modeldan butunlay olib tashlanadi: u hech qachon ko'rinmaydi
up = [bits[x[2]["id"]] for x in slot("top", "outer", "dress")]
lo = [bits[x[2]["id"]] for x in slot("bottom", "dress")]
always = np.array([all(h >> b & 1 for b in up) or all(h >> b & 1 for b in lo) for h in hide])

# morflarni bitta-bitta shape key'ga yig'amiz
base = np.empty(n * 3)
body.data.shape_keys.key_blocks[0].data.foreach_get("co", base)
shapes = {}
for m in MORPHS:
    acc = base.copy()
    for nme, w in face[m]:
        a = np.empty(n * 3)
        body.data.shape_keys.key_blocks[nme].data.foreach_get("co", a)
        acc += (a - base) * w
    shapes[m] = acc
body.shape_key_clear()
body.data.vertices.foreach_set("co", base)
body.shape_key_add(name="Basis")
for m, c in shapes.items():
    body.shape_key_add(name=m).data.foreach_set("co", c)

# biriktirish nuqtalari (yordamchi "joint" vertekslaridan) — o'yin o'qlarida: x o'ng, y tepa, z old
def pt(co):
    return [round(co.x, 4), round(co.z, 4), round(-co.y, 4)]


def center(group):
    vs = group_verts(group)
    return sum((body.data.vertices[i].co for i in vs), Vector()) / len(vs)


bodyv = set(group_verts("body"))
headtop = max((body.data.vertices[i].co for i in bodyv), key=lambda c: c.z)
le, re_ = center("joint-l-eye"), center("joint-r-eye")
eye = (le + re_) / 2
front = lambda z0, z1, xm: min((body.data.vertices[i].co for i in bodyv if z0 < body.data.vertices[i].co.z < z1 and abs(body.data.vertices[i].co.x) < xm), key=lambda c: c.y)
nose = front(eye.z - 0.07, eye.z, 0.01)
side = lambda s: max((body.data.vertices[i].co for i in bodyv if abs(body.data.vertices[i].co.z - eye.z) < 0.012 and s * body.data.vertices[i].co.x > 0 and body.data.vertices[i].co.y > eye.y + 0.05), key=lambda c: s * c.x)
mouth = center("joint-mouth") if "joint-mouth" in gi else nose
bone = lambda b: rig.matrix_world @ rig.data.bones["mixamorig:" + b].head_local
info = {
    "height": round(headtop.z, 4),
    "headTop": pt(headtop), "eyeL": pt(le), "eyeR": pt(re_), "nose": pt(nose), "mouth": pt(front(nose.z - 0.045, nose.z - 0.02, 0.01)),
    "earL": pt(side(1)), "earR": pt(side(-1)), "wristL": pt(bone("LeftHand")), "wristR": pt(bone("RightHand")),
    "head": pt(bone("Head")), "bits": bits, "hidden": info_hide,
}

# yordamchi geometriyani olib tashlash
bm = bmesh.new()
bm.from_mesh(body.data)
bm.verts.ensure_lookup_table()
lay = bm.verts.layers.float.new("_hide")
for i, v in enumerate(bm.verts):
    v[lay] = float(hide[i])
bmesh.ops.delete(bm, geom=[v for i, v in enumerate(bm.verts) if i not in bodyv], context="VERTS")
bodyids = [i for i in range(n) if i in bodyv]
bm.verts.ensure_lookup_table()
al = [always[i] for i in bodyids]
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(al[v.index] for v in f.verts)], context="FACES")
bm.to_mesh(body.data)
bm.free()


def skin_texture(o, src, dst):
    """Teri teksturasi: faqat qolgan yuzlar maydoni saqlanadi, qolgani tekis teri rangi. Qaytaradi: o'rtacha (chiziqli) rang"""
    im = bpy.data.images.load(src)
    w, h = im.size
    px = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    mask = np.zeros((h, w), dtype=bool)
    uv = o.data.uv_layers.active.data
    for p in o.data.polygons:
        c = np.array([uv[i].uv for i in p.loop_indices]) * [w, h]
        for k in range(1, len(c) - 1):
            a, b, d = c[0], c[k], c[k + 1]
            x0, y0 = np.maximum(np.floor(np.min([a, b, d], 0)).astype(int) - 3, 0)
            x1, y1 = np.minimum(np.ceil(np.max([a, b, d], 0)).astype(int) + 4, [w, h])
            if x1 <= x0 or y1 <= y0:
                continue
            X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            s = lambda p, q: (q[0] - p[0]) * (Y - p[1]) - (q[1] - p[1]) * (X - p[0])
            L = lambda p, q: 3 * np.hypot(*(q - p))  # 3 px zaxira
            e = [s(a, b), s(b, d), s(d, a)]
            sg = np.sign((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) or 1
            mask[y0:y1, x0:x1] |= (e[0] * sg > -L(a, b)) & (e[1] * sg > -L(b, d)) & (e[2] * sg > -L(d, a))
    rgb = px[..., :3]
    lum = rgb.mean(-1)
    skin = mask & (lum > np.percentile(lum[mask], 35))
    mean = rgb[skin].mean(0)
    rgb[~mask] = mean
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = dst
    im.file_format = "PNG"
    im.save()
    lin = np.where(mean <= 0.04045, mean / 12.92, ((mean + 0.055) / 1.055) ** 2.4)
    return [round(float(x), 4) for x in lin]


skin_png = os.path.join(OUT, "teri.png")
info["skinMean"] = skin_texture(body, os.path.join(PACKS, "makehuman_system_assets_cc0/skins", H["skin"]), skin_png)
material(body, skin_png, name="Teri")
body.name = body.data.name = "Tana"


# ------------------------------------------------------------------ soqol: yuz sirtidan qatlamlar (mo'yna usuli)
def beards():
    """Yuzning o'z vertekslari normal bo'ylab ko'tariladi: soqol yuzga aniq yotadi va morflar bilan yuradi.
    `_dens` — zichlik, `_layer` — qatlam balandligi (0..1); tolalarni o'yin shovqin teksturasi bilan kesadi."""
    M, N = Vector((0, -info["mouth"][2], info["mouth"][1])), Vector((0, -info["nose"][2], info["nose"][1]))
    ear = Vector((info["earL"][0], -info["earL"][2], info["earL"][1]))
    st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
    self_bvh = bvh_of(body)
    # og'iz ichi: oldinga qaragan nur yuzning o'ziga uriladi
    inner = lambda c: abs(c.x) < 0.04 and abs(c.z - M.z) < 0.03 and c.y > M.y + 0.004 and self_bvh.ray_cast(c + Vector((0, -0.0015, 0)), Vector((0, -1, 0)), 0.06)[0] is not None
    lips = lambda c: st(0.8, 1.15, ((c.x / 0.0275) ** 2 + ((c.z - M.z + 0.002) / (0.0095 if c.z > M.z else 0.0125)) ** 2) ** 0.5)

    def must(c):
        return lips(c) * st(M.z + 0.002, M.z + 0.007, c.z) * (1 - st(N.z - 0.013, N.z - 0.007, c.z)) * (1 - st(0.026, 0.036, abs(c.x))) * (c.y < M.y + 0.03)

    def goat(c):
        return lips(c) * (1 - st(M.z - 0.012, M.z - 0.006, c.z)) * (1 - st(0.024, 0.035, abs(c.x))) * max(st(-0.026, -0.018, M.z - 0.046 - c.z + 0.0), 1 - st(0.006, 0.014, abs(c.x))) * st(M.z - 0.066, M.z - 0.054, c.z) * (c.y < M.y + 0.045)

    def ring_(c):  # mo'ylov va iyakni lab chetidan ulaydi
        return lips(c) * (1 - st(0.032, 0.040, abs(c.x))) * st(0.020, 0.026, abs(c.x)) * (-0.040 < c.z - M.z < 0.012) * (c.y < M.y + 0.035)

    def full(c):
        t = min(1, max(0, (c.y - M.y) / (ear.y - M.y)))  # 0 lab oldi .. 1 quloq
        top = M.z + 0.002 + (ear.z - M.z - 0.004) * t ** 1.6
        low = M.z - 0.062 + 0.030 * t
        side = 1 - st(ear.y - 0.034, ear.y - 0.020, c.y)
        return lips(c) * (1 - st(top - 0.004, top + 0.006, c.z)) * st(low, low + 0.014, c.z) * side

    kinds = {
        "soqol_qirtish": (lambda c: max(full(c), must(c), ring_(c)), 1, 0.0006),
        "soqol_moylov": (must, 5, 0.0045),
        "soqol_echki": (goat, 5, 0.008),
        "soqol_toliq": (lambda c: max(full(c), must(c), ring_(c)), 4, 0.006),
        "soqol_kalta": (lambda c: max(goat(c), must(c), ring_(c)), 5, 0.006),
    }
    kb = body.data.shape_keys.key_blocks
    ks = {k.name: coords_k(k) for k in kb}
    for iid, (fn, nl, length) in kinds.items():
        dens = [0 if inner(v.co) else fn(v.co) for v in body.data.vertices]
        faces = [tuple(p.vertices) for p in body.data.polygons if max(dens[i] for i in p.vertices) > 0.02]
        used = sorted({i for f in faces for i in f})
        ix = {i: k for k, i in enumerate(used)}
        off = {}
        for i in used:
            v = body.data.vertices[i]
            d = v.normal.copy()
            d.z -= 0.55  # tola pastga yotadi
            off[i] = (v.normal * 0.0004, d.normalized())
        co, fs, dn, ly, uv = [], [], [], [], []
        for L in range(nl):
            t = (L + 1) / nl
            for i in used:
                v = body.data.vertices[i]
                co.append(v.co + off[i][0] + off[i][1] * (length * t * (0.35 + 0.65 * dens[i])))
                dn.append(dens[i])
                ly.append(L / nl)
                uv.append((np.arctan2(v.co.x, -(v.co.y - 0.0)) * 0.09 * 22, v.co.z * 22))
            fs += [tuple(ix[i] + L * len(used) for i in f) for f in faces]
        me = bpy.data.meshes.new(iid)
        me.from_pydata(co, [], fs)
        o = bpy.data.objects.new(iid, me)
        bpy.context.scene.collection.objects.link(o)
        ul = me.uv_layers.new(name="UVMap")
        for lp in me.loops:
            ul.data[lp.index].uv = uv[lp.vertex_index]
        me.attributes.new("_dens", "FLOAT", "POINT").data.foreach_set("value", dn)
        me.attributes.new("_layer", "FLOAT", "POINT").data.foreach_set("value", ly)
        me.shade_smooth()
        names = {g.index: g.name for g in body.vertex_groups if g.name in {b.name for b in rig.data.bones}}
        for nme in set(names.values()):
            o.vertex_groups.new(name=nme)
        for i in used:
            for g in body.data.vertices[i].groups:
                if g.group in names and g.weight > 0:
                    o.vertex_groups[names[g.group]].add([ix[i] + L * len(used) for L in range(nl)], g.weight, "REPLACE")
        o.shape_key_add(name="Basis")
        for m in MORPHS:
            dlt = ks[m] - ks["Basis"]
            k = o.shape_key_add(name=m)
            for j in range(len(co)):
                k.data[j].co = co[j] + Vector(dlt[used[j % len(used)]])
        o.modifiers.new("Armature", "ARMATURE").object = rig
        material(o, None, name=iid)
        items[iid] = (o, "", {"id": iid, "slot": "beard"})


if G == "m":
    beards()


# ------------------------------------------------------------------ do'ppi va ro'mol: bosh shakli o'lchab yasaladi
def headwear():
    b = bvh_of(body)
    M = Vector((0, -info["mouth"][2], info["mouth"][1]))
    eyez, top = info["eyeL"][1], info["height"]
    cy = -info["earL"][2] + 0.004  # bosh o'qi (oldinga -Y)
    TAU = 2 * np.pi
    dirv = lambda f: Vector((np.sin(f), -np.cos(f), 0))  # f=0 old tomon

    def rad(f, z, R=0.35):
        """o'qdan f tomonga sirtgacha radius (tashqaridan ichkariga nur)"""
        d = dirv(f)
        h = b.ray_cast(Vector((0, cy, z)) + d * R, -d, R)
        return R - h[3] if h[0] is not None else 0.0

    bone_names = {x.name for x in rig.data.bones}
    gname = {g.index: g.name for g in body.vertex_groups if g.name in bone_names}
    kd = kdtree.KDTree(len(body.data.vertices))
    for v in body.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()

    def make(iid, co, faces, uv, headonly):
        me = bpy.data.meshes.new(iid)
        me.from_pydata([tuple(c) for c in co], [], faces)
        o = bpy.data.objects.new(iid, me)
        bpy.context.scene.collection.objects.link(o)
        ul = me.uv_layers.new(name="UVMap")
        for lp in me.loops:
            ul.data[lp.index].uv = uv[lp.vertex_index]
        me.shade_smooth()
        for i, c in enumerate(co):
            ws = {"mixamorig:Head": 1.0}
            if not headonly and c.z < M.z - 0.01:
                ws = {}
                for _, j, d in kd.find_n(c, 6):
                    for g in body.data.vertices[j].groups:
                        if g.group in gname:
                            ws[gname[g.group]] = ws.get(gname[g.group], 0) + g.weight / (d + 0.004)
                t = sum(ws.values())
                k = min(1, (M.z - 0.01 - c.z) / 0.05)
                ws = {n: w / t * k for n, w in ws.items()}
                ws["mixamorig:Head"] = ws.get("mixamorig:Head", 0) + 1 - k
            for n, w in ws.items():
                if w > 0.01:
                    (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)).add([i], w, "REPLACE")
        o.modifiers.new("Armature", "ARMATURE").object = rig
        material(o, None, name=iid)
        items[iid] = (o, "", {"id": iid, "slot": "headwear"})

    # ---- do'ppi: past, to'rt qirrali; oldi biroz baland
    N = 48
    base_y = top - 0.060
    tilt = 0.10
    co, uv, faces = [], [], []
    sq = lambda f, k: 1 + k * (abs(np.cos(2 * (f - np.pi / 4))) ** 1.5 - 0.35)  # burchaklar diagonalda
    rows = [(-0.004, 0.0085, 0.00, 0.0), (0.0, 0.0105, 0.00, 0.0), (0.018, 0.0105, 0.02, 0.35), (0.038, 0.006, 0.05, 0.75), (0.052, 0.0, 0.07, 1.0)]
    R0 = [max(rad(TAU * i / N, base_y + dz + tilt * -0.09 * -np.cos(TAU * i / N)) for dz in (0, 0.012)) for i in range(N)]
    R0 = [sum(R0[(i + d) % N] for d in (-2, -1, 0, 1, 2)) / 5 for i in range(N)]
    zoff = lambda f, r: tilt * r * np.cos(f)
    for dz, dr, k, v in rows:
        for i in range(N + 1):
            f = TAU * i / N
            r = (R0[i % N] + dr) * sq(f, k)
            co.append(Vector((0, cy, base_y + dz + zoff(f, r))) + dirv(f) * r)
            uv.append((i / N, 0.5 + 0.5 * v))
    nr = len(rows)
    for r0 in range(nr - 1):
        for i in range(N):
            p_ = r0 * (N + 1) + i
            faces.append((p_, p_ + 1, p_ + N + 2, p_ + N + 1))
    # tepasi: alohida UV (pastki chap chorak), o'rtasi biroz ko'tarilgan
    start = len(co)
    for t in (1.0, 0.66, 0.33):
        for i in range(N):
            f = TAU * i / N
            r = (R0[i] + rows[-1][1]) * sq(f, 0.07 * t) * t
            c = Vector((0, cy, base_y + 0.052 + 0.012 * (1 - t * t) + 0.004 * abs(np.cos(2 * (f - np.pi / 4))) * t + zoff(f, r))) + dirv(f) * r
            co.append(c)
            uv.append((0.25 + 0.24 * t * np.sin(f), 0.25 - 0.24 * t * np.cos(f)))
    co.append(Vector((0, cy, base_y + 0.0645)))
    uv.append((0.25, 0.25))
    for k in range(2):
        for i in range(N):
            a_, b_ = start + k * N + i, start + k * N + (i + 1) % N
            faces.append((a_, b_, b_ + N, a_ + N))
    for i in range(N):
        faces.append((start + 2 * N + i, start + 2 * N + (i + 1) % N, len(co) - 1))
    make("doppi", co, faces, uv, True)
    info["cap"] = [round(base_y + 0.006, 4), tilt, round(-cy, 4)]  # soch shu tekislikdan yuqorida chizilmaydi: y > c0 + c1*(z-c2)

    # ---- ro'mol (durra): peshona, soch va quloq ustidan o'tib, ensada tugiladi
    st = lambda a, b_, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b_ - a))))
    C, nz = 64, 22
    fore, side, nape = eyez + 0.044, eyez - 0.046, M.z + 0.004

    def edge(f):
        a_ = abs((f + np.pi) % TAU - np.pi)
        return fore + (side - fore) * st(0.45, 1.75, a_) + (nape - side) * st(1.9, 3.0, a_)

    E_ = [edge(TAU * i / C) for i in range(C)]
    Z = [[top - 0.0005 - (top - 0.0005 - E_[i]) * (1 - np.cos(t * np.pi / 2)) for i in range(C)] for t in np.linspace(0.14, 1, nz)]
    G0 = np.array([[rad(TAU * i / C, Z[k][i]) for i in range(C)] for k in range(nz)])
    mx = np.maximum.reduce([np.roll(G0, d, 1) for d in (-2, -1, 0, 1, 2)])
    for _ in range(6):
        P = np.pad(mx, ((1, 1), (0, 0)), mode="edge")
        mx = np.maximum(G0, (mx * 2 + P[:-2] + P[2:] + np.roll(mx, 1, 1) + np.roll(mx, -1, 1)) / 6)
    co, uv, faces = [], [], []
    for k in range(nz + 1):  # oxirgi qator — ichkariga qaytgan chet (qalinlik)
        kk = min(k, nz - 1)
        t = kk / (nz - 1)
        for i in range(C + 1):
            f = TAU * i / C
            back = max(0, -np.cos(f)) ** 2
            fold = 0.0022 * np.sin(kk * 1.35 + 1.5 * np.cos(f)) * (0.25 + 0.75 * back) * t  # ensaga yig'ilgan burmalar
            r = mx[kk][i % C] + (0.0085 + 0.010 * back * (1 - t * 0.6) + fold if k < nz else -0.001)
            co.append(Vector((0, cy, Z[kk][i % C] - (0.001 if k == nz else 0))) + dirv(f) * max(0.004, r))
            uv.append((i / C * 4, t * 1.5))
    for k in range(nz):
        for i in range(C):
            p_ = k * (C + 1) + i
            faces.append((p_ + C + 1, p_ + C + 2, p_ + 1, p_))
    apex = len(co)
    co.append(Vector((0, cy, b.ray_cast(Vector((0, cy, top + 0.2)), Vector((0, 0, -1)))[0].z + 0.0075)))
    uv.append((2, -0.1))
    faces += [(i, i + 1, apex) for i in range(C)]
    # tugun va ikki uchi
    kz = nape + 0.012
    ky = cy + rad(np.pi, kz) + 0.016
    base_i = len(co)
    for a_ in range(7):
        for c_ in range(11):
            th, ph = np.pi * a_ / 6, TAU * c_ / 10
            co.append(Vector((0.024 * np.sin(th) * np.cos(ph), ky + 0.014 * np.sin(th) * np.sin(ph), kz + 0.017 * np.cos(th))))
            uv.append((c_ / 10 * 0.5, a_ / 6 * 0.3))
    for a_ in range(6):
        for c_ in range(10):
            p_ = base_i + a_ * 11 + c_
            faces.append((p_, p_ + 11, p_ + 12, p_ + 1))
    for sg in (-1, 1):
        base_i = len(co)
        for a_ in range(8):
            t = a_ / 7
            w = 0.010 + 0.030 * t * (1 - 0.35 * t)
            z = kz - 0.004 - 0.125 * t
            y = max(ky + 0.004, cy + rad(np.pi, z) + 0.012)
            for c_ in range(5):
                q = c_ / 4 - 0.5
                co.append(Vector((sg * (0.008 + 0.026 * t) + q * 2 * w * 0.8, y + 0.006 * np.cos(q * 9), z - abs(q) * 0.02 * t)))
                uv.append((q * 0.5 + sg, t * 0.9))
        for a_ in range(7):
            for c_ in range(4):
                p_ = base_i + a_ * 5 + c_
                faces.append((p_, p_ + 5, p_ + 6, p_ + 1))
    make("romol", co, faces, uv, True)


headwear()
for mod in list(body.modifiers):
    if mod.type != "ARMATURE":
        body.modifiers.remove(mod)
# faqat suyak guruhlari qoladi
bonenames = {b.name for b in rig.data.bones}
for o in [body, eyes, lash, brow, teeth] + [x[0] for x in items.values()]:
    for g in list(o.vertex_groups):
        if g.name not in bonenames:
            o.vertex_groups.remove(g)
    o.parent = rig


def export(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs + [rig]:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", use_selection=True, export_apply=False,
                              export_animations=False, export_morph=True, export_morph_normal=True, export_attributes=True,
                              export_influence_nb=4, export_yup=True, export_skins=True, export_def_bones=False, export_image_format="AUTO")


info["slots"] = {k: v[2]["slot"] for k, v in items.items()}
info["tris"] = {o.name: tris(o) for o in (body, eyes, lash, brow, teeth)}
for iid, (o, _, it) in items.items():
    info["tris"][iid] = [src_tris.get(iid, tris(o)), tris(o)]
if not ONLY:
    export([body, eyes, lash, brow, teeth], "base")
for iid, (o, _, it) in items.items():
    if not ONLY or iid in ONLY:
        export([o], iid)
json.dump(info, open(os.path.join(OUT, "info.json"), "w"), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "sahna.blend"))
print("ODAM", json.dumps(info))
