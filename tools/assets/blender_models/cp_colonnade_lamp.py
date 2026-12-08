# The Connaught Place colonnade lamp (P2-1011, P2-1034; harness/design/areas/cp_kit_sheet.md, photos cp_kit_25 and
# cp_kit_27, 2021-03-09): the ceiling fitting of the colonnade walk, one in each bay or two, about midway between the
# shop face and the column line. A caged well glass fitting: a round cast canopy screwed to the ceiling slab, a short
# stem with a lock nut, a bright silver cast aluminium body that flares to a deep guard ring with a ring of bolts, and
# under it a deep clear prismatic glass dome (about a hand span, 0.175 m) inside a cast guard cage of bars meeting at a
# boss under the dome. About 0.33 m deep and 0.34 m across (the walk's ceiling is 4.95 m over the walk,
# cp_colonnade_bay.py; in cp_kit_25 the nearest fitting spans about a seventh of the 2.3 m interval). The bake recipe
# (bake_recipes/cp_colonnade_lamp.py) builds the high from the same PROFILE, with the bolts and all eight cage bars.
# It hangs under the ceiling (the intake's ceiling pivot): Blender space +Z up, the origin at the mount's centre on the
# ceiling face, the body below it (z negative), the front toward +Y (the road side).
#   blender -b --factory-startup -P tools/assets/blender_models/cp_colonnade_lamp.py -- <out.glb>
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "cp_colonnade_lamp"
# the paint of the cast parts: the bright silver of the fitting in cp_kit_25 (cast aluminium, sprayed silver, dulled)
GREY = "#bfc0bb"
GLASS = "#c9cac4"
# [radius, z] from the ceiling down: canopy, stem, nut, body flaring to the deep guard ring (metal); then the glass dome
# (the hex nut under the stem is in the high only: METAL rows 4 to 5 run from the stem into the body's flare)
METAL = [(0.062, 0.0), (0.062, -0.026), (0.052, -0.034), (0.016, -0.036), (0.016, -0.07), (0.06, -0.09),
         (0.125, -0.103), (0.162, -0.112), (0.17, -0.118), (0.17, -0.14), (0.15, -0.143)]
DOME = [(0.15, -0.143), (0.153, -0.18), (0.145, -0.228), (0.122, -0.268), (0.08, -0.298), (0.0, -0.318)]
DEPTH = 0.33
# the guard cage: bars over the dome, standing CAGE_OFF off it, from the guard ring to the boss under the dome
CAGE_OFF = 0.014
CAGE_BARS = [4, 4, 0]
CAGE_HIGH = 8
BOSS = (0.028, -0.33)
# per level: segments round, and which profile rows stay (all at 0)
SEG = [20, 10, 6]
KEEP = [None, [0, 1, 3, 4, 7, 9, 10], [0, 3, 4, 7, 9, 10]]
DOME_KEEP = [None, [0, 2, 4, 5], [0, 3, 5]]


def cage_path(a, steps):
    """One cage bar at angle `a`: from under the guard ring, over the dome CAGE_OFF out, into the boss under its tip."""
    pts = [(0.162 * math.cos(a), 0.162 * math.sin(a), -0.138)]
    for i in range(1, steps):
        k = (i / steps) * (len(DOME) - 1)
        i0 = min(int(k), len(DOME) - 2)
        f = k - i0
        r = DOME[i0][0] + (DOME[i0 + 1][0] - DOME[i0][0]) * f
        z = DOME[i0][1] + (DOME[i0 + 1][1] - DOME[i0][1]) * f
        # out along the dome's normal (about the bisector of out and down)
        w = i / steps
        pts.append(((r + CAGE_OFF * (1.0 - w)) * math.cos(a), (r + CAGE_OFF * (1.0 - w)) * math.sin(a), z - CAGE_OFF * w))
    pts.append((BOSS[0] * math.cos(a), BOSS[0] * math.sin(a), BOSS[1]))
    return pts


def bar(b, pts, r, sides, mat, col):
    """A thin bar along a polyline: a ring of `sides` at each point square to the path, open ends."""
    verts = []
    for i, p in enumerate(pts):
        q0 = pts[max(0, i - 1)]
        q1 = pts[min(len(pts) - 1, i + 1)]
        t = [q1[k] - q0[k] for k in range(3)]
        tl = math.sqrt(sum(c * c for c in t)) or 1.0
        t = [c / tl for c in t]
        # the side vector: across the bar's plane (the plane holds the axis), then the one square to both
        rad = math.atan2(p[1], p[0]) if abs(p[0]) + abs(p[1]) > 1e-6 else 0.0
        s1 = (-math.sin(rad), math.cos(rad), 0.0)
        s2 = (t[1] * s1[2] - t[2] * s1[1], t[2] * s1[0] - t[0] * s1[2], t[0] * s1[1] - t[1] * s1[0])
        for j in range(sides):
            a = 2.0 * math.pi * j / sides
            verts.append(tuple(p[k] + (s1[k] * math.cos(a) + s2[k] * math.sin(a)) * r for k in range(3)))
    faces = []
    for i in range(len(pts) - 1):
        for j in range(sides):
            j2 = (j + 1) % sides
            faces.append((i * sides + j, i * sides + j2, (i + 1) * sides + j2, (i + 1) * sides + j))
    b.add(verts, faces, mat, col, True)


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
    n = CAGE_BARS[lod]
    if lod == 0:
        # the cast boss the cage bars meet in, under the dome's tip (level 1 keeps the bars' ends; the bake draws it)
        bx, bz = BOSS
        lathe(b, [(bx * 0.6, bz + 0.008), (bx, bz + 0.004), (bx, bz - 0.004), (0.0, bz - 0.012)], 6, "metal_painted_grey", common.hex_srgb(GREY))
    for k in range(n):
        bar(b, cage_path(2.0 * math.pi * (k + 0.5) / n, 3 if lod == 0 else 2), 0.005, 3, "metal_painted_grey", common.hex_srgb(GREY))
    return b.make("%s_LOD%d" % (KIND, lod), mats)


def main():
    common.reset()
    mats = common.materials(["metal_painted_grey", "emit_lamp_head"])
    for lod in range(3):
        build_lod(lod, mats)
    # the collision: an octagonal hull round the fitting, from the ceiling to the dome's foot
    pts = []
    for z, r in ((0.0, 0.062), (-0.112, 0.17), (-0.18, 0.168), (-DEPTH, 0.06)):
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
