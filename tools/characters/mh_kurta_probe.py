# P2-778 probe of a dressed lined kurta (wardrobe.json o8m, o8f) without the game:
#   blender -b -P tools/characters/mh_kurta_probe.py -- <dressed.fbx> [<more.fbx> ...]
# For each dressed file (game/characters/mh_src/<body>__<outfit>.fbx, written by mh_dress.mjs) it prints one line
#   MH_KURTA_PROBE {"file", "zCut", "pokes": {pose: n}, "worst": {pose: mm}, "chest": [mm, mm], "chestAt": [[x, z], ...]}
# pokes: the pyjama and skin vertices in the hip band (12 cm under the hip cut to 10 cm over it) that stand outside the
# kurta's outer surface, or less than POKE_M inside it, on a horizontal ray from the body's axis, at rest and in a
# stride (one thigh STRIDE_DEG forward, the other back; the knee of the back leg bent); a ray that meets no kurta (an
# open slit) is not counted. P2-712's old body showed pale patches at the hip cut beside each slit top in a stride.
# chest: the most the kurta's front stands out past (or sinks under) the mean of a RING_M ring round a point, on a 2 by
# 3 mm grid over each side of the chest, 7 to 12 cm off the middle (mm, negative for a dimple, and where: x off the
# middle, z off the chest line): a nipple's pinch, or the dimple of one clipped too far, both read at 2 m.
import bpy, sys, json, math
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

POKE_M = 0.001
STRIDE_DEG = 28.0
RING_M = 0.008
KNEE_DEG = 25.0
SLOT_SCALE = 16.0
TOP, BOTTOM, SKIN = 1, 2, 0


def slots(me):
    # the FBX round trip brings the slot colour back per corner (bytes): a vertex takes its first corner's
    a = me.color_attributes.get('slot')
    if a.domain == 'POINT':
        return [int(round(d.color[0] * SLOT_SCALE)) for d in a.data]
    out = [-1] * len(me.vertices)
    for lp in me.loops:
        if out[lp.vertex_index] < 0:
            out[lp.vertex_index] = int(round(a.data[lp.index].color[0] * SLOT_SCALE))
    return out


def world_points(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    pts = [ev.matrix_world @ v.co for v in me.vertices]
    polys = [list(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return pts, polys


def pose(rig, stride):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = (0.0, 0.0, 0.0)
    if stride:
        rig.pose.bones['thigh_l'].rotation_euler = (math.radians(STRIDE_DEG), 0.0, 0.0)
        rig.pose.bones['thigh_r'].rotation_euler = (math.radians(-STRIDE_DEG), 0.0, 0.0)
        rig.pose.bones['calf_r'].rotation_euler = (math.radians(KNEE_DEG), 0.0, 0.0)
    bpy.context.view_layer.update()


def probe(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    obj = next(o for o in bpy.data.objects if o.type == 'MESH' and o.data.color_attributes.get('slot'))
    sl = slots(obj.data)
    bones = rig.data.bones
    hl = rig.matrix_world @ bones['thigh_l'].head_local
    hr = rig.matrix_world @ bones['thigh_r'].head_local
    cx, cy = (hl.x + hr.x) / 2, (hl.y + hr.y) / 2
    z_cut = (hl.z + hr.z) / 2 - 0.04
    out = {'file': path.split('/')[-1], 'zCut': round(z_cut, 3), 'pokes': {}, 'worst': {}}
    for name, stride in (('rest', False), ('stride', True)):
        pose(rig, stride)
        pts, polys = world_points(obj)
        top = [p for p in polys if all(sl[i] == TOP for i in p)]
        tree = BVHTree.FromPolygons(pts, top)
        n = 0
        worst = 0.0
        for i, p in enumerate(pts):
            if sl[i] not in (BOTTOM, SKIN) or not (z_cut - 0.12 <= p.z <= z_cut + 0.10):
                continue
            u = Vector((p.x - cx, p.y - cy, 0.0))
            r = u.length
            # the hands hang at the hip in the A pose: only the legs' cloth and skin, never an arm
            if r < 0.03 or r > 0.3:
                continue
            u.normalize()
            hit = tree.ray_cast(Vector((cx, cy, p.z)) + u * 1.0, -u, 1.0)
            if hit[0] is None:
                continue
            rk = (Vector((hit[0].x - cx, hit[0].y - cy, 0.0))).length
            if r > rk - POKE_M:
                n += 1
                worst = max(worst, r - rk)
        out['pokes'][name] = n
        out['worst'][name] = round(worst * 1000.0, 1)
    # the chest at rest (Blender front is -Y): on the grid over each side of the chest, how far the kurta's front stands
    # out past the mean of a RING_M ring round the point; the largest either way is the side's (the pec's lower edge and
    # a bust's underside read 2 to 13 mm here too, so the eye on the shot decides)
    pose(rig, False)
    pts, polys = world_points(obj)
    top = [p for p in polys if all(sl[i] == TOP for i in p)]
    tree = BVHTree.FromPolygons(pts, top)
    z_chest = (rig.matrix_world @ bones['spine_03'].head_local).z + 0.12

    def radial(x, z):
        hit = tree.ray_cast(Vector((x, cy - 1.0, z)), Vector((0.0, 1.0, 0.0)), 2.0)
        return None if hit[0] is None else cy - hit[0].y
    chest = []
    at = []
    for side in (1, -1):
        best, where, sign = -1.0, None, 1.0
        for ix in range(26):
            x = cx + side * (0.07 + ix * 0.002)
            for iz in range(41):
                z = z_chest - 0.06 + iz * 0.003
                r0 = radial(x, z)
                if r0 is None:
                    continue
                ring = [r for r in (radial(x + RING_M * math.cos(k * math.pi / 4), z + RING_M * math.sin(k * math.pi / 4)) for k in range(8)) if r is not None]
                if len(ring) < 6:
                    continue
                # a point stands out, a dimple sinks in: both read at 2 m
                d = r0 - sum(ring) / len(ring)
                if abs(d) > best:
                    best, where, sign = abs(d), (round(x - cx, 3), round(z - z_chest, 3)), (1.0 if d > 0 else -1.0)
        chest.append(round(sign * best * 1000.0, 2))
        at.append(where)
    out['chest'] = chest
    out['chestAt'] = at
    print('MH_KURTA_PROBE ' + json.dumps(out), flush=True)


for f in sys.argv[sys.argv.index('--') + 1:]:
    probe(f)
