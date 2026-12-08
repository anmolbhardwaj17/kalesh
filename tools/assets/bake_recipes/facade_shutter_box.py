# High mesh recipe of facade_shutter_box, the old city shop's rolling shutter rolled up (P2-862;
# tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)). The game mesh is
# tools/assets/blender_models/facade_shutter_box.py. Dense helpers from the K2 bay's recipe (plane, the mesh writer)
# and cp_column.py's (rounded boxes, fbm, chips). The relief of a shutter some years in use (K1-01, K1-08, 2026-02): the
# box's thin sheet oil canned and dented (smooth bowls, no rim) where poles and ladders knock it, on its end brackets; its folded lip bent in places; each lath a
# rolled round crest (the low's two facets made round), the curtain's laths dented by kicks and carts near its foot
# and their hinge seams; screw heads up the guides every 40 cm; the bottom rail's angle bent, the handles' rod round.
# Every relief is under 5 mm (the lath's rolled shape is the low's own form). Deterministic.
import importlib.util
import math
import os
import sys

sys.dont_write_bytecode = True
SEED = 8622
STEP = 0.004
_HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def soft_dents(np, V, sites, rng, depth, radius):
    """Knocks in thin sheet: a smooth bowl at each site, no rim (sheet steel dents, it does not chip like stone)."""
    d = np.zeros(len(V))
    for c in sites:
        rad = rng.uniform(*radius)
        dep = rng.uniform(*depth)
        r2 = np.sum((V - c) ** 2, axis=1) / (rad * rad)
        d -= dep * np.exp(-2.5 * r2)
    return d


