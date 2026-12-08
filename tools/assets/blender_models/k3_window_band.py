# One upper storey office window bay of the K3 family, the office slab (P2-967, K3 kit piece 1; the board
# harness/design/families/K3.md, photos k3_kit_01, k3_kit_08, k3_kit_03, k3_kit_06): the most repeated piece of a K3
# road front, 50 to 110 per 100 m. A 3.6 m bay of a 3.6 m storey (the board's bay 3.6 to 4.5 m, the family storey
# 3.6 m) in the module frame of the area kits (the frame of facade_window_bay and k2_window_bay: shell at the origin,
# the wall's back 3 cm and its face 20 cm proud): the eggcrate front of the 1960s to 1980s government and company slab
# (Shakti Sadan at ITO, k3_kit_01, 2026-05): a deep painted RCC floor ledge at every floor line, thin vertical RCC
# fins every 1.2 m running from ledge to ledge, and between them recessed aluminium windows over a plain sill wall;
# every third cell (the one across the bay's ends) is a blank wall cell, as on k3_kit_01.
# It hangs on a kit bay like every facade piece: Blender space +Z up, +Y toward the road (the model's front), the
# origin at the bay's foot centre on the building shell; x along the face, -1.8 to 1.8 m. The fins sit at x -1.2, 0
# and 1.2, so the next bay's fins keep the 1.2 m step across the joint (no fin on a bay end, no doubled fin).
#   ledge      the floor slab's edge, z 0 to 0.22 m, out 0.50 m from the wall (painted a faded blue, k3_kit_01; the
#              family trim blue_band), its top falling 1 cm to the nose, a drip lip under the nose
#   fins       RCC, 0.15 m thick, out 0.49 m (1 cm behind the ledge's nose), z 0.22 to 3.60 (the next ledge's soffit)
#   wall       painted cement plaster, off-white, between the fins; in the two middle cells an opening x 0.85 m by
#              z 0.95 to 2.45 m with 12 cm reveals
#   windows    anodised aluminium: an outer frame 45 mm, a transom at 2.05 m (a fixed top light), a mullion splitting the
#              lower part into two sliding sashes; dark glass over an office, a brown curtain half drawn in one, a
#              pale vertical blind behind the other (k3_kit_01, k3_kit_08)
#   sill       cement, 5 cm proud of the wall, top 0.95 m
# The sun shade bay (k3_sunshade_bay, K3 piece 4) is meant as a swap on this frame (K3.md "The 8 pieces").
#   blender -b --factory-startup -P tools/assets/blender_models/k3_window_band.py -- <out.glb>
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
import k2_window_bay as k2  # noqa: E402  (the face and box helpers of the K2 bay)

KIND = "k3_window_band"
HW = 1.8             # half the 3.6 m bay
H = 3.6              # the storey
FACE = 0.20          # the wall's face
LEDGE_Z = 0.22       # the ledge's top at the wall
LEDGE_Y = 0.70       # its nose
LEDGE_FALL = 0.01    # the top falls this much to the nose
LIP = (0.03, 0.025)  # the drip lip under the nose: back from the nose, drop
FINS = (-1.2, 0.0, 1.2)
FT = 0.075           # half a fin's thickness
FIN_Y = 0.69         # 1 cm behind the ledge nose, so the fin top sits inside the drip lip of the ledge above (no coplanar face)
OPEN = ((-1.025, -0.175), (0.175, 1.025))   # the two window openings in x
OZ0, OZ1 = 0.95, 2.45
REVEAL = 0.08        # the frame's face (the reveal's back)
SILL = (0.05, 0.90)  # how far the sill runs past the opening each side, its underside
SILL_Y = FACE + 0.05
FR = 0.045           # the outer frame's face width
FR_D = 0.05          # the frame's depth behind its face
TRANSOM = 2.05
BAR = 0.04           # transom and mullion width
GLASS_Y = REVEAL - 0.03

WALL = "#cdc6b6"     # off-white distemper on cement plaster, a few monsoons old (k3_kit_01)
LEDGE = "#5d88ad"    # the faded blue of the floor ledges (k3_kit_01; the family's blue_band trim)
CEMENT = "#9c978e"   # the bare cement sill
ALU = "#a9aaa5"      # anodised aluminium
GLASS = "#3c4544"    # tinted glass over an office
CURTAIN = "#7a5a3e"  # a brown curtain (k3_kit_01)
BLIND = "#b3ac9c"    # a pale vertical blind (k3_kit_08)


