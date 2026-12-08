# The street dustbin and the Delhi Police booth built in Blender (P2-848, harness/design/BLENDER_TASKS.md B7 part 2; node
# wrapper tools/assets/booths_model.mjs). The code kinds they replace:
#   dustbin_street  game/world/props/kinds/dustbin_street.gd ("Delhi Purana Kila - bin", Commons, 2015-11-07): the
#                   moulded FRP twin bin of Delhi's streets, green (wet) and blue (dry), each a tapered rounded box under
#                   a thick moulded rim and an overhanging domed lid with two hinge plates of three bolts on its front,
#                   strapped to two steel bars bolted to one black post with a pointed cap in a small concrete pad; the
#                   printed panels from the code kind's atlas (blender_bake.mjs PRINTS); litter at the foot.
#   police_booth    game/world/props/kinds/police_booth.gd (owner photo of Ajmeri Gate, 2022 or later): a steel box cabin
#                   1.6 by 1.3 m on a 0.15 m concrete plinth, dark blue to 1.05 m and red above with a white trim, a
#                   gabled tin roof (the photo: the gable at the east end, red barge boards) over the cabin; the barred
#                   window and the door on the front, small barred windows in both ends, the force's board over the front,
#                   the tube light, posters on the west end, the 112 sticker, the junction box on the east end.
# Two halves from one description, as the feeder pillar (tools/assets/boxes_blender.py):
#   low   the game mesh: <kind>_LOD0..2 under <kind>, the collision body and box shape, the front marker, the paint in
#         the vertex colours (raw sRGB; white takes the slot's library tone in the bake)
#   high  the detailed source of the maps (bake_recipes/<kind>.py): every arris rounded, the bins' moulded corners and
#         the dents carts and kicks pushed into them, the hinge bolts, straps and clamps; the booth's sheet panels with
#         their cover strips and rivets, dents in the blue skirt, the corner angles, frames, round bars, hinges, the board's
#         screws and brackets, the junction box and its conduit, the plinth's cast arrises.
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y). The street face (the code kinds'
# -Z) is Blender +Y.
# Sources searched 2026-12-08 (none used, so both meshes and highs are built here from the code kinds' measured
# descriptions and the dated photos): Poly Haven models (API, 522 models; names and tags with bin, trash, booth, kiosk,
# cabin, hut, shed): metal_trash_can (CC0, a round western steel can, not the Delhi FRP twin bin), trashbag (CC0, a
# black bin bag: noted for litter sets), plastic_crate_02/03, no booth or cabin; ambientCG (API, 3DModel, 200 listed):
# woods, metals, floors, no street furniture; Sketchfab (API, downloadable): "police booth" 3 results (a Tardis, a
# Trinidad police booth scan, a CC BY-NC station: not a licence we take, none the Delhi steel cabin), "india dustbin" 4
# (a park bin (Free Standard: not CC), a 294 face trash can and a metal dustbin (CC-BY, western round cans), one CC
# BY-NC), "swachh bharat" 0.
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

WHITE = "#ffffff"
SLOTS = {
    "dustbin_street": ["metal_painted", "concrete_precast", "plastic_moulded"],
    # the roof sheet and the plinth on their own slots: they keep tiling surface sets (blender_bake.mjs TILING)
    "police_booth": ["metal_painted", "concrete_precast", "kit_glass", "print_sign", "emit_lamp_head", "metal_galvanised"],
}
# the code models' collision centre (game y) and front markers, in Blender space
COLLISION = {"dustbin_street": {"centre": (0.0, 0.14, 0.5)}, "police_booth": {"centre": (0.0, 0.0, 1.25)}}
FRONT = {"dustbin_street": (0.0, 0.399, 0.5), "police_booth": (0.0, 1.02, 1.2348)}


class Mesh(PB.Mesh):
    def __init__(self, Matrix, Vector, slots):
        self.slots = slots
        super().__init__(Matrix, Vector)

    def use(self, slot, colour=WHITE):
        self.mat = self.slots.index(slot)
        self.col = PB.hex_srgb(colour)


# ------------------------------------------------------------------------------------------------------ dustbin

# a bin (dustbin_street.gd): its foot and the top of its body under the rim, [width, depth], its back on the bars at y 0
Y0, Y1, RIM = 0.3, 0.86, 0.045
BFOOT = (0.34, 0.28)
BTOP = (0.4, 0.32)
BIN_X = 0.23
# (P2-848) the FRP greens and blues of the Purana Qila bin (2015-11-07), a little dulled
BINS = [(-BIN_X, "#2f7a3e", 0.0), (BIN_X, "#2a62a8", 0.5)]
BLACK = "#3a3936"
HINGE = "#8f8f8a"
BARS = [(0.355, 0.385), (0.76, 0.795)]
STRAP = (0.765, 0.795)
# (P2-848) under the bins' fronts, so the model's centre stays on the post (intake pivot, within 0.094 m)
LITTER = [((-0.33, 0.28), 0.05, "#e3ddd0"), ((0.12, 0.3), 0.04, "#b8392d"), ((0.37, -0.06), 0.035, "#d2a838")]


def plan(cx, w, d, c, z):
    """A bin's plan at height z: w by d, its back on y 0, the four corners cut by c; anticlockwise from above (the right
    side first), so a bridge from a lower ring to an upper one faces out."""
    hw = w * 0.5
    return [(cx + hw, c, z), (cx + hw, d - c, z), (cx + hw - c, d, z), (cx - hw + c, d, z),
            (cx - hw, d - c, z), (cx - hw, c, z), (cx - hw + c, 0.0, z), (cx + hw - c, 0.0, z)]


def body_at(z):
    """The body's (w, d) at height z (the taper from the foot to the rim)."""
    t = (z - Y0) / (Y1 - RIM - Y0)
    return (BFOOT[0] + (BTOP[0] - BFOOT[0]) * t, BFOOT[1] + (BTOP[1] - BFOOT[1]) * t)


def _ring(m, pts):
    return [m._v(p) for p in pts]


def bin_low(m, cx, colour, lod):
    m.use("plastic_moulded", colour)
    foot = _ring(m, plan(cx, BFOOT[0], BFOOT[1], 0.03, Y0))
    top = _ring(m, plan(cx, BTOP[0], BTOP[1], 0.035, Y1 - RIM))
    m.bridge(foot, top)
    if lod == 0:
        sole = _ring(m, plan(cx, BFOOT[0] - 0.05, BFOOT[1] - 0.025, 0.03, Y0 - 0.025))
        m.bridge(sole, foot)
        m.cap(sole, False)
        rim0 = _ring(m, plan(cx, BTOP[0] + 0.03, BTOP[1] + 0.015, 0.04, Y1 - RIM))
        rim1 = _ring(m, plan(cx, BTOP[0] + 0.03, BTOP[1] + 0.015, 0.04, Y1))
        m.bridge(top, rim0)
        m.bridge(rim0, rim1)
        under = rim1
    else:
        m.cap(foot, False)
        under = top
    lid0 = _ring(m, plan(cx, BTOP[0] + 0.05, BTOP[1] + 0.025, 0.045, Y1))
    lid1 = _ring(m, plan(cx, BTOP[0] + 0.05, BTOP[1] + 0.025, 0.045, Y1 + 0.025))
    lid2 = _ring(m, plan(cx, BTOP[0] - 0.02, BTOP[1] - 0.03, 0.05, Y1 + 0.07))
    m.bridge(under, lid0)
    if lod == 0:
        m.bridge(lid0, lid1)
        m.bridge(lid1, lid2)
    else:
        m.bridge(lid0, lid2)
    m.cap(lid2, True)


def hinge_boxes(cx):
    """The two hinge plates over the lid's front lip and the rim (Blender boxes)."""
    yf = BTOP[1] + 0.025
    return [((cx + sx * 0.11 - 0.04, yf - 0.012, Y1 - 0.04), (cx + sx * 0.11 + 0.04, yf + 0.004, Y1 + 0.02)) for sx in (-1.0, 1.0)]


def strap_pts(cx, z, out):
    """The strap's ring round the sides and front at z, `out` off the body (the right side to the left side)."""
    w, d = body_at(z)
    return plan(cx, w + 2 * out, d + out, 0.03, z)[:6]


def dustbin_low(m, lod):
    if lod == 2:
        m.use("metal_painted", BLACK)
        m.box((-0.025, -0.085, 0.0), (0.025, -0.035, 1.0), skip=("-z",))
        for cx, col, _ in BINS:
            m.use("plastic_moulded", col)
            m.box((cx - BTOP[0] * 0.5, 0.0, Y0), (cx + BTOP[0] * 0.5, BTOP[1], Y1 + 0.06), skip=("-y",))
        return
    m.use("concrete_precast")
    m.box((-0.14, -0.18, 0.0), (0.14, 0.06, 0.06), skip=("-z",))
    m.use("metal_painted", BLACK)
    m.box((-0.025, -0.085, 0.06), (0.025, -0.035, 1.0), skip=("-z",))
    for k, (b0, b1) in enumerate(BARS):
        if lod == 1 and k == 0:
            continue
        m.box((-0.47, -0.035, b0), (0.47, 0.0, b1), skip=("+y",))
    if lod == 0:
        # the post's pointed cap and the U-clamps round it at each bar
        m.push(m.M.Translation(m.V((0.0, -0.06, 1.0))))
        m.prism(4, 0.04, 0.0, 0.0, 0.05, top=False, bottom=True, phase=math.pi / 4)
        m.pop()
        for b0, b1 in BARS:
            m.box((-0.035, -0.092, b0 - 0.01), (0.035, -0.03, b1 + 0.01), skip=("+y",))
    for cx, col, _ in BINS:
        bin_low(m, cx, col, lod)
        if lod == 0:
            m.use("metal_painted", HINGE)
            for lo, hi in hinge_boxes(cx):
                m.box(lo, hi, skip=("-y", "-z"))
            m.use("metal_painted", BLACK)
            a = _ring(m, strap_pts(cx, STRAP[0], 0.004))
            b = _ring(m, strap_pts(cx, STRAP[1], 0.004))
            m.bridge(a, b, closed=False)
    if lod == 0:
        # litter: a paper cup crushed flat, a red wrapper, a yellow packet, a few mm over the walk
        m.use("plastic_moulded")
        for (x, y), s, col in LITTER:
            m.col = PB.hex_srgb(col)
            m.face([(x - s, y - s * 0.6, 0.004), (x + s, y - s * 0.4, 0.004), (x + s * 0.8, y + s * 0.6, 0.008), (x - s * 0.7, y + s * 0.5, 0.006)])


def _dent(s, z, dents):
    h = 0.0
    for ds, dz, r, d in dents:
        q = ((s - ds) ** 2 + ((z - dz) * 1.4) ** 2) / (r * r)
        h = min(h, -d * math.exp(-q * 2.0))
    return h


def round_plan(cx, w, d, r, z, arc=4):
    """The bin's plan with round corners (radius r) at z: [(x, y, z), (nx, ny), s] anticlockwise from above from the
    right side's back end (the right side, the front, the left side, the back, each run then the corner arc after it), a
    fixed number of points whatever the size (so the rings of a taper bridge), s the distance along the outline."""
    hw = w * 0.5
    runs = [((cx + hw, r), (cx + hw, d - r), (1.0, 0.0), (cx + hw - r, d - r), 0.0, 8),
            ((cx + hw - r, d), (cx - hw + r, d), (0.0, 1.0), (cx - hw + r, d - r), 0.5 * math.pi, 10),
            ((cx - hw, d - r), (cx - hw, r), (-1.0, 0.0), (cx - hw + r, r), math.pi, 8),
            ((cx - hw + r, 0.0), (cx + hw - r, 0.0), (0.0, -1.0), (cx + hw - r, r), 1.5 * math.pi, 10)]
    out = []
    for a, b, n, (ox, oy), a0, k in runs:
        for i in range(k):
            t = i / k
            out.append([(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z), n])
        for j in range(arc):
            t = a0 + 0.5 * math.pi * j / arc
            out.append([(ox + r * math.cos(t), oy + r * math.sin(t), z), (math.cos(t), math.sin(t))])
    s = 0.0
    prev = None
    for p in out:
        if prev is not None:
            s += math.hypot(p[0][0] - prev[0], p[0][1] - prev[1])
        p.append(s)
        prev = p[0]
    return out


# the dents of each bin [s along the outline from the right side's back end, z, radius, depth]: kicks low on the front
# and the right side, a cart's knock on the front corner
DENTS = {-1: [(0.45, 0.45, 0.07, 0.005), (0.62, 0.6, 0.09, 0.004), (0.15, 0.4, 0.06, 0.004)],
         1: [(0.5, 0.38, 0.08, 0.005), (0.3, 0.55, 0.06, 0.003), (0.95, 0.42, 0.07, 0.004)]}


def dustbin_high(bpy, Matrix, Vector):
    slots = SLOTS["dustbin_street"]
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector, slots)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    for cx, col, _ in BINS:
        dents = DENTS[-1 if cx < 0 else 1]

        def body(m, cx=cx, dents=dents):
            m.use("plastic_moulded")
            rows = []
            nz = 16
            for i in range(nz + 1):
                z = Y0 + (Y1 - RIM - Y0) * i / nz
                w, d = body_at(z)
                ring = []
                for (x, y, _), (nx, ny), s in round_plan(cx, w, d, 0.035, z):
                    h = _dent(s, z, dents) if y > 0.02 else 0.0
                    ring.append(m._v((x + nx * h, y + ny * h, z)))
                rows.append(ring)
            for a, b in zip(rows, rows[1:]):
                m.bridge(a, b)
            # the moulded foot rounding in to the floor
            sole = _ring(m, [p for p, _, _ in round_plan(cx, BFOOT[0] - 0.05, BFOOT[1] - 0.025, 0.03, Y0 - 0.025)])
            mid = _ring(m, [p for p, _, _ in round_plan(cx, BFOOT[0] - 0.012, BFOOT[1] - 0.006, 0.034, Y0 - 0.01)])
            if len(sole) == len(rows[0]) == len(mid):
                m.bridge(sole, mid)
                m.bridge(mid, rows[0])
            m.cap(sole, False)
            # the rim and the lid, round cornered, the lid's top domed in two steps
            def rp(w, d, r, z):
                return _ring(m, [p for p, _, _ in round_plan(cx, w, d, r, z)])
            r0 = rp(BTOP[0] + 0.03, BTOP[1] + 0.015, 0.045, Y1 - RIM)
            r1 = rp(BTOP[0] + 0.03, BTOP[1] + 0.015, 0.045, Y1)
            l0 = rp(BTOP[0] + 0.05, BTOP[1] + 0.025, 0.05, Y1)
            l1 = rp(BTOP[0] + 0.05, BTOP[1] + 0.025, 0.05, Y1 + 0.025)
            l2 = rp(BTOP[0] + 0.01, BTOP[1] - 0.005, 0.05, Y1 + 0.055)
            l3 = rp(BTOP[0] - 0.04, BTOP[1] - 0.04, 0.05, Y1 + 0.07)
            if all(len(x) == len(rows[-1]) for x in (r0, r1, l0, l1, l2, l3)):
                for a, b in ((rows[-1], r0), (r0, r1), (r1, l0), (l0, l1), (l1, l2), (l2, l3)):
                    m.bridge(a, b)
            m.cap(l3, True)
        part("bin%d" % (0 if cx < 0 else 1), 0.004, body, segments=2, angle=50.0)

        def hinges(m, cx=cx):
            m.use("metal_painted")
            for lo, hi in hinge_boxes(cx):
                m.box(lo, hi)
        part("hinges%d" % (0 if cx < 0 else 1), 0.0015, hinges, segments=2)

        def bolts(m, cx=cx):
            m.use("metal_painted")
            for lo, hi in hinge_boxes(cx):
                for k in range(3):
                    x = lo[0] + 0.015 + 0.025 * k
                    for z in (Y1 - 0.025, Y1 + 0.008):
                        m.push(Matrix.Translation(Vector((x, hi[1], z))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
                        m.prism(10, 0.0055, 0.004, 0.0, 0.003, top=True)
                        m.pop()
            # the strap's bolts where its ends meet the bars
            w, d = body_at(STRAP[0])
            for sx in (-1.0, 1.0):
                m.push(Matrix.Translation(Vector((cx + sx * (w * 0.5 + 0.004), 0.012, 0.78))) @ Matrix.Rotation(sx * math.pi / 2, 4, "Y"))
                m.prism(6, 0.007, 0.007, 0.0, 0.006, top=True, phase=0.3)
                m.pop()
        part("bolts%d" % (0 if cx < 0 else 1), 0.0008, bolts, segments=1)

        def strap(m, cx=cx):
            m.use("metal_painted")
            a = _ring(m, strap_pts(cx, STRAP[0], 0.004))
            b = _ring(m, strap_pts(cx, STRAP[1], 0.004))
            m.bridge(a, b, closed=False)
            a2 = _ring(m, strap_pts(cx, STRAP[0], 0.0))
            b2 = _ring(m, strap_pts(cx, STRAP[1], 0.0))
            m.bridge(b2, a2, closed=False)
            for i in range(5):
                for q in ([a[i], a[i + 1], a2[i + 1], a2[i]][::-1], [b[i], b[i + 1], b2[i + 1], b2[i]]):
                    m.faces.append(q)
                    m.mats.append(m.mat)
        part("strap%d" % (0 if cx < 0 else 1), 0.0, strap)

    part("pad", 0.012, lambda m: (m.use("concrete_precast"), m.box((-0.14, -0.18, 0.0), (0.14, 0.06, 0.06))))
    part("post", 0.004, lambda m: (m.use("metal_painted"), m.box((-0.025, -0.085, 0.06), (0.025, -0.035, 1.0))))

    def cap(m):
        m.use("metal_painted")
        m.push(Matrix.Translation(Vector((0.0, -0.06, 1.0))))
        m.prism(4, 0.04, 0.003, 0.0, 0.05, top=True, bottom=True, phase=math.pi / 4)
        m.pop()
    part("cap", 0.002, cap, segments=2)

    def bars(m):
        m.use("metal_painted")
        for b0, b1 in BARS:
            m.box((-0.47, -0.035, b0), (0.47, 0.0, b1))
            m.box((-0.035, -0.092, b0 - 0.01), (0.035, -0.03, b1 + 0.01))
    part("bars", 0.003, bars, segments=2)

    def clamp_nuts(m):
        m.use("metal_painted")
        for b0, b1 in BARS:
            for sx in (-1.0, 1.0):
                m.push(Matrix.Translation(Vector((sx * 0.022, -0.092, (b0 + b1) * 0.5))) @ Matrix.Rotation(math.pi / 2, 4, "X"))
                m.prism(6, 0.009, 0.009, 0.0, 0.008, top=True, phase=0.2)
                m.pop()
    part("nuts", 0.001, clamp_nuts, segments=1)

    def litter(m):
        m.use("plastic_moulded")
        # a crushed cup lying on its side, a crumpled wrapper, a folded packet
        (x, y), s, _ = LITTER[0]
        # crushed flat under a foot: 1.5 cm high, so the low's flat card takes its relief, not a black fold
        m.push(Matrix.Translation(Vector((x, y, 0.006))) @ Matrix.Scale(0.22, 4, Vector((0, 0, 1))) @ Matrix.Rotation(math.pi / 2, 4, "Y") @ Matrix.Rotation(0.4, 4, "X"))
        m.lathe([(0.0, -0.04), (0.022, -0.04), (0.028, -0.01), (0.034, 0.04), (0.0, 0.04)], 12)
        m.pop()
        for (x, y), s, _ in LITTER[1:]:
            m.face([(x - s, y - s * 0.6, 0.003), (x, y - s * 0.5, 0.012), (x, y + s * 0.55, 0.014), (x - s * 0.7, y + s * 0.5, 0.004)])
            m.face([(x, y - s * 0.5, 0.012), (x + s, y - s * 0.4, 0.004), (x + s * 0.8, y + s * 0.6, 0.006), (x, y + s * 0.55, 0.014)])
    part("litter", 0.0, litter)

    return _join(bpy, parts, "dustbin_street_high")


# ------------------------------------------------------------------------------------------------- police booth

# the cabin (police_booth.gd): x -HX..HX, Blender y -HY..HY (the front +y), from the plinth top PZ to the eaves TOP,
# blue below MID; the gabled roof (the Ajmeri Gate photo: its ridge along x, red barge boards at both ends)
HX, HY, PZ, MID, TOP = 0.8, 0.65, 0.15, 1.05, 2.3
PITCH = math.radians(18.0)
RIDGE = TOP + HY * math.tan(PITCH)
# (P2-848) a short eave (the photo's), so its fascia does not hide the board's top from the walk
EAVE = 0.15
GABLE = 0.12
BLUE = "#22397a"
RED = "#a82a24"
TRIM = "#d8d4c8"
DARK = "#474643"
GLASS = "#3e4746"
FRAME = "#8f241f"
# the front window and the door [x0, x1, z0, z1]; the side windows [y0, y1, z0, z1]
WINDOW = (-0.66, -0.12, 1.15, 1.75)
DOOR = (0.1, 0.7, PZ, 1.98)
SIDE_WIN = (-0.2, 0.25, 1.3, 1.78)
# (P2-160) the tube light's centre (police_booth.gd LIGHTS, game (-0.39, 1.885, -0.676))
TUBE = (-0.39, 0.676, 1.885)
BOARD = (-0.76, 0.76, 1.94, 2.2)
# the board's and the cards' own colour where no print lands (their edges and backs): a weathered off-white tin, under
# the base colour ceiling of 240
BOARD_TIN = "#cfccc4"
# the posters on the west end [y of the reader's left edge, z of the bottom] (0.32 by 0.36 m, cards a layer step off the
# wall) and the 112 sticker on the blue left of the door [x0, x1, z0, z1] (police_booth.gd _posters, _front)
POSTERS = [(0.45, 0.45), (0.05, 0.52), (-0.32, 0.6)]
STICKER = (-0.45, -0.15, 0.6, 0.9)


def _roof_z(y):
    return TOP + (HY - abs(y)) * math.tan(PITCH)


def wall_cells(xs, zs, holes):
    """The cells of a wall cut at every x in xs and z in zs, less the holes [(x0, x1, z0, z1)]: [(x0, x1, z0, z1)]."""
    out = []
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            mx, mz = (a + b) * 0.5, (c + d) * 0.5
            if any(h[0] < mx < h[1] and h[2] < mz < h[3] for h in holes):
                continue
            out.append((a, b, c, d))
    return out


def _cuts(lo, hi, holes, i0, i1, extra=()):
    s = {lo, hi, *extra}
    for h in holes:
        for v in (h[i0], h[i1]):
            if lo < v < hi:
                s.add(v)
    return sorted(s)


def walls(m, lod):
    """The four walls with their openings, blue under MID and red over it; the gables red."""
    front_holes = [(WINDOW[0], WINDOW[1], WINDOW[2], WINDOW[3]), (DOOR[0], DOOR[1], DOOR[2], DOOR[3])] if lod < 2 else []
    side_holes = [SIDE_WIN] if lod == 0 else []
    # front (y +HY, read from +y: x runs to the reader's left) and back
    # (P2-848) cut at the cover strips and half way up the red too: one 1.6 by 1.25 m quad shaded a crease along its
    # diagonal under a low sun (the weighted normals of its bevelled rim interpolated over the whole sheet)
    zc = (MID, 1.7) if lod < 2 else (MID,)
    for face, holes, xc in ((1.0, front_holes, (-0.03,)), (-1.0, [], (-0.27, 0.27))):
        y = face * HY
        for x0, x1, z0, z1 in wall_cells(_cuts(-HX, HX, holes, 0, 1, xc if lod < 2 else ()), _cuts(PZ, TOP, holes, 2, 3, zc), holes):
            m.col = PB.hex_srgb(BLUE if z1 <= MID + 1e-6 else RED)
            q = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
            m.face(q[::-1] if face > 0 else q)
    for sx in (-1.0, 1.0):
        x = sx * HX
        for y0, y1, z0, z1 in wall_cells(_cuts(-HY, HY, side_holes, 0, 1, (-0.42,) if lod < 2 else ()), _cuts(PZ, TOP, side_holes, 2, 3, zc), side_holes):
            m.col = PB.hex_srgb(BLUE if z1 <= MID + 1e-6 else RED)
            q = [(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)]
            m.face(q if sx > 0 else q[::-1])
        m.col = PB.hex_srgb(RED)
        tri = [(x, -HY, TOP), (x, HY, TOP), (x, 0.0, RIDGE)]
        m.face(tri if sx > 0 else tri[::-1])


def reveal(m, x0, x1, z0, z1, depth, axis="y", at=HY, sign=1.0):
    """The four faces of an opening's reveal from the wall face back `depth` (into the cabin)."""
    if axis == "y":
        y0, y1 = at, at - sign * depth
        quads = [[(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
                 [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)]]
    else:
        xa, xb = at, at - sign * depth
        quads = [[(xb, x0, z0), (xb, x1, z0), (xa, x1, z0), (xa, x0, z0)], [(xa, x0, z1), (xa, x1, z1), (xb, x1, z1), (xb, x0, z1)],
                 [(xb, x0, z0), (xa, x0, z0), (xa, x0, z1), (xb, x0, z1)], [(xa, x1, z0), (xb, x1, z0), (xb, x1, z1), (xa, x1, z1)]]
    for q in quads:
        # wound so each faces into the opening: flip by the side
        m.face(q if sign > 0 else q[::-1])


def board_faces(m, a, b, ends):
    """A slanted board between two parallel outlines a and b (4 points each, the same order): its two faces, its
    bottom and its eave end (and with `ends` its top and its ridge end), each wound to face away from the board's
    middle (P2-848: a guessed winding left half the barge boards facing in, a black speckle at 3 m)."""
    pts = a + b
    c = [sum(p[k] for p in pts) / 8.0 for k in range(3)]
    quads = [[a[0], a[1], a[2], a[3]], [b[0], b[1], b[2], b[3]], [a[1], a[2], b[2], b[1]], [a[2], a[3], b[3], b[2]]]
    if ends:
        quads += [[a[0], a[1], b[1], b[0]], [a[3], a[0], b[0], b[3]]]
    for q in quads:
        e1 = [q[1][k] - q[0][k] for k in range(3)]
        e2 = [q[3][k] - q[0][k] for k in range(3)]
        n = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
        mid = [sum(p[k] for p in q) / 4.0 - c[k] for k in range(3)]
        m.face(q if sum(n[k] * mid[k] for k in range(3)) > 0 else q[::-1])


def roof_low(m, lod):
    """The tin roof: two sheets from the ridge over the eaves, 2 cm thick at the edges; the red barge boards."""
    t = math.tan(PITCH)
    x0, x1 = -HX - GABLE, HX + GABLE
    for s in (1.0, -1.0):
        ye = s * (HY + EAVE)
        ze = TOP - EAVE * t
        top = [(x0, 0.0, RIDGE + 0.02), (x1, 0.0, RIDGE + 0.02), (x1, ye, ze + 0.02), (x0, ye, ze + 0.02)]
        bot = [(x0, 0.0, RIDGE), (x1, 0.0, RIDGE), (x1, ye, ze), (x0, ye, ze)]
        m.use("metal_galvanised")
        m.face(top[::-1] if s > 0 else top)
        m.face(bot if s > 0 else bot[::-1])
        if lod < 2:
            edge = [(x0, ye, ze), (x1, ye, ze), (x1, ye, ze + 0.02), (x0, ye, ze + 0.02)]
            m.face(edge if s > 0 else edge[::-1])
            # the red fascia along the eave, under the sheet's edge
            m.use("metal_painted", RED)
            m.box((x0, ye - s * 0.02 if s > 0 else ye, ze - 0.06), (x1, ye if s > 0 else ye + 0.02, ze), skip=())
    # the barge boards up both gables (red, 15 cm deep, 2 cm thick), under the sheet's edge
    if lod < 2:
        m.use("metal_painted", RED)
        for sx in (-1.0, 1.0):
            xa, xb = (HX + GABLE - 0.02, HX + GABLE) if sx > 0 else (-HX - GABLE, -HX - GABLE + 0.02)
            for s in (1.0, -1.0):
                ye = s * (HY + EAVE)
                ze = TOP - EAVE * t
                o = [(xa, 0.0, RIDGE), (xa, ye, ze), (xa, ye, ze - 0.15), (xa, 0.0, RIDGE - 0.15)]
                i = [(xb, 0.0, RIDGE), (xb, ye, ze), (xb, ye, ze - 0.15), (xb, 0.0, RIDGE - 0.15)]
                board_faces(m, o, i, ends=False)
    else:
        m.use("metal_galvanised")


def trim_boxes():
    """The white trim over the colour line, 8 mm proud, round the cabin but stopped at the door's jambs."""
    z0, z1, t = MID - 0.02, MID + 0.02, 0.008
    return [((-HX, -HY - t, z0), (HX, -HY, z1)), ((HX, -HY - t, z0), (HX + t, HY + t, z1)), ((-HX - t, -HY - t, z0), (-HX, HY + t, z1)),
            ((-HX, HY, z0), (DOOR[0], HY + t, z1)), ((DOOR[1], HY, z0), (HX, HY + t, z1))]


def booth_low(m, lod):
    m.use("concrete_precast")
    m.box((-HX - 0.05, -HY - 0.05, 0.0), (HX + 0.05, HY + 0.05, PZ), skip=("-z",))
    m.use("metal_painted")
    walls(m, lod)
    roof_low(m, lod)
    if lod == 2:
        return
    # the white trim over the colour line (8 mm proud), the corner angles
    m.use("metal_painted", TRIM)
    for lo, hi in trim_boxes():
        m.box(lo, hi, skip=("-z",) if lod else ())
    # the front: the window's frame, the glass in its reveal, the door leaf in its reveal
    m.use("metal_painted", FRAME)
    w = WINDOW
    for lo, hi in (((w[0] - 0.04, HY, w[2] - 0.04), (w[1] + 0.04, HY + 0.018, w[2])), ((w[0] - 0.04, HY, w[3]), (w[1] + 0.04, HY + 0.018, w[3] + 0.04)),
                   ((w[0] - 0.04, HY, w[2]), (w[0], HY + 0.018, w[3])), ((w[1], HY, w[2]), (w[1] + 0.04, HY + 0.018, w[3]))):
        m.box(lo, hi, skip=("-y",))
    m.use("metal_painted", RED)
    reveal(m, w[0], w[1], w[2], w[3], 0.03)
    m.use("kit_glass", GLASS)
    # (P2-848) faces toward the street (+y): wound -x then +z
    m.face([(w[1], HY - 0.03, w[2]), (w[0], HY - 0.03, w[2]), (w[0], HY - 0.03, w[3]), (w[1], HY - 0.03, w[3])])
    m.use("metal_painted", BLUE)
    reveal(m, DOOR[0], DOOR[1], DOOR[2], DOOR[3], 0.02)
    m.use("metal_painted", "#203670")
    m.face([(DOOR[1], HY - 0.02, DOOR[2]), (DOOR[0], HY - 0.02, DOOR[2]), (DOOR[0], HY - 0.02, DOOR[3]), (DOOR[1], HY - 0.02, DOOR[3])])
    if lod == 0:
        m.use("metal_painted", DARK)
        for k in range(4):
            x = w[0] + (w[1] - w[0]) * (k + 1) / 5.0
            m.box((x - 0.007, HY - 0.02, w[2]), (x + 0.007, HY - 0.006, w[3]), skip=("-z", "+z"))
        # the door's small window, its handle, its hinges
        m.use("kit_glass", GLASS)
        m.face([(DOOR[1] - 0.12, HY - 0.016, 1.45), (DOOR[0] + 0.12, HY - 0.016, 1.45), (DOOR[0] + 0.12, HY - 0.016, 1.8), (DOOR[1] - 0.12, HY - 0.016, 1.8)])
        m.use("metal_painted", DARK)
        m.box((DOOR[0] + 0.05, HY - 0.02, 1.0), (DOOR[0] + 0.07, HY + 0.04, 1.14), skip=("-y",))
        for z in (0.45, 1.7):
            m.box((DOOR[1] - 0.006, HY, z), (DOOR[1] + 0.02, HY + 0.025, z + 0.1), skip=("-y",))
        # the side windows: frame, glass in its reveal, bars
        for sx in (-1.0, 1.0):
            x = sx * HX
            y0, y1, z0, z1 = SIDE_WIN
            m.use("metal_painted", FRAME)
            for lo, hi in (((0, y0 - 0.04, z0 - 0.04), (0.018, y1 + 0.04, z0)), ((0, y0 - 0.04, z1), (0.018, y1 + 0.04, z1 + 0.04)),
                           ((0, y0 - 0.04, z0), (0.018, y0, z1)), ((0, y1, z0), (0.018, y1 + 0.04, z1))):
                xa, xb = sorted((x + sx * lo[0], x + sx * hi[0]))
                m.box((xa, lo[1], lo[2]), (xb, hi[1], hi[2]), skip=("-x",) if sx > 0 else ("+x",))
            m.use("metal_painted", RED)
            reveal(m, y0, y1, z0, z1, 0.03, axis="x", at=x, sign=sx)
            m.use("kit_glass", GLASS)
            g = [(x - sx * 0.03, y0, z0), (x - sx * 0.03, y1, z0), (x - sx * 0.03, y1, z1), (x - sx * 0.03, y0, z1)]
            m.face(g if sx > 0 else g[::-1])
            m.use("metal_painted", DARK)
            for k in range(3):
                y = y0 + (y1 - y0) * (k + 1) / 4.0
                xa, xb = sorted((x - sx * 0.02, x - sx * 0.006))
                m.box((xa, y - 0.007, z0), (xb, y + 0.007, z1), skip=("-z", "+z"))
        # the posters and the sticker: cards a layer step (4 mm) off the sheet, printed (blender_bake.mjs PRINTS)
        m.use("print_sign", BOARD_TIN)
        x = -HX - 0.004
        for y, z in POSTERS:
            m.face([(x, y, z), (x, y, z + 0.36), (x, y - 0.32, z + 0.36), (x, y - 0.32, z)][::-1])
        a, b, c, d = STICKER
        m.face([(b, HY + 0.004, c), (a, HY + 0.004, c), (a, HY + 0.004, d), (b, HY + 0.004, d)])
        # the step in front of the door
        m.use("concrete_precast")
        m.box((DOOR[0] - 0.02, HY + 0.05, 0.0), (DOOR[1] + 0.02, HY + 0.32, PZ - 0.02), skip=("-z", "-y"))
        # the junction box on the east end and its conduit up under the roof
        m.use("metal_painted", "#c9c6bc")
        m.box((HX, -0.5, 1.84), (HX + 0.09, -0.3, 2.04), skip=("-x",))
        m.use("metal_painted", DARK)
        m.tube([(HX + 0.04, -0.4, 2.04), (HX + 0.04, -0.4, _roof_z(-0.4) - 0.005)], 0.012, 6)
    # the board over the front on its brackets (a closed slab, its face printed), the tube light
    m.use("print_sign", BOARD_TIN)
    b = BOARD
    m.box((b[0], HY + 0.015, b[2]), (b[1], HY + 0.045, b[3]), skip=("-y",) if lod else ())
    m.use("metal_painted", "#d9d7cf")
    tx, ty, tz = TUBE
    m.box((tx - 0.27, HY, tz + 0.012), (tx + 0.27, HY + 0.045, tz + 0.04), skip=("-y",))
    m.use("emit_lamp_head", "#e6e4dc")
    m.tube([(tx - 0.25, ty, tz), (tx + 0.25, ty, tz)], 0.014, 8 if lod == 0 else 5, end_cap=False)


def _grid(m, origin, u, v, nu, nv, normal, height=None, skip=None):
    """A grid of nu by nv quads over the parallelogram origin + a u + b v, pushed along `normal` by height(a, b) (metres
    along u and v), faces toward `normal`; cells whose middle skip(a, b) is true left out."""
    lu = math.sqrt(sum(c * c for c in u))
    lv = math.sqrt(sum(c * c for c in v))
    ids = {}
    for i in range(nu + 1):
        for j in range(nv + 1):
            a, b = i / nu, j / nv
            h = height(a * lu, b * lv) if height else 0.0
            ids[i, j] = m._v(tuple(origin[k] + u[k] * a + v[k] * b + normal[k] * h for k in range(3)))
    cross = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    flip = sum(cross[k] * normal[k] for k in range(3)) < 0
    for i in range(nu):
        for j in range(nv):
            if skip and skip((i + 0.5) / nu * lu, (j + 0.5) / nv * lv):
                continue
            q = [ids[i, j], ids[i + 1, j], ids[i + 1, j + 1], ids[i, j + 1]]
            m.faces.append(q[::-1] if flip else q)
            m.mats.append(m.mat)


def _bowls(dents):
    def f(a, b):
        h = 0.0
        for x, z, r, d in dents:
            q = ((a - x) ** 2 + ((b - z) * 1.4) ** 2) / (r * r)
            h = min(h, -d * math.exp(-q * 2.0))
        return h
    return f


def booth_high(bpy, Matrix, Vector):
    slots = SLOTS["police_booth"]
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector, slots)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    part("plinth", 0.015, lambda m: (m.use("concrete_precast"), m.box((-HX - 0.05, -HY - 0.05, 0.0), (HX + 0.05, HY + 0.05, PZ))))

    def skin(m):
        # the sheet walls as grids (the blue skirt dented where carts and bikes hit it, 6 mm at the most), the openings left
        m.use("metal_painted")
        fw = lambda a, b: (WINDOW[0] < HX - a < WINDOW[1] and WINDOW[2] < PZ + b < WINDOW[3]) or (DOOR[0] < HX - a < DOOR[1] and DOOR[2] < PZ + b < DOOR[3])
        dent_f = _bowls([(0.25, 0.3, 0.09, 0.006), (1.05, 0.5, 0.12, 0.005), (1.42, 0.22, 0.07, 0.005)])
        # front, read from +y: a runs from +x to -x
        _grid(m, (HX, HY, PZ), (-2 * HX, 0, 0), (0, 0, TOP - PZ), 64, 86, (0, 1, 0), lambda a, b: dent_f(a, b) if b < MID - PZ - 0.04 else 0.0, fw)
        _grid(m, (-HX, -HY, PZ), (2 * HX, 0, 0), (0, 0, TOP - PZ), 32, 43, (0, -1, 0))
        side_dent = _bowls([(0.3, 0.35, 0.1, 0.005), (0.95, 0.2, 0.08, 0.004)])
        for sx in (-1.0, 1.0):
            sw = lambda a, b: SIDE_WIN[0] < -HY + a < SIDE_WIN[1] and SIDE_WIN[2] < PZ + b < SIDE_WIN[3]
            _grid(m, (sx * HX, -HY, PZ), (0, 2 * HY, 0), (0, 0, TOP - PZ), 52, 86, (sx, 0, 0),
                  (lambda a, b: side_dent(a, b) if b < MID - PZ - 0.04 else 0.0) if sx < 0 else None, sw)
            tri = [(sx * HX, -HY, TOP), (sx * HX, HY, TOP), (sx * HX, 0.0, RIDGE)]
            m.face(tri if sx > 0 else tri[::-1])
    part("skin", 0.0, skin)

    def strips(m):
        # the sheet joints' cover strips (40 mm, 3 mm proud) and the corner angles (45 mm legs, 4 mm proud)
        m.use("metal_painted")
        for x in (-0.03,):
            m.box((x - 0.02, HY, PZ + 0.02), (x + 0.02, HY + 0.003, TOP - 0.01))
        for x in (-0.27, 0.27):
            m.box((x - 0.02, -HY - 0.003, PZ + 0.02), (x + 0.02, -HY, TOP - 0.01))
        for sx in (-1.0, 1.0):
            xa, xb = sorted((sx * HX, sx * (HX + 0.003)))
            for y in (-0.42,):
                m.box((xa, y - 0.02, PZ + 0.02), (xb, y + 0.02, TOP - 0.01))
            for sy in (-1.0, 1.0):
                ya, yb = sorted((sy * (HY - 0.045), sy * (HY + 0.004)))
                xc, xd = sorted((sx * (HX - 0.045), sx * (HX + 0.004)))
                m.box((xc, ya, PZ), (xd, yb, TOP))
        # the trim band over the colour line
        for lo, hi in trim_boxes():
            m.box(lo, hi)
    part("strips", 0.0015, strips, segments=2)

    def rivets(m):
        m.use("metal_painted")
        pts = []
        for z in [PZ + 0.08 + 0.15 * k for k in range(14)]:
            if z > TOP - 0.03:
                break
            pts += [((-0.03, HY + 0.003, z), (0, 1, 0))]
            pts += [((x, -HY - 0.003, z), (0, -1, 0)) for x in (-0.27, 0.27)]
            pts += [((sx * (HX + 0.003), -0.42, z), (sx, 0, 0)) for sx in (-1.0, 1.0)]
        for (x, y, z), n in pts:
            rot = Matrix.Rotation(-math.pi / 2, 4, "X") if n[1] > 0 else Matrix.Rotation(math.pi / 2, 4, "X") if n[1] < 0 else Matrix.Rotation(n[0] * math.pi / 2, 4, "Y")
            m.push(Matrix.Translation(Vector((x, y, z))) @ rot)
            m.lathe([(0.0, 0.004), (0.004, 0.003), (0.006, 0.0)][::-1], 8)
            m.pop()
    part("rivets", 0.0, rivets)

    def openings(m):
        m.use("metal_painted")
        w = WINDOW
        for lo, hi in (((w[0] - 0.04, HY, w[2] - 0.04), (w[1] + 0.04, HY + 0.018, w[2])), ((w[0] - 0.04, HY, w[3]), (w[1] + 0.04, HY + 0.018, w[3] + 0.04)),
                       ((w[0] - 0.04, HY, w[2]), (w[0], HY + 0.018, w[3])), ((w[1], HY, w[2]), (w[1] + 0.04, HY + 0.018, w[3]))):
            m.box(lo, hi)
        reveal(m, w[0], w[1], w[2], w[3], 0.03)
        reveal(m, DOOR[0], DOOR[1], DOOR[2], DOOR[3], 0.02)
        # the door leaf: a sheet with a pressed panel under its window, the handle, the hinges, the window's beading
        m.box((DOOR[0] + 0.004, HY - 0.024, DOOR[2] + 0.004), (DOOR[1] - 0.004, HY - 0.02, DOOR[3] - 0.004))
        m.box((DOOR[0] + 0.08, HY - 0.02, 0.3), (DOOR[1] - 0.08, HY - 0.016, 1.25))
        m.box((DOOR[0] + 0.1, HY - 0.02, 1.43), (DOOR[1] - 0.1, HY - 0.012, 1.47))
        m.box((DOOR[0] + 0.1, HY - 0.02, 1.78), (DOOR[1] - 0.1, HY - 0.012, 1.82))
        m.box((DOOR[0] + 0.05, HY - 0.02, 1.0), (DOOR[0] + 0.07, HY + 0.01, 1.14))
        m.tube([(DOOR[0] + 0.06, HY + 0.01, 1.11), (DOOR[0] + 0.06, HY + 0.04, 1.11), (DOOR[0] + 0.14, HY + 0.04, 1.11)], 0.008, 10, end_cap=True)
        for z in (0.45, 1.7):
            m.tube([(DOOR[1] + 0.008, HY + 0.012, z), (DOOR[1] + 0.008, HY + 0.012, z + 0.1)], 0.011, 12, end_cap=True)
        for sx in (-1.0, 1.0):
            x = sx * HX
            y0, y1, z0, z1 = SIDE_WIN
            for lo, hi in (((0, y0 - 0.04, z0 - 0.04), (0.018, y1 + 0.04, z0)), ((0, y0 - 0.04, z1), (0.018, y1 + 0.04, z1 + 0.04)),
                           ((0, y0 - 0.04, z0), (0.018, y0, z1)), ((0, y1, z0), (0.018, y1 + 0.04, z1))):
                xa, xb = sorted((x + sx * lo[0], x + sx * hi[0]))
                m.box((xa, lo[1], lo[2]), (xb, hi[1], hi[2]))
            reveal(m, y0, y1, z0, z1, 0.03, axis="x", at=x, sign=sx)
        # the step, the junction box with its door seam and hinge
        m.use("concrete_precast")
        m.box((DOOR[0] - 0.02, HY + 0.05, 0.0), (DOOR[1] + 0.02, HY + 0.32, PZ - 0.02))
        m.use("metal_painted")
        m.box((HX, -0.5, 1.84), (HX + 0.09, -0.3, 2.04))
    part("openings", 0.003, openings, segments=2)

    def glass(m):
        m.use("kit_glass")
        w = WINDOW
        m.box((w[0], HY - 0.034, w[2]), (w[1], HY - 0.03, w[3]))
        m.box((DOOR[0] + 0.12, HY - 0.02, 1.45), (DOOR[1] - 0.12, HY - 0.016, 1.8))
        for sx in (-1.0, 1.0):
            xa, xb = sorted((sx * (HX - 0.034), sx * (HX - 0.03)))
            m.box((xa, SIDE_WIN[0], SIDE_WIN[2]), (xb, SIDE_WIN[1], SIDE_WIN[3]))
    part("glass", 0.0, glass)

    def bars(m):
        m.use("metal_painted")
        w = WINDOW
        for k in range(4):
            x = w[0] + (w[1] - w[0]) * (k + 1) / 5.0
            m.tube([(x, HY - 0.013, w[2] - 0.005), (x, HY - 0.013, w[3] + 0.005)], 0.007, 12)
        for sx in (-1.0, 1.0):
            for k in range(3):
                y = SIDE_WIN[0] + (SIDE_WIN[1] - SIDE_WIN[0]) * (k + 1) / 4.0
                m.tube([(sx * (HX - 0.013), y, SIDE_WIN[2] - 0.005), (sx * (HX - 0.013), y, SIDE_WIN[3] + 0.005)], 0.007, 12)
        m.tube([(HX + 0.04, -0.4, 2.04), (HX + 0.04, -0.4, _roof_z(-0.4) - 0.005)], 0.012, 12)
    part("bars", 0.0, bars)

    def board(m):
        m.use("print_sign", BOARD_TIN)
        b = BOARD
        m.box((b[0], HY + 0.015, b[2]), (b[1], HY + 0.045, b[3]))
        # the brackets behind it and the screws through its face
        m.use("metal_painted")
        for x in (-0.6, 0.6):
            m.box((x - 0.02, HY, b[2] + 0.05), (x + 0.02, HY + 0.015, b[3] - 0.05))
        tx, ty, tz = TUBE
        m.box((tx - 0.27, HY, tz + 0.012), (tx + 0.27, HY + 0.045, tz + 0.04))
        for hx in (-0.24, 0.24):
            m.box((tx + hx - 0.01, HY, tz - 0.02), (tx + hx + 0.01, HY + 0.045, tz + 0.012))
    part("board", 0.002, board, segments=2)

    def cards(m):
        # paper on the sheet: 1 mm thick, its face where the low's card is
        m.use("print_sign", BOARD_TIN)
        for y, z in POSTERS:
            m.box((-HX - 0.0045, y - 0.32, z), (-HX - 0.0035, y, z + 0.36))
        a, b, c, d = STICKER
        m.box((a, HY + 0.0035, c), (b, HY + 0.0045, d))
    part("cards", 0.0, cards)

    def screws(m):
        m.use("print_sign", BOARD_TIN)
        b = BOARD
        for x in (b[0] + 0.03, b[1] - 0.03):
            for z in (b[2] + 0.03, b[3] - 0.03):
                m.push(Matrix.Translation(Vector((x, HY + 0.045, z))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
                m.lathe([(0.006, 0.0), (0.005, 0.002), (0.0, 0.003)], 8)
                m.pop()
        m.use("emit_lamp_head")
        tx, ty, tz = TUBE
        m.tube([(tx - 0.25, ty, tz), (tx + 0.25, ty, tz)], 0.014, 16, end_cap=True)
    part("screws", 0.0, screws)

    def roof(m):
        t = math.tan(PITCH)
        x0, x1 = -HX - GABLE, HX + GABLE
        for s in (1.0, -1.0):
            ye = s * (HY + EAVE)
            ze = TOP - EAVE * t
            m.use("metal_galvanised")
            # a flat sheet (the corrugation is the tiling set's), its rolled edge at the eave
            lo = (x0, min(0.0, ye), min(RIDGE, ze))
            _grid(m, (x0, 0.0, RIDGE + 0.02), (x1 - x0, 0, 0), (0, ye, ze - RIDGE), 8, 6, (0, s * math.sin(PITCH), math.cos(PITCH)))
            _grid(m, (x0, 0.0, RIDGE), (x1 - x0, 0, 0), (0, ye, ze - RIDGE), 8, 6, (0, -s * math.sin(PITCH), -math.cos(PITCH)))
            m.use("metal_galvanised")
            ee = [(x0, ye, ze), (x1, ye, ze), (x1, ye, ze + 0.02), (x0, ye, ze + 0.02)]
            m.face(ee if s > 0 else ee[::-1])
            del lo
        # the ridge cap
        m.use("metal_galvanised")
        for s in (1.0, -1.0):
            q = [(x0, 0.0, RIDGE + 0.045), (x1, 0.0, RIDGE + 0.045), (x1, s * 0.09, RIDGE + 0.02 - 0.09 * t + 0.005), (x0, s * 0.09, RIDGE + 0.02 - 0.09 * t + 0.005)]
            m.face(q[::-1] if s > 0 else q)
    part("roof", 0.0, roof)

    def fascia(m):
        m.use("metal_painted")
        t = math.tan(PITCH)
        x0, x1 = -HX - GABLE, HX + GABLE
        for s in (1.0, -1.0):
            ye = s * (HY + EAVE)
            ze = TOP - EAVE * t
            ya, yb = sorted((ye - s * 0.02, ye))
            m.box((x0, ya, ze - 0.06), (x1, yb, ze))
        for sx in (-1.0, 1.0):
            xa, xb = (HX + GABLE - 0.02, HX + GABLE) if sx > 0 else (-HX - GABLE, -HX - GABLE + 0.02)
            for s in (1.0, -1.0):
                ye = s * (HY + EAVE)
                ze = TOP - EAVE * t
                o = [(xa, 0.0, RIDGE), (xa, ye, ze), (xa, ye, ze - 0.15), (xa, 0.0, RIDGE - 0.15)]
                i = [(xb, 0.0, RIDGE), (xb, ye, ze), (xb, ye, ze - 0.15), (xb, 0.0, RIDGE - 0.15)]
                board_faces(m, o, i, ends=True)
    part("fascia", 0.002, fascia, segments=2)

    return _join(bpy, parts, "police_booth_high")


# ------------------------------------------------------------------------------------------------------- shared

LOW = {"dustbin_street": dustbin_low, "police_booth": booth_low}
HIGH = {"dustbin_street": dustbin_high, "police_booth": booth_high}
# the slots drawn smooth shaded in the low (a moulded bin, a tube); every other slot is flat
SMOOTH = {"dustbin_street": {"plastic_moulded"}, "police_booth": {"emit_lamp_head"}}


def _join(bpy, parts, name):
    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = name
    return ob


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind not in LOW:
        raise ValueError("booths_blender builds %s, not %s" % (", ".join(LOW), kind))
    slots = SLOTS[kind]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    mats = []
    for name in slots:
        mt = bpy.data.materials.new(name)
        mt.use_nodes = True
        mats.append(mt)
    root = bpy.data.objects.new(kind, None)
    sc.collection.objects.link(root)
    tris = []
    smooth = {slots.index(s) for s in SMOOTH[kind]}
    for lod in range(3):
        m = Mesh(Matrix, Vector, slots)
        LOW[kind](m, lod)
        ob = PB.to_object(bpy, m, "%s_LOD%d" % (kind, lod), mats)
        for p in ob.data.polygons:
            p.use_smooth = p.material_index in smooth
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
    shape.location = COLLISION[kind]["centre"]
    front = bpy.data.objects.new("front", None)
    sc.collection.objects.link(front)
    front.parent = root
    front.location = FRONT[kind]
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
    areas = {}
    lod0 = bpy.data.objects["%s_LOD0" % kind]
    for p in lod0.data.polygons:
        s = slots[p.material_index]
        areas[s] = round(areas.get(s, 0.0) + p.area, 4)
    return {"glb": out, "tris": tris, "blender": bpy.app.version_string, "lod0_area_by_slot": areas}


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    if kind not in HIGH:
        raise ValueError("booths_blender builds %s, not %s" % (", ".join(HIGH), kind))
    return HIGH[kind](bpy, Matrix, Vector)


if __name__ == "__main__":
    import bpy  # noqa: E402
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    job = json.load(open(argv[0]))
    try:
        res = build_low(bpy, job["kind"], job["out"])
    except Exception as e:  # the wrapper reads the reason
        import traceback
        res = {"error": "%s: %s\n%s" % (type(e).__name__, e, traceback.format_exc()[-1500:])}
    with open(job["done"], "w") as f:
        json.dump(res, f)
