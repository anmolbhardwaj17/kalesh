# One upper storey window bay of the K4 family, the government flats and quarters (P2-968, K4 kit piece 1; the board
# harness/design/families/K4.md, photos k4_kit_02, k4_kit_01, k4_kit_07, k4_kit_08, k4_kit_05): the most repeated
# piece of a K4 street front, 20 to 45 per 100 m. A 3 m bay of a 3.2 m storey in the module frame of the area kits
# (the frame of k2_window_bay and facade_window_bay; kit_recipe.gd scales it to the K4 storey of 3.0 m): cement
# plaster in a faded cream distemper with no floor band (the Lodhi blocks run plain from plinth to parapet), one
# small window with a painted timber frame (chowkhat), two glazed timber shutters of three panes each closed behind
# seven mild steel bars set in the frame, a cement sill, and over it a deep chhajja wider than the window (2.5 m over
# a 1.0 m window, out 0.58 m: the board's strongest line, a pale rain washed nose over a dark soffit, so it draws its
# shadow band in sun and still holds as a line in shade and at dusk), with a small barred ventilator beside the window
# under it. The window is the board's largest upper window (1.0 by 1.2 m; K4-02 0.8 by 1.1 m); its value comes from a
# lighter brown enamel frame and curtains drawn over most of its glass, so the bars read against cloth, not a hole.
# The piece varies per instance without a new mesh (prop_baked.gdshader, the kind's VARY in
# game/world/props/kinds/k4_window_bay.gd): the plaster's tint, the wear state, the curtains' colour (every curtain is
# painted CURTAIN, the one light tone of the glass slot) and the left leaf open on a dark room.
# It hangs on a kit bay like every facade piece: Blender space +Z up, +Y toward the road (the model's front), the
# origin at the bay's foot centre on the building shell; the wall's face 20 cm proud of the shell; x along the face,
# -1.5 to 1.5 m.
#   wall       0 to 3.20 m, the window opening x -0.50 to 0.50, z 0.95 to 2.15 (K4.md: upper window 0.8 to 1.0 by
#              1.0 to 1.2 m), the ventilator x 0.78 to 1.18, z 1.75 to 2.10; reveals 9 cm deep to the frame's face
#   frame      painted timber, 60 mm face, its face 11 cm from the shell
#   shutters   two leaves, 45 mm stiles, three panes each behind the bars; the left drawn with a curtain, the right
#              with the curtain 60 % drawn over a dark room
#   bars       seven 12 mm square bars a few millimetres off their even step (hand set), one flat across the middle
#   sill       cement, 1.16 m long, 4 cm proud of the wall, top 0.97 m
#   chhajja    RCC, 2.5 m long, out 0.58 m, 12 cm thick at the wall falling to 10 cm at its nose (K4.md: 0.45 to
#              0.6 m out, about 0.1 m at the edge), underside 2.25 m, a 5 cm drip lip under the nose (a 15 cm nose
#              face), the nose in a paler wash, the lip (the drip edge) and the soffit dark with soot
# The balcony bay (k4_balcony_bay, K4 piece 4) takes this window, its frame, bars and the part list builder
# (K4.md, "The 8 pieces"). The bake recipe (bake_recipes/k4_window_bay.py) builds the high from the same parts.
#   blender -b --factory-startup -P tools/assets/blender_models/k4_window_bay.py -- <out.glb>
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

KIND = "k4_window_bay"
HW = 1.5             # half the 3 m bay
H = 3.2              # the storey (the module frame; placed at the K4 storey of 3.0 m)
FACE = 0.20          # the wall's face
RV = 0.11            # the frame's face, the reveal's back
FW = 0.06            # the frame's face width
FR_Y = (0.05, RV)    # the frame's depth
LEAF_Y = (0.055, 0.08)   # a shutter leaf's depth
GLASS_Y = 0.066
BAR = 0.012
BAR_Y = (0.088, 0.100)
FLAT_Y = (0.100, 0.106)
WIN = (-0.50, 0.50, 0.95, 2.15)
VENT = (0.78, 1.18, 1.75, 2.10)
SILL_OUT = 0.04
SILL_RUN = 0.08      # past the opening at each end
CH = {"x": 1.25, "out": 0.58, "z": 2.25, "t": (0.12, 0.10), "lip": (0.045, 0.05)}
# (hand set) each bar's offset off the even step, metres
BAR_DX = (0.0, 0.004, -0.003, 0.005, -0.002, 0.003, -0.004, 0.002)

