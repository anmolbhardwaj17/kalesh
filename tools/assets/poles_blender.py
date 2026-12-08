# The LT electric pole built in Blender (P2-837, harness/design/BLENDER_TASKS.md B5 part 1; node wrapper
# tools/assets/poles_model.mjs). Two halves from one description, as the street lamps (tools/assets/lamps_blender.py,
# whose mesh builder, bevel and profile helpers this script loads and reuses):
#   low   the game mesh: electric_pole_LOD0..2 under electric_pole, the collision body and shape empties, the front
#         marker, the paint in the vertex colours (raw sRGB, the bake's convention), written to a glb
#         (run as a script: blender -b --factory-startup -P poles_blender.py -- <job.json>)
#   high  the detailed source the maps are baked from (bake_recipes/electric_pole.py calls build_high(bpy, np, kind)):
#         the same parts with every arris rounded, the swage welds, the clamp's U bolts and nuts, the angle iron's
#         rolled heel, the pin insulators' sheds and wire grooves on their pins, the fuse box's door gap, hinges and hasp,
#         the bundle's four strands laid round one another, the tape wound at its joints and the tin board's turned edge
#         (every relief is modelled geometry)
# Blender space: +Z up, east +X, north +Y. The glTF exporter writes +Y up and -Z north (the game's axes), so the pole's
# road face (the code kind's -Z, game/world/props/kinds/electric_pole.gd) is Blender +Y here: a game point (x, y, z) is
# Blender (x, -z, y).
#
# electric_pole, the common Delhi LT distribution pole (the code kind's sources: Street View 05 of Netaji Subhash Marg,
# Oct 2025, and Commons "02 - Old Delhi Bazaar", 2026-02-07, CC BY-SA 4.0): a swaged steel tube pole 9 m tall in three
# sections (170 mm to 4.2 m, 147 mm to 6.6 m, 125 mm to the top, each step a short welded swage), set in a concrete
# muff, painted grey; two 65 mm angle iron cross arms at 8.5 and 8.0 m on its road face, each held by a clamp and a V
# brace, the upper with four porcelain pin insulators (three phases and the neutral), the lower with two (the street
# light phase and its neutral); the LT fuse box at 3 m with its feed dropping into a GI pipe, the riser tied up the
# pole to the lower arm, the second bundle of four strands down the east side in slack loops between its ties into the
# box, tape at its joints, a coil of spare cable at 4.6 m behind the pole; a tin board tied on with wire on the west
# side; five posters pasted round the lower pole (baked into the albedo from the code kind's poster atlas:
# tools/assets/blender_bake.mjs PRINTS). The kit_cables span still meets the lower arm (kit_cables.gd SPAN y 7.85,
# z -0.08). The pole transformer is a kind of its own (B5 part 2): one on every pole would break the street's logic.
import importlib.util
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# loading lamps_blender.py by path would leave an untracked tools/assets/__pycache__ behind
sys.dont_write_bytecode = True
_spec = importlib.util.spec_from_file_location("lamps_blender", os.path.join(HERE, "lamps_blender.py"))
LB = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(LB)

KIND = "electric_pole"
H = 9.0
# the three swaged sections: (z from, z to, radius); a 0.12 m swage cone joins each to the next
SECTIONS = [(0.53, 4.2, 0.085), (4.32, 6.6, 0.0735), (6.72, H, 0.0625)]
MUFF = [(0.2, 0.0), (0.19, 0.42), (0.16, 0.5), (0.085, 0.53)]
ARMS = [8.5, 8.0]
ARM_HALF = 0.7
LEG = 0.065
LEG_T = 0.007
# the insulators along each arm (x) and the pin insulator's profile (radius, rise over the arm): two sheds and the crown
PINS = {8.5: [-0.6, -0.3, 0.3, 0.6], 8.0: [-0.55, 0.55]}
INSULATOR = [(0.012, 0.0), (0.06, 0.03), (0.042, 0.055), (0.054, 0.08), (0.03, 0.12), (0.0, 0.13)]
# the second bundle: its ties (heights), how far it bows off the pole between them, 4 strands of this radius, a turn a LAY
TIES = [7.75, 6.6, 5.4, 4.6, 4.0, 3.4]
BOWS = [0.16, 0.07, 0.12, 0.05, 0.09]
STRANDS = 4
STRAND_R = 0.0062
LAY = 0.38
BUNDLE_R = STRAND_R * (1.0 + 1.0 / math.sin(math.pi / STRANDS))
# the fuse box on the road face (x half width, z from, z to, depth out from the pole)
BOX = (0.2, 2.75, 3.35, 0.2)
# the tin board tied on the west side: (half width along y, z from, z to, gap from the pole)
BOARD = (0.17, 3.55, 4.05, 0.012)

