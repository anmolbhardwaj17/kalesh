# The DLF Cyber City towers (Gurugram; P2-476) as a far landmark stand-in of the frame stage
# (game/world/landmarks/frame_marks.gd): the four OSM towers of harness/data/frame_marks.json raised from their own
# building rings (game/data/frame_marks.json, metres from the group's foot) to their cited heights, glass curtain
# walls with a spandrel band at every storey; cyber_city_towers_LOD0 (25,000 triangles or less) and
# cyber_city_towers_far (2,000 or less, plain prisms).
#   blender -b --factory-startup -P tools/assets/blender_models/cyber_city_towers.py -- <out.glb> <frame_marks.json>
# Source ladder: office towers are prisms on their footprints, so OSM's rings and its height and building:levels tags
# are the source (the rim draws Gurugram's towers past the edge the same way, tools/bake/lod/rim.ts); colours are the
# blue-grey glass and white spandrels of the dated photos of Cyber City, rough bar only.
# Blender space: +Z up, +Y north (game z south is -Y), origin at the group's foot.
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "cyber_city_towers"
STOREY = 3.75
GLASS = "#5d6f7c"     # blue-grey curtain glass in day light
SPANDREL = "#c9cdd0"  # the white aluminium spandrel bands
ROOF = "#8a8d8f"      # the roof slab and plant
SINK = 1.0


def tower(b, ring, foot, height, near):
    pts = [(p[0], -p[1]) for p in ring]
    if sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))) < 0:
        pts.reverse()  # counter-clockwise seen from above, so the walls face out
    n = len(pts)
    z0 = foot - SINK
    top = foot + height
    if near:
        cuts = [z0]
        z = foot + STOREY
        while z < top - 0.5:
            cuts.extend([z - 0.9, z])
            z += STOREY
        cuts.append(top)
    else:
        cuts = [z0, top]
    for k in range(len(cuts) - 1):
        za, zb = cuts[k], cuts[k + 1]
        col = SPANDREL if near and k % 2 == 1 else GLASS
        verts = [(x, y, za) for x, y in pts] + [(x, y, zb) for x, y in pts]
        faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        b.add(verts, faces, "glass", common.hex_srgb(col), False)
    # the roof slab and, near, a crown parapet ring
    b.add([(x, y, top) for x, y in pts], [tuple(range(n))], "glass", common.hex_srgb(ROOF), False)
    if near:
        cx = sum(p[0] for p in pts) / n
        cy = sum(p[1] for p in pts) / n
        inner = [(cx + (x - cx) * 0.92, cy + (y - cy) * 0.92) for x, y in pts]
        verts = [(x, y, top) for x, y in pts] + [(x, y, top + 2.4) for x, y in pts] + [(x, y, top + 2.4) for x, y in inner] + [(x, y, top) for x, y in inner]
        faces = []
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
            faces.append((n + i, n + j, 2 * n + j, 2 * n + i))
            faces.append((2 * n + i, 2 * n + j, 3 * n + j, 3 * n + i))
        b.add(verts, faces, "glass", common.hex_srgb(SPANDREL), False)


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    out, data = args[0], args[1]
    marks = json.load(open(data))["marks"]
    row = next(m for m in marks if m["id"] == KIND)
    common.reset()
    mats = common.materials(["glass"])
    for near, name in ((True, KIND + "_LOD0"), (False, KIND + "_far")):
        b = common.Builder()
        for t in row["towers"]:
            tower(b, t["ring"], t["footY"], t["heightM"], near)
        ob = b.make(name, mats)
        tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        print("%s: %d triangles, top %.2f m" % (name, tris, max(v.co.z for v in ob.data.vertices)))
    common.export(out)


main()
