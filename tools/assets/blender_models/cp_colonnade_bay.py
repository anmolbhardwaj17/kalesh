# One Connaught Place colonnade interval overhead (P2-836, CP kit 1; harness/design/areas/cp_kit_sheet.md piece 2,
# photos cp_kit_04, cp_kit_27, cp_kit_26, cp_kit_25): the beam on the column line, a cross beam to the shop face, the
# flat walk ceiling and the strip of wall over the shop front, all whitewashed lime plaster. The kit places it once per
# 2.3 m column interval with a cp_column at each end of its beam and a cp_walk_strip under it (kits.json `cp`).
# It hangs on the shop face like a facade piece (the asset library's wall bay pivot): Blender space +Z up, +Y toward
# the road (the model's front), the origin on the shop face at the foot of the wall strip, 4.10 m over the walk; x
# along the face, -1.15 to 1.15 m; the column axis 3.5 m out (cp_kit_sheet.md "Walk depth"). Heights below are over
# the walk; the model subtracts FOOT.
#   beam        on the capitals: 4.30 to 5.30 m (the sheet's 0.9 m beam plus the upper floor's slab), 0.75 m deep
#   cross beam  one per interval at its -x end (the neighbour's +x end is its own -x), 0.30 m wide, underside 4.60 m
#   ceiling     the slab's underside at 4.95 m, between the beam and the shop face
#   wall        the shop face over the front's fascia (fascia top 4.10 m, cp_shop_front of P2-839) up to the ceiling
#   blender -b --factory-startup -P tools/assets/blender_models/cp_colonnade_bay.py -- <out.glb>
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "cp_colonnade_bay"
WASH = "#c8c3be"
HALF = 1.15          # half the 2.3 m column interval
FOOT = 4.10          # the origin's height over the walk (the fascia top of the shop front)
AXIS = 3.5           # column axis, out from the shop face toward the road
FACE = 0.0           # the shop face
BEAM_D = 0.375       # half the beam's depth
BEAM_Z = (4.30 - FOOT, 5.30 - FOOT)
CROSS_W = 0.15       # half the cross beam's width
CROSS_Z = 4.60 - FOOT
CEIL_Z = 4.95 - FOOT
WALL_Z = 4.10 - FOOT


def build_lod(lod, mats):
    b = common.Builder()
    col = common.hex_srgb(WASH)
    m = "kit_limewash"
    y0, y1 = AXIS - BEAM_D, AXIS + BEAM_D
    # the beam: front, back (under the ceiling), soffit and top; its ends run on into the neighbours
    b.box(-HALF, HALF, y0, y1, BEAM_Z[0], BEAM_Z[1], m, col, skip=("-x", "+x"))
    # the ceiling slab's underside, between the shop face and the beam's back
    b.quad((-HALF, FACE, CEIL_Z), (-HALF, y0, CEIL_Z), (HALF, y0, CEIL_Z), (HALF, FACE, CEIL_Z), m, col)
    # the wall over the shop front, facing the road
    b.quad((-HALF, FACE, WALL_Z), (HALF, FACE, WALL_Z), (HALF, FACE, CEIL_Z), (-HALF, FACE, CEIL_Z), m, col)
    if lod < 2:
        # the cross beam at the -x end, from the shop face to the beam
        b.box(-HALF - CROSS_W, -HALF + CROSS_W, FACE, y0, CROSS_Z, CEIL_Z, m, col, skip=("top", "-y", "+y"))
    return b.make("%s_LOD%d" % (KIND, lod), mats)


def main():
    common.reset()
    mats = common.materials(["kit_limewash"])
    for lod in range(3):
        build_lod(lod, mats)
    common.front((0.0, AXIS + 0.6, 0.7))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