GREY = "#8b8d8a"
BOX_GREY = "#9a9c98"
# (P2-837) black cable, ties and handle at their dusty measured lightness: the base colour check wants 30 to 240 sRGB
# after the bake (black PVC under Delhi dust reads about #3a3a38 in Old Delhi Bazaar 02, 2026-02-07)
CABLE = "#3a3937"
PORCELAIN = "#7a4a32"
WHITE = "#ffffff"
BOARD_BACK = "#8e908c"

MATERIALS = ["metal_painted", "concrete_precast", "plastic_moulded"]
COLLISION = {"centre_z": 4.5}
# the code model's front marker (game (0, 4.5, -0.371)), in Blender space
FRONT = (0.0, 0.3713, 4.5)


def hex_srgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def radius_at(z):
    """The pole's radius at height z (the swage cones between sections)."""
    for i, (z0, z1, r) in enumerate(SECTIONS):
        if z <= z1:
            if z >= z0 or i == 0:
                return r
            pz1, pr = SECTIONS[i - 1][1], SECTIONS[i - 1][2]
            return pr + (r - pr) * (z - pz1) / (z0 - pz1)
    return SECTIONS[-1][2]


class _ColMats(list):
    """The face material list of a Mesh that also records the colour in force when each face was added."""

    def __init__(self, owner):
        super().__init__()
        self.owner = owner
        self.cols = []

    def append(self, x):
        super().append(x)
        self.cols.append(self.owner.col)


class Mesh(LB.Mesh):
    """lamps_blender's mesh builder with a paint colour per face (`col`, raw sRGB)."""

    def __init__(self, Matrix, Vector):
        super().__init__(Matrix, Vector)
        self.col = hex_srgb(WHITE)
        self.mats = _ColMats(self)

    def use(self, slot, colour=WHITE):
        self.mat = MATERIALS.index(slot)
        self.col = hex_srgb(colour)


# ------------------------------------------------------------------------------------------------- shared paths


def bundle_path(steps):
    """The second bundle's centre line, Blender space: down the pole's east side from the lower arm's clamp in slack
    loops between its ties, then into the fuse box's top (the code kind's _bundle, turned into Blender axes)."""
    pts = []
    for i in range(len(TIES) - 1):
        y0, y1, bow = TIES[i], TIES[i + 1], BOWS[i]
        for k in range(steps):
            t = k / steps
            z = y0 + (y1 - y0) * t
            r = radius_at(z) + BUNDLE_R + 0.006
            b = math.sin(math.pi * t) * bow
            pts.append((r * 0.8 + b * 0.8, r * 0.6 + b * 0.6, z - b * 0.25))
    zl = TIES[-1]
    r = radius_at(zl) + BUNDLE_R + 0.006
    pts.append((r * 0.8, r * 0.6, zl))
    pts.append((0.1, radius_at(3.36) + 0.1, BOX[2] + 0.01))
    return pts


def riser_path(n):
    """The riser from the fuse box's top to the lower arm on the pole's west face, tied at its ties."""
    out = []
    top = ARMS[1] - 0.02
    for k in range(n):
        t = k / (n - 1)
        z = BOX[2] - 0.02 + (top - (BOX[2] - 0.02)) * t
        off = abs(math.sin(t * math.pi * 4.0)) * 0.025
        out.append((-0.09, radius_at(z) - 0.02 + off + 0.035, z))
    return out


def coil_path(n, centre, r0, wob, fx, depth, drift):
    """A loose coil of spare cable, two turns hung from its tie (centre the tie, x and z the coil's plane)."""
    out = []
    cx, cy, cz = centre
    for k in range(n):
        a = math.tau * 2.0 * k / (n - 1)
        r = r0 + wob * math.sin(a * 1.7)
        out.append((cx + math.sin(a) * r * fx + k * drift, cy + math.sin(a) * depth, cz - r - math.cos(a) * r))
    return out