WALL = "#cdbf9f"     # faded cream distemper over cement plaster (k4_kit_07, k4_kit_04: the unpainted blocks)
CEMENT = "#9c978e"   # the bare cement sill
TIMBER = "#7a5b42"   # brown enamel on the timber frame and shutters, sun dulled to a mid brown (k4_kit_02, k4_kit_07)
BARS = "#45433e"     # dark enamel on the mild steel bars
GLASS = "#3e4645"    # glass over a dark room
CURTAIN = "#b3a78f"  # a faded cotton curtain behind the glass: the one light tone of the glass slot, which the game
                     # recolours per instance (prop_baked.gdshader vary_curtain; VARY curtain in the kind)
NOSE = "#e0d7c0"     # the chhajja's and the slabs' noses, a paler rain washed lime wash over the distemper
SOFFIT = "#7f7462"   # their soffits, the distemper in the shelter, darker with soot and never sun bleached
DRIP = "#6c6354"     # the drip lip under the nose, sooted and streaked by the water it sheds: a dark edge under the
                     # pale nose, so the chhajja is a dark line with a light top in every light, not a pale dash
VGLASS = "#5f6460"   # the ventilator's frosted glass

MATS = ["kit_masonry", "kit_structure", "kit_satin", "kit_paint", "kit_glass"]
ALL = ("+y", "-x", "+x", "top", "bottom")


def face(b, pts, n, mat, col):
    """A planar polygon wound so its normal points along n."""
    a, c, d = pts[0], pts[1], pts[2]
    e1 = [c[i] - a[i] for i in range(3)]
    e2 = [d[i] - a[i] for i in range(3)]
    cr = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
    if sum(cr[i] * n[i] for i in range(3)) < 0:
        pts = list(reversed(pts))
    b.add(list(pts), [tuple(range(len(pts)))], mat, col, False)


def box(b, x0, x1, y0, y1, z0, z1, mat, col, keep=ALL):
    """An axis box of only the faces in keep, each facing out."""
    if "+y" in keep:
        face(b, [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0), mat, col)
    if "-y" in keep:
        face(b, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0), mat, col)
    if "-x" in keep:
        face(b, [(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (-1, 0, 0), mat, col)
    if "+x" in keep:
        face(b, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0), mat, col)
    if "top" in keep:
        face(b, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1), mat, col)
    if "bottom" in keep:
        face(b, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1), mat, col)


class Layout:
    """The parts of a bay, shared by the game mesh (build_lod) and the bake's high (bake_recipes/k4_window_bay.py):
    wall      the face at FACE over x0..x1, z0..z1 with rectangular holes
    reveals   (x0, x1, z0, z1, back, bottom slot or None): the four faces of a hole from its back plane to the face
    parts     boxes: (x0, x1, y0, y1, z0, z1, slot, hex, keep per level (lod0, lod1, lod2; None leaves it out), round)
    panes     glass or cloth quads facing +Y: (x0, x1, z0, z1, y, slot, hex, fold span (x0, x1) or None, lod2)
    slopes    chhajjas: dict of CH with x0, x1 and the wall's y"""

    def __init__(self):
        self.wall = {"x": (-HW, HW), "z": (0.0, H), "holes": []}
        self.reveals = []
        self.parts = []
        self.panes = []
        self.slopes = []
        # (seed switched add-ons) name -> (box, first part index, end part index); the box holds only that add-on
        self.addons = {}

    def part(self, x0, x1, y0, y1, z0, z1, slot, col, k0=ALL, k1=("+y",), k2=None, rr=0.003):
        self.parts.append((x0, x1, y0, y1, z0, z1, slot, col, (k0, k1, k2), rr))

    def addon(self, name, box, build):
        """An add-on the game switches on per instance (prop_baked.gdshader collapses it elsewhere): its parts, added by
        build(L), must lie in box (x0, x1, y0, y1, z0, z1) and nothing else of the bay may (check_addons)."""
        i0 = len(self.parts)
        build(self)
        self.addons[name] = (box, i0, len(self.parts))

    def pane(self, x0, x1, z0, z1, y, slot, col, fold=None, lod2=False):
        self.panes.append((x0, x1, z0, z1, y, slot, col, fold, lod2))


def bar_x(i, n, x0, x1):
    """The centre of bar i of n across x0..x1 (a few millimetres off the even step)."""
    step = (x1 - x0) / (n + 1)
    return x0 + step * (i + 1) + BAR_DX[i % len(BAR_DX)]


