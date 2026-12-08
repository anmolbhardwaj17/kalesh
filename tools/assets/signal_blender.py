# The Delhi crossing signal built in Blender (P2-852, harness/design/BLENDER_TASKS.md B8; node wrapper
# tools/assets/signs_model.mjs). The code kind it replaces is game/world/props/kinds/traffic_signal.gd (P2-156:
# Barakhamba Road, Wikimedia Commons, 2022-08-30, and the corridor's crossing signals): a GI pole 114 mm round and
# 4.2 m tall on a bolted base plate and a cast concrete pedestal, its foot in black and yellow bands; bracketed to its
# road face a black polycarbonate head of three 300 mm aspects (red, amber, green) under hooded visors on a black
# backboard with a yellow reflective border, and under it the red countdown box. Every place the game reads stays where
# the code kind has it (prop_glow.gdshader: lens_y 3.55, lens_step 0.33, timer_y 2.8, the digits' x), so a live head
# (game/ai/traffic_signals.gd) draws on this model as on the old one.
# Two halves from one description, as the lamps (tools/assets/lamps_blender.py):
#   low   the game mesh: traffic_signal_LOD0..2 under traffic_signal, the collision body and box shape, the front
#         marker; the paint and the lenses' glass in the vertex colours (raw sRGB; emit_glow draws them lit, and the
#         bake keeps COLOR_0 on a kind with an emit_glow slot)
#   high  the detailed source of the maps (bake_recipes/traffic_signal.py): the pedestal's cast arrises, the base plate's
#         anchor bolts with washers and double nuts, the pole's seam weld and pressed cap, the bands' paint edges, the
#         brackets' bolts, the housing's rounded moulding and its door seams and hinge pins, the lens bezels, the visors'
#         rolled lips, the countdown box's bezel and screws
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y). The head faces the code kind's
# -Z, Blender +Y; the reader's right is Blender -X.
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

KIND = "traffic_signal"
MATERIALS = ["metal_galvanised", "metal_painted", "concrete_precast", "emit_glow"]
WHITE = "#ffffff"
# (P2-852) the code kind's #1d1e1f black bakes under the base colour floor (P2-837): the head and bands at a black
# polycarbonate's dusty lightness
BLACK = "#3a3a38"
YELLOW = "#d8a922"
# the cast pedestal darkened by the road's dust (as electric_box's plinth)
PEDESTAL = "#8a857c"
# the lenses (emit_glow: lit red, unlit amber and green glass) and the countdown's dark face and lit digits
ASPECTS = [(0.33, "#ff2b1c"), (0.0, "#3b2c0c"), (-0.33, "#0c2c1c")]
TIMER_FACE = "#2a0a06"
RED_LIT = "#ff2b1c"

# the pole (centre Blender y POLE_Y), its radius and top; the painted bands of its foot
POLE_Y = -0.1
POLE_R = 0.057
TOP = 4.2
BANDS = [(0.2, 0.45, BLACK), (0.45, 0.7, YELLOW), (0.7, 0.95, BLACK), (0.95, 1.2, YELLOW)]
# the head: centre, half sizes (x, y deep, z), the lens radius; the backboard's half width, half height, its y span
HEAD_C = (0.0, 0.12, 3.55)
HEAD_H = (0.19, 0.1, 0.52)
LENS_R = 0.135
BOARD = (0.31, 0.64, 0.0, 0.02)
BORDER = 0.05
# the countdown box: centre and half sizes; the digits it shows
TIMER_C = (0.0, 0.1, 2.8)
TIMER_H = (0.18, 0.08, 0.15)
DIGITS = [2, 7]
SEG_ON = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"]
VISOR_T = 0.006
COLLISION = {"centre": (0.0, -0.1, 2.1)}
# the code model's front marker (game (0, 2.1, -0.47)), in Blender space
FRONT = (0.0, 0.47, 2.1)


