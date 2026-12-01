# MakeHuman dress tool, the Blender half (P2-703). Run by tools/characters/mh_dress.mjs, never by hand:
#   blender -b -P tools/characters/mh_dress_blender.py -- <job.json> <out.json>
# Needs MPFB 2.0.18 as the Blender extension bl_ext.blender_org.mpfb (so no --factory-startup: the user's extensions load).
# The job lists bodies: {name, fbx (the delivered file), settings (manifest.json), outfits: [{id, out (the FBX to
# write), garments: [{id, mhclo, slot}]}]}. Per body: the body is recreated with MPFB the way the manifest's `method`
# names it (HumanService.create_human with the macro settings, then add_builtin_rig 'game_engine') and every vertex of
# the recreation (helpers masked) is compared with the delivered FBX's (world space, vertex by vertex: the largest gap
# in mm). Per outfit: each garment is loaded with HumanService.add_mhclo_asset, which fits it with
# ClothesService.fit_clothes_to_human, writes its delete group on the body and sets up its rigging on the game_engine
# rig (ClothesService.set_up_rigging: weights interpolated from the body); the delete groups and the helper mask are
# applied, so the skin under the cloth is gone; each vertex gets a colour attribute `slot` (red = slot index / 8: 0 skin,
# 1 top, 2 bottom, 3 feet, 4 over, 5 head, 6 hand) and the garments are joined into the body, one mesh on the rig;
# exported with the delivery's FBX settings (manifest.json fbx_export), objects named <base> and <base>_rig as the
# delivery names them (crowd_build.mjs imports <base>_rig/Skeleton3D).
import json
import math
import sys
import time

import bmesh
import bpy
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

SLOTS = {'skin': 0, 'top': 1, 'bottom': 2, 'feet': 3, 'over': 4, 'head': 5, 'hand': 6}


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def delivered(path):
    clear()
    bpy.ops.import_scene.fbx(filepath=path)
    mesh = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    pts = [mesh.matrix_world @ v.co for v in mesh.data.vertices]
    return pts


def macro(settings):
    m = TargetService.get_default_macro_info_dict()
    for k in ('gender', 'age', 'muscle', 'weight', 'height', 'proportions', 'cupsize', 'firmness'):
        if k in settings:
            m[k] = float(settings[k])
    return m


def recreate(settings):
    clear()
    human = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
                                      feet_on_ground=True, scale=0.1, macro_detail_dict=macro(settings))
    rig = HumanService.add_builtin_rig(human, 'game_engine')
    return human, rig


