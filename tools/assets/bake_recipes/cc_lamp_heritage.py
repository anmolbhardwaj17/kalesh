# High mesh recipe of cc_lamp_heritage (P2-842; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender (tools/assets/lamps_blender.py, through tools/assets/lamps_model.mjs) from the same
# description as this high: the cast iron post of the Chandni Chowk redevelopment (owner photos chandni_chowk_main 01
# and 02): the plinth and neck with rounded arrises, the ten round flutes of the base, the shaft's cast rings, the
# parting seam of the two half moulds, the shepherd's crooks with their rungs and bosses, the lantern caps with their
# brims and the screws of each globe's band.
# Sources searched 2026-12-04 (none fits): Poly Haven models: street_lamp_01 (a 3.9 m single European post with one
# lantern), Lantern_01, wooden_lantern_01, brass_diya_lantern (no crook arms, no globe); ambientCG: no 3D model of a
# lamp; Sketchfab CC0 "victorian double lamp post": none, CC-BY "street light": western park lamps with four-sided
# lanterns, none the Chowk's double shepherd's crook with milky globes.
import importlib.util
import os


def build(bpy, np, lod0s):
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("lamps_blender", os.path.join(here, "lamps_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "cc_lamp_heritage")
