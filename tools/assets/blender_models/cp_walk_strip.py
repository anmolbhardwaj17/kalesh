# The floor of one Connaught Place colonnade interval (P2-836, CP kit 1; harness/design/areas/cp_kit_sheet.md piece 2
# "Floor flags", photos cp_kit_27 and cp_kit_04): grey stone flags (#918b7a) framed by pale joint bands about 0.1 m
# wide, 2.3 m along the face (one column interval) by 4.1 m: the 3.5 m walk from the shop face to the column axis
# plus 0.6 m past it, so the column's 1.1 m plinth stands wholly on the floor (cp_kit_27 and cp_kit_29: the flags run
# under the columns to the step; the step and kerb are the trial ground's, P2-849). Pale bands cross the walk at each
# column (half a band at each end, so two strips side by side make one 0.1 m band) and halfway between; along the
# walk they run at the shop face, halfway out, on the column line and at the road edge. Each flag is about 1.05 by
# 1.65 m (the sheet's 0.9 by 1.8 m read by eye). The kit places it under each cp_colonnade_bay (kits.json `cp`).
# Blender space: +Z up, +Y toward the road (the model's front), the origin on the walk at the strip's centre. The top
# stands 10 mm proud of the ground so a placed strip never fights the ground under it; the column's plinth sits in it.
#   blender -b --factory-startup -P tools/assets/blender_models/cp_walk_strip.py -- <out.glb>
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "cp_walk_strip"
FLAG = "#918b7a"     # stone floor, cp_kit_sheet.md "Base colours"
BAND = "#b4ae9f"     # the pale joint bands (cp_kit_27: a lighter, smoother stone; read by eye, 25 levels over FLAG)
HALF_X = 1.15
HALF_Y = 2.05       # 4.1 m deep: the strip's centre is 2.05 m out from the shop face
AXIS_Y = 1.45       # the column axis, 3.5 m out from the shop face
TOP = 0.01
BAND_W = 0.10
# band centres: across the walk (x) and along it (y: shop face, mid walk, column axis, road edge)
BANDS_X = [-HALF_X, 0.0, HALF_X]
BANDS_Y = [-HALF_Y, -0.3, AXIS_Y, HALF_Y]
# (P2-836) each flag a shade apart, as the photos show: a fixed list, so the strip is the same on every run
SHADES = [1.0, 0.96, 1.03, 0.98, 1.02, 0.95, 1.04, 0.99]


def spans(centres, half):
    """Cuts of [-half, half] into band and flag pieces: [(a, b, is_band)]."""
    cuts = []
    for c in centres:
        cuts.append((max(-half, c - BAND_W / 2), min(half, c + BAND_W / 2)))
    out = []
    x = -half
    for a, b in cuts:
        if a > x + 1e-6:
            out.append((x, a, False))
        out.append((a, b, True))
        x = b
    if x < half - 1e-6:
        out.append((x, half, False))
    return out


def build_lod(lod, mats):
    b = common.Builder()
    m = "kit_stone"
    flag = common.hex_srgb(FLAG)
    band = common.hex_srgb(BAND)
    if lod == 2:
        # far: one quad in the flag's mean tone with the bands in it
        mean = tuple(f * 0.85 + g * 0.15 for f, g in zip(flag, band))
        b.quad((-HALF_X, -HALF_Y, TOP), (HALF_X, -HALF_Y, TOP), (HALF_X, HALF_Y, TOP), (-HALF_X, HALF_Y, TOP), m, mean)
        return b.make("%s_LOD%d" % (KIND, lod), mats)
    k = 0
    for x0, x1, bx in spans(BANDS_X, HALF_X):
        for y0, y1, by in spans(BANDS_Y, HALF_Y):
            if bx or by:
                c = band
            else:
                s = SHADES[k % len(SHADES)]
                k += 1
                c = tuple(min(1.0, v * s) for v in flag)
            b.quad((x0, y0, TOP), (x1, y0, TOP), (x1, y1, TOP), (x0, y1, TOP), m, c)
    # the 10 mm edge on the road side (the kerb and step of P2-849 meet it)
    b.quad((-HALF_X, HALF_Y, 0.0), (-HALF_X, HALF_Y, TOP), (HALF_X, HALF_Y, TOP), (HALF_X, HALF_Y, 0.0), m, band)
    return b.make("%s_LOD%d" % (KIND, lod), mats)


def main():
    common.reset()
    mats = common.materials(["kit_stone"])
    for lod in range(3):
        build_lod(lod, mats)
    common.front((0.0, HALF_Y + 0.5, 0.2))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
