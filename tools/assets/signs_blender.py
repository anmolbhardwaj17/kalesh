# The road signs built in Blender (P2-852, harness/design/BLENDER_TASKS.md B4; node wrapper tools/assets/signs_model.mjs).
# The code kinds they replace: game/world/props/kinds/road_sign.gd (P2-155) and sign_post.gd (P2-156).
#   road_sign  the blue NDMC road name board of IRC:67 (owner Street View 02, Netaji Subhash Marg, Oct 2025; the Commons
#              photos haily_road_2017, roads_nd_03_2019 of road_set.json): a 1.8 by 0.9 m aluminium sheet with its
#              pointed end, pressed into a tray (a 25 mm return flange folded back all round), riveted to two
#              stiffening channels across its back, the channels clamped by U bolts and clamp plates to two GI posts
#              76 mm round, 2.95 m tall with pressed caps; the face's retroreflective sheeting printed in four scripts
#              (Hindi, English, Punjabi, Urdu) from the code kind's face (blender_bake.mjs PRINTS), the rivet heads
#              standing on it
#   sign_post  the blue subway pointer on one post (target board PD-01 "Lal qila from chandni chowk", 2024-11-06, and
#              Street View 01, Oct 2025): a 0.6 by 0.9 m tray with rounded corners on one GI post 60 mm round, 3 m tall,
#              two channels and two U bolt clamps; its face (Hindi over English, the stair pictogram) from the code
#              kind's face
# Two halves from one description each, as the lamps (tools/assets/lamps_blender.py):
#   low   the game mesh: <kind>_LOD0..2 under <kind>, the collision body and shape, the front marker, the paint in the
#         vertex colours (raw sRGB; white takes the slot's library tone in the bake)
#   high  the detailed source of the maps (bake_recipes/<kind>.py): the flange's fold rounded, the rivet heads, the
#         channels' rolled edges, the U bolts round the posts with their plates, washers and nuts, the pressed caps
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y). The sign's face (the code
# kind's -Z) is Blender +Y; its reader stands at +Y, so the reader's right is Blender -X. A board point (bx to the
# reader's right, bz up from the board's centre) at depth y is Blender (-bx, y, CY + bz).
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

WHITE = "#ffffff"
MATERIALS = ["metal_galvanised", "print_sign"]
# the tray: the flange's depth back from the face and its lip's width (inward, at the back)
FLANGE = 0.025
LIP = 0.012
# a stiffening channel across the back: its half height and its depth behind the face
RAIL_H = 0.025
RAIL_D = 0.045
# the clamp plate on a channel's back at a post, and the U bolt's rod
PLATE = (0.06, 0.035, 0.006)
ROD_R = 0.005

# Per kind: the board outline (bx, bz, anticlockwise as the reader sees it), its centre height, the posts (bx of each,
# radius, top), the channels (bz of each, bx from, bx to), the rivet rows' pitch, the collision and the front marker.
SIGNS = {
    "road_sign": {
        "outline": [(-0.6, -0.45), (0.9, -0.45), (0.9, 0.45), (-0.6, 0.45), (-0.9, 0.0)],
        "cy": 2.45, "posts": [-0.35, 0.55], "post_r": 0.038, "top": 2.95,
        "rails": [-0.25, 0.25], "rail_x": (-0.72, 0.84), "rivet_pitch": 0.15, "cell": 0.3,
        # (P2-852) the code kind's convex hull (an unattached mesh the Blender export cannot carry) becomes the box it
        # nearly was: the board and both posts (signs_model.mjs ROAD_SIGN_BOX), centred here
        "collision_z": 1.475, "front": (0.0, 0.05, 1.475), "sides": [10, 6, 4],
    },
    "sign_post": {
        "outline": None, "w": 0.6, "h": 0.9, "corner": 0.04,
        "cy": 2.45, "posts": [0.0], "post_r": 0.03, "top": 3.0,
        "rails": [-0.28, 0.28], "rail_x": (-0.2, 0.2), "rivet_pitch": 0.1,
        "collision_z": 1.5, "front": (0.0, 0.05, 1.5015), "sides": [12, 6, 5],
    },
}
KINDS = list(SIGNS)


class Mesh(PB.Mesh):
    def use(self, slot, colour=WHITE):
        self.mat = MATERIALS.index(slot)
        self.col = PB.hex_srgb(colour)


