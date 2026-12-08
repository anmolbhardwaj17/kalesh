# High mesh recipe of electric_box (P2-840; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender too (tools/assets/boxes_blender.py, through tools/assets/boxes_model.mjs), and both
# come from the one description there, so the high always sits on the low: the plinth's cast arrises, the cabinet's
# folded edges, the cap's drip lip and bolts, the doors proud by their gap (flat sheets), the hinge knuckles and
# pins, the hasp with its padlock, the louvre slats, the service cables round with their glands.
# Sources searched 2026-12-08 (none used): Poly Haven models (API, every model named or tagged electric, power, utility,
# junction, meter or box): utility_box_01 (CC0, 0.52 x 0.43 x 1.12 m, 4,404 triangles) and utility_box_02 (CC0, 0.92 m
# wide): western street utility cabinets, a single door with a vent grille, no Delhi LT feeder pillar's twin doors,
# overhanging cap or plinth; power_box_01 (CC0): an indoor DB board; ambientCG (API, 3DModel "electric", "cable"): no
# model; Sketchfab (API, downloadable, "electrical junction box"): 12 results, CC-BY and one Free Standard: a Soviet
# 220 V junction box, sci-fi and indoor panels, flush sunk boxes, and "Indian Road Pole With Junction Box" (CC-BY,
# 32,204 faces: a pole-mounted meter box, not the ground feeder pillar; noted for electric_pole_transformer and the
# pole's strapped boxes). The pillar is boxes, so it is built here from the code kind's measured description.
import importlib.util
import os


def build(bpy, np, lod0s):
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("boxes_blender", os.path.join(here, "boxes_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "electric_box")
