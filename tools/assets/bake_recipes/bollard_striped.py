# High mesh recipe of bollard_striped (P2-823; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh (game/world/props/kinds/bollard_striped.gd) is a 16 sided lathe: a cast concrete post 0.2 m round and
# 0.75 m tall, a flared bare foot to 0.08 m, a painted shaft and a domed top from 0.6 m. This builds the same post as
# a true round lathe (384 segments, a ring every 1.5 mm, about 200k vertices) and carves the relief a precast,
# painted, kicked and scraped street bollard has (Street View 03 and 05 of Netaji Subhash Marg, 2025-10):
#   - the mould's two vertical parting seams (a thin raised fin, broken in places)
#   - bug holes: the small air pits of cast concrete, a few hundred, 1 to 3.5 mm across, under the paint too
#   - a hand-finished, not lathe-true surface: a slow waviness of about half a millimetre
#   - the paint coat standing proud of the bare foot, with a wobbly brushed edge
#   - paint chips knocked back to the concrete, most near the foot (feet and tyres) and on the dome's rim
#   - horizontal scrapes at bumper and footrest height
#   - a broken, rough foot where it was set into the footpath
# Blender space (the glTF importer's): +Z up, the post on the Z axis. Deterministic: a fixed seed, plain numpy.
import math

R = 0.1
SEG = 384
STEP = 0.0015
SEED = 823


def profile():
    """(radius, height) points of the post from the ground up to the dome's crown, as in bollard_striped.gd."""
    pts = [(R + 0.012, 0.0), (R + 0.004, 0.03), (R, 0.08), (R, 0.6)]
    for k in range(1, 33):
        a = math.pi * 0.5 * k / 32
        pts.append((R * math.cos(a), 0.6 + 0.15 * math.sin(a)))
    return pts


def resample(pts, step):
    """Points every `step` metres along the profile (keeps the corners)."""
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
    """Value noise in 3D, 0..1, smooth, `cell` metres a step. p: (n, 3)."""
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


def smooth(np, e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def build(bpy, np, lod0s):
    prof = resample(profile(), STEP)
    rows = len(prof)
    ang = np.arange(SEG) * (2 * math.pi / SEG)
    r = np.array([p[0] for p in prof])
    z = np.array([p[1] for p in prof])
    # rows of the lathe, the crown (radius 0) is one vertex
    body = rows - 1
    V = np.zeros((body * SEG + 1, 3))
    for k in range(body):
        V[k * SEG:(k + 1) * SEG, 0] = r[k] * np.cos(ang)
        V[k * SEG:(k + 1) * SEG, 1] = r[k] * np.sin(ang)
        V[k * SEG:(k + 1) * SEG, 2] = z[k]
    V[-1] = (0, 0, z[-1])
    # the outward normal of the profile at each row (from its neighbours), then turned around the axis
    nr = np.zeros(rows)
    nz = np.zeros(rows)
    for k in range(rows):
        a = prof[max(0, k - 1)]
        b = prof[min(rows - 1, k + 1)]
        tr, tz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(tr, tz) or 1.0
        nr[k], nz[k] = tz / L, -tr / L
    N = np.zeros_like(V)
    for k in range(body):
        N[k * SEG:(k + 1) * SEG, 0] = nr[k] * np.cos(ang)
        N[k * SEG:(k + 1) * SEG, 1] = nr[k] * np.sin(ang)
        N[k * SEG:(k + 1) * SEG, 2] = nz[k]
    N[-1] = (0, 0, 1)

    rng = np.random.default_rng(SEED)
    h = V[:, 2]
    theta = np.arctan2(V[:, 1], V[:, 0])
    d = np.zeros(len(V))
    # hand-finished waviness (about 0.5 mm)
    d += 0.0005 * fbm(np, V, 0.07, SEED + 1)
    # the painted coat stands about 0.35 mm proud of the bare foot, its edge brushed and wobbly
    edge = 0.08 + 0.004 * fbm(np, V, 0.02, SEED + 2)
    painted = smooth(np, edge - 0.0008, edge + 0.0008, h)
    # chips back to the concrete: more near the foot and on the dome's rim, a few anywhere
    kick = np.exp(-np.maximum(0.0, h - 0.08) / 0.12)
    rim = np.exp(-((h - 0.6) / 0.03) ** 2)
    chance = 0.12 + 0.55 * kick + 0.45 * rim
    nchip = fbm(np, V, 0.018, SEED + 3, octaves=2) * 0.5 + 0.5
    chip = smooth(np, 1.0 - chance * 0.42, 1.0 - chance * 0.42 + 0.02, nchip) * painted
    coat = painted * (1.0 - chip)
    d += 0.00035 * coat
    # inside a chip: the broken concrete is rough and a little deeper than the coat
    rough = fbm(np, V, 0.0025, SEED + 4, octaves=2)
    d -= chip * (0.0004 + 0.00035 * rough)
    # the mould's parting seams: a thin fin on two opposite sides, broken in places
    for s, a0 in enumerate((0.0, math.pi)):
        da = np.angle(np.exp(1j * (theta - a0))) * np.sqrt(V[:, 0] ** 2 + V[:, 1] ** 2)
        fin = np.exp(-(da / 0.0009) ** 2) * (vnoise(np, V, 0.03, SEED + 10 + s) > 0.32)
        d += 0.0006 * fin * (h > 0.02) * (h < 0.72)
    # bug holes (also under the paint, which bridges the smallest ones)
    pits = rng.integers(0, body * SEG, 420)
    for c in pits:
        rad = rng.uniform(0.0006, 0.0018)
        dep = rng.uniform(0.0005, 0.0014)
        dist2 = np.sum((V - V[c]) ** 2, axis=1)
        near = dist2 < (rad * 2.5) ** 2
        d[near] -= dep * np.exp(-dist2[near] / (rad * rad))
    # scrapes: short horizontal grooves at bumper and footrest height
    for k in range(9):
        hz = rng.uniform(0.15, 0.5)
        a0 = rng.uniform(-math.pi, math.pi)
        span = rng.uniform(0.25, 0.8)
        da = np.angle(np.exp(1j * (theta - a0)))
        along = smooth(np, span, span * 0.6, np.abs(da))
        across = np.exp(-((h - hz - 0.01 * da) / 0.0009) ** 2)
        d -= 0.0004 * along * across
    # the foot set into the footpath: broken and rough in the first 3 cm
    foot = smooth(np, 0.035, 0.005, h)
    d += foot * 0.0018 * fbm(np, V, 0.006, SEED + 5)
    V = V + N * d[:, None]

    faces = []
    for k in range(body - 1):
        a = k * SEG
        b = (k + 1) * SEG
        for j in range(SEG):
            j2 = (j + 1) % SEG
            faces.append((a + j, a + j2, b + j2, b + j))
    top = body * SEG
    a = (body - 1) * SEG
    for j in range(SEG):
        faces.append((a + j, a + (j + 1) % SEG, top))
    me = bpy.data.meshes.new("bollard_striped_high")
    me.from_pydata(V.tolist(), [], faces)
    me.update()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new("bollard_striped_high", me)
    bpy.context.scene.collection.objects.link(ob)
    mat = bpy.data.materials.new("high")
    mat.use_nodes = True
    me.materials.append(mat)
    return ob
