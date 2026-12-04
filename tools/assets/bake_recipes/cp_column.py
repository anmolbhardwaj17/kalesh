# High mesh recipe of cp_column (P2-836; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/cp_column.py (built in Blender, PROFILE there). This builds the same
# column dense (a 384 sided lathe with a ring every 3 mm, the plinth and abacus as rounded boxes on a 4 mm grid) and
# gives it the relief of a whitewashed lime plaster column of Connaught Place (cp_kit_29 and cp_kit_28, 2021-03):
#   - hand-floated plaster, not lathe-true: a slow waviness of about a millimetre, the brushed whitewash on top
#   - softened arrises: the plinth and abacus edges rounded to about 12 mm, the coats piled into the corners
#   - knocks: chips back through the coats at the plinth's edges and corners (feet, carts, bumpers; the photos show
#     the plinth corners worn to the brick), on the torus belly and a few on the shaft at knee and hip height
#   - the foot: the bottom 3 cm of the plinth rough where it meets the walk
# Every relief here is under 5 mm (the source ladder: noise only for relief under 5 mm); where wear sits in colour
# comes from the baked curvature, occlusion and position maps (tools/assets/wear_blender.py), not from here.
# Blender space: +Z up, the column on the Z axis. Deterministic: a fixed seed, plain numpy.
import importlib.util
import math
import os
import sys

SEED = 836
SEG = 384
STEP = 0.003
GRID = 0.004
ROUND = 0.012

_HERE = os.path.dirname(os.path.abspath(__file__))
_MODEL = os.path.join(_HERE, "..", "blender_models", "cp_column.py")


def model():
    sys.path.insert(0, os.path.dirname(_MODEL))
    spec = importlib.util.spec_from_file_location("cp_column_model", _MODEL)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def resample(pts, step):
    out = [pts[0]]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        d = math.hypot(r1 - r0, z1 - z0)
        n = max(1, int(math.ceil(d / step)))
        for k in range(1, n + 1):
            t = k / n
            out.append((r0 + (r1 - r0) * t, z0 + (z1 - z0) * t))
    return out


def hash3(np, ix, iy, iz, seed):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
    h = h & 0xFFFFFFFF
    h = (h ^ (h >> 13)) * 1274126177 & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF).astype(np.float64) / float(0xFFFFFF)


