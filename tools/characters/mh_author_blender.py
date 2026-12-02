# Garment authoring, the Blender half (P2-712, plan P2-697 step 13). Run by tools/characters/mh_dress.mjs --author,
# never by hand:  blender -b -P tools/characters/mh_author_blender.py -- <job.json> <out.json>
# Needs MPFB 2.0.18 as the Blender extension bl_ext.blender_org.mpfb (like mh_dress_blender.py).
# The job: {settings (the manifest's settings of the body it is authored on), garments: [{id, kind, dir, name, author,
# licence, m (metres a UV unit spans)}]}. Per garment: the body is made with MPFB (HumanService.create_human with the
# settings), a mesh is shaped over it from its own skin (the region the garment covers, cut by planes at its openings,
# eased off the skin, a kurta's lower half hung straight from the chest and lofted to the knee with side slits) with a
# turned hem band at each opening, given a cylinder UV layout (one metre scale for every island), and written as an
# MPFB garment with ClothesService.create_mhclo_from_clothes_matching (its .obj and .mhclo, the delete group of the
# skin well inside it), so mh_dress.mjs fits it to every body like a pack item. The maps are painted in Node
# (tools/characters/mh_author.mjs) from the layout this prints. Blender's axes: +X the body's left, -Y its front, +Z up.
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService
from bl_ext.blender_org.mpfb.services.clothesservice import ClothesService
from bl_ext.blender_org.mpfb.services.objectservice import ObjectService

TORSO = ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'neck_01')
ARM = ('upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r')
LEG = ('pelvis', 'thigh_l', 'calf_l', 'thigh_r', 'calf_r')
# the band turned in at an opening (m up from its edge, m in from the face): the hem reads as cloth with a thickness
HEM_BAND_M = 0.03
HEM_IN_M = 0.004


def macro(settings):
    m = TargetService.get_default_macro_info_dict()
    for k in ('gender', 'age', 'muscle', 'weight', 'height', 'proportions', 'cupsize', 'firmness'):
        if k in settings:
            m[k] = float(settings[k])
    return m


def make_body(settings):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    human = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
                                      feet_on_ground=True, scale=0.1, macro_detail_dict=macro(settings))
    rig = HumanService.add_builtin_rig(human, 'game_engine')
    return human, rig


def rest_points(human):
    """World positions of every vertex of the body (shape keys mixed, no mask or armature), in the mesh's order."""
    saved = [(m, m.show_viewport) for m in human.modifiers]
    for m, _ in saved:
        m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get()
    ev = human.evaluated_get(dg)
    me = ev.to_mesh()
    pts = [human.matrix_world @ v.co for v in me.vertices]
    nrm = [(human.matrix_world.to_3x3() @ v.normal).normalized() for v in me.vertices]
    ev.to_mesh_clear()
    for m, s in saved:
        m.show_viewport = s
    return pts, nrm


def dominant(human):
    """The bone of the largest weight of every body vertex ('' for a helper or a vertex outside the body group)."""
    names = {g.index: g.name for g in human.vertex_groups}
    body = human.vertex_groups['body'].index
    out = []
    for v in human.data.vertices:
        gs = {names[g.group]: g.weight for g in v.groups}
        if body not in [g.group for g in v.groups] or any(k.startswith('helper') or k == 'genitals' for k in gs):
            out.append('')
            continue
        bones = [(w, k) for k, w in gs.items() if k in TORSO + ARM + LEG + ('head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r')]
        out.append(max(bones)[1] if bones else '')
    return out


def bone(rig, name):
    return rig.matrix_world @ rig.data.bones[name].head_local


def region_mesh(human, pts, keep):
    """A bmesh of the body faces whose vertices are all in `keep` (positions `pts`), with each vertex's body index."""
    bm = bmesh.new()
    src = bm.verts.layers.int.new('src')
    vmap = {}
    for i in sorted(keep):
        v = bm.verts.new(pts[i])
        v[src] = i
        vmap[i] = v
    for p in human.data.polygons:
        if all(i in vmap for i in p.vertices):
            bm.faces.new([vmap[i] for i in p.vertices])
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    return bm, src


def cut(bm, co, no):
    """Cuts `bm` by the plane (co, no) and removes everything on the side `no` points to; a new vertex on the cut takes
    the body index of an old neighbour."""
    src = bm.verts.layers.int.get('src')
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    old = set(bm.verts)
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True, dist=1e-5)
    for v in bm.verts:
        if v not in old:
            ns = [e.other_vert(v) for e in v.link_edges if e.other_vert(v) in old]
            v[src] = min(ns, key=lambda n: (n.co - v.co).length)[src] if ns else -1


def largest_island(bm):
    seen = set()
    best = []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, island = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            island.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        if len(island) > len(best):
            best = island
    keep = set(best)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')


def boundary_loops(bm):
    """The open edge loops of `bm` as ordered vertex lists."""
    edges = [e for e in bm.edges if e.is_boundary]
    nxt = {}
    for e in edges:
        a, b = e.verts
        nxt.setdefault(a, []).append(b)
        nxt.setdefault(b, []).append(a)
    loops, used = [], set()
    for start in list(nxt):
        if start in used:
            continue
        loop, prev, cur = [start], None, start
        used.add(start)
        while True:
            cands = [x for x in nxt[cur] if x is not prev and x not in used]
            if not cands:
                break
            prev, cur = cur, cands[0]
            used.add(cur)
            loop.append(cur)
        loops.append(loop)
    return loops


def into_surface(v):
    """The direction from an open edge vertex into its garment, in the surface (from the edge toward its faces)."""
    c = Vector((0, 0, 0))
    for f in v.link_faces:
        c += f.calc_center_median()
    d = c / max(1, len(v.link_faces)) - v.co
    n = v.normal
    d -= n * d.dot(n)
    return d.normalized() if d.length > 1e-9 else Vector((0, 0, 1))


def hem_band(bm, loop, up=None, closed=True):
    """A band turned in at an open edge: a ring HEM_IN_M inside each edge vertex and one HEM_BAND_M further into the
    garment (`up`, else each vertex's own direction into its faces), faced so it shows from inside. Returns the faces."""
    n = len(loop)
    bm.normal_update()
    nrms = [v.normal.copy() for v in loop]
    ups = up or [into_surface(v) for v in loop]
    inner0, inner1 = [], []
    src = bm.verts.layers.int.get('src')
    for v, u, nrm in zip(loop, ups, nrms):
        inner0.append(bm.verts.new(v.co - nrm * HEM_IN_M))
        inner1.append(bm.verts.new(v.co - nrm * HEM_IN_M + u * HEM_BAND_M))
        if src is not None:
            inner0[-1][src] = -1
            inner1[-1][src] = -1
    faces = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k, quad in enumerate(((loop[i], loop[j], inner0[j], inner0[i]), (inner0[i], inner0[j], inner1[j], inner1[i]))):
            try:
                f = bm.faces.new(quad)
            except ValueError:
                continue
            f.normal_update()
            # the turned edge faces out of the opening (-up), the inner band in toward the body (-normal)
            want = -(ups[i] + ups[j]) if k == 0 else -(nrms[i] + nrms[j])
            if f.normal.dot(want) < 0:
                f.normal_flip()
            faces.append(f)
    return faces


def hull2(pts):
    """The 2D convex hull (counter clockwise) of [(x, y)] points (monotone chain)."""
    pts = sorted(set(pts))
    if len(pts) < 3:
        return pts
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]