def window(L, x0, x1, z0, z1, curtains=("full", 0.6), sill=True, bars=7):
    """A K4 window in an opening: reveals, the timber frame, two glazed shutters of three panes, the bars and the
    cement sill. curtains: the left leaf's and the right leaf's curtain ("full", or the share drawn from its outer
    edge, 0 for none)."""
    L.wall["holes"].append((x0, x1, z0, z1))
    L.reveals.append((x0, x1, z0, z1, RV, "kit_structure"))
    fy0, fy1 = FR_Y
    # the frame's four bars: their face, and their inner edges at lod0
    L.part(x0, x1, fy0, fy1, z0, z0 + FW, "kit_satin", TIMBER, k0=("+y", "top"), k2=("+y",))
    L.part(x0, x1, fy0, fy1, z1 - FW, z1, "kit_satin", TIMBER, k0=("+y", "bottom"), k2=("+y",))
    L.part(x0, x0 + FW, fy0, fy1, z0 + FW, z1 - FW, "kit_satin", TIMBER, k0=("+y", "+x"), k2=("+y",))
    L.part(x1 - FW, x1, fy0, fy1, z0 + FW, z1 - FW, "kit_satin", TIMBER, k0=("+y", "-x"), k2=("+y",))
    cx0, cx1, cz0, cz1 = x0 + FW, x1 - FW, z0 + FW, z1 - FW
    # far: the glass over the frame's clear opening, one dark pane
    L.pane(cx0, cx1, cz0, cz1, GLASS_Y, "kit_glass", GLASS, lod2=True)
    mid = (cx0 + cx1) * 0.5
    ly0, ly1 = LEAF_Y
    sw, rw, mw = 0.045, 0.055, 0.022
    for k, (lx0, lx1) in enumerate(((cx0, mid - 0.002), (mid + 0.002, cx1))):
        L.part(lx0, lx1, ly0, ly1, cz0, cz0 + rw, "kit_satin", TIMBER)
        L.part(lx0, lx1, ly0, ly1, cz1 - rw, cz1, "kit_satin", TIMBER)
        L.part(lx0, lx0 + sw, ly0, ly1, cz0 + rw, cz1 - rw, "kit_satin", TIMBER)
        L.part(lx1 - sw, lx1, ly0, ly1, cz0 + rw, cz1 - rw, "kit_satin", TIMBER)
        gx0, gx1, gz0, gz1 = lx0 + sw, lx1 - sw, cz0 + rw, cz1 - rw
        hpane = (gz1 - gz0 - 2 * mw) / 3.0
        for j in (1, 2):
            zm = gz0 + j * hpane + (j - 1) * mw
            L.part(gx0, gx1, ly0, ly1 - 0.006, zm, zm + mw, "kit_satin", TIMBER, k0=("+y", "top", "bottom"))
        c = curtains[k]
        if c == "full":
            L.pane(gx0, gx1, gz0, gz1, GLASS_Y, "kit_glass", CURTAIN, fold=(gx0, gx1))
        elif c:
            # the curtain drawn across the outer part (the leaf's far side from the middle), the dark room in the rest
            if k == 0:
                cxm = gx0 + (gx1 - gx0) * c
                L.pane(gx0, cxm, gz0, gz1, GLASS_Y, "kit_glass", CURTAIN, fold=(gx0, cxm))
                L.pane(cxm, gx1, gz0, gz1, GLASS_Y, "kit_glass", GLASS)
            else:
                cxm = gx1 - (gx1 - gx0) * c
                L.pane(gx0, cxm, gz0, gz1, GLASS_Y, "kit_glass", GLASS)
                L.pane(cxm, gx1, gz0, gz1, GLASS_Y, "kit_glass", CURTAIN, fold=(cxm, gx1))
        else:
            L.pane(gx0, gx1, gz0, gz1, GLASS_Y, "kit_glass", GLASS)
    # the bars, set in the frame in front of the shutters, and the flat across them
    by0, by1 = BAR_Y
    for i in range(bars):
        x = bar_x(i, bars, cx0, cx1)
        L.part(x - BAR / 2, x + BAR / 2, by0, by1, cz0, cz1, "kit_paint", BARS, k0=("+y", "-x", "+x"), rr=0.002)
    zf = (cz0 + cz1) * 0.5
    L.part(cx0, cx1, FLAT_Y[0], FLAT_Y[1], zf - 0.015, zf + 0.015, "kit_paint", BARS, k0=("+y", "top", "bottom"), rr=0.002)
    if sill:
        L.part(x0 - SILL_RUN, x1 + SILL_RUN, FACE - 0.02, FACE + SILL_OUT, z0 - 0.05, z0 + 0.02, "kit_structure", CEMENT,
               k0=("+y", "-x", "+x", "top", "bottom"), k1=("+y", "top"), k2=("+y", "top"), rr=0.008)