# ---------------------------------------------------------------------------------------------------------- low


def _angle_iron(m, z, half, lod):
    """A cross arm of 65 mm angle iron on the road face: its upright leg against the clamp, the flat leg on top."""
    y0 = radius_at(z) + 0.012
    zt = z + LEG * 0.5
    if lod == 2:
        m.box((-half, y0, z - 0.035), (half, y0 + LEG, z + 0.035))
        return
    prof = [(y0, zt - LEG), (y0 + LEG_T, zt - LEG), (y0 + LEG_T, zt - LEG_T), (y0 + LEG, zt - LEG_T), (y0 + LEG, zt), (y0, zt)]
    if lod == 1:
        prof = [(y0, zt - LEG), (y0 + LEG_T, zt - LEG), (y0 + LEG, zt - LEG_T), (y0 + LEG, zt), (y0, zt)]
    # the outline lies in (y, up): turned 90 degrees about Z, slab's local x is world +Y and its local y world -X
    # in two halves at level 0 (a 1.4 m strip packs badly beside the pole's 0.7 m rows)
    m.push(m.M.Rotation(math.pi / 2, 4, "Z"))
    for w0, w1 in (((-half, 0.0), (0.0, half)) if lod == 0 else ((-half, half),)):
        m.slab(prof, w0, w1)
    m.pop()


def _insulator_low(m, x, z, lod):
    y = radius_at(z) + 0.012 + LEG * 0.5
    zt = z + LEG * 0.5
    m.push(m.M.Translation(m.V((x, y, zt))))
    if lod == 0:
        m.lathe(INSULATOR, 7)
    else:
        m.prism(5, 0.05, 0.03, 0.0, 0.12, top=True)
    m.pop()


