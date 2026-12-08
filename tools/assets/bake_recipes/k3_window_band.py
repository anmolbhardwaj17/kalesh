# High mesh recipe of k3_window_band (P2-967; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/k3_window_band.py (built in Blender). This builds the same office bay
# dense with the helpers of k2_window_bay's recipe (grid, plane, cracks), cp_column's (rounded boxes, fbm, chips) and
# k2_window_bay_ac's (tube, torus, polar disc), with the relief of a painted RCC and cement plaster slab front forty
# years old (k3_kit_01, 2026-05; k3_kit_08, 2022-08): the float's waviness of the plaster and its sand grain; the
# shuttering's faint lifts on the piers and the band's fascia (a board line every 0.6 m, 1 mm); hairline shrinkage
# cracks out of the openings' corners (1.2 mm deep); knocks on the piers' and the band's noses; softened arrises
# (8 mm on the RCC and plaster, 3 mm on the aluminium); a brown curtain's folds and a vertical blind's slats seen
# through the glass (3 mm); the outdoor unit's pressed casing, service panel seam and screws, its fan guard of round
# wire, the insulation tape's wraps on the pipe pair, the casing's capping seam. Every relief is under 5 mm; where the
# dirt sits in colour comes from the baked maps (tools/assets/wear_blender.py, WEAR_KINDS.k3_window_band).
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
    """The bay's high mesh; `extra(np, col, add, m, acr)` adds a variant's parts: add(V, N, F, d)."""
    col = _load("cp_column_recipe", os.path.join(_HERE, "cp_column.py"))
    k2r = _load("k2_window_bay_recipe", os.path.join(_HERE, "k2_window_bay.py"))
    acr = _load("k2_window_bay_ac_recipe", os.path.join(_HERE, "k2_window_bay_ac.py"))
    m = _load("k3_window_band_model", os.path.join(_HERE, "..", "blender_models", "k3_window_band.py"))
    rng = np.random.default_rng(SEED)
    ext = 0.03
    plaster, rcc, cement, metal, glass, plain = [], [], [], [], [], []

    # the wall cells between the piers (run 1 cm under each pier, and past the bay's ends into the neighbour)
    for i, (x0, x1) in enumerate(m.cells()):
        x0 = x0 - ext if i == 0 else x0 - 0.01
        x1 = x1 + ext if i == 3 else x1 + 0.01
        hole = (m.OPEN[i - 1][0], m.OPEN[i - 1][1], m.OZ0, m.OZ1) if i in (1, 2) else None
        plaster.append(k2r.grid(np, x0, x1, -0.01, m.BAND_Z + 0.01, m.FACE, STEP, hole=hole))
    d = m.FACE - m.REVEAL + 0.004
    for ox0, ox1 in m.OPEN:
        plaster.append(k2r.plane(np, (ox0, m.REVEAL - 0.004, m.OZ0), (0, d, 0), (0, 0, m.OZ1 - m.OZ0), (1, 0, 0), STEP))
        plaster.append(k2r.plane(np, (ox1, m.REVEAL - 0.004, m.OZ0), (0, d, 0), (0, 0, m.OZ1 - m.OZ0), (-1, 0, 0), STEP))
        plaster.append(k2r.plane(np, (ox0, m.REVEAL - 0.004, m.OZ1), (ox1 - ox0, 0, 0), (0, d, 0), (0, 0, -1), STEP))
        cement.append(k2r.plane(np, (ox0, m.REVEAL - 0.004, m.OZ0), (ox1 - ox0, 0, 0), (0, d, 0), (0, 0, 1), STEP))
        cement.append(col.rounded_box(np, (ox0 - m.SILL[0], m.FACE - 0.02, m.SILL[1]), (ox1 + m.SILL[0], m.SILL_Y, m.OZ0),
                                      0.008, STEP, skip_bottom=False))
    # the piers
    for fx in m.FINS:
        rcc.append(col.rounded_box(np, (fx - m.FT, m.FACE - 0.02, -0.005), (fx + m.FT, m.FIN_Y, m.BAND_Z + 0.01), 0.008, STEP,
                                   skip_bottom=False))
    # the band: a rounded slab edge, its top bent down to the nose, and the drip lip under the nose
    V, N, F = col.rounded_box(np, (-m.HW - ext, m.FACE - 0.03, m.BAND_Z), (m.HW + ext, m.BAND_Y, m.H), 0.008, STEP,
                              skip_bottom=False)
    t = np.clip((V[:, 1] - m.FACE) / (m.BAND_Y - m.FACE), 0, 1)
    up = np.clip((V[:, 2] - m.BAND_Z) / (m.H - m.BAND_Z), 0, 1)
    V = V.copy()
    V[:, 2] -= m.BAND_FALL * t * up
    rcc.append((V, N, F))
    rcc.append(col.rounded_box(np, (-m.HW - ext, m.BAND_Y - m.LIP[0], m.BAND_Z - m.LIP[1]), (m.HW + ext, m.BAND_Y, m.BAND_Z + 0.01),
                               0.006, STEP, skip_bottom=False))

    # the aluminium: the outer frames, transoms, the sash frames on their two tracks, and the panes
    fs = 0.004
    panes = []
    for k, (ox0, ox1) in enumerate(m.OPEN):
        fx0, fx1, fz0, fz1 = ox0 + m.FR, ox1 - m.FR, m.OZ0 + m.FR, m.OZ1 - m.FR
        y1, y0 = m.REVEAL, m.REVEAL - m.FR_D
        for lo, hi in (((ox0, y0, m.OZ0), (ox1, y1, fz0)), ((ox0, y0, fz1), (ox1, y1, m.OZ1)),
                       ((ox0, y0, fz0), (fx0, y1, fz1)), ((fx1, y0, fz0), (ox1, y1, fz1))):
            metal.append(col.rounded_box(np, lo, hi, 0.003, fs, skip_bottom=False))
        tz0, tz1 = m.TRANSOM - m.BAR / 2, m.TRANSOM + m.BAR / 2
        metal.append(col.rounded_box(np, (fx0, y0 + 0.006, tz0), (fx1, y1 - 0.01, tz1), 0.003, fs, skip_bottom=False))
        panes.append((k2r.plane(np, (fx0 - 0.004, m.TOP_GLASS_Y, tz1 - 0.004), (fx1 - fx0 + 0.008, 0, 0),
                                (0, 0, fz1 - tz1 + 0.008), (0, 1, 0), 0.006), "b" if k == 1 else None, fx0, fx1))
        mx = (ox0 + ox1) * 0.5
        for (a0, a1, (sy0, sy1), what) in ((fx0, mx + 0.02, m.SASH_Y[0], "c" if k == 0 else None),
                                           (mx - 0.02, fx1, m.SASH_Y[1], "b" if k == 1 else None)):
            gx0, gx1, gz0, gz1 = a0 + m.SASH, a1 - m.SASH, fz0 + m.SASH, tz0 - m.SASH
            for lo, hi in (((a0, sy0, fz0), (a1, sy1, gz0)), ((a0, sy0, gz1), (a1, sy1, tz0)),
                           ((a0, sy0, gz0), (gx0, sy1, gz1)), ((gx1, sy0, gz0), (a1, sy1, gz1))):
                metal.append(col.rounded_box(np, lo, hi, 0.003, fs, skip_bottom=False))
            gy = (sy0 + sy1) * 0.5
            panes.append((k2r.plane(np, (gx0 - 0.004, gy, gz0 - 0.004), (gx1 - gx0 + 0.008, 0, 0), (0, 0, gz1 - gz0 + 0.008),
                                    (0, 1, 0), 0.006), what, gx0, gx1))

    # cracks out of the openings' corners, a long one down a blank cell, and knocks on the noses
    lines = []
    for ox0, ox1 in m.OPEN:
        lines.append(k2r.crack_line(rng, (ox1, m.FACE, m.OZ1), (0.6, 0.8), rng.uniform(0.2, 0.4)))
        lines.append(k2r.crack_line(rng, (ox0, m.FACE, m.OZ0), (-0.5, -0.85), rng.uniform(0.2, 0.45)))
    lines.append(k2r.crack_line(rng, (1.55, m.FACE, m.BAND_Z), (0.05, -1.0), 0.6))
    sites = [np.array([rng.choice(m.FINS) + rng.uniform(-m.FT, m.FT), m.FIN_Y, rng.uniform(0.2, 3.0)]) for _ in range(8)]
    sites += [np.array([rng.uniform(-m.HW, m.HW), m.BAND_Y, rng.uniform(m.BAND_Z, m.H)]) for _ in range(12)]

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
    for V, N, F in rcc:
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
    for (V, N, F), what, a0, a1 in panes:
        if what == "c":
            # a curtain drawn over the outer 60 percent of the sash: soft pleats, 3 mm, one every 9 cm
            on = V[:, 0] < a0 + 0.6 * (a1 - a0)
            add(V, N, F, -0.003 * on * (0.5 + 0.5 * np.cos(2 * math.pi * (V[:, 0] - a0) / 0.09)))
        elif what == "b":
            # vertical blind slats 9 cm wide, each a shallow V (3 mm)
            ph = ((V[:, 0] - a0) % 0.09) / 0.09
            add(V, N, F, -0.003 * np.abs(ph - 0.5) * 2)
        else:
            add(V, N, F, np.zeros(len(V)))

    # the outdoor unit (as k2_window_bay_ac's recipe), its brackets, fan, guard, pipe pair, drain and cable
    x0, x1 = m.AC_X
    y0, y1 = m.AC_Y
    z0, z1 = m.AC_Z
    V, N, F = col.rounded_box(np, (x0, y0, z0), (x1, y1, z1), 0.012, STEP, skip_bottom=False)
    d = 0.00015 * col.fbm(np, V, 0.05, SEED + 8, octaves=2)
    front = N[:, 1] > 0.9
    side = np.abs(N[:, 0]) > 0.9
    d -= 0.0015 * np.clip(1 - np.abs(V[:, 0] - (x0 + 0.58)) / 0.0015, 0, 1) * front
    for sx, sz in ((x0 + 0.61, z0 + 0.06), (x0 + 0.61, z1 - 0.06), (x1 - 0.03, z0 + 0.06), (x1 - 0.03, z1 - 0.06)):
        dist = np.sqrt((V[:, 0] - sx) ** 2 + (V[:, 2] - sz) ** 2)
        d += 0.0015 * np.clip(1 - dist / 0.005, 0, 1) * front
    # the side's pressed louvres: a 2 mm slot every 2.5 cm up the panel
    ph = ((V[:, 2] - z0) % 0.025) / 0.025
    d -= 0.002 * side * np.clip(1 - np.abs(ph - 0.5) * 6, 0, 1) * ((V[:, 2] > z0 + 0.06) & (V[:, 2] < z1 - 0.06))
    add(V, N, F, d)
    for (rx0, rx1) in m.RAIL_X:
        V, N, F = col.rounded_box(np, (rx0, m.ARM_Y[0] - 0.01, m.ARM_Z[0]), (rx1, m.ARM_Y[1], m.ARM_Z[1]), 0.003, 0.004, skip_bottom=False)
        add(V, N, F, 0.0001 * col.fbm(np, V, 0.02, SEED + 9, octaves=2))
        xm = (rx0 + rx1) * 0.5
        (sy0, sz0), (sy1, sz1) = m.STRUT
        V, N, F = acr.tube(np, (xm, sy0 - 0.005, sz0), (xm, sy1, sz1), m.STRUT_W * 0.5, seg=8, step=0.005)
        add(V, N, F, np.zeros(len(V)))
    fx, fz = m.FAN_C
    V, N, F = acr.polar_disc(np, fx, y1 + 0.002, fz, m.FAN_R)
    add(V, N, F, np.zeros(len(V)))
    for R in m.RINGS:
        V, N, F = acr.torus(np, fx, y1 + 0.012, fz, R, 0.004)
        add(V, N, F, np.zeros(len(V)))
    for k in range(4):
        t = math.pi * 0.25 + k * math.pi * 0.5
        a = (fx + 0.03 * math.cos(t), y1 + 0.011, fz + 0.03 * math.sin(t))
        c = (fx + m.FAN_R * math.cos(t), y1 + 0.011, fz + m.FAN_R * math.sin(t))
        V, N, F = acr.tube(np, a, c, 0.004, seg=8, step=0.005)
        add(V, N, F, np.zeros(len(V)))
    runs = [(m.PIPE, m.PIPE_R, "tape"), (m.DRAIN, m.DRAIN_R, None), (m.CABLE, m.CABLE_R, None)]
    # the PVC casing: one rounded length per cell (2 mm arrises), the capping's seam a 1 mm groove along its face
    for i, (cx0, cx1) in enumerate(m.cells()):
        lo = (cx0 - (ext if i == 0 else 0.01), m.FACE - 0.005, m.CASING[2] - m.CASING[0] / 2)
        hi = (cx1 + (ext if i == 3 else 0.01), m.FACE + m.CASING[1], m.CASING[2] + m.CASING[0] / 2)
        V, N, F = col.rounded_box(np, lo, hi, 0.002, 0.004, skip_bottom=False)
        seam = np.clip(1 - np.abs(V[:, 2] - (m.CASING[2] + 0.006)) / 0.001, 0, 1) * (N[:, 1] > 0.9)
        add(V, N, F, -0.001 * seam)
    for pts, r, rel in runs:
        for a, c in zip(pts, pts[1:]):
            V, N, F = acr.tube(np, a, c, r, seg=16, step=0.005)
            along = (V - np.array(a)) @ ((np.array(c) - np.array(a)) / np.linalg.norm(np.array(c) - np.array(a)))
            if rel == "tape":
                add(V, N, F, 0.0008 * (0.5 + 0.5 * np.cos(2 * math.pi * along / 0.03)))
            else:
                add(V, N, F, np.zeros(len(V)))
    if extra:
        extra(np, col, add, m, acr)
    V = np.concatenate(verts)
    F = np.concatenate(faces)
    return k2r._mesh(bpy, np, name, V, F)
