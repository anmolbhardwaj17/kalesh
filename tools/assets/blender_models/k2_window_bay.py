# One upper storey window bay of the K2 family, the mixed and commercial midrise (P2-966, K2 kit piece 1; the board
# harness/design/families/K2.md, photos k2_kit_04, k2_kit_01, k2_kit_10, k2_kit_08): the most repeated piece of a K2
# street front, 40 to 90 per 100 m. A 3 m bay of a 3.2 m storey in the module frame of the area kits (the frame of
# facade_window_bay, P2-747): cement plaster painted a faded cream over brick infill, a horizontal aluminium sliding
# window of two sashes (1.8 by 1.35 m, sill 0.9 m), a cement sill, a steel box grille standing 12 cm off the wall, a
# thin RCC chhajja (0.45 m) over the lintel and the slab's edge band at the floor line.
# It hangs on a kit bay like every facade piece (the asset library's wall bay pivot): Blender space +Z up, +Y toward
# the road (the model's front), the origin at the bay's foot centre on the building shell; the wall's back 3 cm and
# its face 20 cm proud of the shell; x along the face, -1.5 to 1.5 m.
#   band       the floor slab's edge, 0 to 0.15 m, 4 cm proud of the wall (off-white paint)
#   wall       0.15 to 3.20 m, the opening x -0.90 to 0.90 m, z 0.90 to 2.25 m, its reveals 10 cm deep to the frame
#   sill       cement, 2.0 m long, 5 cm proud of the wall, top 0.92 m
#   frame      anodised aluminium, the outer frame 45 mm, two sashes on two tracks, one glazed clear (a dark room) and
#              one with a curtain behind it
#   grille     painted steel: a box 1.9 by 1.33 m, 12 cm off the wall, 15 square bars and two flat rails
#   chhajja    RCC, 2.4 m long, out 0.45 m, 10 cm thick at the wall falling to 6 cm at its edge, underside 2.42 m
# The balcony bay (k2_balcony_bay, K2 piece 4) shares this frame, sill and chhajja (K2.md, "The 8 pieces").
#   blender -b --factory-startup -P tools/assets/blender_models/k2_window_bay.py -- <out.glb>
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "k2_window_bay"
HW = 1.5             # half the 3 m bay
H = 3.2              # the storey
BACK = 0.03          # the wall's back, on the shell
FACE = 0.20          # the wall's face
BAND_Z = 0.15        # the slab edge band's top
BAND_Y = 0.24        # its face
OX = 0.90            # half the opening
OZ0, OZ1 = 0.90, 2.25
REVEAL = 0.10        # the frame's face, the reveal's back
SILL_X = 1.00
SILL_Y = 0.25
SILL_Z = (0.85, 0.92)
FR = 0.045           # the outer frame's face width
FR_Y = (0.05, REVEAL)
SASH = 0.035         # a sash's frame width
SASH_Y = ((0.085, 0.097), (0.066, 0.078))   # the front and back tracks
GR_X, GR_Z = 0.95, (SILL_Z[1], OZ1)         # the grille box, its foot on the sill
GR_Y = FACE + 0.12
BAR = 0.012          # a square bar
FLAT = (0.025, 0.006)  # a flat rail: height, thickness
CH_X = 1.20
CH_Y = FACE + 0.45
CH_Z = 2.42          # the chhajja's underside
CH_T = (0.10, 0.06)  # its thickness at the wall and at the edge

WALL = "#c8bca4"     # faded cream distemper over cement plaster (k2_kit_04, k2_kit_01)
TRIM = "#d6d1c6"     # off-white band and chhajja
CEMENT = "#9c978e"   # the bare cement sill
ALU = "#a9aaa5"      # anodised aluminium
GLASS = "#3d4645"    # tinted glass over a dark room
CURTAIN = "#6f6155"  # a curtain seen through the glass
GRILLE = "#4c4d49"   # grey enamel on steel (over the base colour floor #383735)


def face(b, pts, n, mat, col):
    """A planar polygon wound so its normal points along n (the facing it should have)."""
    a, c, d = pts[0], pts[1], pts[2]
    e1 = [c[i] - a[i] for i in range(3)]
    e2 = [d[i] - a[i] for i in range(3)]
    cr = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
    if sum(cr[i] * n[i] for i in range(3)) < 0:
        pts = list(reversed(pts))
    b.add(list(pts), [tuple(range(len(pts)))], mat, col, False)


def box(b, x0, x1, y0, y1, z0, z1, mat, col, keep=("+y", "-x", "+x", "top", "bottom")):
    """An axis box of only the faces in keep, each facing out."""
    if "+y" in keep:
        face(b, [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0), mat, col)
    if "-y" in keep:
        face(b, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0), mat, col)
    if "-x" in keep:
        face(b, [(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (-1, 0, 0), mat, col)
    if "+x" in keep:
        face(b, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0), mat, col)
    if "top" in keep:
        face(b, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1), mat, col)
    if "bottom" in keep:
        face(b, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1), mat, col)


