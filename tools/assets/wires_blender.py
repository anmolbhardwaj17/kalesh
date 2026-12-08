# The pieces of the Delhi overhead wire mass, built in Blender (P2-1039; node wrapper tools/assets/wires_model.mjs).
# The mass is a street system, not one asset (decisions.md 2026-12-08 P2-840): code (tools/bake/areas/wire_mass.ts)
# only places these pieces, several bays per pole pair at different heights, sags and thicknesses, drops to the
# fronts, a clamp cluster at every band on a pole and the junk down its shaft. Three kinds:
#   wire_bundle  one 8 m bay module like kit_cables (its ends at y TOP over its module floor, sheared pole to pole by
#                the record's span, dressing.gd record_xf, the sag scaled): four fat bundles (3 to 7 cm, 3 to 7 cables
#                laid round one another) and six single lines (1 to 1.6 cm), each with its own sag and swing, all
#                converging to a 10 cm knot at both ends (the clamp cluster's band takes them); tape sleeves on the
#                bundles. Nothing in it may change its look when stretched along x (no clamp, no coil in the bay).
#   wire_clamps  the cluster at one band on a pole (origin on the pole's axis at the band, x along the street, -z the
#                road face): two galvanised bands with their bolt lugs, the cables gathered past the road face of the
#                pole for 1.3 m and taped, a black joint box, two cut ends taped back and a slack loop under the band.
#   wire_coil    the junk down a pole's shaft (origin at the pole's foot): a taped riser of three cables down the back
#                face from 7.6 to 2.45 m, strapped every 0.85 m, into a meter box; two coils of spare cable strapped at
#                3.5 and 2.85 m; a loop of old drop hung from a strap at 4.3 m.
# Two halves from one description, as the cables (tools/assets/cables_blender.py): the low (the game mesh, paint in the
# vertex colours, three levels and the front marker, no collision: wires and the junk on a pole stop nothing a player
# reaches) and the high (the bake recipe, bake_recipes/<kind>.py: every strand laid, the tape wound, the bands bolted).
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y).
# Sources: "Old Delhi Bazaar" (Misa.stefanovic.07, Wikimedia Commons, 2026-02-07, add_01: dozens of wires along the
# fronts at 6 to 12 m, fans from the pole head, risers and junk strapped down the pole), "Old delhi" (Amandeep singh
# jaryal, Wikimedia Commons, 2017-06-19: the fat laid bundles and their tape). Library search: as kit_cables
# (bake_recipes/kit_cables.py, 2026-12-08: Poly Haven, ambientCG, Sketchfab have no laid aerial bundle bay, clamp
# cluster or pole coil that keeps its look when sheared along a chord), so the meshes are built here.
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
CB = _load("cables_blender")

KINDS = ["wire_bundle", "wire_clamps", "wire_coil"]
MATERIALS = ["plastic_moulded", "metal_galvanised"]
BAY_M = 8.0
TOP = 1.55
# every black between #383735 and #474643 (decisions.md P2-840: the bake's dust and occlusion keep them over 30 sRGB)
BLACKS = CB.BLACKS
GREY_BOX = "#6f716c"
WHITE = "#ffffff"
# wire_bundle: [cables, cable radius, sag, swing z, start (y, z), end (y, z), lay (m a turn), colour] (game axes)
BUNDLES = [
    [7, 0.0105, 0.70, 0.07, (0.0, 0.0), (0.02, 0.01), 0.55, BLACKS[0]],
    [6, 0.0085, 0.92, -0.12, (-0.04, 0.03), (-0.03, 0.035), 0.48, BLACKS[1]],
    [4, 0.0080, 0.55, 0.14, (0.045, -0.03), (0.05, -0.02), 0.40, BLACKS[2]],
    [3, 0.0075, 1.20, -0.2, (-0.05, -0.035), (-0.045, -0.04), 0.34, BLACKS[3]],
]
# wire_bundle single lines: [radius, sag, start (y, z), end (y, z), swing z, colour]
LINES = [
    [0.008, 0.48, (0.06, 0.045), (0.07, 0.03), 0.1, BLACKS[4]],
    [0.0065, 0.78, (0.03, -0.055), (0.02, -0.06), -0.24, BLACKS[1]],
    [0.006, 1.05, (-0.055, 0.05), (-0.05, 0.055), 0.27, BLACKS[0]],
    [0.0055, 1.5, (0.07, -0.045), (0.075, -0.04), -0.1, BLACKS[3]],
    [0.007, 0.64, (-0.07, 0.01), (-0.075, 0.015), 0.04, BLACKS[2]],
    [0.005, 0.86, (0.0, 0.07), (0.01, 0.075), 0.34, BLACKS[4]],
]
# tape sleeves on the bundles: [bundle, t along the bay, length m (in the 8 m module), colour]
TAPE = [[0, 0.24, 0.05, BLACKS[0]], [0, 0.63, 0.05, "#8e2d27"], [1, 0.41, 0.04, "#2f4f8a"], [2, 0.18, 0.04, BLACKS[0]],
        [2, 0.72, 0.05, "#a8302a"], [3, 0.52, 0.04, "#b9a43a"]]
