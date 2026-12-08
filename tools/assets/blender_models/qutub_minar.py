# Qutb Minar (Mehrauli; P2-476) as a far landmark stand-in of the frame stage (game/world/landmarks/frame_marks.gd):
# a near level qutub_minar_LOD0 (25,000 triangles or less) and a far level qutub_minar_far (2,000 or less).
#   blender -b --factory-startup -P tools/assets/blender_models/qutub_minar.py -- <out.glb>
# Source ladder: no CC0 or CC-BY model downloadable without the owner's Sketchfab account; Poly Haven has none; the
# tower is a tapering fluted shaft, so it is rebuilt here from cited facts (a lathe with flutes):
#   height     72.5 m (en.wikipedia 'Qutb Minar' rev 1383714819 infobox; OSM way/369140381 height=72.5)
#   diameter   14.32 m at the base, 2.75 m at the top (en.wikipedia)
#   storeys    five, each with a projecting balcony on corbels (en.wikipedia); the first three of red sandstone with
#              buff inscription bands, fluted: the first with round and angular flutes alternating, the second round
#              flutes only, the third angular flutes only; the fourth and fifth of white marble with sandstone bands
#              (en.wikipedia "History", the restoration by Firuz Shah Tughlaq); storey heights read from the
#              proportions of the dated photos (about 0.40, 0.21, 0.17, 0.11, 0.11 of the shaft), not a cited figure
# Blender space: +Z up, +Y north, origin at the centre of the foot.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "qutub_minar"
HEIGHT = 72.5
R0 = 14.32 / 2
R1 = 2.75 / 2
PLINTH = 1.2
# storey tops as shares of the shaft above the plinth, and the flute style of each
SHARES = [0.40, 0.61, 0.78, 0.89, 1.0]
STYLE = ["mixed", "round", "angular", "plain", "plain"]
FLUTES = 24
SAND = "#9e5f48"      # the red sandstone in sun
BAND = "#b98a68"      # the buff inscription bands
MARBLE = "#d6cfc2"    # the upper storeys' white marble
SHADE = "#7d4a39"     # the balcony corbels' shadowed stone
CAP_M = 1.6           # the low cupola stub over the fifth storey


def radius_at(z):
    t = (z - PLINTH) / (HEIGHT - CAP_M - PLINTH)
    return R0 + (R1 - R0) * max(0.0, min(1.0, t))


def flute(style, a):
    """The radial bulge of a flute at angle a (0..1 across one flute)."""
    if style == "round":
        return 0.09 * math.sin(math.pi * a)
    if style == "angular":
        return 0.10 * (1.0 - abs(2.0 * a - 1.0))
    if style == "mixed":
        return flute("round", (a * 2.0) % 1.0) if a < 0.5 else flute("angular", (a * 2.0) % 1.0)
    return 0.0


def shaft(b, z0, z1, style, seg, rings, col):
    verts = []
    for k in range(rings + 1):
        z = z0 + (z1 - z0) * k / rings
        r = radius_at(z)
        for j in range(seg):
            a = 2.0 * math.pi * j / seg
            f = (j * FLUTES / seg) % 1.0
            rr = r * (1.0 + flute(style, f))
            verts.append((rr * math.cos(a), rr * math.sin(a), z))
    faces = []
    for k in range(rings):
        for j in range(seg):
            j2 = (j + 1) % seg
            faces.append((k * seg + j, k * seg + j2, (k + 1) * seg + j2, (k + 1) * seg + j))
    b.add(verts, faces, "stone", common.hex_srgb(col), style != "angular")


def ring_solid(b, r_in, r_out, z0, z1, seg, col, top=True):
    """A ring band: outer wall and the top annulus (a balcony slab or a parapet)."""
    b.lathe([(r_out, z0), (r_out, z1)], seg, "stone", common.hex_srgb(col))
    if top:
        b.lathe([(r_out, z1), (r_in, z1)], seg, "stone", common.hex_srgb(col))
    b.lathe([(r_in, z0), (r_out, z0)], seg, "stone", common.hex_srgb(SHADE))


def balcony(b, z, seg, near):
    r = radius_at(z)
    # corbels: a flared band under the slab (stepped muqarnas read as a cone from the road)
    steps = 4 if near else 1
    for s in range(steps):
        za = z - 1.6 + 1.6 * s / steps
        zb = z - 1.6 + 1.6 * (s + 1) / steps
        b.lathe([(r + 1.4 * s / steps, za), (r + 1.4 * (s + 1) / steps, zb)], seg, "stone", common.hex_srgb(SHADE))
    ring_solid(b, r, r + 1.5, z, z + 0.35, seg, BAND)
    # the parapet round the balcony walk
    ring_solid(b, r + 1.35, r + 1.5, z + 0.35, z + 1.35, seg, SAND if z < 50 else MARBLE)


def build(near):
    b = common.Builder()
    seg = FLUTES * (8 if near else 1)
    bseg = 48 if near else 12
    # the plinth
    b.lathe([(R0 + 1.0, -1.0), (R0 + 1.0, PLINTH), (R0, PLINTH)], bseg, "stone", common.hex_srgb(SHADE))
    span = HEIGHT - CAP_M - PLINTH
    z = PLINTH
    for i, share in enumerate(SHARES):
        top = PLINTH + span * share
        style = STYLE[i] if near else "plain"
        col = SAND if i < 3 else MARBLE
        if near and i < 3:
            # inscription bands: three buff bands through each sandstone storey
            h = top - z
            cuts = [z, z + h * 0.30, z + h * 0.34, z + h * 0.62, z + h * 0.66, z + h * 0.90, z + h * 0.94, top]
            for k in range(len(cuts) - 1):
                shaft(b, cuts[k], cuts[k + 1], style, seg, 2, BAND if k % 2 == 1 else col)
        elif near and i >= 3:
            h = top - z
            cuts = [z, z + h * 0.45, z + h * 0.55, top]
            for k in range(3):
                shaft(b, cuts[k], cuts[k + 1], style, bseg, 2, SAND if k == 1 else col)
        else:
            shaft(b, z, top, style, bseg if not near else seg, 1, col)
        if i < 4 or near:
            balcony(b, top, bseg, near)
        z = top
    # the cupola stub and its cap
    r = radius_at(z)
    b.lathe([(r * 0.85, z), (r * 0.8, z + CAP_M * 0.7), (r * 0.5, z + CAP_M), (0.0, HEIGHT)], bseg, "stone", common.hex_srgb(MARBLE))
    return b


def main():
    out = common.out_path()
    common.reset()
    mats = common.materials(["stone"])
    near = build(True).make(KIND + "_LOD0", mats)
    far = build(False).make(KIND + "_far", mats)
    for ob in (near, far):
        tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        top = max(v.co.z for v in ob.data.vertices)
        rad = max(math.hypot(v.co.x, v.co.y) for v in ob.data.vertices if v.co.z < PLINTH + 0.5 and v.co.z > PLINTH - 0.1)
        print("%s: %d triangles, top %.2f m" % (ob.name, tris, top))
    common.export(out)


main()
