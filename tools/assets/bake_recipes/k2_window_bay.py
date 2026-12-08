# High mesh recipe of k2_window_bay (P2-966; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/k2_window_bay.py (built in Blender). This builds the same bay dense
# (grids on a 5 mm step, rounded boxes, the helpers of cp_column.py's recipe) with the relief of a cement plastered
# K2 front a decade or two old (k2_kit_04, 2024-10; k2_kit_01, 2024-10): the float's waviness of about a millimetre
# and the sand grain of the render; hairline shrinkage cracks running out of the opening's corners at about 45 degrees
# (the classic crack of an infill wall round a window, 1.2 mm deep); a drip lip under the chhajja's nose (P2-1047); knocks
# on the chhajja's and the sill's nose; softened arrises (8 mm on plaster and concrete, 2 to 3 mm on the steel and the
# aluminium). Every relief is under 5 mm; where the dirt sits in colour comes from the baked maps
# (tools/assets/wear_blender.py). Round 2 (P2-1047): the grille's bars at the model's uneven step (bar_x) and the
# curtain's folds behind the glass (3 mm, a fold every 9 cm), so the curtain reads as cloth, not a flat colour.
# Deterministic.
import importlib.util
import math
import os
import sys

sys.dont_write_bytecode = True
SEED = 9661
STEP = 0.005
_HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def grid(np, x0, x1, z0, z1, y, step, hole=None):
    """A dense grid on the plane y (normal +Y) from x0..x1, z0..z1; `hole` (hx0, hx1, hz0, hz1) leaves the opening out.
    The grid lines run through the hole's edges, so its rim is straight. Returns V, N, F."""
    def axis(a0, a1, cuts):
        pts = sorted(set([a0, a1] + [c for c in cuts if a0 < c < a1]))
        out = []
        for a, b in zip(pts, pts[1:]):
            n = max(1, int(math.ceil((b - a) / step)))
            out.extend(np.linspace(a, b, n + 1)[:-1].tolist())
        out.append(a1)
        return np.array(out)
    gx = axis(x0, x1, [hole[0], hole[1]] if hole else [])
    gz = axis(z0, z1, [hole[2], hole[3]] if hole else [])
    nx, nz = len(gx), len(gz)
    X, Z = np.meshgrid(gx, gz, indexing="ij")
    V = np.stack([X.ravel(), np.full(nx * nz, y), Z.ravel()], axis=1)
    i = (np.arange(nx - 1)[:, None] * nz + np.arange(nz - 1)[None, :]).ravel()
    # +Y facing: (x, z) -> (x, z+1) -> (x+1, z+1) -> (x+1, z)
    F = np.stack([i, i + 1, i + nz + 1, i + nz], axis=1)
    if hole:
        cx = (V[F[:, 0], 0] + V[F[:, 2], 0]) * 0.5
        cz = (V[F[:, 0], 2] + V[F[:, 2], 2]) * 0.5
        F = F[~((cx > hole[0]) & (cx < hole[1]) & (cz > hole[2]) & (cz < hole[3]))]
    used = np.unique(F)
    remap = np.full(len(V), -1)
    remap[used] = np.arange(len(used))
    V = V[used]
    return V, np.tile([0.0, 1.0, 0.0], (len(V), 1)), remap[F]


def plane(np, origin, du, dv, normal, step):
    """A dense grid from origin along du and dv, wound to face `normal`. Returns V, N, F."""
    o, du, dv = np.array(origin, float), np.array(du, float), np.array(dv, float)
    nu = max(2, int(math.ceil(np.linalg.norm(du) / step)) + 1)
    nv = max(2, int(math.ceil(np.linalg.norm(dv) / step)) + 1)
    s = np.linspace(0, 1, nu)[:, None, None]
    t = np.linspace(0, 1, nv)[None, :, None]
    V = (o + s * du + t * dv).reshape(-1, 3)
    i = (np.arange(nu - 1)[:, None] * nv + np.arange(nv - 1)[None, :]).ravel()
    F = np.stack([i, i + nv, i + nv + 1, i + 1], axis=1)
    if float(np.dot(np.cross(du, dv), normal)) < 0:
        F = F[:, ::-1]
    n = np.array(normal, float)
    return V, np.tile(n / np.linalg.norm(n), (len(V), 1)), F


