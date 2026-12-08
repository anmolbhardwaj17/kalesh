# High mesh recipe of k3_window_band (P2-967; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/k3_window_band.py (built in Blender). This builds the same office bay
# dense with the helpers of k2_window_bay's recipe (grid, plane, cracks) and cp_column's (rounded boxes, fbm, chips),
# with the relief of a painted RCC and cement plaster slab front forty years old (k3_kit_01, 2026-05; k3_kit_06,
# 2025-06): the float's waviness of the plaster and its sand grain; the shuttering's faint lifts on the fins and the
# ledge (a board line every 0.6 m, 1 mm); hairline shrinkage cracks out of the openings' corners (1.2 mm deep);
# knocks on the fins' and the ledge's noses; softened arrises (8 mm on the RCC and plaster, 3 mm on the aluminium);
# a brown curtain's folds and a vertical blind's slats seen through the glass (3 mm). Every relief is under 5 mm;
# where the dirt sits in colour comes from the baked maps (tools/assets/wear_blender.py, WEAR_KINDS.k3_window_band).
# Deterministic.
import importlib.util
import math
import os
import sys

sys.dont_write_bytecode = True
SEED = 9671
STEP = 0.005
_HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build(bpy, np, lod0s, extra=None, name="k3_window_band_high"):
    """The bay's high mesh; `extra(np, col, add)` adds a variant's parts: add(V, N, F, d)."""
    col = _load("cp_column_recipe", os.path.join(_HERE, "cp_column.py"))
    k2r = _load("k2_window_bay_recipe", os.path.join(_HERE, "k2_window_bay.py"))
    m = _load("k3_window_band_model", os.path.join(_HERE, "..", "blender_models", "k3_window_band.py"))
    rng = np.random.default_rng(SEED)
    ext = 0.03
    plaster, rcc, cement, metal, glass = [], [], [], [], []

    # the wall cells between the fins (run 1 cm under each fin, and past the bay's ends into the neighbour)
    edges = [-m.HW - ext, m.FINS[0] - m.FT + 0.01, m.FINS[0] + m.FT - 0.01, m.FINS[1] - m.FT + 0.01,
             m.FINS[1] + m.FT - 0.01, m.FINS[2] - m.FT + 0.01, m.FINS[2] + m.FT - 0.01, m.HW + ext]
    cells = [(edges[0], edges[1]), (edges[2], edges[3]), (edges[4], edges[5]), (edges[6], edges[7])]
    for i, (x0, x1) in enumerate(cells):
        hole = (m.OPEN[i - 1][0], m.OPEN[i - 1][1], m.OZ0, m.OZ1) if i in (1, 2) else None
        plaster.append(k2r.grid(np, x0, x1, m.LEDGE_Z - 0.02, m.H + ext, m.FACE, STEP, hole=hole))
    d = m.FACE - m.REVEAL + 0.004
    for ox0, ox1 in m.OPEN:
        plaster.append(k2r.plane(np, (ox0, m.REVEAL - 0.004, m.OZ0), (0, d, 0), (0, 0, m.OZ1 - m.OZ0), (1, 0, 0), STEP))
        plaster.append(k2r.plane(np, (ox1, m.REVEAL - 0.004, m.OZ0), (0, d, 0), (0, 0, m.OZ1 - m.OZ0), (-1, 0, 0), STEP))
        plaster.append(k2r.plane(np, (ox0, m.REVEAL - 0.004, m.OZ1), (ox1 - ox0, 0, 0), (0, d, 0), (0, 0, -1), STEP))
        cement.append(k2r.plane(np, (ox0, m.REVEAL - 0.004, m.OZ0), (ox1 - ox0, 0, 0), (0, d, 0), (0, 0, 1), STEP))
        cement.append(col.rounded_box(np, (ox0 - m.SILL[0], m.FACE - 0.02, m.SILL[1]), (ox1 + m.SILL[0], m.SILL_Y, m.OZ0),
                                      0.008, STEP, skip_bottom=False))
    # the fins: rounded RCC blades from the ledge's top into the next ledge's soffit
    fin_bottom = m.LEDGE_Z - m.LEDGE_FALL - 0.01
    for fx in m.FINS:
        rcc.append(col.rounded_box(np, (fx - m.FT, m.FACE - 0.02, fin_bottom), (fx + m.FT, m.FIN_Y, m.H + 0.01), 0.008, STEP,
                                   skip_bottom=False))
    # the ledge: a rounded slab, its top bent down to the nose, and the drip lip under the nose
    V, N, F = col.rounded_box(np, (-m.HW - ext, m.FACE - 0.03, 0.0), (m.HW + ext, m.LEDGE_Y, m.LEDGE_Z), 0.008, STEP,
                              skip_bottom=False)
    t = np.clip((V[:, 1] - m.FACE) / (m.LEDGE_Y - m.FACE), 0, 1)
    up = np.clip(V[:, 2] / m.LEDGE_Z, 0, 1)
    V = V.copy()
    V[:, 2] -= m.LEDGE_FALL * t * up
    ledge = [(V, N, F)]
    ledge.append(col.rounded_box(np, (-m.HW - ext, m.LEDGE_Y - m.LIP[0], -m.LIP[1]), (m.HW + ext, m.LEDGE_Y, 0.01), 0.006, STEP,
                                 skip_bottom=False))

    # the aluminium: the outer frames, transoms and mullions
    fs = 0.004
    panes = []
    for k, (ox0, ox1) in enumerate(m.OPEN):
        fx0, fx1, fz0, fz1 = ox0 + m.FR, ox1 - m.FR, m.OZ0 + m.FR, m.OZ1 - m.FR
        y1, y0 = m.REVEAL, m.REVEAL - m.FR_D
        for lo, hi in (((ox0, y0, m.OZ0), (ox1, y1, fz0)), ((ox0, y0, fz1), (ox1, y1, m.OZ1)),
                       ((ox0, y0, fz0), (fx0, y1, fz1)), ((fx1, y0, fz0), (ox1, y1, fz1))):
            metal.append(col.rounded_box(np, lo, hi, 0.003, fs, skip_bottom=False))
        tz0, tz1 = m.TRANSOM - m.BAR / 2, m.TRANSOM + m.BAR / 2
        metal.append(col.rounded_box(np, (fx0, y0 + 0.01, tz0), (fx1, y1 - 0.006, tz1), 0.003, fs, skip_bottom=False))
        mx = (ox0 + ox1) * 0.5
        metal.append(col.rounded_box(np, (mx - m.BAR / 2, y0 + 0.01, fz0), (mx + m.BAR / 2, y1 - 0.006, tz0), 0.003, fs,
                                     skip_bottom=False))
        # the panes (top light, left sash, right sash) and what hangs behind each: 'c' a curtain, 'b' a blind
        what = [("b" if k == 1 else None), ("c" if k == 0 else None), ("b" if k == 1 else None)]
        boxes = [(fx0, fx1, tz1, fz1), (fx0, mx - m.BAR / 2, fz0, tz0), (mx + m.BAR / 2, fx1, fz0, tz0)]
        for (a0, a1, c0, c1), w in zip(boxes, what):
            panes.append((k2r.plane(np, (a0 - 0.004, m.GLASS_Y, c0 - 0.004), (a1 - a0 + 0.008, 0, 0), (0, 0, c1 - c0 + 0.008),
                                    (0, 1, 0), 0.006), w, a0))

    # cracks out of the openings' corners, a long one down a blank cell, and knocks on the noses
    lines = []
    for ox0, ox1 in m.OPEN:
        lines.append(k2r.crack_line(rng, (ox1, m.FACE, m.OZ1), (0.6, 0.8), rng.uniform(0.25, 0.5)))
        lines.append(k2r.crack_line(rng, (ox0, m.FACE, m.OZ0), (-0.5, -0.85), rng.uniform(0.2, 0.45)))
    lines.append(k2r.crack_line(rng, (1.55, m.FACE, m.H), (0.05, -1.0), 0.6))
    sites = [np.array([rng.choice(m.FINS) + rng.uniform(-m.FT, m.FT), m.FIN_Y, rng.uniform(0.4, 3.4)]) for _ in range(10)]
    sites += [np.array([rng.uniform(-m.HW, m.HW), m.LEDGE_Y, rng.uniform(0.0, m.LEDGE_Z)]) for _ in range(10)]

    verts, faces, base = [], [], 0

    def add(V, N, F, d):
        nonlocal base
        verts.append(V + N * d[:, None])
        faces.append(F + base)
        base += len(V)

    def lifts(V):
        """The shuttering's board lines on cast concrete: a 1 mm step every 0.6 m up the face (soft)."""
        ph = (V[:, 2] % 0.6) / 0.6
        return -0.0008 * np.clip(1 - np.abs(ph - 0.5) * 40, 0, 1)

    for V, N, F in plaster:
        d = 0.0008 * col.fbm(np, V, 0.16, SEED + 1)
        d += 0.00025 * col.fbm(np, V, 0.012, SEED + 2, octaves=2)
        d += 0.0001 * col.fbm(np, V, 0.003, SEED + 3, octaves=2)
        d += k2r.cracks(np, V, lines, 0.0014, 0.0012)
        add(V, N, F, d)
    for V, N, F in rcc + ledge:
        d = 0.0007 * col.fbm(np, V, 0.12, SEED + 4)
        d += 0.0002 * col.fbm(np, V, 0.01, SEED + 5, octaves=2)
        d += lifts(V)
        d += col.chips(np, V, sites, rng, (0.0015, 0.0045), (0.01, 0.035))
        add(V, N, F, d)
    for V, N, F in cement:
        d = 0.0006 * col.fbm(np, V, 0.1, SEED + 6)
        d += 0.0002 * col.fbm(np, V, 0.008, SEED + 7, octaves=2)
        add(V, N, F, d)
    for V, N, F in metal:
        add(V, N, F, np.zeros(len(V)))
    for (V, N, F), w, a0 in panes:
        if w == "c":
            # a curtain drawn over the outer 60 percent of the sash: soft pleats, 3 mm, one every 9 cm
            on = V[:, 0] < a0 + 0.6 * 0.35
            add(V, N, F, -0.003 * on * (0.5 + 0.5 * np.cos(2 * math.pi * (V[:, 0] - a0) / 0.09)))
        elif w == "b":
            # vertical blind slats 9 cm wide, each a shallow V (3 mm) turned a little
            ph = ((V[:, 0] - a0) % 0.09) / 0.09
            add(V, N, F, -0.003 * np.abs(ph - 0.5) * 2)
        else:
            add(V, N, F, np.zeros(len(V)))
    if extra:
        extra(np, col, add)
    V = np.concatenate(verts)
    F = np.concatenate(faces)
    return k2r._mesh(bpy, np, name, V, F)
