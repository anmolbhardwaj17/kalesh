# The rolling shutter of an old city shop bay, rolled up for the day (P2-862, BLENDER_TASKS.md C1; the board
# harness/design/families/K1.md, refs k1_shop_bay: K1-01, K1-09, K1-07, K1-08): a steel shutter box over the shop's
# opening (K1.md: a 2.2 to 2.4 m clear opening, a box of 0.3 m over it), the guide channels down both jambs to the shop
# floor, and the last laths of the curtain hanging under the box with the bottom rail, its two pull handles and the
# padlock hasps at its ends. In the frame of the code shop module (game/world/kits/kit_modules.gd _shop: opening 2.6 m,
# its top 2.55 m, the drum 0.12 to 0.34 m off the shell, a fifth of the curtain left down), so the kit can lay it on
# that bay: Blender +Z up, +Y toward the road, the origin at the opening's foot centre on the building shell, x along
# the face.
#   box        sheet steel, x -1.33 to 1.33 m, z 2.33 to 2.58 m, y 0.12 to 0.37 m, a folded lip along its foot, on two
#              end bracket plates bolted to the wall (y 0)
#   guides     two pressed steel channels 6 cm wide, 5 cm deep, from the floor to the box, screwed to the piers
#   curtain    galvanised laths of 75 mm, each a rolled crest, 0.55 m left down under the box
#   rail       a steel angle along the curtain's foot, two pull handles of bent rod and two hasp plates at its ends
# A new kind with no code model of its own (the code shop draws its drum as a painted box with an image).
#   blender -b --factory-startup -P tools/assets/blender_models/facade_shutter_box.py -- <out.glb>
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from k2_window_bay import face, box  # noqa: E402

KIND = "facade_shutter_box"
BX = 1.33               # half the box's length
BZ = (2.33, 2.58)       # the box's foot and top
BY = (0.12, 0.37)       # its back (on the piers' face) and front
LIPZ = 0.025            # the folded lip along its front foot
BRK_T = 0.006           # an end bracket plate, from the wall (y 0) to the box's front
GX = (1.27, 1.33)       # a guide channel's inner and outer edges (each side)
GY = (0.12, 0.17)
CX = 1.29               # half the curtain's width (its ends run in the guides)
CY = 0.145              # the curtain's plane, in the guides
DOWN = 0.55             # the curtain left down under the box
LATH = 0.075
CREST = 0.012           # a lath's crest, proud of its plane
RAIL = (0.045, 0.04)    # the bottom rail angle: its height and its leg out
HANDLES = (-0.45, 0.45)
HASPS = (-1.15, 1.15)

STEEL = "#8b8c87"       # galvanised steel gone dull (K1-01 shutters)
BOXPAINT = "#6b706a"    # the box's grey enamel
RAILC = "#5c5d59"       # the bottom rail and handles, darker with hands' grime


def build_lod(lod, mats):
    b = common.Builder()
    steel, boxc, railc = common.hex_srgb(STEEL), common.hex_srgb(BOXPAINT), common.hex_srgb(RAILC)
    MP, MM = "kit_paint", "kit_metal"
    full = ("+y", "-x", "+x", "top", "bottom")
    # the box: front, top, foot and ends, and the folded lip
    box(b, -BX, BX, BY[0], BY[1], BZ[0], BZ[1], MP, boxc, keep=full if lod < 2 else ("+y", "top", "bottom"))
    if lod < 2:
        box(b, -BX, BX, BY[1] - 0.012, BY[1] + 0.006, BZ[0] - LIPZ, BZ[0], MP, boxc, keep=("+y", "-y", "-x", "+x", "bottom"))
    # the drum's end brackets: plates bolted to the wall, carrying the box and the drum inside it
    for s in (-1, 1):
        xa, xb = sorted((s * BX, s * (BX + BRK_T)))
        box(b, xa, xb, 0.0, BY[1], BZ[0] - 0.02, BZ[1] + 0.005, MP, boxc,
            keep=("+y", "-x" if s < 0 else "+x", "top", "bottom") if lod < 2 else (("-x",) if s < 0 else ("+x",)))
    # the guides: a U channel open toward the opening (lod 0), a flat face further out
    z0, z1 = 0.0, BZ[0]
    for s in (-1, 1):
        xi, xo = s * GX[0], s * GX[1]
        xa, xb = sorted((xi, xo))
        if lod == 0:
            box(b, xa, xb, GY[0], GY[1], z0, z1, MM, steel, keep=("+y", "-x" if s < 0 else "+x"))
            # the channel's two flanges' inner faces
            face(b, [(xi, GY[1] - 0.004, z0), (xi, GY[1] - 0.004, z1), (xi, GY[0] + 0.004, z1), (xi, GY[0] + 0.004, z0)], (-s, 0, 0), MM, steel)
        else:
            box(b, xa, xb, GY[0], GY[1], z0, z1, MM, steel, keep=("+y",) if lod == 2 else ("+y", "-x", "+x"))
    # the curtain: laths with a crest each (lod 0 and 1), one face far off
    zc0 = BZ[0] - DOWN
    n = int(round(DOWN / LATH))
    if lod == 2:
        face(b, [(-CX, CY, zc0), (CX, CY, zc0), (CX, CY, BZ[0]), (-CX, CY, BZ[0])], (0, 1, 0), MM, steel)
    else:
        for k in range(n):
            za, zb = zc0 + k * LATH, zc0 + (k + 1) * LATH
            zm = (za + zb) * 0.5
            face(b, [(-CX, CY, za), (CX, CY, za), (CX, CY + CREST, zm), (-CX, CY + CREST, zm)], (0, 1, -0.3), MM, steel)
            face(b, [(-CX, CY + CREST, zm), (CX, CY + CREST, zm), (CX, CY, zb), (-CX, CY, zb)], (0, 1, 0.3), MM, steel)
    # the bottom rail: an angle along the foot (its face and its leg's top and foot)
    ry = CY + RAIL[1]
    box(b, -CX, CX, CY - 0.006, ry, zc0 - RAIL[0], zc0, MM, railc, keep=("+y", "top", "bottom") if lod < 2 else ("+y",))
    if lod == 0:
        # the pull handles: a bent rod (a top bar on two legs) standing off the rail
        for hx in HANDLES:
            for lx in (hx - 0.07, hx + 0.07):
                box(b, lx - 0.006, lx + 0.006, ry, ry + 0.045, zc0 - 0.028, zc0 - 0.016, MM, railc, keep=("-x", "+x", "top", "bottom"))
            box(b, hx - 0.076, hx + 0.076, ry + 0.045, ry + 0.057, zc0 - 0.028, zc0 - 0.016, MM, railc, keep=full)
        # the hasp plates at the ends, with their loops
        for hx in HASPS:
            box(b, hx - 0.04, hx + 0.04, ry, ry + 0.006, zc0 - RAIL[0] - 0.05, zc0 - 0.005, MM, railc, keep=full)
            box(b, hx - 0.012, hx + 0.012, ry + 0.006, ry + 0.03, zc0 - RAIL[0] - 0.045, zc0 - RAIL[0] - 0.035, MM, railc, keep=full)
    b.make("%s_LOD%d" % (KIND, lod), mats)


def main():
    common.reset()
    mats = common.materials(["kit_paint", "kit_metal"])
    for lod in range(3):
        build_lod(lod, mats)
    common.front((0.0, BY[1] + 0.8, 1.6))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