def build(bpy, np, lod0s):
    col = _load("cp_column_recipe", os.path.join(_HERE, "cp_column.py"))
    k2 = _load("k2_window_bay_recipe", os.path.join(_HERE, "k2_window_bay.py"))
    m = _load("facade_shutter_box_model", os.path.join(_HERE, "..", "blender_models", "facade_shutter_box.py"))
    rng = np.random.default_rng(SEED)
    sheet, steel, rail = [], [], []

    # the box and its lip
    sheet.append(col.rounded_box(np, (-m.BX, m.BY[0] - 0.01, m.BZ[0]), (m.BX, m.BY[1], m.BZ[1]), 0.006, STEP, skip_bottom=False))
    sheet.append(col.rounded_box(np, (-m.BX, m.BY[1] - 0.012, m.BZ[0] - m.LIPZ), (m.BX, m.BY[1] + 0.006, m.BZ[0] + 0.005), 0.002, STEP, skip_bottom=False))
    for s in (-1, 1):
        xa, xb = sorted((s * m.BX, s * (m.BX + m.BRK_T)))
        sheet.append(col.rounded_box(np, (xa - 0.002 * s, -0.005, m.BZ[0] - 0.02), (xb, m.BY[1], m.BZ[1] + 0.005), 0.002, STEP, skip_bottom=False))
    # the guides: two flanges and a web each, folded sheet 2 mm
    for s in (-1, 1):
        xi, xo = sorted((s * m.GX[0], s * m.GX[1]))
        web = (xo - 0.003, xo) if s > 0 else (xi, xi + 0.003)
        steel.append(col.rounded_box(np, (web[0], m.GY[0], 0.0), (web[1], m.GY[1], m.BZ[0] + 0.005), 0.001, STEP, skip_bottom=False))
        for fy in (m.GY[0], m.GY[1] - 0.003):
            steel.append(col.rounded_box(np, (xi, fy, 0.0), (xo, fy + 0.003, m.BZ[0] + 0.005), 0.001, STEP, skip_bottom=False))
    # the curtain: one dense sheet across, rolled into its crests
    zc0 = m.BZ[0] - m.DOWN
    V, N, F = k2.plane(np, (-m.CX, m.CY, zc0), (2 * m.CX, 0, 0), (0, 0, m.DOWN + 0.01), (0, 1, 0), STEP)
    ph = (V[:, 2] - zc0) / m.LATH
    crest = m.CREST * np.sin(math.pi * np.clip(ph - np.floor(ph), 0, 1)) ** 0.8
    V = V.copy()
    V[:, 1] += crest
    steel.append((V, N, F))
    # the bottom rail, its handles and hasps
    ry = m.CY + m.RAIL[1]
    rail.append(col.rounded_box(np, (-m.CX, m.CY - 0.006, zc0 - m.RAIL[0]), (m.CX, ry, zc0 + 0.004), 0.003, STEP, skip_bottom=False))
    for hx in m.HANDLES:
        for lx in (hx - 0.07, hx + 0.07):
            rail.append(col.rounded_box(np, (lx - 0.006, ry - 0.004, zc0 - 0.028), (lx + 0.006, ry + 0.051, zc0 - 0.016), 0.005, 0.003, skip_bottom=False))
        rail.append(col.rounded_box(np, (hx - 0.076, ry + 0.045, zc0 - 0.028), (hx + 0.076, ry + 0.057, zc0 - 0.016), 0.005, 0.003, skip_bottom=False))
    for hx in m.HASPS:
        rail.append(col.rounded_box(np, (hx - 0.04, ry - 0.003, zc0 - m.RAIL[0] - 0.05), (hx + 0.04, ry + 0.006, zc0 - 0.005), 0.002, 0.003, skip_bottom=False))
        rail.append(col.rounded_box(np, (hx - 0.012, ry + 0.003, zc0 - m.RAIL[0] - 0.045), (hx + 0.012, ry + 0.03, zc0 - m.RAIL[0] - 0.035), 0.004, 0.003, skip_bottom=False))

    # dents: knocks on the box's front and foot, kicks on the curtain's lower laths
    dents_box = [np.array([rng.uniform(-m.BX, m.BX), m.BY[1], rng.uniform(m.BZ[0], m.BZ[1])]) for _ in range(8)]
    dents_cur = [np.array([rng.uniform(-m.CX, m.CX), m.CY + m.CREST, zc0 + rng.uniform(0.0, 0.25)]) for _ in range(10)]
    screws = [np.array([s * (m.GX[0] + m.GX[1]) * 0.5, m.GY[1], z]) for s in (-1, 1) for z in (0.2, 0.6, 1.0, 1.4, 1.8, 2.2)]

    verts, faces, base = [], [], 0

    def add(V, N, F, d):
        nonlocal base
        verts.append(V + N * d[:, None])
        faces.append(F + base)
        base += len(V)

    for V, N, F in sheet:
        # oil canning of the thin sheet: a slow 1.5 mm wave, and the knocks
        d = 0.0015 * col.fbm(np, V, 0.4, SEED + 1, octaves=2)
        d += 0.0002 * col.fbm(np, V, 0.02, SEED + 2, octaves=2)
        d += soft_dents(np, V, dents_box, rng, (0.0012, 0.0025), (0.04, 0.09))
        add(V, N, F, d)
    for V, N, F in steel:
        d = 0.00015 * col.fbm(np, V, 0.03, SEED + 3, octaves=2)
        d += soft_dents(np, V, dents_cur, rng, (0.001, 0.0025), (0.04, 0.1))
        # screw heads, 3 mm proud, 9 mm across
        for c in screws:
            r = np.linalg.norm((V - c) * np.array([1.0, 0.0, 1.0]), axis=1)
            d += 0.003 * np.clip(1 - (r / 0.0045) ** 2, 0, 1) * (np.abs(V[:, 1] - c[1]) < 0.004)
        add(V, N, F, d)
    for V, N, F in rail:
        add(V, N, F, 0.0003 * col.fbm(np, V, 0.05, SEED + 4, octaves=2))
    Vc = np.concatenate(verts)
    Fc = np.concatenate(faces)
    return k2._mesh(bpy, np, "facade_shutter_box_high", Vc, Fc)