# wire_clamps: the gathered cables past the road face [y, z out of the axis, radius, colour], 1.3 m long
GATHER = [(0.0, -0.105, 0.034, BLACKS[0]), (0.05, -0.16, 0.025, BLACKS[1]), (-0.06, -0.15, 0.02, BLACKS[2]),
          (0.075, -0.1, 0.016, BLACKS[3]), (-0.045, -0.095, 0.012, BLACKS[4])]
GATHER_HALF = 0.65
BAND_R = 0.072
# wire_coil
RISER = (7.6, 2.45)
STRAPS = [7.1, 6.25, 5.4, 4.55, 3.7, 3.05]
METER = (0.24, 0.3, 0.12, 2.1)  # w, h, depth, bottom y
FRONT = (0.0, 0.25, 0.8)


def g2b(p):
    return (p[0], -p[2], p[1])


def _b(pts):
    return [g2b(p) for p in pts]


class Mesh(PB.Mesh):
    def use(self, slot, colour=WHITE):
        self.mat = MATERIALS.index(slot)
        self.col = PB.hex_srgb(colour)


# ------------------------------------------------------------------------------------------------ wire_bundle


def bundle_path(i, n):
    b = BUNDLES[i]
    hx = BAY_M * 0.5
    return CB.sag((-hx, TOP + b[4][0], b[4][1]), (hx, TOP + b[5][0], b[5][1]), b[2], n, (0.0, 0.0, b[3]))


def line_path(i, n):
    ln = LINES[i]
    hx = BAY_M * 0.5
    return CB.sag((-hx, TOP + ln[2][0], ln[2][1]), (hx, TOP + ln[3][0], ln[3][1]), ln[1], n, (0.0, 0.0, ln[4]))


def bundle_env(i):
    b = BUNDLES[i]
    return CB.bundle_radius(b[0], b[1])


def _tape_at(m, i, t, length, col, sides):
    path = bundle_path(i, 64)
    c = CB.at(path, t)
    tg = CB._norm(tuple(CB.at(path, t + 0.01)[j] - CB.at(path, t - 0.01)[j] for j in range(3)))
    h = length * 0.5
    m.use("plastic_moulded", col)
    m.tube(_b([tuple(c[j] - tg[j] * h for j in range(3)), tuple(c[j] + tg[j] * h for j in range(3))]), bundle_env(i) + 0.003, sides, end_cap=True)


def bundle_low(m, lod):
    """wire_bundle at a level: 0 about 2,000 triangles, 1 about 450, 2 about 100."""
    segs = [24, 12, 6][lod]
    for i, b in enumerate(BUNDLES):
        m.use("plastic_moulded", b[7])
        m.tube(_b(bundle_path(i, segs)), bundle_env(i) if lod < 2 else max(bundle_env(i), 0.025), [6, 4, 3][lod], end_cap=(lod == 0))
    for i, ln in enumerate(LINES[: [6, 4, 0][lod]]):
        m.use("plastic_moulded", ln[5])
        m.tube(_b(line_path(i, [16, 8, 4][lod])), ln[0] if lod == 0 else max(ln[0], 0.009), [4, 3, 3][lod], end_cap=(lod == 0))
    if lod == 0:
        for i, t, length, col in TAPE:
            _tape_at(m, i, t, length, col, 6)