def pole_low(m, lod):
    """electric_pole's game mesh at a level: 0 about 1,700 triangles, 1 about 500, 2 about 110 (budget 2000, 800, 200)."""
    M, V = m.M, m.V
    n = [12, 8, 5][lod]
    m.use("concrete_precast")
    m.lathe(MUFF if lod < 2 else [(0.2, 0.0), (0.17, 0.5), (0.085, 0.53)], n)
    m.use("metal_painted", GREY)
    # the pole in rows (the bake cuts its UV strips at these rings: blender_bake.mjs ISLAND_MAX_M), the swages between
    rows_per_m = [1.4, 0.6, 0.0][lod]
    prev = None
    for i, (z0, z1, r) in enumerate(SECTIONS):
        rows = max(1, int(round((z1 - z0) * rows_per_m)))
        for k in range(rows + 1):
            z = z0 + (z1 - z0) * k / rows
            if prev is not None and k == 0 and lod == 2:
                continue
            ring = m.ring(n, r, z)
            if prev is not None:
                m.bridge(prev, ring)
            prev = ring
    m.lathe([(SECTIONS[-1][2], H), (0.035, H + 0.03), (0.0, H + 0.04)], n)
    for z in ARMS:
        m.use("metal_painted", GREY)
        _angle_iron(m, z, ARM_HALF, lod)
        if lod < 2:
            # the clamp plate on the pole behind the arm, and the V brace under it
            y = radius_at(z)
            m.box((-0.06, y - 0.01, z - 0.1), (0.06, y + 0.012, z + 0.04), skip=("-y",))
            for sx in (-1.0, 1.0):
                # (P2-837) three points and six sides at level 0: a two point, four sided brace unwrapped to single
                # faces stretched ten times their length, which set the whole atlas at 255 px a metre
                p0, p1 = (sx * 0.03, y + 0.01, z - 0.5), (sx * 0.5, y + 0.035, z - 0.035)
                mid = tuple((p0[k] + p1[k]) * 0.5 for k in range(3))
                m.tube([p0, mid, p1] if lod == 0 else [p0, p1], 0.016 if lod else 0.014, 6 if lod == 0 else 3)
        m.use("plastic_moulded", PORCELAIN)
        if lod < 2:
            for x in PINS[z]:
                _insulator_low(m, x, z, lod)
    # the fuse box on the road face, its hood and handle
    hx, bz0, bz1, depth = BOX
    y0 = radius_at(3.0) - 0.005
    m.use("metal_painted", BOX_GREY)
    if lod < 2:
        m.box((-hx, y0, bz0), (hx, y0 + depth, bz1), skip=("-y",))
    else:
        m.box((-hx, y0, bz0), (hx, y0 + depth, bz1), skip=("-y", "-z"))
    if lod == 0:
        m.push(M.Translation(V((0.0, y0 + depth * 0.5, bz1))) @ M.Rotation(math.radians(-18.0), 4, "X"))
        m.box((-hx - 0.03, -0.14, 0.0), (hx + 0.03, 0.12, 0.02))
        m.pop()
        m.use("metal_painted", "#424240")
        m.box((0.13, y0 + depth, 3.0), (0.15, y0 + depth + 0.013, 3.06), skip=("-y",))
        # the GI pipe from the ground to 1.6 m, the feed out of it into the box's foot
        m.use("metal_painted", GREY)
        m.tube([(0.12, y0 + 0.1, 0.0), (0.12, y0 + 0.1, 0.8), (0.12, y0 + 0.1, 1.6)], 0.022, 6, end_cap=True)
        m.use("plastic_moulded", CABLE)
        m.tube([(0.12, y0 + 0.1, 1.55), (0.12, y0 + 0.14, 2.3), (0.1, y0 + 0.17, bz0 + 0.02)], 0.012, 5)
        m.tube(riser_path(9), 0.01, 5)
        m.tube([(-0.09, radius_at(7.98) + 0.03, ARMS[1] - 0.02), (-0.2, radius_at(8.0) + 0.05, ARMS[1] + 0.02), (-0.6, radius_at(8.0) + 0.03, ARMS[1] + 0.1)], 0.009, 4)
        m.use("plastic_moulded", "#383735")
        m.tube(bundle_path(4), BUNDLE_R, 5, end_cap=True)
        m.use("plastic_moulded", "#3e3d3a")
        m.tube(coil_path(19, (-0.03, -(radius_at(4.6) + 0.035), 4.6), 0.21, 0.015, 0.6, 0.04, 0.0019), 0.008, 4)
        # the ties round the pole (dark steel bands) and the tin board on wire ties
        m.use("metal_painted", "#454442")
        for z in (4.6, 4.0, 5.4, 6.6):
            r = radius_at(z) + 0.004
            m.lathe([(r, z - 0.012), (r, z + 0.012)], 8)
        bw, bz0b, bz1b, gap = BOARD
        x0 = -(radius_at(3.8) + gap)
        m.use("metal_painted", BOARD_BACK)
        m.box((x0 - 0.004, -bw, bz0b), (x0, bw, bz1b))
        m.use("metal_painted", "#474643")
        for z in (bz0b + 0.08, bz1b - 0.08):
            r = radius_at(z) + 0.003
            m.lathe([(r, z - 0.004), (r, z + 0.004)], 8)
    elif lod == 1:
        m.use("plastic_moulded", "#383735")
        m.tube(bundle_path(1), BUNDLE_R, 4)


