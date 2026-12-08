# The Pitampura TV tower (Q924451, OSM way/629998459; P2-1032) as a far skyline mark of the rim (tools/bake/lod/rim.ts):
# a lathe in Blender (the source ladder: a lathe needs no sourced mesh), its shaft, skypod and steel mast.
#   blender -b --factory-startup -P tools/assets/blender_models/pitampura_tv_tower.py -- <out.glb> [--lookdev <dir>]
# Search record (P2-1032): Sketchfab (downloadable, "pitampura", "tv tower delhi"), Poly Haven and Wikimedia Commons have
# no model of it. Cited numbers:
#   235 m to the mast tip (en.wikipedia Pitampura TV Tower infobox, OSM height=235), a 167 m reinforced concrete shaft
#   under a 68 m steel lattice mast (Structurae, https://structurae.net/en/structures/pitampura-tv-tower), the four
#   storey skypod at 147.5 m (Structurae literature, "Television tower, New Delhi", 1989)
# Read from the dated photo pitampura_tv_tower_2019-04-24.jpg (Commons File:Pitampura TV tower.jpg, CC BY-SA 4.0):
# the shaft about 16 m across at its foot and 9 m under the pod, the pod about 27 m across and 20 m deep (a funnel
# widening up to a ring of windows under a flat cap), the concrete stub to the mast, the mast a thin grey taper.
# Blender space: +Z up, +Y north; the origin at the shaft's foot.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

KIND = "pitampura_tv_tower"
HEIGHT = 235.0
CONCRETE = "#a7a19a"   # the shaft's weathered grey concrete in the 2019 photo
POD = "#9b958e"        # the pod's concrete and dark window band read together from afar
STEEL = "#6f6f6c"      # the galvanised lattice mast, read as one dark grey taper
SEG = 12
# (radius, z) from the foot up
SHAFT = [(8.4, -4.0), (8.4, 0.0), (7.2, 12.0), (5.6, 60.0), (4.6, 120.0), (4.4, 140.0)]
PODP = [(4.4, 138.0), (13.4, 152.0), (13.8, 154.5), (13.8, 157.5), (12.2, 159.5), (4.0, 161.0), (3.2, 161.0), (3.2, 167.0), (0.0, 167.0)]
MAST = [(2.4, 167.0), (0.35, HEIGHT)]
MAX_TRIS = 2000


def build():
    common.reset()
    b = common.Builder()
    b.lathe(SHAFT, SEG, "concrete", common.hex_srgb(CONCRETE))
    b.lathe(PODP, SEG, "concrete", common.hex_srgb(POD))
    # the mast: a four sided taper, its tip closed
    b.lathe(MAST, 4, "steel", common.hex_srgb(STEEL), phase=math.pi / 4)
    top = len(b.v)
    b.add([(0.0, 0.0, HEIGHT + 0.01)], [], "steel", common.hex_srgb(STEEL), False)
    ring = top - 4
    for j in range(4):
        b.f.append((ring + j, ring + (j + 1) % 4, top))
        b.fmat.append(b.slot("steel"))
        b.fcol.append(common.hex_srgb(STEEL))
        b.fsmooth.append(False)
    mats = common.materials(["concrete", "steel"])
    ob = b.make(f"{KIND}_LOD0", mats)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris > MAX_TRIS:
        raise SystemExit(f"{KIND}: {tris} triangles over {MAX_TRIS}")
    print(f"{KIND}: {tris} triangles, {len(ob.data.vertices)} vertices")
    return ob


def main():
    out = common.out_path()
    ob = build()
    common.export(out)
    args = sys.argv[sys.argv.index("--") + 1:]
    if "--lookdev" in args:
        import skyline_lookdev
        skyline_lookdev.render(args[args.index("--lookdev") + 1], ob, {
            "photo": ((-250.0, -560.0, 30.0), (0.0, 0.0, 115.0), 50),
            "far_tele": ((-1500.0, -9000.0, 12.0), (0.0, 0.0, 120.0), 2.0),
        }, (-30.0, -40.0))


main()
