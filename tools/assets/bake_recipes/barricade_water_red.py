# High mesh recipe of barricade_water_red (P2-830; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh (game/world/props/kinds/barricade_water_red.gd) is the Delhi Traffic Police water-filled barrier: a
# roto-moulded red plastic tank on four feet with a slotted frame over it (Street View 03 of Netaji Subhash Marg,
# 2025-10). No CC0 or CC-BY model of this barrier fits it (searched 2026-12-03: Poly Haven models "barrier",
# "barricade": concrete jersey barriers and a wooden road block only; ambientCG 3D models "barrier": none), and a bake
# needs a high that matches the game mesh, so the high is the game mesh itself with the soft corners a rotational mould
# gives: welded into closed parts, a 10 mm round (four segments) on every edge sharper than 30 degrees, then one simple
# subdivision for density. The scuffs, dust and splash come from the wear states (P2-826) on the baked maps.
# Blender space (the glTF importer's): +Z up.
import importlib.util
import os

WELD_M = 0.0005
BEVEL_M = 0.010
BEVEL_SEGMENTS = 4
BEVEL_ANGLE_DEG = 30.0


def build(bpy, np, lod0s):
    spec = importlib.util.spec_from_file_location("recipe_handcart", os.path.join(os.path.dirname(os.path.abspath(__file__)), "handcart.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.rounded(bpy, lod0s, "barricade_water_red_high", WELD_M, BEVEL_M, BEVEL_SEGMENTS, BEVEL_ANGLE_DEG)
