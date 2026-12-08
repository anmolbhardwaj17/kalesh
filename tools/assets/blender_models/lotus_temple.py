# The Lotus Temple (Bahai House of Worship, Kalkaji; P2-1032) as a far skyline mark of the rim (tools/bake/lod/rim.ts):
# 27 free-standing petals in three rings of nine on a low podium, cream white marble, 2,000 triangles or less.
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
PODIUM = (40.0, 37.0, 2.5)  # foot radius, top radius, height
MARBLE = "#e6e2d8"   # the petals' white Makrana marble, a little warm (base colour under 240 sRGB)
INSIDE = "#cfcac0"   # the concave faces: the same marble, seen in its own shade
PODIUM_COL = "#b8a596"  # the podium's light stone and red sandstone steps, read together from afar
ENTRANCE_AZ = 27.5
# each ring: (azimuth offset, foot (r, z), control (r, z), tip (r, z), half width at the foot, cup, concave toward the axis)
RINGS = {
    "inner": (0.0, (15.5, 2.5), (15.5, 19.0), (2.0, HEIGHT), 5.0, 0.32, True),
    "outer": (20.0, (21.0, 2.5), (24.5, 14.0), (15.5, 23.5), 6.6, 0.34, True),
    "entrance": (0.0, (23.5, 2.5), (29.0, 7.5), (35.5, 8.0), 7.0, 0.30, False),
}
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


def podium(b):
    r0, r1, h = PODIUM
    seg = 9
    verts = []
    for j in range(seg):
        a = math.radians(ENTRANCE_AZ + 20.0 + 40.0 * j)
        verts.append((r0 * math.sin(a), r0 * math.cos(a), -4.0))
    for j in range(seg):
        a = math.radians(ENTRANCE_AZ + 20.0 + 40.0 * j)
        verts.append((r1 * math.sin(a), r1 * math.cos(a), h))
    faces = []
    for j in range(seg):
        j2 = (j + 1) % seg
        faces.append((j, seg + j, seg + j2, j2))
    faces.append(tuple(range(2 * seg - 1, seg - 1, -1)))
    b.add(verts, faces, "stone", common.hex_srgb(PODIUM_COL), False)


def build():
    common.reset()
    b = common.Builder()
    podium(b)
    for k in range(9):
        az = ENTRANCE_AZ + 40.0 * k
        for name in ("entrance", "outer", "inner"):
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
