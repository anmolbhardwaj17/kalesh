# High mesh recipe of cp_colonnade_bay (P2-836; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/cp_colonnade_bay.py (built in Blender). This builds the same beam, cross
# beam, ceiling and wall strip dense (rounded boxes and grids on a 6 mm step, the helpers of cp_column.py's recipe)
# with the relief of old whitewashed lime plaster overhead (cp_kit_27 and cp_kit_26, 2021-03): a hand-floated
# waviness of about a millimetre, brushed whitewash, softened arrises (12 mm), a few fine settlement cracks across the
# ceiling and up the beam's face (1.5 mm deep), and knocks on the beam's lower front arris. Every relief is under 5 mm;
# where the dirt sits in colour comes from the baked maps (tools/assets/wear_blender.py). Deterministic.
import importlib.util
import math
import os

SEED = 8361
STEP = 0.006
_HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def grid(np, origin, du, dv, step):
    """A dense quad grid from origin along du and dv (3-vectors). Returns V, F; the normal is du x dv."""
    o, du, dv = np.array(origin, float), np.array(du, float), np.array(dv, float)
    nu = max(2, int(math.ceil(np.linalg.norm(du) / step)) + 1)
    nv = max(2, int(math.ceil(np.linalg.norm(dv) / step)) + 1)
    s = np.linspace(0, 1, nu)[:, None, None]
    t = np.linspace(0, 1, nv)[None, :, None]
    V = (o + s * du + t * dv).reshape(-1, 3)
    i = (np.arange(nu - 1)[:, None] * nv + np.arange(nv - 1)[None, :]).ravel()
    F = np.stack([i, i + nv, i + nv + 1, i + 1], axis=1)
    return V, F


def cracks(np, V, axis_pts, width, depth):
    """Fine cracks: polylines (lists of points); a vertex near one sinks by depth with a soft V profile."""
    d = np.zeros(len(V))
    for pts in axis_pts:
        for a, b in zip(pts, pts[1:]):
            a, b = np.array(a), np.array(b)
            ab = b - a
            L2 = float(ab @ ab) or 1.0
            t = np.clip(((V - a) @ ab) / L2, 0, 1)
            dist = np.linalg.norm(V - (a + t[:, None] * ab), axis=1)
            d = np.minimum(d, -depth * np.clip(1 - dist / width, 0, 1))
    return d


def build(bpy, np, lod0s):
    col = _load("cp_column_recipe", os.path.join(_HERE, "cp_column.py"))
    m = _load("cp_colonnade_bay_model", os.path.join(_HERE, "..", "blender_models", "cp_colonnade_bay.py"))
    rng = np.random.default_rng(SEED)
    H, ext = m.HALF, 0.04
    y0, y1 = m.AXIS - m.BEAM_D, m.AXIS + m.BEAM_D
    parts = []
    # the beam, its open ends run a little past the bay (the neighbour's beam continues it)
    parts.append(col.rounded_box(np, (-H - ext, y0, m.BEAM_Z[0]), (H + ext, y1, m.BEAM_Z[1]), 0.012, STEP, skip_bottom=False))
    # the cross beam at the -x end
    parts.append(col.rounded_box(np, (-H - m.CROSS_W, m.FACE - ext, m.CROSS_Z), (-H + m.CROSS_W, y0 + ext, m.CEIL_Z + ext), 0.012, STEP, skip_bottom=False))
    # the ceiling (facing down: y then x) and the wall strip (facing the road: z then x)
    V, F = grid(np, (-H - ext, m.FACE - ext, m.CEIL_Z), (0, y0 - m.FACE + 2 * ext, 0), (2 * H + 2 * ext, 0, 0), STEP)
    parts.append((V, V * 0 + np.array([0.0, 0.0, -1.0]), F))
    V, F = grid(np, (-H - ext, m.FACE, m.WALL_Z - ext), (0, 0, m.CEIL_Z - m.WALL_Z + 2 * ext), (2 * H + 2 * ext, 0, 0), STEP)
    parts.append((V, V * 0 + np.array([0.0, 1.0, 0.0]), F))

    # settlement cracks across the ceiling from the wall toward the beam, and one up the beam's front face
    lines = []
    for x in (-0.55, 0.62):
        pts, y = [], m.FACE
        xx = x
        while y < y0:
            pts.append((xx, y, m.CEIL_Z))
            y += 0.12
            xx += rng.uniform(-0.03, 0.03)
        lines.append(pts)
    pts, z, xx = [], m.BEAM_Z[0], 0.3
    while z < m.BEAM_Z[1]:
        pts.append((xx, y1, z))
        z += 0.08
        xx += rng.uniform(-0.02, 0.02)
    lines.append(pts)
    # knocks on the beam's lower front arris (ladders, poles of the hawkers' stalls)
    sites = [np.array([rng.uniform(-H, H), y1, m.BEAM_Z[0]]) for _ in range(10)]

    verts, faces, base = [], [], 0
    for V, N, F in parts:
        d = 0.0009 * col.fbm(np, V, 0.14, SEED + 1)
        d += 0.0002 * col.fbm(np, V * np.array([1.0, 0.1, 1.0]), 0.012, SEED + 2, octaves=2)
        d += 0.0001 * col.fbm(np, V, 0.004, SEED + 3, octaves=2)
        d += cracks(np, V, lines, 0.0012, 0.0015)
        d += col.chips(np, V, sites, rng, (0.0015, 0.004), (0.01, 0.03))
        verts.append(V + N * d[:, None])
        faces.append(F + base)
        base += len(V)
    V = np.concatenate(verts)
    F = np.concatenate(faces)
    return _mesh(bpy, np, "cp_colonnade_bay_high", V, F)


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
