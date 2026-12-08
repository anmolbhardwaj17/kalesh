# The DTC bus shelter built in Blender (P2-846, harness/design/BLENDER_TASKS.md B7 part 1; node wrapper
# tools/assets/shelters_model.mjs). The code kind it replaces is game/world/props/kinds/bus_stop.gd (P2-156): the
# cantilever bus queue shelter of the Delhi roads (Commons "Bus Shelter - National Stadium - Mathura Road", 2014-05-13,
# CC BY 3.0, for the shape; the same type still stands in 2020 at Kalindi Kunj and Shaheen Bagh, Commons 2020-01-04 and
# 2020-01-07): 6.2 m long on a concrete platform 0.15 m high, four square steel posts at the back carrying curved
# box-section ribs, a curved roof of lapped sheets over them leaning out to 1.1 m in front of the kerb side, two purlins
# under it, a gutter along its lip with the stop's name board standing on it, a back rail between the posts, a
# galvanised slatted bench on three frames, a glazed ad lightbox on legs at each end (the poster behind a 12 mm glass
# reveal) and the route board on the middle post. The faces (name board, two ads, route list) are printed into the
# albedo from the code kind's face atlas (blender_bake.mjs PRINTS). Two halves from one description, as the signs
# (tools/assets/signs_blender.py):
#   low   the game mesh: bus_stop_LOD0..2 under bus_stop, the collision body and box shape, the front marker, the paint
#         in the vertex colours (raw sRGB; white takes the slot's library tone in the bake)
#   high  the detailed source of the maps (bake_recipes/bus_stop.py): the sheets' standing seams and laps, the gutter's
#         rolled lip and end caps, the posts' base plates with washers and nuts and their fillet welds, the bolts where
#         each rib sits on its post, the slats' rounded arrises and their bolt heads, the lightbox frames' gaskets and
#         locks, the board's screws, the route board's band clamps round the post, every arris rounded
# Blender space: +Z up, east +X, north +Y; a game point (x, y, z) is Blender (x, -z, y). The road face (the code kind's
# -Z) is Blender +Y: the posts stand at the back (y -0.85), the roof's lip over the kerb side (y 1.1).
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

KIND = "bus_stop"
# (P2-1056) the big faces have slots of their own, drawn as library tiling sets (blender_bake.mjs TILING): the platform's
# top paving_footpath (the footpath's interlocking pavers, as the 2014 photo's platform), its kerb faces concrete_precast
# (cement render), the roof sheet kit_metal (corrugated sheet; a white library tone, so the grey paint is its colour)
MATERIALS = ["concrete_precast", "metal_painted", "metal_galvanised", "print_sign", "paving_footpath", "kit_metal"]
WHITE = "#ffffff"
# (P2-846 round 2) the paint of the photos, not the code kind's green frame: the National Stadium shelter (2014-05-13) and
# the Kalindi Kunj and Shaheen Bagh shelters (2020-01-04, 2020-01-07) stand on light grey steel posts and ribs under a
# grey roof, the lightbox cases a darker grey; only the name board is DTC green
GREEN = "#2a6247"
GREY = "#8a8f8c"
STEEL = "#8e9390"
CASE = "#5f6462"
# the platform (bus_stop.gd: x -3.2..3.2, z -1.15..1.15 game, 0.15 high)
PX, PD, PH = 3.2, 1.15, 0.15
HX = 3.1
POSTS = [-2.8, -0.95, 0.95, 2.8]
POST_Y = -0.85
POST_HW = 0.05
# the roof's top line from the back to the lip as Blender (y, z) (bus_stop.gd ARC, game (height, z))
ARC = [(-0.98, 2.86), (-0.6, 2.9), (-0.2, 2.89), (0.2, 2.85), (0.55, 2.78), (0.85, 2.68), (1.1, 2.56)]
ROOF_T = 0.03
# the rib under each post: 50 mm wide, 80 mm deep box section under the sheet
RIB_HW, RIB_D = 0.025, 0.08
# purlins (40 mm box) across under the sheet at these y
PURLINS = [-0.25, 0.55]
PURLIN = 0.04
# the gutter along the lip and the back flashing (Blender boxes)
GUTTER = ((-HX, 1.08, 2.46), (HX, 1.16, 2.58))
FLASH = ((-HX, -1.02, 2.78), (HX, -0.96, 2.88))
# the name board standing on the gutter: x +-1.14, y 1.05..1.1, z 2.58..2.94; its print 2.2 by 0.322 m in a 6 mm reveal
BOARD = (1.14, 1.05, 1.1, 2.58, 2.94)
BOARD_PRINT = (1.1, 2.6, 2.922)
REVEAL = 0.006
# the back rail between the posts
RAIL_Z, RAIL_R = 1.0, 0.025
# the bench: seat x -2..2 at 0.43..0.46, four slats; its back rail; frames at these x
BENCH_X = 2.0
SLATS = [(-0.43 - 0.095 * k, -0.35 - 0.095 * k) for k in range(4)]
BENCH_BACK = ((-0.78, -0.75), (0.62, 0.72))
FRAMES = [-1.9, 0.0, 1.9]
# the ad lightboxes: [x of the box, its outward side, width along y, poster height, bottom of the poster - 0.05]
ADS = [(-3.02, -1.0, 1.4, 1.07, 0.75), (3.02, 1.0, 1.0, 1.256, 0.6)]
AD_YC = -0.05
AD_HT = 0.07
AD_FRAME = 0.05
AD_GLASS = 0.012
# the route board on the front of the post at x -0.95 (its back 5 mm into the post): x +-0.34, y -0.805..-0.775, z 1.05..1.95; its print 0.6 by 0.83 m
ROUTE = (-0.95, 0.34, -0.805, -0.775, 1.05, 1.95)
ROUTE_PRINT = (0.3, 1.09, 1.92)
COLLISION = {"centre_z": 1.45}
# the code model's front marker (game (0, 1.47, -1.21)), in Blender space
FRONT = (0.0, 1.21, 1.47)