def to_object(bpy, m, name, mats):
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.verts, [], m.faces)
    me.update(calc_edges=True)
    for mat in mats:
        me.materials.append(mat)
    me.polygons.foreach_set("material_index", list(m.mats))
    attr = me.color_attributes.new("paint", "FLOAT_COLOR", "CORNER")
    cols = []
    for p in me.polygons:
        c = m.mats.cols[p.index]
        for _ in p.loop_indices:
            cols.extend((c[0], c[1], c[2], 1.0))
    attr.data.foreach_set("color", cols)
    me.color_attributes.active_color = attr
    me.validate()
    # (P2-837) round parts shade smooth and hard edges stay sharp: a flat shaded 12 sided pole exports every face as
    # its own vertices, the bake's unwrap then makes each face an island and the atlas packs to a quarter of its fill
    for p in me.polygons:
        p.use_smooth = True
    if hasattr(me, "set_sharp_from_angle"):
        me.set_sharp_from_angle(angle=math.radians(50))
    return bpy.data.objects.new(name, me)


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("poles_blender builds %s only, not %s" % (KIND, kind))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    mats = []
    for name in MATERIALS:
        mt = bpy.data.materials.new(name)
        mt.use_nodes = True
        mats.append(mt)
    root = bpy.data.objects.new(kind, None)
    sc.collection.objects.link(root)
    tris = []
    for lod in range(3):
        m = Mesh(Matrix, Vector)
        pole_low(m, lod)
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
    shape.location = (0, 0, COLLISION["centre_z"])
    front = bpy.data.objects.new("front", None)
    sc.collection.objects.link(front)
    front.parent = root
    front.location = FRONT
    for o in sc.collection.objects:
        o.select_set(True)
    op = bpy.ops.export_scene.gltf
    names = {p.identifier for p in op.get_rna_type().properties}
    kw = dict(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
              export_texcoords=True, export_normals=True, export_materials="EXPORT", export_extras=False,
              export_animations=False, export_lights=False, export_cameras=False)
    # the paint goes out as COLOR_0 (the option's name and values changed across Blender 4 and 5; common.py export)
    if "export_vertex_color" in names:
        vals = [i.identifier for i in op.get_rna_type().properties["export_vertex_color"].enum_items]
        kw["export_vertex_color"] = "ACTIVE" if "ACTIVE" in vals else vals[0]
    if "export_colors" in names:
        kw["export_colors"] = True
    op(**{k: v for k, v in kw.items() if k in names})
    return {"glb": out, "tris": tris, "blender": bpy.app.version_string}


# --------------------------------------------------------------------------------------------------------- high