def evaluated_points(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    pts = [obj.matrix_world @ v.co for v in me.vertices]
    ev.to_mesh_clear()
    return pts


def select_only(objs, active):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def paint_slot(obj, slot):
    me = obj.data
    attr = me.color_attributes.get('slot') or me.color_attributes.new(name='slot', type='FLOAT_COLOR', domain='POINT')
    v = SLOTS[slot] / 8.0
    for d in attr.data:
        d.color = (v, 0.0, 0.0, 1.0)
    me.color_attributes.active_color = attr
    me.color_attributes.render_color_index = me.color_attributes.find('slot')


# Skin under the cloth (P2-703): a skin vertex is covered when the nearest point of a garment is within COVER_M and
# the skin lies behind it (under the garment's outward normal) or less than POKE_OUT_M outside it. One outfit is fitted
# to every body of the delivery and a vertex covered on COVER_SHARE of them or more is taken from all (every body
# loses the same vertices and keeps one topology, which the blends need; a loose crotch or waist on a kid is not a
# reason to keep skin the adults show through), and only when every vertex it shares a face with is covered too (a
# ring is kept at each hem, as MPFB's own conservative mask does); then it is deleted with the garments' delete groups.
COVER_SHARE = 0.8
COVER_M = 0.06
# skin whose nearest garment point is this close to a hem (a garment's open edge: the collar, a sleeve end, the waist,
# an ankle) is never taken: it shows through the opening
HEM_KEEP_M = 0.015
# a skin vertex up to this far outside a garment at rest is under it too (it would show through the cloth)
POKE_OUT_M = 0.01


def covered(human, clothes):
    me = human.data
    mw = human.matrix_world
    trees = []
    for c in clothes:
        cw = c.matrix_world
        pts = [cw @ v.co for v in c.data.vertices]
        bm = bmesh.new()
        bm.from_mesh(c.data)
        hem = set()
        for e in bm.edges:
            if e.is_boundary:
                hem.update(x.index for x in e.verts)
        bm.free()
        kd = KDTree(max(1, len(hem)))
        for i in hem:
            kd.insert(pts[i], i)
        kd.balance()
        trees.append((BVHTree.FromPolygons(pts, [list(p.vertices) for p in c.data.polygons]), kd, bool(hem)))
    out = set()
    for v in me.vertices:
        co = mw @ v.co
        for tree, kd, has_hem in trees:
            hit = tree.find_nearest(co, COVER_M)
            if hit[0] is None or (co - hit[0]).dot(hit[1]) >= POKE_OUT_M:
                continue
            if has_hem and kd.find(hit[0])[2] < HEM_KEEP_M:
                continue
            out.add(v.index)
            break
    return out


def conservative(me, keep_out):
    # only vertices whose every face neighbour is in the set
    bad = set()
    for p in me.polygons:
        vs = list(p.vertices)
        if not all(i in keep_out for i in vs):
            bad.update(vs)
    return sorted(i for i in keep_out if i not in bad)


def delete_vertices(obj, indices):
    if not indices:
        return
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in indices], context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


# Each garment stands PUSH_M off its fitted place along its normals, so the kept skin at a hem (the collar, the waist)
# stays under it when the crowd's linear skinning bends a shoulder or a hip in a squat (test_mh_dress.gd).
# A garment of an outer layer (LAYER by slot: a top over the trousers' waist, an over garment over both; the packs give
# every garment z_depth 50) stands LAYER_M further out per layer, so two hems that overlap never share a surface.
PUSH_M = 0.006
LAYER_M = 0.005
LAYER = {'feet': 0, 'bottom': 0, 'top': 1, 'over': 2, 'head': 0, 'hand': 0}


def push(c, slot):
    me = c.data
    d = PUSH_M + LAYER_M * LAYER.get(slot, 0)
    for v in me.vertices:
        v.co += v.normal * d
    me.update()


# Where an outer garment lies over an inner one (a tee's hem over the trousers' waist), each inner vertex that is not
# TUCK_M behind the outer surface is moved there along the outer's normal, so the inner never shows through; an inner
# vertex whose nearest outer point is at the outer's hem (within TUCK_HEM_M) is left, so nothing dents below the hem.
TUCK_M = 0.004
TUCK_REACH_M = 0.04
TUCK_HEM_M = 0.01


def tuck(clothes):
    for outer in clothes:
        lo = LAYER.get(outer['kalesh_slot'], 0)
        inner = [c for c in clothes if LAYER.get(c['kalesh_slot'], 0) < lo]
        if not inner:
            continue
        ow = outer.matrix_world
        pts = [ow @ v.co for v in outer.data.vertices]
        tree = BVHTree.FromPolygons(pts, [list(p.vertices) for p in outer.data.polygons])
        bm = bmesh.new()
        bm.from_mesh(outer.data)
        hem = set()
        for e in bm.edges:
            if e.is_boundary:
                hem.update(x.index for x in e.verts)
        bm.free()
        kd = KDTree(max(1, len(hem)))
        for i in hem:
            kd.insert(pts[i], i)
        kd.balance()
        for c in inner:
            cw = c.matrix_world
            inv = cw.inverted()
            for v in c.data.vertices:
                co = cw @ v.co
                hit = tree.find_nearest(co, TUCK_REACH_M)
                if hit[0] is None or (hem and kd.find(hit[0])[2] < TUCK_HEM_M):
                    continue
                d = (co - hit[0]).dot(hit[1])
                if d > -TUCK_M:
                    v.co = inv @ (co - hit[1] * (d + TUCK_M))
            c.data.update()


