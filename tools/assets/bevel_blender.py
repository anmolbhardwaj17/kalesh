# The bevel and weld pass (P2-830, BLENDER_TASKS.md A3; the rules and the tested pick are in blender_bevel.mjs).
# bake_blender.py loads this file and calls bevel_pass(bpy, np, lods, job) on the game mesh's levels after the high is
# built and before the bake UV is made, so the maps are baked onto the mesh that ships. Per level:
#   weld      merge by distance (job.weld_m), colours first moved to face corners so a weld never blends two parts
#   sharp     every edge sharper than the first angle marked sharp, every face smooth
#   bevel     LOD0 only (job.bevel_lods): a one segment chamfer of job.width_m on the edges over an angle, the first
#             angle of job.angles whose result fits job.budget[0] triangles; none fits: no chamfer (the high's rounded
#             arris reaches the game through the baked normal map)
#   normals   weighted normals (face area, sharp edges kept)
# Returns {width_m, weld_m, budget, lods: [{lod, before, after, chamfer, angle, tried}]}.
import math


def _lod(name):
    n = name.lower()
    for k in range(6):
        if n.endswith("_lod%d" % k):
            return k
    return 0


def _tris(me):
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def _corner_colours(np, me):
    """Point domain colour attributes to the face corner domain (same name), so the weld keeps each part's colour."""
    for a in list(me.color_attributes):
        if a.domain != "POINT":
            continue
        name, dt = a.name, a.data_type
        active = me.color_attributes.active_color_name == name
        vals = np.zeros(len(a.data) * 4, dtype=np.float32)
        a.data.foreach_get("color", vals)
        li = np.zeros(len(me.loops), dtype=np.int64)
        me.loops.foreach_get("vertex_index", li)
        me.color_attributes.remove(a)
        b = me.color_attributes.new(name, dt, "CORNER")
        b.data.foreach_set("color", vals.reshape(-1, 4)[li].ravel())
        if active:
            me.color_attributes.active_color_name = name
            me.color_attributes.render_color_index = me.color_attributes.find(name)


def _select(bpy, ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def _weld(bpy, bmesh, np, ob, weld_m, sharp_deg):
    if ob.data.users > 1:
        ob.data = ob.data.copy()
    _select(bpy, ob)
    # the importer's custom normals belong to the old topology: cleared before the weld (new ones come from the pass)
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except RuntimeError:
        pass
    _corner_colours(np, ob.data)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld_m)
    lim = math.radians(sharp_deg)
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0.0) > lim)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def _bevel_mod(ob, width, angle_deg, segments):
    m = ob.modifiers.new("p2_830_bevel", "BEVEL")
    m.width = width
    m.segments = segments
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle_deg)
    m.harden_normals = False
    if hasattr(m, "clamp_overlap"):
        m.clamp_overlap = True
    return m


def _wn_mod(ob):
    m = ob.modifiers.new("p2_830_wnormals", "WEIGHTED_NORMAL")
    m.mode = "FACE_AREA"
    m.weight = 50
    m.keep_sharp = True
    return m


def _tris_with(bpy, ob, width, angle, segments):
    m = _bevel_mod(ob, width, angle, segments)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    n = _tris(me)
    ev.to_mesh_clear()
    ob.modifiers.remove(m)
    return n


def bevel_pass(bpy, np, lods, job):
    import bmesh
    width_m = float(job["width_m"])
    weld_m = float(job.get("weld_m", 0.0001))
    angles = [float(a) for a in job.get("angles", [30, 45, 60])]
    segments = int(job.get("segments", 1))
    budget = job.get("budget")
    bevel_lods = set(job.get("bevel_lods", [0]))
    out = []
    for ob in lods:
        lod = _lod(ob.name)
        before = _tris(ob.data)
        # object scale: the chamfer and the weld are in metres in the world
        sc = ob.matrix_world.to_scale()
        s = (abs(sc.x) + abs(sc.y) + abs(sc.z)) / 3.0 or 1.0
        _weld(bpy, bmesh, np, ob, weld_m / s, angles[0])
        welded = _tris(ob.data)
        row = {"lod": lod, "before": before, "welded": welded, "chamfer": False, "angle": None, "tried": []}
        cap = None
        if budget and lod < len(budget):
            cap = int(budget[lod])
        if lod in bevel_lods:
            for a in angles:
                n = _tris_with(bpy, ob, width_m / s, a, segments)
                row["tried"].append({"angle": a, "tris": n})
                if cap is None or n <= cap:
                    _bevel_mod(ob, width_m / s, a, segments)
                    row["chamfer"], row["angle"] = True, a
                    break
        _wn_mod(ob)
        _select(bpy, ob)
        for m in list(ob.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
        row["after"] = _tris(ob.data)
        out.append(row)
    return {"width_m": width_m, "weld_m": weld_m, "budget": budget, "lods": out}