class Mesh(PB.Mesh):
    def use(self, slot, colour=WHITE):
        self.mat = MATERIALS.index(slot)
        self.col = PB.hex_srgb(colour)


# ------------------------------------------------------------------------------------------------------- shapes


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def quad(m, pts, out):
    """A face whose normal points along `out` (the winding flipped when it does not)."""
    n = _cross(_sub(pts[1], pts[0]), _sub(pts[-1], pts[0]))
    if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0:
        pts = list(reversed(pts))
    m.face(pts)


def arc_at(y):
    """The roof top's height at y (straight between the ARC points)."""
    for (y0, z0), (y1, z1) in zip(ARC, ARC[1:]):
        if y0 <= y <= y1:
            return z0 + (z1 - z0) * (y - y0) / (y1 - y0)
    return ARC[0][1] if y < ARC[0][0] else ARC[-1][1]


def arc_normal(i, pts):
    """The up normal (ny, nz) of the arc at point i (the mean of its segments' normals)."""
    ns = []
    for a, b in ((i - 1, i), (i, i + 1)):
        if a < 0 or b >= len(pts):
            continue
        dy, dz = pts[b][0] - pts[a][0], pts[b][1] - pts[a][1]
        ln = math.hypot(dy, dz)
        ns.append((-dz / ln, dy / ln))
    ny, nz = sum(n[0] for n in ns), sum(n[1] for n in ns)
    ln = math.hypot(ny, nz)
    return ny / ln, nz / ln


def roof_points(lod):
    return [ARC, [ARC[0], ARC[2], ARC[4], ARC[6]], [ARC[0], ARC[3], ARC[6]]][lod]


def offset(pts, d):
    """The arc moved `d` along its up normal (negative: down under it)."""
    out = []
    for i, (y, z) in enumerate(pts):
        ny, nz = arc_normal(i, pts)
        out.append((y + ny * d, z + nz * d))
    return out