def rounded_rect(w, h, r, seg):
    """A rounded rectangle centred on 0 (bx, bz), anticlockwise from the bottom edge's right end; seg steps a corner."""
    pts = []
    corners = [(w / 2 - r, -h / 2 + r, -90.0), (w / 2 - r, h / 2 - r, 0.0), (-w / 2 + r, h / 2 - r, 90.0), (-w / 2 + r, -h / 2 + r, 180.0)]
    for cx, cz, a0 in corners:
        for k in range(seg + 1):
            a = math.radians(a0 + 90.0 * k / seg)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def outline_of(kind, lod):
    s = SIGNS[kind]
    if s["outline"]:
        return list(s["outline"])
    seg = [3, 1, 0][lod]
    if seg == 0:
        w, h = s["w"] / 2, s["h"] / 2
        return [(-w, -h), (w, -h), (w, h), (-w, h)]
    return rounded_rect(s["w"], s["h"], s["corner"], seg)


def inset(outline, d):
    """The outline moved `d` inward (each edge offset along its inward normal, corners at the offset lines' meeting)."""
    n = len(outline)
    lines = []
    for k in range(n):
        a, b = outline[k], outline[(k + 1) % n]
        ex, ez = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(ex, ez) or 1.0
        # anticlockwise: the inside is on the left of each edge
        nx, nz = -ez / ln, ex / ln
        lines.append(((a[0] + nx * d, a[1] + nz * d), (ex, ez)))
    out = []
    for k in range(n):
        (p, u), (q, v) = lines[k - 1], lines[k]
        den = u[0] * v[1] - u[1] * v[0]
        if abs(den) < 1e-9:
            out.append(q)
            continue
        t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / den
        out.append((p[0] + u[0] * t, p[1] + u[1] * t))
    return out


def B(cy, bx, y, bz):
    """A board point in Blender space."""
    return (-bx, y, cy + bz)


def tray(m, kind, lod, front_slot="print_sign"):
    """The sheet with its return flange folded back FLANGE all round, read as a closed slab: the printed face at y 0, the
    flange's outside, and the back closed at the flange's lip. (A 2 mm sheet with an open back lay inside the bake's
    20 mm cage: the face baked as one convex arris and chipped all over, and the open back's albedo came out black.)"""
    s = SIGNS[kind]
    cy = s["cy"]
    o = outline_of(kind, lod)
    n = len(o)
    cells = board_cells(kind) if lod == 0 else [o]
    m.use(front_slot)
    for c in cells:
        m.face([B(cy, x, 0.0, z) for x, z in c])
    m.use("metal_galvanised")
    for k in range(n):
        a, b = o[k], o[(k + 1) % n]
        m.face([B(cy, a[0], 0.0, a[1]), B(cy, a[0], -FLANGE, a[1]), B(cy, b[0], -FLANGE, b[1]), B(cy, b[0], 0.0, b[1])])
    for c in cells:
        m.face([B(cy, x, -FLANGE, z) for x, z in reversed(c)])


def board_cells(kind):
    """(P2-852) The face and the back of a big board as a grid of cells (anticlockwise each), so the bake's unwrap cuts
    them into rows the atlas packs tightly: one pentagon fanned into five long triangles packed LOD0 at 434 px a metre
    (the intake wants 461). The pointed end is two triangles; the rest columns of `cell` metres, split at the middle."""
    s = SIGNS[kind]
    if not s.get("cell"):
        return [outline_of(kind, 0)]
    o = s["outline"]
    xs = sorted({x for x, _ in o})
    xp, x0, x1 = xs[0], xs[1], xs[-1]
    zb, zt = min(z for _, z in o), max(z for _, z in o)
    out = [[(xp, 0.0), (x0, zb), (x0, 0.0)], [(xp, 0.0), (x0, 0.0), (x0, zt)]]
    ncol = max(1, int(round((x1 - x0) / s["cell"])))
    for i in range(ncol):
        a = x0 + (x1 - x0) * i / ncol
        b = x0 + (x1 - x0) * (i + 1) / ncol
        out.append([(a, zb), (b, zb), (b, 0.0), (a, 0.0)])
        out.append([(a, 0.0), (b, 0.0), (b, zt), (a, zt)])
    return out


