# The steel road bollard, the traffic cone and the Delhi Police barricade built in Blender (P2-835,
# harness/design/BLENDER_TASKS.md B6 part 1; node wrapper tools/assets/barriers_model.mjs). The code kinds they replace:
#   road_bollard    game/world/props/kinds/road_bollard.gd: a galvanised steel pipe 0.15 m across and 0.9 m tall with a
#                   domed cap, two white reflective bands near the top, welded to a square base plate bolted down with
#                   four bolts.
#   traffic_cone    game/world/props/kinds/traffic_cone.gd (Street View 06 of Netaji Subhash Marg, 2025-10): the orange
#                   PVC cone of the Delhi Traffic Police, 0.75 m on a square black base 0.38 m across with round corners,
#                   a wide and a narrow white reflective sleeve, the top cut open round a lip.
#   plot_barricade  game/world/props/kinds/plot_barricade.gd (owner photo 05 of Chandni Chowk, 2026-11-14; Commons
#                   "Delhi Police's Barricade", 2017-09-16, and the CAA road block, 2020-01-07): the yellow steel
#                   barricade 2.0 m long and 1.1 m tall. From the photos, over the code kind: a round 40 mm tube frame
#                   with bent top corners (the code kind's square tube), the feet a tube across each end on two castor
#                   wheels (all three photos; the code kind's flat bars), the hook and eye that chain one barricade to
#                   the next; the upright bars under the middle rail and the printed sheet over it as the code kind (the
#                   sheet's picture from its atlas, blender_bake.mjs PRINTS).
# Two halves from one description, as the bin and booth (tools/assets/booths_blender.py):
#   low   the game mesh: <kind>_LOD0..2 under <kind>, the collision body and shape, the front marker, the paint in the
#         vertex colours (raw sRGB; white takes the slot's library tone in the bake)
#   high  the detailed source of the maps (bake_recipes/<kind>.py): the bollard's pipe with its weld seam, the bumper
#         dents and a torn tape edge, the rippled weld bead at the plate, nuts, washers and stud ends; the cone's
#         moulding seams, the sleeves' embossed diamond film standing proud, a tyre's crush dent and crease, the base's
#         round arrises; the barricade's tubes bent at the corners, weld beads at every joint, the sheet's pressed border
#         and soft dents, the bent bar, the castors' tyres, hubs, axle nuts and swivel plates, the hooks.
#   Every dent, seam and bead is placed by a fixed list or a period here (no procedural texture): relief under 5 mm.
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y). The street face (the code
# kinds' -Z) is Blender +Y.
# Sources searched 2026-12-11 (none used, so the three meshes and highs are built here from the code kinds' measured
# descriptions and the dated photos):
#   Poly Haven models (api.polyhaven.com/assets?t=models, 522 models, CC0; names, tags and categories with cone,
#     bollard, barri, post, road, traffic, fence, pole): concrete_road_barrier and concrete_road_barrier_02 (jersey
#     barriers), modular_chainlink_fence, fire_hydrant, street lamps and utility boxes; no traffic cone, no steel
#     bollard, no tube frame barricade.
#   ambientCG (api/v2 full_json, type 3DModel; q cone, bollard, barrier, barricade): one hit, Ground077 (a ground
#     material tagged cone); no street furniture.
#   Sketchfab (api/v3 search, downloadable): "traffic cone" 24 (CC-BY Western cones with a round or square flange:
#     "Worn Traffic Cone", "Traffic cone (Game ready)" and others; none the Delhi Traffic Police cone with two white
#     sleeves on a black square base, and a cone is a lathe, so it is built here), "bollard" 24 (CC-BY scans of London
#     cast iron and concrete bollards, ship bollards; Free Standard ones are not CC; none the galvanised pipe with bands
#     on a plate), "police barricade" 21 (Transformers cars and crowd barriers, and "Delhi Police Security Barricade 3D
#     Model" by Titavox, CC-BY, 14,300 faces, 2026-08-01: the Delhi barricade with a mesh top and wheels in flat paint;
#     not used: a download needs a Sketchfab login this lane does not hold, and its frame and sheet are the shapes built
#     here; its mesh top is a refine row), "india traffic cone" 6 (stylised packs).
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
    "road_bollard": ["metal_galvanised", "kit_paint"],
    "traffic_cone": ["plastic_moulded"],
    "plot_barricade": ["metal_painted", "print_sign"],
}
# the code models' collision centre and front markers, in Blender space
COLLISION = {"road_bollard": (0.0, 0.0, 0.45), "traffic_cone": (0.0, 0.0, 0.38), "plot_barricade": (0.0, 0.0, 0.55)}
FRONT = {"road_bollard": (0.0, 0.18, 0.45), "traffic_cone": (0.0, 0.24, 0.378), "plot_barricade": (0.0, 0.4, 0.55)}


