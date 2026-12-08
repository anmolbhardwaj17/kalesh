# One upper storey office window bay of the K3 family, the office slab (P2-967, K3 kit piece 1; the board
# harness/design/families/K3.md, photos k3_kit_01, k3_kit_08, k3_kit_03, k3_kit_06): the most repeated piece of a K3
# road front, 50 to 110 per 100 m. A 3.6 m bay of a 3.6 m storey (the board's bay 3.6 to 4.5 m, the family storey
# 3.6 m) in the module frame of the area kits (the frame of facade_window_bay and k2_window_bay: shell at the origin,
# the wall's back 3 cm and its face 20 cm proud).
# Round 2 (its reader, k3_window_band__bake_used: at 10 m the bay read as a cream box with deep vertical stripes and a
# blue plinth, bare of clutter): the slab's read is horizontal, one floor band per storey (k3_kit_01 Shakti Sadan
# 2026-05, a faded blue fascia under every floor over a pale slab top; k3_kit_08 Shastri Bhawan 2022-08, the deep
# slab edge over every window row), so the band is the bay's dominant part, carried at the bay's head: stacked bays
# give band, window ribbon, band. The fins are shallow (30 cm) and thin (10 cm) piers inside the band's depth, at
# x -1.2, 0 and 1.2 so the 1.2 m step runs on across bay joints. The family's clutter is on the bay: a split AC's
# outdoor unit on angle brackets under one window with its pipe pair and drain (k3_kit_08 has one under nearly every
# window, k3_kit_01 one on most floors), a grey PVC casing along the wall under the band and the unit's black cable
# dropping from it. Which bays carry the down pipe is a variant (k3_window_band_pipe), never every 3.6 m.
# Blender space +Z up, +Y toward the road (the model's front), the origin at the bay's foot centre on the shell; x
# along the face, -1.8 to 1.8 m. Nothing goes under z 0 (the band below is the storey under's head).
#   band       the floor slab's edge at the head, z 3.22 to 3.60, its fascia 0.60 m out from the wall, painted a faded
#              blue (k3_kit_01; the family trim blue_band), its top a pale cement screed falling 1 cm to the nose, a
#              drip lip under the nose
#   fins       RCC piers 0.10 m thick, 0.30 m out, z 0 to the band's soffit
#   wall       painted cement plaster, off-white, between the fins; in the two middle cells a window opening 0.96 m by
#              z 0.90 to 2.70 m with 12 cm reveals (a ribbon between the piers); the cell across the bay ends blank
#   windows    anodised aluminium: an outer frame 45 mm, 6 cm deep, a transom at 2.25 m (a fixed top light), two
#              sliding sashes on two tracks 3 cm apart with their own frames; dark glass; a brown curtain half drawn in
#              one, a pale vertical blind behind the other
#   sill       cement, 5 cm proud, top 0.90 m
#   AC         a 0.82 by 0.56 by 0.28 m outdoor unit under window 1's sill on two angle brackets, a fan guard, the
#              insulated pipe pair into the wall beside it; a 25 by 16 mm PVC casing (casing and capping) at z 3.05
#              the whole bay long; the unit's black cable from the casing down to it
#   blender -b --factory-startup -P tools/assets/blender_models/k3_window_band.py -- <out.glb>
import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
import k2_window_bay as k2  # noqa: E402  (the face and box helpers of the K2 bay)
import k2_window_bay_ac as k2ac  # noqa: E402  (its tube, disc, annulus and strut helpers)

