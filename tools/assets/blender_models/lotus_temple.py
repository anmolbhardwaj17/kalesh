# The Lotus Temple (Bahai House of Worship, Kalkaji; P2-1032) as a far skyline mark of the rim (tools/bake/lod/rim.ts):
# 27 free-standing petals in three rings of nine (P2-1037: the entrance nine as pointed-arch hoods) on a terraced
# podium of red sandstone with white fascia bands and nine pools, cream white marble, 2,000 triangles or less.
#   blender -b --factory-startup -P tools/assets/blender_models/lotus_temple.py -- <out.glb> [--lookdev <dir>]
# Source ladder (P2-1021, P2-1032): no CC0 or CC-BY model could be downloaded without the owner's Sketchfab account
# (Sketchfab CC-BY 649bfec6c496428f881645b8437c5b9e, 9,620 faces, is the asset request lotus_temple_model), Wikimedia
# Commons has no 3D file of it and the Thingiverse print model is cut from a Google Earth model (no licence to use);
# so the mesh is rebuilt here in Blender from the cited facts:
#   height     34.27 m to the crown (Structurae, https://structurae.net/en/structures/lotus-temple, with its 70 m
#              diameter; the OSM 3D parts of way/44827278 reach 33.6 m, the same as the inner leaves' 33.6 m of the
#              shell case studies); en.wikipedia's 40.8 m infobox height carries no source and is not used
#   petals     27, in three rings of nine (en.wikipedia "27 free-standing marble-clad petals arranged in clusters of
#              three to form nine sides"): nine inner leaves rising to the crown, nine outer leaves standing open, nine
#              entrance leaves over the doors, each shell at most 14 m wide at its foot
#   bearings   the entrance leaves at 27.5 + 40k degrees (the OSM parts of the outer ring, way/44827278, measured from
#              their own centre); the inner leaves on the entrance bearings and the outer leaves between them, as in
#              the dated photo lotus_2023-08-30_suraj.jpg (an entrance hood face on, outer leaves at 20 and 60 degrees
#              each side, the crown leaf over the door)
# Blender space: +Z up, +Y north, +X east (the glTF export turns +Y into -Z: north in the game); the origin at the
# centre of the podium's foot.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "lotus_temple"
HEIGHT = 34.27
# (P2-1037, against the dated photo 2023-08-30) the lotus stands on a terraced podium: two tiers of red sandstone
# walls under white fascia bands (the annexes' two white bands in the photo), the lower tier wide enough for the nine
# pools between the walkways; the petals spring from the upper terrace. Plan sizes from the photo's proportions
# (the lower tier about 1.75 times the lotus's 70 m), heights from the 34.27 m crown.
TIERS = [(62.0, 0.0, 3.6), (41.0, 3.6, 7.0)]  # radius, foot, top
FASCIA_M = 0.9       # the white band at the top of each tier's wall
TOP = TIERS[-1][2]   # the petals' foot: the upper terrace
SANDSTONE = "#9c5a45"  # the walls' red Dholpur sandstone, in the photo's sun
FASCIA = "#dcd8cf"     # the white fascia bands
TERRACE = "#c9bfb2"    # the terraces' light stone walks
POOL = "#5f7177"       # the nine pools, seen from the air
LAWN = "#7a8a52"       # the grounds' lawns: the mound the podium stands on (the photo's grass terraces)
# (P2-1037) the mound: the rim stands the model on the map's level and drops its skirt (y under 0) to the band's fallen
# ground; the photo's grass slopes run from the podium's foot down and out, so the skirt is a lawn reaching MOUND_M past
# the lower tier, not the tier's wall run down (P2-1032's tall plain drum)
MOUND_M = 70.0
MARBLE = "#e6e2d8"   # the petals' white Makrana marble, a little warm (base colour under 240 sRGB)
INSIDE = "#b9b4ab"   # the concave faces: the same marble in its own shade (the hoods' dark undersides in the photo)
ENTRANCE_AZ = 27.5
# each ring: (azimuth offset, foot (r, z), control (r, z), tip (r, z), half width at the foot, cup, concave toward the axis)
# (P2-1037) wider and flatter than P2-1032's bud: the inner leaves spring from a wider foot and lean in as a cone, the
# outer leaves stand open round them, the nine entrance leaves arch out low over the doors, their tips splayed out and
# down (the photo's side hoods at about 3 m over the terrace)
RINGS = {
    "inner": (0.0, (17.5, TOP), (16.5, TOP + 11.0), (1.5, HEIGHT), 6.4, 0.30, True),
    "outer": (20.0, (24.5, TOP), (27.5, TOP + 9.0), (16.5, TOP + 19.5), 8.0, 0.34, True),
}
# (P2-1037) the nine entrance leaves as hoods over the doors: a shell whose cross section is a pointed arch (its ridge
# the highest line, its underside open toward the door), rising and narrowing back into the bud: (r, arch feet z,
# apex over the feet, half width) from the back to the front tip; the front is the low splayed hood of the photo
HOOD = [(20.5, TOP, 15.0, 6.2), (28.0, TOP + 0.4, 10.0, 7.6), (35.5, TOP + 1.2, 5.6, 8.4)]
HOOD_U = [-1.0, -0.66, -0.33, 0.0, 0.33, 0.66, 1.0]
ROWS = [0.0, 0.3, 0.55, 0.75, 0.9, 1.0]
THICK = 0.35
MAX_TRIS = 2000


