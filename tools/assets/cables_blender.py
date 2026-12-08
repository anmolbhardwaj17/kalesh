# One 8 m bay of the overhead cable bundles built in Blender (P2-840, harness/design/BLENDER_TASKS.md B5 part 2; node
# wrapper tools/assets/cables_model.mjs). The code kind it replaces is game/world/props/kinds/kit_cables.gd (P2-156,
# P2-353): this script keeps its description number for number (the bundles, the lines, the tape, the clamps, the coil
# and the slack loop), because the street hangs a bay by them (dressing_wires.ts `bayDepth` mirrors the sags, the coil
# and the loop; dressing.gd record_xf shears the bay along its chord, so nothing here may change its look when the bay is
# stretched along x). Two halves from one description, as the poles (tools/assets/poles_blender.py):
#   low   the game mesh: kit_cables_LOD0..2 under kit_cables and the front marker (no collision: a wire overhead stops
#         nothing a player can reach), the paint in the vertex colours (raw sRGB), written to a glb
#         (run as a script: blender -b --factory-startup -P cables_blender.py -- <job.json>)
#   high  the detailed source the maps are baked from (bake_recipes/kit_cables.py calls build_high(bpy, np, kind)): each
#         bundle as its strands laid round one another, every line round, the PVC tape wound in overlapping turns with
#         its end lifting, the galvanised clamp bands with their bolt lugs, the coil and the loop round (every relief is
#         modelled geometry; the wear comes from the baked maps).
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y) (the glTF exporter turns it back).
# Sources (the code kind's): Street View 02 of Netaji Subhash Marg, 2025-10; "Old Delhi Bazaar", Wikimedia Commons,
# 2026-02-07; "Old delhi", Wikimedia Commons, 2017-06-19 (the laid bundles).
import importlib.util
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True


def _load(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, "%s.py" % name))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


LB = _load("lamps_blender")
PB = _load("poles_blender")

KIND = "kit_cables"
BAY_M = 8.0
TOP = 1.55
MATERIALS = ["plastic_moulded", "metal_galvanised"]
# (P2-840) every black cable between #383735 and #474643: the code kind's #1b1b1b to #2b2a27 bake under the base colour
# floor (30 sRGB) once the dust and the occlusion are on
BLACKS = ["#383735", "#3e3d3a", "#3a3937", "#424240", "#474643"]
# the bundles: [strands, strand radius, sag, swing z, start offset (y, z), end offset (y, z), lay (m a turn), colour]
# (game axes, kit_cables.gd BUNDLES)
BUNDLES = [
    [4, 0.0075, 0.62, 0.0, (0.0, 0.0), (0.0, 0.0), 0.42, BLACKS[0]],
    [3, 0.0062, 0.78, 0.11, (0.03, 0.04), (-0.02, 0.035), 0.34, BLACKS[1]],
    [3, 0.0055, 0.92, -0.09, (-0.03, -0.035), (0.025, -0.04), 0.3, BLACKS[2]],
    [5, 0.0038, 0.5, 0.05, (0.045, -0.01), (0.04, 0.015), 0.26, BLACKS[3]],
]
# the single lines: [radius, sag, start offset, end offset, swing z, colour] (service drop, TV coax, two phone lines)
LINES = [
    [0.006, 0.56, (-0.04, 0.05), (-0.05, 0.045), 0.15, BLACKS[2]],
    [0.0045, 0.7, (0.05, -0.05), (0.045, -0.045), -0.13, BLACKS[4]],
    [0.004, 0.84, (-0.05, -0.02), (-0.04, 0.0), 0.06, BLACKS[3]],
    [0.0042, 1.05, (0.02, 0.055), (-0.01, 0.05), -0.2, BLACKS[1]],
]
# tape round a bundle: [bundle, where along the bay (0 to 1), length m, colour]
TAPE = [[0, 0.2, 0.07, BLACKS[0]], [0, 0.55, 0.09, "#a8302a"], [1, 0.36, 0.06, "#2f4f8a"],
        [1, 0.79, 0.08, BLACKS[0]], [2, 0.66, 0.06, "#a8302a"], [3, 0.44, 0.05, "#c7b23c"]]