def cracks(np, V, lines, width, depth):
    """Hairline cracks: polylines; a vertex near one sinks by depth with a soft V profile."""
    d = np.zeros(len(V))
    for pts in lines:
        for a, b in zip(pts, pts[1:]):
            a, b = np.array(a), np.array(b)
            ab = b - a
            L2 = float(ab @ ab) or 1.0
            t = np.clip(((V - a) @ ab) / L2, 0, 1)
            dist = np.linalg.norm(V - (a + t[:, None] * ab), axis=1)
            d = np.minimum(d, -depth * np.clip(1 - dist / width, 0, 1))
    return d


def crack_line(rng, start, direction, length, seg=0.05, wander=0.012):
    """A wandering polyline on the wall face (y fixed) from start along the (dx, dz) direction."""
    pts = [start]
    x, y, z = start
    dx, dz = direction
    n = int(length / seg)
    for _ in range(n):
        x += dx * seg + rng.uniform(-wander, wander)
        z += dz * seg + rng.uniform(-wander, wander)
        pts.append((x, y, z))
    return pts


def build(bpy, np, lod0s, extra=None, name="k2_window_bay_high"):
    """The bay's high mesh; `extra(np, col, add)` adds a variant's parts (k2_window_bay_ac, P2-1047): add(V, N, F, d)."""
    col = _load("cp_column_recipe", os.path.join(_HERE, "cp_column.py"))
    m = _load("k2_window_bay_model", os.path.join(_HERE, "..", "blender_models", "k2_window_bay.py"))
    rng = np.random.default_rng(SEED)
    ext = 0.03
    plaster, concrete, metal, glass = [], [], [], []

    # the wall face with its opening, run a little past the bay's ends (the neighbour's wall continues it)
    plaster.append(grid(np, -m.HW - ext, m.HW + ext, m.BAND_Z - 0.01, m.H + ext, m.FACE, STEP,
                        hole=(-m.OX, m.OX, m.OZ0, m.OZ1)))
    # the reveals
    d = m.FACE - m.REVEAL + 0.004
    plaster.append(plane(np, (-m.OX, m.REVEAL - 0.004, m.OZ0), (0, d, 0), (0, 0, m.OZ1 - m.OZ0), (1, 0, 0), STEP))
    plaster.append(plane(np, (m.OX, m.REVEAL - 0.004, m.OZ0), (0, d, 0), (0, 0, m.OZ1 - m.OZ0), (-1, 0, 0), STEP))
    plaster.append(plane(np, (-m.OX, m.REVEAL - 0.004, m.OZ1), (2 * m.OX, 0, 0), (0, d, 0), (0, 0, -1), STEP))
    concrete.append(plane(np, (-m.OX, m.REVEAL - 0.004, m.OZ0), (2 * m.OX, 0, 0), (0, d, 0), (0, 0, 1), STEP))
    # the slab edge band (rounded, its ends run on)
    plaster.append(col.rounded_box(np, (-m.HW - ext, m.FACE - 0.02, -0.02), (m.HW + ext, m.BAND_Y, m.BAND_Z), 0.008, STEP, skip_bottom=False))
    # the sill
    concrete.append(col.rounded_box(np, (-m.SILL_X, m.FACE - 0.02, m.SILL_Z[0]), (m.SILL_X, m.SILL_Y, m.SILL_Z[1]), 0.008, STEP, skip_bottom=False))
    # the chhajja: a rounded slab, then its top bent down toward the edge (the low's slope)
    V, N, F = col.rounded_box(np, (-m.CH_X, m.FACE - 0.03, m.CH_Z), (m.CH_X, m.CH_Y, m.CH_Z + m.CH_T[0]), 0.008, STEP, skip_bottom=False)
    t = np.clip((V[:, 1] - m.FACE) / (m.CH_Y - m.FACE), 0, 1)
    up = np.clip((V[:, 2] - m.CH_Z) / m.CH_T[0], 0, 1)
    V = V.copy()
    V[:, 2] -= (m.CH_T[0] - m.CH_T[1]) * t * up
    concrete.append((V, N, F))
    # the drip lip under the nose (P2-1047)
    concrete.append(col.rounded_box(np, (-m.CH_X, m.CH_Y - m.LIP[0], m.CH_Z - m.LIP[1]), (m.CH_X, m.CH_Y, m.CH_Z + 0.01), 0.006, STEP, skip_bottom=False))

    # the aluminium: the outer frame's four bars and the two sashes (bars and glass)
    fx0, fx1, fz0, fz1 = -m.OX + m.FR, m.OX - m.FR, m.OZ0 + m.FR, m.OZ1 - m.FR
    y0, y1 = m.FR_Y
    fs = 0.004
    for lo, hi in (((-m.OX, y0, m.OZ0), (m.OX, y1, fz0)), ((-m.OX, y0, fz1), (m.OX, y1, m.OZ1)),
                   ((-m.OX, y0, fz0), (fx0, y1, fz1)), ((fx1, y0, fz0), (m.OX, y1, fz1))):
        metal.append(col.rounded_box(np, lo, hi, 0.003, fs, skip_bottom=False))
    folds = []
    for k, (sx0, sx1, (sy0, sy1)) in enumerate(((fx0, m.SASH * 0.5, m.SASH_Y[0]), (-m.SASH * 0.5, fx1, m.SASH_Y[1]))):
        gz0, gz1 = fz0 + m.SASH, fz1 - m.SASH
        for lo, hi in (((sx0, sy0, fz0), (sx1, sy1, gz0)), ((sx0, sy0, gz1), (sx1, sy1, fz1)),
                       ((sx0, sy0, gz0), (sx0 + m.SASH, sy1, gz1)), ((sx1 - m.SASH, sy0, gz0), (sx1, sy1, gz1))):
            metal.append(col.rounded_box(np, lo, hi, 0.003, fs, skip_bottom=False))
        gy = (sy0 + sy1) * 0.5
        gx0, gx1 = sx0 + m.SASH, sx1 - m.SASH
        glass.append(plane(np, (gx0 - 0.004, gy, gz0 - 0.004), (gx1 - gx0 + 0.008, 0, 0),
                           (0, 0, gz1 - gz0 + 0.008), (0, 1, 0), 0.01))
        # the curtain's span on this sash: the outer part of the clear (front) sash, all of the back one
        folds.append((gx0, gx0 + (gx1 - gx0) * m.CURTAIN_X) if k == 0 else (gx0, gx1))

    # the grille: front frame, bars, rails, cheeks, top and foot (2 mm round arrises on the steel)
    gy0, gy1 = m.GR_Y - m.BAR, m.GR_Y
    X, Z0, Z1 = m.GR_X, m.GR_Z[0], m.GR_Z[1]
    ps = 0.004
    steel = [((-X, gy0, Z0), (X, gy1, Z0 + 0.02)), ((-X, gy0, Z1 - 0.02), (X, gy1, Z1)),
             ((-X, gy0, Z0), (-X + 0.02, gy1, Z1)), ((X - 0.02, gy0, Z0), (X, gy1, Z1))]
    n = 15
    step = (2 * X - 0.04) / (n + 1)
    for i in range(n):
        x = m.bar_x(i, n, step)
        steel.append(((x - m.BAR / 2, gy0 + 0.001, Z0 + 0.01), (x + m.BAR / 2, gy1 - 0.001, Z1 - 0.01)))
    for zr in (1.36, 1.80):
        steel.append(((-X + 0.01, gy1 - m.FLAT[1] - 0.004, zr), (X - 0.01, gy1 + 0.002, zr + m.FLAT[0])))
    for s in (-1, 1):
        steel.append(((s * X - 0.003, m.FACE - 0.01, Z0), (s * X + 0.003, gy0 + 0.002, Z1)))
    steel.append(((-X, m.FACE - 0.01, Z1 - 0.006), (X, gy0 + 0.002, Z1)))
    steel.append(((-X, m.FACE - 0.01, Z0), (X, gy0 + 0.002, Z0 + 0.006)))
    paint = [col.rounded_box(np, lo, hi, 0.002, ps, skip_bottom=False) for lo, hi in steel]

    # cracks out of the opening's corners, and knocks on the noses
    lines = [crack_line(rng, (m.OX, m.FACE, m.OZ1), (0.7, 0.7), 0.55), crack_line(rng, (-m.OX, m.FACE, m.OZ1), (-0.7, 0.7), 0.35),
             crack_line(rng, (m.OX, m.FACE, m.OZ0), (0.7, -0.7), 0.4), crack_line(rng, (-m.OX, m.FACE, m.OZ0), (-0.6, -0.8), 0.6),
             crack_line(rng, (0.35, m.FACE, m.H), (0.05, -1.0), 0.3)]
    sites = [np.array([rng.uniform(-m.CH_X, m.CH_X), m.CH_Y, m.CH_Z + rng.uniform(0.0, 0.06)]) for _ in range(9)]
    sites += [np.array([rng.uniform(-m.SILL_X, m.SILL_X), m.SILL_Y, m.SILL_Z[1]]) for _ in range(6)]

    verts, faces, base = [], [], 0

    def add(V, N, F, d):
        nonlocal base
        verts.append(V + N * d[:, None])
        faces.append(F + base)
        base += len(V)

    for V, N, F in plaster:
        d = 0.0008 * col.fbm(np, V, 0.16, SEED + 1)
        d += 0.00025 * col.fbm(np, V, 0.012, SEED + 2, octaves=2)
        d += 0.0001 * col.fbm(np, V, 0.003, SEED + 3, octaves=2)
        d += cracks(np, V, lines, 0.0014, 0.0012)
        add(V, N, F, d)
    for V, N, F in concrete:
        d = 0.0006 * col.fbm(np, V, 0.1, SEED + 4)
        d += 0.0002 * col.fbm(np, V, 0.008, SEED + 5, octaves=2)
        # the drip groove under the chhajja's edge, 4 mm deep, 10 mm wide, 35 mm in from the edge
        d += col.chips(np, V, sites, rng, (0.0015, 0.0045), (0.01, 0.035))
        add(V, N, F, d)
    for V, N, F in paint:
        add(V, N, F, 0.00012 * col.fbm(np, V, 0.02, SEED + 6, octaves=2))
    for V, N, F in metal:
        add(V, N, F, np.zeros(len(V)))
    for (V, N, F), (c0, c1) in zip(glass, folds):
        # the curtain's folds seen through the glass: soft vertical pleats, 3 mm, one every 9 cm (P2-1047)
        on = (V[:, 0] > c0) & (V[:, 0] < c1)
        add(V, N, F, -0.003 * on * (0.5 + 0.5 * np.cos(2 * math.pi * (V[:, 0] - c0) / 0.09)))
    if extra:
        extra(np, col, add)
    V = np.concatenate(verts)
    F = np.concatenate(faces)
    return _mesh(bpy, np, name, V, F)


def _mesh(bpy, np, name, V, F):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.astype(np.float32).ravel())
    me.loops.add(len(F) * 4)
    me.loops.foreach_set("vertex_index", F.astype(np.int32).ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set("loop_start", (np.arange(len(F)) * 4).astype(np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(F), 4, dtype=np.int32))
    me.update()
    me.validate()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    mat = bpy.data.materials.new("high")
    mat.use_nodes = True
    me.materials.append(mat)
    return ob