def hull_radius(hull, d):
    """The distance from the origin to the hull (containing the origin) along the unit 2D direction d (0 if missed)."""
    best = 0.0
    n = len(hull)
    for i in range(n):
        a, b = hull[i], hull[(i + 1) % n]
        e = (b[0] - a[0], b[1] - a[1])
        den = d[0] * e[1] - d[1] * e[0]
        if abs(den) < 1e-12:
            continue
        t = (a[0] * e[1] - a[1] * e[0]) / den
        s = (a[0] * d[1] - a[1] * d[0]) / den
        if t > 0 and -1e-6 <= s <= 1 + 1e-6:
            best = max(best, t)
    return best


def convex_slabs(verts, centre, slab=0.02, add=0.0):
    """Run 2 (the back centre crease and the hip dimples of run 1): cloth bridges the hollows of the body (the
    gluteal cleft, the sacral dimples, the inside of the ankle), so every vertex of `verts` is pushed out to the 2D
    convex hull of its z slab (`slab` m, about `centre` (x, y)) plus `add` m, never pulled in."""
    by = {}
    for v in verts:
        by.setdefault(int(math.floor(v.co.z / slab)), []).append(v)
    moved = 0
    for k, vs in by.items():
        ring = [w for kk in (k - 1, k, k + 1) for w in by.get(kk, [])]
        c = centre((k + 0.5) * slab) if callable(centre) else centre
        h = hull2([(w.co.x - c[0], w.co.y - c[1]) for w in ring])
        if len(h) < 3:
            continue
        for v in vs:
            dx, dy = v.co.x - c[0], v.co.y - c[1]
            r = math.hypot(dx, dy)
            if r < 1e-6:
                continue
            want = hull_radius(h, (dx / r, dy / r)) + add
            if want > r:
                v.co.x, v.co.y = c[0] + dx / r * want, c[1] + dy / r * want
                moved += 1
    return moved


def even_hem(loop, centre, up_z=True):
    """Run 2 (the ragged pyjama hems of run 1): an open hem loop made level (its mean z) and round: each vertex at its
    slab hull's radius about `centre`, its radius then averaged with its neighbours twice."""
    z = sum(v.co.z for v in loop) / len(loop)
    h = hull2([(v.co.x - centre[0], v.co.y - centre[1]) for v in loop])
    n = len(loop)
    rs = []
    for v in loop:
        dx, dy = v.co.x - centre[0], v.co.y - centre[1]
        r = math.hypot(dx, dy) or 1e-6
        rs.append((dx / r, dy / r, max(r, hull_radius(h, (dx / r, dy / r)) if len(h) >= 3 else r)))
    rad = [x[2] for x in rs]
    for _ in range(2):
        rad = [(rad[(i - 1) % n] + 2 * rad[i] + rad[(i + 1) % n]) / 4 for i in range(n)]
    for v, (ux, uy, _), r in zip(loop, rs, rad):
        v.co.x, v.co.y = centre[0] + ux * r, centre[1] + uy * r
        if up_z:
            v.co.z = z


def orient_like_body(bm, src, nrm):
    """Makes the faces consistent and pointing away from the body (as the body's own normals at the region vertices)."""
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    score = sum(v.normal.dot(nrm[v[src]]) for v in bm.verts if 0 <= v[src] < len(nrm))
    if score < 0:
        for f in bm.faces:
            f.normal_flip()
    bm.normal_update()


def ease_out(bm, src, dom, amount):
    """Moves every vertex along its normal by amount(bone, co)."""
    bm.normal_update()
    moves = [(v, v.normal.copy() * amount(dom[v[src]] if v[src] >= 0 else '', v.co)) for v in bm.verts]
    for v, d in moves:
        v.co += d


def fill_dips(bm, verts, iters):
    """Run 3 (orchestrator at 2 m: the nipples and pecs read through the kurta): cloth spans a body's bumps, so a vertex
    whose neighbours stand further out (a dip around a bump) moves out to their mean; a vertex is never pulled in, open
    edges stay."""
    vs = [v for v in verts if not v.is_boundary and v.link_edges]
    for _ in range(iters):
        bm.normal_update()
        moves = []
        for v in vs:
            c = Vector((0, 0, 0))
            for e in v.link_edges:
                c += e.other_vert(v).co
            c /= len(v.link_edges)
            if (c - v.co).dot(v.normal) > 0:
                moves.append((v, c))
        for v, c in moves:
            v.co = v.co.lerp(c, 0.7)
    bm.normal_update()


def body_tree(human, pts, dom):
    """A BVH of the body's skin faces (no helper, no hand or head), for the clearance check of a garment."""
    from mathutils.bvhtree import BVHTree
    skin = {i for i, b in enumerate(dom) if b and not b.startswith('hand') and b != 'head'}
    polys = [list(p.vertices) for p in human.data.polygons if all(i in skin for i in p.vertices)]
    return BVHTree.FromPolygons(pts, polys)


def smooth_body_tree(human, pts, dom, iters=8):
    """Run 4 (orchestrator at 2 m: nipple dimples on the kurta's front): the clearance a settle lifts the cloth to was
    measured from the skin itself, so the cloth stood 10 mm off each nipple's tip and showed it as a small peak with a
    crease round it. Cloth spans the chest's small bumps: the torso's skin (TORSO bones) is smoothed `iters` times
    (Laplacian, half a step) before the tree is built; the arms and legs keep their own skin. A convex torso shrinks
    about 2 mm, inside the 10 mm clearance."""
    from mathutils.bvhtree import BVHTree
    skin = {i for i, b in enumerate(dom) if b and not b.startswith('hand') and b != 'head'}
    soft = {i for i in skin if dom[i] in TORSO}
    adj = {i: [] for i in soft}
    for e in human.data.edges:
        a, b = e.vertices
        if a in adj and b in skin:
            adj[a].append(b)
        if b in adj and a in skin:
            adj[b].append(a)
    sp = [p.copy() for p in pts]
    for _ in range(iters):
        new = {}
        for i, ns in adj.items():
            if ns:
                c = Vector((0, 0, 0))
                for j in ns:
                    c += sp[j]
                new[i] = sp[i].lerp(c / len(ns), 0.5)
        for i, c in new.items():
            sp[i] = c
    polys = [list(p.vertices) for p in human.data.polygons if all(i in skin for i in p.vertices)]
    return BVHTree.FromPolygons(sp, polys)


# Run 4 (orchestrator at 2 m: pale fragments along the slit edges and at the hem corners): the skirt was one sided
# (the crowd body culls back faces) and its hem bands covered only 3 cm inside each edge, so where the stride opened a
# slit, or a corner turned, the eye looked through the cloth's inside at the pyjama. The skirt now has a lining: every
# skirt face doubled LINING_IN_M inside, facing the body, joined to the outer face by a turned edge strip along the hem
# and both sides of each slit (the cloth's thickness, facing out of the opening). Its vertices carry DETAIL_SRC so its
# open top (inside, at the hip cut) is not an opening of the garment.
LINING_IN_M = 0.004