WHITE = "#ffffff"
# the code model's front marker (game (0, 0.8105, -0.2525)), in Blender space
FRONT = (0.0, 0.2525, 0.8105)


def g2b(p):
    return (p[0], -p[2], p[1])


def sag(a, b, sag_m, n, swing):
    """kit_cables.gd's PP.sag in game axes: the chord a to b with a parabolic drop and a sideways swing, n segments."""
    out = []
    for k in range(n + 1):
        t = k / n
        bow = 4.0 * t * (1.0 - t)
        out.append((a[0] + (b[0] - a[0]) * t + swing[0] * bow, a[1] + (b[1] - a[1]) * t - sag_m * bow + swing[1] * bow,
                    a[2] + (b[2] - a[2]) * t + swing[2] * bow))
    return out


def bundle_radius(k, r):
    return r / math.sin(math.pi / k) + r


def bundle_path(i, n):
    """The centre line of bundle i in n segments, game axes."""
    b = BUNDLES[i]
    hx = BAY_M * 0.5
    return sag((-hx, TOP + b[4][0], b[4][1]), (hx, TOP + b[5][0], b[5][1]), b[2], n, (0.0, 0.0, b[3]))


def line_path(i, n):
    ln = LINES[i]
    hx = BAY_M * 0.5
    return sag((-hx, TOP + ln[2][0], ln[2][1]), (hx, TOP + ln[3][0], ln[3][1]), ln[1], n, (0.0, 0.0, ln[4]))


def at(path, t):
    f = max(0.0, min(1.0, t)) * (len(path) - 1)
    k = min(int(f), len(path) - 2)
    u = f - k
    return tuple(path[k][j] + (path[k + 1][j] - path[k][j]) * u for j in range(3))


def _norm(v):
    L = math.sqrt(sum(c * c for c in v)) or 1.0
    return tuple(c / L for c in v)


def coil_path(n):
    """The coil hung from bundle 0, 0.9 m from the west clamp: two loose turns across the bay (kit_cables.gd _coil)."""
    hang = at(bundle_path(0, 32), 0.11)
    out = []
    for k in range(n + 1):
        a = math.tau * 2.0 * k / n
        rad = 0.2 + 0.02 * math.sin(a * 1.3)
        out.append((hang[0] + math.sin(a) * rad * 0.15 + k * (0.06 / n), hang[1] - 0.02 - rad + math.cos(a) * rad, hang[2] + math.sin(a) * rad * 0.9))
    return hang, out


def loop_path(n):
    """The slack loop hanging 1.1 m under bundle 1 near the east clamp, taped at both ends (kit_cables.gd _loop)."""
    path = bundle_path(1, 32)
    a = at(path, 0.78)
    b = at(path, 0.9)
    out = []
    for k in range(n + 1):
        t = k / n
        bow = math.sin(math.pi * t)
        out.append((a[0] + (b[0] - a[0]) * t + 0.04 * math.sin(t * 5.0), a[1] + (b[1] - a[1]) * t - 1.1 * bow ** 0.8 - 0.01,
                    a[2] + (b[2] - a[2]) * t + 0.06 * bow))
    return out


class Mesh(PB.Mesh):
    """The poles' mesh builder (a paint colour per face) on this kind's slots."""

    def use(self, slot, colour=WHITE):
        self.mat = MATERIALS.index(slot)
        self.col = PB.hex_srgb(colour)


def _b(pts):
    return [g2b(p) for p in pts]


def _clamp(m, x, sides):
    """The galvanised clamp band round the bundles (a band 50 mm wide, 3 mm thick, its axis along the bay)."""
    m.push(m.M.Translation(m.V(g2b((x, TOP, 0.0)))) @ m.M.Rotation(math.pi / 2, 4, "Y"))
    m.lathe([(0.085, -0.025), (0.085, 0.025), (0.082, 0.025), (0.082, -0.025), (0.085, -0.025)], sides)
    m.pop()


