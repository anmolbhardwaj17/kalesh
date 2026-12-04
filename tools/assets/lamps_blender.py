# The street lamps built in Blender (P2-842, harness/design/BLENDER_TASKS.md B8; node wrapper tools/assets/lamps_model.mjs).
# Two halves from one description of each lamp, so the game mesh and the high always agree:
#   low   the game mesh: <kind>_LOD0..2 under <kind>, the collision body and shape empties, the front marker, written to
#         a glb (run as a script: blender -b --factory-startup -P lamps_blender.py -- <job.json>)
#   high  the detailed source the maps are baked from (bake_recipes/<kind>.py calls build_high(bpy, np, kind)): the same
#         parts with every arris rounded, the welds, the bolts and nuts, the door's gap and louvres, the lens bezel and
#         the heat sink fins, in real sizes (every relief is modelled geometry)
# Blender space: +Z up, east +X, north +Y (the glTF exporter writes +Y up and -Z north: the game's axes). The model's
# front (the road the lamp lights) is Blender -Y, glTF +Z, as in the code kind game/world/props/kinds/lamp_street_pole.gd.
#
# lamp_street_pole, the common Delhi road lamp (road_set.json "lamp"; Commons photos barakhamba_2022 Barakhamba Road
# 2022-08-30, mathura_road_2014 Mathura Road 2014-05-13, knowledge_park_2021): a hot dip galvanised octagonal mast
# folded from one sheet (a single seam weld up one face), 0.2 m across the flats at the foot and 0.1 m at the top, 9 m
# to the arm root, on a square base plate with four anchor bolts, double nuts and washers, an octagonal shroud over the
# foot, the PWD feeder box (the cable door) on its road face at 0.8 m with its louvres, hinges and lock, a cable gland
# and conduit into the shroud, a collar with two grub screws at the top, and twin swan neck arms of 64 mm tube, each
# clamped into the spigot of a die-cast LED luminaire: a flat housing with heat sink fins on its back and a tempered
# glass panel in a bezel underneath (the lens slot, the street lamp lens shader: dull by day, lit at night).
import json
import math
import os
import sys

KIND_PARTS = {}

H = 9.0
LIGHTS_Y = 9.27
HEAD_X = 1.75
# the LED head's side outline (x out along the arm, up; the lens plane at 0): 0.1 m deep at the arm, 0.05 at the tip
HOUSING = [(-0.33, 0.0), (0.3, 0.0), (0.33, 0.025), (0.3, 0.052), (-0.18, 0.1), (-0.33, 0.092)]
HOUSING_W = 0.13
FIN = [(-0.16, 0.08), (0.2, 0.035), (0.2, 0.06), (-0.16, 0.115)]
# the glass panel in its bezel (local x, half width across)
GLASS = (-0.27, 0.25, 0.105)


