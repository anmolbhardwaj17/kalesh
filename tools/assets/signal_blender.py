# The Delhi crossing signal built in Blender (P2-852, harness/design/BLENDER_TASKS.md B8; node wrapper
# tools/assets/signs_model.mjs). The code kind it replaces is game/world/props/kinds/traffic_signal.gd (P2-156:
# Barakhamba Road, Wikimedia Commons, 2022-08-30, and the corridor's crossing signals): a GI pole 114 mm round and
# 4.2 m tall on a bolted base plate and a cast concrete pedestal, painted orange-yellow, its foot to 2 m in black and
# orange bands (P2-1050); bracketed 10 cm off its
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
#         rolled lips, the countdown box's bezel and screws; (P2-1050) the band clamps' ears and bolts, the mounting
#         channel and rails on the board's back with their U bolts and corner bolts, the two cables into the pole's
#         glands, the countdown's hood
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
# (P2-1050) the pole's orange-yellow enamel: the Barakhamba Road median pole (Wikimedia Commons, Pinakpani, 2022-08-30;
# blender_wear.mjs signal_median_add00) reads #c1732b on its shaded face under an overcast sky, hue 29; the kit is that
# hue at a sunlit enamel's lightness, and its black bands are the banded mast's beside it (reader P2-852: the pole read
# dark grey-brown with one pale band at 10 m)
ORANGE = "#d8862a"
# the cast pedestal (P2-1050: a fresh cast grey; the photo's dark median dust, blender_wear.mjs signal_median_add00,
# darkens its foot in the bake, and over the old #8a857c the two read near black on the look-dev stage)
PEDESTAL = "#a8a298"
# the lenses (emit_glow: lit red, unlit amber and green glass) and the countdown's dark face and lit digits
ASPECTS = [(0.33, "#ff2b1c"), (0.0, "#3b2c0c"), (-0.33, "#0c2c1c")]
TIMER_FACE = "#2a0a06"
RED_LIT = "#ff2b1c"

# the pole (centre Blender y POLE_Y), its radius and top; the painted bands of its foot
POLE_Y = -0.1
POLE_R = 0.057
TOP = 4.2
BANDS = [(0.2, 0.45, BLACK), (0.45, 0.7, ORANGE), (0.7, 0.95, BLACK), (0.95, 1.2, ORANGE), (1.2, 1.45, BLACK),
         (1.45, 1.7, ORANGE), (1.7, 1.95, BLACK)]
BAND_TOP = BANDS[-1][1]
# the head: centre, half sizes (x, y deep, z), the lens radius; the backboard's half width, half height, its y span.
# (P2-1050) The head stands 10 cm off the pole's face on its brackets (it sat flush, the brackets hidden: reader P2-852)
HEAD_C = (0.0, 0.18, 3.55)
HEAD_H = (0.19, 0.1, 0.52)
LENS_R = 0.135
BOARD = (0.31, 0.64, 0.06, 0.08)
BORDER = 0.05
# the countdown box: centre and half sizes; the digits it shows
TIMER_C = (0.0, 0.16, 2.8)
TIMER_H = (0.18, 0.08, 0.15)
DIGITS = [2, 7]
SEG_ON = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"]
VISOR_T = 0.006
VISOR_D = 0.24
# (P2-1050) the bracket heights (a band clamp round the pole, an arm to the mounting channel on the board's back), the
# cables from the head and the countdown into the pole through a gland (x side, z), the countdown's hood depth
BRACKET_Z = (HEAD_C[2] - 0.3, HEAD_C[2] + 0.3)
CLAMP_R = 0.006
GLANDS = ((1.0, 2.75), (-1.0, 2.6))
HOOD_D = 0.08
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


def cable_paths():
    """(P2-1050) The two cables (Blender points): the head's from the board's back, dipping under the board, into the
    gland on the pole's +x side; the countdown's from its box's back into the gland on the -x side."""
    py = POLE_Y
    by0 = BOARD[2]
    (sx0, z0), (sx1, z1) = GLANDS
    ty, thy = TIMER_C[1], TIMER_H[1]
    head = [(0.13, by0 - 0.004, 3.02), (0.14, by0 - 0.03, 2.9), (0.13, -0.02, 2.79), (0.1, -0.07, z0 - 0.01),
            (sx0 * (POLE_R + 0.03), py, z0)]
    timer = [(-0.1, ty - thy - 0.004, 2.7), (-0.1, ty - thy - 0.06, 2.63), (-0.085, -0.06, z1 + 0.005),
             (sx1 * (POLE_R + 0.03), py, z1)]
    return head, timer


