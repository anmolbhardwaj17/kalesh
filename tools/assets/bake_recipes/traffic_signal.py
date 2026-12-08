# High mesh recipe of traffic_signal (P2-852; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender too (tools/assets/signal_blender.py, through tools/assets/signs_model.mjs), and both
# come from the one description there, so the high always sits on the low: the pedestal's cast arrises, the anchor bolts
# with washers and double nuts, the pole's seam weld, pressed cap and the bands' paint edge, the brackets' band clamps,
# the housing's rounded moulding, its module seams and hinge pins, the lens bezels and domed lenses, the visors' rolled
# lips, the countdown box's bezel and screws.
# Sources searched 2026-12-08 (none used): Poly Haven models (API, 522 models, names with signal, traffic, street, pole):
# signal_flashlight (a hand torch), street_lamp_01 and _02, modular_electricity_poles (CC0): no traffic signal; ambientCG
# (API, 3DModel): road surface pieces only; Sketchfab (API, downloadable): "traffic signal pole" 24 results, all CC-BY:
# US polycarbonate and LED signal sets (McCain, Peek, LFE, Duralight: 27k to 860k faces), a California mast arm set,
# a Russian signal concept, game-ready low poly lights (508 to 3,056 faces); "traffic light india" 2 (CC-BY, a stylised
# low poly light): none is the Delhi crossing signal (a three aspect head with a yellow bordered backboard and the red
# countdown box on a banded GI pole), and a US head would need its backboard, countdown and pole rebuilt anyway.
import importlib.util
import os
import sys


def build(bpy, np, lod0s):
    sys.dont_write_bytecode = True
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("signal_blender", os.path.join(here, "signal_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "traffic_signal")
