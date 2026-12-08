# High mesh recipe of electric_pole (P2-837; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender too (tools/assets/poles_blender.py, through tools/assets/poles_model.mjs), and both
# come from the one description there, so the high always sits on the low: the swaged tube's weld beads, the muff's
# trowelled top, the angle irons' rolled edges, the clamps' U bolts and nuts, the braces' bolts, the pin insulators'
# sheds and wire grooves on their steel collars, the fuse box's door gap, hinges, hasp and clamp bands, the GI pipe's
# coupling, the bundle's four strands laid round one another, the tape at its joints, the steel ties, and the tin
# board's turned edge on its wire ties.
# Sources searched 2026-12-08 (none fits, so the mesh and the high are built here): Poly Haven models (API, every model
# named pole, electric, power, cable or transformer): modular_electricity_poles (CC0: weathered western timber poles with
# timber arms, a can transformer and junction boxes: no swaged steel tube, angle iron arm or Delhi LT fuse box),
# modular_electric_cables (CC0, an industrial wiring kit: kept for the cable bundles of B5 part 3), power_box_01;
# ambientCG (API, "pole", "electric"): no model (materials and HDRIs only; its CC0 scans are the wear's);
# Sketchfab (API, downloadable): "electric pole", "utility pole", "power pole concrete", "transformer pole": 36 results,
# none CC0, all CC-BY or CC-BY-ND: US and Japanese timber and concrete poles (3k to 820k faces), a Russian rural concrete
# pole, Soviet reinforced concrete pairs and a Soviet transformer: no Indian swaged steel LT pole.
import importlib.util
import os


def build(bpy, np, lod0s):
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("poles_blender", os.path.join(here, "poles_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "electric_pole")
