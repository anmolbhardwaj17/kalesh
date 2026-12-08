# High mesh recipe of wire_clamps (P2-1039; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh and the high come from the one description in tools/assets/wires_blender.py (through
# tools/assets/wires_model.mjs), so the high always sits on the low. Sources searched 2026-12-08: as kit_cables
# (bake_recipes/kit_cables.py: Poly Haven, ambientCG and Sketchfab have no laid aerial bundle, clamp cluster or pole
# coil that keeps its look when sheared along a chord), so the mesh and the high are built here.
import importlib.util
import os


def build(bpy, np, lod0s):
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("wires_blender", os.path.join(here, "wires_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "wire_clamps")
