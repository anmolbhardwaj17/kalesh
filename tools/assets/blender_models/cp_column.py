# The Connaught Place Tuscan column (P2-836, CP kit 1; harness/design/areas/cp_kit_sheet.md piece 1, photos cp_kit_27,
# cp_kit_04, cp_kit_28, cp_kit_29): whitewashed lime plaster over brick. From the ground up:
#   plinth   1.1 m square, 0.16 m high (with the base mouldings 0.3 m, the sheet's number)
#   base     a torus (0.47 m at its belly) and a fillet, then the apophyge into the shaft
#   shaft    0.70 m at the foot, straight for its first third, tapering to 0.85 of that under the capital
#   capital  astragal bead and fillet, the neck, the echinus (a quarter round out to 0.42 m), the abacus 0.9 m square
#   top      4.30 m (plinth foot to the top of the abacus; the beam of the colonnade bay sits on it)
# Built here as the game mesh (three levels of detail, a convex hull, the front marker); the bake recipe
# tools/assets/bake_recipes/cp_column.py builds the dense high from the same profile (PROFILE below).
#   blender -b --factory-startup -P tools/assets/blender_models/cp_column.py -- <out.glb>
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "cp_column"
WASH = "#c8c3be"  # lime plaster whitewash, cp_kit_sheet.md "Base colours"
PLINTH = 0.55     # half of the 1.1 m plinth
PLINTH_H = 0.16
ABACUS = 0.45     # half of the 0.9 m abacus
ABACUS_Z = 4.17
TOP = 4.30
R0 = 0.35         # shaft radius at the foot (0.70 m)
R1 = 0.2975       # under the astragal (0.85 of the foot)


def shaft(z):
    """The shaft's radius at height z: straight for the first third, then an even taper (entasis)."""
    z0, z1 = 0.32, 3.88
    t = max(0.0, (z - z0) / (z1 - z0) - 1.0 / 3.0) * 1.5
    return R0 - (R0 - R1) * min(1.0, t) ** 1.15


def profile(detail):
    """(radius, z) from the plinth top to the abacus foot. detail 0 full, 1 lighter, 2 the far level."""
    if detail == 2:
        return [(0.46, PLINTH_H), (0.35, 0.30), (R1 + 0.01, 3.93), (0.42, ABACUS_Z)]
    torus = 6 if detail == 0 else 3
    pts = []
    # lower torus: a half round of 0.055 m standing out to 0.47 m
    for k in range(torus + 1):
        a = -math.pi / 2 + math.pi * k / torus
        pts.append((0.415 + 0.055 * math.cos(a), 0.215 + 0.055 * math.sin(a)))
    pts.append((0.40, 0.27))     # fillet
    pts.append((0.40, 0.285))
    # the apophyge: a cove into the shaft
    cove = 4 if detail == 0 else 2
    for k in range(1, cove + 1):
        a = math.pi / 2 * k / cove
        pts.append((R0 + 0.05 * (1 - math.sin(a)), 0.285 + 0.045 * (1 - math.cos(a))))
    rows = [1.5, 2.3, 3.0, 3.55] if detail == 0 else [1.5, 2.7]
    for z in rows:
        pts.append((shaft(z), z))
    pts.append((shaft(3.86), 3.86))
    # astragal bead (0.02 m round) and fillet
    bead = 4 if detail == 0 else 2
    for k in range(bead + 1):
        a = -math.pi / 2 + math.pi * k / bead
        pts.append((R1 + 0.006 + 0.022 * math.cos(a), 3.89 + 0.022 * math.sin(a)))
    pts.append((R1 + 0.012, 3.915))
    pts.append((R1 + 0.012, 3.93))
    pts.append((R1 + 0.002, 3.94))
    # the neck, then the echinus: a quarter round out to 0.42 m under the abacus
    pts.append((R1 + 0.002, 4.04))
    ech = 5 if detail == 0 else 2
    for k in range(1, ech + 1):
        a = math.pi / 2 * k / ech
        pts.append((R1 + 0.002 + (0.42 - R1 - 0.002) * math.sin(a), 4.04 + (ABACUS_Z - 0.005 - 4.04) * (1 - math.cos(a))))
    pts.append((0.42, ABACUS_Z))
    return pts


def build_lod(lod, mats):
    b = common.Builder()
    col = common.hex_srgb(WASH)
    seg = [28, 16, 8][lod]
    b.box(-PLINTH, PLINTH, -PLINTH, PLINTH, 0.0, PLINTH_H, "kit_limewash", col, skip=("bottom",))
    b.lathe(profile(lod), seg, "kit_limewash", col, phase=math.pi / seg)
    b.box(-ABACUS, ABACUS, -ABACUS, ABACUS, ABACUS_Z, TOP, "kit_limewash", col)
    return b.make("%s_LOD%d" % (KIND, lod), mats)


def main():
    common.reset()
    mats = common.materials(["kit_limewash"])
    for lod in range(3):
        build_lod(lod, mats)
    p, a = PLINTH, ABACUS
    pts = [(-p, -p, 0), (p, -p, 0), (p, p, 0), (-p, p, 0), (-a, -a, TOP), (a, -a, TOP), (a, a, TOP), (-a, a, TOP)]
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    common.hull("%s-convcolonly" % KIND, pts, faces)
    common.front((0.0, 0.6, 1.2))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
