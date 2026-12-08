# The electric feeder pillar built in Blender (P2-840, harness/design/BLENDER_TASKS.md B5 part 2; node wrapper
# tools/assets/boxes_model.mjs). The code kind it replaces is game/world/props/kinds/electric_box.gd (P2-156, "06 - Old
# Delhi Bazaar", Wikimedia Commons, 2026-02-07): the steel LT feeder pillar of the Old Delhi lanes, 0.8 by 0.4 m and
# 1.2 m tall on a concrete plinth 0.25 m high, a pair of doors on its street face with hinges and a hasp, a roof cap
# that overhangs to shed the rain, louvres in its ends, two service cables up out of the ground behind it into its foot;
# the danger plate, the stencilled number and an electrician's sticker printed into the albedo from the code kind's
# atlas (blender_bake.mjs PRINTS). Two halves from one description, as the poles (tools/assets/poles_blender.py):
#   low   the game mesh: electric_box_LOD0..2 under electric_box, the collision body and box shape, the front marker,
#         the paint in the vertex colours (raw sRGB; white takes the kind's OPTS tone in the bake)
#   high  the detailed source of the maps (bake_recipes/electric_box.py): every folded edge rounded, the doors proud by
#         their gap (flat sheets), the hinge knuckles and pins, the hasp and its padlock, the cap's drip edge and its four bolts, the
#         louvre slats leaning out, the plinth's cast arrises, the cables round with their glands (all modelled).
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y). The street face (the code kind's
# -Z) is Blender +Y.
import importlib.util
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True


def _load(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, "%s.py" % name))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


LB = _load("lamps_blender")
PB = _load("poles_blender")

KIND = "electric_box"
MATERIALS = ["metal_painted_grey", "concrete_precast", "print_sign", "plastic_moulded"]
# the cabinet (electric_box.gd W, D, Y0, Y1): x -W..W, Blender y -D..D (the doors on +y), z Y0..Y1
W, D, Y0, Y1 = 0.4, 0.2, 0.25, 1.45
WHITE = "#ffffff"
# (P2-840) the black cable at #383735 to #474643: the code kind's #1c1c1b bakes under the base colour floor
CABLE = "#3e3d3a"
HINGE = "#5a5f5a"
# (P2-1042) the plinth's cast concrete darkened by years of dust and splash (round 1's bare library tone read as a
# bright peach block beside the cabinet, reader P2-840)
PLINTH = "#7a756e"
COLLISION = {"centre_z": 0.74}
# the code model's front marker (game (0, 0.7425, -0.31)), in Blender space
FRONT = (0.0, 0.31, 0.7425)


class Mesh(PB.Mesh):
    def use(self, slot, colour=WHITE):
        self.mat = MATERIALS.index(slot)
        self.col = PB.hex_srgb(colour)


def _doors():
    """The two doors: (x0, x1) each, 6 mm proud of the street face, a 12 mm gap between them."""
    return [(-W + 0.035, -0.006), (0.006, W - 0.035)]


def cable_paths(n):
    """The two service cables up out of the ground behind the plinth into the cabinet's back, and (P2-1042) the two
    outgoing feeders out of its ends, down past the plinth into the ground a little below it (Blender points)."""
    out = []
    for cx in (-0.12, 0.1):
        out.append(LB.bezier((cx, -0.34, 0.0), (cx, -0.33, 0.2), (cx, -0.24, 0.36), (cx, -D + 0.01, 0.4), n))
    for sx, y, z in ((1.0, 0.04, 0.44), (-1.0, -0.06, 0.52)):
        out.append(LB.bezier((sx * (W - 0.01), y, z), (sx * (W + 0.14), y, z), (sx * 0.6, y + 0.03, 0.3), (sx * 0.64, y + 0.05, 0.0), n))
    return out


def box_low(m, lod):
    """electric_box's game mesh at a level: 0 about 300 triangles, 1 about 60, 2 about 22 (budget 400, 160, 40)."""
    m.use("concrete_precast", PLINTH)
    m.box((-0.46, -0.26, 0.0), (0.46, 0.26, Y0), skip=("-z",))
    m.use("metal_painted_grey")
    m.box((-W, -D, Y0), (W, D, Y1), skip=("-z",) if lod < 2 else ("-z", "+z"))
    if lod == 2:
        return
    m.box((-W - 0.03, -D - 0.03, Y1), (W + 0.03, D + 0.035, Y1 + 0.035), skip=())
    if lod == 1:
        return
    for x0, x1 in _doors():
        m.box((x0, D, Y0 + 0.06), (x1, D + 0.006, Y1 - 0.06), skip=("-y",))
    m.use("metal_painted_grey", HINGE)
    for sx in (-1.0, 1.0):
        for z in (Y0 + 0.2, Y1 - 0.2):
            xa, xb = sorted((sx * (W - 0.03), sx * (W - 0.03) + sx * 0.022))
            m.box((xa, D, z - 0.04), (xb, D + 0.016, z + 0.04), skip=("-y",))
    m.box((-0.03, D + 0.006, 0.86), (0.03, D + 0.026, 0.94), skip=("-y",))
    m.use("metal_painted_grey")
    for sx in (-1.0, 1.0):
        for k in range(2):
            z = 1.12 + 0.09 * k
            xa, xb = (W, W + 0.014) if sx > 0 else (-W - 0.014, -W)
            m.box((xa, -0.11, z), (xb, 0.11, z + 0.025), skip=("-x",) if sx > 0 else ("+x",))
    m.use("plastic_moulded", CABLE)
    for pts in cable_paths(4):
        m.tube(pts, 0.016, 4)


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("boxes_blender builds %s only, not %s" % (KIND, kind))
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
        box_low(m, lod)
        ob = PB.to_object(bpy, m, "%s_LOD%d" % (kind, lod), mats)
        # a box is flat shaded: every face its own normal (the bake's bevel pass rounds the arrises in the normal map)
        for p in ob.data.polygons:
            p.use_smooth = p.material_index == MATERIALS.index("plastic_moulded")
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
    if "export_vertex_color" in names:
        vals = [i.identifier for i in op.get_rna_type().properties["export_vertex_color"].enum_items]
        kw["export_vertex_color"] = "ACTIVE" if "ACTIVE" in vals else vals[0]
    if "export_colors" in names:
        kw["export_colors"] = True
    op(**{k: v for k, v in kw.items() if k in names})
    return {"glb": out, "tris": tris, "blender": bpy.app.version_string}


