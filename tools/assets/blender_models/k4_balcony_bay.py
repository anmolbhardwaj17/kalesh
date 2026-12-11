# One upper storey balcony bay of the K4 family (P2-968, K4 kit piece 4, the swap on the window bay's frame; the board
# harness/design/families/K4.md, photos k4_kit_03, k4_kit_11): the first floor balcony of a Lodhi Colony wing under the
# deep slab of the floor above (k4_kit_03), and the open balconies of the DDA flats (k4_kit_11). The window bay's
# frame, wall, window, frame, shutters and bars (k4_window_bay.py); its own parts:
#   slab       RCC, the whole bay wide, out 1.1 m from the wall, 12 cm thick (z 0 to 0.12, the room's floor level
#              on its top), its nose run down as a 5 cm drip lip (a 17 cm nose face) in the paler rain washed nose wash
#   railing    painted mild steel on the slab, 1.0 m over its top (K4.md: a steel railing about 1.0 m): a flat top
#              rail, a mid and a foot rail, 12 mm square bars at about 12 cm, 40 mm posts at the corners and the middle,
#              its two sides back to the wall
#   door       x -1.15 to -0.25, 0.9 by 2.1 m from the slab's top: a timber frame and two leaves, each a panelled
#              foot and two glazed panes over the lock rail, a curtain behind
#   window     x 0.25 to 1.20, the window bay's window (sill, frame, shutters, bars), no chhajja: the slab above shades it
#   canopy     the floor slab above run out as the deep chhajja over the door and the window (z 3.02 to 3.20, out
#              1.22 m, past the slab and the railing below so it draws its shadow band over them), its nose run down
#              as a 6 cm drip lip (a 24 cm nose face) in the pale nose wash, its soffit darker: the balcony's strongest
#              line in sun, in shade and at dusk
# No laundry on the piece: the same towel on every balcony of a block is copy and paste at 10 m (its first look-dev
# sheet); clothes are dressing, placed per instance with variety.
# Blender space +Z up, +Y toward the road, the origin at the bay's foot centre on the building shell.
#   blender -b --factory-startup -P tools/assets/blender_models/k4_balcony_bay.py -- <out.glb>
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import k4_window_bay as bay  # noqa: E402

KIND = "k4_balcony_bay"
SLAB = {"x": bay.HW, "out": 1.10, "z": (0.0, 0.12), "lip": (0.045, 0.05), "col": bay.WALL}
CANOPY = {"x": bay.HW, "out": 1.22, "z": (3.02, 3.20), "lip": (0.05, 0.06), "col": bay.SOFFIT}
DOOR = (-1.15, -0.25, 0.12, 2.22)
WIN = (0.25, 1.20, 0.95, 2.15)
RAIL_Y = bay.FACE + SLAB["out"] - 0.05     # the front railing's line
RAIL_X = bay.HW - 0.06                     # the side railings' line
RAIL_TOP = (1.12, 1.132)                   # the flat top rail, 1.0 m over the slab's top
RAIL_MID = (0.62, 0.65)
RAIL_FOOT = (0.22, 0.25)
POST = 0.04
STEP = 0.12
# (hand set) each bar's offset off the even step, metres
DX = (0.0, 0.003, -0.004, 0.002, 0.005, -0.002, 0.0, -0.005, 0.003, 0.001, -0.003, 0.004)

RAIL = "#4d524c"     # dark green grey enamel on the railing, sun dulled (k4_kit_07 roof railing)
MATS = bay.MATS + ["metal_painted"]


def door(L, x0, x1, z0, z1):
    """A panelled timber door of two leaves: a panelled foot, two glazed panes over the lock rail, a curtain behind."""
    L.wall["holes"].append((x0, x1, z0, z1))
    L.reveals.append((x0, x1, z0, z1, bay.RV, "kit_structure"))
    fy0, fy1 = bay.FR_Y
    fw = 0.065
    T = bay.TIMBER
    L.part(x0, x1, fy0, fy1, z1 - fw, z1, "kit_satin", T, k0=("+y", "bottom"), k2=("+y",))
    L.part(x0, x0 + fw, fy0, fy1, z0, z1 - fw, "kit_satin", T, k0=("+y", "+x"), k2=("+y",))
    L.part(x1 - fw, x1, fy0, fy1, z0, z1 - fw, "kit_satin", T, k0=("+y", "-x"), k2=("+y",))
    cx0, cx1, cz0, cz1 = x0 + fw, x1 - fw, z0, z1 - fw
    # far: the leaves as one timber face
    L.pane(cx0, cx1, cz0, cz1, 0.08, "kit_satin", T, lod2=True)
    mid = (cx0 + cx1) * 0.5
    y0, y1 = 0.055, 0.085
    sw, top, lock, foot = 0.08, 0.08, (1.0, 1.1), 0.2
    for k, (lx0, lx1) in enumerate(((cx0, mid - 0.002), (mid + 0.002, cx1))):
        L.part(lx0, lx1, y0, y1, cz0, cz0 + foot, "kit_satin", T)
        L.part(lx0, lx1, y0, y1, cz1 - top, cz1, "kit_satin", T)
        # the lock rail runs between the stiles, never over them (a rail over a stile in its plane bakes black where they
        # overlap: P2-862)
        L.part(lx0 + sw, lx1 - sw, y0, y1, cz0 + lock[0], cz0 + lock[1], "kit_satin", T, k0=("+y", "top", "bottom"))
        L.part(lx0, lx0 + sw, y0, y1, cz0 + foot, cz1 - top, "kit_satin", T, k0=("+y", "+x"))
        L.part(lx1 - sw, lx1, y0, y1, cz0 + foot, cz1 - top, "kit_satin", T, k0=("+y", "-x"))
        px0, px1 = lx0 + sw, lx1 - sw
        # the foot panel, sunk 15 mm in the leaf, and a raised middle on it
        L.pane(px0, px1, cz0 + foot, cz0 + lock[0], y1 - 0.015, "kit_satin", T)
        L.part(px0 + 0.04, px1 - 0.04, y1 - 0.015, y1 - 0.006, cz0 + foot + 0.05, cz0 + lock[0] - 0.05, "kit_satin", T,
               k0=("+y", "-x", "+x", "top", "bottom"))
        # the glazed upper half: two panes over a muntin, a curtain behind one leaf, the other part way
        gz0, gz1 = cz0 + lock[1], cz1 - top
        zm = (gz0 + gz1) * 0.5
        L.part(px0, px1, y0, y1 - 0.006, zm - 0.012, zm + 0.012, "kit_satin", T, k0=("+y", "top", "bottom"))
        if k == 0:
            L.pane(px0, px1, gz0, gz1, bay.GLASS_Y, "kit_glass", bay.CURTAIN, fold=(px0, px1))
        else:
            cm = px1 - (px1 - px0) * 0.45
            L.pane(px0, cm, gz0, gz1, bay.GLASS_Y, "kit_glass", bay.GLASS)
            L.pane(cm, px1, gz0, gz1, bay.GLASS_Y, "kit_glass", bay.CURTAIN, fold=(cm, px1))