def bundle_high(m):
    for i, b in enumerate(BUNDLES):
        CB._laid(m, _b(bundle_path(i, 260)), b[0], b[1], b[6])
    for i, ln in enumerate(LINES):
        m.tube(_b(line_path(i, 140)), ln[0], 10, end_cap=True)


def bundle_tape_high(m, V):
    for i, t, length, col in TAPE:
        path = bundle_path(i, 64)
        c = V(g2b(CB.at(path, t)))
        tg = (V(g2b(CB.at(path, t + 0.01))) - V(g2b(CB.at(path, t - 0.01)))).normalized()
        r = bundle_env(i) + 0.0025
        turns = max(2, int(length / 0.012))
        for k in range(turns):
            a = -length * 0.5 + length * k / turns
            p0, p1 = c + tg * a, c + tg * (a + length / turns)
            m.tube([tuple(p0), tuple(p0.lerp(p1, 0.5)), tuple(p1)], r + (0.0008 if k % 2 else 0.0), 16)


# ------------------------------------------------------------------------------------------------ wire_clamps


def gather_path(k, n):
    """Cable k of the cluster past the road face: from x -0.65 to 0.65, bowed out round the pole, ends drooping."""
    y, z, r, _ = GATHER[k]
    out = []
    for j in range(n + 1):
        t = j / n
        x = -GATHER_HALF + 2.0 * GATHER_HALF * t
        hug = math.cos(math.pi * (t - 0.5)) ** 2
        out.append((x, y - 0.03 * (1.0 - hug) + 0.004 * math.sin(7.0 * t + k), z - 0.025 * hug))
    return out


def cut_end_path(side, n):
    """A cut end taped back: off the cluster at x 0.25 * side, down 0.55 m in a curl, its end taped to the pole band."""
    out = []
    for j in range(n + 1):
        t = j / n
        out.append((side * (0.25 - 0.18 * t), -0.04 - 0.55 * math.sin(math.pi * t * 0.5) + 0.25 * t * t, -0.12 - 0.06 * math.sin(math.pi * t)))
    return out


def slack_path(n):
    """A slack loop of spare drop hung under the band: from the cluster at x -0.4 down 0.62 m and back at x 0.3."""
    out = []
    for j in range(n + 1):
        t = j / n
        out.append((-0.4 + 0.7 * t, -0.05 - 0.62 * math.sin(math.pi * t) ** 0.85, -0.17 - 0.05 * math.sin(math.pi * t)))
    return out


def _band(m, y, sides, r=BAND_R):
    m.push(m.M.Translation(m.V(g2b((0.0, y, 0.0)))))
    m.lathe([(r, -0.025), (r + 0.004, -0.02), (r + 0.004, 0.02), (r, 0.025)], sides)
    m.pop()


def clamps_low(m, lod):
    for k, g in enumerate(GATHER[: [5, 3, 2][lod]]):
        m.use("plastic_moulded", g[3])
        m.tube(_b(gather_path(k, [14, 8, 4][lod])), g[2], [6, 4, 3][lod], end_cap=(lod == 0))
    if lod == 2:
        return
    m.use("metal_galvanised")
    for y in (0.07, -0.07):
        _band(m, y, [12, 8][lod])
    m.use("plastic_moulded", BLACKS[0])
    jb = (0.12, 0.1, 0.07)
    m.box(g2b((0.22, -0.13, -0.24)), g2b((0.22 + jb[0], -0.13 + jb[1], -0.24 + jb[2])))
    if lod == 1:
        return
    m.use("plastic_moulded", BLACKS[3])
    for s in (-1, 1):
        m.tube(_b(cut_end_path(s, 10)), 0.007, 4, end_cap=True)
    m.use("plastic_moulded", BLACKS[1])
    m.tube(_b(slack_path(14)), 0.0075, 4)
    for x, col in ((-0.38, "#8e2d27"), (0.36, BLACKS[0]), (0.0, "#2f4f8a")):
        m.use("plastic_moulded", col)
        m.tube(_b([(x - 0.035, 0.0, -0.125), (x + 0.035, 0.0, -0.125)]), 0.075, 8, end_cap=True)