# --------------------------------------------------------------------------------------------------------- high


def box_high(bpy, Matrix, Vector):
    parts = []

    def part(name, width, build, segments=3):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, 30.0))

    # the plinth's cast arrises (2 cm), the cabinet's folded sheet (5 mm), the cap and its drip edge
    part("plinth", 0.02, lambda m: m.box((-0.46, -0.26, 0.0), (0.46, 0.26, Y0)))
    part("cabinet", 0.005, lambda m: m.box((-W, -D, Y0), (W, D, Y1)))

    def cap(m):
        m.box((-W - 0.03, -D - 0.03, Y1), (W + 0.03, D + 0.035, Y1 + 0.035))
        # the drip lip folded down 15 mm round the overhang
        m.box((-W - 0.03, D + 0.031, Y1 - 0.015), (W + 0.03, D + 0.035, Y1))
        m.box((-W - 0.03, -D - 0.03, Y1 - 0.015), (W + 0.03, -D - 0.026, Y1))
        m.box((-W - 0.03, -D - 0.03, Y1 - 0.015), (-W - 0.026, D + 0.035, Y1))
        m.box((W + 0.026, -D - 0.03, Y1 - 0.015), (W + 0.03, D + 0.035, Y1))
    part("cap", 0.003, cap, segments=2)

    def bolts(m):
        for x in (-W + 0.02, W - 0.02):
            for y in (-D + 0.02, D - 0.02):
                m.push(Matrix.Translation(Vector((x, y, Y1 + 0.035))))
                m.prism(6, 0.009, 0.009, 0.0, 0.006, top=True, phase=0.3)
                m.pop()
    part("bolts", 0.001, bolts, segments=1)

    def doors(m):
        for x0, x1 in _doors():
            # (a pressed stiffening rib over the door's face read as one convex plate to the curvature bake: the chip
            # layer bared the whole door to a pale mottle; the doors stay flat sheets)
            m.box((x0, D, Y0 + 0.06), (x1, D + 0.006, Y1 - 0.06))
    part("doors", 0.0025, doors, segments=2)

    def hinges(m):
        for sx in (-1.0, 1.0):
            for z in (Y0 + 0.2, Y1 - 0.2):
                x = sx * (W - 0.019)
                m.tube([(x, D + 0.009, z - 0.04), (x, D + 0.009, z + 0.04)], 0.008, 16, end_cap=True)
                m.tube([(x, D + 0.009, z + 0.04), (x, D + 0.009, z + 0.048)], 0.004, 10, end_cap=True)
        # the hasp's staple and the padlock hanging in it
        m.box((-0.03, D + 0.006, 0.86), (0.03, D + 0.012, 0.94))
        m.tube([(-0.012, D + 0.012, 0.9), (-0.012, D + 0.03, 0.9), (0.012, D + 0.03, 0.9), (0.012, D + 0.012, 0.9)], 0.003, 8)
        m.tube([(-0.012, D + 0.03, 0.9), (-0.012, D + 0.03, 0.86), (0.012, D + 0.03, 0.86), (0.012, D + 0.03, 0.9)], 0.0035, 8)
        m.box((-0.022, D + 0.02, 0.8), (0.022, D + 0.04, 0.86))
    part("hinges", 0.0015, hinges, segments=2)

    def louvres(m):
        for sx in (-1.0, 1.0):
            for k in range(2):
                z = 1.12 + 0.09 * k
                xa, xb = (W, W + 0.014) if sx > 0 else (-W - 0.014, -W)
                m.box((xa, -0.11, z), (xb, 0.11, z + 0.025))
    part("louvres", 0.002, louvres, segments=2)

    def cables(m):
        for pts in cable_paths(24):
            m.tube(pts, 0.016, 16)
            # the gland where each enters the cabinet (its back, or (P2-1042) an end for the outgoing feeders)
            p = pts[-1]
            if p[2] > 0.05:
                m.tube([(p[0], -D - 0.012, p[2]), (p[0], -D + 0.002, p[2])], 0.024, 16, end_cap=True)
            else:
                q = pts[0]
                sx = 1.0 if q[0] > 0 else -1.0
                m.tube([(sx * (W - 0.002), q[1], q[2]), (sx * (W + 0.012), q[1], q[2])], 0.024, 16, end_cap=True)
    part("cables", 0.0, cables)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "electric_box_high"
    return ob


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("boxes_blender builds %s only, not %s" % (KIND, kind))
    return box_high(bpy, Matrix, Vector)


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
