# High mesh recipe of cp_walk_strip (P2-836; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/cp_walk_strip.py (built in Blender). This builds the same 2.3 by 3.5 m
# floor on a 4 mm grid with the relief of old stone flags under a colonnade (cp_kit_27 and cp_kit_04, 2021 and 2025):
#   - each flag laid a little out of true: a tilt of up to 1.2 mm across it and a slow dish
#   - the joints between a flag and a band open by 3 mm and 2 mm deep, the pointing gone in places
#   - the flags' arrises worn round, a few corner chips
#   - a worn path along the middle of the walk, 1 mm deep, where the feet go
#   - the stone's own fine grain (0.15 mm) on the flags; the bands smoother (a finer, polished stone)
# Every relief is under 5 mm; where dirt sits in colour comes from the baked maps (tools/assets/wear_blender.py).
import importlib.util
import math
import os

SEED = 8362
STEP = 0.004
_HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build(bpy, np, lod0s):
    col = _load("cp_column_recipe", os.path.join(_HERE, "cp_column.py"))
    bay = _load("cp_colonnade_bay_recipe", os.path.join(_HERE, "cp_colonnade_bay.py"))
    m = _load("cp_walk_strip_model", os.path.join(_HERE, "..", "blender_models", "cp_walk_strip.py"))
    rng = np.random.default_rng(SEED)
    hx, hy, top, bw = m.HALF_X, m.HALF_Y, m.TOP, m.BAND_W
    V, F = bay.grid(np, (-hx, -hy, top), (2 * hx, 0, 0), (0, 2 * hy, 0), STEP)
    x, y = V[:, 0], V[:, 1]

    def band_dist(c, centres):
        return np.min(np.abs(c[:, None] - np.array(centres)[None, :]), axis=1)

    dx = band_dist(x, m.BANDS_X)
    dy = band_dist(y, m.BANDS_Y)
    on_band = (dx < bw / 2) | (dy < bw / 2)
    # distance to the nearest joint (a band's edge), inside a flag or a band
    edge = np.minimum(np.abs(dx - bw / 2), np.abs(dy - bw / 2))
    d = np.zeros(len(V))
    # flags: a tilt and a dish per flag, keyed by the flag's cell
    fx = np.searchsorted(np.array(m.BANDS_X), x)
    fy = np.searchsorted(np.array(m.BANDS_Y), y)
    cell = fx * 7 + fy
    for c in np.unique(cell[~on_band]):
        sel = (cell == c) & ~on_band
        cx, cy = x[sel].mean(), y[sel].mean()
        ax, ay = rng.uniform(-1, 1, 2) * 0.0012 / 1.6
        d[sel] += ax * (x[sel] - cx) + ay * (y[sel] - cy)
        d[sel] -= 0.0006 * ((x[sel] - cx) ** 2 + (y[sel] - cy) ** 2) / 0.8
    # the joints: open 3 mm, 2 mm deep, the pointing gone in places
    gone = col.vnoise(np, V, 0.25, SEED + 1) > 0.45
    d -= np.where(edge < 0.0015, 0.002 * np.where(gone, 1.0, 0.45), 0.0)
    # worn arrises: the last 6 mm of a flag rounds down 0.8 mm into the joint
    d -= np.where(~on_band, 0.0008 * col.smooth(np, 0.006, 0.0015, edge), 0.0)
    # corner chips of the flags
    sites = []
    for cxx in m.BANDS_X:
        for cyy in m.BANDS_Y:
            for sx in (-1, 1):
                for sy in (-1, 1):
                    if rng.uniform() < 0.3:
                        sites.append(np.array([cxx + sx * (bw / 2 + 0.004), cyy + sy * (bw / 2 + 0.004), top]))
    d += col.chips(np, V, sites, rng, (0.0015, 0.003), (0.01, 0.025))
    # the worn path along the walk, where the feet go (about a metre wide, a little toward the shops of mid walk)
    d -= 0.001 * np.exp(-((y + 0.5) / 0.55) ** 2) * (0.7 + 0.3 * col.vnoise(np, V, 0.4, SEED + 2))
    # grain: the flags' fine stone, the bands smoother
    d += np.where(on_band, 0.00004, 0.00015) * col.fbm(np, V, 0.003, SEED + 3, octaves=2)
    d += 0.0003 * col.fbm(np, V, 0.2, SEED + 4)
    V = V + np.array([0.0, 0.0, 1.0]) * d[:, None]
    # the 10 mm edge on the road side
    E, EF = bay.grid(np, (-hx, hy, 0.0), (0, 0, top), (2 * hx, 0, 0), 0.002)
    E = E + np.array([0.0, 1.0, 0.0]) * (0.0004 * col.fbm(np, E, 0.01, SEED + 5))[:, None]
    V = np.concatenate([V, E])
    F = np.concatenate([F, EF + len(V) - len(E)])
    return bay._mesh(bpy, np, "cp_walk_strip_high", V, F)