def roof_sheet(m, lod, cols):
    """The roof sheet: its top on the arc, its underside ROOF_T under it, cut into `cols` columns along x so the unwrap
    packs it; the lip, the back edge and both ends closed."""
    top = roof_points(lod)
    bot = offset(top, -ROOF_T)
    xs = [-HX + 2 * HX * k / cols for k in range(cols + 1)]
    for xa, xb in zip(xs, xs[1:]):
        for (a, b, ab, bb) in zip(top, top[1:], bot, bot[1:]):
            quad(m, [(xa, a[0], a[1]), (xb, a[0], a[1]), (xb, b[0], b[1]), (xa, b[0], b[1])], (0, 0, 1))
            quad(m, [(xa, ab[0], ab[1]), (xb, ab[0], ab[1]), (xb, bb[0], bb[1]), (xa, bb[0], bb[1])], (0, 0, -1))
        quad(m, [(xa, top[-1][0], top[-1][1]), (xb, top[-1][0], top[-1][1]), (xb, bot[-1][0], bot[-1][1]), (xa, bot[-1][0], bot[-1][1])], (0, 1, 0))
        quad(m, [(xa, top[0][0], top[0][1]), (xb, top[0][0], top[0][1]), (xb, bot[0][0], bot[0][1]), (xa, bot[0][0], bot[0][1])], (0, -1, 0))
    for sx in (-1.0, 1.0):
        for (a, b, ab, bb) in zip(top, top[1:], bot, bot[1:]):
            quad(m, [(sx * HX, a[0], a[1]), (sx * HX, b[0], b[1]), (sx * HX, bb[0], bb[1]), (sx * HX, ab[0], ab[1])], (sx, 0, 0))


def rib(m, x, lod):
    """The box-section rib under the sheet at x, from the back edge to the gutter (its top against the underside, which
    is not drawn)."""
    pts = roof_points(min(lod, 1))
    up = offset(pts, -ROOF_T)
    lo = offset(pts, -ROOF_T - RIB_D)
    # stop short of the gutter's back face
    up[-1] = clip_y(up[-2], up[-1], RIB_END)
    lo[-1] = clip_y(lo[-2], lo[-1], RIB_END)
    x0, x1 = x - RIB_HW, x + RIB_HW
    for a, b, al, bl in zip(up, up[1:], lo, lo[1:]):
        quad(m, [(x0, al[0], al[1]), (x1, al[0], al[1]), (x1, bl[0], bl[1]), (x0, bl[0], bl[1])], (0, 0, -1))
        for xx, sx in ((x0, -1.0), (x1, 1.0)):
            quad(m, [(xx, a[0], a[1]), (xx, b[0], b[1]), (xx, bl[0], bl[1]), (xx, al[0], al[1])], (sx, 0, 0))
    for p, pl, s in ((up[0], lo[0], -1.0), (up[-1], lo[-1], 1.0)):
        quad(m, [(x0, p[0], p[1]), (x1, p[0], p[1]), (x1, pl[0], pl[1]), (x0, pl[0], pl[1])], (0, s, 0))


RIB_END = 1.075


def clip_y(a, b, y):
    """The point of segment a-b (y, z) at y."""
    t = (y - a[0]) / (b[0] - a[0])
    return (y, a[1] + (b[1] - a[1]) * t)


def rib_bottom_at(y):
    """The rib's underside height at y (for the post tops)."""
    top = arc_at(y)
    return top - ROOF_T - RIB_D


def platform(m):
    """The platform: its kerb faces cast concrete, its top paved (a slot of its own: the tiling paver set)."""
    m.use("concrete_precast")
    m.box((-PX, -PD, 0.0), (PX, PD, PH), skip=("-z", "+z"))
    m.use("paving_footpath")
    quad(m, [(-PX, -PD, PH), (PX, -PD, PH), (PX, PD, PH), (-PX, PD, PH)], (0, 0, 1))


def posts(m, lod):
    m.use("metal_painted", STEEL)
    for x in POSTS:
        top = rib_bottom_at(POST_Y) + 0.01
        m.box((x - POST_HW, POST_Y - POST_HW, PH), (x + POST_HW, POST_Y + POST_HW, top), skip=("-z", "+z"))
        if lod == 0:
            # the base plate the post is welded to, bolted down to the platform
            m.box((x - 0.1, POST_Y - 0.1, PH), (x + 0.1, POST_Y + 0.1, PH + 0.012), skip=("-z",))


def purlins(m):
    """Two 40 mm box purlins across under the sheet, cut at the ribs (between the ribs and past the end ribs)."""
    m.use("metal_painted", STEEL)
    stops = [-HX + 0.02] + [s for x in POSTS for s in (x - RIB_HW, x + RIB_HW)] + [HX - 0.02]
    for y in PURLINS:
        zt = arc_at(y) - ROOF_T
        for xa, xb in zip(stops[0::2], stops[1::2]):
            m.box((xa, y - PURLIN / 2, zt - PURLIN), (xb, y + PURLIN / 2, zt), skip=("+z",))


