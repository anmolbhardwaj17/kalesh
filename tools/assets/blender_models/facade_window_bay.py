# One upper storey window bay of an old city shop house (P2-862, BLENDER_TASKS.md C1; the board
# harness/design/families/K1.md, refs k1_window_bay: K1-01, K1-10, K1-07, K1-05): the Blender model of the code kind
# game/world/props/kinds/facade_window_bay.gd (P2-747), which stays the street's model until the owner's yes. The same
# module frame as the code kind and the K2 bay (k2_window_bay.py): a 3 m bay of a 3.2 m storey, Blender +Z up, +Y
# toward the road, the origin at the bay's foot centre on the building shell, the wall's back 3 cm and its face 20 cm
# proud of the shell, x along the face -1.5 to 1.5 m.
# How it differs from the K2 bay (a 1990s RCC midrise): an older load bearing front of lime plaster on brick, a narrow
# tall door window (K1.md: 0.9 to 1.2 m wide, 1.8 to 2.2 m tall) with two panelled timber leaves in a timber frame deep
# in the reveal, a flat bar iron grille let into the reveal (not a box grille standing off the wall), a sandstone sill,
# lintel and string course, and a stone chhajja on two stepped stone corbels instead of a thin cantilevered RCC slab.
#   string     sandstone string course at the floor line, 0 to 0.18 m, 5 cm proud
#   wall       lime plaster 0.18 to 3.20 m, the opening x -0.60 to 0.60 m, z 0.75 to 2.35 m
#   jambs      a plaster band 10 cm wide, 2 cm proud, up both sides of the opening
#   sill       sandstone, 1.56 m, 7 cm proud, top 0.75 m; lintel sandstone 0.20 m over the opening, 3 cm proud
#   frame      the timber chaukhat, 7 cm, at the reveal's back; two leaves of painted planks, each a frame of stiles
#              and rails round two sunk panels, the right leaf 2 cm behind the left where they meet (a rebate)
#   grille     wrought flat and square bar: 11 uprights of 14 mm at a hand made step, two flat rails, let into the sill
#              and the lintel, 4 cm behind the wall face
#   chhajja    sandstone slab 2.0 m long, out 0.60 m, 9 cm at the wall falling to 7 cm, underside 2.62 m, a drip lip,
#              carried on two corbels of three stepped stones at x +-0.88
#   blender -b --factory-startup -P tools/assets/blender_models/facade_window_bay.py -- <out.glb>
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from k2_window_bay import face, box  # noqa: E402

KIND = "facade_window_bay"
HW = 1.5
H = 3.2
FACE = 0.20
STR_Z = 0.18            # the string course's top
STR_Y = 0.25
OX = 0.60               # half the opening
OZ0, OZ1 = 0.75, 2.35
REVEAL = 0.11           # the timber frame's face, the reveal's back
JAMB = (0.10, 0.02)     # the plaster band: width, proud
SILL_X, SILL_Y, SILL_Z = 0.78, 0.27, (0.66, 0.75)
LIN_X, LIN_Y, LIN_Z = 0.78, 0.23, (OZ1, OZ1 + 0.20)
FR = 0.07               # the chaukhat's face width
FR_Y = (0.05, REVEAL)
LEAF_Y = ((0.075, 0.105), (0.055, 0.085))  # the left and right leaves (the right one rebated behind)
ST = 0.075              # a leaf's stile and rail
PANEL_SINK = 0.012
GR_Y = (FACE - 0.054, FACE - 0.04)        # the grille's plane, 4 cm behind the face
BAR = 0.014
FLAT = (0.03, 0.008)
GR_RAILS = (1.25, 1.85)
GR_N = 11
GR_DX = (0.0, 0.005, -0.004, 0.002, 0.007, -0.003, 0.0, -0.006, 0.004, 0.0, -0.002)
CH_X = 1.00
CH_Y = FACE + 0.60
CH_Z = 2.62
CH_T = (0.09, 0.07)
LIP = (0.03, 0.025)
CORBEL_X = 0.88         # the corbels' centres
CORBEL_W = 0.12
# a corbel's three stones, from the lowest: (its depth out from the face, its foot z)
CORBEL = ((0.16, 2.34), (0.32, 2.44), (0.46, 2.53))