KIND = "k3_window_band"
MATS = ["kit_masonry", "kit_structure", "kit_metal", "kit_glass", "metal_painted", "plastic_moulded"]
HW = 1.8             # half the 3.6 m bay
H = 3.6              # the storey
FACE = 0.20          # the wall's face
BAND_Z = 3.22        # the band's soffit
BAND_Y = 0.80        # its fascia
BAND_FALL = 0.01     # its top falls this much to the nose
LIP = (0.03, 0.025)  # the drip lip under the nose: back from the nose, drop
FINS = (-1.2, 0.0, 1.2)
FT = 0.05            # half a fin's thickness
FIN_Y = 0.50         # the fin's face, 30 cm out
OPEN = ((-1.08, -0.12), (0.12, 1.08))   # the two window openings in x, centred in their cells
OZ0, OZ1 = 0.90, 2.70
REVEAL = 0.08        # the frame's face (the reveal's back)
SILL = (0.03, 0.85)  # how far the sill runs past the opening each side (stays off the fins), its underside
SILL_Y = FACE + 0.05
FR = 0.045           # the outer frame's face width
FR_D = 0.06          # the frame's depth behind its face
TRANSOM = 2.25
BAR = 0.04           # transom width
SASH = 0.035         # a sash's frame width
SASH_Y = ((0.035, 0.05), (0.005, 0.02))   # the front and back tracks (sash frame back, front)
TOP_GLASS_Y = 0.04   # the fixed top light's glass
CASING = (0.025, 0.016, 3.05)     # the PVC casing and capping under the band: its height, depth off the wall, centre z
AC_X = (0.24, 1.06)
AC_Y = (FACE + 0.10, FACE + 0.38)
AC_Z = (0.24, 0.80)
FAN_C = (AC_X[0] + 0.30, (AC_Z[0] + AC_Z[1]) * 0.5)
FAN_R = 0.215
RINGS = (0.075, 0.14, 0.205)
RING_W = 0.008
RAIL_X = ((AC_X[0] + 0.08, AC_X[0] + 0.12), (AC_X[1] - 0.12, AC_X[1] - 0.08))
ARM_Y = (FACE, FACE + 0.42)
ARM_Z = (0.20, AC_Z[0])
STRUT = ((FACE, 0.02), (FACE + 0.34, 0.205))
STRUT_W, PIPE_R, CABLE_R, DRAIN_R = 0.035, 0.0225, 0.006, 0.008
PIPE = ((AC_X[0], FACE + 0.22, 0.66), (0.16, FACE + 0.22, 0.66), (0.16, FACE - 0.01, 0.66))
DRAIN = ((0.5, FACE + 0.16, AC_Z[0]), (0.5, FACE + 0.16, 0.04))
# down the wall beside the window, out over the sill's end and down onto the unit's top
CABLE = ((1.115, FACE + 0.007, 3.05), (1.115, FACE + 0.007, 0.96), (1.115, FACE + 0.24, 0.96), (1.0, FACE + 0.24, 0.96),
         (1.0, FACE + 0.24, AC_Z[1]))

WALL = "#cbc4b2"     # off-white distemper on cement plaster, a few monsoons old (k3_kit_01, k3_kit_08)
BAND = "#7a97ac"     # the faded, chalked blue of the fascia (k3_kit_01; the family's blue_band trim)
SCREED = "#a7a196"   # the band's cement top
CEMENT = "#9c978e"   # the bare cement sill
ALU = "#a9aaa5"      # anodised aluminium
GLASS = "#3c4544"    # tinted glass over an office
CURTAIN = "#7a5a3e"  # a brown curtain (k3_kit_01)
BLIND = "#b3ac9c"    # a pale vertical blind (k3_kit_08)
BODY = "#d8d3c5"     # the cream powder coat of an outdoor unit (k3_kit_08)
FAN = "#3f403d"
GUARD = "#4b4c48"
RAIL = "#4c4d49"     # grey enamel angle iron
TAPE = "#c9c6bb"     # white PVC insulation tape
GREY_PVC = "#8e8f8a" # the conduit
BLACK = "#3d3c3a"    # cable and drain hose (the base colour floor #383735 and up)


