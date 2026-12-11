# The kerb guard railing and the median garden's mesh fence built in Blender (P2-867, harness/design/BLENDER_TASKS.md
# B8; node wrapper tools/assets/railings_model.mjs). The code kinds they stand beside:
#   wall_railing     game/world/props/kinds/wall_railing.gd: a plinth wall railing of compounds (P2-155). The road set's
#                    railing row (harness/data/road_set.json `railing`, P2-957) is the steel pedestrian guard rail along
#                    the kerb of main roads near junctions and bus stops; the code kind only stands in for its form, and
#                    the plinth railing of compounds belongs to the K5 wall kit. So the Blender kind is the kerb guard
#                    rail (decisions 2026-12-11, P2-867), from the dated photos: Commons "Bus Shelter - National Stadium -
#                    Mathura Road" (2014-05-13, the kerb rail by a DTC shelter: round tube posts, a round top rail, a
#                    second rail under it, round bars down to a bottom rail; shape only, an old photo) and "Stainless
#                    steel railings at the Pink Line's Welcome metro station" (2024-07-24: the same SS 304 pipe railing
#                    of Delhi's public works today, its brushed steel gone dull with dust, tea brown at the welds). One
#                    2.4 m bay (the code kind's BAY_M, the library spec's bay): a 50.8 mm post at the bay's start on a
#                    base cover cup with a domed cap, a 42 mm top rail, 38 mm second and bottom rails, 19 bars of 16 mm
#                    every 12 cm.
#   cc_median_fence  game/world/props/kinds/cc_median_fence.gd (owner photos 03 and 06 of Chandni Chowk, 2026-11-14 and
#                    18; Commons "Signage - Bhairon Marg", 2014-05-06, a divided road's median): one 1.5 m bay of the
#                    green mesh fence: a thin green pipe post at the bay's start (1.0 m, flared foot in the bed's soil,
#                    a welded cap), the mesh 0.9 m tall sagging 2 cm at mid bay and bellied out where the plants push
#                    it, a tension wire along its top and foot, binding wire ties at the post. The mesh itself is the
#                    library's cut-out fence (plot_fence, kind 3: real holes, light through): it keeps its own shader
#                    in the game (blender_bake.mjs KEEP_SLOTS), so its quads carry the code kind's UV in metres.
# Two halves from one description, as the barricade (tools/assets/barriers_blender.py):
#   low   the game mesh: <kind>_LOD0..2 under <kind>, the collision body and shape, the front marker, the paint in the
#         vertex colours (raw sRGB)
#   high  the detailed source of the maps (bake_recipes/<kind>.py): the railing's tubes with their ERW seams, weld beads
#         at every joint, shallow knocks in the top rail, the base cups and domes; the fence post's seam, welded cap,
#         dents, the tension wires as two twisted strands wound round the post, the binding wire ties.
#   Every dent, seam, bead and twist is placed by a fixed list or a period here (no procedural texture): relief under
#   5 mm.
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y). The street face (the code
# kinds' -Z) is Blender +Y.
# Sources searched 2026-12-11 (none used, so both meshes and highs are built here from the code kinds and the photos):
#   Poly Haven models (api.polyhaven.com/assets?t=models, 522 models, CC0; names, tags and categories with rail, fence,
#     barrier, guard, mesh, chain, net, grill): modular_chainlink_fence (a Western galvanised chain link panel on a top
#     rail) and the concrete jersey barriers; no pipe railing, no garden mesh on pipe posts.
#   ambientCG (api/v2 full_json; q railing, fence, chain link, guard rail, mesh): no 3D model of either; the Fence001 to
#     Fence008 materials are CC0 chain link and wire mesh textures with opacity, not used: the game's net is drawn by the
#     library's cut-out fence shader already (an opacity scan would need an alpha path in the baked shader).
#   Sketchfab (api/v3 search, downloadable): "road railing" 19 ("Roadside Railing" by nathansp, CC-BY, 1,168 faces: a
#     Western W-beam style roadside rail, not the Delhi pipe railing), "stainless steel railing" 1 (a staircase),
#     "pedestrian guard rail" 1 (a scene), "india railing" 9 (none a railing), "chain link fence" 24 (CC-BY chain link
#     sets on galvanised posts with top rails: the US fence, not the green PVC net on pipe posts; the net stays the
#     library's cut-out), "garden mesh fence" 3 (one Free Standard panel, not CC). Every Sketchfab download needs a login
#     this lane does not hold.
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
BB = _load("barriers_blender")

SLOTS = {
    "wall_railing": ["metal_galvanised", "concrete_precast"],
    "cc_median_fence": ["metal_painted", "plot_fence"],
}
# the collision centre (glTF box from railings_model.mjs) and the front marker, in Blender space
COLLISION = {"wall_railing": (0.0, 0.0, 0.685), "cc_median_fence": (0.0, 0.0, 0.5)}
FRONT = {"wall_railing": (0.0, 0.1, 0.5), "cc_median_fence": (0.0, 0.1, 0.5)}

# ------------------------------------------------------------------------------------------------ kerb guard railing

BAY = 2.4
X0 = -BAY * 0.5
# (reader round 2, 2026-12-11) the photo add_05's rail stands on the kerb's raised concrete plinth, which is what
# makes it read at 10 m; the rail's posts, rails and bars sit on its top (PLINTH_H), and the steel is the photo's
# stout pipe: 60 mm posts, 50 mm top rail, 44 mm rails, 22 mm bars (the 16 mm bars broke into dashes at 10 m)
PLINTH_H = 0.35
PLINTH_W = 0.24
PLINTH_CUTS = 4
POST_R = 0.03
TOP_R = 0.025
RAIL_R = 0.022
BAR_R = 0.011
TOP_Z = 0.96
MID_Z = 0.8
BOT_Z = 0.15
POST_TOP = 1.0
CUP = [(0.046, 0.0), (0.045, 0.006), (0.038, 0.022), (POST_R + 0.002, 0.034), (POST_R, 0.036)]
BAR_STEP = 0.12
BARS = 19
# (P2-867) the steel's paint is the slot's tone (wall_railing.gd OPTS metal_galvanised: brushed SS 304 as the Welcome
# photo of 2024 shows it under an overcast sky, a light dull grey, a little warm)
STEEL = "#ffffff"
# shallow knocks in the top rail and the second rail (x, z of the rail, size, depth) where carts and bumpers met them
RAIL_DENTS = {TOP_Z: [(-0.55, 0.06, 0.0018), (0.7, 0.05, 0.0012)], MID_Z: [(0.25, 0.05, 0.0015)], BOT_Z: [(-0.2, 0.06, 0.002), (0.9, 0.05, 0.0016)]}


def bar_x(k):
    return X0 + BAR_STEP * (k + 1)


def rail_run(z, n):
    return BB.split_run((X0, 0.0, z), (X0 + BAY, 0.0, z), n)


def plinth_low(m):
    """The kerb's cast concrete plinth under the rail, in runs a quarter bay long (the unwrap packs them; ISLAND_MAX_M),
    its ends closed (the run's last bay shows no open box)."""
    m.use("concrete_precast")
    hw = PLINTH_W * 0.5
    for k in range(PLINTH_CUTS):
        xa = X0 + BAY * k / PLINTH_CUTS
        xb = X0 + BAY * (k + 1) / PLINTH_CUTS
        skip = ["-z"] + (["-x"] if k else []) + (["+x"] if k < PLINTH_CUTS - 1 else [])
        m.box((xa, -hw, 0.0), (xb, hw, PLINTH_H), skip=tuple(skip))


def railing_low(m, lod):
    plinth_low(m)
    m.use("metal_galvanised", STEEL)
    m.push(m.M.Translation(m.V((0.0, 0.0, PLINTH_H))))
    # the post at the bay's start (the next bay's post closes this one's rails)
    # (LOD1 and LOD2 keep 6 sides and cut runs: a 4 sided tube unwraps into faces that span the atlas, P2-835)
    ps = [8, 6, 6][lod]
    m.push(m.M.Translation(m.V((X0, 0.0, 0.0))))
    if lod == 0:
        m.lathe(CUP + [(POST_R, 0.5), (POST_R, POST_TOP)] + [(POST_R * math.cos(0.5 * math.pi * k / 2), POST_TOP + 0.02 * math.sin(0.5 * math.pi * k / 2)) for k in range(1, 3)], ps)
    else:
        m.lathe([(POST_R, 0.0), (POST_R, 0.5), (POST_R, POST_TOP), (0.0, POST_TOP + 0.02)], ps)
    m.pop()
    # the rails, into the posts at both ends (cut into runs so the unwrap packs them, blender_bake.mjs ISLAND_MAX_M)
    sides = [(8, 6), (6, 6), (6, 6)][lod]
    cuts = [4, 2, 2][lod]
    # (the far ends go into the next bay's post; capped, so the run's last bay shows no open tube)
    m.tube(rail_run(TOP_Z, cuts), TOP_R, sides[0], end_cap=lod == 0)
    for z in ((MID_Z, BOT_Z) if lod < 2 else ()):
        m.tube(rail_run(z, cuts), RAIL_R, sides[1], end_cap=lod == 0)
    if lod == 0:
        # the bars, welded on the rails' faces (their ends inside the rails)
        for k in range(BARS):
            m.push(m.M.Translation(m.V((bar_x(k), 0.0, 0.0))))
            m.prism(6, BAR_R, BAR_R, BOT_Z, MID_Z, top=False, bottom=False, phase=math.pi / 6)
            m.pop()
    elif lod == 1:
        # back to back strips 2 mm apart (the weld pass never joins them), a bar's width, seen from the road and the
        # footpath (25 to 70 m: a bar is about a pixel)
        w = BAR_R
        d = 0.001
        for k in range(BARS):
            x = bar_x(k)
            m.face([(x + w, d, BOT_Z), (x - w, d, BOT_Z), (x - w, d, MID_Z), (x + w, d, MID_Z)])
            m.face([(x - w, -d, BOT_Z), (x + w, -d, BOT_Z), (x + w, -d, MID_Z), (x - w, -d, MID_Z)])
    m.pop()


def _rail_disp(z0, r):
    dents = RAIL_DENTS.get(z0, [])

    def disp(t, z, rr):
        # here the lathe runs along x: `z` is the distance along the rail from X0, t the angle round it
        x = X0 + z
        h = 0.0
        for dx, s, dp in dents:
            # knocked from the road side and from above (angle 0 is +y, pi/2 is +z in the rail's frame)
            da = math.atan2(math.sin(t - 0.4), math.cos(t - 0.4)) * r
            q = ((x - dx) ** 2 + (da * 1.2) ** 2) / (s * s)
            if q < 9.0:
                h = min(h, -dp * math.exp(-q * 2.0))
        # the ERW seam on the underside
        h += BB.fin(t, -math.pi / 2, r, 0.0012, 0.0004)
        return h
    return disp


def railing_high(bpy, Matrix, Vector):
    slots = SLOTS["wall_railing"]
    parts = []

    def part(name, width, build, segments=3, angle=30.0, lift=PLINTH_H):
        m = BB.Mesh(Matrix, Vector, slots)
        m.push(Matrix.Translation(Vector((0.0, 0.0, lift))))
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    def plinth(m):
        # cast in one piece: its arrises rounded 12 mm (the bevel), ends closed
        m.use("concrete_precast")
        m.box((X0, -PLINTH_W * 0.5, 0.0), (X0 + BAY, PLINTH_W * 0.5, PLINTH_H), skip=("-z",))
    part("plinth", 0.012, plinth, lift=0.0)

    def post(m):
        m.use("metal_galvanised")
        m.push(Matrix.Translation(Vector((X0, 0.0, 0.0))))
        prof = CUP + [(POST_R, POST_TOP)] + [(POST_R * math.cos(0.5 * math.pi * k / 10), POST_TOP + 0.02 * math.sin(0.5 * math.pi * k / 10)) for k in range(1, 11)]
        # the base cup's pressed rim, the post's ERW seam and a scooter's knock at 0.45 m on the road side
        BB.lathe_high(m, BB.resample(prof, 0.003), 96, lambda t, z, r: (BB.fin(t, -2.2, r, 0.0012, 0.0004) * (0.036 < z < POST_TOP)
                                                                         + BB.bowl(t, z, POST_R, [(1.5, 0.45, 0.04, 0.0015)]) * (0.04 < z < POST_TOP - 0.02)))
        m.pop()
    part("post", 0.0, post)

    def rails(m):
        m.use("metal_galvanised")
        for z, r in ((TOP_Z, TOP_R), (MID_Z, RAIL_R), (BOT_Z, RAIL_R)):
            # a lathe turned to run along +x: its profile's z is the distance from X0
            m.push(Matrix.Translation(Vector((X0, 0.0, z))) @ Matrix.Rotation(math.pi / 2, 4, "Y") @ Matrix.Rotation(math.pi / 2, 4, "Z"))
            BB.lathe_high(m, BB.resample([(r, 0.0), (r, BAY)], 0.004), 48, _rail_disp(z, r))
            m.pop()
    part("rails", 0.0, rails)

    def bars(m):
        m.use("metal_galvanised")
        for k in range(BARS):
            m.push(Matrix.Translation(Vector((bar_x(k), 0.0, 0.0))))
            m.prism(24, BAR_R, BAR_R, BOT_Z, MID_Z, top=False, bottom=False)
            m.pop()
    part("bars", 0.0, bars)

    def welds(m):
        m.use("metal_galvanised")
        ry = Matrix.Rotation(math.pi / 2, 4, "Y")
        # each rail into the post at the bay's start and into the next bay's post at its end
        for z, r in ((TOP_Z, TOP_R), (MID_Z, RAIL_R), (BOT_Z, RAIL_R)):
            for x in (X0 + POST_R - 0.002, X0 + BAY - POST_R + 0.002):
                BB._bead_ring(m, Matrix.Translation(Vector((x, 0.0, z))), ry, r, 0.007)
        # each bar on the rails' faces
        for k in range(BARS):
            for z in (BOT_Z + RAIL_R - 0.001, MID_Z - RAIL_R + 0.001):
                BB._bead_ring(m, Matrix.Translation(Vector((bar_x(k), 0.0, z))), Matrix.Identity(4), BAR_R, 0.005)
        # the cup's fillet on the post
        BB._bead_ring(m, Matrix.Translation(Vector((X0, 0.0, 0.036))), Matrix.Identity(4), POST_R, 0.006)
    part("welds", 0.0, welds)

    return BB._join(bpy, parts, "wall_railing_high")


# ------------------------------------------------------------------------------------------------ median mesh fence

FBAY = 1.5
FX0 = -FBAY * 0.5
FPOST_R = 0.021
PANEL_H = 0.9
WIRE_Y = (0.04, PANEL_H + 0.04)
WIRE_R = 0.003
# (reader round 1, 2026-12-11) the owner photo CC 03's plastic coated teal green (sampled about #31805c through the
# leaves), not the code kind's dark #2f6b3c, which faded to a smudge at 10 m in shade and dusk
GREEN = "#1e8a5e"
# the cut-out mesh's own paint (the fence shader takes it from the vertex colour, as the code kind)
NET = GREEN
LIFT = 0.004
TIES = (0.12, 0.5, 0.86)
# (reader round 2, 2026-12-11) the photo's frame: a post every 0.75 m (the bay's start and its middle; the next bay's
# start closes it) and a foot rail on the ground from post to post, a 30 mm pipe, so the mesh stands on something
POSTS_X = (FX0, 0.0)
FOOT_R = 0.015
FOOT_CUTS = 3
# (P2-867) dents in the post where a hose cart and a scooter's footrest met it [angle, z, size, depth]
POST_DENTS = [(1.2, 0.32, 0.03, 0.0012), (2.6, 0.62, 0.025, 0.0009)]


def wire_points(y, n):
    """A tension wire's line from this bay's post to the next: sagging 2 cm and bellied 1.8 cm out at the top, 0.9 cm
    out at the foot (the code kind's numbers)."""
    pts = []
    for k in range(n + 1):
        u = k / n
        sag = math.sin(math.pi * u) * (0.02 if y > 0.5 else 0.0)
        pts.append((FX0 + u * FBAY, -math.sin(math.pi * u) * (0.018 if y > 0.5 else 0.009), y - sag))
    return pts


def net_cells(m, cols):
    """The mesh panel between the posts and the wires (a layer step clear of each), columns of quads facing the street
    (+y), its UV the code kind's in the game: u metres from the bay's post, v 0 at the foot to 1 over PANEL_H."""
    xa = FPOST_R + LIFT
    xb = FBAY - FPOST_R - LIFT
    ya = WIRE_Y[0] + WIRE_R + LIFT
    yt = PANEL_H + 0.04 - WIRE_R - LIFT
    for k in range(cols):
        quad = []
        for u, top in ((k / cols, False), ((k + 1) / cols, False), ((k + 1) / cols, True), (k / cols, True)):
            sag = math.sin(math.pi * u) * 0.02
            bulge = math.sin(math.pi * u) * 0.018
            x = xa + (xb - xa) * u
            z = (yt - sag) if top else ya
            quad.append((FX0 + x, -(bulge if top else bulge * 0.5), z))
        ids = m.face(quad)
        # (Blender's v runs up; the glTF export flips it to 1 - v, so the game's UV.y reads 0 at the foot, 1 at the top)
        m.uvs[len(m.faces) - 1] = [(p[0] - FX0, 1.0 - (p[2] - 0.04) / PANEL_H) for p in quad]
    return ids


def fence_low(m, lod):
    m.use("metal_painted", GREEN)
    ps = [8, 6, 4][lod]
    for px in POSTS_X:
        m.push(m.M.Translation(m.V((px, 0.0, 0.0))))
        if lod == 0:
            m.lathe([(0.024, 0.0), (FPOST_R, 0.03), (FPOST_R, 0.5), (FPOST_R, 0.985), (0.012, 1.0), (0.0, 1.004)], ps)
        else:
            m.lathe([(FPOST_R, 0.0), (FPOST_R, 1.0), (0.0, 1.0)], ps)
        m.pop()
    # the foot rail, from this bay's post into the next one's, cut into runs (the unwrap packs them)
    m.tube(BB.split_run((FX0, 0.0, FOOT_R), (FX0 + FBAY, 0.0, FOOT_R), FOOT_CUTS if lod < 2 else 1), FOOT_R, 6, end_cap=lod == 0)
    m.use("plot_fence", NET)
    net_cells(m, [6, 3, 1][lod])
    if lod == 0:
        m.use("metal_painted", GREEN)
        for y in WIRE_Y:
            m.tube(wire_points(y, 4), WIRE_R, 3)
        # the binding wire ties that hold the mesh's edge to the post, a twist sticking out on the road side
        for z in TIES:
            m.tube([(FX0 + FPOST_R + 0.002, 0.004, z), (FX0 + FPOST_R + 0.012, 0.012, z + 0.004), (FX0 + FPOST_R + 0.026, 0.016, z - 0.003)], 0.0025, 3)


def fence_high(bpy, Matrix, Vector):
    slots = SLOTS["cc_median_fence"]
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = BB.Mesh(Matrix, Vector, slots)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    def post(m):
        m.use("metal_painted")
        for i, px in enumerate(POSTS_X):
            m.push(Matrix.Translation(Vector((px, 0.0, 0.0))))
            prof = [(0.024, -0.002), (0.0235, 0.012), (FPOST_R, 0.03), (FPOST_R, 0.985), (0.0205, 0.988), (0.0, 0.988)]
            dents = POST_DENTS if i == 0 else [(a + 1.9, z * 0.8 + 0.1, sz, dp) for a, z, sz, dp in POST_DENTS]
            BB.lathe_high(m, BB.resample(prof, 0.003), 96, lambda t, z, r, d=dents: (BB.fin(t, -2.0, r, 0.001, 0.0003) * (0.03 < z < 0.98)
                                                                                    + BB.bowl(t, z, FPOST_R, d) * (0.035 < z < 0.97)))
            # the welded cap: a disc over the pipe's end with its bead
            m.lathe([(0.0, 0.988), (0.0225, 0.988), (0.0235, 0.992), (0.0215, 1.0), (0.012, 1.003), (0.0, 1.004)], 64)
            m.pop()
            BB._bead_ring(m, Matrix.Translation(Vector((px, 0.0, 0.988))), Matrix.Identity(4), FPOST_R, 0.005)
            # the foot rail welded to the post's side
            if i:
                BB._bead_ring(m, Matrix.Translation(Vector((px, 0.0, FOOT_R))), Matrix.Rotation(math.pi / 2, 4, "Y"), FOOT_R, 0.006)
    part("post", 0.0, post)

    def foot(m):
        # the foot rail: a 30 mm pipe on the ground from post to post, its ERW seam on top, a scuff flat where feet
        # and the gardener's barrow meet it
        m.use("metal_painted")
        m.push(Matrix.Translation(Vector((FX0, 0.0, FOOT_R))) @ Matrix.Rotation(math.pi / 2, 4, "Y") @ Matrix.Rotation(math.pi / 2, 4, "Z"))
        BB.lathe_high(m, BB.resample([(FOOT_R, 0.0), (FOOT_R, FBAY)], 0.004), 40,
                      lambda t, z, r: BB.fin(t, math.pi / 2, r, 0.001, 0.0003) - 0.0008 * BB.smoothstep(0.08, 0.0, abs(z - 1.05)) * (math.cos(t) > 0.3))
        m.pop()
    part("foot", 0.0, foot)

    def wires(m):
        # each tension wire two 1.6 mm strands twisted on a 25 mm pitch, wound twice round the post at its start
        m.use("metal_painted")
        for y in WIRE_Y:
            line = wire_points(y, 120)
            for s in (0.0, math.pi):
                pts = []
                for i, (x, yy, z) in enumerate(line):
                    a = s + 2 * math.pi * (x - FX0) / 0.025
                    pts.append((x, yy + 0.0016 * math.cos(a), z + 0.0016 * math.sin(a)))
                m.tube(pts, 0.0016, 8)
            coil = [(FX0 + (FPOST_R + 0.002) * math.cos(a), (FPOST_R + 0.002) * math.sin(a), y - 0.006 + 0.004 * a / (4 * math.pi))
                    for a in [i * 4 * math.pi / 64 for i in range(65)]]
            m.tube(coil, 0.0017, 8)
    part("wires", 0.0, wires)

    def ties(m):
        # binding wire: three turns round the post and the mesh's edge, the ends twisted into a short tail
        m.use("metal_painted")
        for z in TIES:
            turns = [(FX0 + (FPOST_R + 0.003) * math.cos(a) + 0.004 * (math.cos(a) > 0), (FPOST_R + 0.003) * math.sin(a), z + 0.003 * a / (2 * math.pi))
                     for a in [i * 6 * math.pi / 72 for i in range(73)]]
            m.tube(turns, 0.0012, 6)
            for s in (0.0, math.pi):
                tail = []
                for i in range(25):
                    u = i / 24
                    a = s + 2 * math.pi * u * 3
                    tail.append((FX0 + FPOST_R + 0.004 + 0.024 * u, 0.006 + 0.012 * u + 0.0012 * math.cos(a), z + 0.009 + 0.004 * u - 0.008 * u * u + 0.0012 * math.sin(a)))
                m.tube(tail, 0.0011, 6)
    part("ties", 0.0, ties)

    return BB._join(bpy, parts, "cc_median_fence_high")


# ------------------------------------------------------------------------------------------------------- shared

LOW = {"wall_railing": railing_low, "cc_median_fence": fence_low}
HIGH = {"wall_railing": railing_high, "cc_median_fence": fence_high}


class Mesh(BB.Mesh):
    """The barriers' mesh with corner UVs for the faces that ask for one (the fence net's metres)."""

    def __init__(self, Matrix, Vector, slots):
        self.uvs = {}
        super().__init__(Matrix, Vector, slots)


def to_object(bpy, m, name, mats):
    ob = PB.to_object(bpy, m, name, mats)
    if m.uvs:
        # (P2-867) a source UV: the fence net's metres (the faces with no UV of their own get 0: the bake unwraps them)
        me = ob.data
        layer = me.uv_layers.new(name="UVMap")
        for p in me.polygons:
            uv = m.uvs.get(p.index)
            for j, li in enumerate(p.loop_indices):
                layer.data[li].uv = uv[j] if uv else (0.0, 0.0)
    return ob


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind not in LOW:
        raise ValueError("railings_blender builds %s, not %s" % (", ".join(LOW), kind))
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
        raise ValueError("railings_blender builds %s, not %s" % (", ".join(HIGH), kind))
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
