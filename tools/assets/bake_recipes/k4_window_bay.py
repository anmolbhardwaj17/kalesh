# High mesh recipe of k4_window_bay (P2-968; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/k4_window_bay.py (built in Blender from a part list, Layout). This builds
# the same parts dense (grids on a 5 mm step, rounded boxes; the helpers of cp_column.py's recipe and the grid and
# crack helpers of k2_window_bay.py's) with the relief of a cement plastered government block forty to sixty years old
# (k4_kit_07, k4_kit_04, Lodhi Colony 2023-11): the float's waviness of about a millimetre and the sand grain of the
# render, hairline shrinkage cracks running out of the openings' corners (1.2 mm deep), knocks on the chhajja's, the
# slabs' and the sill's noses, softened arrises (8 mm on plaster and concrete, 3 mm on timber, 2 mm on steel), the
# grain of brushed enamel on the timber (0.15 mm), and the folds of the curtains behind the glass and of the cloth on
# a railing (3 mm). Every relief is under 5 mm; where the dirt sits in colour comes from the baked maps
# (tools/assets/wear_blender.py). Deterministic. bake_recipes/k4_balcony_bay.py builds its high with this module.
import importlib.util
import math
import os
import sys

sys.dont_write_bytecode = True
SEED = 9681
STEP = 0.005
_HERE = os.path.dirname(os.path.abspath(__file__))
# the rounded radius and the grid step of a part by its slot; big slabs take a coarser step (their faces are seen at
# 3 m and more, and a 5 mm grid over 3.5 m2 a face is a million vertices for nothing)
ROUND = {"kit_structure": 0.008, "kit_satin": 0.003, "kit_paint": 0.002, "metal_painted": 0.002, "plastic_moulded": 0.006}


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def model(kind):
    """The kind's model module (its Layout), loaded with the model folder on the path (k4_balcony_bay imports the bay)."""
    folder = os.path.join(_HERE, "..", "blender_models")
    if folder not in sys.path:
        sys.path.insert(0, folder)
    return _load("%s_model" % kind, os.path.join(folder, "%s.py" % kind))


def grid_holes(np, x0, x1, z0, z1, y, step, holes):
    """A dense grid on the plane y (normal +Y) from x0..x1, z0..z1 with the holes (hx0, hx1, hz0, hz1) left out; the
    grid lines run through every hole's edges, so each rim is straight. Returns V, N, F."""
    def axis(a0, a1, cuts):
        pts = sorted(set([a0, a1] + [c for c in cuts if a0 < c < a1]))
        out = []
        for a, b in zip(pts, pts[1:]):
            n = max(1, int(math.ceil((b - a) / step)))
            out.extend(np.linspace(a, b, n + 1)[:-1].tolist())
        out.append(a1)
        return np.array(out)
    gx = axis(x0, x1, [v for h in holes for v in (h[0], h[1])])
    gz = axis(z0, z1, [v for h in holes for v in (h[2], h[3])])
    nx, nz = len(gx), len(gz)
    X, Z = np.meshgrid(gx, gz, indexing="ij")
    V = np.stack([X.ravel(), np.full(nx * nz, y), Z.ravel()], axis=1)
    i = (np.arange(nx - 1)[:, None] * nz + np.arange(nz - 1)[None, :]).ravel()
    F = np.stack([i, i + 1, i + nz + 1, i + nz], axis=1)
    cx = (V[F[:, 0], 0] + V[F[:, 2], 0]) * 0.5
    cz = (V[F[:, 0], 2] + V[F[:, 2], 2]) * 0.5
    keep = np.ones(len(F), bool)
    for h in holes:
        keep &= ~((cx > h[0]) & (cx < h[1]) & (cz > h[2]) & (cz < h[3]))
    F = F[keep]
    used = np.unique(F)
    remap = np.full(len(V), -1)
    remap[used] = np.arange(len(used))
    return V[used], np.tile([0.0, 1.0, 0.0], (len(used), 1)), remap[F]