class Mesh:
    """Triangles and quads in one list with a material index each, under a transform stack (Blender space)."""

    def __init__(self, Matrix, Vector):
        self.M = Matrix
        self.V = Vector
        self.verts = []
        self.faces = []
        self.mats = []
        self.stack = [Matrix.Identity(4)]
        self.mat = 0

    def push(self, m):
        self.stack.append(self.stack[-1] @ m)

    def pop(self):
        self.stack.pop()

    def _v(self, p):
        self.verts.append(tuple(self.stack[-1] @ self.V(p)))
        return len(self.verts) - 1

    def face(self, pts):
        ids = [self._v(p) for p in pts]
        self.faces.append(ids)
        self.mats.append(self.mat)
        return ids

    def ring(self, n, r, z, phase=0.0, rx=None, ry=None):
        rx = r if rx is None else rx
        ry = r if ry is None else ry
        return [self._v((rx * math.cos(phase + 2 * math.pi * k / n), ry * math.sin(phase + 2 * math.pi * k / n), z)) for k in range(n)]

    def bridge(self, a, b, closed=True):
        n = len(a)
        for k in range(n if closed else n - 1):
            k1 = (k + 1) % n
            self.faces.append([a[k], a[k1], b[k1], b[k]])
            self.mats.append(self.mat)

    def cap(self, ring, up):
        self.faces.append(list(ring) if up else list(reversed(ring)))
        self.mats.append(self.mat)

    def prism(self, n, r0, r1, z0, z1, top=True, bottom=False, phase=0.0):
        a = self.ring(n, r0, z0, phase)
        b = self.ring(n, r1, z1, phase)
        self.bridge(a, b)
        if top:
            self.cap(b, True)
        if bottom:
            self.cap(a, False)

    def box(self, lo, hi, skip=()):
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        quads = {
            "-z": [(x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (x1, y0, z0)],
            "+z": [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
            "-y": [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
            "+y": [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
            "-x": [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
            "+x": [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
        }
        for k, q in quads.items():
            if k not in skip:
                self.face(q)

    def tube(self, pts, r, sides, end_cap=False):
        """A round tube along a polyline (parallel transported rings)."""
        V = self.V
        P = [V(p) for p in pts]
        tang = []
        for i in range(len(P)):
            a = P[max(0, i - 1)]
            b = P[min(len(P) - 1, i + 1)]
            tang.append((b - a).normalized())
        ref = V((0, 1, 0)) if abs(tang[0].y) < 0.9 else V((1, 0, 0))
        n0 = tang[0].cross(ref).normalized()
        rings = []
        for i, p in enumerate(P):
            if i:
                n0 = (n0 - tang[i] * n0.dot(tang[i])).normalized()
            b0 = tang[i].cross(n0).normalized()
            rings.append([self._v(tuple(p + (n0 * math.cos(2 * math.pi * k / sides) + b0 * math.sin(2 * math.pi * k / sides)) * r)) for k in range(sides)])
        for a, b in zip(rings, rings[1:]):
            self.bridge(a, b)
        if end_cap:
            self.cap(rings[-1], True)

    def lathe(self, prof, n, phase=0.0):
        """A turned part: (radius, z) points from one end to the other, each a ring of `n` (a radius of 0 is one point
        on the axis, closing the end). Faces point out when the profile runs upward on the outside."""
        rings = []
        for r, z in prof:
            rings.append([self._v((0.0, 0.0, z))] if r <= 1e-6 else self.ring(n, r, z, phase))
        for a, b in zip(rings, rings[1:]):
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                for k in range(n):
                    self.faces.append([a[0], b[(k + 1) % n], b[k]])
                    self.mats.append(self.mat)
            elif len(b) == 1:
                for k in range(n):
                    self.faces.append([a[k], a[(k + 1) % n], b[0]])
                    self.mats.append(self.mat)
            else:
                self.bridge(a, b)

    def fluted(self, r_out, r_in, z0, z1, flutes, seg, rows=1):
        """A fluted drum: `flutes` round flutes between the fillets (r_out) and the flute bottoms (r_in), `seg` steps a
        quarter flute, `rows` rows from z0 to z1, its top closed."""
        per = 4 * seg
        cnt = flutes * per
        prev = None
        for i in range(rows + 1):
            z = z0 + (z1 - z0) * i / rows
            ring = []
            for k in range(cnt):
                t = 2 * math.pi * k / cnt
                f = (k % per) / per
                d = math.sin(math.pi * min(1.0, max(0.0, (f - 0.125) / 0.75)))
                r = r_out + (r_in - r_out) * d
                ring.append(self._v((r * math.cos(t), r * math.sin(t), z)))
            if prev is not None:
                self.bridge(prev, ring)
            prev = ring
        self.cap(prev, True)

    def slab(self, outline, w0, w1):
        """A flat 2D outline (x, up) extruded across from w0 to w1 (local y)."""
        a = [self._v((x, w0, z)) for x, z in outline]
        b = [self._v((x, w1, z)) for x, z in outline]
        n = len(outline)
        for k in range(n):
            k1 = (k + 1) % n
            self.faces.append([a[k1], a[k], b[k], b[k1]])
            self.mats.append(self.mat)
        # the outline runs anticlockwise in (x, up), so its own order faces -y: the w0 side as listed, the w1 side reversed
        self.faces.append(list(a))
        self.mats.append(self.mat)
        self.faces.append(list(reversed(b)))
        self.mats.append(self.mat)


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n):
        t = i / (n - 1)
        u = 1 - t
        out.append(tuple(p0[k] * u * u * u + p1[k] * 3 * u * u * t + p2[k] * 3 * u * t * t + p3[k] * t * t * t for k in range(3)))
    return out


def arm_points(sx, n):
    """The swan neck arm from inside the collar to the head's spigot (as the code kind's arm())."""
    return bezier((0, 0, H - 0.2), (0, 0, H + 0.34), (sx * 0.62, 0, H + 0.4), (sx * 1.47, 0, LIGHTS_Y + 0.06), n)


def head_matrix(Matrix, Vector, sx):
    """The head's frame: x out along the arm, z up, tilted 5 degrees up at its outer end."""
    yaw = 0.0 if sx > 0 else math.pi
    return Matrix.Translation(Vector((sx * HEAD_X, 0, LIGHTS_Y))) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(math.radians(5.0), 4, Vector((0, -1, 0)))


# ---------------------------------------------------------------------------------------------------------- low


def street_pole_low(m, lod):
    """lamp_street_pole's game mesh at a level: 0 about 500 triangles, 1 about 150, 2 about 30 (budget 600, 200, 40)."""
    M, V = m.M, m.V
    m.mat = 0
    ph = math.pi / 8
    if lod < 2:
        m.box((-0.22, -0.22, 0.0), (0.22, 0.22, 0.028), skip=("-z",))
        a = m.ring(8, 0.16, 0.028, ph)
        b = m.ring(8, 0.115, 0.45, ph)
        m.bridge(a, b)
        # the shroud's top ring closed round the mast
        m.bridge(b, m.ring(8, 0.1, 0.45, ph))
    if lod == 0:
        for cx, cy in [(-0.17, -0.17), (0.17, -0.17), (-0.17, 0.17), (0.17, 0.17)]:
            m.push(M.Translation(V((cx, cy, 0.0))))
            m.prism(6, 0.026, 0.026, 0.028, 0.056, top=True, phase=0.3)
            m.pop()
        # the feeder box on the road face (-Y), its lock boss and hinges, the gland and conduit into the shroud
        m.box((-0.08, -0.17, 0.8), (0.08, -0.07, 1.22), skip=("+y",))
        m.box((0.052, -0.188, 0.98), (0.07, -0.17, 1.04), skip=("+y",))
        for hz in (0.86, 1.15):
            m.box((-0.082, -0.172, hz), (-0.072, -0.155, hz + 0.05), skip=("+x",))
        m.push(M.Translation(V((0, -0.115, 0))))
        m.prism(6, 0.019, 0.019, 0.77, 0.8, top=False)
        m.pop()
        m.tube([(0, -0.115, 0.775), (0, -0.112, 0.6), (0, -0.085, 0.44)], 0.011, 4)
    sides = 8 if lod < 2 else 4
    # the mast in rows (6 at level 0, 2 at level 1): the bake cuts its UV strips at these rings (bake_blender.py
    # split_long), or one 8.5 m strip sets the atlas scale on its own
    z0 = 0.45 if lod < 2 else 0.0
    rows = [6, 2, 1][lod]
    b = None
    for i in range(rows + 1):
        t = i / rows
        ring = m.ring(sides, 0.1 + (0.05 - 0.1) * t, z0 + (H - z0) * t, math.pi / sides)
        if b is not None:
            m.bridge(b, ring)
        b = ring
    if lod == 0:
        m.prism(8, 0.072, 0.072, H - 0.28, H - 0.06, top=True, phase=ph)
    elif lod == 1:
        m.cap(b, True)
    for sx in (-1.0, 1.0):
        m.mat = 0
        n, s = [(8, 6), (4, 4), (2, 3)][lod]
        m.tube(arm_points(sx, n), 0.032, s)
        hm = head_matrix(M, V, sx)
        m.push(hm)
        if lod < 2:
            m.slab(HOUSING, -HOUSING_W, HOUSING_W)
        else:
            m.face([(-0.33, -HOUSING_W, 0.06), (0.32, -HOUSING_W, 0.04), (0.32, HOUSING_W, 0.04), (-0.33, HOUSING_W, 0.06)])
        if lod == 0:
            m.tube([(-0.42, 0, 0.055), (-0.27, 0, 0.06)], 0.045, 4)
            for fz in (-0.055, 0.055):
                m.slab(FIN, fz - 0.006, fz + 0.006)
        # the glass under its bezel: the lens slot, a hair under the housing's underside
        m.mat = 1
        x0, x1, hw = GLASS
        m.face([(x0, hw, -0.002), (x1, hw, -0.002), (x1, -hw, -0.002), (x0, -hw, -0.002)])
        m.pop()


# -------------------------------------------------------------------------------------- cc_lamp_heritage (low)
# The Chandni Chowk heritage post (owner photos chandni_chowk_main 01 and 02, 2026-11-14; the code kind
# game/world/props/kinds/cc_lamp_heritage.gd): a charcoal cast iron post 4.5 m to its finial, a fluted base on a
# plinth ring, a tapered shaft with two cast rings, two shepherd's crook arms tied to the post by three rungs each,
# turning over in a half circle 0.3 m across to a pendant lantern 0.74 m out: a knob, a domed cap with a flared brim,
# a band and a milky glass globe (the lens slot).
ARM_X0, ARM_X1, ARM_Y0, ARM_C, ARM_R = 0.14, 0.74, 3.8, 4.16, 0.3
RUNGS = [3.86, 3.96, 4.06]
SHAFT = [(0.07, 0.47), (0.062, 1.3), (0.075, 1.32), (0.075, 1.36), (0.06, 1.38), (0.053, 2.5), (0.066, 2.52),
         (0.066, 2.56), (0.051, 2.58), (0.046, 3.78), (0.062, 3.8), (0.062, 3.84), (0.045, 3.86), (0.045, 4.12), (0.062, 4.15),
         (0.062, 4.19), (0.03, 4.21), (0.05, 4.25), (0.052, 4.29), (0.03, 4.33), (0.012, 4.38), (0.0, 4.5)]
CAP = [(0.0, 4.06), (0.016, 4.05), (0.02, 4.0), (0.055, 3.97), (0.1, 3.91), (0.14, 3.83), (0.176, 3.785), (0.18, 3.77),
       (0.168, 3.76), (0.15, 3.755), (0.15, 3.735), (0.0, 3.735)]
GLOBE = [(0.148, 3.735), (0.16, 3.67), (0.157, 3.58), (0.135, 3.5), (0.085, 3.455), (0.0, 3.445)]


def crook(sx, steps):
    pts = [(sx * ARM_X0, 0.0, ARM_Y0)]
    cx = (ARM_X0 + ARM_X1) * 0.5
    for k in range(steps + 1):
        a = math.pi * (1.0 - k / steps)
        pts.append((sx * (cx + math.cos(a) * ARM_R), 0.0, ARM_C + math.sin(a) * ARM_R))
    pts.append((sx * ARM_X1, 0.0, 4.06))
    return pts


def heritage_low(m, lod):
    """cc_lamp_heritage's game mesh: level 0 about 1,500 triangles, 1 about 500, 2 about 120 (budget 2000, 800, 200)."""
    M, V = m.M, m.V
    m.mat = 0
    rn = [12, 8, 5][lod]
    if lod == 0:
        m.lathe([(0.17, 0.0), (0.17, 0.05), (0.155, 0.07), (0.125, 0.09), (0.0, 0.09)], 16)
        m.fluted(0.13, 0.116, 0.09, 0.4, 10, 1)
        m.lathe([(0.116, 0.4), (0.1, 0.44), (0.07, 0.47)], 16)
        m.lathe(SHAFT, rn)
    elif lod == 1:
        m.lathe([(0.17, 0.0), (0.17, 0.06), (0.125, 0.09), (0.125, 0.4), (0.07, 0.47), (0.046, 3.78), (0.062, 3.82), (0.045, 3.86),
                 (0.045, 4.15), (0.05, 4.27), (0.0, 4.5)], rn)
    else:
        m.lathe([(0.15, 0.0), (0.12, 0.45), (0.05, 4.1), (0.0, 4.5)], 4)
    an = [6, 4, 3][lod]
    steps = [12, 6, 3][lod]
    for sx in (-1.0, 1.0):
        m.mat = 0
        m.tube(crook(sx, steps), 0.022, an)
        if lod == 0:
            for z in RUNGS:
                m.tube([(sx * 0.04, 0, z), (sx * (ARM_X0 - 0.01), 0, z)], 0.011, 4)
        n = [12, 8, 4][lod]
        m.push(M.Translation(V((sx * ARM_X1, 0, 0))))
        cap = CAP
        if lod == 1:
            cap = [(0.0, 4.06), (0.02, 4.0), (0.14, 3.83), (0.18, 3.77), (0.15, 3.735), (0.0, 3.735)]
        elif lod == 2:
            cap = [(0.0, 4.06), (0.18, 3.77), (0.0, 3.735)]
        m.lathe(list(reversed(cap)), n)
        m.mat = 1
        g = GLOBE if lod == 0 else [(0.148, 3.735), (0.16, 3.62), (0.12, 3.48), (0.0, 3.445)]
        if lod == 2:
            g = [(0.148, 3.735), (0.16, 3.6), (0.0, 3.445)]
        m.lathe(list(reversed(g)), n)
        m.pop()


LOW = {"lamp_street_pole": street_pole_low, "cc_lamp_heritage": heritage_low}
MATERIALS = {"lamp_street_pole": ["metal_galvanised", "emit_lamp_head"], "cc_lamp_heritage": ["metal_painted_dark", "emit_lamp_head"]}
COLLISION = {"lamp_street_pole": {"centre_z": 4.7}, "cc_lamp_heritage": {"centre_z": 2.25}}
FRONT = {"lamp_street_pole": (0.0, 0.27, 4.6916), "cc_lamp_heritage": (0.0, 0.23, 2.25)}


def to_object(bpy, m, name, mats):
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.verts, [], m.faces)
    me.update(calc_edges=True)
    for mat in mats:
        me.materials.append(mat)
    me.polygons.foreach_set("material_index", m.mats)
    me.validate()
    for p in me.polygons:
        p.use_smooth = False
    ob = bpy.data.objects.new(name, me)
    return ob


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    mats = []
    for name in MATERIALS[kind]:
        mt = bpy.data.materials.new(name)
        mt.use_nodes = True
        mats.append(mt)
    root = bpy.data.objects.new(kind, None)
    sc.collection.objects.link(root)
    tris = []
    for lod in range(3):
        m = Mesh(Matrix, Vector)
        LOW[kind](m, lod)
        ob = to_object(bpy, m, "%s_LOD%d" % (kind, lod), mats)
        sc.collection.objects.link(ob)
        ob.parent = root
        ob.data.calc_loop_triangles()
        tris.append(len(ob.data.loop_triangles))
    body = bpy.data.objects.new("%s_body" % kind, None)
    sc.collection.objects.link(body)
    body.parent = root
    shape = bpy.data.objects.new("%s_shape" % kind, None)
    sc.collection.objects.link(shape)
    shape.parent = body
    shape.location = (0, 0, COLLISION[kind]["centre_z"])
    front = bpy.data.objects.new("front", None)
    sc.collection.objects.link(front)
    front.parent = root
    front.location = FRONT[kind]
    for o in sc.collection.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
                              export_texcoords=True, export_normals=True, export_materials="EXPORT", export_extras=False,
                              export_animations=False, export_lights=False, export_cameras=False)
    return {"glb": out, "tris": tris, "blender": bpy.app.version_string}


# --------------------------------------------------------------------------------------------------------- high


def _bevelled(bpy, m, name, width, segments=3, angle=30.0, subd=0):
    """A part of the high: its mesh welded, every arris over `angle` rounded by `width`, optionally subdivided."""
    import bmesh
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.verts, [], m.faces)
    me.update(calc_edges=True)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if width > 0:
        bev = ob.modifiers.new("bevel", "BEVEL")
        bev.width = width
        bev.segments = segments
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(angle)
        if hasattr(bev, "clamp_overlap"):
            bev.clamp_overlap = True
    if subd:
        sub = ob.modifiers.new("subd", "SUBSURF")
        sub.subdivision_type = "SIMPLE"
        sub.levels = subd
        sub.render_levels = subd
    dg = bpy.context.evaluated_depsgraph_get()
    high = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = high
    bpy.data.meshes.remove(me)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def _pole_rings(m, sides, r0, r1, z0, z1, step, phase):
    """A tapered prism with a ring every `step` metres (so the bevel and the curvature bake have rows to work on)."""
    n = max(1, int(math.ceil((z1 - z0) / step)))
    prev = None
    for i in range(n + 1):
        t = i / n
        ring = m.ring(sides, r0 + (r1 - r0) * t, z0 + (z1 - z0) * t, phase)
        if prev is not None:
            m.bridge(prev, ring)
        prev = ring
    return prev


def street_pole_high(bpy, Matrix, Vector):
    parts = []
    ph = math.pi / 8

    def part(name, width, build, segments=3, angle=30.0, subd=0):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(_bevelled(bpy, m, name, width, segments, angle, subd))

    # the base plate (a 4 mm round on its sawn edges)
    part("plate", 0.004, lambda m: m.box((-0.22, -0.22, 0.0), (0.22, 0.22, 0.028), skip=("-z",)))

    # the anchor bolts: a washer, a hex nut, a lock nut over it and the threaded stud standing out of them
    def bolts(m):
        for cx, cy in [(-0.17, -0.17), (0.17, -0.17), (-0.17, 0.17), (0.17, 0.17)]:
            m.push(Matrix.Translation(Vector((cx, cy, 0.0))))
            m.prism(24, 0.03, 0.03, 0.028, 0.032, top=True)
            m.prism(6, 0.026, 0.026, 0.032, 0.054, top=True, phase=0.3)
            m.prism(6, 0.024, 0.024, 0.055, 0.068, top=True, phase=0.55)
            m.prism(16, 0.0105, 0.0105, 0.068, 0.084, top=True)
            m.pop()
    part("bolts", 0.0015, bolts, segments=2)

    # the shroud and a fillet weld bead round its foot on the plate
    def shroud(m):
        top = _pole_rings(m, 8, 0.16, 0.115, 0.028, 0.45, 0.05, ph)
        inner = m.ring(8, 0.1, 0.45, ph)
        m.bridge(top, inner)
    part("shroud", 0.006, shroud, segments=3)
    part("shroud_weld", 0.0, lambda m: m.tube([(0.163 * math.cos(a), 0.163 * math.sin(a), 0.031) for a in [2 * math.pi * k / 96 for k in range(97)]], 0.004, 8))

    # the mast: rounded fold lines, a ring every 0.25 m, and its one seam weld up the back face (+Y), a 4 mm bead
    # (the press brake bends each fold to about a 15 mm radius: a soft fold, not an arris the wear chips; at 7 mm the
    # curvature bake read every fold as an edge and the old state ran a rust line up all eight)
    part("mast", 0.015, lambda m: _pole_rings(m, 8, 0.1, 0.05, 0.45, H, 0.25, ph), segments=4, angle=20.0)

    def seam(m):
        pts = []
        for i in range(0, 91):
            z = 0.47 + (H - 0.3 - 0.47) * i / 90
            r = 0.1 + (0.05 - 0.1) * (z - 0.45) / (H - 0.45)
            pts.append((0.0, r * math.cos(ph) + 0.0005, z))
        m.tube(pts, 0.0025, 6)
    part("seam", 0.0, seam)

    # the collar with two grub screws, and the weld where the arms enter it
    part("collar", 0.004, lambda m: m.prism(8, 0.072, 0.072, H - 0.28, H - 0.06, top=True, phase=ph), segments=3)

    def grubs(m):
        for a in (math.pi / 2 + 0.4, -math.pi / 2 + 0.4):
            d = Vector((math.cos(a), math.sin(a), 0))
            c = Vector((0, 0, H - 0.16)) + d * 0.066
            m.tube([tuple(c), tuple(c + d * 0.016)], 0.009, 6, end_cap=True)
    part("grubs", 0.0, grubs)

    # the feeder box: a 3 mm round, then the door's 2 mm gap, its louvres and a stencil plate as cut grooves
    part("box", 0.003, lambda m: m.box((-0.08, -0.17, 0.8), (0.08, -0.07, 1.22), skip=("+y",)), segments=3)

    def door_gap(m):
        # a thin dark frame proud of the box's face by a hair: the gap reads in the normal and occlusion bakes
        y = -0.1712
        for (x0, z0, x1, z1) in [(-0.07, 0.81, 0.07, 0.814), (-0.07, 1.206, 0.07, 1.21), (-0.07, 0.81, -0.066, 1.21), (0.066, 0.81, 0.07, 1.21)]:
            m.box((x0, y - 0.0012, z0), (x1, y + 0.0012, z1))
        # three louvres near the top of the door (pressed slots with a lip)
        for k in range(3):
            z = 1.14 + 0.018 * k
            m.box((-0.045, -0.176, z), (0.045, -0.170, z + 0.006))
    part("door", 0.0006, door_gap, segments=1)

    def fittings(m):
        m.box((0.052, -0.188, 0.98), (0.07, -0.17, 1.04), skip=("+y",))
        for hz in (0.86, 1.15):
            m.push(Matrix.Translation(Vector((-0.077, -0.1635, hz))))
            m.prism(12, 0.0055, 0.0055, 0.0, 0.05, top=True, bottom=True)
            m.pop()
    part("fittings", 0.0015, fittings, segments=2)

    def keyhole(m):
        m.tube([(0.061, -0.1882, 1.01), (0.061, -0.193, 1.01)], 0.006, 12, end_cap=True)
    part("keyhole", 0.0, keyhole)

    def gland(m):
        m.push(Matrix.Translation(Vector((0, -0.115, 0))))
        m.prism(6, 0.019, 0.019, 0.77, 0.8, top=False)
        m.pop()
        pts = bezier((0, -0.115, 0.775), (0, -0.114, 0.66), (0, -0.11, 0.55), (0, -0.085, 0.44), 16)
        m.tube(pts, 0.011, 16)
    part("gland", 0.0015, gland, segments=2)

    for sx in (-1.0, 1.0):
        part("arm%d" % sx, 0.0, lambda m, sx=sx: m.tube(arm_points(sx, 48), 0.032, 24))
        part("arm_weld%d" % sx, 0.0, lambda m, sx=sx: m.tube([(0.072 * math.cos(a), 0.072 * math.sin(a), H - 0.06) for a in [2 * math.pi * k / 48 for k in range(49)]], 0.003, 6))
        hm = head_matrix(Matrix, Vector, sx)

        def housing(m, hm=hm):
            m.push(hm)
            m.slab(HOUSING, -HOUSING_W, HOUSING_W)
            m.pop()
        part("housing%d" % sx, 0.008, housing, segments=3, subd=0)

        def fins(m, hm=hm):
            m.push(hm)
            for k in range(9):
                fz = -0.1 + 0.025 * k
                m.slab(FIN, fz - 0.0035, fz + 0.0035)
            m.pop()
        part("fins%d" % sx, 0.0015, fins, segments=2)

        def spigot(m, hm=hm):
            m.push(hm)
            m.tube([(-0.42, 0, 0.055), (-0.27, 0, 0.06)], 0.045, 20, end_cap=False)
            for bx in (-0.39, -0.31):
                m.tube([(bx, 0, 0.1), (bx, 0, 0.112)], 0.008, 6, end_cap=True)
            m.pop()
        part("spigot%d" % sx, 0.002, spigot, segments=2)

        def bezel(m, hm=hm):
            # the glass's bezel: a 12 mm frame standing 3 mm under the housing, the glass flush inside it
            m.push(hm)
            x0, x1, hw = GLASS
            t = 0.012
            for (a0, b0, a1, b1) in [(x0 - t, -hw - t, x1 + t, -hw), (x0 - t, hw, x1 + t, hw + t), (x0 - t, -hw, x0, hw), (x1, -hw, x1 + t, hw)]:
                m.box((a0, b0, -0.004), (a1, b1, 0.0005))
            m.face([(x0, hw, -0.003), (x1, hw, -0.003), (x1, -hw, -0.003), (x0, -hw, -0.003)])
            m.pop()
        part("bezel%d" % sx, 0.001, bezel, segments=1)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "lamp_street_pole_high"
    return ob


def round_prof(prof, r_max=0.004):
    """A profile with each inner corner rounded a little (a cast ring's arris): three points for each corner."""
    out = [prof[0]]
    for k in range(1, len(prof) - 1):
        a, b, c = prof[k - 1], prof[k], prof[k + 1]
        la = math.hypot(a[0] - b[0], a[1] - b[1])
        lc = math.hypot(c[0] - b[0], c[1] - b[1])
        r = min(r_max, min(la, lc) * 0.3)
        da = ((a[0] - b[0]) / la, (a[1] - b[1]) / la)
        dc = ((c[0] - b[0]) / lc, (c[1] - b[1]) / lc)
        out.append((b[0] + da[0] * r, b[1] + da[1] * r))
        out.append((b[0] + (da[0] + dc[0]) * r * 0.15, b[1] + (da[1] + dc[1]) * r * 0.15))
        out.append((b[0] + dc[0] * r, b[1] + dc[1] * r))
    out.append(prof[-1])
    return out


def heritage_high(bpy, Matrix, Vector):
    """The cast post at full detail: the plinth and neck turned at 64 sides with rounded arrises, the ten flutes round
    in five steps a quarter, every shaft ring rounded, the two halves' casting seam up the shaft, the crooks swept smooth,
    the rungs, the lanterns' caps with their brims and the four screws of each globe's band."""
    parts = []

    def part(name, build, width=0.0, segments=2):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(_bevelled(bpy, m, name, width, segments))

    part("plinth", lambda m: m.lathe(round_prof([(0.17, 0.0), (0.17, 0.045), (0.167, 0.055), (0.155, 0.07), (0.125, 0.09)]), 64))
    part("flutes", lambda m: m.fluted(0.13, 0.116, 0.09, 0.4, 10, 5, rows=12))
    part("neck", lambda m: m.lathe(round_prof([(0.13, 0.4), (0.116, 0.405), (0.11, 0.425), (0.1, 0.44), (0.07, 0.47)]), 48))
    part("shaft", lambda m: m.lathe(round_prof(SHAFT), 40))

    def seams(m):
        # the parting line of the two half moulds: a 1.5 mm fin up both sides of the shaft (across the street)
        for side in (1.0, -1.0):
            pts = []
            for i in range(len(SHAFT) - 3):
                r, z = SHAFT[i]
                pts.append((0.0, side * (r + 0.0004), z))
            m.tube(pts, 0.0012, 4)
    part("seams", seams)
    for sx in (-1.0, 1.0):
        part("crook%d" % sx, lambda m, sx=sx: m.tube(crook(sx, 40), 0.022, 16, end_cap=True))

        def rungs(m, sx=sx):
            for z in RUNGS:
                m.tube([(sx * 0.04, 0, z), (sx * (ARM_X0 - 0.01), 0, z)], 0.011, 10)
                # a cast boss where each rung meets the arm
                m.tube([(sx * (ARM_X0 - 0.024), 0, z), (sx * (ARM_X0 - 0.012), 0, z)], 0.015, 12, end_cap=True)
        part("rungs%d" % sx, rungs)

        def lantern(m, sx=sx):
            m.push(Matrix.Translation(Vector((sx * ARM_X1, 0, 0))))
            m.lathe(list(reversed(round_prof(CAP))), 48)
            m.mat = 1
            m.lathe(list(reversed(GLOBE)), 48)
            m.mat = 0
            for k in range(4):
                a = math.pi / 4 + k * math.pi / 2
                d = Vector((math.cos(a), math.sin(a), 0))
                c = Vector((0, 0, 3.745)) + d * 0.149
                m.tube([tuple(c), tuple(c + d * 0.007)], 0.005, 8, end_cap=True)
            m.pop()
        part("lantern%d" % sx, lantern)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "cc_lamp_heritage_high"
    return ob


HIGH = {"lamp_street_pole": street_pole_high, "cc_lamp_heritage": heritage_high}


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    return HIGH[kind](bpy, Matrix, Vector)


if __name__ == "__main__":
    import bpy  # noqa: E402
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    job = json.load(open(argv[0]))
    try:
        res = build_low(bpy, job["kind"], job["out"])
    except Exception as e:  # the wrapper reads the reason
        res = {"error": "%s: %s" % (type(e).__name__, e)}
    with open(job["done"], "w") as f:
        json.dump(res, f)