def lip(m, kind):
    """(high) The flange's lip: a frame LIP wide standing 1.5 mm proud of the closed back, its inner edge the fold line."""
    s = SIGNS[kind]
    cy = s["cy"]
    o = outline_of(kind, 0)
    i = inset(o, LIP)
    n = len(o)
    y0, y1 = -FLANGE, -FLANGE - 0.0015
    m.use("metal_galvanised")
    for k in range(n):
        a, b = o[k], o[(k + 1) % n]
        c, d = i[k], i[(k + 1) % n]
        m.face([B(cy, a[0], y1, a[1]), B(cy, c[0], y1, c[1]), B(cy, d[0], y1, d[1]), B(cy, b[0], y1, b[1])])
        m.face([B(cy, c[0], y1, c[1]), B(cy, c[0], y0, c[1]), B(cy, d[0], y0, d[1]), B(cy, d[0], y1, d[1])])
        m.face([B(cy, a[0], y0, a[1]), B(cy, a[0], y1, a[1]), B(cy, b[0], y1, b[1]), B(cy, b[0], y0, b[1])])


def post_y(kind):
    s = SIGNS[kind]
    return -RAIL_D - s["post_r"]


def rails_low(m, kind, lod):
    s = SIGNS[kind]
    cy = s["cy"]
    x0, x1 = s["rail_x"]
    for bz in s["rails"]:
        lo = B(cy, x1, -RAIL_D, bz - RAIL_H)
        hi = B(cy, x0, -FLANGE, bz + RAIL_H)
        m.box((lo[0], lo[1], lo[2]), (hi[0], hi[1], hi[2]), skip=("+y",))


def plates_low(m, kind):
    """The clamp plates on the channels' backs at each post (LOD 0)."""
    s = SIGNS[kind]
    cy = s["cy"]
    px, pz, pt = PLATE
    for bx in s["posts"]:
        for bz in s["rails"]:
            c = B(cy, bx, -RAIL_D, bz)
            m.box((c[0] - px, c[1] - pt, c[2] - pz), (c[0] + px, c[1], c[2] + pz), skip=("+y",))


def posts_low(m, kind, lod):
    s = SIGNS[kind]
    n = s["sides"][lod]
    r = s["post_r"]
    y = post_y(kind)
    for bx in s["posts"]:
        m.push(m.M.Translation(m.V((-bx, y, 0.0))))
        if lod == 0:
            m.lathe([(r, 0.0), (r, s["top"] - 0.012), (r * 1.08, s["top"] - 0.01), (r * 1.08, s["top"]), (r * 0.6, s["top"] + 0.008), (0.0, s["top"] + 0.011)], n)
        else:
            m.prism(n, r, r, 0.0, s["top"], top=True)
        m.pop()


def sign_low(m, kind, lod):
    """A sign's game mesh at a level (budget 400, 160, 40 triangles)."""
    posts_low(m, kind, lod)
    tray(m, kind, lod)
    if lod < 2:
        m.use("metal_galvanised")
        rails_low(m, kind, lod)
    if lod == 0:
        plates_low(m, kind)


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind not in SIGNS:
        raise ValueError("signs_blender builds %s, not %s" % (", ".join(KINDS), kind))
    s = SIGNS[kind]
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
        sign_low(m, kind, lod)
        ob = PB.to_object(bpy, m, "%s_LOD%d" % (kind, lod), mats)
        sc.collection.objects.link(ob)
        ob.parent = root
        ob.data.calc_loop_triangles()
        tris.append(len(ob.data.loop_triangles))
    body = bpy.data.objects.new("%s_body" % kind, None)
    sc.collection.objects.link(body)
    body.parent = root
    shape = bpy.data.objects.new("%s_shape" % kind, None)
    sc.collection.objects.link(shape)
    shape.parent = body
    shape.location = (0, 0, s["collision_z"])
    front = bpy.data.objects.new("front", None)
    sc.collection.objects.link(front)
    front.parent = root
    front.location = s["front"]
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


def rivets(kind):
    """The rivet heads on the face: a row along each channel's line, one every rivet_pitch, kept inside the tray."""
    s = SIGNS[kind]
    x0, x1 = s["rail_x"]
    out = []
    for bz in s["rails"]:
        n = max(2, int(round((x1 - x0 - 0.06) / s["rivet_pitch"])) + 1)
        for k in range(n):
            out.append((x0 + 0.03 + (x1 - x0 - 0.06) * k / (n - 1), bz))
    return out


