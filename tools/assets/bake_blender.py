# The Blender half of the high to low bake tool (P2-823, BLENDER_TASKS.md A1; tools/assets/blender_bake.mjs runs it):
#   blender -b --factory-startup -P tools/assets/bake_blender.py -- <job.json>
# Takes the game model of a kind (the intake's glb: <kind>_LOD0.. meshes, the collision empties, the front marker) and
# a detailed source of the same object: a CC0 or CC-BY scan or sculpt (job.high, any mesh Blender imports) or a recipe
# (job.recipe, tools/assets/bake_recipes/<kind>.py: builds the high mesh in Blender from the kind's profile plus
# scripted relief). It then:
#   1. gives every LOD a new first UV map `bake` (the old one is kept second, `source_uv`): Smart UV Project, thin
#      islands hinged to a neighbour and ring islands cut into arcs (P2-1007), then all LODs packed into one atlas,
#      LOD1 and LOD2 at LOD_DENSITY of LOD0's density;
#   2. picks the atlas size so LOD0 carries at least job.ppm pixels a metre (512, FIDELITY_BAR), at most job.max_size
#      (2048, the game's map cap: the intake caps every map there, so a bigger bake only loses texels downscaled);
#   3. bakes, Cycles on the CPU with a fixed seed and sample count:
#        normal     tangent space, OpenGL (+Y), from the high mesh (selected to active)
#        occlusion  AO of the high mesh and the ground it stands on, within job.ao_m
#        curvature  0.5 flat, over 0.5 convex (an arris, a seam), under 0.5 concave (a pit, a groove), from the high
#        position   the low surface's position in the model's bounds (0..1 per axis, Blender X, Y, Z = glTF X, -Z, Y)
#        albedo     the colour: the high's material for a scan, the game mesh's own paint for a recipe
#   (P2-830) before 1., with job.bevel: the bevel and weld pass on the game mesh (bevel_blender.py)
#   4. writes <out>/<kind>.glb (the game mesh with the baked albedo, normal and occlusion in its materials, which keep
#      their library names) and the five PNGs, then <out>/done.json. A refusal writes {"error": "..."} instead.
# The collision shapes (OMI_physics_body) do not survive Blender's glTF round trip; the node wrapper copies them back
# from the source glb by node name.
import bpy
import bmesh
import json
import math
import os
import sys
import importlib.util

import numpy as np

# the recipes and wear_blender.py load through importlib: no __pycache__ beside them (the tracked one changed on every run)
sys.dont_write_bytecode = True

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
JOB = json.load(open(ARGS[0])) if ARGS else {}
OUT = JOB.get("out", "")


def done(payload):
    with open(os.path.join(OUT, "done.json"), "w") as f:
        json.dump(payload, f, indent=1)


class Refuse(Exception):
    pass


def op_kwargs(op, **kw):
    """Only the keyword arguments the operator has in this Blender version."""
    names = {p.identifier for p in op.get_rna_type().properties}
    return {k: v for k, v in kw.items() if k in names}


def lod_of(name):
    n = name.lower()
    for k in range(6):
        if n.endswith("_lod%d" % k):
            return k
    if n == "far" or n.endswith("_far"):
        return 9
    return None


def import_any(path):
    ext = os.path.splitext(path)[1].lower()
    before = set(bpy.data.objects)
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path, forward_axis="NEGATIVE_Z", up_axis="Y")
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext == ".ply":
        bpy.ops.wm.ply_import(filepath=path, forward_axis="NEGATIVE_Z", up_axis="Y")
    elif ext == ".stl":
        bpy.ops.wm.stl_import(filepath=path, forward_axis="NEGATIVE_Z", up_axis="Y")
    else:
        raise Refuse("%s: the bake takes a .glb, .gltf, .obj, .fbx, .ply or .stl high mesh" % os.path.basename(path))
    return [o for o in bpy.data.objects if o not in before]


def ray_visible(ob, on):
    for attr in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission",
                 "visible_volume_scatter", "visible_shadow"):
        if hasattr(ob, attr):
            setattr(ob, attr, on)


def flat_shading(ob):
    """(P2-1060) Shades every face of ob flat for a bake of its own surface; returns the smooth flags to put back.
    Cycles starts a self bake's ray from the texel along the smooth shading normal (the incoming direction), not the
    face's: on the welded, weighted-normal game mesh (bevel_blender.py) a face whose corners it shares with faces at
    right angles (the K3 band's soffit, pierced by the piers, its corners on the fascia and the wall) came out with a
    shading normal almost in its own plane, and every EMIT bake there (position, the wear masks) read 0 while the
    DIFFUSE colour pass, which never looks at the direction, baked fine. A flat face's shading normal is its own."""
    n = len(ob.data.polygons)
    saved = np.zeros(n, dtype=bool)
    ob.data.polygons.foreach_get("use_smooth", saved)
    ob.data.polygons.foreach_set("use_smooth", np.zeros(n, dtype=bool))
    ob.data.update()
    return saved


def restore_shading(ob, saved):
    ob.data.polygons.foreach_set("use_smooth", saved)
    ob.data.update()