class Mesh(PB.Mesh):
    def use(self, slot, colour=WHITE):
        self.mat = MATERIALS.index(slot)
        self.col = PB.hex_srgb(colour)


def front_x(m, lo, hi, y, colour=None):
    """A quad facing +y at depth y over x lo[0]..hi[0], z lo[1]..hi[1]."""
    x0, z0 = lo
    x1, z1 = hi
    m.face([(x1, y, z0), (x0, y, z0), (x0, y, z1), (x1, y, z1)])


def visor(m, lc, sides, depth, thick):
    """A hood over a lens: 240 degrees of a tube round the lens's axis (+y), open below, `thick` thick, its lip leaning
    down 15 mm; outside, inside and the lip's rim, every face its own ring of quads."""
    r = LENS_R + 0.02
    cx, cy, cz = lc
    ring = []
    for k in range(sides + 1):
        a = math.radians(-30.0 + 240.0 * k / sides)
        ring.append((math.cos(a), math.sin(a)))
    def pt(c, s, rr, d):
        lip = -0.015 * d / depth
        return (cx + c * rr, cy + d, cz + s * rr + lip)
    for k in range(sides):
        (c0, s0), (c1, s1) = ring[k], ring[k + 1]
        # outside (normal out), inside (normal in), the lip's rim at the far end, the ends' edges
        m.face([pt(c0, s0, r + thick, 0.0), pt(c0, s0, r + thick, depth), pt(c1, s1, r + thick, depth), pt(c1, s1, r + thick, 0.0)])
        m.face([pt(c0, s0, r, 0.0), pt(c1, s1, r, 0.0), pt(c1, s1, r, depth), pt(c0, s0, r, depth)])
        m.face([pt(c0, s0, r, depth), pt(c1, s1, r, depth), pt(c1, s1, r + thick, depth), pt(c0, s0, r + thick, depth)])
    for (c, s), flip in ((ring[0], False), (ring[-1], True)):
        q = [pt(c, s, r, 0.0), pt(c, s, r, depth), pt(c, s, r + thick, depth), pt(c, s, r + thick, 0.0)]
        m.face(list(reversed(q)) if flip else q)


def lens(m, lc, n, colour, high=False):
    """A lens facing +y: a shallow dome on the housing's face (emit_glow, its colour the glass)."""
    m.use("emit_glow", colour)
    m.push(m.M.Translation(m.V(lc)) @ m.M.Rotation(-math.pi / 2, 4, "X"))
    prof = [(LENS_R, 0.0), (LENS_R * 0.7, 0.012), (0.0, 0.017)] if n >= 8 else [(LENS_R, 0.0), (0.0, 0.012)]
    if high:
        prof = [(LENS_R, 0.0), (LENS_R * 0.92, 0.006), (LENS_R * 0.7, 0.012), (LENS_R * 0.4, 0.016), (0.0, 0.017)]
    m.lathe(prof, n)
    m.pop()


def digit_quads(m, o, on):
    """The lit segments of one digit at o (Blender; x to the reader's right is -x), facing +y (traffic_signal.gd _digit)."""
    w, h, t = 0.05, 0.085, 0.014
    segs = [("a", 0.0, h, True), ("b", w * 0.5, h * 0.5, False), ("c", w * 0.5, -h * 0.5, False), ("d", 0.0, -h, True),
            ("e", -w * 0.5, -h * 0.5, False), ("f", -w * 0.5, h * 0.5, False), ("g", 0.0, 0.0, True)]
    for name, sx, sz, horiz in segs:
        if name not in on:
            continue
        cx = o[0] - sx
        cz = o[2] + sz
        hx = w * 0.5 if horiz else t * 0.5
        hz = t * 0.5 if horiz else h * 0.5 - t * 0.3
        front_x(m, (cx - hx, cz - hz), (cx + hx, cz + hz), o[1])


