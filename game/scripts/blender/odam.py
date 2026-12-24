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
from mathutils import Vector
from mathutils.bvhtree import BVHTree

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
eyes, _, _ = add("eyes/low-poly", "Koz", "Eyes", morphs=False, tex=os.path.join(PACKS, "makehuman_system_assets_cc0/eyes/materials", H["eyes"]))
lash, _, _ = add("eyelashes/" + H["lashes"], "Kiprik", "Eyelashes", morphs=True, alpha=True)
brow, _, _ = add("eyebrows/" + H["brows"], "Qosh", "Eyebrows", morphs=True, alpha=True)
teeth, _, _ = add("teeth/teeth_base", "Tish", "Teeth", morphs=True)

# ------------------------------------------------------------------ kiyim va sochlar
items = {}
bits = {}
for i, it in enumerate([x for x in ITEMS if G in x["g"]]):
    try:
        find(it["src"])
    except IOError as e:
        print("OGOHLANTIRISH", e)
        continue
    o, dele, mc = add(it["src"], it["id"], morphs=it["slot"] == "beard", alpha=it["slot"] in ("hair", "beard") or it.get("alpha", False), tex=it.get("tex") and os.path.join(PACKS, it["tex"]))
    keep = it.get("keep")  # to'plam (kostyum) dan faqat bir qismi: lambda(markaz, o'lcham)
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
            if not keep(min(zs) / H["h"], max(zs) / H["h"], len(comp)):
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
    bits[it["id"]] = i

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


def hem_out(o, bottoms, gap=0.007):
    """Ustki kiyim etagining oxirgi 5 sm i pastki kiyim sirtidan tashqarida tursin"""
    me = bvh_of(o)
    move = {}
    for v in o.data.vertices:
        if not (0.42 * H["h"] < v.co.z < 0.68 * H["h"]) or abs(v.co.x) > 0.16 * H["h"]:
            continue
        w = 1.0 if not wraps(me, v.co, v.co.z - 0.035) else 0.5 if not wraps(me, v.co, v.co.z - 0.055) else 0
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
        if far + gap > r:
            move[v.index] = d * ((far + gap - r) * w)
    for i, m in move.items():
        o.data.vertices[i].co += m


uppers = slot("top", "outer")
for o, _, it in uppers:
    hem_out(o, [bvh_of(x[0]) for x in slot("bottom")])
for o, _, it in slot("bottom"):
    add_bits(o, uppers, 0.03, 0.4 * H["h"])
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
    vs = group_verts(dele)
    if it.get("keep") and it["slot"] in ("outer", "top"):
        vs = [i for i in vs if body.data.vertices[i].co.z > 0.5 * H["h"]]
    if it.get("keep") and it["slot"] == "bottom":
        vs = [i for i in vs if body.data.vertices[i].co.z < 0.6 * H["h"]]
    if it["slot"] not in ("hair", "beard"):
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


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def decimate(o, target):
    t = tris(o)
    if t <= target or o.data.shape_keys or "_hide" in o.data.attributes:
        return
    bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new("dec", "DECIMATE")
    mod.ratio = target / t
    bpy.ops.object.modifier_move_to_index(modifier="dec", index=0)
    bpy.ops.object.modifier_apply(modifier="dec")


def export(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs + [rig]:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", use_selection=True, export_apply=False,
                              export_animations=False, export_morph=True, export_morph_normal=True, export_attributes=True,
                              export_influence_nb=4, export_yup=True, export_skins=True, export_def_bones=False, export_image_format="AUTO")


info["tris"] = {o.name: tris(o) for o in (body, eyes, lash, brow, teeth)}
for iid, (o, _, it) in items.items():
    src = tris(o)
    decimate(o, it.get("tris", 4500))
    info["tris"][iid] = [src, tris(o)]
if not ONLY:
    export([body, eyes, lash, brow, teeth], "base")
for iid, (o, _, it) in items.items():
    if not ONLY or iid in ONLY:
        export([o], iid)
json.dump(info, open(os.path.join(OUT, "info.json"), "w"), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "sahna.blend"))
print("ODAM", json.dumps(info))