def lining(bm, faces, walk, closed, ups):
    """Doubles `faces` LINING_IN_M inside (reversed, facing the body) and joins the open `walk` (the skirt's hem and
    slits) to its twin by a strip facing out of the opening (-`ups`). Returns (lining faces, strip faces)."""
    src = bm.verts.layers.int.get('src')
    bm.normal_update()
    fs = [f for f in faces if f.is_valid]
    twin = {}
    for f in fs:
        for v in f.verts:
            if v not in twin:
                nv = bm.verts.new(v.co - v.normal * LINING_IN_M)
                nv[src] = DETAIL_SRC
                twin[v] = nv
    inner = []
    for f in fs:
        try:
            inner.append(bm.faces.new([twin[v] for v in reversed(list(f.verts))]))
        except ValueError:
            pass
    strip = []
    n = len(walk)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        a, b = walk[i], walk[j]
        if a not in twin or b not in twin:
            continue
        try:
            q = bm.faces.new((a, b, twin[b], twin[a]))
        except ValueError:
            continue
        q.normal_update()
        if q.normal.dot(-(ups[i] + ups[j])) < 0:
            q.normal_flip()
        strip.append(q)
    bm.normal_update()
    return inner, strip


def hang_down(verts, centre, z_top, z_low, bins=72, slice_m=0.01):
    """Cloth hangs from the widest point above it: each vertex of `verts` between z_low and z_top stands at least as
    far from `centre` (x, y) as the farthest of `verts` above it (up to z_top) in its direction (`bins` directions,
    `slice_m` slices; the move eased over the neighbouring directions). Returns the vertices moved."""
    cx, cy = centre
    vs = [v for v in verts if z_low <= v.co.z <= z_top]
    cell = lambda co: (int(((math.atan2(co.y - cy, co.x - cx) + math.pi) / (2 * math.pi)) * bins) % bins, int(math.floor((z_top - co.z) / slice_m)))
    rmax = {}
    for v in vs:
        k = cell(v.co)
        rmax[k] = max(rmax.get(k, 0.0), math.hypot(v.co.x - cx, v.co.y - cy))
    if not rmax:
        return 0
    # a point peak (the nipples' dense skin) is taken back to the median of its neighbouring cells first, so the
    # cloth does not hang a cone from it (mh_dress_blender.py rehang does the same on every body)
    for v in vs:
        b, k = cell(v.co)
        if k * slice_m > 0.14:
            continue
        near = sorted(rmax[(bb % bins, kk)] for bb in range(b - 3, b + 4) for kk in (k - 1, k, k + 1) if (bb % bins, kk) in rmax)
        ref = near[len(near) // 2] + 0.0015
        u = Vector((v.co.x - cx, v.co.y - cy, 0.0))
        if u.length > ref:
            u.normalize()
            v.co.x, v.co.y = cx + u.x * ref, cy + u.y * ref
    rmax = {}
    for v in vs:
        k = cell(v.co)
        rmax[k] = max(rmax.get(k, 0.0), math.hypot(v.co.x - cx, v.co.y - cy))
    depth = max(k[1] for k in rmax) + 1
    delta = {}
    for b in range(bins):
        env = 0.0
        for k in range(depth):
            r = rmax.get((b, k))
            if r is None:
                continue
            env = max(env, r)
            delta[(b, k)] = env - r
    moved = 0
    for v in vs:
        b, k = cell(v.co)
        ds = [delta[(bb % bins, k)] for bb in (b - 1, b, b + 1) if (bb % bins, k) in delta]
        d = (delta.get((b, k), 0.0) * 2 + sum(ds)) / (2 + len(ds))
        u = Vector((v.co.x - cx, v.co.y - cy, 0.0))
        if d < 5e-4 or u.length < 1e-6:
            continue
        v.co += u.normalized() * d
        moved += 1
    return moved


def relax(bm, verts, iters, tree, clear):
    """Laplacian smoothing (half a step, open edges held) of `verts` only, then each lifted to `clear` m off the skin
    of `tree` where it came closer."""
    vs = [v for v in verts if not v.is_boundary and v.link_edges]
    for _ in range(iters):
        new = {}
        for v in vs:
            c = Vector((0, 0, 0))
            for e in v.link_edges:
                c += e.other_vert(v).co
            new[v] = v.co.lerp(c / len(v.link_edges), 0.5)
        for v, c in new.items():
            v.co = c
    for v in vs:
        hit = tree.find_nearest(v.co)
        if hit[0] is not None:
            h = (v.co - hit[0]).dot(hit[1])
            if h < clear:
                v.co += hit[1] * (clear - h)
    bm.normal_update()
    return len(vs)


def settle(bm, tree, iters, clear, keep_z=None):
    """Cloth does not show the muscles under it: the garment is smoothed (Laplacian, open edges held) and then every
    vertex is lifted to `clear` m off the skin along the skin's normal where it came closer, twice."""
    bm.normal_update()
    edge = {v for v in bm.verts if v.is_boundary}
    for rnd in range(2):
        for _ in range(iters):
            new = {}
            for v in bm.verts:
                if v in edge or not v.link_edges:
                    continue
                c = Vector((0, 0, 0))
                for e in v.link_edges:
                    c += e.other_vert(v).co
                c /= len(v.link_edges)
                new[v] = v.co.lerp(c, 0.5)
            for v, c in new.items():
                v.co = c
        for v in bm.verts:
            hit = tree.find_nearest(v.co)
            if hit[0] is None:
                continue
            p, n = hit[0], hit[1]
            h = (v.co - p).dot(n)
            if h < clear:
                v.co += n * (clear - h)
    bm.normal_update()


# ---------------------------------------------------------------------------------------------------------------- kurta
# Run 3 (orchestrator at 2 m: a wide boat neck with no collar, a placket only painted): the band collar stands
# COLLAR_H_M on the neck's opening, leaning COLLAR_IN_M in to hug the neck, lower at the front (COLLAR_FRONT of its
# height within about 13 degrees of the front middle, where its two ends meet over the placket). The placket is a strip
# PLACKET_W_M wide and PLACKET_L_M long down the front middle, PLACKET_RISE_M proud of the kurta with its side walls sunk
# PLACKET_SINK_M into it (no gap shows when the body bends), with BUTTONS round buttons (BUTTON_R_M) on it.
COLLAR_H_M = 0.032
COLLAR_IN_M = 0.004
COLLAR_FRONT = 0.45
PLACKET_W_M = 0.032
PLACKET_L_M = 0.24
PLACKET_RISE_M = 0.0028
PLACKET_SINK_M = 0.002
BUTTONS = (0.045, 0.115, 0.185)
BUTTON_R_M = 0.0048
# a body index for the detail pieces (placket, buttons): not a body vertex, and its open edges are not openings
DETAIL_SRC = -2


def collar(bm, src, g):
    """A band collar standing on the highest open loop (the neck's opening), faced outward. Returns {zNeckFront,
    collarH, collarVerts}."""
    loops = boundary_loops(bm)
    neck = max(loops, key=lambda l: sum(v.co.z for v in l) / len(l))
    n = len(neck)
    cx = sum(v.co.x for v in neck) / n
    cy = sum(v.co.y for v in neck) / n
    h0 = float(g.get('collar_h', COLLAR_H_M))
    front = min(neck, key=lambda v: v.co.y)
    tops = []
    for v in neck:
        a = math.atan2(v.co.x - cx, -(v.co.y - cy))
        h = h0 * (1 - COLLAR_FRONT * math.exp(-(a / 0.22) ** 2))
        d = Vector((cx - v.co.x, cy - v.co.y, 0))
        d = d.normalized() if d.length > 1e-6 else Vector((0, 0, 0))
        t = bm.verts.new(v.co + Vector((0, 0, h)) + d * COLLAR_IN_M)
        t[src] = -1
        tops.append(t)
    closed = neck[0] in [x for e in neck[-1].link_edges for x in e.verts]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        try:
            f = bm.faces.new((neck[i], neck[j], tops[j], tops[i]))
        except ValueError:
            continue
        f.normal_update()
        c = f.calc_center_median()
        if f.normal.dot(Vector((c.x - cx, c.y - cy, 0))) < 0:
            f.normal_flip()
    bm.normal_update()
    return {'zNeckFront': front.co.z, 'collarH': h0, 'collarVerts': n}


def placket(bm, src, z_front, g):
    """The raised placket and its buttons down the front middle from the neckline, laid on the kurta's front surface
    by rays from the front. Returns {placketTris}."""
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromBMesh(bm)
    w = PLACKET_W_M / 2
    rows = 10
    z0 = z_front - 0.006

    def hit(x, z):
        loc, nrm, _, _ = tree.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
        if loc is None:
            return None, None
        return loc, (nrm if nrm.y < 0 else -nrm)

    def vert(co):
        v = bm.verts.new(co)
        v[src] = DETAIL_SRC
        return v
    grid = []
    for k in range(rows + 1):
        z = z0 - PLACKET_L_M * k / rows
        row = []
        for x, rise in ((-w, -PLACKET_SINK_M), (-w, PLACKET_RISE_M), (0.0, PLACKET_RISE_M + 0.0004), (w, PLACKET_RISE_M), (w, -PLACKET_SINK_M)):
            p, nr = hit(x, z)
            if p is None:
                row = None
                break
            row.append(vert(p + nr * rise))
        if row is None:
            break
        grid.append(row)

    def face(vs, out):
        f = bm.faces.new(vs)
        f.normal_update()
        if f.normal.dot(out) < 0:
            f.normal_flip()
    for a, b in zip(grid, grid[1:]):
        for i in range(4):
            out = Vector((-1, 0, 0)) if i == 0 else (Vector((1, 0, 0)) if i == 3 else Vector((0, -1, 0)))
            face((a[i], a[i + 1], b[i + 1], b[i]), out)
    if len(grid) >= 2:
        face(tuple(grid[0]), Vector((0, 0, 1)))
        face(tuple(grid[-1]), Vector((0, 0, -1)))
    # the buttons: a disc on the placket, its side sunk into it
    for bz in BUTTONS:
        p, nr = hit(0.0, z0 - bz)
        if p is None:
            continue
        ax = nr.cross(Vector((0, 0, 1))).normalized()
        ay = nr.cross(ax).normalized()
        top, foot = [], []
        for k in range(8):
            a = 2 * math.pi * k / 8
            r = ax * math.cos(a) + ay * math.sin(a)
            top.append(vert(p + nr * (PLACKET_RISE_M + 0.0022) + r * BUTTON_R_M))
            foot.append(vert(p + nr * (PLACKET_RISE_M - 0.001) + r * (BUTTON_R_M + 0.0004)))
        face(tuple(top), nr)
        for k in range(8):
            j = (k + 1) % 8
            c = (top[k].co + top[j].co) / 2 - p
            face((foot[k], foot[j], top[j], top[k]), c - nr * c.dot(nr))
    bm.normal_update()
    return {'placketRows': len(grid), 'buttons': len(BUTTONS)}


def kurta(human, rig, pts, dom, g):
    hip = bone(rig, 'thigh_l')
    knee = bone(rig, 'calf_l')
    neck = bone(rig, 'neck_01')
    z_cut = hip.z - 0.04
    z_hem = knee.z + float(g.get('hem_over_knee', 0.0))
    z_chest = bone(rig, 'spine_03').z + 0.12
    keep = {i for i, b in enumerate(dom) if b in TORSO + ARM and pts[i].z > z_cut - 0.05}
    bm, src = region_mesh(human, pts, keep)
    cut(bm, Vector((0, 0, z_cut)), Vector((0, 0, -1)))
    # the neckline: lower at the front (-Y) than at the back. Run 3 (orchestrator at 2 m: a wide boat neck): the plane
    # at the neck's base, so the opening is the neck's own round and the band collar stands on it
    # P2-715: a kameez's neckline is a woman's round scoop (neck_tilt: how much lower the front runs than the back)
    cut(bm, Vector((0, neck.y, neck.z + float(g.get('neck_over_base', 0.0)))), Vector((0, -float(g.get('neck_tilt', 0.3)), 1)).normalized())
    for s in ('l', 'r'):
        el, wr = bone(rig, 'lowerarm_' + s), bone(rig, 'hand_' + s)
        d = (wr - el).normalized()
        cut(bm, wr - d * float(g.get('cuff_above_wrist', 0.03)), d)
    largest_island(bm)
    for v in bm.verts:
        if v[src] < 0 or v[src] >= len(dom):
            v[src] = -1
    # ease: the sleeves loose (a kurta's), the yoke close; the torso under the chest hangs straight from the chest
    def amount(b, co):
        if b.startswith('lowerarm'):
            return float(g.get('ease_lowerarm', 0.022))
        if b.startswith('upperarm'):
            return float(g.get('ease_upperarm', 0.018))
        if b.startswith('clavicle') or b == 'neck_01':
            return 0.006
        # run 3: the chest stands further off, so the smoothing takes the pecs and nipples out of the cloth
        return 0.016 if co.z > z_chest else 0.016
    ease_out(bm, src, dom, amount)
    # hang: below the chest a torso vertex stands as far from the body's axis as the farthest torso vertex above it (up
    # to the chest) in its direction, plus the hang ease, so the cloth falls from the chest and the belly, not into the waist
    bins = 72
    axis_y = sum(v.co.y for v in bm.verts) / max(1, len(bm.verts))
    ang = lambda co: int(((math.atan2(co.y - axis_y, co.x) + math.pi) / (2 * math.pi)) * bins) % bins
    torso = [v for v in bm.verts if v[src] >= 0 and dom[v[src]] in TORSO and v.co.z <= z_chest + 0.05]
    by_bin = {}
    for v in torso:
        by_bin.setdefault(ang(v.co), []).append(v)
    hang = {}
    for b, vs in by_bin.items():
        vs.sort(key=lambda v: -v.co.z)
        best = 0.0
        for v in vs:
            r = math.hypot(v.co.x, v.co.y - axis_y)
            best = max(best, r)
            hang[v] = best
    # the envelope is blurred across its neighbours (a bin's own max read as a zigzag at the waist)
    for v in list(hang):
        b = ang(v.co)
        near = [hang[w] for k in (-2, -1, 0, 1, 2) for w in by_bin.get((b + k) % bins, []) if abs(w.co.z - v.co.z) < 0.03 and w in hang]
        hang[v] = sum(near) / len(near) if near else hang[v]
    for v, r in hang.items():
        if v.co.z < z_chest:
            d = Vector((v.co.x, v.co.y - axis_y, 0))
            if d.length > 1e-6:
                rr = max(d.length, r + 0.004)
                d.normalize()
                v.co.x, v.co.y = d.x * rr, axis_y + d.y * rr
    convex_slabs([v for v in bm.verts if v[src] >= 0 and dom[v[src]] in TORSO and v.co.z < z_chest], (0.0, axis_y), add=0.002)
    # run 3: the chest too (the sternum's hollow and the crease under the pecs bridged), below the shoulders' slope
    convex_slabs([v for v in bm.verts if v[src] >= 0 and dom[v[src]] in TORSO and z_chest <= v.co.z < neck.z - 0.07], (0.0, axis_y), add=0.0)
    bm.normal_update()
    # the skirt: rings lofted from the hip edge to the hem, a little A-line, never inside the legs' envelope plus ease
    loops = boundary_loops(bm)
    hip_loop = min(loops, key=lambda l: sum(v.co.z for v in l) / len(l))
    # the loop keeps its walk order along the cut's edges (sorting by angle crossed faces where the cut doubles back)
    legs = [pts[i] for i, b in enumerate(dom) if b in ('thigh_l', 'thigh_r', 'calf_l', 'calf_r')]
    rings = int(g.get('skirt_rings', 9))
    flare = float(g.get('flare', 0.10))
    slit_top = z_cut - float(g.get('slit_below_hip', 0.06))
    n = len(hip_loop)
    # the slit columns: the loop vertices nearest the body's sides (+X and -X)
    s_a = min(range(n), key=lambda i: abs(math.atan2(hip_loop[i].co.y - axis_y, hip_loop[i].co.x)))
    s_b = min(range(n), key=lambda i: abs(abs(math.atan2(hip_loop[i].co.y - axis_y, hip_loop[i].co.x)) - math.pi))
    # run 3 (a pleat at the back centre's hem): the hip cut doubles back in the gluteal cleft, so two walk neighbours
    # there pointed one way and their rings folded. The ring directions are the walk's angles made monotonic and
    # eased with their neighbours; the radii are eased the same way
    angs = [math.atan2(v.co.y - axis_y, v.co.x) for v in hip_loop]
    un = [angs[0]]
    for a in angs[1:]:
        d = (a - un[-1] + math.pi) % (2 * math.pi) - math.pi
        un.append(un[-1] + d)
    sgn = 1.0 if un[-1] - un[0] + ((angs[0] - angs[-1] + math.pi) % (2 * math.pi) - math.pi) >= 0 else -1.0
    mono = [un[0]]
    for a in un[1:]:
        mono.append(a if (a - mono[-1]) * sgn > 1e-3 else mono[-1] + sgn * 1e-3)
    for _ in range(3):
        mono = [mono[0]] + [(mono[i - 1] + 2 * mono[i] + mono[i + 1]) / 4 for i in range(1, n - 1)] + [mono[-1]]
    dirs = [Vector((math.cos(a), math.sin(a), 0)) for a in mono]
    r0s = [math.hypot(v.co.x, v.co.y - axis_y) for v in hip_loop]
    for _ in range(3):
        r0s = [max(r0s[i], (r0s[i - 1] + 2 * r0s[i] + r0s[(i + 1) % n]) / 4) for i in range(n)]
    prev = list(hip_loop)
    prev_split = {}
    skirt_faces = []
    for k in range(1, rings + 1):
        t = k / rings
        z = z_cut + (z_hem - z_cut) * t
        slab = [p for p in legs if abs(p.z - z) < 0.03]
        env = [0.0] * bins
        for p in slab:
            b = ang(p)
            env[b] = max(env[b], math.hypot(p.x, p.y - axis_y))
        ring = []
        # run 3: a narrow slit (it read as a torn hole at 1.2 to 1.8 cm): its two hemmed edges stand 2 to 4 mm apart
        gap = float(g.get('slit_gap', 0.0015)) * (0.8 + t)
        for i0, v in enumerate(hip_loop):
            d = dirs[i0].copy()
            r0 = r0s[i0]
            b = ang(Vector((d.x, axis_y + d.y, 0)))
            r = max(r0 * (1 + flare * t), env[b] + 0.035, env[(b + 1) % bins] + 0.035, env[(b - 1) % bins] + 0.035)
            nv = bm.verts.new((d.x * r, axis_y + d.y * r, z))
            nv[src] = -1
            ring.append(nv)
        split = {}
        if z < slit_top - 1e-4:
            for s in (s_a, s_b):
                v = ring[s]
                # the panel left of the column keeps the ring vertex, the right one the twin: each moves toward its own
                lft, rgt = ring[(s - 1) % n].co, ring[(s + 1) % n].co
                twin = bm.verts.new(v.co + (rgt - v.co).normalized() * gap)
                twin[src] = -1
                v.co = v.co + (lft - v.co).normalized() * gap
                split[s] = twin
        for i in range(n):
            j = (i + 1) % n
            # a face right of a slit column (i == s) takes the twin at i; left of it (j == s) the ring vertex
            a, b2 = ring[i], ring[j]
            pa, pb = prev[i], prev[j]
            if i in split:
                a = split[i]
            if i in prev_split:
                pa = prev_split[i]
            skirt_faces.append(bm.faces.new((pa, pb, b2, a)))
        prev, prev_split = ring, split
    orient_like_body(bm, src, g['_nrm'])
    # run 4: the clearance from the torso's smoothed skin (no nipples, no navel), see smooth_body_tree
    settle(bm, g.get('_body_soft') or g['_body'], int(g.get('smooth', 12)), float(g.get('clear_m', 0.010)), keep_z=None)
    # run 4 (orchestrator at 2 m: nipple dimples on the front): the hang starts at the chest line, which runs through
    # the nipples, so they stood 6 mm proud of the cloth round them. The chest's band (8 cm either side of the line,
    # the front and sides) is relaxed both ways, then lifted back to the clearance off the smoothed skin
    relax(bm, [v for v in bm.verts if v[src] >= 0 and dom[v[src]] in TORSO and abs(v.co.z - z_chest) < 0.08 and v.co.y < axis_y + 0.02],
          20, g.get('_body_soft') or g['_body'], float(g.get('clear_m', 0.010)))
    fill_dips(bm, [v for v in bm.verts if v.co.z > z_cut], 30)
    # run 4: the settle's smoothing let the cloth back into the crease under the pecs (7 mm under the line from the
    # nipples to the belly): below the chest line the torso hangs again from the farthest cloth above it
    hang_down([v for v in bm.verts if v[src] >= 0 and dom[v[src]] in TORSO], (0.0, axis_y), z_chest + 0.02, z_cut)
    # run 3: the standing band collar on the neck's opening (its top edge then gets a hem band like every opening)
    # P2-715: a kameez has no collar (its neckline is a hemmed scoop) and no placket
    if g.get('collar', True):
        info_collar = collar(bm, src, g)
    else:
        neck_loop = max(boundary_loops(bm), key=lambda l: sum(v.co.z for v in l) / len(l))
        info_collar = {'zNeckFront': min(neck_loop, key=lambda v: v.co.y).co.z, 'collarH': 0, 'collarVerts': 0}
    # the hem bands: the skirt hem and slits, the cuffs and the collar's top
    loops = boundary_loops(bm)
    hems = 0
    opens = []
    lined = [0, 0]
    for loop in loops:
        zc = sum(v.co.z for v in loop) / len(loop)
        closed = loop[0] in [x for e in loop[-1].link_edges for x in e.verts]
        # run 2: the skirt hem (the slits make it one open walk) is level and its band turns straight up
        skirt_hem = zc < z_cut - 0.05
        ups = None
        if skirt_hem:
            # run 3 (orchestrator at 2 m: the slits read as torn holes): the skirt's walk runs along the hem and up and
            # down each slit; run 2 levelled the whole walk to its mean z, which pulled the slit edges down into the
            # hem. Only the hem's own vertices are levelled (at the hem's z) and turn their band straight up; a slit
            # edge keeps its height and turns its band in across the panel, so each slit is a narrow hemmed opening
            low = [v for v in loop if v.co.z < z_hem + 0.02]
            z = sum(v.co.z for v in low) / max(1, len(low))
            ups = []
            for v in loop:
                if v.co.z < z_hem + 0.02:
                    v.co.z = z
            # each band turns along its own surface (a band turned straight up poked out where the A-line skirt
            # narrows above the hem: pale notches along it)
            ups = [into_surface(v) for v in loop]
            # run 4: the skirt is lined (see lining); the strip at its hem and slits is the turned edge
            lin, strip = lining(bm, skirt_faces, loop, closed, ups)
            lined = [len(lin), len(strip)]
        else:
            hem_band(bm, loop, ups, closed)
        hems += 1
        opens.append([len(loop), bool(closed), round(zc, 3)])
    # run 3: the raised placket with its buttons (geometry, not paint)
    info_placket = placket(bm, src, info_collar['zNeckFront'], g) if g.get('placket', True) else {'placketRows': 0, 'buttons': 0}
    info = {'zCut': z_cut, 'zHem': z_hem, 'slitTop': slit_top, 'zChest': z_chest, 'hems': hems, 'openings': opens, 'lining': lined, **info_collar, **info_placket}
    return bm, src, info


# --------------------------------------------------------------------------------------------------------------- pyjama
def pyjama(human, rig, pts, dom, g):
    waist = bone(rig, 'spine_01').z - float(g.get('waist_below_spine', 0.03))
    ankle_z = bone(rig, 'foot_l').z + float(g.get('hem_over_ankle', 0.035))
    keep = {i for i, b in enumerate(dom) if b in LEG + ('spine_01',) and pts[i].z < waist + 0.05}
    bm, src = region_mesh(human, pts, keep)
    cut(bm, Vector((0, 0, waist)), Vector((0, 0, 1)))
    cut(bm, Vector((0, 0, ankle_z)), Vector((0, 0, -1)))
    largest_island(bm)
    straight = float(g.get('leg_radius', 0.068))
    knee = bone(rig, 'calf_l').z
    axes = {s: (bone(rig, 'thigh_' + s), bone(rig, 'calf_' + s), bone(rig, 'foot_' + s)) for s in ('l', 'r')}

    def axis_at(s, z):
        a, b, c = axes[s]
        p, q = (a, b) if z >= b.z else (b, c)
        t = (z - p.z) / (q.z - p.z) if abs(q.z - p.z) > 1e-6 else 0.0
        return p.lerp(q, max(0.0, min(1.0, t)))
    bm.normal_update()
    moves = []
    for v in bm.verts:
        b = dom[v[src]] if 0 <= v[src] < len(dom) else ''
        e = 0.012 if b in ('pelvis', 'spine_01') else 0.014 + float(g.get('thigh_ease', 0.0))
        p = v.co + v.normal * e
        if v.co.z < knee + 0.12:
            s = 'l' if v.co.x > 0 else 'r'
            a = axis_at(s, v.co.z)
            d = Vector((p.x - a.x, p.y - a.y, 0))
            # the straight leg: below the knee no narrower than the leg radius (blended in over 12 cm above the knee)
            w = min(1.0, max(0.0, (knee + 0.12 - v.co.z) / 0.12))
            want = d.length * (1 - w) + max(d.length, straight) * w
            # P2-715: a salwar balloons below the knee (loose) and is gathered into a cuff over the ankle bone (cuff
            # over the last gather m): the radius eases from loose to cuff, never under the leg itself
            if g.get('cuff'):
                k = min(1.0, max(0.0, (v.co.z - ankle_z) / float(g.get('gather', 0.12))))
                k = k * k * (3 - 2 * k)
                r_want = float(g['cuff']) + (straight - float(g['cuff'])) * k
                want = d.length * (1 - w) + max(d.length, r_want) * w
            if d.length > 1e-6:
                d.normalize()
                p = Vector((a.x + d.x * want, a.y + d.y * want, p.z))
        moves.append((v, p))
    for v, p in moves:
        v.co = p
    orient_like_body(bm, src, g['_nrm'])
    settle(bm, g['_body'], int(g.get('smooth', 6)), float(g.get('clear_m', 0.010)), keep_z=None)
    # run 2: below the knee each leg is its slab's convex hull (the ankle's hollows bridged), the hem level and round
    for s in ('l', 'r'):
        vs = [v for v in bm.verts if v.co.z < knee and (v.co.x > 0) == (s == 'l')]
        if vs:
            convex_slabs(vs, lambda z, s=s: tuple(axis_at(s, z).xy))
    hems = 0
    for loop in boundary_loops(bm):
        zc = sum(v.co.z for v in loop) / len(loop)
        if zc < knee:
            a = axis_at('l' if sum(v.co.x for v in loop) > 0 else 'r', zc)
            even_hem(loop, (a.x, a.y))
            hem_band(bm, loop, [Vector((0, 0, 1))] * len(loop), True)
            hems += 1
    info = {'zWaist': waist, 'zHem': ankle_z, 'hems': hems, 'legRadius': straight}
    return bm, src, info


# ------------------------------------------------------------------------------------------------------------- dupatta
# P2-715: a dupatta worn over both shoulders: a folded band across the front of the chest in a U (its lowest point
# under the bust), over each shoulder near the neck and down the back to the hips. It is laid on the kameez authored
# before it in the same job (g['_under']: the kameez's vertices and triangles), never on the skin: every grid vertex is
# cast from outside along its band's outward direction onto the kameez and stands DUPATTA_CLEAR_M off it; down the back
# it hangs from the farthest point above it (the shoulder blades, then the hips), not into the small of the back. The
# band is a closed thin shell (DUPATTA_THICK_M), so its edges read as cloth from the side.
DUPATTA_CLEAR_M = 0.007
DUPATTA_THICK_M = 0.0025


def catmull(ps, t):
    """A point at t (0..1) on the Catmull-Rom curve through the points ps (Vectors)."""
    n = len(ps) - 1
    x = min(n - 1e-6, max(0.0, t * n))
    i = int(x)
    u = x - i
    p0, p1, p2, p3 = ps[max(0, i - 1)], ps[i], ps[min(n, i + 1)], ps[min(n, i + 2)]
    return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)


