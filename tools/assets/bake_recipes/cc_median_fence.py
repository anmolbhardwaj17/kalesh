# High mesh recipe of cc_median_fence (P2-867; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender too (tools/assets/railings_blender.py, through tools/assets/railings_model.mjs), and
# both come from the one description there, so the high always sits on the low. Sources searched: see
# railings_blender.py (none used: no CC0 or CC-BY model of this Delhi object).
import importlib.util
import os
import sys


def build(bpy, np, lod0s):
    sys.dont_write_bytecode = True
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("railings_blender", os.path.join(here, "railings_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "cc_median_fence")
