# The Connaught Place colonnade lamp (P2-1011; harness/design/areas/cp_kit_sheet.md, photos cp_kit_25 and cp_kit_27,
# 2021-03-09): the ceiling fitting of the colonnade walk, one in each bay or two, about midway between the shop face and
# the column line. A well glass fitting: a round cast canopy screwed to the ceiling slab, a short stem with a lock nut,
# a grey cast aluminium housing that flares to a guard ring, and under it a clear prismatic glass dome over the lamp.
# About 0.32 m deep and 0.33 m across (the walk's ceiling is 4.95 m over the walk, cp_colonnade_bay.py; in cp_kit_25 the
# nearest fitting spans about a seventh of the 2.3 m interval). The bake recipe (bake_recipes/cp_colonnade_lamp.py)
# builds the high from the same PROFILE.
# It hangs under the ceiling (the intake's ceiling pivot): Blender space +Z up, the origin at the mount's centre on the
# ceiling face, the body below it (z negative), the front toward +Y (the road side).
#   blender -b --factory-startup -P tools/assets/blender_models/cp_colonnade_lamp.py -- <out.glb>
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "cp_colonnade_lamp"
# the paint of the cast parts: the grey of the fittings in cp_kit_25 (a light aluminium grey, dulled)
GREY = "#a9a8a3"
GLASS = "#c9cac4"
# [radius, z] from the ceiling down: canopy, stem, housing to the guard ring (metal); then the glass dome
METAL = [(0.058, 0.0), (0.058, -0.03), (0.05, -0.038), (0.016, -0.04), (0.016, -0.092), (0.026, -0.096),
         (0.026, -0.104), (0.05, -0.112), (0.11, -0.135), (0.15, -0.162), (0.168, -0.172), (0.168, -0.188), (0.142, -0.19)]
DOME = [(0.142, -0.19), (0.144, -0.225), (0.134, -0.262), (0.11, -0.29), (0.07, -0.31), (0.0, -0.318)]
DEPTH = 0.318
# per level: segments round, and which profile rows stay (all at 0)
SEG = [20, 10, 6]
KEEP = [None, [0, 1, 3, 4, 7, 9, 10, 11, 12], [0, 3, 4, 9, 11, 12]]
DOME_KEEP = [None, [0, 2, 4, 5], [0, 3, 5]]


def lathe(b, prof, seg, mat, col):
    """A turned part, closed where the radius is 0 (one point on the axis); faces point out down the profile."""
    verts = []
    rings = []
    for r, z in prof:
        if r <= 1e-6:
            rings.append([len(verts)])
            verts.append((0.0, 0.0, z))
        else:
            ring = []
            for j in range(seg):
                a = 2.0 * math.pi * j / seg
                ring.append(len(verts))
                verts.append((r * math.cos(a), r * math.sin(a), z))
            rings.append(ring)
    faces = []
    for a, c in zip(rings, rings[1:]):
        if len(c) == 1:
            for j in range(seg):
                faces.append((a[j], c[0], a[(j + 1) % seg]))
        else:
            for j in range(seg):
                j2 = (j + 1) % seg
                faces.append((a[j], c[j], c[j2], a[j2]))
    b.add(verts, faces, mat, col, True)


def rows(prof, keep):
    return prof if keep is None else [prof[i] for i in keep]


def build_lod(lod, mats):
    b = common.Builder()
    lathe(b, rows(METAL, KEEP[lod]), SEG[lod], "metal_painted_grey", common.hex_srgb(GREY))
    lathe(b, rows(DOME, DOME_KEEP[lod]), SEG[lod], "emit_lamp_head", common.hex_srgb(GLASS))
    return b.make("%s_LOD%d" % (KIND, lod), mats)


def main():
    common.reset()
    mats = common.materials(["metal_painted_grey", "emit_lamp_head"])
    for lod in range(3):
        build_lod(lod, mats)
    # the collision: an octagonal hull round the fitting, from the ceiling to the dome's foot
    pts = []
    for z, r in ((0.0, 0.06), (-0.17, 0.17), (-0.19, 0.17), (-DEPTH, 0.08)):
        for k in range(8):
            a = math.pi * k / 4
            pts.append((r * math.cos(a), r * math.sin(a), z))
    faces = [tuple(range(8)), tuple(range(31, 23, -1))]
    for i in range(3):
        for k in range(8):
            k2 = (k + 1) % 8
            faces.append((i * 8 + k, (i + 1) * 8 + k, (i + 1) * 8 + k2, i * 8 + k2))
    common.hull("%s-convcolonly" % KIND, pts, faces)
    common.front((0.0, 0.25, -0.2))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