def signal_low(m, lod):
    """traffic_signal's game mesh at a level: budget 2000, 800, 200 triangles."""
    py = POLE_Y
    # the cast pedestal and the base plate
    m.use("concrete_precast", PEDESTAL)
    m.box((-0.3, py - 0.3, 0.0), (0.3, py + 0.3, 0.18), skip=("-z",))
    m.use("metal_galvanised")
    if lod < 2:
        m.box((-0.17, py - 0.17, 0.18), (0.17, py + 0.17, 0.2), skip=("-z",))
    if lod == 0:
        for bx, by in ((-0.12, -0.12), (0.12, -0.12), (0.12, 0.12), (-0.12, 0.12)):
            m.push(m.M.Translation(m.V((bx, py + by, 0.2))))
            m.prism(6, 0.017, 0.017, 0.0, 0.022, top=True, phase=0.26)
            m.pop()
    # the pole: the painted bands, then bare zinc to the cap, in rings every 0.8 m (the unwrap's rows)
    n = [12, 8, 5][lod]
    m.push(m.M.Translation(m.V((0.0, py, 0.0))))
    rings = []
    if lod < 2:
        for z0, z1, col in BANDS:
            m.use("metal_painted", col)
            m.lathe([(POLE_R, z0), (POLE_R, z1)], n)
        zs = [1.2, 2.0, 2.8, 3.5, TOP]
    else:
        m.use("metal_painted", BLACK)
        m.lathe([(POLE_R, 0.2), (POLE_R, 1.2)], n)
        zs = [1.2, TOP]
    m.use("metal_galvanised")
    prof = [(POLE_R, z) for z in zs]
    prof += [(POLE_R * 0.7, TOP + 0.012), (0.0, TOP + 0.016)] if lod == 0 else [(0.0, TOP)]
    m.lathe(prof, n)
    m.pop()
    hx, hy, hz = HEAD_H
    cx, cy, cz = HEAD_C
    # the brackets from the pole's face to the backboard
    m.use("metal_painted", BLACK)
    if lod < 2:
        for z in (cz - 0.3, cz + 0.3):
            m.box((-0.03, py + POLE_R - 0.005, z - 0.03), (0.03, BOARD[2], z + 0.03), skip=("-y", "+y"))
    # the backboard, its yellow border on the face round the housing
    bw, bh, by0, by1 = BOARD
    m.box((-bw, by0, cz - bh), (bw, by1, cz + bh), skip=("+y",) if lod < 2 else ())
    if lod < 2:
        m.use("metal_painted", YELLOW)
        front_x(m, (-bw, cz + bh - BORDER), (bw, cz + bh), by1)
        front_x(m, (-bw, cz - bh), (bw, cz - bh + BORDER), by1)
        front_x(m, (-bw, cz - bh + BORDER), (-bw + BORDER, cz + bh - BORDER), by1)
        front_x(m, (bw - BORDER, cz - bh + BORDER), (bw, cz + bh - BORDER), by1)
        m.use("metal_painted", BLACK)
        # the board's face inside the border, round the housing
        front_x(m, (-bw + BORDER, cz + hz), (bw - BORDER, cz + bh - BORDER), by1)
        front_x(m, (-bw + BORDER, cz - bh + BORDER), (bw - BORDER, cz - hz), by1)
        front_x(m, (-bw + BORDER, cz - hz), (-hx, cz + hz), by1)
        front_x(m, (hx, cz - hz), (bw - BORDER, cz + hz), by1)
    # the housing
    m.use("metal_painted", BLACK)
    m.box((cx - hx, cy - hy, cz - hz), (cx + hx, cy + hy, cz + hz), skip=("-y",))
    yf = cy + hy
    for dz, col in ASPECTS:
        lc = (cx, yf, cz + dz)
        if lod < 2:
            m.use("metal_painted", BLACK)
            visor(m, lc, [10, 4][lod], 0.2 if lod == 0 else 0.16, VISOR_T if lod == 0 else 0.004)
        lens(m, lc, [16, 8, 4][lod], col)
    # the countdown box, its stem to the head
    tx, ty, tz = TIMER_C
    thx, thy, thz = TIMER_H
    m.use("metal_painted", BLACK)
    m.box((tx - thx, ty - thy, tz - thz), (tx + thx, ty + thy, tz + thz), skip=())
    if lod < 2:
        m.box((-0.025, 0.06, tz + thz), (0.025, 0.1, cz - hz), skip=("-z", "+z"))
    if lod == 2:
        return
    yt = ty + thy + 0.004
    m.use("emit_glow", TIMER_FACE)
    front_x(m, (-0.15, tz - 0.12), (0.15, tz + 0.12), yt)
    m.use("emit_glow", RED_LIT)
    for i, d in enumerate(DIGITS):
        # digits read left to right for the reader: the tens at the reader's left, Blender +x
        dx = 0.065 - 0.13 * i
        digit_quads(m, (dx, yt + 0.004, tz), SEG_ON[d])


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("signal_blender builds %s only, not %s" % (KIND, kind))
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
        signal_low(m, lod)
        ob = PB.to_object(bpy, m, "%s_LOD%d" % (kind, lod), mats)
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
    shape.location = COLLISION["centre"]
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


