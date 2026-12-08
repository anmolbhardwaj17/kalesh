# High mesh recipe of facade_window_bay, the old city upper window bay (P2-862; tools/assets/bake_blender.py loads it
# and calls build(bpy, np, lod0s)). The game mesh is tools/assets/blender_models/facade_window_bay.py. The dense helpers
# (grid with an opening, plane, cracks, the mesh writer) are the K2 bay's recipe (k2_window_bay.py, P2-966/P2-1047);
# rounded boxes, fbm and chips are cp_column.py's. The relief of a lime plastered brick front a century old, made good
# many times (K1-01, K1-07, 2026-02): a wavier float than the K2 cement render (2 mm over a metre, the brick courses
# telegraphing through), the trowel's grain, a long settlement crack from the lintel's end up the wall and hairlines
# out of the sill's ends, a patch where the old plaster fell and was made good flush but proud by 2 mm at its rim; the
# sandstone sill, lintel, string course, corbels and chhajja softened at their arrises (6 to 10 mm), their edges knocked
# and their faces pitted; the timber leaves' grain and their joints (stiles over rails); the iron bars hammered, never
# straight sawn. Every relief is under 5 mm; where the dirt sits in colour comes from the baked maps
# (tools/assets/wear_blender.py, the kind's table in tools/assets/blender_wear.mjs WEAR_KINDS). Deterministic.
import importlib.util
import math
import os
import sys

