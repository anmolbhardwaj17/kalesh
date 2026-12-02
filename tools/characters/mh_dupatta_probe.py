# P2-715 probe of a dressed dupatta (wardrobe.json o9f) without the game:
#   blender -b -P tools/characters/mh_dupatta_probe.py -- <dressed.fbx> [<more.fbx> ...]
# For each dressed file (game/characters/mh_src/<body>__o9f.fbx, written by mh_dress.mjs) it prints one line
#   MH_DUPATTA_PROBE {"file", "dupatta": n, "inside": {pose: n}, "worstMm": {pose: mm}}
# inside: the dupatta (over slot) vertices more than INSIDE_M behind the outside of the kameez or the skin (the chest,
# the shoulders, the arms) under them: the signed distance to the nearest outward face (a face whose normal points
# away from the body's axis 15 cm under it, so a hem band or the kameez's lining never counts as its outside), at rest,
# in a stride (one thigh STRIDE_DEG forward, the other back, the back knee bent) and in a turn (the chest twisted
# TURN_DEG and the arms swung ARM_DEG, one forward and one back). worstMm: the deepest dupatta vertex (mm, positive
# inside).
import bpy, sys, json, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

INSIDE_M = 0.003
STRIDE_DEG = 28.0
KNEE_DEG = 25.0
TURN_DEG = 20.0
ARM_DEG = 30.0
SLOT_SCALE = 16.0
SKIN, TOP, OVER = 0, 1, 4


def slots(me):
    a = me.color_attributes.get('slot')
    if a.domain == 'POINT':
        return [int(round(d.color[0] * SLOT_SCALE)) for d in a.data]
    out = [-1] * len(me.vertices)
    for lp in me.loops:
        if out[lp.vertex_index] < 0:
            out[lp.vertex_index] = int(round(a.data[lp.index].color[0] * SLOT_SCALE))
    return out


def pose(rig, name):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = (0.0, 0.0, 0.0)
    pb = rig.pose.bones
    if name == 'stride':
        pb['thigh_l'].rotation_euler = (math.radians(STRIDE_DEG), 0.0, 0.0)
        pb['thigh_r'].rotation_euler = (math.radians(-STRIDE_DEG), 0.0, 0.0)
        pb['calf_r'].rotation_euler = (math.radians(KNEE_DEG), 0.0, 0.0)
    if name == 'turn':
        pb['spine_02'].rotation_euler = (0.0, math.radians(TURN_DEG), 0.0)
        pb['upperarm_l'].rotation_euler = (math.radians(ARM_DEG), 0.0, 0.0)
        pb['upperarm_r'].rotation_euler = (math.radians(-ARM_DEG), 0.0, 0.0)
    bpy.context.view_layer.update()


def probe(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    obj = next(o for o in bpy.data.objects if o.type == 'MESH' and o.data.color_attributes.get('slot'))
    sl = slots(obj.data)
    out = {'file': path.split('/')[-1], 'dupatta': sum(1 for s in sl if s == OVER), 'inside': {}, 'worstMm': {}}
    for name in ('rest', 'stride', 'turn'):
        pose(rig, name)
        dg = bpy.context.evaluated_depsgraph_get()
        ev = obj.evaluated_get(dg)
        me = ev.to_mesh()
        pts = [ev.matrix_world @ v.co for v in me.vertices]
        neck = rig.matrix_world @ rig.pose.bones['neck_01'].head
        pelvis = rig.matrix_world @ rig.pose.bones['pelvis'].head
        keep = []
        for p in me.polygons:
            if not all(sl[i] in (SKIN, TOP) for i in p.vertices):
                continue
            c = sum((pts[i] for i in p.vertices), Vector()) / len(p.vertices)
            # the body's axis from the pelvis to the neck, the point 15 cm under the face's height on it
            t = max(0.0, min(1.0, (c.z - 0.15 - pelvis.z) / max(1e-6, neck.z - pelvis.z)))
            a = pelvis.lerp(neck, t)
            a.z = min(a.z, c.z - 0.15)
            n = (ev.matrix_world.to_3x3() @ p.normal).normalized()
            if n.dot((c - a).normalized()) > 0.0:
                keep.append(list(p.vertices))
        tree = BVHTree.FromPolygons(pts, keep)
        n_in = 0
        worst = 0.0
        at = []
        half = min(i for i, s_ in enumerate(sl) if s_ == OVER) + out['dupatta'] // 2
        for i, p in enumerate(pts):
            if sl[i] != OVER:
                continue
            hit = tree.find_nearest(p, 0.05)
            if hit[0] is None:
                continue
            d = (p - hit[0]).dot(hit[1])
            if -d > INSIDE_M:
                n_in += 1
                at.append([round(p.x, 3), round(p.y, 3), round(p.z, 3), i >= half, round(-d * 1000, 1)])
            worst = max(worst, -d)
        ev.to_mesh_clear()
        out['inside'][name] = n_in
        out['worstMm'][name] = round(worst * 1000.0, 1)
        out.setdefault('at', {})[name] = sorted(at, key=lambda a: -a[4])[:8]
    print('MH_DUPATTA_PROBE ' + json.dumps(out), flush=True)


for f in sys.argv[sys.argv.index('--') + 1:]:
    probe(f)