# The skin left under a garment (the rings kept at the hems, and this body's own covered skin that the shared delete
# set keeps) sinks SINK_M along its inward normal: positions only, so every body keeps one topology. Under the cloth
# it does not show; it keeps a heavy thigh or a kid's hip from pushing through in a stride.
SINK_M = 0.008
# a foot keeps its shape in its shoe (sunk, its sides stood out of the shoe's sides in a stride)
SINK_SLOTS = ('top', 'bottom', 'over')


def sink(human, clothes):
    me = human.data
    mw = human.matrix_world
    inv = mw.inverted()
    trees = []
    for c in clothes:
        if c['kalesh_slot'] not in SINK_SLOTS:
            continue
        cw = c.matrix_world
        trees.append(BVHTree.FromPolygons([cw @ v.co for v in c.data.vertices], [list(p.vertices) for p in c.data.polygons]))
    moved = 0
    for v in me.vertices:
        co = mw @ v.co
        for tree in trees:
            hit = tree.find_nearest(co, COVER_M)
            if hit[0] is not None and (co - hit[0]).dot(hit[1]) < POKE_OUT_M:
                v.co = inv @ (co - (mw.to_3x3() @ v.normal).normalized() * SINK_M)
                moved += 1
                break
    me.update()
    return moved


def dress(body, outfit, extra=None, probe=False):
    t0 = time.time()
    human, rig = recreate(body['settings'])
    before = len(evaluated_points(human))
    clothes = []
    for g in outfit['garments']:
        c = HumanService.add_mhclo_asset(g['mhclo'], human, asset_type='Clothes', subdiv_levels=0, material_type='NONE',
                                         set_up_rigging=True, interpolate_weights=True, import_subrig=False, import_weights=True)
        c['kalesh_slot'] = g['slot']
        c['kalesh_id'] = g['id']
        push(c, g['slot'])
        clothes.append(c)
    tuck(clothes)
    # the body's shape keys (MPFB's macro targets) are baked into its rest so the masks can be applied
    select_only([human], human)
    if human.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    for m in list(human.modifiers):
        if m.type == 'MASK':
            bpy.ops.object.modifier_apply(modifier=m.name)
    if probe:
        return covered(human, clothes)
    under = 0
    if extra:
        under = len(extra)
        delete_vertices(human, extra)
    sunk = sink(human, clothes)
    skin = len(human.data.vertices)
    paint_slot(human, 'skin')
    garments = []
    for c in clothes:
        select_only([c], c)
        if c.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        for m in list(c.modifiers):
            if m.type in ('MASK', 'SUBSURF'):
                bpy.ops.object.modifier_apply(modifier=m.name)
        paint_slot(c, c['kalesh_slot'])
        # the garment's material slot named by its slot, one surface per garment in Godot
        c.data.materials.clear()
        mat = bpy.data.materials.get('slot_' + c['kalesh_slot']) or bpy.data.materials.new('slot_' + c['kalesh_slot'])
        c.data.materials.append(mat)
        garments.append({'id': c['kalesh_id'], 'slot': c['kalesh_slot'], 'vertices': len(c.data.vertices), 'faces': len(c.data.polygons)})
    human.data.materials.clear()
    human.data.materials.append(bpy.data.materials.get('slot_skin') or bpy.data.materials.new('slot_skin'))
    # garments that ride a sub-rig would be parented to it; set_up_rigging without a sub-rig parents them to the rig
    for c in clothes:
        mw = c.matrix_world.copy()
        c.parent = None
        c.matrix_world = mw
    select_only([human] + clothes, human)
    bpy.ops.object.join()
    base = outfit['base']
    human.name = base
    human.data.name = base
    rig.name = base + '_rig'
    rig.data.name = base + '_rig'
    if not any(m.type == 'ARMATURE' for m in human.modifiers):
        mod = human.modifiers.new('Armature', 'ARMATURE')
        mod.object = rig
    human.parent = rig
    # a second UV map holds each vertex's index (the same in every body dressed in one outfit): crowd_blend.gd matches
    # two dressed bodies' vertices by it, as a garment may repeat a UV on two vertices
    me = human.data
    vid = me.uv_layers.new(name='vid')
    for loop in me.loops:
        vid.data[loop.index].uv = (float(loop.vertex_index), 0.0)
    me.uv_layers.active_index = 0
    select_only([human, rig], human)
    bpy.ops.export_scene.fbx(filepath=outfit['out'], use_selection=True, add_leaf_bones=False, bake_space_transform=False,
                             global_scale=1.0, axis_forward='-Z', axis_up='Y', use_mesh_modifiers=True, bake_anim=False)
    return {'id': outfit['id'], 'out': outfit['out'], 'bodyVerticesBefore': before, 'skinVertices': skin, 'coveredRemoved': under, 'sunk': sunk,
            'skinRemoved': before - skin, 'vertices': len(human.data.vertices), 'faces': len(human.data.polygons),
            'garments': garments, 'seconds': round(time.time() - t0, 2)}


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    with open(argv[0]) as f:
        job = json.load(f)
    # pass 1: the covered skin of each outfit on every body of the delivery, intersected, kept conservative
    extra = {}
    t1 = time.time()
    for oid, probe in job.get('cover', {}).items():
        votes = {}
        for b in probe['bodies']:
            for i in dress(b, probe['outfit'], probe=True):
                votes[i] = votes.get(i, 0) + 1
        need = math.ceil(COVER_SHARE * len(probe['bodies']))
        common = set(i for i, n in votes.items() if n >= need)
        human, rig = recreate(probe['bodies'][0]['settings'])
        for g in probe['outfit']['garments']:
            HumanService.add_mhclo_asset(g['mhclo'], human, asset_type='Clothes', subdiv_levels=0, material_type='NONE',
                                         set_up_rigging=False, import_subrig=False, import_weights=False)
        select_only([human], human)
        if human.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        for m in list(human.modifiers):
            if m.type == 'MASK':
                bpy.ops.object.modifier_apply(modifier=m.name)
        extra[oid] = conservative(human.data, common or set())
        print('MH_DRESS_COVER %s %d covered on %d or more of %d bodies, %d removed' % (oid, len(common), need, len(probe['bodies']), len(extra[oid])), flush=True)
    rows = []
    cover_s = round(time.time() - t1, 2)
    for body in job['bodies']:
        row = {'name': body['name']}
        t0 = time.time()
        try:
            ref = delivered(body['fbx'])
            human, rig = recreate(body['settings'])
            rec = evaluated_points(human)
            row['vertices'] = [len(rec), len(ref)]
            if len(rec) == len(ref):
                gaps = [(a - b).length for a, b in zip(rec, ref)]
                row['gapMm'] = round(max(gaps) * 1000.0, 4)
                row['meanGapMm'] = round(sum(gaps) / len(gaps) * 1000.0, 5)
            row['bones'] = len(rig.data.bones) if rig else 0
            row['outfits'] = [dress(body, o, extra.get(o['id'])) for o in body.get('outfits', [])]
        except Exception as e:  # one body that fails is a fail row, not a crash of the run
            import traceback
            row['error'] = '%s: %s' % (type(e).__name__, e)
            row['trace'] = traceback.format_exc()[-1500:]
        row['seconds'] = round(time.time() - t0, 2)
        rows.append(row)
        print('MH_DRESS_BODY %s' % json.dumps({k: row.get(k) for k in ('name', 'gapMm', 'error', 'seconds')}), flush=True)
    with open(argv[1], 'w') as f:
        json.dump({'rows': rows, 'cover': {k: len(v) for k, v in extra.items()}, 'coverSeconds': cover_s}, f)
    print('MH_DRESS_DONE %d' % len(rows))


main()