sys.dont_write_bytecode = True
SEED = 8621
STEP = 0.005
_HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build(bpy, np, lod0s):
    col = _load("cp_column_recipe", os.path.join(_HERE, "cp_column.py"))
    k2 = _load("k2_window_bay_recipe", os.path.join(_HERE, "k2_window_bay.py"))
    m = _load("facade_window_bay_model", os.path.join(_HERE, "..", "blender_models", "facade_window_bay.py"))
    rng = np.random.default_rng(SEED)
    ext = 0.03
    plaster, stone, slab, timber, iron = [], [], [], [], []

    # the wall face round the opening's surround, run a little past the bay's ends
    jx = m.OX + m.JAMB[0]
    plaster.append(k2.grid(np, -m.HW - ext, m.HW + ext, m.STR_Z - 0.01, m.H + ext, m.FACE, STEP, hole=(-jx, jx, m.SILL_Z[0], m.LIN_Z[1])))
    # the plaster jamb bands (rounded) and the reveals
    for s in (-1, 1):
        xa, xb = sorted((s * m.OX, s * jx))
        plaster.append(col.rounded_box(np, (xa, m.FACE - 0.02, m.SILL_Z[1] - 0.01), (xb, m.FACE + m.JAMB[1], m.LIN_Z[0] + 0.01), 0.006, STEP))
    d = m.FACE - m.REVEAL + 0.004
    plaster.append(k2.plane(np, (-m.OX, m.REVEAL - 0.004, m.OZ0), (0, d, 0), (0, 0, m.OZ1 - m.OZ0), (1, 0, 0), STEP))
    plaster.append(k2.plane(np, (m.OX, m.REVEAL - 0.004, m.OZ0), (0, d, 0), (0, 0, m.OZ1 - m.OZ0), (-1, 0, 0), STEP))
    plaster.append(k2.plane(np, (-m.OX, m.REVEAL - 0.004, m.OZ1), (2 * m.OX, 0, 0), (0, d, 0), (0, 0, -1), STEP))
    stone.append(k2.plane(np, (-m.OX, m.REVEAL - 0.004, m.OZ0), (2 * m.OX, 0, 0), (0, d, 0), (0, 0, 1), STEP))
    # the sandstone: string course, sill, lintel, corbels
    stone.append(col.rounded_box(np, (-m.HW - ext, m.FACE - 0.02, -0.02), (m.HW + ext, m.STR_Y, m.STR_Z), 0.01, STEP, skip_bottom=False))
    stone.append(col.rounded_box(np, (-m.SILL_X, m.FACE - 0.02, m.SILL_Z[0]), (m.SILL_X, m.SILL_Y, m.SILL_Z[1]), 0.008, STEP, skip_bottom=False))
    stone.append(col.rounded_box(np, (-m.LIN_X, m.FACE - 0.02, m.LIN_Z[0]), (m.LIN_X, m.LIN_Y, m.LIN_Z[1]), 0.006, STEP, skip_bottom=False))
    w = m.CORBEL_W * 0.5
    for s in (-1, 1):
        xc = s * m.CORBEL_X
        for k, (dy, z0) in enumerate(m.CORBEL):
            z1 = m.CH_Z + 0.005 if k == len(m.CORBEL) - 1 else m.CORBEL[k + 1][1] + 0.005
            stone.append(col.rounded_box(np, (xc - w, m.FACE - 0.02, z0), (xc + w, m.FACE + dy, z1), 0.008, STEP, skip_bottom=False))
    # the chhajja slab bent down to its nose, and its drip lip
    V, N, F = col.rounded_box(np, (-m.CH_X, m.FACE - 0.03, m.CH_Z), (m.CH_X, m.CH_Y, m.CH_Z + m.CH_T[0]), 0.01, STEP, skip_bottom=False)
    t = np.clip((V[:, 1] - m.FACE) / (m.CH_Y - m.FACE), 0, 1)
    up = np.clip((V[:, 2] - m.CH_Z) / m.CH_T[0], 0, 1)
    V = V.copy()
    V[:, 2] -= (m.CH_T[0] - m.CH_T[1]) * t * up
    slab.append((V, N, F))
    slab.append(col.rounded_box(np, (-m.CH_X, m.CH_Y - m.LIP[0], m.CH_Z - m.LIP[1]), (m.CH_X, m.CH_Y, m.CH_Z + 0.01), 0.006, STEP, skip_bottom=False))

    # the chaukhat and the two leaves (stiles over rails, sunk panels)
    fx0, fx1, fz0, fz1 = -m.OX + m.FR, m.OX - m.FR, m.OZ0 + m.FR, m.OZ1 - m.FR
    y0, y1 = m.FR_Y
    for lo, hi in (((-m.OX, y0, m.OZ0), (m.OX, y1, fz0)), ((-m.OX, y0, fz1), (m.OX, y1, m.OZ1)),
                   ((-m.OX, y0, fz0), (fx0, y1, fz1)), ((fx1, y0, fz0), (m.OX, y1, fz1))):
        timber.append(col.rounded_box(np, lo, hi, 0.004, 0.004, skip_bottom=False))
    for (x0, x1), (ly0, ly1) in (((fx0, 0.012), m.LEAF_Y[0]), ((-0.012, fx1), m.LEAF_Y[1])):
        z0, z1 = fz0, fz1
        zm = (z0 + z1) * 0.5
        ST = m.ST
        parts = [((x0, ly0, z0), (x0 + ST, ly1, z1)), ((x1 - ST, ly0, z0), (x1, ly1, z1)),
                 ((x0 + ST - 0.004, ly0, z0), (x1 - ST + 0.004, ly1 - 0.002, z0 + ST * 1.6)),
                 ((x0 + ST - 0.004, ly0, z1 - ST), (x1 - ST + 0.004, ly1 - 0.002, z1)),
                 ((x0 + ST - 0.004, ly0, zm - ST * 0.5), (x1 - ST + 0.004, ly1 - 0.002, zm + ST * 0.5))]
        for lo, hi in parts:
            timber.append(col.rounded_box(np, lo, hi, 0.003, 0.004, skip_bottom=False))
        py = ly1 - m.PANEL_SINK
        for pz0, pz1 in ((z0 + ST * 1.6, zm - ST * 0.5), (zm + ST * 0.5, z1 - ST)):
            timber.append(k2.plane(np, (x0 + ST - 0.004, py, pz0 - 0.004), (x1 - x0 - 2 * ST + 0.008, 0, 0), (0, 0, pz1 - pz0 + 0.008), (0, 1, 0), 0.004))

    # the grille: hammered uprights and flat rails
    gy0, gy1 = m.GR_Y
    for i in range(m.GR_N):
        x = m.bar_x(i)
        iron.append(col.rounded_box(np, (x - m.BAR / 2, gy0, m.OZ0 - 0.01), (x + m.BAR / 2, gy1, m.OZ1 + 0.01), 0.002, 0.004, skip_bottom=False))
    for zr in m.GR_RAILS:
        iron.append(col.rounded_box(np, (-m.OX - 0.01, gy1 - 0.002, zr), (m.OX + 0.01, gy1 + m.FLAT[1], zr + m.FLAT[0]), 0.002, 0.004, skip_bottom=False))

    # cracks: a settlement crack from the lintel's right end up the wall, hairlines out of the sill's ends
    lines = [k2.crack_line(rng, (m.LIN_X, m.FACE, m.LIN_Z[1]), (0.35, 0.94), 0.75, wander=0.015),
             k2.crack_line(rng, (-m.SILL_X, m.FACE, m.SILL_Z[0]), (-0.6, -0.8), 0.4),
             k2.crack_line(rng, (m.SILL_X, m.FACE, m.SILL_Z[0]), (0.7, -0.7), 0.3),
             k2.crack_line(rng, (-1.2, m.FACE, m.H), (0.1, -1.0), 0.45)]
    # the made good patch: a soft edged region of new plaster, its rim 2 mm proud of the old
    patch_c, patch_r = np.array([-1.05, 1.55]), (0.26, 0.38)
    sites_st = [np.array([rng.uniform(-m.SILL_X, m.SILL_X), m.SILL_Y, m.SILL_Z[1]]) for _ in range(7)]
    sites_st += [np.array([rng.uniform(-m.HW, m.HW), m.STR_Y, m.STR_Z]) for _ in range(10)]
    sites_st += [np.array([rng.uniform(-m.LIN_X, m.LIN_X), m.LIN_Y, m.LIN_Z[0]]) for _ in range(4)]
    sites_sl = [np.array([rng.uniform(-m.CH_X, m.CH_X), m.CH_Y, m.CH_Z + rng.uniform(0.0, 0.07)]) for _ in range(10)]

    verts, faces, base = [], [], 0

    def add(V, N, F, d):
        nonlocal base
        verts.append(V + N * d[:, None])
        faces.append(F + base)
        base += len(V)

    for V, N, F in plaster:
        d = 0.002 * col.fbm(np, V, 0.35, SEED + 1)
        # the brick courses telegraphing through an old thin coat: 7.5 cm courses, 0.4 mm
        d += 0.0004 * np.clip(np.cos(2 * math.pi * V[:, 2] / 0.075) * 3 - 2, 0, 1) * (col.fbm(np, V, 0.4, SEED + 7) + 0.5)
        d += 0.0004 * col.fbm(np, V, 0.015, SEED + 2, octaves=2)
        d += 0.00015 * col.fbm(np, V, 0.004, SEED + 3, octaves=2)
        d += k2.cracks(np, V, lines, 0.002, 0.0018)
        dx, dz = (V[:, 0] - patch_c[0]) / patch_r[0], (V[:, 2] - patch_c[1]) / patch_r[1]
        rr = np.sqrt(dx * dx + dz * dz) + 0.25 * col.fbm(np, V, 0.12, SEED + 8)
        d += 0.002 * np.clip(1 - np.abs(rr - 1) / 0.06, 0, 1) - 0.0008 * (rr < 1)
        add(V, N, F, d)
    for V, N, F in stone:
        d = 0.0008 * col.fbm(np, V, 0.08, SEED + 4)
        d += 0.0003 * col.fbm(np, V, 0.006, SEED + 5, octaves=2)
        d += col.chips(np, V, sites_st, rng, (0.0015, 0.004), (0.01, 0.04))
        add(V, N, F, d)
    for V, N, F in slab:
        d = 0.0007 * col.fbm(np, V, 0.1, SEED + 9)
        d += 0.0002 * col.fbm(np, V, 0.008, SEED + 10, octaves=2)
        d += col.chips(np, V, sites_sl, rng, (0.0015, 0.0045), (0.01, 0.04))
        add(V, N, F, d)
    for V, N, F in timber:
        # vertical grain, raised by the sun through the paint: 0.3 mm, stretched along the board
        g = V * np.array([1.0, 1.0, 0.06])
        add(V, N, F, 0.0003 * col.fbm(np, g, 0.004, SEED + 11, octaves=2) + 0.0002 * col.fbm(np, V, 0.05, SEED + 12))
    for V, N, F in iron:
        add(V, N, F, 0.0003 * col.fbm(np, V, 0.03, SEED + 6, octaves=2))
    Vc = np.concatenate(verts)
    Fc = np.concatenate(faces)
    return k2._mesh(bpy, np, "facade_window_bay_high", Vc, Fc)
