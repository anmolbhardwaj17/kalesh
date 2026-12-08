# High mesh recipe of k2_window_bay_ac (P2-1047; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The bay is k2_window_bay's recipe unchanged (its build with an `extra`); this adds the outdoor AC unit of
# tools/assets/blender_models/k2_window_bay_ac.py dense: the casing as a rounded box (12 mm radius, the pressed sheet's
# edge) with the seam of its service panel (1.5 mm) and four screw heads, the fan as a disc a little behind the guard,
# the guard's three rings and four spokes as round wire (4 mm), the two steel angle brackets under it (arm and strut), the insulated pipe pair
# and the cable as round tubes bent into the wall. Every relief is under 5 mm; where the dust, rust and the drain's
# stain sit in colour comes from the baked maps (tools/assets/wear_blender.py). Deterministic.
import importlib.util
import math
import os
import sys

sys.dont_write_bytecode = True
_HERE = os.path.dirname(os.path.abspath(__file__))
STEP = 0.005


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def tube(np, a, c, r, seg=16, step=0.01):
    """A round tube from a to c (any direction), open ends. Returns V, N, F (normals out)."""
    a, c = np.array(a, float), np.array(c, float)
    d = c - a
    L = float(np.linalg.norm(d))
    w = d / L
    up = np.array([0.0, 0.0, 1.0]) if abs(w[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(w, up)
    u /= np.linalg.norm(u)
    v = np.cross(w, u)
    n = max(2, int(math.ceil(L / step)) + 1)
    s = np.linspace(0, 1, n)
    t = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    dirs = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
    V = (a + s[:, None, None] * d + r * dirs[None, :, :]).reshape(-1, 3)
    N = np.tile(dirs, (n, 1))
    i = np.arange(n - 1)[:, None] * seg
    j = np.arange(seg)[None, :]
    j2 = (j + 1) % seg
    F = np.stack([i + j, i + j2, i + seg + j2, i + seg + j], axis=-1).reshape(-1, 4)
    # wind out: (u, v, w) is right handed, so j -> j2 -> along w faces out
    return V, N, F


def torus(np, cx, y, cz, R, r, seg=96, sides=10):
    """A ring of round wire in the plane y, centre (cx, cz). Returns V, N, F."""
    t = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    p = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    T, P = np.meshgrid(t, p, indexing="ij")
    radial = np.stack([np.cos(T), np.zeros_like(T), np.sin(T)], axis=-1)
    nrm = np.cos(P)[..., None] * radial + np.sin(P)[..., None] * np.array([0.0, 1.0, 0.0])
    V = (np.array([cx, y, cz]) + R * radial + r * nrm).reshape(-1, 3)
    N = nrm.reshape(-1, 3)
    i = np.arange(seg)[:, None]
    j = np.arange(sides)[None, :]
    i2, j2 = (i + 1) % seg, (j + 1) % sides
    F = np.stack([i * sides + j, i * sides + j2, i2 * sides + j2, i2 * sides + j], axis=-1).reshape(-1, 4)
    return V, N, F


def polar_disc(np, cx, y, cz, R, rings=40, seg=96):
    """A flat disc facing +Y as a polar grid. Returns V, N, F."""
    r = np.linspace(0.002, R, rings)
    t = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    Rr, T = np.meshgrid(r, t, indexing="ij")
    V = np.stack([cx + Rr * np.cos(T), np.full(Rr.shape, y), cz + Rr * np.sin(T)], axis=-1).reshape(-1, 3)
    i = np.arange(rings - 1)[:, None] * seg
    j = np.arange(seg)[None, :]
    j2 = (j + 1) % seg
    F = np.stack([i + j, i + j2, i + seg + j2, i + seg + j], axis=-1).reshape(-1, 4)
    return V, np.tile([0.0, 1.0, 0.0], (len(V), 1)), F


def build(bpy, np, lod0s):
    base = _load("k2_window_bay_recipe", os.path.join(_HERE, "k2_window_bay.py"))
    m = _load("k2_window_bay_ac_model", os.path.join(_HERE, "..", "blender_models", "k2_window_bay_ac.py"))

    def unit(np, col, add):
        x0, x1 = m.AC_X
        y0, y1 = m.AC_Y
        z0, z1 = m.AC_Z
        V, N, F = col.rounded_box(np, (x0, y0, z0), (x1, y1, z1), 0.012, STEP, skip_bottom=False)
        d = 0.00015 * col.fbm(np, V, 0.05, 10471, octaves=2)
        front = N[:, 1] > 0.9
        # the service panel's seam and four screw heads on the front
        seam = np.clip(1 - np.abs(V[:, 0] - (x0 + 0.58)) / 0.0015, 0, 1) * front
        d -= 0.0015 * seam
        for sx, sz in ((x0 + 0.61, z0 + 0.06), (x0 + 0.61, z1 - 0.06), (x1 - 0.03, z0 + 0.06), (x1 - 0.03, z1 - 0.06)):
            dist = np.sqrt((V[:, 0] - sx) ** 2 + (V[:, 2] - sz) ** 2)
            d += 0.0015 * np.clip(1 - dist / 0.005, 0, 1) * front
        add(V, N, F, d)
        for (rx0, rx1) in m.RAIL_X:
            V, N, F = col.rounded_box(np, (rx0, m.ARM_Y[0] - 0.01, m.ARM_Z[0]), (rx1, m.ARM_Y[1], m.ARM_Z[1]), 0.003, 0.004, skip_bottom=False)
            add(V, N, F, 0.0001 * col.fbm(np, V, 0.02, 10472, octaves=2))
            xm = (rx0 + rx1) * 0.5
            (sy0, sz0), (sy1, sz1) = m.STRUT
            V, N, F = tube(np, (xm, sy0 - 0.005, sz0), (xm, sy1, sz1), m.STRUT_W * 0.5, seg=8, step=0.005)
            add(V, N, F, np.zeros(len(V)))
        fx, fz = m.FAN_C
        V, N, F = polar_disc(np, fx, y1 + 0.002, fz, m.FAN_R)
        add(V, N, F, np.zeros(len(V)))
        for R in m.RINGS:
            V, N, F = torus(np, fx, y1 + 0.012, fz, R, 0.004)
            add(V, N, F, np.zeros(len(V)))
        for k in range(4):
            t = math.pi * 0.25 + k * math.pi * 0.5
            a = (fx + 0.03 * math.cos(t), y1 + 0.011, fz + 0.03 * math.sin(t))
            c = (fx + m.FAN_R * math.cos(t), y1 + 0.011, fz + m.FAN_R * math.sin(t))
            V, N, F = tube(np, a, c, 0.004, seg=8, step=0.005)
            add(V, N, F, np.zeros(len(V)))
        for pts, r in ((m.PIPE, m.PIPE_R), (m.CABLE, m.CABLE_R)):
            for a, c in zip(pts, pts[1:]):
                V, N, F = tube(np, a, c, r, seg=16, step=0.005)
                # the insulation tape's wraps: a shallow ridge every 3 cm along the pipe (the cable is smooth)
                if r > 0.01:
                    along = (V - np.array(a)) @ ((np.array(c) - np.array(a)) / np.linalg.norm(np.array(c) - np.array(a)))
                    add(V, N, F, 0.0008 * (0.5 + 0.5 * np.cos(2 * math.pi * along / 0.03)))
                else:
                    add(V, N, F, np.zeros(len(V)))

    return base.build(bpy, np, lod0s, extra=unit, name="k2_window_bay_ac_high")
