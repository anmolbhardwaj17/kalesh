# Swaminarayan Akshardham, the main mandir (east bank; P2-558) as a far landmark stand-in of the frame stage
# (game/world/landmarks/frame_marks.gd): a near level akshardham_LOD0 (25,000 triangles or less) and a far level
# akshardham_far (2,000 or less). A place of worship: built whole and plain from its facts, no damage, no joke
# (respect rule, DELHI_WORLD.md 3).
#   blender -b --factory-startup -P tools/assets/blender_models/akshardham.py -- <out.glb>
# Source ladder (searched 2026-12-08): no CC0 or CC-BY model of the mandir downloadable without the owner's Sketchfab
# account; Poly Haven has none; so it is rebuilt here from cited facts:
#   height     43 m (en.wikipedia 'Swaminarayan Akshardham (Delhi)' rev 1376905617 infobox height_max; OSM
#              way/400921719 height=43; registry edit lm_0009)
#   size       "96-metre wide" and "109-metre long" (same page); OSM way/400921719 (the mandir's stepped cross plan,
#              73 by 64 m, its axes turned 30 degrees anticlockwise from east) is the body; the Gajendra Pith (the
#              plinth with "148 life-sized elephants") carries it out to the cited 109 by 96 m
#   domes      "234 carved pillars, nine domes" (same page); "Rajasthani pink sandstone and Italian Carrara marble"
# Read from the proportions of the dated photos, not cited: the plinth 3.5 m with its elephant band, the moulded base
# 3 m, the pillared walls 12.5 m, two stepped tiers over the core (the roof rises toward the middle), the central ribbed
# dome on them with the kalash finial to 43 m, four arm domes on their own tier to 33 m and four corner domes to 30 m.
# Blender space: +Z up, +X east, +Y north, origin at the middle of the plan at the plinth's foot.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
import frame_parts as fp  # noqa: E402

KIND = "akshardham"
HEIGHT = 43.0
TURN = math.radians(30.0)  # OSM way/400921719: the plan's axes
SINK = 1.0
PLINTH = 3.5
BASE = PLINTH + 3.0
WALL = BASE + 12.5
PARAPET = WALL + 1.4
# the OSM plan in its own axes (u along 30 degrees, v across), metres from its middle
PLAN = [(22.6, 9.5), (40.6, 9.6), (40.7, -9.9), (22.6, -10.0), (22.7, -17.5), (17.3, -17.5), (17.3, -21.9), (9.3, -21.9),
        (9.4, -32.0), (-10.8, -32.0), (-10.7, -22.0), (-19.1, -22.0), (-19.1, -17.6), (-23.2, -17.7), (-23.1, -10.2),
        (-32.0, -10.3), (-32.1, 9.3), (-23.3, 9.3), (-23.3, 17.3), (-19.2, 17.3), (-19.3, 23.0), (-11.0, 23.0),
        (-11.1, 31.4), (9.0, 31.5), (9.1, 23.1), (17.1, 23.2), (17.1, 17.5), (22.5, 17.6)]
# the Gajendra Pith out to the cited 109 by 96 m round the plan's extent (u -32.1..40.7, v -32.0..31.5)
PITH = (-50.2, 58.8, -48.2, 47.7)
STONE = common.hex_srgb("#c79a82")   # the pink sandstone in sun
CARVE = common.hex_srgb("#a77a64")   # the carved bands (elephants, cornices) in their own shade
SHADE = common.hex_srgb("#74503f")   # the reveals between the pillars
BACK = common.hex_srgb("#4f3529")    # the deep shade behind the pillars
MARBLE = common.hex_srgb("#d8d0c4")  # the steps and the plinth's coping
GOLD = common.hex_srgb("#a88a4e")    # the kalash finials


def plinth(b, near):
    u0, u1, v0, v1 = PITH
    ring = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    if not near:
        fp.prism(b, ring, -SINK, PLINTH, STONE, STONE)
        return
    fp.prism(b, ring, -SINK, 0.6, STONE)
    # the elephant band: a carved course a step back from the plinth face
    inset = [(u0 + 0.3, v0 + 0.3), (u1 - 0.3, v0 + 0.3), (u1 - 0.3, v1 - 0.3), (u0 + 0.3, v1 - 0.3)]
    fp.prism(b, inset, 0.6, 2.4, CARVE)
    fp.prism(b, ring, 2.4, PLINTH, MARBLE, STONE)
    # steps up the plinth on the long axis, both ends
    for sgn in (-1.0, 1.0):
        x0 = u1 if sgn > 0 else u0
        for k in range(5):
            h = PLINTH * (k + 1) / 5.0
            d = 7.0 * (1.0 - k / 5.0)
            xa, xb = (x0, x0 + d) if sgn > 0 else (x0 - d, x0)
            fp.box_rot(b, (xa + xb) / 2.0, 0.0, (xb - xa) / 2.0, 9.0, 0.0 if k == 0 else PLINTH * k / 5.0, h, 0.0, MARBLE)


def body(b, near):
    if not near:
        fp.prism(b, PLAN, PLINTH, PARAPET, STONE, STONE)
        return
    plan = fp.ccw(PLAN)
    # the moulded base: a carved course over a plain one
    fp.prism(b, plan, PLINTH, PLINTH + 1.4, STONE)
    grown = grow(plan, 0.35)
    fp.prism(b, grown, PLINTH + 1.4, BASE, CARVE, STONE)
    # the pillared walls: two tiers of carved openings between pillars on every face
    tier = (WALL - BASE) / 2.0
    n = len(plan)
    for i in range(n):
        p, q = plan[i], plan[(i + 1) % n]
        L = math.hypot(q[0] - p[0], q[1] - p[1])
        cnt = max(1, int(round(L / 4.2)))
        for t in range(2):
            fp.face_bays(b, p, q, BASE + t * tier, tier, cnt, STONE, SHADE, aw_share=0.66, ah_share=0.86, depth=1.1, back=BACK, k=3, point=0.22)
    # the cornice and the parapet
    fp.prism(b, grow(plan, 0.6), WALL, WALL + 0.5, CARVE, CARVE, bottom=True)
    fp.prism(b, plan, WALL + 0.5, PARAPET, STONE, STONE)