def clamps_high(m, V):
    for k, g in enumerate(GATHER):
        n = 3 + k % 3
        r = g[2] / (1.0 + 1.0 / math.sin(math.pi / n))
        CB._laid(m, _b(gather_path(k, 90)), n, r, 0.4)
    for s in (-1, 1):
        m.tube(_b(cut_end_path(s, 40)), 0.007, 8, end_cap=True)
    m.tube(_b(slack_path(60)), 0.0075, 8)
    for x in (-0.38, 0.36, 0.0):
        for k in range(6):
            a = x - 0.035 + 0.07 * k / 6
            m.tube(_b([(a, 0.0, -0.125), (a + 0.07 / 6, 0.0, -0.125)]), 0.074 + (0.0009 if k % 2 else 0.0), 20)
    jb = (0.12, 0.1, 0.07)
    m.box(g2b((0.22, -0.13, -0.24)), g2b((0.22 + jb[0], -0.13 + jb[1], -0.24 + jb[2])))
    # the joint box's lid seam and two glands
    m.box(g2b((0.215, -0.135 + jb[1] * 0.7, -0.245)), g2b((0.225 + jb[0], -0.128 + jb[1] * 0.7, -0.24 + jb[2] + 0.005)))
    for gx in (0.25, 0.31):
        m.tube(_b([(gx, -0.13, -0.205), (gx, -0.16, -0.205)]), 0.009, 10, end_cap=True)


def band_high(m, V):
    for y in (0.07, -0.07):
        _band(m, y, 40)
        # the bolt lug on the road face, its bolt and nut
        m.box(g2b((-0.015, y - 0.02, -BAND_R - 0.022)), g2b((0.015, y + 0.02, -BAND_R + 0.002)))
        m.push(m.M.Translation(V(g2b((0.0, y, -BAND_R - 0.022)))) @ m.M.Rotation(math.pi / 2, 4, "X"))
        m.prism(6, 0.009, 0.009, 0.0, 0.01, top=True, phase=0.2)
        m.pop()


# --------------------------------------------------------------------------------------------------- wire_coil


def riser_path(k, n):
    """Riser cable k down the back face (+z) of the shaft, a little off it, from RISER[0] to the meter box top."""
    y0, y1 = RISER
    a = 0.35 * (k - 1)
    out = []
    for j in range(n + 1):
        t = j / n
        y = y0 + (y1 - y0) * t
        rr = PB.radius_at(y) + 0.014 + 0.006 * math.sin(9.0 * t + k)
        out.append((math.sin(a) * rr, y, math.cos(a) * rr))
    return out


def coil_turns(cy, r0, turns, side, n, wob):
    """A coil of spare cable hung on the shaft's side `side` (-1 west, +1 east), its loops in the plane across the
    pole's x, strapped at the top (cy), each turn a little off the last."""
    out = []
    rp = PB.radius_at(cy)
    for j in range(n + 1):
        a = math.tau * turns * j / n
        r = r0 * (1.0 + wob * math.sin(a * 0.7 + side))
        cx = side * (rp + 0.03 + 0.012 * j / n)
        out.append((cx + side * 0.02 * math.sin(a * 1.7), cy - r + r * math.cos(a), 0.02 + r * 0.85 * math.sin(a)))
    return out


def drop_loop(n):
    """A loop of old drop hung from the strap at 4.3 m on the road face, 0.9 m deep."""
    rp = PB.radius_at(4.3)
    out = []
    for j in range(n + 1):
        t = j / n
        out.append((-0.05 + 0.18 * t, 4.3 - 0.9 * math.sin(math.pi * t) ** 0.9, -(rp + 0.02) - 0.08 * math.sin(math.pi * t)))
    return out


def _strap(m, y, sides):
    _band(m, y, sides, PB.radius_at(y) + 0.003)


