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
# applied, so the skin under the cloth is gone; each vertex gets a colour attribute `slot` (red = slot index / 16: 0 skin,
# 1 top, 2 bottom, 3 feet, 4 over, 5 head, 6 hand; P2-705 the face parts 7 eye, 8 lash, 9 teeth, 10 tongue) and the garments are joined into the body, one mesh on the rig;
# exported with the delivery's FBX settings (manifest.json fbx_export), objects named <base> and <base>_rig as the
# delivery names them (crowd_build.mjs imports <base>_rig/Skeleton3D).
import json
import math
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_point_line
from mathutils import Vector
from mathutils.kdtree import KDTree

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

SLOTS = {'skin': 0, 'top': 1, 'bottom': 2, 'feet': 3, 'over': 4, 'head': 5, 'hand': 6,
         'eye': 7, 'lash': 8, 'teeth': 9, 'tongue': 10, 'hair': 11}
# the slot rides in the colour's red as slot / SLOT_SCALE (P2-705: 16, so the face parts' slots 7 to 10 fit under 1)
SLOT_SCALE = 16.0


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


def paint_slot(obj, slot, style=0):
    # P2-706: a hair style's index (game/data/people/hair.json) rides in the green as style / SLOT_SCALE
    me = obj.data
    attr = me.color_attributes.get('slot') or me.color_attributes.new(name='slot', type='FLOAT_COLOR', domain='POINT')
    v = SLOTS[slot] / SLOT_SCALE
    g = style / SLOT_SCALE
    for d in attr.data:
        d.color = (v, g, 0.0, 1.0)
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
HEM_KEEP_M = 0.008
# a skin vertex up to this far outside a garment at rest is under it too (it would show through the cloth)
POKE_OUT_M = 0.01
# P2-785: a shirt's turned-down collar folds over at its top, so its open edge is the collar's lower outer rim and the
# fold line is a closed edge; the neck skin from the collar up to the jaw had its nearest cloth point on that fold,
# behind its normal, and counted as covered (deleted on 80 percent of the bodies, and sunk and reweighted where kept):
# a see-through gap at the jaw and neck of every o3m and o4m man at 1 to 2.5 m. For a garment with `collar`
# (wardrobe.json), at the neck (skin above the neck bone's base less NECK_BAND_M) skin is under it only when the cloth
# lies over it: a ray along its outward normal, from POKE_OUT_M inside, meets the garment within COVER_M. NECK['z'] is
# set per body by dress() from the rig. Only collar garments: on every outfit the ray test also frees 60 to 180 neck
# base vertices under tees and the kameez, whose necks were clean (they would all need a new dress and poke check).
NECK_BAND_M = 0.04
NECK = {'z': None}


def bare_neck(cl, co, n):
    """(P2-785) True when skin at `co` (world, outward normal `n`) is at the neck and no cloth of `cl` lies over it."""
    if not cl.collar or NECK['z'] is None or n is None or co.z < NECK['z'] - NECK_BAND_M:
        return False
    hit = cl.tree.ray_cast(co - n * POKE_OUT_M, n, COVER_M + POKE_OUT_M)
    return hit[0] is None


def set_neck(rig):
    NECK['z'] = (rig.matrix_world @ rig.data.bones['neck_01'].head_local).z if rig and 'neck_01' in rig.data.bones else None


def covered(human, clothes):
    me = human.data
    mw = human.matrix_world
    trees = []
    for c in clothes:
        cl = Cloth(c)
        kd = KDTree(max(1, len(cl.hem)))
        for i in cl.hem:
            kd.insert(cl.pts[i], i)
        kd.balance()
        trees.append((cl, kd))
    out = set()
    rot = mw.to_3x3()
    for v in me.vertices:
        co = mw @ v.co
        n = (rot @ v.normal).normalized()
        for cl, kd in trees:
            hit = cl.tree.find_nearest(co, COVER_M)
            if hit[0] is None:
                continue
            off = co - hit[0]
            d = off.dot(hit[1])
            if d >= POKE_OUT_M:
                continue
            if cl.hem and kd.find(hit[0])[2] < HEM_KEEP_M:
                continue
            if bare_neck(cl, co, n):
                continue
            # P2-706 round 2: skin beyond an opening (the chest in a tee's scoop collar, the arm past a sleeve end) has
            # its nearest point on the open edge and lies off to its side: it shows, so it is never taken (taken, it
            # left jagged notches of missing skin inside every man's collar at 1.5 m); the same test as Cloth.under
            if beyond_opening(cl, hit, off, d):
                continue
            out.add(v.index)
            break
    return out


def beyond_opening(cl, hit, off, d):
    lat = (off - hit[1] * d).length
    if lat < max(UNDER_LAT_M, -d):
        return False
    for a, b in cl.open.get(hit[2], ()):
        p, t = intersect_point_line(hit[0], cl.pts[a], cl.pts[b])
        if 0.0 <= t <= 1.0 and (p - hit[0]).length < ON_EDGE_M:
            return True
    return False


# P2-706 round 2: a garment's own delete group (its .mhclo delete_verts, made for MakeHuman's default body) also takes
# skin that shows through its openings once the garment is fitted, pushed and flared here (the tee's scoop collar:
# jagged notches of missing skin on every man at 1.5 m). The probe finds the deleted vertices beyond an opening or at a
# hem on KEEP_SHARE of the bodies or more; they are taken out of the delete groups for every body (one topology).
KEEP_SHARE = 0.5


def mask_removed(human):
    """(removed by the delete masks, removed by the other masks) as sets of the unmasked mesh's vertex indices."""
    dele = set()
    other = set()
    groups = {g.index: g.name for g in human.vertex_groups}
    member = {}
    for v in human.data.vertices:
        for g in v.groups:
            if g.weight > 0.0:
                member.setdefault(groups[g.group], set()).add(v.index)
    n = len(human.data.vertices)
    for m in human.modifiers:
        if m.type != 'MASK' or not m.vertex_group:
            continue
        inside = member.get(m.vertex_group, set())
        if m.invert_vertex_group:
            dele |= inside
        else:
            other |= set(range(n)) - inside
    return dele, other


def shown_deleted(human, clothes, cand):
    """The vertices of `cand` beyond a garment's opening or at its hem (they show; deleted, they leave a hole)."""
    mw = human.matrix_world
    trees = []
    for c in clothes:
        cl = Cloth(c)
        kd = KDTree(max(1, len(cl.hem)))
        for i in cl.hem:
            kd.insert(cl.pts[i], i)
        kd.balance()
        trees.append((cl, kd))
    out = set()
    verts = human.data.vertices
    rot = mw.to_3x3()
    for i in cand:
        co = mw @ verts[i].co
        best = None
        for cl, kd in trees:
            hit = cl.tree.find_nearest(co, COVER_M)
            if hit[0] is not None and (best is None or hit[3] < best[0][3]):
                best = (hit, cl, kd)
        if best is None:
            continue
        hit, cl, kd = best
        off = co - hit[0]
        d = off.dot(hit[1])
        if beyond_opening(cl, hit, off, d) or (cl.hem and kd.find(hit[0])[2] < HEM_KEEP_M) or bare_neck(cl, co, (rot @ verts[i].normal).normalized()):
            out.add(i)
    return out


def unmask(human, keep):
    """Takes `keep` (unmasked vertex indices) out of every delete group, so the masks leave them on the body."""
    if not keep:
        return
    ids = list(keep)
    for m in human.modifiers:
        if m.type == 'MASK' and m.invert_vertex_group and m.vertex_group in human.vertex_groups:
            human.vertex_groups[m.vertex_group].remove(ids)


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
# P2-707 round 2 (owner: the cloth "dont feel properly settled on body"): 6 mm puffed the shoulders; 3.5 mm (2.5 let a kid's side and a wrist poke 3.5 to 5.8 mm in a squat), and the
# skin under the cloth sinks deeper instead (SINK_M)
PUSH_M = 0.0035
LAYER_M = 0.005
LAYER = {'feet': 0, 'bottom': 0, 'top': 1, 'over': 2, 'head': 0, 'hand': 0}


def layer_of(c):
    # P2-707: a garment's own layer (a tucked shirt sits under the trousers' waist: layer 0, the trousers 1), else
    # its slot's
    return c.get('kalesh_layer', LAYER.get(c['kalesh_slot'], 0))


# Round 2b (owner, again: "puffed padded shoulders"): a top stood 8.5 mm off every shoulder. On the shoulder's top (the
# normal up past SHOULDER_UP) the push and the layer's step now fade to SHOULDER_PUSH_M: the skin under it is sunk
# (SINK_M) instead, so the cloth rests on the shoulder. Elsewhere the layer's step stays (without it the trousers' waist
# came through a tee's hem as a ragged line).
SHOULDER_UP = (0.35, 0.8)
SHOULDER_PUSH_M = 0.001