def gutter_and_flash(m):
    m.use("metal_painted", STEEL)
    (x0, y0, z0), (x1, y1, z1) = GUTTER
    for xa, xb in ((x0, 0.0), (0.0, x1)):
        m.box((xa, y0, z0), (xb, y1, z1), skip=("+x",) if xa < 0 else ("-x",))
    (x0, y0, z0), (x1, y1, z1) = FLASH
    for xa, xb in ((x0, 0.0), (0.0, x1)):
        m.box((xa, y0, z0), (xb, y1, z1), skip=("+x",) if xa < 0 else ("-x",))


def name_board(m, lod):
    """The board on the gutter: its frame green, its face the print (6 mm back in the frame at LOD0, flush below)."""
    hx, y0, y1, z0, z1 = BOARD
    px, pz0, pz1 = BOARD_PRINT
    m.use("metal_painted", GREEN)
    m.box((-hx, y0, z0), (hx, y1, z1), skip=("+y", "-z"))
    r = REVEAL if lod == 0 else 0.0
    # the frame ring round the print, then the reveal and the print at the back of it
    ring_out = [(-hx, z0), (hx, z0), (hx, z1), (-hx, z1)]
    ring_in = [(-px, pz0), (px, pz0), (px, pz1), (-px, pz1)]
    for k in range(4):
        a, b = ring_out[k], ring_out[(k + 1) % 4]
        c, d = ring_in[(k + 1) % 4], ring_in[k]
        quad(m, [(a[0], y1, a[1]), (b[0], y1, b[1]), (c[0], y1, c[1]), (d[0], y1, d[1])], (0, 1, 0))
        if r:
            quad(m, [(d[0], y1, d[1]), (c[0], y1, c[1]), (c[0], y1 - r, c[1]), (d[0], y1 - r, d[1])], _inward(d, c))
    m.use("print_sign")
    quad(m, [(-px, y1 - r, pz0), (px, y1 - r, pz0), (px, y1 - r, pz1), (-px, y1 - r, pz1)], (0, 1, 0))


def _inward(d, c):
    """The normal of a reveal wall in the x-z plane of a ring from d to c (pointing into the opening)."""
    ex, ez = c[0] - d[0], c[1] - d[1]
    ln = math.hypot(ex, ez)
    # the inner ring runs (-x, bottom), (+x, bottom), (+x, top), (-x, top): the opening is on each edge's left in x-z
    return (-ez / ln, 0.0, ex / ln)


def back_rail(m, lod):
    m.use("metal_painted", STEEL)
    sides = 6 if lod == 0 else 4
    for xa, xb in zip(POSTS, POSTS[1:]):
        a, b = xa + POST_HW, xb - POST_HW
        m.tube([(a, POST_Y, RAIL_Z), ((a + b) / 2, POST_Y, RAIL_Z), (b, POST_Y, RAIL_Z)], RAIL_R, sides)


def bench(m, lod):
    """Galvanised slats (each cut at the middle frame) on three grey steel frames: a front leg, the arm under the seat, the
    back upright standing on the platform, and the back rail on the uprights."""
    m.use("metal_galvanised")
    if lod == 0:
        for y0, y1 in SLATS:
            for xa, xb in ((-BENCH_X, 0.0), (0.0, BENCH_X)):
                m.box((xa, y0, 0.43), (xb, y1, 0.46), skip=("+x",) if xa < 0 else ("-x",))
        (y0, y1), (z0, z1) = BENCH_BACK
        for xa, xb in ((-BENCH_X, 0.0), (0.0, BENCH_X)):
            m.box((xa, y0, z0), (xb, y1, z1), skip=("+x",) if xa < 0 else ("-x",))
    else:
        for xa, xb in ((-BENCH_X, 0.0), (0.0, BENCH_X)):
            m.box((xa, SLATS[-1][0], 0.43), (xb, SLATS[0][1], 0.46), skip=("+x",) if xa < 0 else ("-x",))
    m.use("metal_painted", STEEL)
    for x in FRAMES:
        m.box((x - 0.03, -0.46, PH), (x + 0.03, -0.40, 0.39), skip=("-z", "+z"))
        m.box((x - 0.03, -0.80, 0.39), (x + 0.03, -0.35, 0.43), skip=("+z",) if lod else ())
        if lod == 0:
            m.box((x - 0.02, -0.81, PH), (x + 0.02, -0.78, 0.74), skip=("-z",))