def bay_low(m, lod):
    """kit_cables' game mesh at a level: 0 about 1,350 triangles, 1 about 200, 2 about 50 (budget 1500, 400, 80)."""
    hx = BAY_M * 0.5
    segs = [16, 8, 4][lod]
    nb = [len(BUNDLES), 3, 2][lod]
    for i in range(nb):
        b = BUNDLES[i]
        m.use("plastic_moulded", b[7])
        env = bundle_radius(b[0], b[1])
        if lod == 0:
            m.tube(_b(bundle_path(i, segs)), env, 5, end_cap=True)
        else:
            m.tube(_b(bundle_path(i, segs)), max(env, 0.012 if lod == 1 else 0.018), 3)
    if lod == 2:
        return
    for i in range(len(LINES) if lod == 0 else 1):
        ln = LINES[i]
        m.use("plastic_moulded", ln[5])
        m.tube(_b(line_path(i, 10 if lod == 0 else 6)), ln[0] if lod == 0 else 0.01, 3, end_cap=(lod == 0))
    if lod == 1:
        return
    for bi, t, length, col in TAPE:
        b = BUNDLES[bi]
        path = bundle_path(bi, 32)
        c = at(path, t)
        tg = _norm(tuple(at(path, t + 0.01)[j] - at(path, t - 0.01)[j] for j in range(3)))
        half = length * 0.5
        m.use("plastic_moulded", col)
        m.tube(_b([tuple(c[j] - tg[j] * half for j in range(3)), tuple(c[j] + tg[j] * half for j in range(3))]), bundle_radius(b[0], b[1]) + 0.0035, 5)
    m.use("metal_galvanised")
    for x in (-hx + 0.06, hx - 0.06):
        _clamp(m, x, 6)
    hang, coil = coil_path(30)
    m.use("plastic_moulded", BLACKS[1])
    m.tube(_b(coil), 0.0055, 4)
    m.use("plastic_moulded", BLACKS[0])
    m.tube(_b([(hang[0] - 0.03, hang[1] - 0.035, hang[2]), (hang[0] + 0.05, hang[1] - 0.035, hang[2])]), bundle_radius(4, 0.0075) + 0.004, 6, end_cap=True)
    m.use("plastic_moulded", BLACKS[3])
    m.tube(_b(loop_path(12)), 0.006, 4)


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("cables_blender builds %s only, not %s" % (KIND, kind))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    mats = []
    for name in MATERIALS:
        mt = bpy.data.materials.new(name)
        mt.use_nodes = True
        mats.append(mt)
    root = bpy.data.objects.new(kind, None)
    sc.collection.objects.link(root)
    tris = []
    for lod in range(3):
        m = Mesh(Matrix, Vector)
        bay_low(m, lod)
        ob = PB.to_object(bpy, m, "%s_LOD%d" % (kind, lod), mats)
        sc.collection.objects.link(ob)
        ob.parent = root
        ob.data.calc_loop_triangles()
        tris.append(len(ob.data.loop_triangles))
    front = bpy.data.objects.new("front", None)
    sc.collection.objects.link(front)
    front.parent = root
    front.location = FRONT
    for o in sc.collection.objects:
        o.select_set(True)
    op = bpy.ops.export_scene.gltf
    names = {p.identifier for p in op.get_rna_type().properties}
    kw = dict(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
              export_texcoords=True, export_normals=True, export_materials="EXPORT", export_extras=False,
              export_animations=False, export_lights=False, export_cameras=False)
    if "export_vertex_color" in names:
        vals = [i.identifier for i in op.get_rna_type().properties["export_vertex_color"].enum_items]
        kw["export_vertex_color"] = "ACTIVE" if "ACTIVE" in vals else vals[0]
    if "export_colors" in names:
        kw["export_colors"] = True
    op(**{k: v for k, v in kw.items() if k in names})
    return {"glb": out, "tris": tris, "blender": bpy.app.version_string}


# --------------------------------------------------------------------------------------------------------- high


