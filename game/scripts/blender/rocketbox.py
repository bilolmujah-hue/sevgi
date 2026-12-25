# Microsoft Rocketbox avatar (FBX) -> o'yin uchun GLB (teksturasiz; teksturani scripts/rocketbox.mjs qo'shadi).
#   blender --background --python scripts/blender/rocketbox.py -- <rocketbox papkasi> <chiqish papkasi> <Male_Adult_08> <m|f>
import bpy, sys, json, math, os
from mathutils import Matrix, Vector, Quaternion

SRC, OUT, NAME, G = sys.argv[sys.argv.index('--') + 1:][:4]
A = f'{SRC}/Assets'

# ---- Bip01 -> mixamorig: yagona moslash jadvali
BONES = {'Pelvis': 'Hips', 'Spine': 'Spine', 'Spine1': 'Spine1', 'Spine2': 'Spine2', 'Neck': 'Neck', 'Head': 'Head',
         'LEye': 'LeftEye', 'REye': 'RightEye'}
for s, S in (('L', 'Left'), ('R', 'Right')):
    for a, b in (('Clavicle', 'Shoulder'), ('UpperArm', 'Arm'), ('Forearm', 'ForeArm'), ('Hand', 'Hand'),
                 ('Thigh', 'UpLeg'), ('Calf', 'Leg'), ('Foot', 'Foot'), ('Toe0', 'ToeBase')):
        BONES[f'{s} {a}'] = S + b
    for i, f in enumerate(('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')):
        for k, suf in enumerate(('', '1', '2')):
            BONES[f'{s} Finger{i}{suf}'] = f'{S}Hand{f}{k + 1}'
# Biped'da son Spine'ga, o'mrov Neck'ga bog'langan: bel egilsa oyoq ham buriladi. O'yin uchun to'g'rilanadi
REPARENT = {'LeftUpLeg': 'Hips', 'RightUpLeg': 'Hips', 'LeftShoulder': 'Spine2', 'RightShoulder': 'Spine2'}
# o'yindagi 5 ifoda <- ARKit blendshape'lari
FACE = {'blink': {'AK_09_EyeBlinkLeft': 1, 'AK_10_EyeBlinkRight': 1},
        'smile': {'AK_44_MouthSmileLeft': 0.8, 'AK_45_MouthSmileRight': 0.8, 'AK_07_CheekSquintLeft': 0.5, 'AK_08_CheekSquintRight': 0.5},
        'open': {'AK_25_JawOpen': 0.7},
        'brow': {'AK_03_BrowInnerUp': 1, 'AK_04_BrowOuterUpLeft': 0.6, 'AK_05_BrowOuterUpRight': 0.6}}
CLIPS = {'Idle': ('static', 'idle_neutral_01'), 'Walk': ('xy', 'walk_neutral'), 'Run': ('xy', 'run_neutral'), 'Sit': ('static', 'sit_chair_breathe_01')}
P = 'mixamorig:'
short = lambda n: n.replace('Bip01 ', '')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 30
bpy.ops.import_scene.fbx(filepath=f'{A}/Avatars/Adults/{NAME}/Export/{NAME}_facial.fbx')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
me = next(o for o in bpy.data.objects if o.type == 'MESH')
arm.animation_data_clear()
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = arm
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
m = me.data

# ---- vaznlar: yuz suyaklari (ko'zdan tashqari) Head ga qo'shiladi, ifodalarni morflar bajaradi
names = {g.index: BONES.get(short(g.name), 'Head') for g in me.vertex_groups}
w = [{} for _ in m.vertices]
for v in m.vertices:
    for g in v.groups:
        if g.weight > 0:
            w[v.index][names[g.group]] = w[v.index].get(names[g.group], 0) + g.weight
me.vertex_groups.clear()
grp = {n: me.vertex_groups.new(name=P + n) for n in dict.fromkeys(BONES.values())}
for i, d in enumerate(w):
    top = sorted(d.items(), key=lambda x: -x[1])[:4]
    s = sum(x for _, x in top)
    for n, x in top:
        grp[n].add([i], x / s, 'REPLACE')

bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
arm.data.name = arm.name = 'Skelet'
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
for b in list(eb):
    if short(b.name) not in BONES:
        eb.remove(b)
    else:
        b.use_connect = False
        b.name = P + BONES[short(b.name)]
