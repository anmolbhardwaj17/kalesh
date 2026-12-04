# High mesh recipe of lamp_street_pole (P2-842; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender too (tools/assets/lamps_blender.py, through tools/assets/lamps_model.mjs), and both
# come from the one description there, so the high always sits on the low: the galvanised mast with rounded fold lines
# and its seam weld, the base plate's anchor bolts with washers, nuts and lock nuts, the shroud's fillet weld, the
# feeder box's door gap, louvres, hinges and lock, the cable gland, the collar's grub screws and arm welds, and each LED
# head's rounded die-cast housing, nine heat sink fins, clamp bolts and the bezel round its glass.
# Sources searched 2026-12-04 (none fits, so the mesh and the high are built here): Poly Haven models (API, 522
# models): street_lamp_01 (a 3.9 m single park post) and street_lamp_02 (1.7 m), flood_lights, security_light,
# modular_electricity_poles (overhead LT poles, kept for P2-837): no 9 m octagonal mast, no twin swan neck arms, no LED
# heads; ambientCG: no 3D model of a lamp or pole (textures and HDRIs only); Sketchfab CC0 "street light pole": none,
# CC-BY: twelve generic poles (2k to 111k faces, western cobra or stylised heads, no base plate, shroud or feeder box).
import importlib.util
import os


def build(bpy, np, lod0s):
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("lamps_blender", os.path.join(here, "lamps_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "lamp_street_pole")
