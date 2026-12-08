# Humayun's Tomb (Nizamuddin; P2-558) as a far landmark stand-in of the frame stage
# (game/world/landmarks/frame_marks.gd): a near level humayuns_tomb_LOD0 (25,000 triangles or less) and a far level
# humayuns_tomb_far (2,000 or less).
#   blender -b --factory-startup -P tools/assets/blender_models/humayuns_tomb.py -- <out.glb>
# Source ladder (searched 2026-12-08): no CC0 or CC-BY model downloadable without the owner's Sketchfab account;
# Poly Haven has no Mughal tomb; so it is rebuilt here from cited facts:
#   height     47 m (en.wikipedia "Humayun's tomb" oldid 1387142572: "the tomb reaches a height of 47 metres";
#              registry edit lm_0006)
#   plinth     91 m wide (same page: "the plinth is 91 metres wide"; OSM way/220385654 measures about 98 m and turns
#              1.2 degrees anticlockwise from north, used for the turn); "a vaulted terrace eight metres high" with
#              "fifty-six cells all around" (14 arched cells a side here)
#   plan       "essentially square in design, though chamfered on the edges to appear octagonal"; an iwan (high arch)
#              on each face; the Persian double dome "on a high neck drum" clad in white marble, "6 metres high brass
#              finial"; "small canopies or chhatris surrounding the central dome"
#   colours    red sandstone with white marble cladding bands (same page), the shades of the dated photos
# Read from the proportions of the dated photos, not cited: the building about 48 m across (a little over half the
# plinth), the corners cut 9 m, the walls 16 m over the terrace, the pishtaq frames 20 m, the drum 5.5 m, the dome
# bulb 12 m 21.6 m across (its apex at 41.5 m, the finial on top to 47 m), eight chhatris.
# Blender space: +Z up, +X east, +Y north, origin at the middle of the plinth's foot.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
import frame_parts as fp  # noqa: E402

KIND = "humayuns_tomb"
HEIGHT = 47.0
PLINTH_W = 91.0
TERRACE = 8.0
SINK = 1.0
TURN = math.radians(1.2)      # OSM way/220385654: the plinth's sides turn 1.2 degrees anticlockwise
BLD_W = 48.0
CHAMFER = 9.0
WALL_TOP = TERRACE + 16.0
PISHTAQ_TOP = TERRACE + 20.0
DRUM_TOP = WALL_TOP + 5.5
DOME_TOP = 41.5
DOME_R = 10.8
SAND = common.hex_srgb("#9a5b45")    # red sandstone in sun
MARBLE = common.hex_srgb("#d3ccbf")  # the white marble bands and the dome
SHADE = common.hex_srgb("#6a3d2f")   # recess reveals
BACK = common.hex_srgb("#45291f")    # the deep shade of an arch's back (jali and doors)
FINIAL = common.hex_srgb("#8d7a4e")  # the brass finial, weathered


def octagon(w, c):
    h = w / 2.0
    return [(-h + c, -h), (h - c, -h), (h, -h + c), (h, h - c), (h - c, h), (-h + c, h), (-h, h - c), (-h, -h + c)]


def terrace(b, near):
    h = PLINTH_W / 2.0
    sq = [(-h, -h), (h, -h), (h, h), (-h, h)]
    if not near:
        fp.prism(b, sq, -SINK, TERRACE, SAND, SAND)
        return
    fp.prism(b, sq, -SINK, 0.0, SAND)
    # 14 arched cells a side, the middle two the stairs' openings
    for i in range(4):
        p, q = sq[i], sq[(i + 1) % 4]
        fp.face_bays(b, p, q, 0.0, TERRACE - 0.6, 14, SAND, SHADE, aw_share=0.6, ah_share=0.82, depth=1.4, back=BACK, k=4)
    fp.prism(b, sq, TERRACE - 0.6, TERRACE, MARBLE, SAND)  # the coping band in marble