def grow(ring, d):
    """The ring pushed out by d along each corner's two edge normals (a ccw ring of right angles)."""
    r = fp.ccw(ring)
    n = len(r)
    out = []
    for i in range(n):
        a, p, c = r[i - 1], r[i], r[(i + 1) % n]
        e1 = (p[0] - a[0], p[1] - a[1])
        e2 = (c[0] - p[0], c[1] - p[1])
        l1, l2 = math.hypot(*e1), math.hypot(*e2)
        n1 = (e1[1] / l1, -e1[0] / l1)
        n2 = (e2[1] / l2, -e2[0] / l2)
        m = (n1[0] + n2[0], n1[1] + n2[1])
        k = 1.0 + n1[0] * n2[0] + n1[1] * n2[1]
        out.append((p[0] + d * m[0] / k, p[1] + d * m[1] / k))
    return out


def dome(b, cx, cy, r, z0, top, near, ribs):
    """A ribbed temple dome: a drum, stepped rings, the ribbed bell and the kalash finial up to `top`."""
    seg = 32 if near else 10
    drum = (top - z0) * 0.22
    fp.box_rot(b, cx, cy, r * 1.08, r * 1.08, z0, z0 + drum * 0.5, 0.0, CARVE)
    fp.lathe_at(b, cx, cy, [(r, z0 + drum * 0.5), (r, z0 + drum), (r * 1.06, z0 + drum), (r * 1.06, z0 + drum * 1.18)], seg, STONE)
    bell0 = z0 + drum * 1.18
    fin = (top - z0) * 0.16
    bell1 = top - fin
    h = bell1 - bell0
    prof = [(r * 1.0, bell0), (r * 0.98, bell0 + h * 0.25), (r * 0.86, bell0 + h * 0.5), (r * 0.62, bell0 + h * 0.75), (r * 0.3, bell0 + h * 0.93), (0.0, bell1)]
    fp.lathe_at(b, cx, cy, prof if near else [prof[0], prof[2], prof[4], prof[5]], seg, STONE, ribs=ribs if near else 0, rib=0.05)
    if near:  # the carved rings round the bell
        for f in (0.32, 0.62):
            z = bell0 + h * f
            rr = r * (0.97 if f < 0.5 else 0.8) + 0.25
            fp.lathe_at(b, cx, cy, [(rr - 0.3, z - 0.35), (rr, z - 0.2), (rr, z + 0.2), (rr - 0.3, z + 0.35)], seg, CARVE)
    fp.lathe_at(b, cx, cy, [(r * 0.2, bell1 - 0.3), (r * 0.24, bell1 + fin * 0.35), (r * 0.08, bell1 + fin * 0.6), (r * 0.12, bell1 + fin * 0.75), (0.0, top)], 8 if near else 4, GOLD)


def domes(b, near):
    ribs = 16
    # the roof steps up toward the middle: two tiers over the core, carved cornices between
    t1, t2 = PARAPET + 3.2, PARAPET + 6.0
    fp.box_rot(b, 0.0, 0.0, 15.0, 15.0, PARAPET, t1 - 0.5, 0.0, STONE)
    fp.box_rot(b, 0.0, 0.0, 15.6, 15.6, t1 - 0.5, t1, 0.0, CARVE)
    fp.box_rot(b, 0.0, 0.0, 11.5, 11.5, t1, t2 - 0.5, 0.0, STONE)
    fp.box_rot(b, 0.0, 0.0, 12.0, 12.0, t2 - 0.5, t2, 0.0, CARVE)
    dome(b, 0.0, 0.0, 8.6, t2, HEIGHT, near, ribs)
    for (u, v) in ((25.0, 0.0), (-24.0, 0.0), (0.0, 24.0), (0.0, -24.0)):
        fp.box_rot(b, u, v, 6.4, 6.4, PARAPET, PARAPET + 2.2, 0.0, STONE)
        dome(b, u, v, 5.0, PARAPET + 2.2, 33.0, near, 12)
    for (u, v) in ((14.0, 14.0), (14.0, -14.0), (-14.0, 14.0), (-14.0, -14.0)):
        dome(b, u, v, 4.2, PARAPET, 30.0, near, 12)


def build(near):
    b = common.Builder()
    plinth(b, near)
    body(b, near)
    domes(b, near)
    c, s = math.cos(TURN), math.sin(TURN)
    b.v = [(c * x - s * y, s * x + c * y, z) for x, y, z in b.v]
    return b


def main():
    out = common.out_path()
    common.reset()
    mats = common.materials(["stone"])
    obs = []
    for near in (True, False):
        ob = build(near).make(KIND + ("_LOD0" if near else "_far"), mats)
        fp.report(ob)
        obs.append(ob)
    common.export(out)
    fp.lookdev(obs[0], obs[1], {
        "photo": ((-260.0, -60.0, 1.6), (0, 0, 18), 30),
        "three_quarter": ((-110.0, -90.0, 12.0), (0, 0, 18), 50),
        "air300": ((-220.0, -200.0, 170.0), (0, 0, 10), 30),
        "far": ((-1200.0, -300.0, 2.0), (0, 0, 22), 4.0),
    }, (-80.0, -30.0))


main()