def bez(p0, p1, p2, t):
    a = (1 - t) * (1 - t)
    b = 2 * (1 - t) * t
    c = t * t
    return (a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1])


def bez_d(p0, p1, p2, t):
    return (2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]), 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]))


def width(v):
    """A pointed leaf: broad at the foot, a sharp tip (finite slope at v = 1, as the shells' two arcs meet)."""
    return (1.0 - v) * (1.0 + 1.6 * v)


def petal(b, az_deg, ring):
    off, foot, ctrl, tip, half, cup, toward_axis = ring
    a = math.radians(az_deg + off)
    d = (math.sin(a), math.cos(a))           # out from the axis (east, north)
    t = (math.cos(a), -math.sin(a))          # across the petal, horizontal
    sides = {"out": [-1.0, -0.5, 0.0, 0.5, 1.0], "in": [-1.0, 0.0, 1.0]}
    for face, us in sides.items():
        verts = []
        for v in ROWS[:-1]:
            r, z = bez(foot, ctrl, tip, v)
            dr, dz = bez_d(foot, ctrl, tip, v)
            l = math.hypot(dr, dz) or 1.0
            # the normal in the radial plane toward the axis side of the spine (up and in for a leaning leaf)
            nr, nz = -dz / l, dr / l
            if nr > 0:
                nr, nz = -nr, -nz
            if not toward_axis:
                nr, nz = -nr, -nz
            w = half * width(v)
            for u in us:
                k = cup * u * u * w + (THICK if face == "in" else 0.0)
                rr = r + nr * k
                zz = z + nz * k
                verts.append((d[0] * rr + t[0] * u * w, d[1] * rr + t[1] * u * w, zz))
        tip_i = len(verts)
        tr, tz = tip
        verts.append((d[0] * tr, d[1] * tr, tz))
        n = len(us)
        faces = []
        for row in range(len(ROWS) - 2):
            for j in range(n - 1):
                a0 = row * n + j
                faces.append((a0, a0 + 1, a0 + n + 1, a0 + n))
        last = (len(ROWS) - 2) * n
        for j in range(n - 1):
            faces.append((last + j, last + j + 1, tip_i))
        # the convex face looks away from the concave side; the concave face toward it
        convex_first = (face == "out") == toward_axis
        if not convex_first:
            faces = [tuple(reversed(f)) for f in faces]
        if face == "in":
            faces = [tuple(reversed(f)) for f in faces]
        b.add(verts, faces, "marble", common.hex_srgb(MARBLE if face == "out" else INSIDE), True)


def hood(b, az_deg):
    a = math.radians(az_deg)
    d = (math.sin(a), math.cos(a))
    t = (math.cos(a), -math.sin(a))
    n = len(HOOD_U)
    for face, col in (("out", MARBLE), ("in", INSIDE)):
        verts = []
        for r, z0, h, w in HOOD:
            if face == "in":
                # the underside: the same arch shrunk inside the shell (lower feet, lower apex, narrower), never through it
                z0, h, w = z0 - THICK, h - 2.0 * THICK, w - 1.5 * THICK
            for u in HOOD_U:
                z = z0 + h * (1.0 - abs(u)) ** 0.75
                verts.append((d[0] * r + t[0] * u * w, d[1] * r + t[1] * u * w, z))
        faces = []
        for row in range(len(HOOD) - 1):
            for j in range(n - 1):
                a0 = row * n + j
                faces.append((a0, a0 + n, a0 + n + 1, a0 + 1))
        if face == "in":
            faces = [tuple(reversed(f)) for f in faces]
        b.add(verts, faces, "marble", common.hex_srgb(col), True)


def ring_pts(r, z, seg=27):
    return [(r * math.sin(math.radians(ENTRANCE_AZ + 360.0 * j / seg)), r * math.cos(math.radians(ENTRANCE_AZ + 360.0 * j / seg)), z) for j in range(seg)]