# P2-707 round 4 (control test, harness/reports/characters/p2-707/control_vs_game.jpg): the raw pack garments on the
# plain body, fitted by MPFB alone, show clean cap sleeves, clean hems and boxy shirt pockets; ours showed torn sleeve
# rolls, ragged hems and the pockets blown into round bulges (the "breasts" on o3m and o4m). Root cause: the push moved
# each vertex along its OWN normal, so a thin detail (a pocket flap, a rolled sleeve or hem: two faces back to back)
# grew in every direction (a 1 cm flap became a 2.7 cm pillow) and the inner face of a roll went the other way (a tear).
# Now every vertex moves away from the body's nearest surface point (the delete groups' masks off so the skin under
# the cloth counts): a flap, a roll and a seam move out as one piece. (An average of the nearest body vertices' normals
# was tried first: at the armpit it took the arm's and pushed the tee into the side, 18 mm pokes on the o1m blends.)
_OUT = {}
_BODY_POLYS = [None]


def body_outward(human, c):
    """(P2-707 round 4) Each vertex of garment c: the body's smooth outward direction under it, in c's local axes."""
    mods = [m for m in human.modifiers if m.type == 'MASK' and m.name != 'Hide helpers']
    vis = [m.show_viewport for m in mods]
    for m in mods:
        m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get()
    ev = human.evaluated_get(dg)
    me = ev.to_mesh()
    mw = human.matrix_world
    rot = mw.to_3x3()
    pts = [mw @ v.co for v in me.vertices]
    _BODY_POLYS[0] = [list(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    for m, s in zip(mods, vis):
        m.show_viewport = s
    tree = BVHTree.FromPolygons(pts, _BODY_POLYS[0])
    cw = c.matrix_world
    inv = cw.inverted().to_3x3()
    out = []
    for v in c.data.vertices:
        co = cw @ v.co
        hit = tree.find_nearest(co)
        # away from the body's nearest point (outside the body by construction, the same way for both faces of a
        # flap or a roll); the face normal there when the cloth touches the skin
        w = (co - hit[0]) if hit[0] is not None else Vector((0.0, 0.0, 0.0))
        if hit[0] is None or w.length < 0.001 or w.dot(hit[1]) <= 0.0:
            w = hit[1] if hit[0] is not None else (cw.to_3x3() @ v.normal)
        n = inv @ w
        out.append(n.normalized() if n.length > 1e-9 else v.normal.copy())
    _OUT[c.name] = out
    return out


def push(c, slot, human=None):
    me = c.data
    up = (c.matrix_world.inverted().to_3x3() @ Vector((0.0, 0.0, 1.0))).normalized()
    lo, hi = SHOULDER_UP
    out = [v.normal.copy() for v in me.vertices]
    if human is not None:
        # the body's direction on a detail piece (a pocket, a flap: off the main shell); the shell keeps its own normal
        # (the body's direction on the whole shell, or only where the own normal turns from it (a roll's inner face),
        # moved the tee's underarm: 5 to 12 mm pokes on the o1m blends in a squat, test_mh_dress.gd)
        body = body_outward(human, c)
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        main = main_island(bm)
        on_shell = set(v.index for i in main for v in bm.faces[i].verts)
        bm.free()
        out = [b if i not in on_shell else o for i, (o, b) in enumerate(zip(out, body))]
        _OUT[c.name] = out
    for v, n in zip(me.vertices, out):
        k = min(1.0, max(0.0, (n.dot(up) - lo) / (hi - lo))) if slot in ('top', 'over') else 0.0
        k = k * k * (3.0 - 2.0 * k)
        d = PUSH_M + LAYER_M * layer_of(c)
        v.co += n * (d + (SHOULDER_PUSH_M - d) * k)
    me.update()


# A fitted garment's level hems (the tee's bottom hem, a trouser cuff: an open loop less than HEM_LEVEL_M tall) carry
# MPFB's fit noise: the male tee's back hem steps 5 mm up and down across the back (P2-737). HEM_SMOOTH passes move
# each such hem vertex's height half way to the mean of its two hem neighbours', so the hem runs as an even line. Only
# the height: smoothing whole positions cut the curved collar and cuffs into the body.
HEM_SMOOTH = 3
HEM_LEVEL_M = 0.03


def smooth_hems(c):
    me = c.data
    nb = {}
    bm = bmesh.new()
    bm.from_mesh(me)
    for e in bm.edges:
        if e.is_boundary:
            a, b = e.verts[0].index, e.verts[1].index
            nb.setdefault(a, []).append(b)
            nb.setdefault(b, []).append(a)
    bm.free()
    up = c.matrix_world.inverted().to_3x3() @ Vector((0.0, 0.0, 1.0))
    seen = set()
    for s in nb:
        if s in seen:
            continue
        loop, st = [], [s]
        while st:
            x = st.pop()
            if x in seen:
                continue
            seen.add(x)
            loop.append(x)
            st += nb[x]
        hs = [me.vertices[i].co.dot(up) for i in loop]
        if max(hs) - min(hs) >= HEM_LEVEL_M / max(1e-9, up.length) or any(len(nb[i]) != 2 for i in loop):
            continue
        for _ in range(HEM_SMOOTH):
            h = {i: me.vertices[i].co.dot(up) for i in loop}
            for i in loop:
                a, b = nb[i]
                me.vertices[i].co += up * ((h[i] * 0.5 + (h[a] + h[b]) * 0.25 - h[i]) / up.length_squared)
    me.update()


# Where an outer garment lies over an inner one (a tee's hem over the trousers' waist), each inner vertex that is not
# TUCK_M behind the outer surface is moved there along the outer's normal, so the inner never shows through; an inner
# vertex whose nearest outer point is at the outer's hem (within TUCK_HEM_M) is left, so nothing dents below the hem.
TUCK_M = 0.004
TUCK_REACH_M = 0.04
TUCK_HEM_M = 0.01


def tuck(clothes, rig=None):
    for outer in clothes:
        lo = layer_of(outer)
        inner = [c for c in clothes if layer_of(c) < lo]
        if not inner:
            continue
        ow = outer.matrix_world
        pts = [ow @ v.co for v in outer.data.vertices]
        # P2-712 run 4: a lined skirt's lining faces the body; the inner garment tucks behind its outside only
        keep_f = outward_polys(outer, rig) if rig or outer.get('kalesh_shell') else list(range(len(outer.data.polygons)))
        tree = BVHTree.FromPolygons(pts, [list(outer.data.polygons[k].vertices) for k in keep_f])
        bm = bmesh.new()
        bm.from_mesh(outer.data)
        hem = set()
        opened = {}
        for e in bm.edges:
            if e.is_boundary:
                hem.update(x.index for x in e.verts)
                for f in e.link_faces:
                    opened.setdefault(f.index, []).append((e.verts[0].index, e.verts[1].index))
        bm.free()
        raw = bool(outer.get('kalesh_raw'))
        # P2-712 run 4: 8 and 12 mm behind a lined skirt were tried for the old body's pale patches at the hip cut: they
        # grew (the tuck is not their cause), so the tuck stays TUCK_M
        tm = TUCK_M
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
                if hit[0] is None:
                    continue
                if raw:
                    # round 5: a raw outer is not flared over the inner, so the inner tucks right up to its hem; only
                    # an inner vertex past the hem (its nearest outer point on an open edge) stays, so nothing dents
                    # below the hem
                    past = False
                    for a, b in opened.get(keep_f[hit[2]], ()):
                        p, t = intersect_point_line(hit[0], pts[a], pts[b])
                        if 0.0 <= t <= 1.0 and (p - hit[0]).length < ON_EDGE_M:
                            past = True
                            break
                    if past:
                        continue
                elif hem and kd.find(hit[0])[2] < TUCK_HEM_M:
                    continue
                d = (co - hit[0]).dot(hit[1])
                if d > -tm:
                    v.co = inv @ (co - hit[1] * (d + tm))
            c.data.update()
        if outer.get('kalesh_skirt') and rig is not None:
            for c in inner:
                radial_tuck(outer, c, rig, tree)


# P2-778 (P2-712 run 4 left the old body off the kurta: pale patches at the hip cut beside each slit top in a stride):
# the tuck moves an inner vertex behind the NEAREST outside face along that face's normal, and beside a slit top the
# nearest face is the slit's side strip (facing sideways), so a pyjama vertex the eye sees at or through the kurta's
# outside counted as tucked: 36 pyjama vertices of the old body stood less than 1 mm inside the kurta at rest (14 on
# the middle-aged body, 9 to 20 on the women), 10 mm through it in a stride (tools/characters/mh_kurta_probe.py). In
# the hip band (RADIAL_BAND_M under the hip cut to RADIAL_UP_M over it) each inner vertex now also stands
# RADIAL_TUCK_M inside the kurta's outside on the horizontal ray from the body's axis through it (the line the eye
# meets it on from the side): past the lining (LINING_IN_M 4 mm) so the two never fight. A ray through an open slit
# meets no outside face and leaves the vertex as it is.
RADIAL_TUCK_M = 0.007
RADIAL_BAND_M = 0.15
RADIAL_UP_M = 0.12


def radial_tuck(outer, c, rig, tree):
    bones = rig.data.bones
    hl = rig.matrix_world @ bones['thigh_l'].head_local
    hr = rig.matrix_world @ bones['thigh_r'].head_local
    cx, cy = (hl.x + hr.x) / 2, (hl.y + hr.y) / 2
    z_cut = (hl.z + hr.z) / 2 - 0.04
    cw = c.matrix_world
    inv = cw.inverted()
    moved = 0
    for v in c.data.vertices:
        co = cw @ v.co
        if not (z_cut - RADIAL_BAND_M <= co.z <= z_cut + RADIAL_UP_M):
            continue
        u = Vector((co.x - cx, co.y - cy, 0.0))
        r = u.length
        if r < 0.02:
            continue
        u.normalize()
        hit = tree.ray_cast(Vector((cx, cy, co.z)) + u * 1.0, -u, 1.0)
        if hit[0] is None:
            continue
        rk = Vector((hit[0].x - cx, hit[0].y - cy, 0.0)).length
        if r > rk - RADIAL_TUCK_M:
            v.co = inv @ (co - u * (r - (rk - RADIAL_TUCK_M)))
            moved += 1
    c.data.update()
    c['kalesh_radial_tucked'] = moved
    return moved


# Where an outer garment's hem lies on an inner one (a tee's back hem on the trousers' waistband and seat, P2-737), the
# tuck leaves the inner alone (it would dent below the hem), so the outer stands out over it instead: each outer
# vertex less than FLARE_M outside the inner surface (along the inner's normal, within FLARE_REACH_M) moves out to
# FLARE_M, and the move fades over FLARE_RINGS rings of its neighbours (half each ring), so the hem drapes evenly over
# the seat instead of cutting a ragged line through it.
FLARE_M = 0.009
FLARE_REACH_M = 0.03
FLARE_RINGS = 3


def flare(clothes):
    moved = 0
    for outer in clothes:
        lo = layer_of(outer)
        inner = [c for c in clothes if layer_of(c) < lo]
        if not inner or outer.get('kalesh_raw'):
            continue
        trees = []
        for c in inner:
            cw = c.matrix_world
            trees.append(BVHTree.FromPolygons([cw @ v.co for v in c.data.vertices], [list(p.vertices) for p in c.data.polygons]))
        ow = outer.matrix_world
        inv = ow.inverted()
        me = outer.data
        n = len(me.vertices)
        disp = [None] * n
        rot = ow.to_3x3()
        for v in me.vertices:
            co = ow @ v.co
            best = None
            for tree in trees:
                hit = tree.find_nearest(co, FLARE_REACH_M)
                if hit[0] is None:
                    continue
                need = FLARE_M - (co - hit[0]).dot(hit[1])
                if need > 0 and (best is None or need > best[0]):
                    best = (need, hit[1])
            if best:
                # out along the outer's own normal (the inner's, on the top of a seat, points up and lifted the hem
                # in the middle of the back), far enough to clear the inner by FLARE_M
                # round 4: the body's outward direction (the own normal blew a rolled hem apart, see push)
                ob = _OUT.get(outer.name)
                out = (rot @ (ob[v.index] if ob else v.normal)).normalized()
                disp[v.index] = out * (best[0] / max(0.5, out.dot(best[1])))
        adj = [[] for _ in range(n)]
        for e in me.edges:
            a, b = e.vertices
            adj[a].append(b)
            adj[b].append(a)
        for _ in range(FLARE_RINGS):
            spread = list(disp)
            for i in range(n):
                for j in adj[i]:
                    if disp[j] is not None:
                        cand = disp[j] * 0.5
                        if spread[i] is None or cand.length > spread[i].length:
                            spread[i] = cand
            disp = spread
        for v in me.vertices:
            if disp[v.index] is not None:
                v.co = inv @ (ow @ v.co + disp[v.index])
                moved += 1
        me.update()
    return moved


# Skin is under a garment when its nearest garment point lies within COVER_M and the skin is behind it or less than
# POKE_OUT_M outside it, unless that point is on the garment's open edge (a hem) with the skin off to its side by
# UNDER_LAT_M or more and more to the side than in under it (P2-737): skin beyond an opening (the neck above the collar, an arm below a sleeve) shows, so it
# is never moved or reweighted (sinking it dented the neck all round the collar). Skin in a fold of the cloth (the
# crotch seam) has its nearest point on an inner edge, off to the side too, and is under it.
UNDER_LAT_M = 0.005
ON_EDGE_M = 0.0005
VERTEX_COVER_M = 0.02
# P2-783: skin level with its nearest garment vertex (behind it, or less than VERTEX_EVEN_M in front, by level()) takes
# that vertex's weights too. A neck vertex beside the kameez's scoop neckline lip (0.1 to 0.4 mm behind it in the game,
# 2.0 mm in front of it by Blender's vertex normal) kept its own weights while the lip took 7 percent of the upper arm:
# in a squat it rose 4.5 mm over the lip (test_mh_dress.gd, 43 pokes on the o9f rows)
VERTEX_EVEN_M = 0.001


def level(cl, i, off):
    """(P2-783) How far skin at `off` from garment vertex i stands in front of it: the least over the vertex's normal and
    its faces' normals. On a sharp lip (a hem band's turned edge) the game's normal is one face's or a blend of them,
    which can differ 15 degrees from Blender's vertex normal (the neck vertex stood 2.0 mm in front here, 0.1 mm behind in
    the game); the least of them is at most the game's, so the skin test_mh_dress.gd pairs with a vertex is reweighted."""
    return min(off.dot(n) for n in cl.fn[i])


def main_island(bm):
    """(P2-707) The face indices of a garment's largest connected piece (its shell; the rest are detail pieces)."""
    bm.faces.ensure_lookup_table()
    seen = set()
    best = set()
    for f0 in bm.faces:
        if f0.index in seen:
            continue
        part = {f0.index}
        stack = [f0]
        while stack:
            f = stack.pop()
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in part:
                        part.add(g.index)
                        stack.append(g)
        seen |= part
        if len(part) > len(best):
            best = part
    return best


class Cloth:
    """A garment in world space for the under() test: its BVH, points, faces and each face's open (boundary) edges."""

    def __init__(self, c):
        cw = c.matrix_world
        self.obj = c
        self.mouth = c['kalesh_slot'] == 'feet'
        self.collar = bool(c.get('kalesh_collar'))
        self.pts = [cw @ v.co for v in c.data.vertices]
        self.polys = [list(p.vertices) for p in c.data.polygons]
        self.tree = BVHTree.FromPolygons(self.pts, self.polys)
        self.kd = KDTree(max(1, len(self.pts)))
        for i, p in enumerate(self.pts):
            self.kd.insert(p, i)
        self.kd.balance()
        bm = bmesh.new()
        bm.from_mesh(c.data)
        bm.faces.ensure_lookup_table()
        self.open = {}
        self.hem = set()
        main = main_island(bm)
        for e in bm.edges:
            # P2-707: only the main shell's edges are openings; a detail piece laid on it (a jeans fly flap, a pocket,
            # a belt loop: an island of its own) has open edges in the middle of the cloth, and the skin under them
            # was kept as if it showed at an opening (1,872 skin vertices under the classic jeans, pokes of 10 to
            # 32 mm at the crotch in a squat)
            if e.is_boundary and e.link_faces[0].index in main:
                self.hem.update(x.index for x in e.verts)
                for f in e.link_faces:
                    self.open.setdefault(f.index, []).append((e.verts[0].index, e.verts[1].index))
        bm.free()
        rot = cw.to_3x3()
        self.nrm = [(rot @ v.normal).normalized() for v in c.data.vertices]

    def under(self, co, n=None):
        # in a fold (the crotch between two thighs that touch) the nearest face can belong to the far side of the fold
        # and face the skin: the skin is still under the cloth when it is behind its nearest garment vertex (not a hem
        # vertex, but a shoe's mouth counts: the instep in it is under the trousers' hem) within VERTEX_COVER_M, the
        # measure test_mh_dress.gd pairs skin and cloth by
        # P2-785: neck skin with no cloth over it (above a turned-down collar) is never under it
        if bare_neck(self, co, n):
            return None
        p, i, dist = self.kd.find(co)
        if p is not None and dist < VERTEX_COVER_M and (i not in self.hem or self.mouth) and (co - p).dot(self.nrm[i]) <= 0.0:
            return (p, self.nrm[i], None, dist)
        hit = self.tree.find_nearest(co, COVER_M)
        if hit[0] is None:
            return None
        off = co - hit[0]
        d = off.dot(hit[1])
        if d >= POKE_OUT_M:
            return None
        lat = (off - hit[1] * d).length
        if lat >= max(UNDER_LAT_M, -d):
            for a, b in self.open.get(hit[2], ()):
                p, t = intersect_point_line(hit[0], self.pts[a], self.pts[b])
                if 0.0 <= t <= 1.0 and (p - hit[0]).length < ON_EDGE_M:
                    return None
        return hit


# The skin left under a garment (the rings kept at the hems, and this body's own covered skin that the shared delete
# set keeps) sinks SINK_M along its inward normal: positions only, so every body keeps one topology. Under the cloth
# it does not show; it keeps a heavy thigh or a kid's hip from pushing through in a stride.
SINK_M = 0.012
# a foot keeps its shape in its shoe (sunk 8 mm, its sides stood out of the shoe's sides in a stride): only FOOT_SINK_M,
# which keeps the instep in the shoe's mouth under it in a stride (a 3.9 mm poke on the old and thin blend, P2-737)
SINK_SLOTS = ('top', 'bottom', 'over')
FOOT_SINK_M = 0.005
# P2-707 round 5: under a raw garment (a tee at MPFB's own fit, no push) the skin sinks RAW_SINK_M, its only clearance.
# 22 mm was tried and was worse (93 pokes, the underarm skin sunk through to the far side of the fold on four blends);
# at 12 mm only the old and thin blends' underarm comes 4.6 to 15 mm through the raw tee in a stride
RAW_SINK_M = 0.012


def sink(human, clothes):
    me = human.data
    mw = human.matrix_world
    inv = mw.inverted()
    cloths = [(Cloth(c), (RAW_SINK_M if c.get('kalesh_raw') else SINK_M) if c['kalesh_slot'] in SINK_SLOTS else FOOT_SINK_M) for c in clothes if c['kalesh_slot'] in SINK_SLOTS + ('feet',)]
    moved = 0
    for v in me.vertices:
        co = mw @ v.co
        n = (mw.to_3x3() @ v.normal).normalized()
        for cl, depth in cloths:
            if cl.under(co, n):
                v.co = inv @ (co - n * depth)
                moved += 1
                break
    me.update()
    return moved


# The skin under a garment takes the bone weights of the garment over it (P2-737): those of the nearest vertex of the
# garments it is under (the 4 largest kept, normalised), so in every pose the skin moves with its cloth and keeps the
# gap the sink gave it (a vertex, not the face over the skin: in a fold such as the crotch the nearest face lies on one
# leg while the seam the skin sits under follows the hips). MPFB interpolates a garment's weights from the body's nearest
# vertices, so they differ from the skin's own a little, and in a stride a heavy thigh, a kid's hip or a heel under
# its shoe came 4 to 9 mm through (test_mh_dress.gd). Hidden skin only (under()), so no visible skin bends differently.
def transfer_weights(human, clothes, rig):
    bones = {b.name for b in rig.data.bones}
    me = human.data
    mw = human.matrix_world
    cloths = []
    for c in clothes:
        cl = Cloth(c)
        names = {g.index: g.name for g in c.vertex_groups}
        cl.w = [{names[g.group]: g.weight for g in v.groups if names.get(g.group) in bones and g.weight > 0} for v in c.data.vertices]
        # P2-783: each vertex's own normal and the normals of its faces (the game may keep any of them, or a blend)
        rot = c.matrix_world.to_3x3()
        cl.fn = [[n] for n in cl.nrm]
        for p in c.data.polygons:
            fn = (rot @ p.normal).normalized()
            for k in p.vertices:
                cl.fn[k].append(fn)
        cloths.append(cl)
    groups = {g.name: g for g in human.vertex_groups}
    bone_index = {g.index: g.name for g in human.vertex_groups if g.name in bones}
    moved = 0
    rot = mw.to_3x3()
    for v in me.vertices:
        co = mw @ v.co
        n = (rot @ v.normal).normalized()
        best = None
        for cl in cloths:
            if cl.under(co, n):
                d = cl.kd.find(co)[2]
                if best is None or d < best[0]:
                    best = (d, cl)
        # round 3 (root cause of the tee's armpit pokes): in a fold of the cloth (the armpit, where the sleeve's
        # underside lies on the body's side panel) the skin took the weights of one surface while the other was
        # nearer; in a stride the sleeve swings off with the arm and the skin came 10 to 16 mm through it. Skin behind
        # its nearest garment vertex of all (hems too) within VERTEX_COVER_M, the pair test_mh_dress.gd measures, takes
        # that vertex's weights, so it moves with the cloth nearest it
        near = None
        for cl in cloths:
            p, i, d = cl.kd.find(co)
            if p is not None and d < VERTEX_COVER_M and (near is None or d < near[0]):
                near = (d, cl, i, p)
        if near is not None and level(near[1], near[2], co - near[3]) <= VERTEX_EVEN_M:
            best = (near[0], near[1])
        if best is None:
            continue
        acc = dict(best[1].w[best[1].kd.find(co)[1]])
        top = sorted(((k, x) for k, x in acc.items() if x > 0), key=lambda kv: -kv[1])[:4]
        total = sum(x for _, x in top)
        if total <= 0:
            continue
        for g in [g.group for g in v.groups if g.group in bone_index]:
            human.vertex_groups[g].remove([v.index])
        for name, x in top:
            g = groups.get(name) or human.vertex_groups.new(name=name)
            groups[name] = g
            g.add([v.index], x / total, 'REPLACE')
        moved += 1
    return moved


# P2-705: the face parts (MakeHuman system assets, CC0): eyes, lashes, teeth and tongue fitted like a garment (MPFB's
# fit through the .mhclo references, weights interpolated from the body, so they ride the head bone), never part of the
# cover, sink or weight transfer of the cloth. A part with `tris` is decimated to about that many triangles (the teeth
# are 7,120 in the pack); a part with `squash` has each vertex drawn toward its nearest point on the skin, keeping that
# share of its height (the lash card, drawn without alpha by the crowd shader, keeps only its root band: a dark fringe
# along the lid, the lash line painted on the skin under it); a part with `back` moves that far back into the head (the
# teeth and tongue, so no light line of tooth shows between closed lips).
LASH_OFF_M = 0.0004


def no_delete(mhclo):
    """A copy of `mhclo` beside it without its delete_verts block (the same file when it has none)."""
    import os
    with open(mhclo) as f:
        lines = f.read().split('\n')
    if not any(l.strip() == 'delete_verts' for l in lines):
        return mhclo
    out = []
    skip = False
    for l in lines:
        if l.strip() == 'delete_verts':
            skip = True
            continue
        if skip and l.strip() and all(_num(x) or x == '-' for x in l.split()):
            continue
        skip = False
        out.append(l)
    to = mhclo[:-len('.mhclo')] + '_kalesh_keep.mhclo'
    with open(to, 'w') as f:
        f.write('\n'.join(out))
    return to


def add_face(human, parts):
    out = []
    for g in parts:
        # P2-706 round 2: a hair style's delete_verts are dropped: every style is a hidden part of one body, so one
        # style's cut (culturalibre_hair_05) left a hole in every man's scalp and broke his far level's simplify
        src = no_delete(g['mhclo']) if g['slot'] == 'hair' else g['mhclo']
        c = HumanService.add_mhclo_asset(src, human, asset_type='Clothes', subdiv_levels=0, material_type='NONE',
                                         set_up_rigging=True, interpolate_weights=True, import_subrig=False, import_weights=True)
        c['kalesh_slot'] = g['slot']
        c['kalesh_id'] = g['id']
        c['kalesh_tris'] = int(g.get('tris', 0))
        c['kalesh_src_tris'] = int(g.get('trisSource', 0))
        c['kalesh_squash'] = float(g.get('squash', 0.0))
        c['kalesh_back'] = float(g.get('back', 0.0))
        c['kalesh_style'] = int(g.get('style', 0))
        out.append(c)
    return out


def finish_face(human, parts):
    """After the body's shape keys are applied: squash and decimate each part, apply its modifiers (not the armature)."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = human.evaluated_get(dg)
    me = ev.to_mesh()
    mw = human.matrix_world
    tree = BVHTree.FromPolygons([mw @ v.co for v in me.vertices], [list(p.vertices) for p in me.polygons])
    ev.to_mesh_clear()
    rows = []
    for c in parts:
        select_only([c], c)
        if c.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        for m in list(c.modifiers):
            if m.type in ('MASK', 'SUBSURF'):
                bpy.ops.object.modifier_apply(modifier=m.name)
        keep = c['kalesh_squash']
        if keep > 0.0:
            # toward the eyeball (P2-705 round 2): the root row lies on the lid margin, so it closes to a thin dark rim
            # on the eye's edge, and the rest of the card goes under the lid skin (toward the nearest skin it lay on
            # the lid as a smudge)
            eye = [e for e in parts if e['kalesh_slot'] == 'eye']
            target = tree
            if eye:
                ew = eye[0].matrix_world
                target = BVHTree.FromPolygons([ew @ v.co for v in eye[0].data.vertices], [list(p.vertices) for p in eye[0].data.polygons])
            cw = c.matrix_world
            inv = cw.inverted()
            for v in c.data.vertices:
                co = cw @ v.co
                hit = target.find_nearest(co, 0.05)
                if hit[0] is not None:
                    off = co - hit[0]
                    d = max(off.length * keep, LASH_OFF_M)
                    v.co = inv @ (hit[0] + off.normalized() * d)
            c.data.update()
        back = c['kalesh_back']
        if back > 0.0:
            # into the mouth, away from the lips (MPFB's human faces -Y)
            cw = c.matrix_world
            inv = cw.inverted()
            for v in c.data.vertices:
                v.co = inv @ (cw @ v.co + Vector((0.0, back, 0.0)))
            c.data.update()
        tris = sum(len(p.vertices) - 2 for p in c.data.polygons)
        want = c['kalesh_tris']
        if want and tris > want:
            mod = c.modifiers.new('decimate', 'DECIMATE')
            mod.ratio = want / float(tris)
            mod.use_collapse_triangulate = True
            select_only([c], c)
            # the decimate goes first, under the armature
            while c.modifiers.find('decimate') > 0:
                bpy.ops.object.modifier_move_up(modifier='decimate')
            bpy.ops.object.modifier_apply(modifier='decimate')
        paint_slot(c, c['kalesh_slot'], c['kalesh_style'])
        c.data.materials.clear()
        mat = bpy.data.materials.get('slot_' + c['kalesh_slot']) or bpy.data.materials.new('slot_' + c['kalesh_slot'])
        c.data.materials.append(mat)
        rows.append({'id': c['kalesh_id'], 'slot': c['kalesh_slot'], 'vertices': len(c.data.vertices),
                     'tris': sum(len(p.vertices) - 2 for p in c.data.polygons), 'trisBefore': c['kalesh_src_tris'] or tris})
    return rows


# P2-707: a low poly garment made for a normal map (cortu_cargo_pants: 211 vertices) is subdivided right after its fit,
# before the hems, the push and the tuck, so every later step works on the smooth surface; its vertex groups (the
# rigging weights) are interpolated by the modifier. The crowd reads no garment texture, so a pack's normal map detail
# would otherwise be lost and the cloth reads as boxes.
def subdivide(c, levels):
    select_only([c], c)
    if c.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    m = c.modifiers.new('kalesh_subdiv', 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    m.subdivision_type = 'CATMULL_CLARK'
    bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
    bpy.ops.object.modifier_apply(modifier=m.name)


# P2-712 run 2: an authored kurta's skirt (below the hip cut) hangs from the hips as one panel front and one back: MPFB
# interpolates each vertex's weights from the body under it, so the front panel's left half rode the left thigh and its
# right half the right thigh and tore down the middle in a stride. Each skirt vertex takes pelvis (1 - s) and the thighs
# s, split across the panel by a smooth ramp in x (the body's middle half and half), s growing to the hem; the back
# panel follows the legs less than the front, so the side slits open in the stride. Over SKIRT_BLEND_M above the cut the
# fitted weights blend into these.
SKIRT_BLEND_M = 0.08
SKIRT_FOLLOW = 0.95
SKIRT_RAMP = 1.0


def skirt_weights(c, rig):
    mw = c.matrix_world
    bones = rig.data.bones
    hip = rig.matrix_world @ bones['thigh_l'].head_local
    hip_r = rig.matrix_world @ bones['thigh_r'].head_local
    cx = (hip.x + hip_r.x) / 2
    half = max(0.06, abs(hip.x - hip_r.x) / 2)
    z_cut = (hip.z + hip_r.z) / 2 - 0.04
    pts = [mw @ v.co for v in c.data.vertices]
    z_hem = min(p.z for p in pts)
    names = {g.index: g.name for g in c.vertex_groups}
    groups = {g.name: g for g in c.vertex_groups}
    for n in ('pelvis', 'thigh_l', 'thigh_r'):
        if n not in groups:
            groups[n] = c.vertex_groups.new(name=n)
    bone_names = {b.name for b in bones}
    done = 0
    for v, p in zip(c.data.vertices, pts):
        if p.z > z_cut + SKIRT_BLEND_M:
            continue
        t = max(0.0, min(1.0, (z_cut - p.z) / max(1e-3, z_cut - z_hem)))
        # run 3 (orchestrator at 2 m: pale holes in the front and back panels): the thigh that swings into a panel
        # came through it (the panel followed it by 0.75 at most, 6 cm short of a 25 degree stride against 3.5 cm of
        # ease). Each panel now follows the thigh under it by SKIRT_FOLLOW at the hem, the back as the front, and the
        # ramp across the middle is narrower, so the knee stays inside the cloth
        # (the rear thigh's back came through the back panel a hand under the hip: the follow is high from the top)
        s = 0.55 + (SKIRT_FOLLOW - 0.55) * min(1.0, t / 0.3)
        x = max(-1.0, min(1.0, (p.x - cx) / (SKIRT_RAMP * half)))
        fl = 0.5 + 0.5 * math.sin(x * math.pi / 2)
        want = {'pelvis': 1 - s, 'thigh_l': s * fl, 'thigh_r': s * (1 - fl)}
        k = 1.0 if p.z <= z_cut else 1.0 - (p.z - z_cut) / SKIRT_BLEND_M
        old = {names[g.group]: g.weight for g in v.groups if names.get(g.group) in bone_names}
        tot = sum(old.values()) or 1.0
        mix = {n: (1 - k) * old.get(n, 0.0) / tot + k * want.get(n, 0.0) for n in set(old) | set(want)}
        for n in old:
            groups[n].remove([v.index])
        for n, w in mix.items():
            if w > 1e-4:
                groups[n].add([v.index], w, 'REPLACE')
        done += 1
    return done


# P2-778 (orchestrator at 2 m on P2-712: chest points still faint on the male): the kurta is authored over the body's
# own mesh, so it carries the body's dense nipple rings (some 50 vertices in a 2.4 cm square each side), and MPFB fits
# each to the skin's nipple: a pinch with a dimple beside it that reads as a nipple at 2 m. rehang's peak clip (a radial
# median over 5 degree cells) and a Taubin smooth of the chest (24 passes: 2.6 to 1.8 mm out of an 8 mm ring) both left
# the pinch, as the rings are too dense for either to reach. Each side's nipple is now found as the front shell's
# densest spot (NIPPLE_DENSE_M) over the chest (CHEST_X off the middle, CHEST_Z about the chest line), and the disc
# within NIPPLE_IN_M of it is laid on the quadratic surface y(x, z) fitted to the shell from there out to NIPPLE_OUT_M
# (the pec or the bust round it), eased over NIPPLE_EASE_M. Blender renders of the male: tools/characters/mh_kurta_probe.py.
CHEST_X = (0.03, 0.17)
CHEST_Z = (-0.11, 0.09)
NIPPLE_IN_M = 0.02
NIPPLE_OUT_M = 0.055
NIPPLE_EASE_M = 0.02
NIPPLE_DENSE_M = 0.006


def flatten_nipples(c, rig):
    mw = c.matrix_world
    inv = mw.inverted()
    bones = rig.data.bones
    hl = rig.matrix_world @ bones['thigh_l'].head_local
    hr = rig.matrix_world @ bones['thigh_r'].head_local
    cx = (hl.x + hr.x) / 2
    z_chest = (rig.matrix_world @ bones['spine_03'].head_local).z + 0.12
    me = c.data
    pts = [mw @ v.co for v in me.vertices]
    cy = sum(p.y for p in pts) / max(1, len(pts))
    bm = bmesh.new()
    bm.from_mesh(me)
    main = main_island(bm)
    bm.faces.ensure_lookup_table()
    shell = set(v.index for i in main for v in bm.faces[i].verts)
    bm.free()
    front = [i for i in shell if pts[i].y < cy and CHEST_Z[0] < pts[i].z - z_chest < CHEST_Z[1] and CHEST_X[0] < abs(pts[i].x - cx) < CHEST_X[1]]
    if not front:
        return 0
    kd = KDTree(len(front))
    for n, i in enumerate(front):
        kd.insert(pts[i], n)
    kd.balance()
    done = 0
    for side in (1, -1):
        mine = [n for n, i in enumerate(front) if side * (pts[i].x - cx) > 0]
        if not mine:
            continue
        # the nipple: the densest spot of the shell's front (the body's nipple rings, copied into the garment)
        dens = {n: len(kd.find_range(pts[front[n]], NIPPLE_DENSE_M)) for n in mine}
        n0 = max(mine, key=lambda n: dens[n])
        if dens[n0] < 8:
            continue
        o = pts[front[n0]]
        ring = [(front[n], d) for (_, n, d) in kd.find_range(o, NIPPLE_OUT_M) if d >= NIPPLE_IN_M]
        if len(ring) < 8:
            continue
        dx = np.array([pts[i].x - o.x for i, _ in ring])
        dz = np.array([pts[i].z - o.z for i, _ in ring])
        A = np.stack([np.ones_like(dx), dx, dz, dx * dx, dx * dz, dz * dz], axis=1)
        coef = np.linalg.lstsq(A, np.array([pts[i].y for i, _ in ring]), rcond=None)[0]
        for (_, n, d) in kd.find_range(o, NIPPLE_IN_M + NIPPLE_EASE_M):
            i = front[n]
            p = pts[i]
            x, z = p.x - o.x, p.z - o.z
            want = coef[0] + coef[1] * x + coef[2] * z + coef[3] * x * x + coef[4] * x * z + coef[5] * z * z
            t = max(0.0, min(1.0, (NIPPLE_IN_M + NIPPLE_EASE_M - d) / NIPPLE_EASE_M))
            t = t * t * (3.0 - 2.0 * t)
            me.vertices[i].co = inv @ Vector((p.x, p.y + (want - p.y) * t, p.z))
            done += 1
    me.update()
    return done


# P2-712 run 4 (orchestrator at 2 m: the heavy body's back had a wide horizontal bulge at the hip cut, like a belt roll):
# the kurta is authored on the male body, where its torso hangs straight from the chest. MPFB fits each vertex to the
# skin under it, so on a heavy body the waist's roll of fat pushed the cloth out and the hips under it let it fall back
# in: a roll with a crease under it, and a pleat down the back where the skirt followed the deeper gluteal cleft. Cloth
# hangs from the widest point above it: below the chest each column of the garment (HANG_BINS directions about the
# body's axis, HANG_SLICE_M slices) stands at least as far out as the farthest cloth above it in that direction. The
# move of a slice is the same for every vertex in it (the lining and the turned edges move with their face), eased
# over the neighbouring directions; the sleeves (arm weighted vertices) are left as they are.
HANG_BINS = 72
HANG_SLICE_M = 0.01
PEAK_BAND_M = 0.14
PEAK_M = 0.0015


def rehang(c, rig):
    if c.data.shape_keys:
        select_only([c], c)
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    mw = c.matrix_world
    inv = mw.inverted()
    bones = rig.data.bones
    hl = rig.matrix_world @ bones['thigh_l'].head_local
    hr = rig.matrix_world @ bones['thigh_r'].head_local
    z_chest = (rig.matrix_world @ bones['spine_03'].head_local).z + 0.12
    names = {g.index: g.name for g in c.vertex_groups}
    pts = [mw @ v.co for v in c.data.vertices]
    arm = []
    for v in c.data.vertices:
        ws = {names.get(g.group, ''): g.weight for g in v.groups}
        a = sum(w for k, w in ws.items() if k.startswith(('upperarm', 'lowerarm', 'hand')))
        arm.append(a > 0.5 * max(1e-6, sum(ws.values())))
    torso = [i for i, p in enumerate(pts) if p.z < z_chest and not arm[i]]
    if not torso:
        return 0
    cx = (hl.x + hr.x) / 2
    mid = [pts[i].y for i in torso if pts[i].z > (hl.z + hr.z) / 2 - 0.04]
    cy = sum(mid) / max(1, len(mid))

    def cell(p):
        a = math.atan2(p.y - cy, p.x - cx)
        return int(((a + math.pi) / (2 * math.pi)) * HANG_BINS) % HANG_BINS, int(math.floor((z_chest - p.z) / HANG_SLICE_M))
    rad = {i: math.hypot(pts[i].x - cx, pts[i].y - cy) for i in torso}
    cells = {i: cell(pts[i]) for i in torso}
    rmax = {}
    for i in torso:
        k = cells[i]
        rmax[k] = max(rmax.get(k, 0.0), rad[i])
    # the nipples: a point peak (a few vertices of the skin's dense nipple) under the chest line hung a cone of cloth
    # with a V crease under it. In the top PEAK_BAND_M a vertex more than PEAK_M past the median of its neighbouring
    # cells (7 directions, 3 slices) is taken back to it first
    clipped = 0
    for i in torso:
        b, k = cells[i]
        if k * HANG_SLICE_M > PEAK_BAND_M:
            continue
        near = sorted(rmax[(bb % HANG_BINS, kk)] for bb in range(b - 3, b + 4) for kk in (k - 1, k, k + 1) if (bb % HANG_BINS, kk) in rmax)
        ref = near[len(near) // 2] + PEAK_M
        if rad[i] > ref:
            p = pts[i]
            u = Vector((p.x - cx, p.y - cy, 0.0)).normalized()
            pts[i] = Vector((cx + u.x * ref, cy + u.y * ref, p.z))
            c.data.vertices[i].co = inv @ pts[i]
            rad[i] = ref
            clipped += 1
    rmax = {}
    for i in torso:
        k = cells[i]
        rmax[k] = max(rmax.get(k, 0.0), rad[i])
    depth = max(k[1] for k in rmax) + 1
    delta = {}
    for b in range(HANG_BINS):
        env = 0.0
        for k in range(depth):
            r = rmax.get((b, k))
            if r is None:
                continue
            env = max(env, r)
            delta[(b, k)] = env - r
    moved = 0
    for i in torso:
        b, k = cells[i]
        # eased over the neighbouring directions and slices (a slice's own step read as a line across the back)
        ds = [delta[(bb % HANG_BINS, kk)] for bb in (b - 1, b, b + 1) for kk in (k - 1, k, k + 1) if (bb % HANG_BINS, kk) in delta]
        d = (delta.get((b, k), 0.0) * 3 + sum(ds)) / (3 + len(ds))
        if d < 5e-4:
            continue
        p = pts[i]
        u = Vector((p.x - cx, p.y - cy, 0.0))
        if u.length < 1e-6:
            continue
        u.normalize()
        pts[i] = p + u * d
        c.data.vertices[i].co = inv @ pts[i]
        moved += 1
    c.data.update()
    return moved


# P2-715 (tools/characters/mh_dupatta_probe.py: 13 to 29 dupatta vertices 4 to 9 mm behind the kameez on the bodies it
# was not authored on, at the U's lower edge on the bust, the ends' outer edges over the hips and the shoulder): after
# the tuck, every outer sheet vertex of a shell garment (the dupatta) that stands less than SHELL_LIFT_M outside the
# outward faces of the garments under it (outward_polys) moves out along that face's normal to SHELL_LIFT_M, and its
# inner sheet twin (the same index plus half) with it, so the shell keeps its thickness.
SHELL_LIFT_M = 0.003


def lift_shell(clothes, rig):
    moved = 0
    for c in clothes:
        if not c.get('kalesh_shell'):
            continue
        under = [o for o in clothes if o is not c and layer_of(o) < layer_of(c)]
        if not under:
            continue
        # the outward faces only: a face whose normal points away from the body's axis (pelvis to neck) at a point
        # 15 cm under it (a hem band, a lining or a collar's inside faces the body and never counts)
        neck = rig.matrix_world @ rig.data.bones['neck_01'].head_local
        pelvis = rig.matrix_world @ rig.data.bones['pelvis'].head_local
        pts, polys = [], []
        for o in under:
            ow = o.matrix_world
            rot = ow.to_3x3()
            base = len(pts)
            pts += [ow @ v.co for v in o.data.vertices]
            for p in o.data.polygons:
                ctr = ow @ p.center
                t = max(0.0, min(1.0, (ctr.z - 0.15 - pelvis.z) / max(1e-6, neck.z - pelvis.z)))
                a = pelvis.lerp(neck, t)
                a.z = min(a.z, ctr.z - 0.15)
                if (rot @ p.normal).normalized().dot((ctr - a).normalized()) > 0.0:
                    polys.append([base + i for i in p.vertices])
        tree = BVHTree.FromPolygons(pts, polys)
        cw = c.matrix_world
        inv = cw.inverted()
        half = len(c.data.vertices) // 2
        for i in range(half):
            co = cw @ c.data.vertices[i].co
            hit = tree.find_nearest(co, 0.03)
            if hit[0] is None:
                continue
            d = (co - hit[0]).dot(hit[1])
            if d < SHELL_LIFT_M:
                step = hit[1] * (SHELL_LIFT_M - d)
                c.data.vertices[i].co = inv @ (co + step)
                j = i + half
                c.data.vertices[j].co = inv @ (cw @ c.data.vertices[j].co + step)
                moved += 1
        c.data.update()
    return moved


def outward_polys(c, rig):
    """(P2-712 run 4) The faces of a lined skirt garment less its lining and turned edges (a face below the hip cut
    whose normal does not point out from the body's axis): the tuck pushes an inner garment behind the outside of the
    cloth only, and the pyjama under the hem is never pulled up into its edge."""
    # P2-715: a closed shell garment (the dupatta: an outer sheet, then an inner sheet DUPATTA_THICK_M under it, in the
    # authored vertex order) tucks an inner garment behind its outer sheet only: the inner sheet faces the body, and a
    # tuck against it pushed the kameez out through the dupatta
    if c.get('kalesh_shell'):
        half = len(c.data.vertices) // 2
        return [p.index for p in c.data.polygons if max(p.vertices) < half]
    if not c.get('kalesh_skirt'):
        return list(range(len(c.data.polygons)))
    mw = c.matrix_world
    rot = mw.to_3x3()
    bones = rig.data.bones
    hl = rig.matrix_world @ bones['thigh_l'].head_local
    hr = rig.matrix_world @ bones['thigh_r'].head_local
    z_cut = (hl.z + hr.z) / 2 - 0.04 + 0.01
    cx, cy = (hl.x + hr.x) / 2, (hl.y + hr.y) / 2
    out = []
    for p in c.data.polygons:
        ctr = mw @ p.center
        n = (rot @ p.normal).normalized()
        u = Vector((ctr.x - cx, ctr.y - cy, 0.0))
        # the lining (in) and the hem's turned strip (down) below the hip cut; the skirt's outside, and the slits' side
        # strips, stay (without the slit sides the pyjama at an old body's hip came through beside each slit top)
        if ctr.z < z_cut and u.length > 1e-6 and (n.dot(u.normalized()) < -0.05 or n.z < -0.6):
            continue
        out.append(p.index)
    return out


def dress(body, outfit, extra=None, probe=False, keep=None):
    t0 = time.time()
    human, rig = recreate(body['settings'])
    set_neck(rig)
    before = len(evaluated_points(human))
    clothes = []
    for g in outfit['garments']:
        c = HumanService.add_mhclo_asset(g['mhclo'], human, asset_type='Clothes', subdiv_levels=0, material_type='NONE',
                                         set_up_rigging=True, interpolate_weights=True, import_subrig=False, import_weights=True)
        c['kalesh_slot'] = g['slot']
        c['kalesh_id'] = g['id']
        c['kalesh_tex'] = int(g.get('tex', 0))
        if 'layer' in g:
            c['kalesh_layer'] = int(g['layer'])
        if g.get('subdiv'):
            subdivide(c, int(g['subdiv']))
        # P2-707 round 5 (control test, harness/reports/characters/p2-707/control_pipeline_stages.jpg): a raw garment
        # (the tees) keeps MPFB's fit untouched: no hem smoothing, no push, no flare (each tore a rolled sleeve or
        # flared the hem); its poke clearance comes from the skin sunk under it (sink) and the inner garment tucked
        # behind it (tuck)
        c['kalesh_raw'] = bool(g.get('raw'))
        c['kalesh_skirt'] = bool(g.get('skirt'))
        c['kalesh_shell'] = bool(g.get('shell'))
        c['kalesh_collar'] = bool(g.get('collar'))
        if g.get('skirt'):
            # run 4: the cloth hangs from the widest point above it on every body (rehang), then the skirt's weights
            flatten_nipples(c, rig)
            rehang(c, rig)
            skirt_weights(c, rig)
        if not c['kalesh_raw']:
            smooth_hems(c)
            push(c, g['slot'], human)
        clothes.append(c)
    face = [] if probe else add_face(human, outfit.get('face', []))
    tuck(clothes, rig)
    lifted = lift_shell(clothes, rig)
    flared = flare(clothes)
    # the body's shape keys (MPFB's macro targets) are baked into its rest so the masks can be applied
    select_only([human], human)
    if human.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    if probe:
        # round 2: both in the unmasked mesh's indices (main maps the covered set through the masks)
        dele, other = mask_removed(human)
        return covered(human, clothes), shown_deleted(human, clothes, dele - other)
    unmask(human, keep)
    for m in list(human.modifiers):
        if m.type == 'MASK':
            bpy.ops.object.modifier_apply(modifier=m.name)
    removed = 0
    if extra:
        removed = len(extra)
        delete_vertices(human, extra)
    sunk = sink(human, clothes)
    reweighted = transfer_weights(human, clothes, rig)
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
        # round 2 (P2-707): the garment's cloth texture layer rides in the green like a hair style
        paint_slot(c, c['kalesh_slot'], c.get('kalesh_tex', 0))
        # the garment's material slot named by its slot, one surface per garment in Godot
        c.data.materials.clear()
        mat = bpy.data.materials.get('slot_' + c['kalesh_slot']) or bpy.data.materials.new('slot_' + c['kalesh_slot'])
        c.data.materials.append(mat)
        garments.append({'id': c['kalesh_id'], 'slot': c['kalesh_slot'], 'vertices': len(c.data.vertices), 'faces': len(c.data.polygons)})
    face_rows = finish_face(human, face)
    human.data.materials.clear()
    human.data.materials.append(bpy.data.materials.get('slot_skin') or bpy.data.materials.new('slot_skin'))
    # garments that ride a sub-rig would be parented to it; set_up_rigging without a sub-rig parents them to the rig
    for c in clothes + face:
        mw = c.matrix_world.copy()
        c.parent = None
        c.matrix_world = mw
    select_only([human] + clothes + face, human)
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
    return {'id': outfit['id'], 'out': outfit['out'], 'bodyVerticesBefore': before, 'skinVertices': skin, 'coveredRemoved': removed, 'sunk': sunk,
            'reweighted': reweighted, 'flared': flared, 'lifted': lifted,
            'skinRemoved': before - skin, 'vertices': len(human.data.vertices), 'faces': len(human.data.polygons),
            'garments': garments, 'face': face_rows, 'seconds': round(time.time() - t0, 2)}


# P2-705: a part with `tris` is decimated once, before any fitting, into a new .obj and .mhclo (each kept vertex takes the
# reference row of the nearest source vertex), so every body wears the same topology (the blends match vertices by
# index; a decimate after the fit picks its collapses by each body's shape).
# P2-707 round 3 (root cause of the tee's armpit pokes and its torn hems): the collapse moved the hems' vertices and
# thinned them (218 hem vertices of the logo tee to 149), and each kept vertex took its nearest source row unchanged, so
# the fitted cloth sat at the source vertex, not where the decimate put it (two kept vertices on one source row fold a
# face). Now the open edges and their first ring are kept whole (a vertex group the inverted decimate protects), and a
# kept vertex's row takes the move from its source vertex into its offset (the .mhclo offset is in the .obj's axes and
# units, scaled per body like every offset).
# Round 3 (owner on dress_close_mh_male_o6m_front: a chain hangs from the shorts): a garment row's `drop` (m) takes out
# every piece other than its shell whose farthest vertex lies more than that off the shell (a wallet chain, a hanging
# drawstring), in the source mesh, so every body wears one topology; pockets and belt loops lie on the shell and stay.
# Its vertices are deleted, so the nearest source row of each kept vertex stays its own (the decimate's pick).
CHAIN_COPIES = 8
CHAIN_SIZE_DM = 0.3


def drop_loose(o, dist):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    main = main_island(bm)
    bm.faces.ensure_lookup_table()
    verts = [v.co.copy() for v in o.data.vertices]
    tree = BVHTree.FromPolygons(verts, [[v.index for v in bm.faces[i].verts] for i in main])
    seen = set(main)
    gone = set()
    pieces = []
    for f0 in bm.faces:
        if f0.index in seen:
            continue
        part, stack = {f0.index}, [f0]
        while stack:
            f = stack.pop()
            for e in f.edges:
                for h in e.link_faces:
                    if h.index not in part:
                        part.add(h.index)
                        stack.append(h)
        seen |= part
        vs = set(v.index for i in part for v in bm.faces[i].verts)
        far = max((tree.find_nearest(verts[i])[3] or 0.0) for i in vs)
        if far > dist:
            gone |= vs
        pieces.append((len(part), vs))
    # P2-707 round 4 (control: the raw shorts carry a wallet chain, 48 links of 78 faces, each within 0.4 to 2.3 cm of
    # the shell, so the distance test left most of it): a chain is many copies of one small piece. Every piece whose
    # face count CHAIN_COPIES or more pieces share, each under CHAIN_SIZE across, goes too (belt loops are 4 copies).
    by = {}
    for n, vs in pieces:
        by.setdefault(n, []).append(vs)
    for n, group in by.items():
        if len(group) < CHAIN_COPIES:
            continue
        for vs in group:
            lo = Vector((min(verts[i].x for i in vs), min(verts[i].y for i in vs), min(verts[i].z for i in vs)))
            hi = Vector((max(verts[i].x for i in vs), max(verts[i].y for i in vs), max(verts[i].z for i in vs)))
            if (hi - lo).length < CHAIN_SIZE_DM:
                gone |= vs
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index in gone], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    print('MH_DRESS_DROP %d loose vertices off the shell taken out' % len(gone), flush=True)


def _ref_row(line):
    w = line.split()
    if len(w) == 1:
        return [int(w[0])] * 3, [1.0, 0.0, 0.0], [0.0, 0.0, 0.0]
    return [int(x) for x in w[:3]], [float(x) for x in w[3:6]], [float(x) for x in w[6:9]]


def decimate_part(g, out_dir):
    import os
    src = g['mhclo']
    with open(src) as f:
        lines = f.read().split('\n')
    obj_name = next(l.split()[1] for l in lines if l.startswith('obj_file'))
    obj_path = os.path.join(os.path.dirname(src), obj_name)
    clear()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis='NEGATIVE_Z', up_axis='Y')
    o = [x for x in bpy.data.objects if x.type == 'MESH'][0]
    # the source rows are picked by position from the whole source mesh (a dropped piece's rows are never picked)
    orig = [v.co.copy() for v in o.data.vertices]
    if g.get('drop'):
        drop_loose(o, float(g['drop']) * 10.0)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    # garments only: a hair card or the teeth are all open edges
    garment = g.get('slot') in LAYER
    bm = bmesh.new()
    bm.from_mesh(o.data)
    hem = set(v.index for e in bm.edges if e.is_boundary for v in e.verts) if garment else set()
    ring = set(hem)
    for v in bm.verts:
        if v.index in hem:
            ring.update(e.other_vert(v).index for e in v.link_edges)
    bm.free()
    mod = o.modifiers.new('decimate', 'DECIMATE')
    mod.ratio = min(1.0, g['tris'] / float(tris)) if g.get('tris') else 1.0
    mod.use_collapse_triangulate = True
    if ring:
        grp = o.vertex_groups.new(name='kalesh_hem')
        grp.add(list(ring), 1.0, 'REPLACE')
        mod.vertex_group = grp.name
        mod.vertex_group_factor = 1000.0
        mod.invert_vertex_group = True
    select_only([o], o)
    bpy.ops.object.modifier_apply(modifier='decimate')
    # P2-706: a decimated hair card leaves faces of no area and loose vertices that an importer drops, so the .mhclo
    # rows would outnumber the vertices: take them out here
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges[:])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    kd = KDTree(len(orig))
    for i, co in enumerate(orig):
        kd.insert(co, i)
    kd.balance()
    at = next(i for i, l in enumerate(lines) if l.startswith('verts'))
    refs = []
    end = at + 1
    while end < len(lines) and lines[end].strip() and all(_num(x) for x in lines[end].split()):
        refs.append(lines[end])
        end += 1
    me = o.data
    pick = [kd.find(v.co)[1] for v in me.vertices]
    base = os.path.splitext(os.path.basename(src))[0] + '_lo'
    os.makedirs(out_dir, exist_ok=True)
    uv = me.uv_layers.active
    with open(os.path.join(out_dir, base + '.obj'), 'w') as f:
        for v in me.vertices:
            f.write('v %.6f %.6f %.6f\n' % (v.co.x, v.co.z, -v.co.y))
        for loop in me.loops:
            u = uv.data[loop.index].uv if uv else (0.0, 0.0)
            f.write('vt %.6f %.6f\n' % (u[0], u[1]))
        for p in me.polygons:
            f.write('f ' + ' '.join('%d/%d' % (me.loops[li].vertex_index + 1, li + 1) for li in p.loop_indices) + '\n')
    head = [('obj_file %s.obj' % base) if l.startswith('obj_file') else l for l in lines[:at]]
    head = [l for l in head if not l.startswith('material')]
    rows = []
    for v, i in zip(me.vertices, pick):
        if not garment:
            rows.append(refs[i])
            continue
        vs, ws, d = _ref_row(refs[i])
        m = v.co - orig[i]
        # Blender (x, -z, y) of the .obj's (x, y, z): the move in the .obj's axes
        d = [d[0] + m.x, d[1] + m.z, d[2] - m.y]
        rows.append('%d %d %d %.6f %.6f %.6f %.6f %.6f %.6f' % (vs[0], vs[1], vs[2], ws[0], ws[1], ws[2], d[0], d[1], d[2]))
    with open(os.path.join(out_dir, base + '.mhclo'), 'w') as f:
        f.write('\n'.join(head + [lines[at]] + rows + lines[end:]))
    out = dict(g)
    out['mhclo'] = os.path.join(out_dir, base + '.mhclo')
    out['tris'] = 0
    out['trisSource'] = tris
    return out


def _num(x):
    try:
        float(x)
        return True
    except ValueError:
        return False


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    with open(argv[0]) as f:
        job = json.load(f)
    # the decimated face parts, made once for every body (see decimate_part)
    lo = {}
    for body in job['bodies']:
        for o in body.get('outfits', []):
            parts = []
            for g in o.get('face', []):
                if g.get('tris'):
                    if g['id'] not in lo:
                        lo[g['id']] = decimate_part(g, job['faceDir'])
                    parts.append(lo[g['id']])
                else:
                    parts.append(g)
            o['face'] = parts
    # P2-707 round 2: a garment with `tris` (a dense pack mesh) is decimated once the same way, before every fit and probe
    glo = {}

    def lo_garments(gs):
        out = []
        for g in gs:
            if g.get('tris') or g.get('drop'):
                if g['id'] not in glo:
                    glo[g['id']] = decimate_part(g, job['faceDir'])
                out.append(glo[g['id']])
            else:
                out.append(g)
        return out
    for body in job['bodies']:
        for o in body.get('outfits', []):
            o['garments'] = lo_garments(o['garments'])
    for probe in job.get('cover', {}).values():
        probe['outfit']['garments'] = lo_garments(probe['outfit']['garments'])
    # pass 1: the covered skin of each outfit on every body of the delivery, intersected, kept conservative
    extra = {}
    keeps = {}
    t1 = time.time()
    for oid, probe in job.get('cover', {}).items():
        votes = {}
        shown = {}
        for b in probe['bodies']:
            cov, sh = dress(b, probe['outfit'], probe=True)
            for i in cov:
                votes[i] = votes.get(i, 0) + 1
            for i in sh:
                shown[i] = shown.get(i, 0) + 1
        need = math.ceil(COVER_SHARE * len(probe['bodies']))
        keep = set(i for i, n in shown.items() if n >= math.ceil(KEEP_SHARE * len(probe['bodies'])))
        keeps[oid] = keep
        human, rig = recreate(probe['bodies'][0]['settings'])
        for g in probe['outfit']['garments']:
            HumanService.add_mhclo_asset(g['mhclo'], human, asset_type='Clothes', subdiv_levels=0, material_type='NONE',
                                         set_up_rigging=False, import_subrig=False, import_weights=False)
        select_only([human], human)
        if human.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        # the covered votes are unmasked indices: kept through the masks (with `keep` taken out of them) by rank
        dele, other = mask_removed(human)
        gone = (dele - keep) | other
        rank = {}
        for i in range(len(human.data.vertices)):
            if i not in gone:
                rank[i] = len(rank)
        common = set(rank[i] for i, n in votes.items() if n >= need and i in rank)
        unmask(human, keep)
        for m in list(human.modifiers):
            if m.type == 'MASK':
                bpy.ops.object.modifier_apply(modifier=m.name)
        if len(human.data.vertices) != len(rank):
            raise RuntimeError('cover %s: %d vertices after the masks, %d by rank' % (oid, len(human.data.vertices), len(rank)))
        extra[oid] = conservative(human.data, common or set())
        print('MH_DRESS_COVER %s %d covered on %d or more of %d bodies, %d removed; %d kept out of the delete groups (they show)' % (oid, len(common), need, len(probe['bodies']), len(extra[oid]), len(keep)), flush=True)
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
            row['outfits'] = [dress(body, o, extra.get(o['id']), keep=keeps.get(o['id'])) for o in body.get('outfits', [])]
        except Exception as e:  # one body that fails is a fail row, not a crash of the run
            import traceback
            row['error'] = '%s: %s' % (type(e).__name__, e)
            row['trace'] = traceback.format_exc()[-1500:]
        row['seconds'] = round(time.time() - t0, 2)
        rows.append(row)
        print('MH_DRESS_BODY %s' % json.dumps({k: row.get(k) for k in ('name', 'gapMm', 'error', 'seconds')}), flush=True)
    with open(argv[1], 'w') as f:
        json.dump({'rows': rows, 'cover': {k: len(v) for k, v in extra.items()}, 'kept': {k: len(v) for k, v in keeps.items()}, 'coverSeconds': cover_s}, f)
    print('MH_DRESS_DONE %d' % len(rows))


main()