def ventilator(L, x0, x1, z0, z1):
    """A small ventilator: reveals to its frame, frosted glass and two bars."""
    L.wall["holes"].append((x0, x1, z0, z1))
    L.reveals.append((x0, x1, z0, z1, 0.12, None))
    vw = 0.035
    y0, y1 = 0.085, 0.12
    L.part(x0, x1, y0, y1, z0, z0 + vw, "kit_satin", TIMBER, k0=("+y", "top"), k2=("+y",))
    L.part(x0, x1, y0, y1, z1 - vw, z1, "kit_satin", TIMBER, k0=("+y", "bottom"), k2=("+y",))
    L.part(x0, x0 + vw, y0, y1, z0 + vw, z1 - vw, "kit_satin", TIMBER, k0=("+y", "+x"), k2=("+y",))
    L.part(x1 - vw, x1, y0, y1, z0 + vw, z1 - vw, "kit_satin", TIMBER, k0=("+y", "-x"), k2=("+y",))
    L.pane(x0 + vw, x1 - vw, z0 + vw, z1 - vw, 0.095, "kit_glass", VGLASS, lod2=True)
    for x in (x0 + (x1 - x0) / 3.0, x0 + 2 * (x1 - x0) / 3.0):
        L.part(x - BAR / 2, x + BAR / 2, 0.100, 0.112, z0 + vw, z1 - vw, "kit_paint", BARS, k0=("+y", "-x", "+x"), rr=0.002)


def chhajja_top(c, y):
    """A chhajja's top at y: it falls from the wall to its nose so the rain runs off."""
    t = (y - FACE) / c["out"]
    return c["z"] + c["t"][0] + (c["t"][1] - c["t"][0]) * t


# (P2-968) The household add-ons a K4 bay carries on some flats (K4.md: coolers and AC boxes on the brackets of the
# blocks), each one switched on per instance by the seed (the kind's VARY "all" addons, prop_baked.gdshader): a window
# desert cooler on angle brackets over the sill, and the outdoor box of a split AC beside the window under the
# ventilator. Each stands 12 cm or more off the wall and the bars, past the occlusion bake's 10 cm reach, so a bay
# without it shows no shadow of it; only the bracket feet touch the wall (old bracket marks). Boxes in this model's
# space; the kind lists them in Godot's (x, z, -y), checked by blender_model.test.mjs.
ADDONS = {
    "cooler": (-0.40, 0.40, 0.2005, 0.90, 0.975, 1.76),
    "ac": (0.60, 1.44, 0.2005, 0.64, 0.90, 1.56),
}
COOLER = "#93a3a6"     # a sheet steel desert cooler in pale blue grey enamel
COOLER_DK = "#5f6b6c"  # its louvres
PAD = "#7a6f55"        # the wet aspen pads behind the side louvres
AC = "#c9c7bd"         # an off white AC box
AC_DK = "#3d3f3c"      # its fan grille
ADDON_K = (("+y", "-x", "+x", "top", "bottom"), ("+y", "-x", "+x", "top"), ("+y",))


def cooler(L, x0, x1, y0, y1, z0, z1, brackets=True):
    """A desert cooler: the body, five louvres across its front, the pads on its sides, a lid lip; on two angle
    brackets back to the wall when it hangs (a window cooler)."""
    k0, k1, k2 = ADDON_K
    L.part(x0, x1, y0, y1, z0, z1, "kit_paint", COOLER, k0=k0, k1=k1, k2=k2, rr=0.006)
    L.part(x0 - 0.01, x1 + 0.01, y0 - 0.01, y1 + 0.01, z1, z1 + 0.025, "kit_paint", COOLER, k0=k0, k1=("+y", "top"), rr=0.004)
    n = 5
    for i in range(n):
        zc = z0 + (z1 - z0) * (i + 0.6) / (n + 0.4)
        L.part(x0 + 0.06, x1 - 0.06, y1, y1 + 0.015, zc - 0.03, zc + 0.03, "kit_paint", COOLER_DK, k0=("+y", "top", "bottom"),
               k1=("+y",), rr=0.002)
    for sx, (a, b) in ((-1, (x0 - 0.012, x0)), (1, (x1, x1 + 0.012))):
        L.part(a, b, y0 + 0.06, y1 - 0.06, z0 + 0.08, z1 - 0.08, "kit_paint", PAD, k0=(("-x",) if sx < 0 else ("+x",)) + ("+y",),
               k1=(("-x",) if sx < 0 else ("+x",)), rr=0.002)
    if brackets:
        for bx in (x0 + 0.08, x1 - 0.11):
            L.part(bx, bx + 0.03, 0.201, y1, z0 - 0.04, z0, "kit_paint", BARS, k0=("+y", "-x", "+x", "bottom"), k1=("-x", "+x"), rr=0.002)