def cells():
    """The wall cells between the fins, x0..x1 each."""
    e = [-HW, FINS[0] - FT, FINS[0] + FT, FINS[1] - FT, FINS[1] + FT, FINS[2] - FT, FINS[2] + FT, HW]
    return [(e[0], e[1]), (e[2], e[3]), (e[4], e[5]), (e[6], e[7])]


def wall_cells(b, c, m):
    """The wall face between the fins: the two outer half cells blank, the two middle cells round their openings."""
    up = (0, 1, 0)
    for i, (x0, x1) in enumerate(cells()):
        if i in (1, 2):
            ox0, ox1 = OPEN[i - 1]
            k2.face(b, [(x0, FACE, 0.0), (x1, FACE, 0.0), (x1, FACE, OZ0), (x0, FACE, OZ0)], up, m, c)
            k2.face(b, [(x0, FACE, OZ1), (x1, FACE, OZ1), (x1, FACE, BAND_Z), (x0, FACE, BAND_Z)], up, m, c)
            k2.face(b, [(x0, FACE, OZ0), (ox0, FACE, OZ0), (ox0, FACE, OZ1), (x0, FACE, OZ1)], up, m, c)
            k2.face(b, [(ox1, FACE, OZ0), (x1, FACE, OZ0), (x1, FACE, OZ1), (ox1, FACE, OZ1)], up, m, c)
        else:
            k2.face(b, [(x0, FACE, 0.0), (x1, FACE, 0.0), (x1, FACE, BAND_Z), (x0, FACE, BAND_Z)], up, m, c)


def sash_frame(b, lod, x0, x1, z0, z1, y0, y1, c):
    keep = ("+y", "-x", "+x", "top", "bottom") if lod == 0 else ("+y",)
    gx0, gx1, gz0, gz1 = x0 + SASH, x1 - SASH, z0 + SASH, z1 - SASH
    k2.box(b, x0, x1, y0, y1, z0, gz0, "kit_metal", c, keep=keep)
    k2.box(b, x0, x1, y0, y1, gz1, z1, "kit_metal", c, keep=keep)
    k2.box(b, x0, gx0, y0, y1, gz0, gz1, "kit_metal", c, keep=keep)
    k2.box(b, gx1, x1, y0, y1, gz0, gz1, "kit_metal", c, keep=keep)
    return gx0, gx1, gz0, gz1


def window(b, lod, k, cs):
    """Opening k: reveals, sill, frame, transom, two sashes on two tracks and the panes."""
    wall_c, cem_c, alu_c, glass_c, cur_c, bl_c = cs
    MW, MS, MM, MG = "kit_masonry", "kit_structure", "kit_metal", "kit_glass"
    ox0, ox1 = OPEN[k]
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
    fx0, fx1, fz0, fz1 = ox0 + FR, ox1 - FR, OZ0 + FR, OZ1 - FR
    y1, y0 = REVEAL, REVEAL - FR_D
    for (a0, a1, c0, c1) in ((ox0, ox1, OZ0, fz0), (ox0, ox1, fz1, OZ1), (ox0, fx0, fz0, fz1), (fx1, ox1, fz0, fz1)):
        k2.face(b, [(a0, y1, c0), (a1, y1, c0), (a1, y1, c1), (a0, y1, c1)], (0, 1, 0), MM, alu_c)
    if lod == 0:
        k2.face(b, [(fx0, y0, fz0), (fx0, y1, fz0), (fx0, y1, fz1), (fx0, y0, fz1)], (1, 0, 0), MM, alu_c)
        k2.face(b, [(fx1, y0, fz0), (fx1, y1, fz0), (fx1, y1, fz1), (fx1, y0, fz1)], (-1, 0, 0), MM, alu_c)
        k2.face(b, [(fx0, y0, fz1), (fx1, y0, fz1), (fx1, y1, fz1), (fx0, y1, fz1)], (0, 0, -1), MM, alu_c)
        k2.face(b, [(fx0, y0, fz0), (fx1, y0, fz0), (fx1, y1, fz0), (fx0, y1, fz0)], (0, 0, 1), MM, alu_c)
    # the transom, then the fixed top light's glass
    tz0, tz1 = TRANSOM - BAR / 2, TRANSOM + BAR / 2
    keep = ("+y", "top", "bottom") if lod == 0 else ("+y",)
    k2.box(b, fx0, fx1, y0 + 0.006, y1 - 0.01, tz0, tz1, MM, alu_c, keep=keep)
    top_c = bl_c if k == 1 else glass_c
    k2.face(b, [(fx0, TOP_GLASS_Y, tz1), (fx1, TOP_GLASS_Y, tz1), (fx1, TOP_GLASS_Y, fz1), (fx0, TOP_GLASS_Y, fz1)], (0, 1, 0), MG, top_c)
    # two sashes: the left on the front track, the right on the back track; they overlap 4 cm at the middle
    mx = (ox0 + ox1) * 0.5
    sashes = [(fx0, mx + 0.02, SASH_Y[0], cur_c if k == 0 else glass_c), (mx - 0.02, fx1, SASH_Y[1], bl_c if k == 1 else glass_c)]
    for (a0, a1, (sy0, sy1), gc) in sashes:
        gx0, gx1, gz0, gz1 = sash_frame(b, lod, a0, a1, fz0, tz0, sy0, sy1, alu_c)
        gy = (sy0 + sy1) * 0.5
        k2.face(b, [(gx0, gy, gz0), (gx1, gy, gz0), (gx1, gy, gz1), (gx0, gy, gz1)], (0, 1, 0), MG, gc)