def ad_box(m, ad, lod):
    """A lightbox on two legs: a dark grey steel case 0.14 m deep, on both broad faces a 5 cm frame round the poster, which
    sits 12 mm back behind its glass (LOD0; flush below)."""
    x, sx, w, h, y0 = ad
    y_lo, y_hi = AD_YC - w / 2 - AD_FRAME, AD_YC + w / 2 + AD_FRAME
    z_lo, z_hi = y0, y0 + h + 2 * AD_FRAME
    m.use("metal_painted", CASE)
    m.box((x - AD_HT, y_lo, z_lo), (x + AD_HT, y_hi, z_hi), skip=("-x", "+x"))
    g = AD_GLASS if lod == 0 else 0.0
    for side in (-1.0, 1.0):
        xf = x + side * AD_HT
        out = [(y_lo, z_lo), (y_hi, z_lo), (y_hi, z_hi), (y_lo, z_hi)]
        inn = [(y_lo + AD_FRAME, z_lo + AD_FRAME), (y_hi - AD_FRAME, z_lo + AD_FRAME), (y_hi - AD_FRAME, z_hi - AD_FRAME), (y_lo + AD_FRAME, z_hi - AD_FRAME)]
        m.use("metal_painted", CASE)
        for k in range(4):
            a, b = out[k], out[(k + 1) % 4]
            c, d = inn[(k + 1) % 4], inn[k]
            quad(m, [(xf, a[0], a[1]), (xf, b[0], b[1]), (xf, c[0], c[1]), (xf, d[0], d[1])], (side, 0, 0))
            if g:
                # the reveal wall, facing into the opening
                ey, ez = c[0] - d[0], c[1] - d[1]
                ln = math.hypot(ey, ez)
                quad(m, [(xf, d[0], d[1]), (xf, c[0], c[1]), (xf - side * g, c[0], c[1]), (xf - side * g, d[0], d[1])], (0, -ez / ln, ey / ln))
        m.use("print_sign")
        xp = xf - side * g
        quad(m, [(xp, inn[0][0], inn[0][1]), (xp, inn[1][0], inn[1][1]), (xp, inn[2][0], inn[2][1]), (xp, inn[3][0], inn[3][1])], (side, 0, 0))
    if lod < 2:
        m.use("metal_painted", STEEL)
        for y in (AD_YC - w / 2 + 0.05, AD_YC + w / 2 - 0.05):
            m.box((x - 0.03, y - 0.03, PH), (x + 0.03, y + 0.03, z_lo), skip=("-z", "+z"))


def route_board(m, lod):
    px, hx, y0, y1, z0, z1 = ROUTE
    m.use("metal_painted", STEEL)
    m.box((px - hx, y0, z0), (px + hx, y1, z1), skip=("+y",))
    out = [(px - hx, z0), (px + hx, z0), (px + hx, z1), (px - hx, z1)]
    rx, rz0, rz1 = ROUTE_PRINT
    inn = [(px - rx, rz0), (px + rx, rz0), (px + rx, rz1), (px - rx, rz1)]
    for k in range(4):
        a, b = out[k], out[(k + 1) % 4]
        c, d = inn[(k + 1) % 4], inn[k]
        quad(m, [(a[0], y1, a[1]), (b[0], y1, b[1]), (c[0], y1, c[1]), (d[0], y1, d[1])], (0, 1, 0))
    m.use("print_sign")
    quad(m, [(inn[0][0], y1, inn[0][1]), (inn[1][0], y1, inn[1][1]), (inn[2][0], y1, inn[2][1]), (inn[3][0], y1, inn[3][1])], (0, 1, 0))


def shelter_low(m, lod):
    """bus_stop's game mesh at a level: budget 2000, 800, 200 triangles."""
    platform(m)
    posts(m, lod)
    m.use("kit_metal", GREY)
    roof_sheet(m, lod, [6, 3, 1][lod])
    if lod == 2:
        for ad in ADS:
            ad_box(m, ad, lod)
        return
    m.use("metal_painted", STEEL)
    for x in POSTS:
        rib(m, x, lod)
    gutter_and_flash(m)
    name_board(m, lod)
    bench(m, lod)
    for ad in ADS:
        ad_box(m, ad, lod)
    route_board(m, lod)
    if lod == 0:
        purlins(m)
        back_rail(m, lod)