def glands(m, n):
    """The cable glands: a short nut on the pole's side at each cable's entry."""
    py = POLE_Y
    for sx, z in GLANDS:
        m.tube([(sx * (POLE_R - 0.004), py, z), (sx * (POLE_R + 0.032), py, z)], 0.014, n, end_cap=True)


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
    # the pole: the black and orange bands of its foot, then orange enamel to its pressed cap, in rings every 0.8 m
    # (the unwrap's rows)
    n = [12, 8, 5][lod]
    m.push(m.M.Translation(m.V((0.0, py, 0.0))))
    if lod < 2:
        for z0, z1, col in BANDS:
            m.use("metal_painted", col)
            m.lathe([(POLE_R, z0), (POLE_R, z1)], n)
        zs = [BAND_TOP, 2.6, 3.3, 3.9, TOP]
    else:
        m.use("metal_painted", BLACK)
        m.lathe([(POLE_R, 0.2), (POLE_R, 1.0)], n)
        zs = [1.0, TOP]
    m.use("metal_painted", ORANGE)
    prof = [(POLE_R, z) for z in zs]
    prof += [(POLE_R * 0.7, TOP + 0.012), (0.0, TOP + 0.016)] if lod == 0 else [(0.0, TOP)]
    m.lathe(prof, n)
    m.pop()
    hx, hy, hz = HEAD_H
    cx, cy, cz = HEAD_C
    bw, bh, by0, by1 = BOARD
    # the brackets: a galvanised band clamp round the pole, an arm to the mounting channel on the board's back, and
    # the channel with its two cross rails (the board's stiffeners) and the board's corner bolts
    m.use("metal_galvanised")
    if lod < 2:
        for z in BRACKET_Z:
            if lod == 0:
                m.push(m.M.Translation(m.V((0.0, py, 0.0))))
                m.lathe([(POLE_R, z - 0.028), (POLE_R + CLAMP_R, z - 0.025), (POLE_R + CLAMP_R, z + 0.025), (POLE_R, z + 0.028)], 12)
                m.pop()
            m.box((-0.028, py + POLE_R - 0.004, z - 0.022), (0.028, by0 - 0.03, z + 0.022), skip=("-y", "+y"))
            m.box((-0.25, by0 - 0.022, z - 0.02), (0.25, by0, z + 0.02), skip=("+y",))
        m.box((-0.035, by0 - 0.03, cz - 0.48), (0.035, by0, cz + 0.48), skip=("+y",))
        if lod == 0:
            for bx in (-0.26, 0.26):
                for bz in (cz - bh + 0.05, cz + bh - 0.05):
                    m.push(m.M.Translation(m.V((bx, by0, bz))) @ m.M.Rotation(math.pi / 2, 4, "X"))
                    m.prism(6, 0.012, 0.012, 0.0, 0.008, top=True, phase=0.26)
                    m.pop()
    # the backboard, its yellow border on the face round the housing
    m.use("metal_painted", BLACK)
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
            visor(m, lc, [10, 4][lod], VISOR_D if lod == 0 else 0.18, VISOR_T if lod == 0 else 0.004)
        if lod == 0:
            # the lens's bezel ring, standing 8 mm proud of the door round the glass
            m.push(m.M.Translation(m.V(lc)) @ m.M.Rotation(-math.pi / 2, 4, "X"))
            m.lathe([(LENS_R + 0.018, 0.0), (LENS_R + 0.016, 0.006), (LENS_R + 0.004, 0.008), (LENS_R, 0.004)], 16)
            m.pop()
        lens(m, lc, [16, 8, 4][lod], col)
    # the countdown box, its stem to the head and the hood over its face
    tx, ty, tz = TIMER_C
    thx, thy, thz = TIMER_H
    m.use("metal_painted", BLACK)
    m.box((tx - thx, ty - thy, tz - thz), (tx + thx, ty + thy, tz + thz), skip=())
    if lod < 2:
        m.box((-0.025, ty - 0.04, tz + thz), (0.025, ty, cz - hz), skip=("-z", "+z"))
        yb = ty + thy
        m.box((tx - thx - 0.006, yb, tz + thz - 0.006), (tx + thx + 0.006, yb + HOOD_D, tz + thz), skip=("-y",))
        if lod == 0:
            for sx in (-1.0, 1.0):
                x0 = sx * (thx + 0.006)
                m.box((min(x0, sx * thx), yb, tz - thz + 0.03), (max(x0, sx * thx), yb + HOOD_D * 0.7, tz + thz - 0.006), skip=("-y", "+z"))
        # the cables into the pole and their glands
        head, timer = cable_paths()
        k = [6, 4][lod]
        m.tube(head, 0.009, k)
        m.tube(timer, 0.008, k)
        m.use("metal_galvanised")
        glands(m, k)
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
        # (P2-1050) the enamel's edge at the foot and a 0.6 mm paint ridge where each band's masking tape lifted
        m.lathe([(POLE_R + 0.0008, 0.2), (POLE_R + 0.0008, 0.24), (POLE_R, 0.26)], 48)
        for z0, _z1, _c in BANDS[1:]:
            m.lathe([(POLE_R, z0 - 0.003), (POLE_R + 0.0006, z0 - 0.001), (POLE_R + 0.0006, z0 + 0.001), (POLE_R, z0 + 0.003)], 48)
        m.tube([(0.0, -POLE_R - 0.0003, 0.25), (0.0, -POLE_R - 0.0003, TOP - 0.05)], 0.0016, 6)
        m.pop()
    part("pole", 0.0004, pole, segments=1)

    by0 = BOARD[2]

    def brackets(m):
        for z in BRACKET_Z:
            # (P2-1050) the arm (a pressed channel with a lip), the band clamp's ears and their bolts, the cross rail
            m.box((-0.028, py + POLE_R - 0.01, z - 0.022), (0.028, by0 - 0.028, z + 0.022))
            m.box((-0.032, py + POLE_R - 0.002, z - 0.026), (0.032, py + POLE_R + 0.012, z + 0.026))
            for sx in (-1.0, 1.0):
                m.box((sx * (POLE_R + 0.003) - 0.012, py + 0.024, z - 0.024), (sx * (POLE_R + 0.003) + 0.012, py + 0.034, z + 0.024))
                m.push(Matrix.Translation(Vector((sx * (POLE_R + 0.003), py + 0.034, z))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
                m.prism(6, 0.008, 0.008, 0.0, 0.007, top=True, phase=0.26)
                m.prism(12, 0.004, 0.004, 0.007, 0.016, top=True)
                m.pop()
            m.box((-0.25, by0 - 0.022, z - 0.02), (0.25, by0, z + 0.02))
            # the band clamp round the pole's back
            m.tube([(-POLE_R - 0.004, py + 0.03, z + 0.016)] + [(math.cos(a) * (POLE_R + 0.004), py + math.sin(a) * (POLE_R + 0.004), z + 0.016)
                    for a in [math.pi + math.pi * k / 12 for k in range(13)]] + [(POLE_R + 0.004, py + 0.03, z + 0.016)], 0.004, 8)
            m.tube([(-POLE_R - 0.004, py + 0.03, z - 0.016)] + [(math.cos(a) * (POLE_R + 0.004), py + math.sin(a) * (POLE_R + 0.004), z - 0.016)
                    for a in [math.pi + math.pi * k / 12 for k in range(13)]] + [(POLE_R + 0.004, py + 0.03, z - 0.016)], 0.004, 8)
    part("brackets", 0.003, brackets, segments=2)

    def channel(m):
        # the mounting channel on the board's back, its two U bolts round each rail, and the board's corner bolts
        m.box((-0.035, by0 - 0.03, cz - 0.48), (0.035, by0, cz + 0.48))
        for z in BRACKET_Z:
            for sx in (-1.0, 1.0):
                m.push(Matrix.Translation(Vector((sx * 0.05, by0 - 0.022, z))) @ Matrix.Rotation(math.pi / 2, 4, "X"))
                m.prism(6, 0.009, 0.009, 0.0, 0.007, top=True, phase=0.26)
                m.prism(12, 0.005, 0.005, 0.007, 0.018, top=True)
                m.pop()
        for bx in (-0.26, 0.26):
            for bz in (cz - BOARD[1] + 0.05, cz + BOARD[1] - 0.05):
                m.push(Matrix.Translation(Vector((bx, by0, bz))) @ Matrix.Rotation(math.pi / 2, 4, "X"))
                m.prism(24, 0.014, 0.014, 0.0, 0.002, top=True)
                m.prism(6, 0.012, 0.012, 0.002, 0.009, top=True, phase=0.26)
                m.pop()
    part("channel", 0.002, channel, segments=1)

    def cables(m):
        head, timer = cable_paths()
        m.tube(head, 0.009, 16)
        m.tube(timer, 0.008, 16)
        # the glands: a hex nut and a domed cap round each cable's entry
        for sx, z in GLANDS:
            m.push(Matrix.Translation(Vector((0.0, py, z))) @ Matrix.Rotation(sx * math.pi / 2, 4, "Y"))
            m.prism(6, 0.017, 0.017, POLE_R - 0.004, POLE_R + 0.014, top=True, phase=0.26)
            m.lathe([(0.015, POLE_R + 0.014), (0.015, POLE_R + 0.022), (0.011, POLE_R + 0.03), (0.0095, POLE_R + 0.034)], 24)
            m.pop()
    part("cables", 0.0, cables)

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
            visor(m, (cx, cy + hy, cz + dz), 24, VISOR_D, VISOR_T)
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
        m.box((-0.025, ty - 0.04, tz + thz - 0.01), (0.025, ty, cz - hz + 0.01))
    part("timer_bits", 0.001, timer_bits, segments=1)

    def hood(m):
        # (P2-1050) the hood over the countdown's face: a top plate and two cheeks
        yb = ty + thy
        m.box((tx - thx - 0.006, yb - 0.004, tz + thz - 0.006), (tx + thx + 0.006, yb + HOOD_D, tz + thz))
        for sx in (-1.0, 1.0):
            x0 = sx * (thx + 0.006)
            m.box((min(x0, sx * thx), yb - 0.004, tz - thz + 0.03), (max(x0, sx * thx), yb + HOOD_D * 0.7, tz + thz - 0.006))
    part("hood", 0.0015, hood, segments=1)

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