def clutter(b, lod):
    """The split AC's outdoor unit under window 1 on its brackets, its pipe pair and drain; the conduit under the band
    and the unit's cable down from it."""
    body, fan, guard = common.hex_srgb(BODY), common.hex_srgb(FAN), common.hex_srgb(GUARD)
    rail, tape, cab, pvc = common.hex_srgb(RAIL), common.hex_srgb(TAPE), common.hex_srgb(BLACK), common.hex_srgb(GREY_PVC)
    MB, MP = "metal_painted", "plastic_moulded"
    x0, x1 = AC_X
    y0, y1 = AC_Y
    z0, z1 = AC_Z
    keep = ("+y", "-y", "-x", "+x", "top", "bottom") if lod == 0 else ("+y", "-x", "+x", "top", "bottom")
    k2.box(b, x0, x1, y0, y1, z0, z1, MB, body, keep=keep)
    for (rx0, rx1) in RAIL_X:
        k2.box(b, rx0, rx1, ARM_Y[0], ARM_Y[1], ARM_Z[0], ARM_Z[1], MB, rail,
               keep=("+y", "-x", "+x", "bottom") if lod < 2 else ("+y", "bottom"))
        if lod < 2:
            k2ac.strut(b, STRUT[0], STRUT[1], (rx0 + rx1) * 0.5, STRUT_W, MB, rail)
    seg = (32, 16, 12)[lod]
    k2ac.disc(b, FAN_C[0], FAN_C[1], FAN_R, y1 + 0.002, seg, MB, fan)
    # the PVC casing runs the whole bay at every level (it reads as a line under the band at 10 m), one length per
    # cell from pier to pier (it passes through the piers; a 3.6 m long tube unwraps into strips the packer lays
    # across the atlas's diagonal, which left round 2's first bake at 16 percent fill)
    for (cx0, cx1) in cells():
        k2.box(b, cx0, cx1, FACE, FACE + CASING[1], CASING[2] - CASING[0] / 2, CASING[2] + CASING[0] / 2, MP, pvc,
               keep=("+y", "top", "bottom") if lod < 2 else ("+y",))
    if lod == 2:
        return
    if lod == 0:
        for r in RINGS:
            k2ac.annulus(b, FAN_C[0], FAN_C[1], r - RING_W * 0.5, r + RING_W * 0.5, y1 + 0.012, seg, MB, guard)
        for kk in range(4):
            t = math.pi * 0.25 + kk * math.pi * 0.5
            hw = 0.004
            ux, uz = math.cos(t), math.sin(t)
            px, pz = -uz * hw, ux * hw
            a = (FAN_C[0] + ux * 0.03, FAN_C[1] + uz * 0.03)
            c = (FAN_C[0] + ux * FAN_R, FAN_C[1] + uz * FAN_R)
            b.add([(a[0] + px, y1 + 0.011, a[1] + pz), (c[0] + px, y1 + 0.011, c[1] + pz),
                   (c[0] - px, y1 + 0.011, c[1] - pz), (a[0] - px, y1 + 0.011, a[1] - pz)], [(0, 1, 2, 3)], MB, guard, False)
            k2ac._face_out(b, 1, (0, 1, 0))
    k2ac.tube(b, PIPE, PIPE_R, 8 if lod == 0 else 6, MP, tape)
    if lod == 0:
        # the drain hose and the cable on LOD0 only: at LOD1 a 4 sided 6 mm cable 2 m long unwrapped into islands that
        # spanned the whole atlas (round 2's second bake, 16 percent fill), and from 30 m they are under a pixel
        k2ac.tube(b, DRAIN, DRAIN_R, 6, MP, cab)
        k2ac.tube(b, CABLE, CABLE_R, 6, MP, cab)


