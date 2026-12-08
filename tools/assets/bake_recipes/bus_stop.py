# High mesh recipe of bus_stop (P2-846; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender too (tools/assets/shelters_blender.py, through tools/assets/shelters_model.mjs), and
# both come from the one description there, so the high always sits on the low: the roof sheets' standing seams and
# their screws along the purlins, the gutter's rolled lip and end caps, the posts' base plates with washers, nuts and
# fillet welds, the cleats and bolts where each rib sits on its post, the slats' rounded arrises and bolt heads, the
# lightboxes' gaskets, locks and hinge lines, the board's screws and brackets, the route board's band clamps, every
# arris rounded. The faces (name board, ads, route list) are printed into the albedo from the code kind's atlas (PRINTS).
# Sources searched 2026-12-08 (none used, so the mesh and the high are built here): Poly Haven models (API, 522
# models; names with bus, shelter, stop, bench, kiosk, booth, canopy, street): modular_street_seating and
# painted_wooden_bench (park seats, no shelter), street_lamp_01 and _02; ambientCG (API, 3DModel, 200 listed): facades,
# bricks, roads and grounds, no street furniture; Sketchfab (API, downloadable): "bus shelter" 24 results (22 CC-BY:
# UK, NZ, Brisbane (Free Standard), Soviet and US types, glass boxes and graffiti sheds; none of the Delhi cantilever
# shelter on four back posts with lightboxes at its ends), "india bus stop" 1 result ("Chennai City Bus Shelter",
# CC BY-NC: not a licence we take, and a Chennai type).
import importlib.util
import os
import sys


def build(bpy, np, lod0s):
    sys.dont_write_bytecode = True
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("shelters_blender", os.path.join(here, "shelters_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "bus_stop")