LIME = "#b67c62"        # a faded red distemper on lime plaster (the code kind's red, owner photo 03, washed out a few
                        # monsoons: K1-01, K1-07 fronts read dull red, buff and grey)
STONE = "#b9a27e"       # buff Dholpur sandstone, weathered (K1-11 columns, K1-01 sills)
STONE_CH = "#a9a296"    # the chhajja's slab, grey with grime over the buff
TIMBER = "#4d6a60"      # the timber leaves' green enamel (the code kind's #3f5a52 a little lifted, K1-12 doors)
FRAME_C = "#5a4f43"     # the chaukhat, old brown paint
IRON = "#3c3a36"        # black enamel on wrought iron, over the base colour floor


def chhajja_top(y):
    t = (y - FACE) / (CH_Y - FACE)
    return CH_Z + CH_T[0] + (CH_T[1] - CH_T[0]) * t


def bar_x(i):
    """Upright i of the grille: an even step across the opening, off by a few mm (hand set)."""
    step = (2 * OX) / (GR_N + 1)
    return -OX + step * (i + 1) + GR_DX[i % len(GR_DX)]


def wall(b, c, m):
    face(b, [(-HW, FACE, STR_Z), (-OX - JAMB[0], FACE, STR_Z), (-OX - JAMB[0], FACE, H), (-HW, FACE, H)], (0, 1, 0), m, c)
    face(b, [(OX + JAMB[0], FACE, STR_Z), (HW, FACE, STR_Z), (HW, FACE, H), (OX + JAMB[0], FACE, H)], (0, 1, 0), m, c)
    face(b, [(-OX - JAMB[0], FACE, STR_Z), (OX + JAMB[0], FACE, STR_Z), (OX + JAMB[0], FACE, SILL_Z[0]), (-OX - JAMB[0], FACE, SILL_Z[0])], (0, 1, 0), m, c)
    face(b, [(-OX - JAMB[0], FACE, LIN_Z[1]), (OX + JAMB[0], FACE, LIN_Z[1]), (OX + JAMB[0], FACE, H), (-OX - JAMB[0], FACE, H)], (0, 1, 0), m, c)


def leaf(b, x0, x1, y0, y1, lod, mat, col):
    """A panelled timber leaf: stiles and rails round two sunk panels (lod 0), one face further out."""
    z0, z1 = OZ0 + FR, OZ1 - FR
    if lod > 0:
        box(b, x0, x1, y0, y1, z0, z1, mat, col, keep=("+y",))
        return
    zm = (z0 + z1) * 0.5
    box(b, x0, x1, y0, y1, z0, z0 + ST * 1.6, mat, col, keep=("+y", "top"))
    box(b, x0, x1, y0, y1, z1 - ST, z1, mat, col, keep=("+y", "bottom"))
    # the middle rail runs between the stiles (over them it would lie in their plane and fight)
    box(b, x0 + ST, x1 - ST, y0, y1, zm - ST * 0.5, zm + ST * 0.5, mat, col, keep=("+y", "top", "bottom"))
    box(b, x0, x0 + ST, y0, y1, z0 + ST * 1.6, z1 - ST, mat, col, keep=("+y", "+x"))
    box(b, x1 - ST, x1, y0, y1, z0 + ST * 1.6, z1 - ST, mat, col, keep=("+y", "-x"))
    py = y1 - PANEL_SINK
    for (pz0, pz1) in ((z0 + ST * 1.6, zm - ST * 0.5), (zm + ST * 0.5, z1 - ST)):
        face(b, [(x0 + ST, py, pz0), (x1 - ST, py, pz0), (x1 - ST, py, pz1), (x0 + ST, py, pz1)], (0, 1, 0), mat, col)