def ac_box(L, x0, x1, y0, y1, z0, z1):
    """A split AC's outdoor box on two angle brackets: the body, the round fan's dark grille, two guard bars."""
    k0, k1, k2 = ADDON_K
    L.part(x0, x1, y0, y1, z0, z1, "kit_paint", AC, k0=k0, k1=k1, k2=k2, rr=0.008)
    gx0, gx1, gz0, gz1 = x0 + 0.06, x0 + 0.06 + (z1 - z0) - 0.12, z0 + 0.06, z1 - 0.06
    L.part(gx0, gx1, y1, y1 + 0.006, gz0, gz1, "kit_paint", AC_DK, k0=("+y",), k1=("+y",), rr=0.002)
    for zz in (gz0 + (gz1 - gz0) / 3, gz0 + 2 * (gz1 - gz0) / 3):
        L.part(gx0, gx1, y1 + 0.006, y1 + 0.016, zz - 0.006, zz + 0.006, "kit_paint", AC, k0=("+y", "top", "bottom"), rr=0.002)
    for bx in (x0 + 0.06, x1 - 0.09):
        L.part(bx, bx + 0.03, 0.201, y1, z0 - 0.04, z0, "kit_paint", BARS, k0=("+y", "-x", "+x", "bottom"), k1=("-x", "+x"), rr=0.002)