def sign_high(bpy, kind, Matrix, Vector):
    s = SIGNS[kind]
    cy = s["cy"]
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    # the tray: the fold of the flange rounded (4 mm), the lip's edge (1.5 mm)
    part("tray", 0.004, lambda m: tray(m, kind, 0))
    part("lip", 0.0006, lambda m: lip(m, kind), segments=1)

    def rails(m):
        x0, x1 = s["rail_x"]
        for bz in s["rails"]:
            # a lipped channel: the web on the sheet's back, two flanges standing back to the clamp face
            for z0, z1 in ((bz - RAIL_H, bz - RAIL_H + 0.003), (bz + RAIL_H - 0.003, bz + RAIL_H)):
                lo = B(cy, x1, -RAIL_D, z0)
                hi = B(cy, x0, -FLANGE, z1)
                m.box(lo, hi)
            lo = B(cy, x1, -FLANGE - 0.004, bz - RAIL_H)
            hi = B(cy, x0, -FLANGE, bz + RAIL_H)
            m.box(lo, hi)
            lo = B(cy, x1, -RAIL_D, bz - RAIL_H)
            hi = B(cy, x0, -RAIL_D + 0.003, bz + RAIL_H)
            m.box(lo, hi)
    part("rails", 0.0012, rails, segments=2)

    def heads(m):
        for bx, bz in rivets(kind):
            m.push(Matrix.Translation(Vector(B(cy, bx, 0.0, bz))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
            m.lathe([(0.0058, -0.0005), (0.0056, 0.0006), (0.0042, 0.0015), (0.002, 0.0021), (0.0, 0.0022)], 16)
            m.pop()
    part("rivets", 0.0, heads)

    def posts(m):
        r = s["post_r"]
        y = post_y(kind)
        for bx in s["posts"]:
            m.push(Matrix.Translation(Vector((-bx, y, 0.0))))
            # the GI pipe and its pressed cap, crimped over the pipe's end
            m.lathe([(r, -0.05), (r, s["top"] - 0.012), (r + 0.0022, s["top"] - 0.011), (r + 0.0025, s["top"] - 0.002),
                     (r * 0.85, s["top"] + 0.007), (r * 0.4, s["top"] + 0.011), (0.0, s["top"] + 0.012)], 40)
            # the pipe's seam weld up its back
            m.tube([(-0.0, -r - 0.0003, 0.02), (0.0, -r - 0.0003, s["top"] - 0.03)], 0.0015, 6)
            m.pop()
    part("posts", 0.0015, posts, segments=2)

    def clamps(m):
        r = s["post_r"]
        py = post_y(kind)
        px, pz, pt = PLATE
        for bx in s["posts"]:
            x = -bx
            for bz in s["rails"]:
                z = cy + bz
                # the plate on the channel's back
                m.box((x - px, -RAIL_D - pt, z - pz), (x + px, -RAIL_D, z + pz))
                for sz in (-1.0, 1.0):
                    zz = z + sz * 0.016
                    # the U bolt round the post's back, its legs through the plate
                    pts = [(x - r - ROD_R, -RAIL_D + 0.004, zz)]
                    for k in range(13):
                        a = math.pi + math.pi * k / 12
                        pts.append((x + (r + ROD_R) * math.cos(a), py + (r + ROD_R) * math.sin(a), zz))
                    pts.append((x + r + ROD_R, -RAIL_D + 0.004, zz))
                    m.tube(pts, ROD_R, 10)
                    # the nuts and washers on the plate (on the channel side, the bolts' threaded ends)
                    for sx in (-1.0, 1.0):
                        xn = x + sx * (r + ROD_R)
                        m.push(Matrix.Translation(Vector((xn, -RAIL_D + 0.001, zz))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
                        m.prism(16, 0.0095, 0.0095, 0.0, 0.0015, top=True)
                        m.prism(6, 0.0085, 0.0085, 0.0015, 0.0075, top=True, phase=0.25)
                        m.pop()
    part("clamps", 0.0008, clamps, segments=1)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "%s_high" % kind
    return ob


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    if kind not in SIGNS:
        raise ValueError("signs_blender builds %s, not %s" % (", ".join(KINDS), kind))
    return sign_high(bpy, kind, Matrix, Vector)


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