def wall_cells(b, c, m):
    """The wall face between the fins: the two outer half cells blank, the two middle cells round their openings."""
    edges = [-HW, FINS[0] - FT, FINS[0] + FT, FINS[1] - FT, FINS[1] + FT, FINS[2] - FT, FINS[2] + FT, HW]
    cells = [(edges[0], edges[1]), (edges[2], edges[3]), (edges[4], edges[5]), (edges[6], edges[7])]
    up = (0, 1, 0)
    for i, (x0, x1) in enumerate(cells):
        if i in (1, 2):
            ox0, ox1 = OPEN[i - 1]
            k2.face(b, [(x0, FACE, LEDGE_Z), (x1, FACE, LEDGE_Z), (x1, FACE, OZ0), (x0, FACE, OZ0)], up, m, c)
            k2.face(b, [(x0, FACE, OZ1), (x1, FACE, OZ1), (x1, FACE, H), (x0, FACE, H)], up, m, c)
            k2.face(b, [(x0, FACE, OZ0), (ox0, FACE, OZ0), (ox0, FACE, OZ1), (x0, FACE, OZ1)], up, m, c)
            k2.face(b, [(ox1, FACE, OZ0), (x1, FACE, OZ0), (x1, FACE, OZ1), (ox1, FACE, OZ1)], up, m, c)
        else:
            k2.face(b, [(x0, FACE, LEDGE_Z), (x1, FACE, LEDGE_Z), (x1, FACE, H), (x0, FACE, H)], up, m, c)


def window(b, lod, k, mats_c):
    """Opening k: reveals, sill, frame, transom, mullion and the three panes."""
    wall_c, cem_c, alu_c, glass_c, cur_c, bl_c = mats_c
    MW, MS, MM, MG = "kit_masonry", "kit_structure", "kit_metal", "kit_glass"
    ox0, ox1 = OPEN[k]
    # the reveals, facing into the opening (the bottom one is the sill's cement)
    k2.face(b, [(ox0, REVEAL, OZ0), (ox0, FACE, OZ0), (ox0, FACE, OZ1), (ox0, REVEAL, OZ1)], (1, 0, 0), MW, wall_c)
    k2.face(b, [(ox1, REVEAL, OZ0), (ox1, FACE, OZ0), (ox1, FACE, OZ1), (ox1, REVEAL, OZ1)], (-1, 0, 0), MW, wall_c)
    k2.face(b, [(ox0, REVEAL, OZ1), (ox1, REVEAL, OZ1), (ox1, FACE, OZ1), (ox0, FACE, OZ1)], (0, 0, -1), MW, wall_c)
    k2.face(b, [(ox0, REVEAL, OZ0), (ox1, REVEAL, OZ0), (ox1, FACE, OZ0), (ox0, FACE, OZ0)], (0, 0, 1), MS, cem_c)
    sx0, sx1 = ox0 - SILL[0], ox1 + SILL[0]
    if lod == 2:
        k2.face(b, [(ox0, REVEAL, OZ0), (ox1, REVEAL, OZ0), (ox1, REVEAL, OZ1), (ox0, REVEAL, OZ1)], (0, 1, 0), MG, glass_c)
        k2.box(b, sx0, sx1, FACE, SILL_Y, SILL[1], OZ0, MS, cem_c, keep=("+y", "top"))
        return
    k2.box(b, sx0, sx1, FACE, SILL_Y, SILL[1], OZ0, MS, cem_c)
    # the outer frame's face and, at LOD0, its inner edges
    fx0, fx1, fz0, fz1 = ox0 + FR, ox1 - FR, OZ0 + FR, OZ1 - FR
    y1, y0 = REVEAL, REVEAL - FR_D
    for (a0, a1, c0, c1) in ((ox0, ox1, OZ0, fz0), (ox0, ox1, fz1, OZ1), (ox0, fx0, fz0, fz1), (fx1, ox1, fz0, fz1)):
        k2.face(b, [(a0, y1, c0), (a1, y1, c0), (a1, y1, c1), (a0, y1, c1)], (0, 1, 0), MM, alu_c)
    if lod == 0:
        k2.face(b, [(fx0, y0, fz0), (fx0, y1, fz0), (fx0, y1, fz1), (fx0, y0, fz1)], (1, 0, 0), MM, alu_c)
        k2.face(b, [(fx1, y0, fz0), (fx1, y1, fz0), (fx1, y1, fz1), (fx1, y0, fz1)], (-1, 0, 0), MM, alu_c)
        k2.face(b, [(fx0, y0, fz1), (fx1, y0, fz1), (fx1, y1, fz1), (fx0, y1, fz1)], (0, 0, -1), MM, alu_c)
        k2.face(b, [(fx0, y0, fz0), (fx1, y0, fz0), (fx1, y1, fz0), (fx0, y1, fz0)], (0, 0, 1), MM, alu_c)
    # the transom and the mullion (the meeting rails of the two sashes), a little behind the frame's face
    keep = ("+y", "top", "bottom") if lod == 0 else ("+y",)
    tz0, tz1 = TRANSOM - BAR / 2, TRANSOM + BAR / 2
    k2.box(b, fx0, fx1, y0 + 0.01, y1 - 0.006, tz0, tz1, MM, alu_c, keep=keep)
    mx = (ox0 + ox1) * 0.5
    keep = ("+y", "-x", "+x") if lod == 0 else ("+y",)
    k2.box(b, mx - BAR / 2, mx + BAR / 2, y0 + 0.01, y1 - 0.006, fz0, tz0, MM, alu_c, keep=keep)
    # the panes: the top light, then the two sashes; window 0 has a brown curtain half drawn across its left sash,
    # window 1 a pale vertical blind down behind its top light and its right sash
    gy = GLASS_Y
    tops = [(fx0, fx1, tz1, fz1, bl_c if k == 1 else glass_c)]
    lows = [(fx0, mx - BAR / 2, fz0, tz0, cur_c if k == 0 else glass_c), (mx + BAR / 2, fx1, fz0, tz0, bl_c if k == 1 else glass_c)]
    for (a0, a1, c0, c1, gc) in tops + lows:
        k2.face(b, [(a0, gy, c0), (a1, gy, c0), (a1, gy, c1), (a0, gy, c1)], (0, 1, 0), MG, gc)