def corbel(b, xc, lod, mat, col):
    w = CORBEL_W * 0.5
    stones = CORBEL if lod == 0 else CORBEL[1:]
    for k, (dy, z0) in enumerate(stones):
        z1 = CH_Z if k == len(stones) - 1 else stones[k + 1][1]
        box(b, xc - w, xc + w, FACE, FACE + dy, z0, z1, mat, col, keep=("+y", "-x", "+x", "bottom"))


def build_lod(lod, mats):
    b = common.Builder()
    lime, stone, stch = common.hex_srgb(LIME), common.hex_srgb(STONE), common.hex_srgb(STONE_CH)
    timber, frame_c, iron = common.hex_srgb(TIMBER), common.hex_srgb(FRAME_C), common.hex_srgb(IRON)
    ML, MS, MC, MP, MM = "kit_limewash", "kit_stone", "kit_structure", "kit_paint", "kit_metal"
    # the string course at the floor line (its ends run on into the neighbours)
    box(b, -HW, HW, FACE, STR_Y, 0.0, STR_Z, MS, stone, keep=("+y", "top", "bottom"))
    wall(b, lime, ML)
    # the plaster bands up the jambs, between the sill and the lintel
    for s in (-1, 1):
        xa, xb = sorted((s * OX, s * (OX + JAMB[0])))
        box(b, xa, xb, FACE, FACE + JAMB[1], SILL_Z[0], LIN_Z[0], ML, lime, keep=("+y", "-x", "+x") if lod < 2 else ("+y",))
    # the sill and the lintel
    box(b, -SILL_X, SILL_X, FACE - 0.01, SILL_Y, SILL_Z[0], SILL_Z[1], MS, stone,
        keep=("+y", "-x", "+x", "top", "bottom") if lod < 2 else ("+y", "top"))
    box(b, -LIN_X, LIN_X, FACE - 0.01, LIN_Y, LIN_Z[0], LIN_Z[1], MS, stone,
        keep=("+y", "-x", "+x", "top", "bottom") if lod < 2 else ("+y",))
    # the chhajja: sloped top, nose, soffit, ends, and the drip lip
    zt0, zt1 = chhajja_top(FACE), chhajja_top(CH_Y)
    face(b, [(-CH_X, FACE, zt0), (CH_X, FACE, zt0), (CH_X, CH_Y, zt1), (-CH_X, CH_Y, zt1)], (0, -0.1, 1), MC, stch)
    face(b, [(-CH_X, CH_Y, CH_Z), (CH_X, CH_Y, CH_Z), (CH_X, CH_Y, zt1), (-CH_X, CH_Y, zt1)], (0, 1, 0), MC, stch)
    face(b, [(-CH_X, FACE, CH_Z), (CH_X, FACE, CH_Z), (CH_X, CH_Y, CH_Z), (-CH_X, CH_Y, CH_Z)], (0, 0, -1), MC, stch)
    for s in (-1, 1):
        face(b, [(s * CH_X, FACE, CH_Z), (s * CH_X, CH_Y, CH_Z), (s * CH_X, CH_Y, zt1), (s * CH_X, FACE, zt0)], (s, 0, 0), MC, stch)
    box(b, -CH_X, CH_X, CH_Y - LIP[0], CH_Y, CH_Z - LIP[1], CH_Z, MC, stch,
        keep=("+y", "-y", "-x", "+x", "bottom") if lod < 2 else ("+y", "bottom"))
    # the corbels under it
    for s in (-1, 1):
        corbel(b, s * CORBEL_X, lod, MS, stone)
    # the reveals, the sill's top inside them is stone
    face(b, [(-OX, REVEAL, OZ0), (-OX, FACE, OZ0), (-OX, FACE, OZ1), (-OX, REVEAL, OZ1)], (1, 0, 0), ML, lime)
    face(b, [(OX, REVEAL, OZ0), (OX, FACE, OZ0), (OX, FACE, OZ1), (OX, REVEAL, OZ1)], (-1, 0, 0), ML, lime)
    face(b, [(-OX, REVEAL, OZ1), (OX, REVEAL, OZ1), (OX, FACE, OZ1), (-OX, FACE, OZ1)], (0, 0, -1), ML, lime)
    face(b, [(-OX, REVEAL, OZ0), (OX, REVEAL, OZ0), (OX, FACE, OZ0), (-OX, FACE, OZ0)], (0, 0, 1), MS, stone)
    if lod == 2:
        face(b, [(-OX, REVEAL, OZ0), (OX, REVEAL, OZ0), (OX, REVEAL, OZ1), (-OX, REVEAL, OZ1)], (0, 1, 0), MP, timber)
        b.make("%s_LOD%d" % (KIND, lod), mats)
        return
    # the chaukhat: its face and (lod 0) its inner edges
    fx0, fx1, fz0, fz1 = -OX + FR, OX - FR, OZ0 + FR, OZ1 - FR
    y0, y1 = FR_Y
    face(b, [(-OX, y1, OZ0), (OX, y1, OZ0), (OX, y1, fz0), (-OX, y1, fz0)], (0, 1, 0), MP, frame_c)
    face(b, [(-OX, y1, fz1), (OX, y1, fz1), (OX, y1, OZ1), (-OX, y1, OZ1)], (0, 1, 0), MP, frame_c)
    face(b, [(-OX, y1, fz0), (fx0, y1, fz0), (fx0, y1, fz1), (-OX, y1, fz1)], (0, 1, 0), MP, frame_c)
    face(b, [(fx1, y1, fz0), (OX, y1, fz0), (OX, y1, fz1), (fx1, y1, fz1)], (0, 1, 0), MP, frame_c)
    if lod == 0:
        face(b, [(fx0, y0, fz0), (fx0, y1, fz0), (fx0, y1, fz1), (fx0, y0, fz1)], (1, 0, 0), MP, frame_c)
        face(b, [(fx1, y0, fz0), (fx1, y1, fz0), (fx1, y1, fz1), (fx1, y0, fz1)], (-1, 0, 0), MP, frame_c)
        face(b, [(fx0, y0, fz1), (fx1, y0, fz1), (fx1, y1, fz1), (fx0, y1, fz1)], (0, 0, -1), MP, frame_c)
        face(b, [(fx0, y0, fz0), (fx1, y0, fz0), (fx1, y1, fz0), (fx0, y1, fz0)], (0, 0, 1), MP, frame_c)
    # the two leaves meeting at the middle, the right one rebated 2 cm behind the left
    leaf(b, fx0, 0.012, LEAF_Y[0][0], LEAF_Y[0][1], lod, MP, timber)
    leaf(b, -0.012, fx1, LEAF_Y[1][0], LEAF_Y[1][1], lod, MP, timber)
    # the grille: uprights let into the sill and the lintel, two flat rails
    gy0, gy1 = GR_Y
    keep_b = ("+y", "-x", "+x") if lod == 0 else ("+y",)
    for i in range(GR_N):
        x = bar_x(i)
        box(b, x - BAR / 2, x + BAR / 2, gy0, gy1, OZ0, OZ1, MM, iron, keep=keep_b)
    for zr in GR_RAILS:
        box(b, -OX, OX, gy1 - 0.002, gy1 + FLAT[1], zr, zr + FLAT[0], MM, iron,
            keep=("+y", "top", "bottom") if lod == 0 else ("+y",))
    b.make("%s_LOD%d" % (KIND, lod), mats)


def main():
    common.reset()
    mats = common.materials(["kit_limewash", "kit_stone", "kit_structure", "kit_paint", "kit_metal"])
    for lod in range(3):
        build_lod(lod, mats)
    # the wall slab, as the code kind's box (the shell behind carries the building)
    pts = [(x, y, z) for x in (-HW, HW) for y in (0.03, FACE) for z in (0.0, H)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    common.hull("%s-convcolonly" % KIND, pts, faces)
    common.front((0.0, FACE + 0.8, 1.6))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