def build_lod(lod, mats, extra=None, kind=KIND):
    """One level of the bay; `extra(b, lod)` adds a variant's parts (k3_window_band_pipe)."""
    b = common.Builder()
    wall_c, band_c, scr_c, cem_c = common.hex_srgb(WALL), common.hex_srgb(BAND), common.hex_srgb(SCREED), common.hex_srgb(CEMENT)
    alu_c, glass_c, cur_c, bl_c = common.hex_srgb(ALU), common.hex_srgb(GLASS), common.hex_srgb(CURTAIN), common.hex_srgb(BLIND)
    MW, MS = "kit_masonry", "kit_structure"
    # the band: the screed top, the fascia, the soffit; its ends run on into the neighbours
    zn = H - BAND_FALL
    k2.face(b, [(-HW, FACE, H), (HW, FACE, H), (HW, BAND_Y, zn), (-HW, BAND_Y, zn)], (0, -0.02, 1), MS, scr_c)
    k2.face(b, [(-HW, BAND_Y, BAND_Z), (HW, BAND_Y, BAND_Z), (HW, BAND_Y, zn), (-HW, BAND_Y, zn)], (0, 1, 0), MS, band_c)
    k2.face(b, [(-HW, FACE, BAND_Z), (HW, FACE, BAND_Z), (HW, BAND_Y, BAND_Z), (-HW, BAND_Y, BAND_Z)], (0, 0, -1), MS, band_c)
    k2.box(b, -HW, HW, BAND_Y - LIP[0], BAND_Y, BAND_Z - LIP[1], BAND_Z, MS, band_c,
           keep=("+y", "-y", "bottom") if lod < 2 else ("+y", "bottom"))
    wall_cells(b, wall_c, MW)
    for fx in FINS:
        keep = ("+y", "-x", "+x") if lod < 2 else ("+y",)
        k2.box(b, fx - FT, fx + FT, FACE, FIN_Y, 0.0, BAND_Z + 0.005, MW, wall_c, keep=keep)
    for k in range(2):
        window(b, lod, k, (wall_c, cem_c, alu_c, glass_c, cur_c, bl_c))
    clutter(b, lod)
    if extra:
        extra(b, lod)
    return b.make("%s_LOD%d" % (kind, lod), mats)


def main():
    common.reset()
    mats = common.materials(MATS)
    for lod in range(3):
        build_lod(lod, mats)
    common.front((0.0, FACE + 1.0, 1.8))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