def slab(L, s):
    """A balcony slab or the canopy over it: the bay wide, its body in s["col"] back from the nose, and the nose run
    down past the soffit as the drip lip, in the pale nose wash (one box, so the nose face is one face, never two)."""
    x, out, (z0, z1) = s["x"], s["out"], s["z"]
    ny = bay.FACE + out
    lp, ld = s["lip"]
    keep = ("-x", "+x", "bottom", "top")
    L.part(-x, x, bay.FACE, ny - lp, z0, z1, "kit_structure", s["col"], k0=keep, k1=keep, k2=("top", "bottom"), rr=0.008)
    L.part(-x, x, ny - lp, ny, z0 - ld, z1, "kit_structure", bay.NOSE, k0=("+y", "-y", "-x", "+x", "top", "bottom"),
           k1=("+y", "-y", "top", "bottom"), k2=("+y", "top", "bottom"), rr=0.006)


def railing(L):
    """The front run and the two sides back to the wall: posts, three rails, square bars."""
    P, R = "metal_painted", RAIL
    ry, rx = RAIL_Y, RAIL_X
    z0 = SLAB["z"][1]
    hp = POST / 2
    wall_y = bay.FACE + 0.01
    # posts at the two front corners and the middle of the front, and at the wall ends of the sides
    for (px, py) in ((-rx, ry), (rx, ry), (0.0, ry), (-rx, wall_y + hp), (rx, wall_y + hp)):
        L.part(px - hp, px + hp, py - hp, py + hp, z0, RAIL_TOP[1], P, R, k0=("+y", "-y", "-x", "+x", "top"),
               k1=("+y", "-x", "+x"), k2=("+y", "-x", "+x"), rr=0.003)
    # the rails: flats, 40 mm wide on top, 30 mm tall below; the front run between the corner posts, the sides
    # between the wall post and the corner post
    for (za, zb, w) in ((RAIL_TOP[0], RAIL_TOP[1], 0.02), (RAIL_MID[0], RAIL_MID[1], 0.004), (RAIL_FOOT[0], RAIL_FOOT[1], 0.004)):
        k2 = ("+y", "top") if za == RAIL_TOP[0] or za == RAIL_FOOT[0] else None
        L.part(-rx + hp, rx - hp, ry - w, ry + w, za, zb, P, R, k0=("+y", "-y", "top", "bottom"), k1=("+y", "top"), k2=k2, rr=0.002)
        for s in (-1, 1):
            xa, xb = s * rx - w, s * rx + w
            L.part(xa, xb, wall_y + POST, ry - hp, za, zb, P, R, k0=("-x", "+x", "top", "bottom"),
                   k1=(("+x",) if s > 0 else ("-x",)) + ("top",), k2=(("+x",) if s > 0 else ("-x",)) if k2 else None, rr=0.002)
    # the bars between the foot rail and the top rail
    za, zb = RAIL_FOOT[1], RAIL_TOP[0]
    run = 2 * (rx - hp)
    n = int(round(run / STEP)) - 1
    for i in range(n):
        if abs(-rx + hp + run * (i + 1) / (n + 1)) < hp + 0.02:
            continue   # the middle post stands there
        x = -rx + hp + run * (i + 1) / (n + 1) + DX[i % len(DX)]
        L.part(x - bay.BAR / 2, x + bay.BAR / 2, ry - bay.BAR / 2, ry + bay.BAR / 2, za, zb, P, R,
               k0=("+y", "-y", "-x", "+x"), k1=("+y",), rr=0.002)
    side = ry - hp - (wall_y + POST)
    m = int(round(side / STEP)) - 1
    for s in (-1, 1):
        for i in range(m):
            y = wall_y + POST + side * (i + 1) / (m + 1) + DX[(i + 5) % len(DX)]
            L.part(s * rx - bay.BAR / 2, s * rx + bay.BAR / 2, y - bay.BAR / 2, y + bay.BAR / 2, za, zb, P, R,
                   k0=("+y", "-y", "-x", "+x"), k1=(("+x",) if s > 0 else ("-x",)), rr=0.002)



def layout():
    L = bay.Layout()
    door(L, *DOOR)
    bay.window(L, *WIN, curtains=(0.5, "full"))
    slab(L, SLAB)
    slab(L, CANOPY)
    railing(L)
    return L


if __name__ == "__main__":
    bay.run(KIND, layout(), MATS)