def dupatta(human, rig, pts, dom, g):
    from mathutils.bvhtree import BVHTree
    uv, uf = g['_under']
    tree = BVHTree.FromPolygons(uv, uf)
    neck = bone(rig, 'neck_01')
    sh = bone(rig, 'upperarm_l')
    hip = bone(rig, 'thigh_l')
    chest = bone(rig, 'spine_03')
    ay = sum(v.y for v in uv) / len(uv)
    xs = abs(sh.x) * float(g.get('shoulder_share', 0.55))
    # the top of the shoulder at xs: cast down onto the kameez
    top = tree.ray_cast(Vector((xs, ay, neck.z + 0.4)), Vector((0, 0, -1)), 1.0)
    z_sh = top[0].z if top[0] is not None else neck.z - 0.02
    z_low = z_sh - float(g.get('u_drop', 0.2))
    z_end = hip.z + float(g.get('end_over_hip', 0.0))
    fy, by = ay - 0.15, ay + 0.15
    # the centre line from the left end (down the back) over the left shoulder, across the front and back down the
    # right: (x, y, z, out direction, half width)
    def side(sg):
        return [
            (sg * (xs + 0.025), by, z_end, (0, 1, 0), 0.095),
            (sg * (xs + 0.012), by, (z_end + z_sh) / 2, (0, 1, 0), 0.075),
            (sg * xs, by - 0.04, z_sh - 0.11, (0, 1, 0.35), 0.05),
            (sg * xs, ay + 0.03, z_sh - 0.005, (0, 0.25, 1), 0.035),
            (sg * xs, ay - 0.06, z_sh - 0.035, (0, -0.6, 1), 0.035),
            (sg * xs * 0.95, fy, z_sh - 0.12, (0.15, -1, 0.3), 0.038),
            (sg * xs * 0.62, fy, z_low + 0.05, (0.25, -1, 0), 0.042),
        ]
    left = side(1.0)
    right = side(-1.0)
    ctrl = left + [(0.0, fy, z_low, (0, -1, 0), 0.045)] + list(reversed(right))
    P = [Vector(c[:3]) for c in ctrl]
    O = [Vector(c[3]).normalized() for c in ctrl]
    W = [Vector((c[4], 0, 0)) for c in ctrl]
    rows = int(g.get('rows', 120))
    cols = int(g.get('cols', 9))
    cen, outs, hws = [], [], []
    for r in range(rows + 1):
        t = r / rows
        cen.append(catmull(P, t))
        o = catmull(O, t)
        outs.append(o.normalized())
        hws.append(catmull(W, t).x)
    bm = bmesh.new()
    src = bm.verts.layers.int.new('src')
    grid = []
    prev_w = None
    misses = 0
    for r in range(rows + 1):
        tan = (cen[min(rows, r + 1)] - cen[max(0, r - 1)]).normalized()
        o = outs[r]
        w = o.cross(tan)
        if w.length < 1e-6:
            w = prev_w or Vector((1, 0, 0))
        w.normalize()
        if prev_w is not None and w.dot(prev_w) < 0:
            w = -w
        prev_w = w
        row = []
        for k in range(cols):
            s = (k / (cols - 1) * 2 - 1) * hws[r]
            q = cen[r] + w * s
            hit = tree.ray_cast(q + o * 0.35, -o, 0.8)
            # a hit far from the band's own line (a sleeve, the other side) is not where it lies
            if hit[0] is not None and (hit[0] - q).length > 0.16:
                hit = (None,)
            if hit[0] is None:
                misses += 1
                near = tree.find_nearest(q)
                p = near[0] + near[1] * DUPATTA_CLEAR_M if near[0] is not None else q
                print('MH_AUTHOR dupatta miss row %d col %d at %s' % (r, k, tuple(round(c, 3) for c in q)), flush=True)
            else:
                n = hit[1] if hit[1].dot(o) > 0 else -hit[1]
                p = hit[0] + n * DUPATTA_CLEAR_M
            v = bm.verts.new(p)
            v[src] = -1
            row.append(v)
        grid.append(row)
    # down the back the cloth hangs from the farthest point above it (each column, from the shoulder blade down)
    for half in (range(0, rows // 2), range(rows, rows // 2, -1)):
        idx = list(half)
        best = {}
        order = sorted(idx, key=lambda r: -cen[r].z)
        for r in order:
            if outs[r].y < 0.8 or cen[r].z > z_sh - 0.1:
                continue
            for k in range(cols):
                v = grid[r][k]
                if k in best and v.co.y < best[k]:
                    v.co.y = best[k]
                best[k] = max(best.get(k, -9), v.co.y)
    faces = []
    for r in range(rows):
        for k in range(cols - 1):
            faces.append(bm.faces.new((grid[r][k], grid[r][k + 1], grid[r + 1][k + 1], grid[r + 1][k])))
    bm.normal_update()
    # the faces point out (along each row's out direction)
    flip = sum(1 for r in range(rows) for f in faces[r * (cols - 1):(r + 1) * (cols - 1)] if f.normal.dot(outs[r]) < 0)
    if flip > len(faces) / 2:
        for f in faces:
            f.normal_flip()
    # a light relax of the inside of the band (the casts' steps at the shoulder), the clearance kept
    for _ in range(4):
        moves = []
        for r in range(1, rows):
            for k in range(1, cols - 1):
                v = grid[r][k]
                c = (grid[r - 1][k].co + grid[r + 1][k].co + grid[r][k - 1].co + grid[r][k + 1].co) / 4
                moves.append((v, v.co.lerp(c, 0.5)))
        for v, c in moves:
            v.co = c
        for row in grid:
            for v in row:
                hit = tree.find_nearest(v.co)
                if hit[0] is not None:
                    h = (v.co - hit[0]).dot(hit[1])
                    if h < DUPATTA_CLEAR_M:
                        v.co += hit[1] * (DUPATTA_CLEAR_M - h)
    bm.normal_update()
    length = sum((cen[r + 1] - cen[r]).length for r in range(rows))
    # keep the grid's uv (u across, v along) for the layout before the shell doubles it
    for r, row in enumerate(grid):
        for k, v in enumerate(row):
            v[src] = -10000 - (r * cols + k)
    # the shell: an inner sheet DUPATTA_THICK_M under the outer one (each vertex along its own smooth normal) and the
    # side and end walls (bmesh solidify blew a sharp fold up into spikes)
    bm.normal_update()
    inner = [[None] * cols for _ in range(rows + 1)]
    for r in range(rows + 1):
        for k in range(cols):
            v = grid[r][k]
            w2 = bm.verts.new(v.co - v.normal * DUPATTA_THICK_M)
            w2[src] = v[src]
            inner[r][k] = w2
    for r in range(rows):
        for k in range(cols - 1):
            bm.faces.new((inner[r][k + 1], inner[r][k], inner[r + 1][k], inner[r + 1][k + 1]))
    for k0 in (0, cols - 1):
        for r in range(rows):
            f = bm.faces.new((grid[r][k0], grid[r + 1][k0], inner[r + 1][k0], inner[r][k0]))
    for r0 in (0, rows):
        for k in range(cols - 1):
            bm.faces.new((grid[r0][k], grid[r0][k + 1], inner[r0][k + 1], inner[r0][k]))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    g['_grid'] = (rows, cols, hws, length)
    info = {'zShoulder': z_sh, 'zLow': z_low, 'zEnd': z_end, 'lengthM': round(length, 3), 'rows': rows, 'cols': cols, 'misses': misses}
    return bm, src, info


# --------------------------------------------------------------------------------------------------------------- the UV
def uv_layout(bm, rig, kind, m, *g_grid):
    """Cylinder islands, one metre scale (m a UV unit) for all: a kurta's body around the vertical axis and each sleeve
    around its arm; a pyjama's legs around each leg's axis. Returns the islands {name: [u0, v0, u1, v1]}."""
    uv = bm.loops.layers.uv.new('UVMap')
    islands = {}

    def cyl(faces, centre, axis, top, name, u0, v0, seam):
        # u: the arc length around `axis` from the `seam` direction; v: the distance along the axis past its least
        top = min((l.vert.co - centre).dot(axis) for f in faces for l in f.loops)
        x = seam - axis * seam.dot(axis)
        x.normalize()
        y = axis.cross(x)
        rr = []
        for f in faces:
            for l in f.loops:
                p = l.vert.co - centre
                rr.append(math.hypot(p.dot(x), p.dot(y)))
        rad = sum(rr) / max(1, len(rr))
        umax = vmax = 0.0
        for f in faces:
            us = []
            for l in f.loops:
                p = l.vert.co - centre
                a = math.atan2(p.dot(y), p.dot(x)) % (2 * math.pi)
                us.append(a)
            if max(us) - min(us) > math.pi:
                us = [a + 2 * math.pi if a < math.pi else a for a in us]
            for l, a in zip(f.loops, us):
                p = l.vert.co - centre
                u = a * rad / m
                v = (p.dot(axis) - top) / m
                l[uv].uv = (u0 + u, 1.0 - (v0 + v))
                umax, vmax = max(umax, u), max(vmax, v)
        islands[name] = {'box': [u0, v0, u0 + umax, v0 + vmax], 'rad': rad, 'top': top, 'axis': list(axis), 'centre': list(centre)}
        return umax, vmax
    up = Vector((0, 0, 1))
    if kind == 'dupatta':
        # P2-715: one island, u across the band, v along it (the grid's codes in src, the shell's inner face too)
        rows, cols, hws, length = g_grid[0]
        src = bm.verts.layers.int.get('src')
        wmax = max(hws) * 2
        for f in bm.faces:
            for l in f.loops:
                c = -10000 - l.vert[src]
                r, k = divmod(max(0, c), cols)
                l[uv].uv = (0.01 + (k / (cols - 1)) * wmax / m, 1.0 - (0.01 + (r / rows) * length / m))
        islands['band'] = {'box': [0.01, 0.01, 0.01 + wmax / m, 0.01 + length / m], 'rows': rows, 'cols': cols, 'widthM': wmax, 'lengthM': length}
        return islands
    if kind == 'kurta':
        arm = {f: ('l' if f.calc_center_median().x > 0 else 'r') for f in bm.faces}
        sh = {s: bone(rig, 'upperarm_' + s) for s in ('l', 'r')}
        def on_arm(f):
            s = arm[f]
            a, w = bone(rig, 'upperarm_' + s), bone(rig, 'hand_' + s)
            ax = (w - a).normalized()
            d = f.calc_center_median() - a
            along = d.dot(ax)
            return along > -0.01 and (d - ax * along).length < 0.10
        sleeve = {f for f in bm.faces if on_arm(f)}
        body = [f for f in bm.faces if f not in sleeve]
        top = max(v.co.z for f in body for v in f.verts)
        # the body's seam at the back (+Y), so the front's middle (the placket) sits mid island
        bu, bv = cyl(body, Vector((0, 0, 0)), -up, None, 'body', 0.01, 0.01, Vector((0, 1, 0)))
        u = 0.01
        for s in ('l', 'r'):
            fs = [f for f in sleeve if arm[f] == s]
            if not fs:
                continue
            a, w = bone(rig, 'upperarm_' + s), bone(rig, 'hand_' + s)
            ax = (w - a).normalized()
            su, sv = cyl(fs, a, ax, None, 'sleeve_' + s, u, 0.03 + bv, Vector((0, 0, -1)))
            u += su + 0.01
    else:
        for s, u0 in (('l', 0.01), ('r', 0.51)):
            fs = [f for f in bm.faces if (f.calc_center_median().x > 0) == (s == 'l')]
            a, c = bone(rig, 'thigh_' + s), bone(rig, 'foot_' + s)
            centre = Vector((a.x, a.y, 0))
            top = max(v.co.z for f in fs for v in f.verts)
            # the seam on the inside of the leg (toward the other leg), so the crotch seam is a seam
            cyl(fs, centre, -up, None, 'leg_' + s, u0, 0.01, Vector((-1 if s == 'l' else 1, 0, 0)))
    return islands


def to_object(bm, name):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    # MPFB matches a garment vertex to the body faces of its vertex group: every vertex is in the body's 'body' group
    ob.vertex_groups.new(name='body').add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    return ob


def delete_group(human, bm, src, pts, depth):
    """A vertex group on the body of the skin well inside the garment: the region's own body vertices whose distance to
    the garment's open edges is over `depth` (m). The cover pass of mh_dress.mjs finds the rest on every body."""
    # run 3: the placket's and buttons' open edges are not openings of the garment
    edge = [v.co.copy() for loop in boundary_loops(bm) if all(v[src] != DETAIL_SRC for v in loop) for v in loop]
    from mathutils.kdtree import KDTree
    kd = KDTree(max(1, len(edge)))
    for i, c in enumerate(edge):
        kd.insert(c, i)
    kd.balance()
    ids = sorted({v[src] for v in bm.verts if 0 <= v[src] < len(pts) and kd.find(pts[v[src]])[2] > depth})
    g = human.vertex_groups.new(name='kalesh_delete')
    g.add(ids, 1.0, 'REPLACE')
    return g.name, len(ids)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    with open(argv[0]) as f:
        job = json.load(f)
    rows = []
    under = None
    for g in job['garments']:
        human, rig = make_body(job['settings'])
        pts, nrm = rest_points(human)
        g['_nrm'] = nrm
        dom = dominant(human)
        g['_body'] = body_tree(human, pts, dom)
        if g['kind'] == 'kurta':
            g['_body_soft'] = smooth_body_tree(human, pts, dom)
        if g['kind'] == 'dupatta':
            if under is None:
                raise SystemExit('a dupatta is authored after the kameez it lies on, in the same run')
            g['_under'] = under
        bm, src, info = {'kurta': kurta, 'pyjama': pyjama, 'dupatta': dupatta}[g['kind']](human, rig, pts, dom, g)
        islands = uv_layout(bm, rig, g['kind'], float(g.get('m', 2.0)), *([g['_grid']] if '_grid' in g else []))
        dg_name, dg_n = delete_group(human, bm, src, pts, float(g.get('delete_depth', 0.05)))
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        # MPFB wants one face size: the cuts leave triangles and n-gons, so the garment is all triangles
        bmesh.ops.triangulate(bm, faces=list(bm.faces), quad_method='BEAUTY', ngon_method='BEAUTY')
        bm.normal_update()
        if g['kind'] == 'kurta':
            # P2-715: the kameez's surface, for a dupatta authored after it in this run
            bm.verts.ensure_lookup_table()
            bm.verts.index_update()
            under = ([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])
        tris = sum(len(f.verts) - 2 for f in bm.faces)
        verts = len(bm.verts)
        ob = to_object(bm, g['name'])
        bm.free()
        os.makedirs(g['dir'], exist_ok=True)
        mhclo_path = os.path.join(g['dir'], g['asset'] + '.mhclo')
        props = {'name': g['asset'], 'author': g['author'], 'license': g['licence'], 'description': g.get('description', '')}
        mh = ClothesService.create_mhclo_from_clothes_matching(human, ob, properties_dict=props, delete_group=dg_name)
        mh.material = g['asset'] + '.mhmat'
        mh.write_mhclo(mhclo_path, reference_scale=ClothesService.get_reference_scale(human))
        # the round trip: the written garment loaded back on the same body by MPFB's own fit, vertex by vertex
        back = HumanService.add_mhclo_asset(mhclo_path, human, asset_type='Clothes', subdiv_levels=0, material_type='NONE',
                                            set_up_rigging=False, interpolate_weights=False, import_subrig=False, import_weights=False)
        bw = [back.matrix_world @ v.co for v in back.data.vertices]
        aw = [ob.matrix_world @ v.co for v in ob.data.vertices]
        gap = max((a - b).length for a, b in zip(aw, bw)) if len(aw) == len(bw) else -1
        rows.append({'id': g['id'], 'kind': g['kind'], 'mhclo': mhclo_path, 'vertices': verts, 'tris': tris,
                     'deleteVerts': dg_n, 'roundTripMm': round(gap * 1000, 3), 'backVertices': len(bw),
                     'islands': islands, **info})
        print('MH_AUTHOR %s %d v %d tris, delete %d, round trip %.3f mm' % (g['id'], verts, tris, dg_n, gap * 1000), flush=True)
    with open(argv[1], 'w') as f:
        json.dump({'rows': rows}, f)


main()
