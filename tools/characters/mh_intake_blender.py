# MakeHuman body intake, the Blender half (P2-700). Run by tools/characters/mh_intake.mjs, never by hand:
#   blender -b --factory-startup -P tools/characters/mh_intake_blender.py -- <out.json> <a.fbx> [<b.fbx> ...]
#   blender -b --factory-startup -P tools/characters/mh_intake_blender.py -- --break <kind> <in.fbx> <out.fbx>
# Read mode imports each FBX into an empty scene and writes what it holds as JSON facts (one row per file): the FBX
# global settings (up axis, unit scale), the effective metres factor of the mesh model, the armature's bones in file
# order with their parents and rest heads and tails, the mesh's vertex, polygon and triangle counts, its shape key
# names, its bounding box and a sha256 of the polygon index lists (the topology hash). Every position is given in the
# game's frame: Y up, metres (Blender's import is Z up, so (x, y, z) -> (x, z, -y)).
# Break mode (the unit tests only) writes a broken copy of one body with the same export settings as the delivery:
# rename_bone (pelvis -> pelvis_x), drop_vertex (deletes one vertex), height (scales the body by +5 cm of height).
import hashlib
import json
import struct
import sys

import bpy
from io_scene_fbx import parse_fbx


def gs_props(root):
    out = {}
    for c in root.elems:
        if c.id != b'GlobalSettings':
            continue
        for p in c.elems:
            if p.id != b'Properties70':
                continue
            for q in p.elems:
                if len(q.props) > 4:
                    v = q.props[4]
                    out[q.props[0].decode('utf8', 'replace')] = v.decode('utf8', 'replace') if isinstance(v, bytes) else v
    return out


def mesh_model_scale(root):
    # Lcl Scaling of the first Model of type Mesh (the body); 1.0 when the file writes none
    for c in root.elems:
        if c.id != b'Objects':
            continue
        for o in c.elems:
            if o.id == b'Model' and len(o.props) > 2 and o.props[2] == b'Mesh':
                for g in o.elems:
                    if g.id == b'Properties70':
                        for q in g.elems:
                            if q.props[0] == b'Lcl Scaling':
                                return [float(x) for x in q.props[4:7]]
                return [1.0, 1.0, 1.0]
    return None


def yup(v):
    return [round(v[0], 6), round(v[2], 6), round(-v[1], 6)]


def read(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    root, version = parse_fbx.parse(path)
    gs = gs_props(root)
    scale = mesh_model_scale(root)
    row = {'path': path, 'fbxVersion': version, 'global': {k: gs.get(k) for k in ('UpAxis', 'UpAxisSign', 'FrontAxis', 'FrontAxisSign', 'CoordAxis', 'CoordAxisSign', 'UnitScaleFactor')}}
    row['meshModelScale'] = scale
    arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    row['armatures'] = len(arms)
    row['meshes'] = len(meshes)
    if arms:
        a = arms[0]
        mw = a.matrix_world
        row['bones'] = [{'name': b.name, 'parent': b.parent.name if b.parent else None, 'head': yup(mw @ b.head_local), 'tail': yup(mw @ b.tail_local)} for b in a.data.bones]
    if meshes:
        o = meshes[0]
        me = o.data
        me.calc_loop_triangles()
        row['vertices'] = len(me.vertices)
        row['polygons'] = len(me.polygons)
        row['triangles'] = len(me.loop_triangles)
        keys = me.shape_keys.key_blocks if me.shape_keys else []
        ref = me.shape_keys.reference_key.name if me.shape_keys else None
        row['shapeKeys'] = [k.name for k in keys if k.name != ref]
        row['vertexGroups'] = len(o.vertex_groups)
        mw = o.matrix_world
        lo = [1e9, 1e9, 1e9]
        hi = [-1e9, -1e9, -1e9]
        for v in me.vertices:
            w = yup(mw @ v.co)
            for i in range(3):
                lo[i] = min(lo[i], w[i])
                hi[i] = max(hi[i], w[i])
        row['bbox'] = {'min': lo, 'max': hi}
        h = hashlib.sha256()
        for p in me.polygons:
            h.update(struct.pack('<%di' % (len(p.vertices) + 1), *p.vertices, -1))
        row['topologyHash'] = h.hexdigest()
    return row


def export(out):
    # the delivery's settings (manifest.json fbx_export)
    bpy.ops.export_scene.fbx(filepath=out, use_selection=False, add_leaf_bones=False, bake_space_transform=False, global_scale=1.0,
                             axis_forward='-Z', axis_up='Y', use_mesh_modifiers=True, bake_anim=False)


def brk(kind, src, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=src)
    arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    body = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    if kind == 'rename_bone':
        arm.data.bones['pelvis'].name = 'pelvis_x'
    elif kind == 'drop_vertex':
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(body.data)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[100]], context='VERTS')
        bm.to_mesh(body.data)
        bm.free()
    elif kind == 'height':
        me = body.data
        h = max(v.co.z for v in me.vertices) - min(v.co.z for v in me.vertices)
        f = (h + 0.05) / h
        for v in me.vertices:
            v.co *= f
        if me.shape_keys:
            for k in me.shape_keys.key_blocks:
                for d in k.data:
                    d.co *= f
    else:
        raise SystemExit('unknown break kind ' + kind)
    export(out)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    if argv[0] == '--break':
        brk(argv[1], argv[2], argv[3])
        print('MH_BREAK_DONE')
        return
    out = argv[0]
    rows = []
    for p in argv[1:]:
        try:
            rows.append(read(p))
        except Exception as e:  # a file Blender cannot read is a fail row, not a crash
            rows.append({'path': p, 'error': str(e)})
    with open(out, 'w') as f:
        json.dump(rows, f)
    print('MH_INTAKE_DONE %d' % len(rows))


main()
