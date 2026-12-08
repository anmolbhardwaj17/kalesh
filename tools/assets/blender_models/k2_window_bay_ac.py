# The K2 window bay with a split AC's outdoor unit (P2-1047, the AC box variant of k2_window_bay on the same frame;
# the K2 board harness/design/families/K2.md "Air conditioner under a window, 0.8 to 0.9 m wide, 0.55 m high, on a
# bracket", photo k2_kit_10, Preet Vihar 2019-11-06: cream outdoor units hung under the upper windows). The bay is
# tools/assets/blender_models/k2_window_bay.py unchanged; this adds the unit under the sill on two steel angle
# brackets, each an arm under the unit and a strut down to the floor slab's edge, and its insulated pipe pair and cable
# out of its side and into the wall through one hole. Same pivot, frame and axes as the bay (Blender +Z up, +Y the
# road, origin the bay's foot centre on the shell).
#   unit      0.82 by 0.56 by 0.28 m (a 1.5 ton outdoor unit), painted sheet steel, a fan behind a guard of three
#             rings and four spokes, a plain service panel at one end, its foot 0.24 m over the floor line
#   brackets  40 mm steel angles: an arm 0.4 m out from the wall under the unit, a strut from the slab edge band
#   pipes     the copper pair in white insulation tape (45 mm round the pair) and the black power cable (12 mm), out
#             of the unit's end and into the wall at x 1.06 m
# Which bays carry a unit is the kit's call, never every bay (no copy and paste).
#   blender -b --factory-startup -P tools/assets/blender_models/k2_window_bay_ac.py -- <out.glb>
import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
import k2_window_bay as bay  # noqa: E402

KIND = "k2_window_bay_ac"
AC_X = (0.12, 0.94)
AC_Y = (bay.FACE + 0.08, bay.FACE + 0.36)
AC_Z = (0.24, 0.80)
FAN_C = (AC_X[0] + 0.30, (AC_Z[0] + AC_Z[1]) * 0.5)   # the fan's centre (x, z)
FAN_R = 0.215
RINGS = (0.075, 0.14, 0.205)
RING_W = 0.008
RAIL_X = ((AC_X[0] + 0.08, AC_X[0] + 0.12), (AC_X[1] - 0.12, AC_X[1] - 0.08))
ARM_Y = (bay.FACE, bay.FACE + 0.40)   # the arm, bolted to the wall, under the unit
ARM_Z = (0.20, AC_Z[0])
STRUT = ((bay.BAND_Y, 0.06), (bay.FACE + 0.32, 0.205))   # (y, z) from the slab edge band's face to under the arm
STRUT_W = 0.035
PIPE_R, CABLE_R = 0.0225, 0.006
PIPE = ((AC_X[1], bay.FACE + 0.2, 0.6), (1.06, bay.FACE + 0.2, 0.6), (1.06, bay.FACE - 0.01, 0.6))
CABLE = ((AC_X[1], bay.FACE + 0.14, 0.46), (1.02, bay.FACE + 0.14, 0.46), (1.02, bay.FACE - 0.01, 0.46))

BODY = "#d8d3c5"     # the cream powder coat of an outdoor unit (k2_kit_10)
FAN = "#3f403d"      # the dark fan and coil seen through the guard
GUARD = "#4b4c48"    # the guard's black wire, sun greyed
RAIL = "#4c4d49"     # grey enamel angle iron
TAPE = "#c9c6bb"     # white PVC insulation tape, dulled
CABLE_C = "#3d3c3a"  # black power cable (the base colour floor: #383735 and up)


def tube(b, pts, r, seg, mat, col):
    """A tube of `seg` sides along a polyline of axis-aligned runs (a pipe bent at right angles)."""
    for a, c in zip(pts, pts[1:]):
        d = [c[i] - a[i] for i in range(3)]
        ax = max(range(3), key=lambda i: abs(d[i]))
        u, v = [i for i in range(3) if i != ax]
        ring = []
        for p in (a, c):
            for j in range(seg):
                t = 2 * math.pi * j / seg
                q = list(p)
                q[u] += r * math.cos(t)
                q[v] += r * math.sin(t)
                ring.append(tuple(q))
        faces = [(j, (j + 1) % seg, seg + (j + 1) % seg, seg + j) for j in range(seg)]
        b.add(ring, faces, mat, col, True)
        # each side faces away from the run's axis
        mid = [(a[i] + c[i]) * 0.5 for i in range(3)]
        for k in range(len(b.f) - seg, len(b.f)):
            cen = [sum(b.v[q][i] for q in b.f[k]) / 4.0 for i in range(3)]
            out = [cen[i] - mid[i] if i != ax else 0.0 for i in range(3)]
            _orient(b, k, out)


def annulus(b, cx, cz, r0, r1, y, seg, mat, col):
    """A flat ring facing +Y."""
    v = []
    for j in range(seg):
        t = 2 * math.pi * j / seg
        v.append((cx + r0 * math.cos(t), y, cz + r0 * math.sin(t)))
        v.append((cx + r1 * math.cos(t), y, cz + r1 * math.sin(t)))
    faces = []
    for j in range(seg):
        j2 = (j + 1) % seg
        faces.append((2 * j, 2 * j + 1, 2 * j2 + 1, 2 * j2))
    b.add(v, faces, mat, col, False)
    _face_out(b, len(faces), (0, 1, 0))