class Mesh(PB.Mesh):
    def __init__(self, Matrix, Vector, slots):
        self.slots = slots
        super().__init__(Matrix, Vector)

    def use(self, slot, colour=WHITE):
        self.mat = self.slots.index(slot)
        self.col = PB.hex_srgb(colour)


def resample(prof, step):
    """(r, z) points every `step` metres along a profile, its corners kept."""
    out = [prof[0]]
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        if math.hypot(r1 - r0, z1 - z0) < 1e-9:
            continue
        n = max(1, int(math.ceil(math.hypot(r1 - r0, z1 - z0) / step)))
        for k in range(1, n + 1):
            t = k / n
            out.append((r0 + (r1 - r0) * t, z0 + (z1 - z0) * t))
    return out


def lathe_high(m, prof, seg, disp=None, phase=0.0):
    """A dense turned part: each (r, z) of the profile a ring of `seg` points pushed along the profile's outward normal
    by disp(theta, z, r) metres (a radius of 0 closes the end at one point). Faces out when the profile runs up the
    outside, as LB.Mesh.lathe."""
    rows = len(prof)
    rings = []
    for k, (r, z) in enumerate(prof):
        a = prof[max(0, k - 1)]
        b = prof[min(rows - 1, k + 1)]
        tr, tz = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(tr, tz) or 1.0
        nr, nz = tz / ln, -tr / ln
        if r <= 1e-6:
            rings.append([m._v((0.0, 0.0, z))])
            continue
        ring = []
        for j in range(seg):
            t = phase + 2 * math.pi * j / seg
            d = disp(t, z, r) if disp else 0.0
            rr = r + nr * d
            ring.append(m._v((rr * math.cos(t), rr * math.sin(t), z + nz * d)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        if len(a) == 1:
            for j in range(seg):
                m.faces.append([a[0], b[(j + 1) % seg], b[j]])
                m.mats.append(m.mat)
        elif len(b) == 1:
            for j in range(seg):
                m.faces.append([a[j], a[(j + 1) % seg], b[0]])
                m.mats.append(m.mat)
        else:
            m.bridge(a, b)


def bowl(t, z, r, dents):
    """The depth (negative, metres) of smooth dents at (angle, z) on a round part of radius r: dents [(angle, z, size,
    depth)], each a soft bowl a little wider than tall."""
    h = 0.0
    for a0, z0, s, dp in dents:
        da = math.atan2(math.sin(t - a0), math.cos(t - a0)) * r
        q = (da * da + ((z - z0) * 1.3) ** 2) / (s * s)
        if q < 9.0:
            h = min(h, -dp * math.exp(-q * 2.0))
    return h


def fin(t, a0, r, width, height):
    """A thin raised line along a round part at angle a0 (a moulding seam, an ERW weld): its height at angle t."""
    da = math.atan2(math.sin(t - a0), math.cos(t - a0)) * r
    return height * math.exp(-(da / width) ** 2)


def smoothstep(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def _join(bpy, parts, name):
    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = name
    return ob


# ------------------------------------------------------------------------------------------------ road bollard

R = 0.075
PLATE = 0.13
PLATE_T = 0.012
BOLT_AT = 0.095
BANDS = [(0.62, 0.69), (0.74, 0.8)]
CAP_Z = 0.86
TOP_Z = 0.9
BAND = "#e9e6dc"
# (P2-835) bumper and kick dents in the pipe [angle, z, size, depth]: the road side (+y is angle pi/2) knocked at bumper
# height, one at a scooter's footrest, and a cart wheel's at the shin
BOLLARD_DENTS = [(1.35, 0.42, 0.045, 0.0028), (2.1, 0.3, 0.035, 0.002), (0.6, 0.55, 0.03, 0.0015), (-2.5, 0.22, 0.04, 0.0018)]
# the ERW pipe's weld seam on the back, the tape's torn lower edge on the first band (angles a0..a1, up to z)
SEAM_A = -1.9
TORN = (0.9, 1.7, 0.645)


def _shaft_profile(z0):
    return [(R, z0), (R, CAP_Z)] + [(R * math.cos(0.5 * math.pi * k / 8), CAP_Z + (TOP_Z - CAP_Z) * math.sin(0.5 * math.pi * k / 8)) for k in range(1, 9)]


def bollard_low(m, lod):
    n = [16, 8, 6][lod]
    if lod < 2:
        m.use("metal_galvanised")
        m.box((-PLATE, -PLATE, 0.0), (PLATE, PLATE, PLATE_T), skip=("-z",))
    if lod == 0:
        for sx in (-1.0, 1.0):
            for sy in (-1.0, 1.0):
                m.push(m.M.Translation(m.V((sx * BOLT_AT, sy * BOLT_AT, 0.0))))
                m.prism(6, 0.013, 0.013, PLATE_T, PLATE_T + 0.014, top=True)
                m.pop()
        # the weld fillet where the pipe meets the plate
        m.lathe([(R + 0.012, PLATE_T), (R, 0.03)], n)
    z0 = 0.03 if lod == 0 else (PLATE_T if lod == 1 else 0.0)
    cuts = [z0, BANDS[0][0], BANDS[0][1], BANDS[1][0], BANDS[1][1], CAP_Z] if lod < 2 else [z0, BANDS[0][0], BANDS[1][1]]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        m.use("kit_paint", BAND) if i % 2 else m.use("metal_galvanised")
        m.lathe([(R, a), (R, b)], n)
    m.use("metal_galvanised")
    rows = [3, 2, 1][lod]
    # (LOD2: the dome from the top band, inside the 40 triangle budget)
    cap = [(R, cuts[-1])] + [(R * math.cos(0.5 * math.pi * k / rows), CAP_Z + (TOP_Z - CAP_Z) * math.sin(0.5 * math.pi * k / rows)) for k in range(1, rows + 1)]
    m.lathe(cap, n)


def bollard_high(bpy, Matrix, Vector):
    slots = SLOTS["road_bollard"]
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector, slots)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    def pipe_disp(t, z, r):
        if r < R * 0.5:
            return 0.0
        d = bowl(t, z, R, BOLLARD_DENTS)
        d += fin(t, SEAM_A, R, 0.0012, 0.0005) * (z < CAP_Z)
        for k, (b0, b1) in enumerate(BANDS):
            on = smoothstep(b0 - 0.0005, b0 + 0.0005, z) * (1.0 - smoothstep(b1 - 0.0005, b1 + 0.0005, z))
            if k == 0:
                a = math.atan2(math.sin(t - 0.5 * (TORN[0] + TORN[1])), math.cos(t - 0.5 * (TORN[0] + TORN[1])))
                torn = (abs(a) < 0.5 * (TORN[1] - TORN[0])) * (z < TORN[2] - 0.006 * math.cos(a * 9.0))
                on *= 1.0 - torn
            d += 0.0006 * on
        return d

    def pipe(m):
        m.use("metal_galvanised")
        lathe_high(m, resample(_shaft_profile(0.026), 0.003), 160, pipe_disp)
    part("pipe", 0.0, pipe)

    def bead(m):
        # the fillet weld round the pipe's foot: a bead of ripples about 5 mm apart, rising from the plate to the pipe
        m.use("metal_galvanised")
        prof = [(R + 0.011, PLATE_T - 0.0005), (R + 0.009, PLATE_T + 0.004), (R + 0.005, PLATE_T + 0.01), (R + 0.0015, 0.029), (R - 0.001, 0.031)]
        ripples = int(round(2 * math.pi * (R + 0.006) / 0.005))
        lathe_high(m, resample(prof, 0.0015), ripples * 6, lambda t, z, r: 0.0007 * (0.5 + 0.5 * math.cos(ripples * t)) * math.sin(math.pi * min(1.0, max(0.0, (z - PLATE_T) / 0.019))))
    part("bead", 0.0, bead)

    def plate(m):
        m.use("metal_galvanised")
        m.box((-PLATE, -PLATE, 0.0), (PLATE, PLATE, PLATE_T))
    part("plate", 0.003, plate, segments=3)

    def bolts(m):
        m.use("metal_galvanised")
        for sx in (-1.0, 1.0):
            for sy in (-1.0, 1.0):
                m.push(Matrix.Translation(Vector((sx * BOLT_AT, sy * BOLT_AT, PLATE_T))))
                m.prism(24, 0.017, 0.017, 0.0, 0.003, top=True, bottom=True)
                m.prism(6, 0.0115, 0.0115, 0.003, 0.0125, top=True, bottom=True, phase=0.3 * sx + 0.2 * sy)
                m.prism(12, 0.0065, 0.0062, 0.0125, 0.019, top=True, bottom=True)
                m.pop()
    part("bolts", 0.0008, bolts, segments=2)

    return _join(bpy, parts, "road_bollard_high")


# ------------------------------------------------------------------------------------------------ traffic cone

H = 0.75
CONE_BASE = 0.19
CONE_BASE_T = 0.03
ORANGE = "#e2531f"
SLEEVE = "#e3e1da"
CONE_BLACK = "#2e2c2a"
HOLE = "#3a2a22"
SLEEVES = [(0.36, 0.5), (0.56, 0.62)]
# (P2-835) a tyre ran it over once: a crush dent low on the east side and a crease across the wide sleeve, and a kick
# dent on the road side [angle, z, size, depth]
CONE_DENTS = [(0.2, 0.24, 0.05, 0.004), (0.35, 0.44, 0.035, 0.0025), (1.75, 0.16, 0.04, 0.002)]
CREASE = (0.1, 0.8, 0.31, 0.0015)


def cone_r(z):
    return 0.158 + (0.034 - 0.158) * (z - 0.05) / (H - 0.05)


def square_plan(half, c, z, k=4):
    """A square of half side `half` with round corners of radius c at height z, anticlockwise from above."""
    pts = []
    for q, (cx, cy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        ox, oy = cx * (half - c), cy * (half - c)
        for j in range(k + 1):
            a = 0.5 * math.pi * (q + j / k)
            pts.append((ox + c * math.cos(a), oy + c * math.sin(a), z))
    return pts


def cone_low(m, lod):
    n = [16, 10, 5][lod]
    m.use("plastic_moulded", CONE_BLACK)
    if lod < 2:
        k = 2 if lod == 0 else 1
        a = [m._v(p) for p in square_plan(CONE_BASE, 0.04, 0.0, k)]
        b = [m._v(p) for p in square_plan(CONE_BASE, 0.04, CONE_BASE_T, k)]
        m.bridge(a, b)
        m.cap(b, True)
        m.lathe([(0.165, CONE_BASE_T), (0.158, 0.05)], n)
    else:
        m.box((-CONE_BASE, -CONE_BASE, 0.0), (CONE_BASE, CONE_BASE, CONE_BASE_T), skip=("-z",))
    bands = [(0.05, SLEEVES[0][0], ORANGE), (SLEEVES[0][0], SLEEVES[0][1], SLEEVE), (SLEEVES[0][1], SLEEVES[1][0], ORANGE),
             (SLEEVES[1][0], SLEEVES[1][1], SLEEVE), (SLEEVES[1][1], H, ORANGE)] if lod < 2 else [(0.05 if lod < 2 else CONE_BASE_T, H, ORANGE)]
    for z0, z1, col in bands:
        m.use("plastic_moulded", col)
        m.lathe([(cone_r(z0), z0), (cone_r(z1), z1)], n)
    m.use("plastic_moulded", ORANGE)
    if lod == 0:
        m.lathe([(0.034, H), (0.03, H + 0.006), (0.022, H + 0.004), (0.02, H - 0.03)], n)
        m.use("plastic_moulded", HOLE)
        m.lathe([(0.02, H - 0.03), (0.0, H - 0.03)], n)
    else:
        m.lathe([(0.034, H), (0.0, H + 0.005)], n)


def cone_high(bpy, Matrix, Vector):
    slots = SLOTS["traffic_cone"]
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector, slots)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    def body_disp(t, z, r):
        if z < 0.045 or z > H - 0.001:
            return 0.0
        d = bowl(t, z, r, CONE_DENTS)
        a = math.atan2(math.sin(t - 0.5 * (CREASE[0] + CREASE[1])), math.cos(t - 0.5 * (CREASE[0] + CREASE[1])))
        if abs(a) < 0.5 * (CREASE[1] - CREASE[0]):
            d -= CREASE[3] * math.exp(-((z - CREASE[2] - 0.02 * a) / 0.004) ** 2) * math.cos(a / (CREASE[1] - CREASE[0]) * math.pi)
        # the two moulding seams, a ridge 0.3 mm high
        d += fin(t, 0.0, r, 0.001, 0.0003) + fin(t, math.pi, r, 0.001, 0.0003)
        for s0, s1 in SLEEVES:
            on = smoothstep(s0 - 0.0006, s0 + 0.0006, z) * (1.0 - smoothstep(s1 - 0.0006, s1 + 0.0006, z))
            if on > 0.0:
                # the retroreflective film: 0.7 mm proud, embossed with a diamond net of 12 mm cells (0.15 mm ridges)
                u = t * r / 0.012
                v = (z - s0) / 0.012
                net = max(abs(math.sin(math.pi * (u + v))), abs(math.sin(math.pi * (u - v)))) ** 12
                d += on * (0.0007 + 0.00015 * net)
        return d

    def body(m):
        m.use("plastic_moulded")
        prof = [(0.165, CONE_BASE_T - 0.002), (0.158, 0.05)] + [(cone_r(z), z) for z in (0.05, H)]
        prof += [(0.03, H + 0.006), (0.022, H + 0.004), (0.02, H - 0.03), (0.0, H - 0.03)]
        lathe_high(m, resample(prof, 0.0025), 256, body_disp)
    part("body", 0.0, body)

    def base(m):
        m.use("plastic_moulded")
        a = [m._v(p) for p in square_plan(CONE_BASE, 0.04, 0.0, 8)]
        b = [m._v(p) for p in square_plan(CONE_BASE, 0.04, CONE_BASE_T, 8)]
        m.bridge(a, b)
        m.cap(b, True)
        m.cap(a, False)
        # the raised moulded collar round the cone's foot
        m.lathe([(0.0, CONE_BASE_T), (0.175, CONE_BASE_T), (0.175, CONE_BASE_T + 0.006), (0.0, CONE_BASE_T + 0.006)], 64)
    part("base", 0.005, base, segments=3, angle=40.0)

    def grips(m):
        # the four finger notches moulded into the base's top at the corners
        m.use("plastic_moulded")
        for q in range(4):
            a = 0.25 * math.pi + 0.5 * math.pi * q
            m.push(Matrix.Translation(Vector((0.2 * math.cos(a), 0.2 * math.sin(a), CONE_BASE_T))) @ Matrix.Rotation(a, 4, "Z"))
            m.box((-0.012, -0.022, -0.002), (0.012, 0.022, 0.003))
            m.pop()
    part("grips", 0.002, grips, segments=2)

    return _join(bpy, parts, "traffic_cone_high")


# ------------------------------------------------------------------------------------------------ barricade

L = 0.98
TR = 0.02
YELLOW = "#d6a427"
# (P2-835) the printed sheet's own paint where no print lies (its ends): the panel picture's yellow #e0aa22 after the
# print's lift and gain (blender_bake.mjs PRINTS), so the print and the bare ends are one coat
PANEL = "#d0a032"
CASTOR = "#474643"
FOOT_Z = 0.12
FOOT_Y = 0.33
WHEEL_R = 0.045
WHEEL_W = 0.03
RAILS = [0.18, 0.6]
TOP = 1.08
BEND = 0.06
SHEET = (-L + TR, L - TR, 0.62, 1.06)
SHEET_T = 0.003
BARS = 12
BENT_BAR = 7
# (P2-835) the knocked bar: pushed out of line 3 cm at its middle toward the road face
BENT = 0.03


def bar_x(k):
    return -L + 0.08 + k * (2.0 * L - 0.16) / (BARS - 1)


def frame_path(steps=1):
    """The frame tube's centre line: up the west post, round the bent corner, along the top, down the east post."""
    pts = [(-L, 0.0, FOOT_Z)]
    for k in range(steps + 1):
        a = 0.5 * math.pi * k / steps
        pts.append((-L + BEND - BEND * math.cos(a), 0.0, TOP - BEND + BEND * math.sin(a)))
    for k in range(steps + 1):
        a = 0.5 * math.pi * k / steps
        pts.append((L - BEND + BEND * math.sin(a), 0.0, TOP - BEND + BEND * math.cos(a)))
    pts.append((L, 0.0, FOOT_Z))
    out = []
    for p in pts:
        if not out or math.dist(p, out[-1]) > 1e-6:
            out.append(p)
    return out


def split_run(a, b, n):
    return [tuple(a[k] + (b[k] - a[k]) * i / n for k in range(3)) for i in range(n + 1)]


def castor_points():
    return [(sx * L, sy * (FOOT_Y - 0.03)) for sx in (-1.0, 1.0) for sy in (-1.0, 1.0)]


def sheet_cells(m, y, normal_y, nu, nv):
    """One face of the printed sheet as nu by nv cells (so the unwrap packs it), facing normal_y."""
    x0, x1, z0, z1 = SHEET
    for i in range(nu):
        for j in range(nv):
            a0 = x0 + (x1 - x0) * i / nu
            a1 = x0 + (x1 - x0) * (i + 1) / nu
            b0 = z0 + (z1 - z0) * j / nv
            b1 = z0 + (z1 - z0) * (j + 1) / nv
            if normal_y > 0:
                m.face([(a1, y, b0), (a0, y, b0), (a0, y, b1), (a1, y, b1)])
            else:
                m.face([(a0, y, b0), (a1, y, b0), (a1, y, b1), (a0, y, b1)])


def sheet_edges(m, nu, nv):
    """The sheet's four edges cut at the same cells as its faces (a 6 mm sliver 1.9 m long alone spans half the atlas:
    cut, each piece hinges onto its cell and the unwrap packs it)."""
    x0, x1, z0, z1 = SHEET
    t = SHEET_T
    for i in range(nu):
        a0 = x0 + (x1 - x0) * i / nu
        a1 = x0 + (x1 - x0) * (i + 1) / nu
        m.face([(a0, -t, z1), (a1, -t, z1), (a1, t, z1), (a0, t, z1)])
        m.face([(a0, t, z0), (a1, t, z0), (a1, -t, z0), (a0, -t, z0)])
    for j in range(nv):
        b0 = z0 + (z1 - z0) * j / nv
        b1 = z0 + (z1 - z0) * (j + 1) / nv
        m.face([(x1, -t, b0), (x1, t, b0), (x1, t, b1), (x1, -t, b1)])
        m.face([(x0, t, b0), (x0, -t, b0), (x0, -t, b1), (x0, t, b1)])


def barricade_low(m, lod):
    # (LOD2 keeps 6 sides and cut runs: a 2 m, 4 sided tube unwraps into faces stretched across the atlas, P2-837)
    sides = [8, 6, 6][lod]
    m.use("metal_painted", YELLOW)
    path = frame_path(2 if lod == 0 else 1)
    # cut the long posts and the top so the unwrap packs them (blender_bake.mjs ISLAND_MAX_M)
    full = []
    for a, b in zip(path, path[1:]):
        cuts = max(1, int(math.ceil(math.dist(a, b) / (0.5 if lod < 2 else 1.0))))
        seg = split_run(a, b, cuts)
        full.extend(seg if not full else seg[1:])
    m.tube(full, TR, sides)
    rails = RAILS if lod < 2 else [RAILS[1]]
    for z in rails:
        m.tube(split_run((-L, 0.0, z), (L, 0.0, z), 4 if lod < 2 else 2), TR * 0.9, sides)
    for sx in (-1.0, 1.0):
        if lod < 2:
            i0 = len(m.verts)
            m.tube(split_run((sx * L, -FOOT_Y, FOOT_Z), (sx * L, FOOT_Y, FOOT_Z), 2), TR, sides, end_cap=True)
            # a tube's rings turn anticlockwise about its direction: its open start ring closes reversed (facing -y)
            m.cap(list(range(i0, i0 + sides)), False)
        else:
            m.box((sx * L - TR, -FOOT_Y, 0.0), (sx * L + TR, FOOT_Y, FOOT_Z + TR), skip=("-z",))
    if lod < 2:
        wn = 12 if lod == 0 else 8
        for x, y in castor_points():
            m.use("metal_painted", CASTOR)
            # the fork: two cheeks either side of the wheel under a swivel plate on the foot
            m.box((x - 0.03, y - 0.03, FOOT_Z - TR - 0.006), (x + 0.03, y + 0.03, FOOT_Z - TR), skip=("+z",))
            if lod == 0:
                for s in (-1.0, 1.0):
                    m.box((x + s * (WHEEL_W * 0.5 + 0.002), y - 0.012, WHEEL_R - 0.012), (x + s * (WHEEL_W * 0.5 + 0.006), y + 0.012, FOOT_Z - TR - 0.006),
                          skip=("+z",))
            m.push(m.M.Translation(m.V((x - WHEEL_W * 0.5, y, WHEEL_R))) @ m.M.Rotation(math.pi / 2, 4, "Y"))
            m.prism(wn, WHEEL_R, WHEEL_R, 0.0, WHEEL_W, top=True, bottom=True)
            m.pop()
    m.use("metal_painted", YELLOW)
    if lod < 2:
        for k in range(BARS):
            x = bar_x(k)
            if k == BENT_BAR and lod == 0:
                m.tube([(x, 0.0, 0.198), (x + 0.012, BENT * 0.6, 0.3), (x + 0.02, BENT, 0.39), (x + 0.01, BENT * 0.6, 0.48), (x, 0.0, 0.582)], 0.0125, 6)
            else:
                m.box((x - 0.0125, -0.0125, RAILS[0] + 0.015), (x + 0.0125, 0.0125, RAILS[1] - 0.015), skip=("-z", "+z"))
    # the printed sheet: a closed slab, its two broad faces the print, its edges the paint
    x0, x1, z0, z1 = SHEET
    m.use("print_sign", PANEL)
    nu, nv = ((6, 2) if lod == 0 else (3, 1)) if lod < 2 else (1, 1)
    sheet_cells(m, SHEET_T, 1.0, nu, nv)
    sheet_cells(m, -SHEET_T, -1.0, nu, nv)
    m.use("metal_painted", YELLOW)
    sheet_edges(m, nu, nv)
    if lod == 0:
        # the chain hooks on the east posts and the eyes on the west ones
        for z in (0.35, 0.9):
            m.tube([(L + TR - 0.004, 0.0, z), (L + 0.045, 0.0, z), (L + 0.06, 0.0, z + 0.015), (L + 0.05, 0.0, z + 0.035)], 0.006, 6)
            m.tube([(-L - TR + 0.004, -0.012, z), (-L - 0.04, -0.012, z), (-L - 0.05, 0.0, z), (-L - 0.04, 0.012, z), (-L - TR + 0.004, 0.012, z)], 0.006, 6)


def _bead_ring(m, centre, axis_rot, r, length, ripple=0.0006, pitch=0.004, seg=48):
    """A weld bead: a short fat ring round a tube end where it meets another, rippled every `pitch` metres round it."""
    m.push(centre @ axis_rot)
    n = int(round(2 * math.pi * r / pitch))
    seg = n * 4
    prof = [(r - 0.001, -length * 0.5), (r + 0.0025, -length * 0.25), (r + 0.003, 0.0), (r + 0.0025, length * 0.25), (r - 0.001, length * 0.5)]
    lathe_high(m, resample(prof, 0.001), seg, lambda t, z, rr: ripple * (0.5 + 0.5 * math.cos(n * t + z * 600.0)))
    m.pop()


def barricade_high(bpy, Matrix, Vector):
    slots = SLOTS["plot_barricade"]
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector, slots)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    def frame(m):
        m.use("metal_painted")
        path = frame_path(10)
        full = []
        for a, b in zip(path, path[1:]):
            seg = split_run(a, b, max(1, int(math.ceil(math.dist(a, b) / 0.02))))
            full.extend(seg if not full else seg[1:])
        m.tube(full, TR, 32)
        for z in RAILS:
            m.tube(split_run((-L, 0.0, z), (L, 0.0, z), 60), TR * 0.9, 32)
        for sx in (-1.0, 1.0):
            m.tube(split_run((sx * L, -FOOT_Y, FOOT_Z), (sx * L, FOOT_Y, FOOT_Z), 20), TR, 32, end_cap=True)
    part("frame", 0.0, frame)

    def plugs(m):
        # the black plastic plugs in the feet's open ends (painted over with the frame)
        m.use("metal_painted")
        for sx in (-1.0, 1.0):
            for sy in (-1.0, 1.0):
                m.push(Matrix.Translation(Vector((sx * L, sy * FOOT_Y, FOOT_Z))) @ Matrix.Rotation(-sy * math.pi / 2, 4, "X"))
                m.lathe([(TR + 0.001, -0.002), (TR + 0.002, 0.004), (TR, 0.008), (0.0, 0.009)], 24)
                m.pop()
    part("plugs", 0.0, plugs)

    def welds(m):
        m.use("metal_painted")
        ry = Matrix.Rotation(math.pi / 2, 4, "Y")
        rx = Matrix.Rotation(math.pi / 2, 4, "X")
        for z in RAILS:
            for sx in (-1.0, 1.0):
                _bead_ring(m, Matrix.Translation(Vector((sx * (L - TR), 0.0, z))), ry, TR * 0.9, 0.008)
        for sx in (-1.0, 1.0):
            _bead_ring(m, Matrix.Translation(Vector((sx * L, 0.0, FOOT_Z + TR))), Matrix.Identity(4), TR, 0.008)
            _bead_ring(m, Matrix.Translation(Vector((sx * L, 0.0, FOOT_Z))), rx, TR, 0.044)
        for k in range(BARS):
            x = bar_x(k)
            for z in (RAILS[0] + TR * 0.9, RAILS[1] - TR * 0.9):
                m.box((x - 0.016, -0.016, z - 0.003), (x + 0.016, 0.016, z + 0.003))
    part("welds", 0.0015, welds, segments=2)

    def bars(m):
        m.use("metal_painted")
        for k in range(BARS):
            x = bar_x(k)
            if k == BENT_BAR:
                pts = []
                for i in range(25):
                    s = i / 24
                    pts.append((x + 0.02 * math.sin(math.pi * s), BENT * math.sin(math.pi * s) ** 1.5, RAILS[0] + 0.015 + (RAILS[1] - RAILS[0] - 0.03) * s))
                m.tube(pts, 0.0125, 16)
            else:
                m.box((x - 0.0125, -0.0125, RAILS[0] + 0.015), (x + 0.0125, 0.0125, RAILS[1] - 0.015))
    part("bars", 0.002, bars, segments=2)

    def sheet(m):
        # the pressed sheet: a 2 cm border raised 1.5 mm round each face, two soft dents where it was kicked and loaded
        m.use("print_sign")
        x0, x1, z0, z1 = SHEET
        nu, nv = 192, 44
        dents = [(-0.45, 0.78, 0.09, 0.003), (0.55, 0.9, 0.12, 0.0025), (0.1, 0.7, 0.06, 0.002)]

        def height(x, z, side):
            e = min(x - x0, x1 - x, z - z0, z1 - z)
            h = 0.0015 * (1.0 - smoothstep(0.018, 0.024, e))
            for dx, dz, s, dp in dents:
                q = ((x - dx) ** 2 + (z - dz) ** 2) / (s * s)
                if q < 9.0:
                    h -= side * dp * math.exp(-q * 2.0)
            return h

        for side in (1.0, -1.0):
            grid = []
            for j in range(nv + 1):
                z = z0 + (z1 - z0) * j / nv
                row = []
                for i in range(nu + 1):
                    x = x0 + (x1 - x0) * i / nu
                    row.append(m._v((x, side * (SHEET_T + height(x, z, side)), z)))
                grid.append(row)
            for j in range(nv):
                for i in range(nu):
                    q = [grid[j][i + 1], grid[j][i], grid[j + 1][i], grid[j + 1][i + 1]] if side > 0 else [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
                    m.faces.append(q)
                    m.mats.append(m.mat)
        m.use("metal_painted")
        m.box((x0, -SHEET_T, z0), (x1, SHEET_T, z1), skip=("-y", "+y"))
    part("sheet", 0.0, sheet)

    def castors(m):
        m.use("metal_painted")
        for x, y in castor_points():
            m.box((x - 0.03, y - 0.03, FOOT_Z - TR - 0.006), (x + 0.03, y + 0.03, FOOT_Z - TR))
            for s in (-1.0, 1.0):
                m.box((x + s * (WHEEL_W * 0.5 + 0.002), y - 0.014, WHEEL_R - 0.014), (x + s * (WHEEL_W * 0.5 + 0.006), y + 0.014, FOOT_Z - TR - 0.006))
            # the swivel's bolts and the kingpin nut
            for bx in (-1.0, 1.0):
                for by in (-1.0, 1.0):
                    m.push(Matrix.Translation(Vector((x + bx * 0.021, y + by * 0.021, FOOT_Z - TR))))
                    m.prism(6, 0.005, 0.005, -0.0005, 0.004, top=True)
                    m.pop()
    part("castors", 0.0015, castors, segments=2)

    def wheels(m):
        m.use("metal_painted")
        for x, y in castor_points():
            m.push(Matrix.Translation(Vector((x, y, WHEEL_R))) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
            w = WHEEL_W * 0.5
            # the tyre (rounded tread, a worn flat), the hub's dish and the axle boss
            m.lathe([(0.0, -w - 0.007), (0.007, -w - 0.007), (0.009, -w - 0.003), (0.018, -w), (0.04, -w), (0.046, -w + 0.003),
                     (WHEEL_R - 0.002, -w + 0.004), (WHEEL_R, -w + 0.009), (WHEEL_R, w - 0.009), (WHEEL_R - 0.002, w - 0.004),
                     (0.046, w - 0.003), (0.04, w), (0.018, w), (0.009, w + 0.003), (0.007, w + 0.007), (0.0, w + 0.007)], 48)
            m.pop()
            for s in (-1.0, 1.0):
                m.push(Matrix.Translation(Vector((x + s * (w + 0.006), y, WHEEL_R))) @ Matrix.Rotation(s * math.pi / 2, 4, "Y"))
                m.prism(6, 0.0075, 0.0075, 0.0, 0.006, top=True, phase=0.4)
                m.pop()
    part("wheels", 0.0, wheels)

    def hooks(m):
        m.use("metal_painted")
        for z in (0.35, 0.9):
            pts = [(L + TR - 0.004, 0.0, z), (L + 0.045, 0.0, z)] + [(L + 0.05 + 0.012 * math.sin(math.pi * k / 8), 0.0, z + 0.015 - 0.015 * math.cos(math.pi * k / 8)) for k in range(1, 9)]
            m.tube(pts, 0.006, 12, end_cap=True)
            ring = [(-L - 0.045 + 0.02 * math.cos(math.pi * k / 10 - math.pi / 2), 0.02 * math.sin(math.pi * k / 10 - math.pi / 2), z) for k in range(-6, 17)]
            m.tube([(-L - TR + 0.004, -0.018, z)] + ring[3:-3] + [(-L - TR + 0.004, 0.018, z)], 0.006, 12)
    part("hooks", 0.0, hooks)

    return _join(bpy, parts, "plot_barricade_high")


# ------------------------------------------------------------------------------------------------------- shared

LOW = {"road_bollard": bollard_low, "traffic_cone": cone_low, "plot_barricade": barricade_low}
HIGH = {"road_bollard": bollard_high, "traffic_cone": cone_high, "plot_barricade": barricade_high}


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind not in LOW:
        raise ValueError("barriers_blender builds %s, not %s" % (", ".join(LOW), kind))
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
    for lod in range(3):
        m = Mesh(Matrix, Vector, slots)
        LOW[kind](m, lod)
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
    shape.location = COLLISION[kind]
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
        raise ValueError("barriers_blender builds %s, not %s" % (", ".join(HIGH), kind))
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