def build_lod(lod, mats, extra=None, kind=KIND):
    """One level of the bay; `extra(b, lod)` adds a variant's parts to the same mesh (as k2_window_bay)."""
    b = common.Builder()
    wall_c, led_c, cem_c = common.hex_srgb(WALL), common.hex_srgb(LEDGE), common.hex_srgb(CEMENT)
    alu_c, glass_c, cur_c, bl_c = common.hex_srgb(ALU), common.hex_srgb(GLASS), common.hex_srgb(CURTAIN), common.hex_srgb(BLIND)
    MW, MS = "kit_masonry", "kit_structure"
    # the floor ledge: a falling top, the nose, the soffit; its ends run on into the neighbours
    zn = LEDGE_Z - LEDGE_FALL
    k2.face(b, [(-HW, FACE, LEDGE_Z), (HW, FACE, LEDGE_Z), (HW, LEDGE_Y, zn), (-HW, LEDGE_Y, zn)], (0, -0.02, 1), MS, led_c)
    k2.face(b, [(-HW, LEDGE_Y, 0.0), (HW, LEDGE_Y, 0.0), (HW, LEDGE_Y, zn), (-HW, LEDGE_Y, zn)], (0, 1, 0), MS, led_c)
    k2.face(b, [(-HW, FACE, 0.0), (HW, FACE, 0.0), (HW, LEDGE_Y, 0.0), (-HW, LEDGE_Y, 0.0)], (0, 0, -1), MS, led_c)
    k2.box(b, -HW, HW, LEDGE_Y - LIP[0], LEDGE_Y, -LIP[1], 0.0, MS, led_c,
           keep=("+y", "-y", "bottom") if lod < 2 else ("+y", "bottom"))
    wall_cells(b, wall_c, MW)
    # the fins, from the ledge's top to the next ledge's soffit
    for fx in FINS:
        keep = ("+y", "-x", "+x") if lod < 2 else ("+y",)
        k2.box(b, fx - FT, fx + FT, FACE, FIN_Y, LEDGE_Z - LEDGE_FALL - 0.005, H, MW, wall_c, keep=keep)
    for k in range(2):
        window(b, lod, k, (wall_c, cem_c, alu_c, glass_c, cur_c, bl_c))
    if extra:
        extra(b, lod)
    return b.make("%s_LOD%d" % (kind, lod), mats)


def main():
    common.reset()
    mats = common.materials(["kit_masonry", "kit_structure", "kit_metal", "kit_glass"])
    for lod in range(3):
        build_lod(lod, mats)
    common.front((0.0, FACE + 1.0, 1.8))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