def coil_low(m, lod):
    for k in range(3 if lod < 2 else 1):
        m.use("plastic_moulded", BLACKS[k])
        m.tube(_b(riser_path(k, [20, 8, 4][lod])), 0.009 if lod < 2 else 0.02, [5, 4, 3][lod])
    m.use("plastic_moulded", GREY_BOX)
    w, h, d, y0 = METER
    rp = PB.radius_at(y0 + h)
    m.box(g2b((-w / 2, y0, rp + 0.005)), g2b((w / 2, y0 + h, rp + 0.005 + d)))
    for (cy, r0, turns, side, col) in [(3.5, 0.26, 5, -1, BLACKS[1]), (2.85, 0.19, 4, 1, BLACKS[4])][: 2 if lod < 2 else 1]:
        m.use("plastic_moulded", col)
        m.tube(_b(coil_turns(cy, r0, turns, side, [90, 30, 12][lod], 0.06)), 0.0065 if lod == 0 else 0.012, [4, 3, 3][lod])
    if lod == 2:
        return
    m.use("plastic_moulded", BLACKS[3])
    m.tube(_b(drop_loop([16, 8][lod])), 0.0065, 4)
    m.use("metal_galvanised")
    for y in STRAPS + [4.3]:
        _strap(m, y, [10, 6][lod])


def coil_high(m, V):
    for k in range(3):
        m.tube(_b(riser_path(k, 120)), 0.009, 10, end_cap=True)
    for (cy, r0, turns, side) in [(3.5, 0.26, 5, -1), (2.85, 0.19, 4, 1)]:
        m.tube(_b(coil_turns(cy, r0, turns, side, 360, 0.06)), 0.0065, 8)
    m.tube(_b(drop_loop(60)), 0.0065, 8)
    # tape round the riser where it leaves each strap
    for y in STRAPS:
        p = riser_path(1, 400)
        c = min(p, key=lambda q: abs(q[1] - (y - 0.06)))
        m.tube(_b([(c[0], y - 0.1, c[2]), (c[0], y - 0.04, c[2])]), 0.026, 14, end_cap=True)
    w, h, d, y0 = METER
    rp = PB.radius_at(y0 + h)
    m.box(g2b((-w / 2, y0, rp + 0.005)), g2b((w / 2, y0 + h, rp + 0.005 + d)))
    # the lid's lip, its window and the gland at its top
    m.box(g2b((-w / 2 - 0.004, y0 + h * 0.62, rp + 0.005)), g2b((w / 2 + 0.004, y0 + h * 0.65, rp + 0.009 + d)))
    m.box(g2b((-0.05, y0 + h * 0.7, rp + 0.005 + d)), g2b((0.05, y0 + h * 0.85, rp + 0.009 + d)))
    m.tube(_b([(0.0, y0 + h, rp + 0.03), (0.0, y0 + h + 0.04, rp + 0.03)]), 0.018, 12, end_cap=True)


def strap_high(m, V):
    for y in STRAPS + [4.3]:
        _strap(m, y, 32)
        rp = PB.radius_at(y)
        m.box(g2b((-0.012, y - 0.02, rp)), g2b((0.012, y + 0.02, rp + 0.02)))


# ------------------------------------------------------------------------------------------------------ build

LOWS = {"wire_bundle": bundle_low, "wire_clamps": clamps_low, "wire_coil": coil_low}


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind not in KINDS:
        raise ValueError("wires_blender builds %s, not %s" % (", ".join(KINDS), kind))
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
        LOWS[kind](m, lod)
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


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    if kind not in KINDS:
        raise ValueError("wires_blender builds %s, not %s" % (", ".join(KINDS), kind))
    parts = []

    def part(name, width, build, segments=2):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, 30.0))

    if kind == "wire_bundle":
        part("bundles", 0.0, bundle_high)
        part("tape", 0.0, lambda m: bundle_tape_high(m, Vector))
    elif kind == "wire_clamps":
        part("cables", 0.0, lambda m: clamps_high(m, Vector))
        part("bands", 0.0015, lambda m: band_high(m, Vector))
    else:
        part("cables", 0.0, lambda m: coil_high(m, Vector))
        part("straps", 0.0015, lambda m: strap_high(m, Vector))
    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "%s_high" % kind
    return ob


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