def building(b, near):
    ring = octagon(BLD_W, CHAMFER)
    if not near:
        fp.prism(b, ring, TERRACE, WALL_TOP, SAND, SAND)
        for k in range(4):
            a = k * math.pi / 2.0
            c, s = math.cos(a), math.sin(a)
            # the pishtaq slab of each face, standing over the wall
            hx, hy = 0.8, 9.0
            fp.box_rot(b, c * (BLD_W / 2.0 + 0.4), s * (BLD_W / 2.0 + 0.4), hx, hy, TERRACE, PISHTAQ_TOP, a, SAND)
        return
    hb = BLD_W / 2.0
    wing = (BLD_W - 2.0 * CHAMFER)  # the straight part of a main face
    tier = (WALL_TOP - 0.5 - TERRACE) / 2.0
    for k in range(4):
        a = k * math.pi / 2.0
        c, s = math.cos(a), math.sin(a)

        def rot(x, y):
            return (c * x - s * y, s * x + c * y)

        # main face toward +X turned by a: points from (hb, -wing/2) to (hb, wing/2) is ccw for an outward +X face
        # the pishtaq: a slab 1 m proud of the face, 14 m wide, with the great iwan
        pw = 14.0
        p0, p1 = rot(hb + 1.0, -pw / 2.0), rot(hb + 1.0, pw / 2.0)
        fp.face_bays(b, p0, p1, TERRACE, PISHTAQ_TOP - TERRACE, 1, SAND, SHADE, aw_share=0.6, ah_share=0.78, depth=4.0, back=BACK, k=7)
        # the pishtaq's sides and top
        for sgn in (-1.0, 1.0):
            e0, e1 = rot(hb, sgn * pw / 2.0), rot(hb + 1.0, sgn * pw / 2.0)
            fp.poly(b, [(e0[0], e0[1], TERRACE), (e1[0], e1[1], TERRACE), (e1[0], e1[1], PISHTAQ_TOP), (e0[0], e0[1], PISHTAQ_TOP)], MARBLE, (c * 0 - s * sgn, s * 0 + c * sgn, 0.0))
        t0, t1, t2, t3 = rot(hb - 1.5, -pw / 2.0), rot(hb + 1.0, -pw / 2.0), rot(hb + 1.0, pw / 2.0), rot(hb - 1.5, pw / 2.0)
        fp.poly(b, [(t0[0], t0[1], PISHTAQ_TOP), (t1[0], t1[1], PISHTAQ_TOP), (t2[0], t2[1], PISHTAQ_TOP), (t3[0], t3[1], PISHTAQ_TOP)], MARBLE, (0, 0, 1))
        # the back of the pishtaq above the wall line (seen from the roof side)
        fp.poly(b, [(t0[0], t0[1], WALL_TOP), (t3[0], t3[1], WALL_TOP), (t3[0], t3[1], PISHTAQ_TOP), (t0[0], t0[1], PISHTAQ_TOP)], SAND, (-c, -s, 0.0))
        for sgn in (-1.0, 1.0):
            e0, e1 = rot(hb - 1.5, sgn * pw / 2.0), rot(hb, sgn * pw / 2.0)
            fp.poly(b, [(e0[0], e0[1], WALL_TOP), (e1[0], e1[1], WALL_TOP), (e1[0], e1[1], PISHTAQ_TOP), (e0[0], e0[1], PISHTAQ_TOP)], SAND, (-s * sgn, c * sgn, 0.0))
        # the side wings of the face: two tiers of one arch each side of the pishtaq
        for sgn in (-1.0, 1.0):
            a0, a1 = (-wing / 2.0, -pw / 2.0) if sgn < 0 else (pw / 2.0, wing / 2.0)
            for t in range(2):
                q0, q1 = rot(hb, a0), rot(hb, a1)
                fp.face_bays(b, q0, q1, TERRACE + t * tier, tier, 1, SAND, SHADE, aw_share=0.62, ah_share=0.8, depth=1.6, back=BACK, k=5)
        # the chamfer face from this face's +y end toward the next face: two tiers of one arch
        cp0, cp1 = rot(hb, wing / 2.0), rot(wing / 2.0, hb)
        for t in range(2):
            fp.face_bays(b, cp0, cp1, TERRACE + t * tier, tier, 1, SAND, SHADE, aw_share=0.6, ah_share=0.8, depth=1.6, back=BACK, k=5)
    # the marble band at the wall top and the roof
    fp.prism(b, ring, WALL_TOP - 0.5, WALL_TOP, MARBLE, SAND)