def build(bpy, np, lod0s, kind="k4_window_bay", name=None):
    col = _load("cp_column_recipe", os.path.join(_HERE, "cp_column.py"))
    k2 = _load("k2_window_bay_recipe", os.path.join(_HERE, "k2_window_bay.py"))
    m = model(kind)
    bay = sys.modules.get("k4_window_bay") or m
    L = m.layout()
    FACE = bay.FACE
    rng = np.random.default_rng(SEED)
    ext = 0.03
    plaster, concrete, timber, steel, glass, cloth = [], [], [], [], [], []

    # the wall face with its holes, run a little past the bay's ends and top (the neighbour's wall continues it)
    (wx0, wx1), (wz0, wz1) = L.wall["x"], L.wall["z"]
    plaster.append(grid_holes(np, wx0 - ext, wx1 + ext, wz0 - 0.01, wz1 + ext, FACE, STEP, L.wall["holes"]))
    # the reveals: each face from 4 mm behind its back plane to the wall face
    for (x0, x1, z0, z1, back, bottom) in L.reveals:
        d = FACE - back + 0.004
        y = back - 0.004
        plaster.append(k2.plane(np, (x0, y, z0), (0, d, 0), (0, 0, z1 - z0), (1, 0, 0), STEP))
        plaster.append(k2.plane(np, (x1, y, z0), (0, d, 0), (0, 0, z1 - z0), (-1, 0, 0), STEP))
        plaster.append(k2.plane(np, (x0, y, z1), (x1 - x0, 0, 0), (0, d, 0), (0, 0, -1), STEP))
        (concrete if bottom else plaster).append(k2.plane(np, (x0, y, z0), (x1 - x0, 0, 0), (0, d, 0), (0, 0, 1), STEP))
    # the chhajjas: a rounded slab, its top bent down toward the nose, and the drip lip
    for c in L.slopes:
        ny = FACE + c["out"]
        t0, t1 = c["t"]
        V, N, F = col.rounded_box(np, (c["x0"], FACE - 0.03, c["z"]), (c["x1"], ny, c["z"] + t0), 0.008, STEP, skip_bottom=False)
        t = np.clip((V[:, 1] - FACE) / c["out"], 0, 1)
        up = np.clip((V[:, 2] - c["z"]) / t0, 0, 1)
        V = V.copy()
        V[:, 2] -= (t0 - t1) * t * up
        concrete.append((V, N, F))
        lp, ld = c["lip"]
        concrete.append(col.rounded_box(np, (c["x0"], ny - lp, c["z"] - ld), (c["x1"], ny, c["z"] + 0.01), 0.006, STEP, skip_bottom=False))
    # the parts: rounded boxes by slot; a part against the wall runs 3 cm into it, so its rounded back edge is buried
    for (x0, x1, y0, y1, z0, z1, slot, _c, _keeps, rr) in L.parts:
        y0b = y0 - 0.03 if abs(y0 - FACE) < 1e-6 else y0
        big = (x1 - x0) * (y1 - y0) > 1.0
        step = 0.008 if big else (0.004 if slot in ("kit_paint", "metal_painted", "kit_satin") else STEP)
        r = min(ROUND.get(slot, rr), 0.45 * min(x1 - x0, y1 - y0, z1 - z0))
        part = col.rounded_box(np, (x0, y0b, z0), (x1, y1, z1), r, step, skip_bottom=False)
        {"kit_structure": concrete, "kit_satin": timber, "kit_paint": steel, "metal_painted": steel,
         "plastic_moulded": cloth}.get(slot, concrete).append(part)
    # the panes: glass (and the curtains seen through it) a little larger than their opening, behind the leaves
    folds = []
    for (x0, x1, z0, z1, y, slot, _c, fold, lod2) in L.panes:
        if lod2:
            continue
        if slot == "kit_satin":
            timber.append(k2.plane(np, (x0 - 0.004, y, z0 - 0.004), (x1 - x0 + 0.008, 0, 0), (0, 0, z1 - z0 + 0.008), (0, 1, 0), STEP))
            continue
        glass.append(k2.plane(np, (x0 - 0.004, y, z0 - 0.004), (x1 - x0 + 0.008, 0, 0), (0, 0, z1 - z0 + 0.008), (0, 1, 0), 0.01))
        folds.append(fold)

    # cracks out of the openings' corners, knocks on the noses of the chhajjas, the sills and the slabs
    lines = []
    for (x0, x1, z0, z1) in L.wall["holes"]:
        lines.append(k2.crack_line(rng, (x1, FACE, z1), (0.7, 0.7), rng.uniform(0.25, 0.55)))
        lines.append(k2.crack_line(rng, (x0, FACE, z0), (-0.6, -0.8), rng.uniform(0.2, 0.5)))
    lines.append(k2.crack_line(rng, (rng.uniform(-1.0, 1.0), FACE, wz1), (0.05, -1.0), 0.35))
    sites = []
    for c in L.slopes:
        sites += [np.array([rng.uniform(c["x0"], c["x1"]), FACE + c["out"], c["z"] + rng.uniform(0.0, 0.06)]) for _ in range(8)]
    for (x0, x1, y0, y1, z0, z1, slot, _c, _k, _r) in L.parts:
        if slot == "kit_structure":
            sites += [np.array([rng.uniform(x0, x1), y1, rng.uniform(z0, z1)]) for _ in range(max(2, int((x1 - x0) * 2)))]

    verts, faces, base = [], [], 0

    def add(V, N, F, d):
        nonlocal base
        verts.append(V + N * d[:, None])
        faces.append(F + base)
        base += len(V)

    for V, N, F in plaster:
        d = 0.0009 * col.fbm(np, V, 0.18, SEED + 1)
        d += 0.0003 * col.fbm(np, V, 0.012, SEED + 2, octaves=2)
        d += 0.00012 * col.fbm(np, V, 0.003, SEED + 3, octaves=2)
        d += k2.cracks(np, V, lines, 0.0014, 0.0012)
        add(V, N, F, d)
    for V, N, F in concrete:
        d = 0.0007 * col.fbm(np, V, 0.12, SEED + 4)
        d += 0.00022 * col.fbm(np, V, 0.008, SEED + 5, octaves=2)
        d += col.chips(np, V, sites, rng, (0.0015, 0.0045), (0.01, 0.035))
        add(V, N, F, d)
    for V, N, F in timber:
        # brushed enamel over timber: a fine grain along the member (vertical on stiles, across on rails)
        add(V, N, F, 0.00015 * col.fbm(np, V * np.array([1.0, 1.0, 0.12]), 0.004, SEED + 6, octaves=2))
    for V, N, F in steel:
        add(V, N, F, 0.00012 * col.fbm(np, V, 0.02, SEED + 7, octaves=2))
    for V, N, F in cloth:
        # the cloth's soft vertical folds and its weave's slack (3 mm, a fold every 11 cm)
        d = 0.0015 * np.cos(2 * math.pi * V[:, 0] / 0.11 + 3.0 * col.fbm(np, V, 0.3, SEED + 8))
        d += 0.0006 * col.fbm(np, V, 0.05, SEED + 9)
        add(V, N, F, d)
    for (V, N, F), fold in zip(glass, folds):
        if fold:
            c0, c1 = fold
            on = (V[:, 0] > c0) & (V[:, 0] < c1)
            add(V, N, F, -0.003 * on * (0.5 + 0.5 * np.cos(2 * math.pi * (V[:, 0] - c0) / 0.09)))
        else:
            add(V, N, F, np.zeros(len(V)))
    V = np.concatenate(verts)
    F = np.concatenate(faces)
    return k2._mesh(bpy, np, name or "%s_high" % kind, V, F)