def select_only(objs, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    if active is not None:
        bpy.context.view_layer.objects.active = active


def area_of(ob):
    me = ob.data
    mw = ob.matrix_world
    return sum(p.area for p in me.polygons) * abs(mw.determinant()) ** (2.0 / 3.0)


def uv_area(me, layer):
    uv = me.uv_layers[layer].data
    a = 0.0
    for p in me.polygons:
        pts = [uv[i].uv for i in p.loop_indices]
        for k in range(1, len(pts) - 1):
            u = pts[k] - pts[0]
            v = pts[k + 1] - pts[0]
            a += 0.5 * abs(u.x * v.y - u.y * v.x)
    return a


def tiling_slots():
    """(P2-1055) {slot name: row} of the job's tiling slots (blender_bake.mjs tilingJob)."""
    return {r["slot"]: r for r in (JOB.get("tiling") or [])}


def tile_mask(ob):
    """Per polygon: True where the face's slot keeps a library tiling material (P2-1055)."""
    tl = tiling_slots()
    names = [s.material.name if s.material else "" for s in ob.material_slots]
    return np.array([bool(names) and names[min(p.material_index, len(names) - 1)] in tl for p in ob.data.polygons], dtype=bool)


def keep_slots():
    """(P2-867) The slots the game draws with the library's own shader (blender_bake.mjs KEEP_SLOTS: the fence net cut
    out per pixel): their faces keep their source UV and take no baked map."""
    return set(JOB.get("keep") or [])


def keep_mask(ob):
    """Per polygon: True where the face's slot is a kept library slot (P2-867)."""
    ks = keep_slots()
    names = [s.material.name if s.material else "" for s in ob.material_slots]
    return np.array([bool(names) and names[min(p.material_index, len(names) - 1)] in ks for p in ob.data.polygons], dtype=bool)


def off_atlas(ob):
    """Per polygon: True where the face is not on the unique atlas (a tiling slot or a kept library slot)."""
    m = np.zeros(len(ob.data.polygons), dtype=bool)
    if tiling_slots():
        m |= tile_mask(ob)
    if keep_slots():
        m |= keep_mask(ob)
    return m


def keep_uv(ob):
    """(P2-867) After every bake: the kept slots' faces take their source UV back into the first map (the library shader
    reads UV: the fence net's metres along and 0 to 1 up the panel)."""
    me = ob.data
    src = "source_uv" if "source_uv" in me.uv_layers else ("tile" if "tile" in me.uv_layers else None)
    if src is None:
        raise Refuse("%s: a kept library slot (%s) needs its source UV" % (ob.name, ", ".join(sorted(keep_slots()))))
    km = keep_mask(ob)
    a = me.uv_layers[src].data
    b = me.uv_layers["bake"].data
    for i, p in enumerate(me.polygons):
        if km[i]:
            for li in p.loop_indices:
                b[li].uv = tuple(a[li].uv)


def area_faces(ob, mask=None):
    """World area of an object's faces (those under `mask` when given)."""
    k = abs(ob.matrix_world.determinant()) ** (2.0 / 3.0)
    return sum(p.area for i, p in enumerate(ob.data.polygons) if mask is None or mask[i]) * k


def uv_area_faces(me, layer, mask=None):
    uv = me.uv_layers[layer].data
    a = 0.0
    for i, p in enumerate(me.polygons):
        if mask is not None and not mask[i]:
            continue
        pts = [uv[j].uv for j in p.loop_indices]
        for k in range(1, len(pts) - 1):
            u = pts[k] - pts[0]
            v = pts[k + 1] - pts[0]
            a += 0.5 * abs(u.x * v.y - u.y * v.x)
    return a


def tile_uv(ob):
    """(P2-1055) The tile UV of the tiling faces: box projected in world metres over the set's tile (the face's
    dominant axis picks the plane: a top or soffit by x and y, a side by its run and z), written into the second UV
    map (the old `source_uv` renamed `tile`, glTF TEXCOORD_1; a mesh with no source UV gets a new `tile` map). The
    other faces keep their source UV there. Returns the tiling faces' world area."""
    tl = tiling_slots()
    me = ob.data
    if "source_uv" in me.uv_layers:
        layer = me.uv_layers["source_uv"]
        layer.name = "tile"
    elif "tile" in me.uv_layers:
        layer = me.uv_layers["tile"]
    else:
        layer = me.uv_layers.new(name="tile")
    names = [s.material.name if s.material else "" for s in ob.material_slots]
    mw = ob.matrix_world
    rot = mw.to_3x3()
    area = 0.0
    for p in me.polygons:
        name = names[min(p.material_index, len(names) - 1)] if names else ""
        if name not in tl:
            continue
        t = float(tl[name]["tile_m"])
        n = rot @ p.normal
        ax = max(range(3), key=lambda k: abs(n[k]))
        for li in p.loop_indices:
            w = mw @ me.vertices[me.loops[li].vertex_index].co
            if ax == 2:
                u, v = w.x, w.y
            elif ax == 0:
                u, v = w.y, w.z
            else:
                u, v = w.x, w.z
            layer.data[li].uv = (u / t, v / t)
        area += p.area * abs(mw.determinant()) ** (2.0 / 3.0)
    me.uv_layers.active = me.uv_layers["bake"]
    me.uv_layers["bake"].active_render = True
    return area


def new_uv_first(me):
    """Makes the first UV map `bake` (the unwrap overwrites it) and keeps a copy of its old content as `source_uv`.
    (Removing a UV map and adding new ones crashes Cycles 5.0's mesh sync at bake time; renaming does not.)"""
    if len(me.uv_layers):
        src = me.uv_layers[0]
        old = np.empty(len(src.data) * 2, dtype=np.float32)
        src.data.foreach_get("uv", old)
        src.name = "bake"
        keep = me.uv_layers.new(name="source_uv")
        keep.data.foreach_set("uv", old)
        bake = me.uv_layers["bake"]
    else:
        bake = me.uv_layers.new(name="bake")
    me.uv_layers.active = bake
    bake.active_render = True


# Texel density of each level against LOD0 (P2-1007). A prop's LOD1 draws from 15 m and LOD2 from 40 m (prop_kinds.gd
# LOD_M): at 1920 px across a 70 degree view the screen shows about 90 and 35 px a metre there, so a quarter (128) and
# an eighth (64) of LOD0's 512 cover them, and the atlas they free goes to LOD0 (the handcart reached 412 px/m at
# 2048 with a half and a quarter).
LOD_DENSITY = [1.0, 0.25, 0.125]
# An island under THIN_M across (a plank's edge, a rail's side, a beam's face) is hinged to its biggest neighbour island
# along its long side and unfolds flat beside it; standing alone, a 2 cm sliver is 10 px wide with a gap of 6 px on
# every side, and the handcart's 900 of them left the atlas half empty (P2-1007).
THIN_M = 0.08
# An island that fills under HOLLOW_FILL of its bounding box (a wheel's side ring) is cut into HOLLOW_PARTS arcs: the
# packer never puts an island inside a ring's hole.
HOLLOW_FILL = 0.4
HOLLOW_PARTS = 8


def _islands_by(bm, joined):
    """Face groups of a bmesh: faces in one group when `joined(edge, face_a, face_b)` holds for a shared edge."""
    n = len(bm.faces)
    par = list(range(n))

    def find(i):
        while par[i] != i:
            par[i] = par[par[i]]
            i = par[i]
        return i
    for e in bm.edges:
        lf = e.link_faces
        if len(lf) == 2 and joined(e, lf[0], lf[1]):
            par[find(lf[0].index)] = find(lf[1].index)
    groups = {}
    for f in bm.faces:
        groups.setdefault(find(f.index), []).append(f)
    return groups, find


def join_thin(ob, thin_m):
    """Re-unwraps the smart project islands of `ob` (angle based, then islands at one scale) with every thin island
    hinged to its largest neighbour island along its long side: a tree of hinges, so each unfolds flat beside its
    face with no stretch. Returns the number of hinges."""
    me = ob.data
    select_only([ob], ob)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.seams_from_islands(mark_seams=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    s = abs(ob.matrix_world.determinant()) ** (1.0 / 3.0)
    isl, find = _islands_by(bm, lambda e, a, b: not e.seam)
    area = {k: sum(f.calc_area() for f in fs) * s * s for k, fs in isl.items()}
    tree = {k: k for k in isl}

    def root(k):
        while tree[k] != k:
            k = tree[k]
        return k
    hinges = 0
    for k in sorted(isl, key=lambda k: area[k]):
        bound = {}
        for f in isl[k]:
            for e in f.edges:
                if e.seam and len(e.link_faces) == 2:
                    g = e.link_faces[0] if e.link_faces[1] is f else e.link_faces[1]
                    if g is not f:
                        bound.setdefault(find(g.index), []).append(e)
        if not bound:
            continue
        L = max(e.calc_length() for es in bound.values() for e in es) * s
        width = area[k] / L if L > 0 else 0
        if L <= 0 or width >= thin_m or width * 3 > L:
            continue
        cands = [(area[j], j) for j, es in bound.items()
                 if max(e.calc_length() for e in es) * s >= 0.5 * L and root(j) != root(k)]
        if not cands:
            continue
        j = max(cands)[1]
        for e in bound[j]:
            e.seam = False
        tree[root(k)] = root(j)
        hinges += 1
    bm.to_mesh(me)
    bm.free()
    smart = np.empty(len(me.loops) * 2, dtype=np.float64)
    me.uv_layers["bake"].data.foreach_get("uv", smart)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(**op_kwargs(bpy.ops.uv.unwrap, method="ANGLE_BASED", margin=0.002))
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    restore_failed(me, smart)
    return hinges


def _loop_tri_areas(me, uv):
    """Per face: (world area, UV area of `uv` (loops x 2), the face's loop indices)."""
    out = []
    for p in me.polygons:
        ls = list(range(p.loop_start, p.loop_start + p.loop_total))
        pts = uv[ls]
        a2 = 0.0
        for k in range(1, len(ls) - 1):
            u = pts[k] - pts[0]
            v = pts[k + 1] - pts[0]
            a2 += 0.5 * abs(u[0] * v[1] - u[1] * v[0])
        out.append((p.area, a2, ls))
    return out


def restore_failed(me, smart):
    """(P2-850) The angle based unwrap leaves an island it fails to solve ("Unwrap failed to solve N islands") collapsed
    or strung out, and the island scale average then blows it up to hundreds of UV units: the pack fits that one island
    and every other one shrinks to nothing (a decimated scooter's LOD0 at 9 px/m). Each seam island whose UV is empty
    or much wider than the mesh it covers gets its smart project UV back (pieces part at the old seams, which the pack
    takes as islands), at the median scale of the solved islands. A mesh with no failed island is left as it was."""
    uv = np.empty(len(me.loops) * 2, dtype=np.float64)
    me.uv_layers["bake"].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    sm = smart.reshape(-1, 2)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    isl, _ = _islands_by(bm, lambda e, a, b: not e.seam)
    faces = _loop_tri_areas(me, uv)
    co = np.array([v.co[:] for v in me.vertices])
    rows = []
    for fs in isl.values():
        ids = [f.index for f in fs]
        a3 = sum(faces[i][0] for i in ids)
        a2 = sum(faces[i][1] for i in ids)
        ls = [l for i in ids for l in faces[i][2]]
        ext = float(np.max(uv[ls].max(axis=0) - uv[ls].min(axis=0)))
        vs = [v.index for f in fs for v in f.verts]
        diag = float(np.linalg.norm(co[vs].max(axis=0) - co[vs].min(axis=0)))
        rows.append((ids, ls, a3, a2, ext, diag))
    bm.free()
    good = [math.sqrt(r[3] / r[2]) for r in rows if r[2] > 1e-9 and r[3] > 0]
    if not good:
        return 0
    k = float(np.median(good))
    bad = [r for r in rows if r[2] > 1e-9 and (r[3] <= 0 or math.sqrt(r[3] / r[2]) < k / 8 or r[4] > 4 * k * max(r[5], 1e-4))]
    if not bad:
        return 0
    sfaces = _loop_tri_areas(me, sm)
    sk = [math.sqrt(f[1] / f[0]) for f in sfaces if f[0] > 1e-9 and f[1] > 0]
    ks = float(np.median(sk)) if sk else 1.0
    for ids, ls, a3, a2, ext, diag in bad:
        uv[ls] = sm[ls] * (k / ks)
    me.uv_layers["bake"].data.foreach_set("uv", uv.reshape(-1))
    print("join_thin: %d failed island(s) of %s back to their smart project UV" % (len(bad), me.name))
    return len(bad)


def split_hollow(ob, fill_max, parts):
    """Cuts every UV island of `ob` that fills under `fill_max` of its bounding box into `parts` arcs by angle round
    its centre (each arc moved off the others, so the packer takes them as islands that nest). Returns the count."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv["bake"]

    def same_uv(e, a, b):
        ua = {l.vert.index: l[uv].uv for l in a.loops}
        ub = {l.vert.index: l[uv].uv for l in b.loops}
        return all((ua[v.index] - ub[v.index]).length < 1e-6 for v in e.verts)
    groups, _ = _islands_by(bm, same_uv)
    cut = 0
    for faces in groups.values():
        if len(faces) < parts * 2:
            continue
        us = [l[uv].uv.copy() for f in faces for l in f.loops]
        x0, x1 = min(p.x for p in us), max(p.x for p in us)
        y0, y1 = min(p.y for p in us), max(p.y for p in us)
        box = (x1 - x0) * (y1 - y0)
        a2 = 0.0
        for f in faces:
            pts = [l[uv].uv for l in f.loops]
            for k in range(1, len(pts) - 1):
                u = pts[k] - pts[0]
                v = pts[k + 1] - pts[0]
                a2 += 0.5 * abs(u.x * v.y - u.y * v.x)
        if box <= 0 or a2 / box >= fill_max:
            continue
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        cut += 1
        for f in faces:
            mx = sum(l[uv].uv.x for l in f.loops) / len(f.loops)
            my = sum(l[uv].uv.y for l in f.loops) / len(f.loops)
            k = int((math.atan2(my - cy, mx - cx) + math.pi) / (2 * math.pi) * parts) % parts
            for l in f.loops:
                l[uv].uv.x += 10.0 * (k + parts * cut)
    bm.to_mesh(me)
    bm.free()
    return cut


def split_long(ob, max_m):
    """(P2-842) Cuts every UV island of `ob` longer than `max_m` metres (measured on the model) into pieces along its
    long UV axis, by face centre, each piece moved off the others: a 9 m mast's faces unwrap to strips 9 m long, and a
    strip that long sets the atlas scale on its own (the packer fits its length in the square: about 200 px a metre at
    2048), so the mast is cut into rows the game mesh already has rings for. Returns the count of islands cut."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv["bake"]

    def same_uv(e, a, b):
        ua = {l.vert.index: l[uv].uv for l in a.loops}
        ub = {l.vert.index: l[uv].uv for l in b.loops}
        return all((ua[v.index] - ub[v.index]).length < 1e-6 for v in e.verts)
    groups, _ = _islands_by(bm, same_uv)
    cut = 0
    for faces in groups.values():
        us = [l[uv].uv.copy() for f in faces for l in f.loops]
        x0, x1 = min(p.x for p in us), max(p.x for p in us)
        y0, y1 = min(p.y for p in us), max(p.y for p in us)
        a2 = 0.0
        for f in faces:
            pts = [l[uv].uv for l in f.loops]
            for k in range(1, len(pts) - 1):
                u = pts[k] - pts[0]
                v = pts[k + 1] - pts[0]
                a2 += 0.5 * abs(u.x * v.y - u.y * v.x)
        a3 = sum(f.calc_area() for f in faces)
        if a2 <= 0 or a3 <= 0:
            continue
        scale = math.sqrt(a3 / a2)
        along_x = (x1 - x0) >= (y1 - y0)
        lo, span = (x0, x1 - x0) if along_x else (y0, y1 - y0)
        n = int(math.ceil(span * scale / max_m))
        if n < 2:
            continue
        cut += 1
        for f in faces:
            c = sum((l[uv].uv.x if along_x else l[uv].uv.y) for l in f.loops) / len(f.loops)
            k = min(n - 1, int((c - lo) / span * n))
            for l in f.loops:
                l[uv].uv.y += 10.0 * (k + 1 + n * cut)
    bm.to_mesh(me)
    bm.free()
    return cut


def unwrap(lods, margin):
    """Smart UV Project of every LOD into its own 0..1, thin islands hinged and ring islands cut, then LOD1+ scaled
    down to LOD_DENSITY (the pack puts all of them in one atlas). Returns [{lod, hinges, rings}] per level."""
    info = []
    for ob in lods:
        new_uv_first(ob.data)
        select_only([ob], ob)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(**op_kwargs(bpy.ops.uv.smart_project, angle_limit=math.radians(70), island_margin=margin,
                                              area_weight=0.0, correct_aspect=True, scale_to_bounds=False))
        bpy.ops.object.mode_set(mode="OBJECT")
        hinges = join_thin(ob, float(JOB.get("thin_m", THIN_M)))
        arcs = split_hollow(ob, HOLLOW_FILL, HOLLOW_PARTS)
        row = {"lod": lod_of(ob.name) or 0, "hinges": hinges, "rings": arcs}
        if JOB.get("island_max_m"):
            row["long"] = split_long(ob, float(JOB["island_max_m"]))
        info.append(row)
    # islands of every LOD at a common world scale first (each unwrap scales each object on its own)
    base = None
    for ob in lods:
        me = ob.data
        a3 = area_of(ob)
        a2 = uv_area(me, "bake")
        if a2 <= 0 or a3 <= 0:
            raise Refuse("%s: the unwrap gave no UV area (a mesh with no faces?)" % ob.name)
        s = math.sqrt(a3 / a2)
        lv = lod_of(ob.name) or 0
        s *= LOD_DENSITY[min(lv, len(LOD_DENSITY) - 1)]
        base = base or s
        uv = np.empty(len(me.uv_layers["bake"].data) * 2, dtype=np.float32)
        me.uv_layers["bake"].data.foreach_get("uv", uv)
        uv = uv * (s / base)
        # (P2-1055) a tiling face's islands at TILE_DENSITY: only its occlusion and normal go on the atlas (its grain
        # is the library set's); scaled about the origin, so its islands part from the unique faces' at the slot edge
        if tiling_slots():
            fm = tile_mask(ob)
            lm = np.zeros(len(me.loops), dtype=bool)
            for i, p in enumerate(me.polygons):
                if fm[i]:
                    lm[p.loop_start:p.loop_start + p.loop_total] = True
            uv = uv.reshape(-1, 2)
            uv[lm] *= float(JOB.get("tile_density", 0.125))
            uv = uv.reshape(-1)
        # (P2-867) a kept library slot's islands at a speck: no baked map reaches them (keep_uv restores their UV)
        if keep_slots():
            fm = keep_mask(ob)
            lm = np.zeros(len(me.loops), dtype=bool)
            for i, p in enumerate(me.polygons):
                if fm[i]:
                    lm[p.loop_start:p.loop_start + p.loop_total] = True
            uv = uv.reshape(-1, 2)
            uv[lm] *= float(JOB.get("keep_density", 0.02))
            uv = uv.reshape(-1)
        me.uv_layers["bake"].data.foreach_set("uv", uv)
    return info


def pack(lods, margin):
    select_only(lods, lods[0])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(**op_kwargs(bpy.ops.uv.pack_islands, udim_source="CLOSEST_UDIM", rotate=True, rotate_method="ANY",
                                        scale=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE"))
    bpy.ops.object.mode_set(mode="OBJECT")


def pack_to_density(lods, lod0s, ppm, gap_px, max_size=2048):
    """Packs the atlas for the smallest power of two side (256 to `max_size`) that gives LOD0 `ppm` px a metre with
    islands `gap_px` pixels apart at that side (a gap in pixels, not a fraction: many small islands at a fixed fraction
    waste most of a big atlas); at `max_size` it keeps what that side gives (the intake judges it). Returns (size,
    world area, LOD0 UV area)."""
    # (P2-1055) the texel of the unique faces only: a tiling slot's islands hold its occlusion and normal at
    # TILE_DENSITY and count at that share toward the start side
    # (P2-867) a kept library slot's faces count nowhere: they hold no baked map
    split = bool(tiling_slots() or keep_slots())
    masks = {o.name: (~off_atlas(o) if split else None) for o in lod0s}
    a3 = sum(area_faces(o, masks[o.name]) for o in lod0s)
    td = float(JOB.get("tile_density", 0.125))
    at = sum(area_faces(o, tile_mask(o)) for o in lod0s) if tiling_slots() else 0.0
    if a3 <= 0:
        raise Refuse("no unique face on LOD0: every face is a tiling slot")
    # start at the side LOD0 needs at 60 percent fill: a prop of many small parts (a handcart's spokes) packed at 256 px
    # with an 8 px gap is all margin, and the packer then scales every island to nothing (P2-826)
    size = 256
    while size < max_size and size < ppm * math.sqrt((a3 + at * td * td) / 0.6):
        size *= 2
    while True:
        pack(lods, gap_px / size)
        a2 = sum(uv_area_faces(o.data, "bake", masks[o.name]) for o in lod0s)
        if a2 > 0 and (ppm * math.sqrt(a3 / a2) <= size or size >= max_size):
            return size, a3, a2
        if size >= max_size:
            raise Refuse("the atlas packs LOD0 to no area even at %d px (too many islands for the gap)" % max_size)
        size *= 2


def set_cycles(sc, samples):
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.seed = 0
    sc.cycles.use_denoising = False
    sc.cycles.use_adaptive_sampling = False
    sc.render.threads_mode = "FIXED"
    sc.render.threads = int(JOB.get("threads", 8))


def node(nt, kind, loc=(0, 0)):
    n = nt.nodes.new(kind)
    n.location = loc
    return n


def output_of(nt):
    out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
    return out or node(nt, "ShaderNodeOutputMaterial", (600, 0))


def emission_material(name, build):
    """A material whose surface is an emission of `build(nt)`'s colour socket (the EMIT bakes)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    em = node(nt, "ShaderNodeEmission", (300, 0))
    nt.links.new(build(nt), em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], output_of(nt).inputs["Surface"])
    return m


def curvature_socket(nt, dist):
    """0.5 + (convex - concave): convex from the AO looking inside the surface, concave from the AO outside."""
    inside = node(nt, "ShaderNodeAmbientOcclusion", (-600, 100))
    inside.inside = True
    inside.only_local = True
    inside.samples = 16
    inside.inputs["Distance"].default_value = dist
    outside = node(nt, "ShaderNodeAmbientOcclusion", (-600, -100))
    outside.only_local = True
    outside.samples = 16
    outside.inputs["Distance"].default_value = dist
    # (1 - ao_in) - (1 - ao_out) = ao_out - ao_in
    sub = node(nt, "ShaderNodeMath", (-350, 0))
    sub.operation = "SUBTRACT"
    nt.links.new(outside.outputs["AO"], sub.inputs[0])
    nt.links.new(inside.outputs["AO"], sub.inputs[1])
    mul = node(nt, "ShaderNodeMath", (-200, 0))
    mul.operation = "MULTIPLY_ADD"
    mul.use_clamp = True
    nt.links.new(sub.outputs[0], mul.inputs[0])
    mul.inputs[1].default_value = float(JOB.get("curv_gain", 4.0))
    mul.inputs[2].default_value = 0.5
    return mul.outputs[0]


def position_socket(nt, lo, hi):
    geo = node(nt, "ShaderNodeNewGeometry", (-600, 0))
    m = node(nt, "ShaderNodeMapping", (-400, 0))
    m.vector_type = "POINT"
    span = [max(1e-6, hi[k] - lo[k]) for k in range(3)]
    m.inputs["Location"].default_value = [-lo[k] / span[k] for k in range(3)]
    m.inputs["Scale"].default_value = [1.0 / span[k] for k in range(3)]
    nt.links.new(geo.outputs["Position"], m.inputs["Vector"])
    return m.outputs["Vector"]


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def colour_attribute_material(name, attr, tint=None):
    """The game mesh's paint: its vertex colour times the library surface's tone (job.tints, the kind's OPTS "tone",
    sRGB 0..1), so a plank left white in the vertex colours bakes wood brown, not white."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    lin = [srgb_to_linear(float(c)) for c in tint[:3]] + [1.0] if tint else None
    if attr:
        ca = node(nt, "ShaderNodeVertexColor", (-400, 0))
        ca.layer_name = attr
        col = ca.outputs["Color"]
        # (P2-830) the game's vertex colours are sRGB values (Color("#c4372a") in the kind scripts) that the Godot glTF
        # export writes as they are; Blender reads COLOR_0 as linear, so the albedo baked one gamma too light (the red
        # barrier came out salmon, 223 126 111 for 196 55 42). Back to linear before the bake.
        gam = node(nt, "ShaderNodeGamma", (-300, 0))
        gam.inputs["Gamma"].default_value = 2.2
        nt.links.new(col, gam.inputs["Color"])
        col = gam.outputs["Color"]
        if lin:
            mul = node(nt, "ShaderNodeMix", (-200, 0))
            mul.data_type = "RGBA"
            mul.blend_type = "MULTIPLY"
            mul.inputs[0].default_value = 1.0
            nt.links.new(col, mul.inputs[6])
            mul.inputs[7].default_value = lin
            col = mul.outputs[2]
        nt.links.new(col, bsdf.inputs["Base Color"])
    elif lin:
        bsdf.inputs["Base Color"].default_value = lin
    return m


def add_print(m, pr):
    """(P2-1011) A printed plate baked into the albedo: pr {image, origin, u, v, normal} in the model's space (Blender,
    +Z up): the image's top left corner at origin, its width along u and height along v (metres), drawn only on faces
    turned toward `normal` within 4 mm of that plane, over the paint (by the image's alpha). The wear runs on top."""
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    links = [lk for lk in nt.links if lk.to_socket == bsdf.inputs["Base Color"]]
    base = links[0].from_socket if links else None
    tc = node(nt, "ShaderNodeTexCoord", (-1400, -400))

    def vm(op, a, b=None, loc=(0, 0)):
        n = node(nt, "ShaderNodeVectorMath", loc)
        n.operation = op
        nt.links.new(a, n.inputs[0])
        if b is not None:
            if isinstance(b, (tuple, list)):
                n.inputs[1].default_value = b
            else:
                nt.links.new(b, n.inputs[1])
        return n.outputs["Value"] if op == "DOT_PRODUCT" else n.outputs["Vector"]

    def mt(op, a, b, loc=(0, 0)):
        n = node(nt, "ShaderNodeMath", loc)
        n.operation = op
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                nt.links.new(x, n.inputs[i])
        return n.outputs[0]

    if pr.get("wrap"):
        # (P2-837) a poster pasted round a pole: the image wrapped on the cylinder of radius r about the model's Z axis,
        # from angle a0 (0 the road face, +Y; growing toward -X, the reader's right) through `arc`, z0 to z0 + h up
        w = pr["wrap"]
        sep = node(nt, "ShaderNodeSeparateXYZ", (-1200, -400))
        nt.links.new(tc.outputs["Object"], sep.inputs[0])
        X, Y, Z = sep.outputs["X"], sep.outputs["Y"], sep.outputs["Z"]
        rad = mt("SQRT", mt("ADD", mt("MULTIPLY", X, X), mt("MULTIPLY", Y, Y)), 0.0)
        ang = mt("ARCTAN2", mt("MULTIPLY", X, -1.0), Y)
        U = mt("DIVIDE", mt("FLOORED_MODULO", mt("SUBTRACT", ang, float(w["a0"])), 2.0 * math.pi), float(w["arc"]))
        V = mt("DIVIDE", mt("SUBTRACT", float(w["z0"]) + float(w["h"]), Z), float(w["h"]))
        mask = mt("GREATER_THAN", U, 0.0)
        for a, op, b in ((U, "LESS_THAN", 1.0), (V, "GREATER_THAN", 0.0), (V, "LESS_THAN", 1.0)):
            mask = mt("MULTIPLY", mask, mt(op, a, b))
        mask = mt("MULTIPLY", mask, mt("LESS_THAN", mt("ABSOLUTE", mt("SUBTRACT", rad, float(w["r"])), 0.0), 0.006))
    else:
        o = pr["origin"]
        u = pr["u"]
        v = pr["v"]
        nrm = pr["normal"]
        uu = sum(c * c for c in u)
        vv = sum(c * c for c in v)
        d = vm("SUBTRACT", tc.outputs["Object"], tuple(o), (-1200, -400))
        U = vm("DOT_PRODUCT", d, tuple(c / uu for c in u), (-1000, -350))
        V = vm("DOT_PRODUCT", d, tuple(c / vv for c in v), (-1000, -450))
        W = vm("DOT_PRODUCT", d, tuple(nrm), (-1000, -550))
        F = vm("DOT_PRODUCT", tc.outputs["Normal"], tuple(nrm), (-1000, -650))
        mask = mt("GREATER_THAN", U, 0.0)
        for a, op, b in ((U, "LESS_THAN", 1.0), (V, "GREATER_THAN", 0.0), (V, "LESS_THAN", 1.0), (F, "GREATER_THAN", 0.5)):
            mask = mt("MULTIPLY", mask, mt(op, a, b))
        mask = mt("MULTIPLY", mask, mt("LESS_THAN", mt("ABSOLUTE", W, 0.0), 0.004))
    # (P2-837) `crop` [x0, y0, x1, y1]: one cell of an atlas (from its top left), else the whole image
    c0x, c0y, c1x, c1y = pr.get("crop") or (0.0, 0.0, 1.0, 1.0)
    xy = node(nt, "ShaderNodeCombineXYZ", (-800, -400))
    nt.links.new(mt("ADD", mt("MULTIPLY", U, c1x - c0x), c0x), xy.inputs["X"])
    nt.links.new(mt("SUBTRACT", 1.0 - c0y, mt("MULTIPLY", V, c1y - c0y)), xy.inputs["Y"])
    ti = node(nt, "ShaderNodeTexImage", (-600, -400))
    ti.image = bpy.data.images.load(pr["image"])
    ti.extension = "CLIP"
    nt.links.new(xy.outputs["Vector"], ti.inputs["Vector"])
    mix = node(nt, "ShaderNodeMix", (-150, -200))
    mix.data_type = "RGBA"
    nt.links.new(mt("MULTIPLY", mask, ti.outputs["Alpha"]), mix.inputs[0])
    if base is not None:
        nt.links.new(base, mix.inputs[6])
    else:
        mix.inputs[6].default_value = tuple(bsdf.inputs["Base Color"].default_value)
    col = ti.outputs["Color"]
    if pr.get("lift") is not None:
        # (P2-835) a print's black lifted toward white by `lift` (linear): an ink or enamel black is about 0.02 to 0.03,
        # not the image's 0 (the base colour check wants 30 sRGB at least)
        lf = node(nt, "ShaderNodeMix", (-450, -400))
        lf.data_type = "RGBA"
        lf.blend_type = "MIX"
        lf.inputs[0].default_value = float(pr["lift"])
        nt.links.new(col, lf.inputs[6])
        lf.inputs[7].default_value = (1.0, 1.0, 1.0, 1.0)
        col = lf.outputs[2]
    if pr.get("gain") is not None:
        # (P2-1056) a print's albedo scale (linear): a printed flex or paper white is about 0.8, not the image's 1.0
        g = float(pr["gain"])
        mul = node(nt, "ShaderNodeMix", (-350, -400))
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.inputs[0].default_value = 1.0
        nt.links.new(col, mul.inputs[6])
        mul.inputs[7].default_value = (g, g, g, 1.0)
        col = mul.outputs[2]
    nt.links.new(col, mix.inputs[7])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    return m


def with_target(mat, img, uv="bake"):
    """Adds the bake target image node (active) to a material, on the `bake` UV map."""
    nt = mat.node_tree
    t = node(nt, "ShaderNodeTexImage", (-800, 400))
    t.image = img
    uvn = node(nt, "ShaderNodeUVMap", (-1000, 400))
    uvn.uv_map = uv
    nt.links.new(uvn.outputs["UV"], t.inputs["Vector"])
    for n in nt.nodes:
        n.select = False
    t.select = True
    nt.nodes.active = t
    return t


def swap_materials(objs, make):
    """Replaces every slot of objs with make(original) (keeping a map to put them back)."""
    saved = {}
    cache = {}
    for ob in objs:
        saved[ob.name] = [s.material for s in ob.material_slots]
        for s in ob.material_slots:
            key = s.material.name if s.material else ""
            if key not in cache:
                cache[key] = make(s.material)
            s.material = cache[key]
    return saved


def restore_materials(objs, saved):
    for ob in objs:
        for s, m in zip(ob.material_slots, saved[ob.name]):
            s.material = m


def bbox(objs):
    lo = [1e9] * 3
    hi = [-1e9] * 3
    for ob in objs:
        for v in ob.data.vertices:
            w = ob.matrix_world @ v.co
            for k in range(3):
                lo[k] = min(lo[k], w[k])
                hi[k] = max(hi[k], w[k])
    return lo, hi


def save_png(img, path, depth="8"):
    sc = bpy.context.scene
    s = sc.render.image_settings
    s.file_format = "PNG"
    s.color_mode = "RGBA" if img.name == "albedo" else "RGB"
    s.color_depth = depth
    if img.colorspace_settings.name == "Non-Color":
        # raw values: no view transform on the way out
        sc.view_settings.view_transform = "Standard"
        sc.view_settings.look = "None"
        sc.view_settings.exposure = 0.0
        sc.view_settings.gamma = 1.0
        sc.display_settings.display_device = "sRGB"
        img.save_render(path, scene=sc)
    else:
        img.filepath_raw = path
        img.file_format = "PNG"
        img.save()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    set_cycles(sc, int(JOB.get("samples", 32)))
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.light_settings.distance = float(JOB.get("ao_m", 0.1))
    if world.node_tree is None:
        world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (1, 1, 1, 1)

    kind = JOB["kind"]
    imported = import_any(JOB["low"])
    meshes = [o for o in imported if o.type == "MESH"]
    lods = [o for o in meshes if lod_of(o.name) is not None]
    if not lods:
        lods = [o for o in meshes if not (o.name.endswith("-colonly") or o.name.endswith("-convcolonly"))]
    if not lods:
        raise Refuse("%s has no visible mesh to bake onto" % os.path.basename(JOB["low"]))
    for o in lods:
        if len(o.data.polygons) == 0:
            raise Refuse("%s has no faces" % o.name)
    lods.sort(key=lambda o: lod_of(o.name) or 0)
    lod0s = [o for o in lods if (lod_of(o.name) or 0) == 0]
    colour_attr = lod0s[0].data.color_attributes[0].name if len(lod0s[0].data.color_attributes) else None

    # the high mesh
    if JOB.get("high"):
        highs = [o for o in import_any(JOB["high"]) if o.type == "MESH"]
        if not highs:
            raise Refuse("%s has no mesh" % os.path.basename(JOB["high"]))
        albedo_from = "high"
    elif JOB.get("recipe"):
        spec = importlib.util.spec_from_file_location("recipe", JOB["recipe"])
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        highs = [mod.build(bpy, np, lod0s)]
        albedo_from = "low"
    else:
        raise Refuse("no high source: pass --high <scan or sculpt> or add tools/assets/bake_recipes/%s.py" % kind)
    # the bevel and weld pass (P2-830, bevel_blender.py) on the game mesh, after the high is built from it and before
    # the bake UV: the maps are baked onto the mesh that ships
    bevel_info = None
    if JOB.get("bevel"):
        bspec = importlib.util.spec_from_file_location("bevel_blender", JOB["bevel"]["py"])
        bmod = importlib.util.module_from_spec(bspec)
        bspec.loader.exec_module(bmod)
        bevel_info = bmod.bevel_pass(bpy, np, lods, JOB["bevel"])
    for o in highs:
        # a high with no material slot would bake the EMIT maps (curvature) black: the swap needs a slot to swap
        if not o.material_slots:
            o.data.materials.append(bpy.data.materials.new("high_plain"))
    for o in highs:
        o.data.calc_loop_triangles()
    high_tris = sum(len(o.data.loop_triangles) for o in highs)
    for o in lod0s:
        o.data.calc_loop_triangles()
    low_tris = sum(len(o.data.loop_triangles) for o in lod0s)
    if high_tris <= low_tris:
        raise Refuse("the high mesh (%d triangles) is no denser than the game mesh (%d): nothing to bake" % (high_tris, low_tris))

    # the ground the prop stands on (AO only; never a bake source)
    gm = bpy.data.meshes.new("ground")
    gm.from_pydata([(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new("bake_ground", gm)
    if JOB.get("ground", True):
        sc.collection.objects.link(ground)

    margin_px = int(JOB.get("margin_px", 4))
    unwrap_info = unwrap(lods, 0.004)
    ppm = float(JOB.get("ppm", 512))
    # islands 6 px apart at the shipped side (the bake margin of 4 px never reaches a neighbour island; bilinear reads
    # and the first two mips stay on the island, the empty atlas is filled from the islands, atlas_fill.mjs). Until
    # P2-1007 the gap was 8 px at a 4096 bake, which the 2048 cap halved to 4.
    size, a3, a2 = pack_to_density(lods, lod0s, ppm, float(JOB.get("gap_px", 6)), int(JOB.get("max_size", 2048)))
    texel = size * math.sqrt(a2 / a3)
    # (P2-1055) the classes: the unique atlas over its faces, each tiling slot by its set with its baked maps' texel
    classes = None
    if tiling_slots():
        rows = []
        for slot, r in tiling_slots().items():
            ta = 0.0
            tu = 0.0
            for o in lod0s:
                names = [x.material.name if x.material else "" for x in o.material_slots]
                m = np.array([bool(names) and names[min(p.material_index, len(names) - 1)] == slot for p in o.data.polygons], dtype=bool)
                ta += area_faces(o, m)
                tu += uv_area_faces(o.data, "bake", m)
            rows.append({"slot": slot, "set": r["set"], "tile_m": r["tile_m"], "px_per_m": r["px_per_m"], "area": round(ta, 4),
                         "texel": round(size * math.sqrt(tu / ta), 1) if ta > 0 else 0})
        classes = {"unique": {"texel": round(texel, 1), "area": round(a3, 4)}, "tiling": rows}
        for o in lods:
            tile_uv(o)

    lo, hi = bbox(lods)
    cage = float(JOB.get("cage_m", 0.02))
    ray = float(JOB.get("ray_m", 0.04))

    def bake_into(img, typ, from_high, mat_make=None, pass_filter=None, low_mat_make=None):
        first = True
        for ob in lods:
            saved_low = None
            if low_mat_make is not None:
                saved_low = swap_materials([ob], low_mat_make)
            mats = {s.material for s in ob.material_slots if s.material}
            temp = []
            for m in mats:
                temp.append((m, with_target(m, img)))
            saved_high = swap_materials(highs, mat_make) if (from_high and mat_make) else None
            if from_high:
                select_only(highs + [ob], ob)
            else:
                select_only([ob], ob)
            # (a bake of the game mesh's own surface needs it seen by the camera rays, and flat shading: flat_shading)
            ray_visible(ob, not from_high)
            saved_smooth = None if from_high else flat_shading(ob)
            kw = dict(type=typ, use_selected_to_active=from_high, margin=margin_px, use_clear=first,
                      target="IMAGE_TEXTURES", uv_layer="bake")
            if from_high:
                kw.update(cage_extrusion=cage, max_ray_distance=ray)
            if typ == "NORMAL":
                kw.update(normal_space="TANGENT", normal_r="POS_X", normal_g="POS_Y", normal_b="POS_Z")
            if pass_filter:
                kw["pass_filter"] = pass_filter
            kw = op_kwargs(bpy.ops.object.bake, **kw)
            if "margin_type" in {p.identifier for p in bpy.ops.object.bake.get_rna_type().properties}:
                kw["margin_type"] = "EXTEND"
            bpy.ops.object.bake(**kw)
            first = False
            if saved_smooth is not None:
                restore_shading(ob, saved_smooth)
            for m, t in temp:
                m.node_tree.nodes.remove(t)
            if saved_high:
                restore_materials(highs, saved_high)
            if saved_low:
                restore_materials([ob], saved_low)

    # the game mesh hides from every ray while the high is baked onto it (its own AO and shadows would darken the maps)
    for ob in lods:
        ray_visible(ob, False)
    for ob in imported:
        if ob not in lods and ob.type == "MESH":
            ob.hide_render = True

    def image(name, colour=False):
        img = bpy.data.images.new(name, size, size, alpha=(name == "albedo"), float_buffer=not colour)
        img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        return img

    maps = {}
    img_n = image("normal")
    bake_into(img_n, "NORMAL", True)
    maps["normal"] = img_n
    img_ao = image("occlusion")
    bake_into(img_ao, "AO", True)
    maps["occlusion"] = img_ao
    img_c = image("curvature")
    curv_mat = emission_material("bake_curvature", lambda nt: curvature_socket(nt, float(JOB.get("curv_m", 0.004))))
    bake_into(img_c, "EMIT", True, mat_make=lambda m: curv_mat)
    maps["curvature"] = img_c
    img_p = image("position")
    pos_mat = emission_material("bake_position", lambda nt: position_socket(nt, lo, hi))
    bake_into(img_p, "EMIT", False, low_mat_make=lambda m: pos_mat)
    maps["position"] = img_p
    img_a = image("albedo", colour=True)

    def albedo_material(m, attr, tint):
        # (P2-852) an emit_glow slot (a signal's lenses and digits) is drawn by its vertex colour (prop_glow.gdshader),
        # never by the atlas: its pixels take the housing's dusty black, not the dark lens glass, so the atlas the
        # base colour check measures holds only what the baked slots draw
        if m is not None and m.name.startswith("emit_glow"):
            return colour_attribute_material("bake_albedo_%s" % m.name, None, (0.227, 0.227, 0.22))
        mat = colour_attribute_material("bake_albedo_%s" % (m.name if m else ""), attr, tint)
        for pr in JOB.get("prints") or []:
            if m is not None and pr.get("slot") == m.name:
                add_print(mat, pr)
        return mat
    if albedo_from == "high":
        bake_into(img_a, "DIFFUSE", True, pass_filter={"COLOR"})
    else:
        tints = JOB.get("tints") or {}
        bake_into(img_a, "DIFFUSE", False, pass_filter={"COLOR"},
                  low_mat_make=lambda m: albedo_material(m, colour_attr, tints.get(m.name if m else "")))
    maps["albedo"] = img_a

    files = {}
    for name, img in maps.items():
        p = os.path.join(OUT, "%s_%s.png" % (kind, name))
        save_png(img, p, "16" if name == "position" else "8")
        files[name] = p
    # reload the saved files into the materials, so the exporter embeds the PNG bytes as written
    disk = {name: bpy.data.images.load(p) for name, p in files.items()}
    for name in ("normal", "occlusion", "curvature", "position"):
        disk[name].colorspace_settings.name = "Non-Color"
    # the wear states (P2-826, tools/assets/wear_blender.py): albedo and roughness per state from these maps
    wear_files = None
    if JOB.get("wear"):
        wspec = importlib.util.spec_from_file_location("wear_blender", JOB["wear"]["py"])
        wmod = importlib.util.module_from_spec(wspec)
        wspec.loader.exec_module(wmod)
        # (P2-1047) the bounds carry x too: a layer placed in the model's x (run-off under a sill's ends) reads it back
        wear_files = wmod.bake_wear(bpy, JOB, lods, disk, (lo[2], hi[2], lo[0], hi[0]), size, bake_into, save_png, OUT, kind)

    # the export materials: library names kept, the baked maps on the `bake` UV
    for m in {s.material for ob in lods for s in ob.material_slots if s.material}:
        nt = m.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        out = node(nt, "ShaderNodeOutputMaterial", (600, 0))
        bsdf = node(nt, "ShaderNodeBsdfPrincipled", (300, 0))
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        bsdf.inputs["Roughness"].default_value = 0.8
        bsdf.inputs["Metallic"].default_value = 0.0
        uvn = node(nt, "ShaderNodeUVMap", (-700, 0))
        uvn.uv_map = "bake"
        if m.name in keep_slots():
            # (P2-867) a kept library slot: no texture at all (the game draws the library's shader by its paint, COLOR_0)
            bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
            continue
        tr = tiling_slots().get(m.name)
        if tr is not None:
            # (P2-1055) a tiling slot: the set draws its colour in the game (by the glb's extras); here its mean
            ml = tr.get("mean_lin") or [0.18, 0.18, 0.18]
            bsdf.inputs["Base Color"].default_value = (ml[0], ml[1], ml[2], 1.0)
        else:
            ta = node(nt, "ShaderNodeTexImage", (-300, 300))
            ta.image = disk["albedo"]
            nt.links.new(uvn.outputs["UV"], ta.inputs["Vector"])
            nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])
        tn = node(nt, "ShaderNodeTexImage", (-300, -100))
        tn.image = disk["normal"]
        nt.links.new(uvn.outputs["UV"], tn.inputs["Vector"])
        nm = node(nt, "ShaderNodeNormalMap", (0, -100))
        nm.uv_map = "bake"
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        # occlusion through the exporter's settings group (glTF occlusionTexture)
        grp = bpy.data.node_groups.get("glTF Material Output")
        if grp is None:
            grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
            grp.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        g = node(nt, "ShaderNodeGroup", (300, -400))
        g.node_tree = grp
        to = node(nt, "ShaderNodeTexImage", (-300, -400))
        to.image = disk["occlusion"]
        nt.links.new(uvn.outputs["UV"], to.inputs["Vector"])
        sep = node(nt, "ShaderNodeSeparateColor", (0, -400))
        nt.links.new(to.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Red"], g.inputs["Occlusion"])

    # (P2-867) the kept library slots take their source UV back, after every bake
    if keep_slots():
        for o in lods:
            keep_uv(o)
    # export: the game mesh and its empties (collision body and shape, front marker), never the high or the ground
    for o in highs:
        bpy.data.objects.remove(o, do_unlink=True)
    if ground.name in sc.collection.objects:
        sc.collection.objects.unlink(ground)
    glb = os.path.join(OUT, "%s.glb" % kind)
    select_only([o for o in imported if o.name in bpy.data.objects])
    # (P2-852) a kind with an emit_glow slot (the signal's lenses and digits) keeps its paint as COLOR_0: the game's
    # glow shader draws that slot by its vertex colour (prop_glow.gdshader), the baked maps never reach it
    vcol = "NONE"
    if keep_slots() or any(s.material and s.material.name.startswith("emit_glow") for o in lods for s in o.material_slots):
        vals = [i.identifier for i in bpy.ops.export_scene.gltf.get_rna_type().properties["export_vertex_color"].enum_items] \
            if "export_vertex_color" in {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties} else []
        vcol = "ACTIVE" if "ACTIVE" in vals else "NONE"
    bpy.ops.export_scene.gltf(**op_kwargs(
        bpy.ops.export_scene.gltf, filepath=glb, export_format="GLB", use_selection=True, export_yup=True,
        export_apply=False, export_texcoords=True, export_normals=True, export_tangents=True,
        export_vertex_color=vcol, export_image_format="AUTO", export_materials="EXPORT", export_extras=False,
        export_animations=False, export_lights=False, export_cameras=False))

    done({
        "kind": kind, "glb": glb, "maps": files, "size": size, "texel": round(texel, 1), "ppm": ppm,
        "worldArea": round(a3, 5), "uvFraction": round(a2, 4), "highTris": high_tris, "lowTris": low_tris,
        "lods": [o.name for o in lods], "albedoFrom": albedo_from, "bounds": {"min": lo, "max": hi},
        "blender": bpy.app.version_string, "samples": sc.cycles.samples, "wear": wear_files, "bevel": bevel_info,
        "unwrap": unwrap_info, "lodDensity": LOD_DENSITY, "classes": classes,
    })


try:
    main()
except Refuse as e:
    done({"error": str(e)})