def dome(b, near):
    seg = 40 if near else 12
    drum_r = DOME_R * 0.92
    fp.lathe_at(b, 0, 0, [(drum_r + 0.6, WALL_TOP - 0.01), (drum_r + 0.6, WALL_TOP + 0.6), (drum_r, WALL_TOP + 0.6), (drum_r, DRUM_TOP)], seg, MARBLE)
    rise = DOME_TOP - DRUM_TOP
    prof = [(drum_r, DRUM_TOP), (DOME_R * 1.03, DRUM_TOP + rise * 0.14), (DOME_R * 1.05, DRUM_TOP + rise * 0.3), (DOME_R * 1.0, DRUM_TOP + rise * 0.48),
            (DOME_R * 0.84, DRUM_TOP + rise * 0.68), (DOME_R * 0.56, DRUM_TOP + rise * 0.86), (DOME_R * 0.2, DRUM_TOP + rise * 0.97), (0.0, DOME_TOP)]
    if not near:
        prof = [prof[0], prof[2], prof[4], prof[6], prof[7]]
    fp.lathe_at(b, 0, 0, prof, seg, MARBLE)
    # the brass finial: stacked bulbs to a crescent spike
    fs = 10 if near else 4
    f = [(1.3, DOME_TOP - 0.4), (1.1, DOME_TOP + 0.6), (0.5, DOME_TOP + 1.0), (0.9, DOME_TOP + 1.8), (0.4, DOME_TOP + 2.6),
         (0.7, DOME_TOP + 3.2), (0.25, DOME_TOP + 3.9), (0.12, HEIGHT - 0.6), (0.0, HEIGHT)]
    fp.lathe_at(b, 0, 0, f if near else [f[0], f[3], f[8]], fs, FINIAL)


def chhatris(b, near):
    if not near:
        for k in range(4):
            a = math.pi / 4.0 + k * math.pi / 2.0
            fp.box_rot(b, math.cos(a) * 15.5, math.sin(a) * 15.5, 2.4, 2.4, WALL_TOP, WALL_TOP + 5.5, 0.0, MARBLE)
        return
    for k in range(4):
        a = math.pi / 4.0 + k * math.pi / 2.0
        fp.chhatri(b, math.cos(a) * 15.0, math.sin(a) * 15.0, WALL_TOP, 2.6, SAND, MARBLE, SHADE, seg=10)
        a2 = k * math.pi / 2.0
        fp.chhatri(b, math.cos(a2) * 16.0, math.sin(a2) * 16.0, WALL_TOP, 1.7, SAND, MARBLE, SHADE, seg=8)


def build(near):
    b = common.Builder()
    terrace(b, near)
    building(b, near)
    dome(b, near)
    chhatris(b, near)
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
    # the dated photo's view: from the west gate's axis, eye height, 250 m out; a three quarter; from the air; 1.2 km
    fp.lookdev(obs[0], obs[1], {
        "photo": ((-250.0, -8.0, 1.6), (0, 0, 20), 30),
        "three_quarter": ((-90.0, -80.0, 10.0), (0, 0, 20), 50),
        "air300": ((-200.0, -180.0, 160.0), (0, 0, 10), 30),
        "far": ((-1150.0, -400.0, 2.0), (0, 0, 22), 4.0),
    }, (-70.0, -20.0))


main()
