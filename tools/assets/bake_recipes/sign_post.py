# High mesh recipe of sign_post (P2-852; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender too (tools/assets/signs_blender.py, through tools/assets/signs_model.mjs), and both
# come from the one description there, so the high always sits on the low: the sheet pressed into a tray (the return
# flange's fold rounded, its lip), the rivet heads on the face along the channels, the lipped channels across the back,
# the U bolts round the GI post with their clamp plates, washers and nuts, the pressed post caps and the pipe's seam
# weld. The face (IRC:67 blue, white letters) is printed into the albedo from the code kind's face (PRINTS).
# Sources searched 2026-12-08 (none used, so the mesh and the high are built here): Poly Haven models (API, 522 models,
# names with sign, road, post, pole, street): WetFloorSign_01, street_lamp_01 and _02, concrete_road_barrier,
# modular_electricity_poles (CC0): no road sign or sign post; ambientCG (API, 3DModel): road surface pieces only
# (Road007 to Road015C), no sign; Sketchfab (API, downloadable): "india road sign" 5 results (four CC-BY: "Funny Indian
# Road Sign 2" and "3", 324 faces, a meme board on a stick, no IRC:67 board, no clamps), "road name board" 1 (CC-BY, a
# western street name blade), "street sign post" 24 (22 CC-BY, 1 CC-BY-SA, 1 Free Standard: US and EU stop and street
# blades on square posts), so nothing of the Delhi NDMC board or the subway pointer on its GI post.
import importlib.util
import os
import sys


def build(bpy, np, lod0s):
    sys.dont_write_bytecode = True
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("signs_blender", os.path.join(here, "signs_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "sign_post")