for a, b in REPARENT.items():
    eb[P + a].parent = eb[P + b]
bpy.ops.object.mode_set(mode='OBJECT')

# ---- ko'z soqqasi alohida material (nam yaltirash va qovoq soyasi uchun)
eyes = {i for i, d in enumerate(w) if d.get('LeftEye', 0) + d.get('RightEye', 0) > 0.5}
for i, x in enumerate(('Tana', 'Yuz', 'Soch')):
    m.materials[i].name = x
m.materials.append(bpy.data.materials.new('Koz'))
ne = 0
for p in m.polygons:
    if p.material_index == 1 and all(v in eyes for v in p.vertices):
        p.material_index = 3
        ne += 1

# ---- ifodalar
kb = m.shape_keys.key_blocks
base = [v.co.copy() for v in kb['Basis'].data]
new = {}
for n, mix in FACE.items():
    d = [Vector() for _ in base]
    for k, f in mix.items():
        for i, v in enumerate(kb[k].data):
            d[i] += (v.co - base[i]) * f
    new[n] = d
for k in list(kb)[1:]:
    me.shape_key_remove(k)
for n, d in new.items():
    k = me.shape_key_add(name=n, from_mix=False)
    for i, v in enumerate(k.data):
        v.co = base[i] + d[i]

# ---- harakatlar: suyakning dunyo burilishi aynan ko'chiriladi (bir xil Biped o'qlari)
tb = {b.name[len(P):]: b for b in arm.data.bones}
order = [n for n in (b.name[len(P):] for b in arm.data.bones) if n not in ('LeftEye', 'RightEye')]
rest = {n: tb[n].matrix_local.to_quaternion() for n in tb}
leg = lambda pos: (pos['LeftUpLeg'] - pos['LeftLeg']).length + (pos['LeftLeg'] - pos['LeftFoot']).length
tleg = leg({n: tb[n].head_local for n in tb})
floor = min(tb['LeftToeBase'].head_local.z, tb['RightToeBase'].head_local.z)
info = {'clips': {}}
arm.animation_data_create()
for clip, (kind, f) in CLIPS.items():
    before = set(bpy.data.objects)
    ab = set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=f'{A}/Animations/all_animations_max_motextr_{kind}/{G}_{f}.max.fbx')
    src = next(o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE')
    act = src.animation_data.action
    f0, f1 = (int(round(x)) for x in act.frame_range)
    inv = {BONES[short(b.name)]: b for b in src.pose.bones if short(b.name) in BONES}
    Q, POS = [], []
    for fr in range(f0, f1 + 1):
        bpy.context.scene.frame_set(fr)
        mw = src.matrix_world
        Q.append({n: (mw @ inv[n].matrix).to_quaternion() for n in order})
        POS.append({n: mw @ inv[n].head for n in ('Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase')})
    n = len(Q)
    # oldinga -Y ga qaratish: son chizig'idan
    side = sum(((p['LeftUpLeg'] - p['RightUpLeg']).normalized() for p in POS), Vector())
    yaw = math.atan2(side.y, side.x)
    R = Quaternion((0, 0, 1), -yaw)
    travel = R @ (POS[-1]['Hips'] - POS[0]['Hips'])
    travel.z = 0
    k = tleg / leg(POS[0])
    dur = (n - 1) / 30
    moving = clip in ('Walk', 'Run')
    speed = travel.length * k / dur if moving else 0
    c0 = R @ (sum((p['Hips'] for p in POS), Vector()) / n)
    toe = min(min(p['LeftToeBase'].z, p['RightToeBase'].z) for p in POS)
    action = bpy.data.actions.new(clip)
    arm.animation_data.action = action
    loc, rot = [], {b: [] for b in order}
    hr = arm.data.bones[P + 'Hips']
    for i in range(n):
        for b in order:
            q = R @ Q[i][b]
            par = tb[b].parent
            pn = par.name[len(P):] if par else None
            pq = R @ Q[i][pn] if pn else Quaternion()
            rp = rest[pn] if pn else Quaternion()
            basis = (rp.inverted() @ rest[b]).inverted() @ (pq.inverted() @ q)
            if rot[b] and rot[b][-1].dot(basis) < 0:
                basis.negate()
            rot[b].append(basis)
        p = R @ POS[i]['Hips']
        if moving:
            p -= travel * (i / (n - 1))
            c = R @ POS[0]['Hips'] + Vector()
            p.x -= c0.x - travel.x / 2
            p.y -= c0.y - travel.y / 2
        else:
            p.x -= c0.x
            p.y -= c0.y
        tgt = Vector((p.x * k, p.y * k + tb['Hips'].head_local.y, (p.z - toe) * k + floor))
        loc.append(rest['Hips'].inverted() @ (tgt - hr.head_local))
    def curve(path, idx, vals, g):
        fc = arm_fc(path, idx, g)
        fc.keyframe_points.add(n)
        fc.keyframe_points.foreach_set('co', [c for i, v in enumerate(vals) for c in (i, v)])
        for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
        fc.update()
    arm_fc = lambda path, idx, g: action.fcurves.new(path, index=idx, action_group=g)
    for b in order:
        for x in range(4):
            curve(f'pose.bones["{P}{b}"].rotation_quaternion', x, [q[x] for q in rot[b]], b)
    for x in range(3):
        curve(f'pose.bones["{P}Hips"].location', x, [v[x] for v in loc], 'Hips')
    tr = arm.animation_data.nla_tracks.new()
    tr.name = clip
    tr.strips.new(clip, 0, action).name = clip
    arm.animation_data.action = None
    info['clips'][clip] = {'speed': round(speed, 3), 'duration': round(dur, 3), 'hipsY': round(sum((v for v in ((p['Hips'].z - toe) * k + floor for p in POS)), 0) / n, 4)}
    for o in [o for o in bpy.data.objects if o not in before]:
        bpy.data.objects.remove(o)
    for a in [a for a in bpy.data.actions if a not in ab and a is not action]:
        bpy.data.actions.remove(a)
    print('RB klip', clip, info['clips'][clip], 'yaw', round(math.degrees(yaw)), 'k', round(k, 3))
bpy.context.scene.frame_set(0)
for b in arm.pose.bones:
    b.rotation_mode = 'QUATERNION'

# ---- o'lchov nuqtalari (glTF fazosi: x, y yuqoriga, z oldinga)
gl = lambda v: [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]
from mathutils.bvhtree import BVHTree
bvh = BVHTree.FromPolygons(base, [tuple(p.vertices) for p in m.polygons if p.material_index == 1])
eye = (tb['LeftEye'].head_local + tb['RightEye'].head_local) / 2
def surf(z, deg):
    c = Vector((0, eye.y + 0.06, z))
    d = Vector((math.sin(math.radians(deg)), -math.cos(math.radians(deg)), 0))
    return bvh.ray_cast(c + d * 0.4, -d)[0]
# lab chizig'i: "open" morfi eng ko'p ajratgan joy (yuqori lab qimirlamaydi, pastki lab tushadi)
cand = [i for i, d in enumerate(new['open']) if abs(base[i].x) < 0.004 and base[i].z < eye.z - 0.04 and base[i].y < eye.y and d.length > 0.004]
mz = max(base[i].z for i in cand) if cand else eye.z - 0.075
info.update(name=NAME, modelHeight=round(max(v.z for v in base), 4), floor=round(min(v.z for v in base), 4),
            points={'mouth': gl(surf(mz, 0)), 'cheekL': gl(surf(mz + 0.022, 48)), 'cheekR': gl(surf(mz + 0.022, -48)),
                    'eyeL': gl(tb['LeftEye'].head_local), 'eyeR': gl(tb['RightEye'].head_local), 'hips': gl(tb['Hips'].head_local)},
            tris=sum(len(p.vertices) - 2 for p in m.polygons), eyeTris=ne)
os.makedirs(OUT, exist_ok=True)
json.dump(info, open(f'{OUT}/info.json', 'w'))
for mt in m.materials:
    mt.use_nodes = False
if os.environ.get('XOM'):
    bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/xom.blend')  # yigit.py davom ettiradi
bpy.ops.export_scene.gltf(filepath=f'{OUT}/raw.glb', export_format='GLB', export_animation_mode='NLA_TRACKS', export_morph=True,
                          export_morph_normal=True, export_tangents=False, export_materials='EXPORT', export_image_format='NONE',
                          export_optimize_animation_size=True, export_def_bones=False, export_yup=True)
print('RB tayyor', json.dumps(info))