def build_low(bpy, kind, out):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("shelters_blender builds %s only, not %s" % (KIND, kind))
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
        shelter_low(m, lod)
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
    shape.location = (0, 0, COLLISION["centre_z"])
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


def shelter_high(bpy, Matrix, Vector):
    parts = []

    def part(name, width, build, segments=3, angle=30.0):
        m = Mesh(Matrix, Vector)
        build(m)
        parts.append(LB._bevelled(bpy, m, name, width, segments, angle))

    # the platform's cast arrises (2 cm)
    part("platform", 0.02, platform)

    def post_set(m):
        m.use("metal_painted", STEEL)
        for x in POSTS:
            top = rib_bottom_at(POST_Y) + 0.01
            m.box((x - POST_HW, POST_Y - POST_HW, PH + 0.012), (x + POST_HW, POST_Y + POST_HW, top))
    part("posts", 0.004, post_set)

    def plates(m):
        for x in POSTS:
            m.box((x - 0.1, POST_Y - 0.1, PH), (x + 0.1, POST_Y + 0.1, PH + 0.012))
    part("plates", 0.002, plates, segments=2)

    def anchors(m):
        # four anchor bolts a plate: the washer, the hex nut and the bolt's cut end
        for x in POSTS:
            for dx in (-0.07, 0.07):
                for dy in (-0.07, 0.07):
                    m.push(Matrix.Translation(Vector((x + dx, POST_Y + dy, PH + 0.012))))
                    m.prism(16, 0.016, 0.016, 0.0, 0.003, top=True)
                    m.prism(6, 0.011, 0.011, 0.003, 0.013, top=True, phase=0.3)
                    m.prism(10, 0.006, 0.006, 0.013, 0.02, top=True)
                    m.pop()
    part("anchors", 0.001, anchors, segments=1)

    def welds(m):
        # the fillet weld round each post's foot on its plate
        for x in POSTS:
            r = POST_HW + 0.004
            ring = [(x - r, POST_Y - r, PH + 0.016), (x + r, POST_Y - r, PH + 0.016), (x + r, POST_Y + r, PH + 0.016), (x - r, POST_Y + r, PH + 0.016), (x - r, POST_Y - r, PH + 0.016)]
            m.tube(ring, 0.005, 8)
    part("welds", 0.0, welds)

    def roof_hi(m):
        roof_sheet(m, 0, 24)
    part("roof", 0.003, roof_hi, segments=2)

    def seams(m):
        # the sheets' standing seams down the slope every 0.775 m, and a lap step across at 0.35 of the run
        for k in range(1, 8):
            x = -HX + 2 * HX * k / 8
            pts = [(x, y + ny * 0.004, z + nz * 0.004) for (y, z), (ny, nz) in zip(ARC, [arc_normal(i, ARC) for i in range(len(ARC))])]
            m.tube(pts, 0.009, 10, end_cap=True)
        # the sheets' screws into the purlins: a row of washered heads along each purlin line
        for y in PURLINS:
            z = arc_at(y)
            for k in range(16):
                x = -HX + 0.2 + (2 * HX - 0.4) * k / 15
                m.push(Matrix.Translation(Vector((x, y, z))))
                m.prism(12, 0.011, 0.011, 0.0, 0.003, top=True)
                m.prism(6, 0.006, 0.006, 0.003, 0.009, top=True)
                m.pop()
    part("seams", 0.0, seams)

    def ribs_hi(m):
        m.use("metal_painted", STEEL)
        for x in POSTS:
            rib(m, x, 0)
    part("ribs", 0.004, ribs_hi)

    def rib_bolts(m):
        # where each rib sits on its post: a cleat plate each side with two bolt heads
        for x in POSTS:
            z = rib_bottom_at(POST_Y)
            for sx in (-1.0, 1.0):
                xa = x + sx * RIB_HW
                m.box((min(xa, xa + sx * 0.006), POST_Y - 0.06, z - 0.12), (max(xa, xa + sx * 0.006), POST_Y + 0.06, z + 0.05))
                for dy, dz in ((-0.03, -0.07), (0.03, 0.0)):
                    m.push(Matrix.Translation(Vector((xa + sx * 0.006, POST_Y + dy, z + dz))) @ Matrix.Rotation(sx * math.pi / 2, 4, "Y"))
                    m.prism(6, 0.01, 0.01, 0.0, 0.008, top=True, phase=0.3)
                    m.pop()
    part("rib_bolts", 0.0015, rib_bolts, segments=1)

    part("purlins", 0.003, purlins, segments=2)

    def gutter_hi(m):
        gutter_and_flash(m)
        # the gutter's rolled front lip and its end caps
        (x0, y0, z0), (x1, y1, z1) = GUTTER
        m.tube([(x0, y1 + 0.004, z1 - 0.004), (x1, y1 + 0.004, z1 - 0.004)], 0.008, 12, end_cap=True)
        for sx in (-1.0, 1.0):
            xa = sx * (HX + 0.004)
            m.box((min(xa, sx * HX), y0 - 0.004, z0 - 0.004), (max(xa, sx * HX), y1 + 0.004, z1 + 0.004))
    part("gutter", 0.004, gutter_hi, segments=2)

    def board_hi(m):
        name_board(m, 0)
    part("board", 0.003, board_hi, segments=2)

    def board_screws(m):
        hx, y0, y1, z0, z1 = BOARD
        for x in (-hx + 0.02, -0.38, 0.38, hx - 0.02):
            for z in (z0 + 0.01, z1 - 0.01):
                m.push(Matrix.Translation(Vector((x, y1, z))) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
                m.prism(10, 0.006, 0.004, 0.0, 0.003, top=True)
                m.pop()
        # two brackets behind the board down to the gutter
        for x in (-0.8, 0.8):
            m.box((x - 0.02, y0 - 0.06, z0), (x + 0.02, y0, z0 + 0.25))
    part("board_screws", 0.001, board_screws, segments=1)

    def rails(m):
        back_rail(m, 0)
    part("rails", 0.0, rails)

    def bench_hi(m):
        bench(m, 0)
    part("bench", 0.004, bench_hi, segments=2)

    def bench_bolts(m):
        for x in FRAMES:
            for y0, y1 in SLATS:
                m.push(Matrix.Translation(Vector((x, (y0 + y1) / 2, 0.46))))
                m.prism(12, 0.008, 0.006, 0.0, 0.004, top=True)
                m.pop()
    part("bench_bolts", 0.0, bench_bolts)

    def ads_hi(m):
        for ad in ADS:
            ad_box(m, ad, 0)
    part("ads", 0.004, ads_hi, segments=2)

    def ad_fittings(m):
        # the glass's rubber gasket round each poster opening, the case's lock and the hinge line on its bottom
        for x, sx, w, h, y0 in ADS:
            y_lo, y_hi = AD_YC - w / 2, AD_YC + w / 2
            z_lo, z_hi = y0 + AD_FRAME, y0 + AD_FRAME + h
            for side in (-1.0, 1.0):
                xf = x + side * (AD_HT - AD_GLASS + 0.002)
                m.tube([(xf, y_lo, z_lo), (xf, y_hi, z_lo), (xf, y_hi, z_hi), (xf, y_lo, z_hi), (xf, y_lo, z_lo)], 0.004, 8)
            m.box((x - 0.02, AD_YC - 0.03, y0 - 0.012), (x + 0.02, AD_YC + 0.03, y0))
            m.tube([(x + sx * AD_HT, y_lo - AD_FRAME + 0.05, y0 + 0.01), (x + sx * AD_HT, y_hi + AD_FRAME - 0.05, y0 + 0.01)], 0.006, 10, end_cap=True)
    part("ad_fittings", 0.0, ad_fittings)

    def route_hi(m):
        route_board(m, 0)
    part("route", 0.003, route_hi, segments=2)

    def route_clamps(m):
        # two band clamps round the post behind the board
        px = ROUTE[0]
        for z in (1.2, 1.8):
            r = POST_HW + 0.004
            m.box((px - r, POST_Y - r, z - 0.015), (px + r, POST_Y + r, z + 0.015))
    part("route_clamps", 0.001, route_clamps, segments=1)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "bus_stop_high"
    return ob


def build_high(bpy, np, kind):
    from mathutils import Matrix, Vector
    if kind != KIND:
        raise ValueError("shelters_blender builds %s only, not %s" % (KIND, kind))
    return shelter_high(bpy, Matrix, Vector)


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