def band(b, r, z0, z1, col, seg=27):
    """An upright wall round the axis from z0 to z1, facing out."""
    lo, hi = ring_pts(r, z0, seg), ring_pts(r, z1, seg)
    faces = [(j, (j + 1) % seg, seg + (j + 1) % seg, seg + j) for j in range(seg)]
    b.add(lo + hi, [tuple(reversed(f)) for f in faces], "stone", common.hex_srgb(col), False)


def annulus(b, r0, r1, z, col, seg=27):
    """A flat ring (or disc when r0 is 0) at z, facing up."""
    if r0 <= 0:
        b.add(ring_pts(r1, z, seg), [tuple(reversed(range(seg)))], "stone", common.hex_srgb(col), False)
        return
    a, c = ring_pts(r0, z, seg), ring_pts(r1, z, seg)
    faces = [(j, seg + j, seg + (j + 1) % seg, (j + 1) % seg) for j in range(seg)]
    b.add(a + c, [tuple(reversed(f)) for f in faces], "stone", common.hex_srgb(col), False)


def podium(b):
    """(P2-1037) Two terraces: red sandstone walls under white fascia bands, light stone walks on top, the nine pools
    on the lower terrace between the entrance walks; the lower wall runs down to -4 m (the skirt to the rim ground)."""
    foot = 0.0  # at 0 the rim keeps it on the map's level (only y under 0 falls to the ground)
    r0 = TIERS[0][0]
    # the lawn from the lower tier's foot out and down to the skirt (-4 m: the rim drops it to its ground)
    a, c = ring_pts(r0 - 0.5, foot, 27), ring_pts(r0 + MOUND_M, -4.0, 27)
    faces = [(j, 27 + j, 27 + (j + 1) % 27, (j + 1) % 27) for j in range(27)]
    b.add(a + c, [tuple(reversed(f)) for f in faces], "stone", common.hex_srgb(LAWN), False)
    for i, (r, z0, z1) in enumerate(TIERS):
        # (the wall from 1 cm over the lawn's edge: over 0 the rim floodlights it at night, the lawn stays dark)
        band(b, r, foot + 0.01 if i == 0 else z0, z1 - FASCIA_M, SANDSTONE)
        band(b, r, z1 - FASCIA_M, z1, FASCIA)
        inner_r = TIERS[i + 1][0] if i + 1 < len(TIERS) else 0.0
        annulus(b, inner_r, r, z1, TERRACE)
    r_in, r_out = TIERS[1][0] + 3.0, TIERS[0][0] - 4.0
    z = TIERS[0][2] + 0.05
    for k in range(9):
        a0, a1 = math.radians(ENTRANCE_AZ + 40.0 * k + 7.0), math.radians(ENTRANCE_AZ + 40.0 * k + 33.0)
        pts = [(r_in * math.sin(a0), r_in * math.cos(a0), z), (r_out * math.sin(a0), r_out * math.cos(a0), z),
               (r_out * math.sin(a1), r_out * math.cos(a1), z), (r_in * math.sin(a1), r_in * math.cos(a1), z)]
        b.add(pts, [(3, 2, 1, 0)], "stone", common.hex_srgb(POOL), False)


def build():
    common.reset()
    b = common.Builder()
    podium(b)
    for k in range(9):
        az = ENTRANCE_AZ + 40.0 * k
        hood(b, az)
        for name in ("outer", "inner"):
            petal(b, az, RINGS[name])
    mats = common.materials(["marble", "stone"])
    ob = b.make(f"{KIND}_LOD0", mats)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris > MAX_TRIS:
        raise SystemExit(f"{KIND}: {tris} triangles over {MAX_TRIS}")
    print(f"{KIND}: {tris} triangles, {len(ob.data.vertices)} vertices")
    return ob, tris


def main():
    out = common.out_path()
    ob, tris = build()
    common.export(out)
    args = sys.argv[sys.argv.index("--") + 1:]
    if "--lookdev" in args:
        import skyline_lookdev
        az = math.radians(ENTRANCE_AZ + 160.0)
        # the photo's view: from the lawn on the entrance bearing (an entrance hood face on), eye height, 150 m out;
        # the far tele from the Barapullah's bearing (336.5 degrees from the temple), 3.7 km
        skyline_lookdev.render(args[args.index("--lookdev") + 1], ob, {
            "photo": ((150 * math.sin(az), 150 * math.cos(az), 1.6), (0, 0, 14), 28),
            "three_quarter": ((70 * math.sin(az + 0.6), 70 * math.cos(az + 0.6), 12), (0, 0, 12), 50),
            "air300": ((260 * math.sin(az - 0.4), 260 * math.cos(az - 0.4), 300), (0, 0, 5), 24),
            "far_tele": ((3700 * math.sin(math.radians(336.5)), 3700 * math.cos(math.radians(336.5)), 12), (0, 0, 15), 3.0),
        }, (-46.0, -30.0))


main()