def _laid(m, path, k, r, lay):
    """The k strands (radius r) of a bundle laid round its centre line (Blender points), a turn every `lay` metres."""
    V = m.V
    P = [V(p) for p in path]
    dense = []
    for a, b in zip(P, P[1:]):
        n = max(1, int((b - a).length / 0.012))
        for j in range(n):
            dense.append(a.lerp(b, j / n))
    dense.append(P[-1])
    tang = [(dense[min(i + 1, len(dense) - 1)] - dense[max(i - 1, 0)]).normalized() for i in range(len(dense))]
    nrm = tang[0].cross(V((0, 0, 1))).normalized()
    frames = []
    s = 0.0
    for i, p in enumerate(dense):
        if i:
            nrm = (nrm - tang[i] * nrm.dot(tang[i])).normalized()
            s += (p - dense[i - 1]).length
        frames.append((p, nrm, tang[i].cross(nrm).normalized(), s))
    rr = r / math.sin(math.pi / k)
    for j in range(k):
        pts = []
        for p, n0, b0, s in frames:
            a = math.tau * (j / k + s / lay)
            pts.append(tuple(p + (n0 * math.cos(a) + b0 * math.sin(a)) * rr))
        m.tube(pts, r, 8, end_cap=True)


def bay_high(bpy, Matrix, Vector):
    parts = []

    def part(name, width, build, segments=2):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, 30.0))

    def bundles(m):
        for i, b in enumerate(BUNDLES):
            _laid(m, _b(bundle_path(i, 220)), b[0], b[1], b[6])
    part("bundles", 0.0, bundles)

    def lines(m):
        for i, ln in enumerate(LINES):
            m.tube(_b(line_path(i, 120)), ln[0], 10, end_cap=True)
    part("lines", 0.0, lines)

    def tape(m):
        # the tape wound in overlapping turns: a ridge every 12 mm along the sleeve, its loose end lifting off the wind
        for bi, t, length, col in TAPE:
            b = BUNDLES[bi]
            path = bundle_path(bi, 64)
            c = Vector(g2b(at(path, t)))
            tg = (Vector(g2b(at(path, t + 0.01))) - Vector(g2b(at(path, t - 0.01)))).normalized()
            r = bundle_radius(b[0], b[1]) + 0.0025
            turns = max(2, int(length / 0.012))
            for k in range(turns):
                a = -length * 0.5 + length * k / turns
                p0, p1 = c + tg * a, c + tg * (a + length / turns)
                m.tube([tuple(p0), tuple(p0.lerp(p1, 0.5)), tuple(p1)], r + (0.0008 if k % 2 else 0.0), 16)
            n1 = tg.cross(Vector((0, 0, 1))).normalized()
            e = c + tg * (length * 0.5) + n1 * r
            m.tube([tuple(e), tuple(e + tg * 0.012 + n1 * 0.004 - Vector((0, 0, 0.006))), tuple(e + tg * 0.022 + n1 * 0.01 - Vector((0, 0, 0.016)))], 0.003, 6, end_cap=True)
    part("tape", 0.0, tape)

    def clamps(m):
        for x in (-BAY_M * 0.5 + 0.06, BAY_M * 0.5 - 0.06):
            _clamp(m, x, 32)
            # the band's bolt lug on top, its bolt and nut
            m.box(g2b((x - 0.02, TOP + 0.084, -0.012)), g2b((x + 0.02, TOP + 0.1, 0.012)))
            m.push(Matrix.Translation(Vector(g2b((x, TOP + 0.1, 0.0)))))
            m.prism(6, 0.008, 0.008, 0.0, 0.008, top=True, phase=0.2)
            m.pop()
    part("clamps", 0.0015, clamps)

    def coil(m):
        hang, pts = coil_path(120)
        m.tube(_b(pts), 0.0055, 10)
        for k in range(6):
            x0 = hang[0] - 0.03 + 0.08 * k / 6
            m.tube(_b([(x0, hang[1] - 0.035, hang[2]), (x0 + 0.08 / 6, hang[1] - 0.035, hang[2])]), bundle_radius(4, 0.0075) + 0.004 + (0.0008 if k % 2 else 0.0), 16)
        m.tube(_b(loop_path(60)), 0.006, 10)
    part("coil", 0.0, coil)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "kit_cables_high"
    return ob


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("cables_blender builds %s only, not %s" % (KIND, kind))
    return bay_high(bpy, Matrix, Vector)


if __name__ == "__main__":
    import bpy  # noqa: E402
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    job = json.load(open(argv[0]))
    try:
        res = build_low(bpy, job["kind"], job["out"])
    except Exception as e:  # the wrapper reads the reason
        res = {"error": "%s: %s" % (type(e).__name__, e)}
    with open(job["done"], "w") as f:
        json.dump(res, f)