def pole_high(bpy, Matrix, Vector):
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    # the concrete muff, its top rounded where the trowel left it, a ring every 0.05 m
    part("muff", 0.0, lambda m: m.lathe(LB.round_prof(MUFF, 0.03), 48))

    # the tube sections (a ring every 0.25 m) and the swage cones; a weld bead round each swage's foot
    def tube(m):
        prev = None
        for i, (z0, z1, r) in enumerate(SECTIONS):
            steps = max(1, int(math.ceil((z1 - z0) / 0.25)))
            for k in range(steps + 1):
                ring = m.ring(48, r, z0 + (z1 - z0) * k / steps)
                if prev is not None:
                    m.bridge(prev, ring)
                prev = ring
        m.lathe(LB.round_prof([(SECTIONS[-1][2], H), (0.064, H + 0.012), (0.035, H + 0.03), (0.0, H + 0.04)], 0.006), 48)
    part("tube", 0.0, tube)

    def welds(m):
        for z in (SECTIONS[0][1], SECTIONS[1][1], SECTIONS[1][0], SECTIONS[2][0]):
            r = radius_at(z) + 0.001
            m.tube([(r * math.cos(a), r * math.sin(a), z) for a in [math.tau * k / 64 for k in range(65)]], 0.004, 8)
    part("welds", 0.0, welds)

    for z in ARMS:
        # the angle iron: rolled edges (a 3 mm round), the clamp plate and its two U bolts with nuts behind the pole
        part("arm%.1f" % z, 0.003, lambda m, z=z: _angle_iron(m, z, ARM_HALF, 0))
        y = radius_at(z)

        def clamp(m, z=z, y=y):
            m.box((-0.06, y - 0.01, z - 0.1), (0.06, y + 0.012, z + 0.04))
        part("clamp%.1f" % z, 0.002, clamp)

        def ubolts(m, z=z, y=y):
            # each U bolt runs round the back of the pole (-Y) and through the clamp plate, a nut on each leg
            r = y + 0.008
            for zz in (z - 0.07, z + 0.015):
                back = [(-r * math.cos(math.pi * k / 24), -r * math.sin(math.pi * k / 24), zz) for k in range(25)]
                m.tube([(-r, y + 0.012, zz)] + back + [(r, y + 0.012, zz)], 0.006, 8)
                for sx in (-1.0, 1.0):
                    m.push(Matrix.Translation(Vector((sx * r, y + 0.014, zz))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
                    m.prism(6, 0.012, 0.012, 0.0, 0.01, top=True, phase=0.3)
                    m.prism(12, 0.006, 0.006, 0.01, 0.02, top=True)
                    m.pop()
        part("ubolts%.1f" % z, 0.001, ubolts, segments=2)

        def braces(m, z=z, y=y):
            for sx in (-1.0, 1.0):
                # a 40 mm flat bar brace, bolted at both ends
                m.tube([(sx * 0.03, y + 0.01, z - 0.5), (sx * 0.5, y + 0.035, z - 0.035)], 0.016, 4)
                for p in ((sx * 0.03, y + 0.03, z - 0.5), (sx * 0.5, y + 0.055, z - 0.035)):
                    m.push(Matrix.Translation(Vector(p)) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
                    m.prism(6, 0.011, 0.011, 0.0, 0.01, top=True, phase=0.2)
                    m.pop()
        part("braces%.1f" % z, 0.002, braces, segments=2)

        def insulators(m, z=z):
            for x in PINS[z]:
                yy = radius_at(z) + 0.012 + LEG * 0.5
                zt = z + LEG * 0.5
                m.push(Matrix.Translation(Vector((x, yy, zt))))
                # the steel pin's collar on the arm, then the glazed porcelain: two sheds, the crown's wire groove
                m.lathe([(0.0, 0.0), (0.02, 0.0), (0.02, 0.012), (0.012, 0.014), (0.0, 0.014)], 24)
                prof = LB.round_prof([(0.012, 0.012), (0.062, 0.03), (0.058, 0.036), (0.04, 0.052), (0.056, 0.076), (0.052, 0.082),
                                      (0.034, 0.096), (0.034, 0.104), (0.027, 0.108), (0.027, 0.114), (0.032, 0.118), (0.022, 0.128), (0.0, 0.131)], 0.004)
                m.lathe(prof, 40)
                m.pop()
        part("insulators%.1f" % z, 0.0, insulators)

    # the fuse box: a 4 mm round on its folded edges, the door proud by its 2 mm gap, hinges, hasp, the sloped hood
    hx, bz0, bz1, depth = BOX
    y0 = radius_at(3.0) - 0.005
    part("box", 0.004, lambda m: m.box((-hx, y0, bz0), (hx, y0 + depth, bz1)), segments=3)
    part("door", 0.002, lambda m: m.box((-hx + 0.02, y0 + depth, bz0 + 0.03), (hx - 0.02, y0 + depth + 0.006, bz1 - 0.08)), segments=2)

    def hood(m):
        m.push(Matrix.Translation(Vector((0.0, y0 + depth * 0.5, bz1))) @ Matrix.Rotation(math.radians(-18.0), 4, "X"))
        m.box((-hx - 0.03, -0.14, 0.0), (hx + 0.03, 0.12, 0.02))
        m.pop()
    part("hood", 0.003, hood)

    def fittings(m):
        for zz in (bz0 + 0.08, bz1 - 0.14):
            m.tube([(-hx + 0.015, y0 + depth + 0.008, zz), (-hx + 0.015, y0 + depth + 0.008, zz + 0.06)], 0.007, 10, end_cap=True)
        m.box((0.13, y0 + depth + 0.006, 3.0), (0.15, y0 + depth + 0.019, 3.06))
        m.tube([(0.14, y0 + depth + 0.019, 3.06), (0.14, y0 + depth + 0.03, 3.075), (0.14, y0 + depth + 0.019, 3.09)], 0.004, 8)
        for z in (2.85, 3.25):
            r = radius_at(z) + 0.006
            m.lathe([(r, z), (r + 0.002, z + 0.004), (r + 0.002, z + 0.036), (r, z + 0.04)], 32)
    part("fittings", 0.001, fittings, segments=2)

    # the GI pipe and its coupling, the feed out of it, the riser and its run to the arm's far insulator
    def pipe(m):
        m.tube([(0.12, y0 + 0.1, 0.0), (0.12, y0 + 0.1, 1.6)], 0.022, 24, end_cap=True)
        m.tube([(0.12, y0 + 0.1, 0.8), (0.12, y0 + 0.1, 0.86)], 0.026, 24, end_cap=True)
    part("pipe", 0.0, pipe)

    def cables(m):
        m.tube(LB.bezier((0.12, y0 + 0.1, 1.55), (0.12, y0 + 0.12, 2.0), (0.12, y0 + 0.16, 2.4), (0.1, y0 + 0.17, bz0 + 0.02), 16), 0.012, 12)
        m.tube(riser_path(40), 0.01, 12)
        m.tube(LB.bezier((-0.09, radius_at(7.98) + 0.03, ARMS[1] - 0.02), (-0.15, radius_at(8.0) + 0.05, ARMS[1]),
                         (-0.4, radius_at(8.0) + 0.04, ARMS[1] + 0.08), (-0.6, radius_at(8.0) + 0.03, ARMS[1] + 0.1), 16), 0.009, 10)
        m.tube(coil_path(57, (-0.03, -(radius_at(4.6) + 0.035), 4.6), 0.21, 0.015, 0.6, 0.04, 0.00095), 0.008, 10)
    part("cables", 0.0, cables)

    # the bundle's four strands laid round one another, a turn every LAY metres
    def strands(m):
        path = [Vector(p) for p in bundle_path(40)]
        # resample by length, then lay the strands round the centre line (parallel transported frame)
        dense = []
        for a, b in zip(path, path[1:]):
            n = max(1, int((b - a).length / 0.01))
            for k in range(n):
                dense.append(a.lerp(b, k / n))
        dense.append(path[-1])
        tang = [(dense[min(i + 1, len(dense) - 1)] - dense[max(i - 1, 0)]).normalized() for i in range(len(dense))]
        nrm = tang[0].cross(Vector((0, 0, 1))).normalized()
        frames = []
        s = 0.0
        for i, p in enumerate(dense):
            if i:
                nrm = (nrm - tang[i] * nrm.dot(tang[i])).normalized()
                s += (p - dense[i - 1]).length
            frames.append((p, nrm, tang[i].cross(nrm).normalized(), s))
        off = BUNDLE_R - STRAND_R
        for k in range(STRANDS):
            pts = []
            for p, n0, b0, s in frames:
                a = math.tau * (k / STRANDS + s / LAY)
                pts.append(tuple(p + (n0 * math.cos(a) + b0 * math.sin(a)) * off))
            m.tube(pts, STRAND_R, 8, end_cap=True)
    part("strands", 0.0, strands)

    # tape wound round the bundle at three joints, and the steel ties round the pole
    def tape(m):
        path = bundle_path(40)
        for k in (24, 96, 168):
            if k + 1 >= len(path):
                continue
            c = Vector(path[k])
            tg = (Vector(path[k + 1]) - c).normalized()
            m.tube([tuple(c - tg * 0.04), tuple(c - tg * 0.035), tuple(c + tg * 0.035), tuple(c + tg * 0.04)], BUNDLE_R + 0.003, 16)
        for z in (4.6, 4.0, 5.4, 6.6):
            r = radius_at(z) + 0.002
            m.lathe([(r, z - 0.012), (r + 0.003, z - 0.009), (r + 0.003, z + 0.009), (r, z + 0.012)], 32)
    part("tape", 0.0, tape)

    # the tin board: a 0.5 mm sheet with its edge turned back 8 mm, on two wire ties round the pole
    bw, bz0b, bz1b, gap = BOARD
    x0 = -(radius_at(3.8) + gap)

    def board(m):
        m.box((x0 - 0.004, -bw, bz0b), (x0, bw, bz1b))
        m.box((x0, -bw, bz0b), (x0 + 0.008, -bw + 0.004, bz1b))
        m.box((x0, bw - 0.004, bz0b), (x0 + 0.008, bw, bz1b))
    part("board", 0.0015, board, segments=2)

    def wires(m):
        for z in (bz0b + 0.08, bz1b - 0.08):
            r = radius_at(z) + 0.0025
            m.tube([(r * math.cos(a), r * math.sin(a), z) for a in [math.tau * k / 48 for k in range(49)]], 0.002, 6)
            # the twist where the wire's ends are wound together on the board's face
            m.tube([(x0 - 0.005, 0.0, z), (x0 - 0.02, 0.003, z - 0.004), (x0 - 0.03, -0.002, z - 0.012)], 0.0025, 6, end_cap=True)
    part("wires", 0.0, wires)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "electric_pole_high"
    return ob


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("poles_blender builds %s only, not %s" % (KIND, kind))
    return pole_high(bpy, Matrix, Vector)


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