def disc(b, cx, cz, r, y, seg, mat, col):
    v = [(cx, y, cz)] + [(cx + r * math.cos(2 * math.pi * j / seg), y, cz + r * math.sin(2 * math.pi * j / seg)) for j in range(seg)]
    b.add(v, [(0, 1 + (j + 1) % seg, 1 + j) for j in range(seg)], mat, col, False)
    _face_out(b, seg, (0, 1, 0))


def _face_out(b, n, normal):
    """Turns the last n faces of the builder to face `normal` (flat parts)."""
    for k in range(len(b.f) - n, len(b.f)):
        _orient(b, k, normal)


def _orient(b, k, normal):
    """Turns face k of the builder to face `normal`."""
    f = b.f[k]
    a, c, d = b.v[f[0]], b.v[f[1]], b.v[f[2]]
    e1 = [c[i] - a[i] for i in range(3)]
    e2 = [d[i] - a[i] for i in range(3)]
    cr = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
    if sum(cr[i] * normal[i] for i in range(3)) < 0:
        b.f[k] = tuple(reversed(f))


def strut(b, p0, p1, x, w, mat, col):
    """A square bar of side w from (y, z) p0 to p1 in the plane x (a bracket's diagonal)."""
    dy, dz = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dy, dz)
    ny, nz = -dz / L * w * 0.5, dy / L * w * 0.5
    h = w * 0.5
    v = []
    for (py, pz) in (p0, p1):
        for (sx, sn) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            v.append((x + sx * h, py + sn * ny, pz + sn * nz))
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    b.add(v, faces, mat, col, False)
    mid = (x, (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5)
    for k in range(len(b.f) - 4, len(b.f)):
        cen = [sum(b.v[q][i] for q in b.f[k]) / 4.0 for i in range(3)]
        # out from the bar's axis: drop the part along the bar
        o = [cen[i] - mid[i] for i in range(3)]
        along = (o[1] * dy + o[2] * dz) / (L * L)
        _orient(b, k, (o[0], o[1] - along * dy, o[2] - along * dz))


def add_unit(b, lod):
    body, fan, guard = common.hex_srgb(BODY), common.hex_srgb(FAN), common.hex_srgb(GUARD)
    rail, tape, cab = common.hex_srgb(RAIL), common.hex_srgb(TAPE), common.hex_srgb(CABLE_C)
    MB, MP, MK = "metal_painted", "plastic_moulded", "kit_paint"
    x0, x1 = AC_X
    y0, y1 = AC_Y
    z0, z1 = AC_Z
    keep = ("+y", "-y", "-x", "+x", "top", "bottom") if lod == 0 else ("+y", "-x", "+x", "top", "bottom")
    bay.box(b, x0, x1, y0, y1, z0, z1, MB, body, keep=keep)
    for (rx0, rx1) in RAIL_X:
        bay.box(b, rx0, rx1, ARM_Y[0], ARM_Y[1], ARM_Z[0], ARM_Z[1], MK, rail, keep=("+y", "-x", "+x", "bottom") if lod < 2 else ("+y", "bottom"))
        if lod < 2:
            strut(b, STRUT[0], STRUT[1], (rx0 + rx1) * 0.5, STRUT_W, MK, rail)
    if lod == 2:
        disc(b, FAN_C[0], FAN_C[1], FAN_R, y1 + 0.002, 12, MB, fan)
        return
    seg = 32 if lod == 0 else 16
    disc(b, FAN_C[0], FAN_C[1], FAN_R, y1 + 0.002, seg, MB, fan)
    if lod == 0:
        for r in RINGS:
            annulus(b, FAN_C[0], FAN_C[1], r - RING_W * 0.5, r + RING_W * 0.5, y1 + 0.012, seg, MB, guard)
        for k in range(4):
            t = math.pi * 0.25 + k * math.pi * 0.5
            cx, cz = FAN_C[0] + 0.5 * FAN_R * math.cos(t), FAN_C[1] + 0.5 * FAN_R * math.sin(t)
            hw = 0.004
            # a spoke from the hub to the outer ring, flat on the guard
            ux, uz = math.cos(t), math.sin(t)
            px, pz = -uz * hw, ux * hw
            a = (FAN_C[0] + ux * 0.03, FAN_C[1] + uz * 0.03)
            c = (FAN_C[0] + ux * FAN_R, FAN_C[1] + uz * FAN_R)
            b.add([(a[0] + px, y1 + 0.011, a[1] + pz), (c[0] + px, y1 + 0.011, c[1] + pz),
                   (c[0] - px, y1 + 0.011, c[1] - pz), (a[0] - px, y1 + 0.011, a[1] - pz)], [(0, 1, 2, 3)], MB, guard, False)
            _face_out(b, 1, (0, 1, 0))
        tube(b, PIPE, PIPE_R, 8, MP, tape)
        tube(b, CABLE, CABLE_R, 6, MP, cab)
    else:
        tube(b, PIPE, PIPE_R, 6, MP, tape)


def main():
    common.reset()
    mats = common.materials(["kit_masonry", "kit_structure", "kit_metal", "kit_glass", "kit_paint", "metal_painted", "plastic_moulded"])
    for lod in range(3):
        bay.build_lod(lod, mats, extra=add_unit, kind=KIND)
    common.front((0.0, bay.FACE + 0.8, 1.6))
    common.export(common.out_path())


if __name__ == "__main__":
    main()