def chhajja_top(y):
    """The chhajja's top at y: it falls from the wall to its edge so the rain runs off."""
    t = (y - FACE) / (CH_Y - FACE)
    return CH_Z + CH_T[0] + (CH_T[1] - CH_T[0]) * t


def wall(b, c, m):
    """The wall face round the opening: four panels."""
    face(b, [(-HW, FACE, BAND_Z), (-OX, FACE, BAND_Z), (-OX, FACE, H), (-HW, FACE, H)], (0, 1, 0), m, c)
    face(b, [(OX, FACE, BAND_Z), (HW, FACE, BAND_Z), (HW, FACE, H), (OX, FACE, H)], (0, 1, 0), m, c)
    face(b, [(-OX, FACE, BAND_Z), (OX, FACE, BAND_Z), (OX, FACE, OZ0), (-OX, FACE, OZ0)], (0, 1, 0), m, c)
    face(b, [(-OX, FACE, OZ1), (OX, FACE, OZ1), (OX, FACE, H), (-OX, FACE, H)], (0, 1, 0), m, c)


def build_lod(lod, mats):
    b = common.Builder()
    wall_c, trim_c, cem_c = common.hex_srgb(WALL), common.hex_srgb(TRIM), common.hex_srgb(CEMENT)
    alu_c, glass_c, cur_c, gr_c = common.hex_srgb(ALU), common.hex_srgb(GLASS), common.hex_srgb(CURTAIN), common.hex_srgb(GRILLE)
    MW, MS, MM, MG, MP = "kit_masonry", "kit_structure", "kit_metal", "kit_glass", "kit_paint"
    # the slab edge band at the floor line, its ends run on into the neighbours
    box(b, -HW, HW, FACE, BAND_Y, 0.0, BAND_Z, MW, trim_c, keep=("+y", "top", "bottom"))
    wall(b, wall_c, MW)
    # the chhajja: a sloped top, its edge, the soffit and two ends
    zt0, zt1 = chhajja_top(FACE), chhajja_top(CH_Y)
    face(b, [(-CH_X, FACE, zt0), (CH_X, FACE, zt0), (CH_X, CH_Y, zt1), (-CH_X, CH_Y, zt1)], (0, -0.1, 1), MS, trim_c)
    face(b, [(-CH_X, CH_Y, CH_Z), (CH_X, CH_Y, CH_Z), (CH_X, CH_Y, zt1), (-CH_X, CH_Y, zt1)], (0, 1, 0), MS, trim_c)
    face(b, [(-CH_X, FACE, CH_Z), (CH_X, FACE, CH_Z), (CH_X, CH_Y, CH_Z), (-CH_X, CH_Y, CH_Z)], (0, 0, -1), MS, trim_c)
    for s in (-1, 1):
        face(b, [(s * CH_X, FACE, CH_Z), (s * CH_X, CH_Y, CH_Z), (s * CH_X, CH_Y, zt1), (s * CH_X, FACE, zt0)], (s, 0, 0), MS, trim_c)
    # the reveals, facing into the opening (the bottom one is the sill's cement)
    face(b, [(-OX, REVEAL, OZ0), (-OX, FACE, OZ0), (-OX, FACE, OZ1), (-OX, REVEAL, OZ1)], (1, 0, 0), MW, wall_c)
    face(b, [(OX, REVEAL, OZ0), (OX, FACE, OZ0), (OX, FACE, OZ1), (OX, REVEAL, OZ1)], (-1, 0, 0), MW, wall_c)
    face(b, [(-OX, REVEAL, OZ1), (OX, REVEAL, OZ1), (OX, FACE, OZ1), (-OX, FACE, OZ1)], (0, 0, -1), MW, wall_c)
    face(b, [(-OX, REVEAL, OZ0), (OX, REVEAL, OZ0), (OX, FACE, OZ0), (-OX, FACE, OZ0)], (0, 0, 1), MS, cem_c)
    if lod == 2:
        # far: the glass in its reveal, the sill's nose as a block, no frame or grille
        face(b, [(-OX, REVEAL, OZ0), (OX, REVEAL, OZ0), (OX, REVEAL, OZ1), (-OX, REVEAL, OZ1)], (0, 1, 0), MG, glass_c)
        box(b, -SILL_X, SILL_X, FACE, SILL_Y, SILL_Z[0], SILL_Z[1], MS, cem_c, keep=("+y", "top"))
        return b.make("%s_LOD%d" % (KIND, lod), mats)
    # the sill's nose, proud of the wall
    box(b, -SILL_X, SILL_X, FACE, SILL_Y, SILL_Z[0], SILL_Z[1], MS, cem_c)
    # the outer frame: its face and the inner edges of its four bars
    fx0, fx1, fz0, fz1 = -OX + FR, OX - FR, OZ0 + FR, OZ1 - FR
    y0, y1 = FR_Y
    face(b, [(-OX, y1, OZ0), (OX, y1, OZ0), (OX, y1, fz0), (-OX, y1, fz0)], (0, 1, 0), MM, alu_c)
    face(b, [(-OX, y1, fz1), (OX, y1, fz1), (OX, y1, OZ1), (-OX, y1, OZ1)], (0, 1, 0), MM, alu_c)
    face(b, [(-OX, y1, fz0), (fx0, y1, fz0), (fx0, y1, fz1), (-OX, y1, fz1)], (0, 1, 0), MM, alu_c)
    face(b, [(fx1, y1, fz0), (OX, y1, fz0), (OX, y1, fz1), (fx1, y1, fz1)], (0, 1, 0), MM, alu_c)
    if lod == 0:
        face(b, [(fx0, y0, fz0), (fx0, y1, fz0), (fx0, y1, fz1), (fx0, y0, fz1)], (1, 0, 0), MM, alu_c)
        face(b, [(fx1, y0, fz0), (fx1, y1, fz0), (fx1, y1, fz1), (fx1, y0, fz1)], (-1, 0, 0), MM, alu_c)
        face(b, [(fx0, y0, fz1), (fx1, y0, fz1), (fx1, y1, fz1), (fx0, y1, fz1)], (0, 0, -1), MM, alu_c)
        face(b, [(fx0, y0, fz0), (fx1, y0, fz0), (fx1, y1, fz0), (fx0, y1, fz0)], (0, 0, 1), MM, alu_c)
    # two sashes, the left on the front track and closed, the right on the back track; they overlap at the middle
    mid = 0.0
    sashes = [(fx0, mid + SASH * 0.5, SASH_Y[0], glass_c), (mid - SASH * 0.5, fx1, SASH_Y[1], cur_c)]
    for (sx0, sx1, (sy0, sy1), gc) in sashes:
        gx0, gx1, gz0, gz1 = sx0 + SASH, sx1 - SASH, fz0 + SASH, fz1 - SASH
        keep = ("+y", "-x", "+x", "top", "bottom") if lod == 0 else ("+y",)
        box(b, sx0, sx1, sy0, sy1, fz0, gz0, MM, alu_c, keep=keep)
        box(b, sx0, sx1, sy0, sy1, gz1, fz1, MM, alu_c, keep=keep)
        box(b, sx0, gx0, sy0, sy1, gz0, gz1, MM, alu_c, keep=keep)
        box(b, gx1, sx1, sy0, sy1, gz0, gz1, MM, alu_c, keep=keep)
        gy = (sy0 + sy1) * 0.5
        face(b, [(gx0, gy, gz0), (gx1, gy, gz0), (gx1, gy, gz1), (gx0, gy, gz1)], (0, 1, 0), MG, gc)
    # the grille box: its front frame, the bars and rails, and its returns to the wall
    gy0, gy1 = GR_Y - BAR, GR_Y
    full = ("+y", "-x", "+x", "top", "bottom") if lod == 0 else ("+y",)
    box(b, -GR_X, GR_X, gy0, gy1, GR_Z[0], GR_Z[0] + 0.02, MP, gr_c, keep=full)
    box(b, -GR_X, GR_X, gy0, gy1, GR_Z[1] - 0.02, GR_Z[1], MP, gr_c, keep=full)
    box(b, -GR_X, -GR_X + 0.02, gy0, gy1, GR_Z[0] + 0.02, GR_Z[1] - 0.02, MP, gr_c, keep=full)
    box(b, GR_X - 0.02, GR_X, gy0, gy1, GR_Z[0] + 0.02, GR_Z[1] - 0.02, MP, gr_c, keep=full)
    n = 15
    step = (2 * GR_X - 0.04) / (n + 1)
    for i in range(n):
        x = -GR_X + 0.02 + step * (i + 1)
        box(b, x - BAR / 2, x + BAR / 2, gy0 + 0.001, gy1 - 0.001, GR_Z[0] + 0.02, GR_Z[1] - 0.02, MP, gr_c,
            keep=("+y", "-x", "+x") if lod == 0 else ("+y",))
    for zr in (1.36, 1.80):
        box(b, -GR_X + 0.02, GR_X - 0.02, gy1 - FLAT[1] - 0.004, gy1 + 0.002, zr, zr + FLAT[0], MP, gr_c,
            keep=("+y", "top", "bottom") if lod == 0 else ("+y",))
    # the returns: flat side cheeks, a top and a foot from the wall to the front frame (the foot rests on the sill)
    for sg in (-1, 1):
        keep = ("-x", "+x") if lod == 0 else (("+x",) if sg > 0 else ("-x",))
        box(b, sg * GR_X - 0.003, sg * GR_X + 0.003, FACE, gy0, GR_Z[0], GR_Z[1], MP, gr_c, keep=keep)
    box(b, -GR_X, GR_X, FACE, gy0, GR_Z[1] - 0.006, GR_Z[1], MP, gr_c, keep=("top", "bottom") if lod == 0 else ("top",))
    box(b, -GR_X, GR_X, FACE, gy0, GR_Z[0], GR_Z[0] + 0.006, MP, gr_c, keep=("top",))
    return b.make("%s_LOD%d" % (KIND, lod), mats)


def main():
    common.reset()
    mats = common.materials(["kit_masonry", "kit_structure", "kit_metal", "kit_glass", "kit_paint"])
    for lod in range(3):
        build_lod(lod, mats)
    common.front((0.0, FACE + 0.8, 1.6))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