def vnoise(np, p, cell, seed):
    q = p / cell
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    acc = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                acc = acc + w * hash3(np, i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return acc


def fbm(np, p, cell, seed, octaves=3):
    s = 0.0
    a = 1.0
    t = 0.0
    for o in range(octaves):
        s = s + a * (vnoise(np, p, cell / (2 ** o), seed + o * 31) - 0.5)
        t += a
        a *= 0.5
    return s / t * 2.0


def lathe(np, prof, seg):
    rows = len(prof)
    ang = np.arange(seg) * (2 * math.pi / seg)
    r = np.array([p[0] for p in prof])
    z = np.array([p[1] for p in prof])
    V = np.zeros((rows * seg, 3))
    N = np.zeros_like(V)
    for k in range(rows):
        a = prof[max(0, k - 1)]
        b = prof[min(rows - 1, k + 1)]
        tr, tz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(tr, tz) or 1.0
        nr, nz = tz / L, -tr / L
        V[k * seg:(k + 1) * seg, 0] = r[k] * np.cos(ang)
        V[k * seg:(k + 1) * seg, 1] = r[k] * np.sin(ang)
        V[k * seg:(k + 1) * seg, 2] = z[k]
        N[k * seg:(k + 1) * seg, 0] = nr * np.cos(ang)
        N[k * seg:(k + 1) * seg, 1] = nr * np.sin(ang)
        N[k * seg:(k + 1) * seg, 2] = nz
    F = []
    for k in range(rows - 1):
        a0 = k * seg
        b0 = (k + 1) * seg
        j = np.arange(seg)
        j2 = (j + 1) % seg
        F.append(np.stack([a0 + j, a0 + j2, b0 + j2, b0 + j], axis=1))
    return V, N, np.concatenate(F)


def rounded_box(np, lo, hi, rr, step, skip_bottom=True):
    """A box from lo to hi with every edge rounded to rr: six dense grids, each vertex pushed onto the rounded
    surface (the inner box grown by rr). Returns V, N, F (quads)."""
    lo = np.array(lo, dtype=np.float64)
    hi = np.array(hi, dtype=np.float64)
    Vs, Fs = [], []
    base = 0
    for axis in range(3):
        for side in (0, 1):
            if skip_bottom and axis == 2 and side == 0:
                continue
            u, v = [a for a in range(3) if a != axis]
            nu = max(2, int(math.ceil((hi[u] - lo[u]) / step)) + 1)
            nv = max(2, int(math.ceil((hi[v] - lo[v]) / step)) + 1)
            gu = np.linspace(lo[u], hi[u], nu)
            gv = np.linspace(lo[v], hi[v], nv)
            U, W = np.meshgrid(gu, gv, indexing="ij")
            P = np.zeros((nu * nv, 3))
            P[:, u] = U.ravel()
            P[:, v] = W.ravel()
            P[:, axis] = hi[axis] if side else lo[axis]
            Vs.append(P)
            i = np.arange(nu - 1)[:, None] * nv + np.arange(nv - 1)[None, :]
            i = i.ravel()
            q = np.stack([i, i + nv, i + nv + 1, i + 1], axis=1)
            # outward winding
            flip = (side == 0) ^ (axis == 1)
            if flip:
                q = q[:, ::-1]
            Fs.append(q + base)
            base += nu * nv
    V = np.concatenate(Vs)
    inner = np.clip(V, lo + rr, hi - rr)
    d = V - inner
    L = np.linalg.norm(d, axis=1)
    L[L == 0] = 1.0
    N = d / L[:, None]
    V = inner + N * rr
    return V, N, np.concatenate(Fs)


def smooth(np, e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def chips(np, V, sites, rng, depth, radius):
    """Dents at the sites: a ragged round pit of the given depth range (metres) and radius range."""
    d = np.zeros(len(V))
    for c in sites:
        rad = rng.uniform(*radius)
        dep = rng.uniform(*depth)
        dist2 = np.sum((V - c) ** 2, axis=1)
        near = dist2 < (rad * 1.6) ** 2
        if not near.any():
            continue
        dist = np.sqrt(dist2[near])
        ragged = rad * (1.0 + 0.35 * fbm(np, V[near], rad * 0.6, SEED + int(rng.integers(1, 1 << 20)), octaves=2))
        # a flat broken floor with a steep lip
        d[near] = np.minimum(d[near], -dep * smooth(np, ragged, ragged * 0.7, dist))
    return d


def build(bpy, np, lod0s):
    m = model()
    rng = np.random.default_rng(SEED)
    parts = []
    # the shaft and mouldings, a ring every 3 mm
    prof = resample(m.profile(0), STEP)
    V, N, F = lathe(np, prof, SEG)
    parts.append(("lathe", V, N, F))
    p, a = m.PLINTH, m.ABACUS
    parts.append(("plinth",) + rounded_box(np, (-p, -p, 0.0), (p, p, m.PLINTH_H), ROUND, GRID))
    parts.append(("abacus",) + rounded_box(np, (-a, -a, m.ABACUS_Z), (a, a, m.TOP), ROUND, GRID, skip_bottom=False))

    # knock sites: the plinth's top edges and corners, the torus belly, a few on the shaft, the abacus corners
    sites = []
    for _ in range(46):
        t = rng.uniform(-p, p)
        side = rng.integers(0, 4)
        z = rng.choice([m.PLINTH_H, rng.uniform(0.0, m.PLINTH_H)], p=[0.6, 0.4])
        xy = [(t, -p), (t, p), (-p, t), (p, t)][side]
        if z < m.PLINTH_H and rng.uniform() < 0.5:
            xy = (math.copysign(p, xy[0]), math.copysign(p, xy[1]))  # a corner, worn the most
        sites.append(np.array([xy[0], xy[1], z]))
    for _ in range(22):
        ang = rng.uniform(0, 2 * math.pi)
        sites.append(np.array([0.47 * math.cos(ang), 0.47 * math.sin(ang), 0.215 + rng.uniform(-0.03, 0.03)]))
    for _ in range(14):
        ang = rng.uniform(0, 2 * math.pi)
        z = rng.uniform(0.4, 1.3)
        r = m.shaft(z)
        sites.append(np.array([r * math.cos(ang), r * math.sin(ang), z]))
    for _ in range(8):
        sx, sy = rng.choice([-1, 1]), rng.choice([-1, 1])
        sites.append(np.array([sx * a, sy * a, rng.uniform(m.ABACUS_Z, m.TOP)]))

    verts, faces = [], []
    base = 0
    for name, V, N, F in parts:
        d = np.zeros(len(V))
        # hand-floated plaster: about a millimetre of slow waviness, finer brush marks of the whitewash on top
        d += 0.0009 * fbm(np, V, 0.12, SEED + 1)
        streak = V * np.array([1.0, 1.0, 0.08])
        d += 0.00025 * fbm(np, streak, 0.01, SEED + 2, octaves=2)
        d += 0.00012 * fbm(np, V, 0.0035, SEED + 3, octaves=2)
        # the knocks, through the coats (at most 4.5 mm)
        d += chips(np, V, sites, rng, (0.0015, 0.0045), (0.008, 0.035))
        # the foot of the plinth, rough where it meets the walk
        if name == "plinth":
            d += smooth(np, 0.03, 0.0, V[:, 2]) * 0.0015 * fbm(np, V, 0.008, SEED + 5)
        V = V + N * d[:, None]
        verts.append(V)
        faces.append(F + base)
        base += len(V)
    V = np.concatenate(verts)
    F = np.concatenate(faces)
    me = bpy.data.meshes.new("cp_column_high")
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
    ob = bpy.data.objects.new("cp_column_high", me)
    bpy.context.scene.collection.objects.link(ob)
    mat = bpy.data.materials.new("high")
    mat.use_nodes = True
    me.materials.append(mat)
    return ob