def signal_high(bpy, Matrix, Vector):
    parts = []
    py = POLE_Y
    hx, hy, hz = HEAD_H
    cx, cy, cz = HEAD_C

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    part("pedestal", 0.015, lambda m: m.box((-0.3, py - 0.3, -0.05), (0.3, py + 0.3, 0.18)))
    part("plate", 0.003, lambda m: m.box((-0.17, py - 0.17, 0.18), (0.17, py + 0.17, 0.2)), segments=2)

    def anchors(m):
        for bx, by in ((-0.12, -0.12), (0.12, -0.12), (0.12, 0.12), (-0.12, 0.12)):
            m.push(Matrix.Translation(Vector((bx, py + by, 0.2))))
            m.prism(24, 0.021, 0.021, 0.0, 0.003, top=True)
            m.prism(6, 0.017, 0.017, 0.003, 0.016, top=True, phase=0.26)
            m.prism(6, 0.016, 0.016, 0.017, 0.026, top=True, phase=0.4)
            m.prism(16, 0.009, 0.009, 0.026, 0.04, top=True)
            m.pop()
    part("anchors", 0.001, anchors, segments=1)

    def pole(m):
        m.push(Matrix.Translation(Vector((0.0, py, 0.0))))
        # the pipe, its pressed cap crimped over the end, and a 1 mm step at each band's edge (the paint's thickness)
        m.lathe([(POLE_R, 0.19), (POLE_R, TOP - 0.012), (POLE_R + 0.002, TOP - 0.011), (POLE_R + 0.0025, TOP),
                 (POLE_R * 0.8, TOP + 0.01), (POLE_R * 0.4, TOP + 0.015), (0.0, TOP + 0.016)], 48)
        m.lathe([(POLE_R + 0.0008, 0.2), (POLE_R + 0.0008, 1.2)], 48)
        m.tube([(0.0, -POLE_R - 0.0003, 0.25), (0.0, -POLE_R - 0.0003, TOP - 0.05)], 0.0016, 6)
        m.pop()
    part("pole", 0.0004, pole, segments=1)

    def brackets(m):
        for z in (cz - 0.3, cz + 0.3):
            m.box((-0.03, py + POLE_R - 0.01, z - 0.03), (0.03, BOARD[2], z + 0.03))
            # the band clamp round the pole's back
            m.tube([(-POLE_R - 0.004, py + 0.03, z + 0.016)] + [(math.cos(a) * (POLE_R + 0.004), py + math.sin(a) * (POLE_R + 0.004), z + 0.016)
                    for a in [math.pi + math.pi * k / 12 for k in range(13)]] + [(POLE_R + 0.004, py + 0.03, z + 0.016)], 0.004, 8)
            m.tube([(-POLE_R - 0.004, py + 0.03, z - 0.016)] + [(math.cos(a) * (POLE_R + 0.004), py + math.sin(a) * (POLE_R + 0.004), z - 0.016)
                    for a in [math.pi + math.pi * k / 12 for k in range(13)]] + [(POLE_R + 0.004, py + 0.03, z - 0.016)], 0.004, 8)
    part("brackets", 0.003, brackets, segments=2)

    bw, bh, by0, by1 = BOARD
    part("board", 0.004, lambda m: m.box((-bw, by0, cz - bh), (bw, by1, cz + bh)), segments=2)
    part("housing", 0.012, lambda m: m.box((cx - hx, cy - hy, cz - hz), (cx + hx, cy + hy, cz + hz)), segments=4)

    def seams(m):
        # the door seams between the three aspect modules and their hinge pins at the left side
        for dz in (0.165, -0.165):
            m.box((cx - hx - 0.0005, cy - hy + 0.01, cz + dz - 0.002), (cx + hx + 0.0005, cy + hy + 0.0005, cz + dz + 0.002))
        for dz in (0.33, 0.0, -0.33):
            for s in (-1.0, 1.0):
                z = cz + dz + s * 0.11
                m.tube([(cx + hx + 0.006, cy + hy - 0.02, z - 0.025), (cx + hx + 0.006, cy + hy - 0.02, z + 0.025)], 0.006, 12, end_cap=True)
    part("seams", 0.0, seams)

    def bezels(m):
        for dz, _ in ASPECTS:
            m.push(Matrix.Translation(Vector((cx, cy + hy, cz + dz))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
            m.lathe([(LENS_R + 0.016, 0.0), (LENS_R + 0.016, 0.004), (LENS_R + 0.006, 0.008), (LENS_R, 0.008), (LENS_R, 0.0)], 48)
            m.pop()
    part("bezels", 0.001, bezels, segments=1)

    def visors(m):
        for dz, _ in ASPECTS:
            visor(m, (cx, cy + hy, cz + dz), 24, 0.2, VISOR_T)
    part("visors", 0.0015, visors, segments=1)

    def lenses(m):
        for dz, col in ASPECTS:
            lens(m, (cx, cy + hy, cz + dz), 48, col, high=True)
    part("lenses", 0.0, lenses)

    tx, ty, tz = TIMER_C
    thx, thy, thz = TIMER_H
    part("timer", 0.008, lambda m: m.box((tx - thx, ty - thy, tz - thz), (tx + thx, ty + thy, tz + thz)), segments=3)

    def timer_bits(m):
        # the bezel round the countdown face and its four screws; the stem to the head
        yt = ty + thy
        for (x0, z0, x1, z1) in ((-0.165, tz + 0.12, 0.165, tz + 0.135), (-0.165, tz - 0.135, 0.165, tz - 0.12),
                                 (-0.165, tz - 0.12, -0.15, tz + 0.12), (0.15, tz - 0.12, 0.165, tz + 0.12)):
            m.box((x0, yt - 0.002, z0), (x1, yt + 0.004, z1))
        for sx in (-0.157, 0.157):
            for sz in (-0.128, 0.128):
                m.push(Matrix.Translation(Vector((sx, yt + 0.004, tz + sz))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
                m.lathe([(0.004, 0.0), (0.0035, 0.0012), (0.0, 0.0018)], 12)
                m.pop()
        m.box((-0.025, 0.06, tz + thz - 0.01), (0.025, 0.1, cz - hz + 0.01))
    part("timer_bits", 0.001, timer_bits, segments=1)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "traffic_signal_high"
    return ob


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("signal_blender builds %s only, not %s" % (KIND, kind))
    return signal_high(bpy, Matrix, Vector)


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