def check_addons(L):
    """Each add-on's parts lie in its box and nothing else of the bay does (the wall, the reveals, every other part,
    every pane, every chhajja): the shader hides an add-on by its box, so a stray vertex would vanish with it."""
    def inside(p, b):
        return b[0] < p[0] < b[1] and b[2] < p[1] < b[3] and b[4] < p[2] < b[5]

    def corners(x0, x1, y0, y1, z0, z1):
        return [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    own = set()
    for name, (b, i0, i1) in L.addons.items():
        for i in range(i0, i1):
            own.add(i)
            for p in corners(*L.parts[i][:6]):
                assert b[0] <= p[0] <= b[1] and b[2] <= p[1] <= b[3] and b[4] <= p[2] <= b[5], "%s part %d leaves its box" % (name, i)
    pts = []
    for i, prt in enumerate(L.parts):
        if i not in own:
            pts += corners(*prt[:6])
    for (x0, x1, z0, z1, y, *_r) in L.panes:
        pts += corners(x0, x1, y, y, z0, z1)
    for (a, c, d, e) in wall_cells(L.wall):
        pts += corners(a, c, FACE, FACE, d, e)
    for (x0, x1, z0, z1, back, _b) in L.reveals:
        pts += corners(x0, x1, back, FACE, z0, z1)
    for c in L.slopes:
        pts += corners(c["x0"], c["x1"], FACE, FACE + c["out"], c["z"] - c["lip"][1], chhajja_top(c, FACE))
    for name, (b, _i0, _i1) in L.addons.items():
        for p in pts:
            assert not inside(p, b), "%s box holds a vertex of the bay at %s" % (name, p)


def layout():
    L = Layout()
    window(L, *WIN, curtains=("full", 0.6))
    ventilator(L, *VENT)
    L.slopes.append(dict(CH, x0=-CH["x"], x1=CH["x"]))
    L.addon("cooler", ADDONS["cooler"], lambda L: cooler(L, -0.36, 0.36, 0.32, 0.86, 1.05, 1.72))
    L.addon("ac", ADDONS["ac"], lambda L: ac_box(L, 0.66, 1.38, 0.34, 0.60, 0.95, 1.50))
    return L


def wall_cells(wall):
    """The wall face as rectangles round its holes: a grid cut at every hole edge, the cells outside the holes."""
    (x0, x1), (z0, z1) = wall["x"], wall["z"]
    xs = sorted(set([x0, x1] + [v for h in wall["holes"] for v in (h[0], h[1]) if x0 < v < x1]))
    zs = sorted(set([z0, z1] + [v for h in wall["holes"] for v in (h[2], h[3]) if z0 < v < z1]))
    out = []
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            mx, mz = (a + b) * 0.5, (c + d) * 0.5
            if any(h[0] < mx < h[1] and h[2] < mz < h[3] for h in wall["holes"]):
                continue
            out.append((a, b, c, d))
    # merge runs of cells in a column into tall strips (fewer faces, same face)
    out.sort()
    merged = []
    for cell in out:
        if merged and merged[-1][0] == cell[0] and merged[-1][1] == cell[1] and abs(merged[-1][3] - cell[2]) < 1e-9:
            merged[-1] = (cell[0], cell[1], merged[-1][2], cell[3])
        else:
            merged.append(cell)
    return merged


def build_lod(L, lod, mats, kind):
    import common
    b = common.Builder()
    C = common.hex_srgb
    wall_c = C(WALL)
    for (a, c, d, e) in wall_cells(L.wall):
        face(b, [(a, FACE, d), (c, FACE, d), (c, FACE, e), (a, FACE, e)], (0, 1, 0), "kit_masonry", wall_c)
    for (x0, x1, z0, z1, back, bottom) in L.reveals:
        face(b, [(x0, back, z0), (x0, FACE, z0), (x0, FACE, z1), (x0, back, z1)], (1, 0, 0), "kit_masonry", wall_c)
        face(b, [(x1, back, z0), (x1, FACE, z0), (x1, FACE, z1), (x1, back, z1)], (-1, 0, 0), "kit_masonry", wall_c)
        face(b, [(x0, back, z1), (x1, back, z1), (x1, FACE, z1), (x0, FACE, z1)], (0, 0, -1), "kit_masonry", wall_c)
        if bottom:
            face(b, [(x0, back, z0), (x1, back, z0), (x1, FACE, z0), (x0, FACE, z0)], (0, 0, 1), bottom, C(CEMENT))
        else:
            face(b, [(x0, back, z0), (x1, back, z0), (x1, FACE, z0), (x0, FACE, z0)], (0, 0, 1), "kit_masonry", wall_c)
    for c in L.slopes:
        x0, x1, ny = c["x0"], c["x1"], FACE + c["out"]
        zt0, zt1, zb = chhajja_top(c, FACE), chhajja_top(c, ny), c["z"]
        nose_c, soffit_c = C(NOSE), C(SOFFIT)
        face(b, [(x0, FACE, zt0), (x1, FACE, zt0), (x1, ny, zt1), (x0, ny, zt1)], (0, -0.1, 1), "kit_structure", wall_c)
        face(b, [(x0, ny, zb), (x1, ny, zb), (x1, ny, zt1), (x0, ny, zt1)], (0, 1, 0), "kit_structure", nose_c)
        face(b, [(x0, FACE, zb), (x1, FACE, zb), (x1, ny, zb), (x0, ny, zb)], (0, 0, -1), "kit_structure", soffit_c)
        for s, xx in ((-1, x0), (1, x1)):
            face(b, [(xx, FACE, zb), (xx, ny, zb), (xx, ny, zt1), (xx, FACE, zt0)], (s, 0, 0), "kit_structure", nose_c)
        lp, ld = c["lip"]
        box(b, x0, x1, ny - lp, ny, zb - ld, zb, "kit_structure", C(DRIP),
            keep=("+y", "-y", "-x", "+x", "bottom") if lod < 2 else ("+y", "bottom"))
    for (x0, x1, y0, y1, z0, z1, slot, col, keeps, _rr) in L.parts:
        keep = keeps[lod]
        if keep:
            box(b, x0, x1, y0, y1, z0, z1, slot, C(col), keep=keep)
    for (x0, x1, z0, z1, y, slot, col, _fold, lod2) in L.panes:
        # at lod2 only the far panes (one dark glass over the frame's opening); nearer, the leaf panes and no far one
        if (lod == 2) != lod2:
            continue
        face(b, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], (0, 1, 0), slot, C(col))
    return b.make("%s_LOD%d" % (kind, lod), mats)


def run(kind, L, mats_names):
    import common
    check_addons(L)
    common.reset()
    mats = common.materials(mats_names)
    for lod in range(3):
        build_lod(L, lod, mats, kind)
    common.front((0.0, FACE + 0.8, 1.6))
    common.export(common.out_path())


if __name__ == "__main__":
    run(KIND, layout(), MATS)
