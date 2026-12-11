# High mesh recipe of k4_balcony_bay (P2-968; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/k4_balcony_bay.py; the high is built from the same part list by the
# window bay's recipe (bake_recipes/k4_window_bay.py: plaster, reveals, rounded slabs, timber, steel, glass with the
# curtains' folds and the cloth on the railing). Every relief under 5 mm. Deterministic.
import importlib.util
import os
import sys

sys.dont_write_bytecode = True
_HERE = os.path.dirname(os.path.abspath(__file__))


def build(bpy, np, lod0s):
    spec = importlib.util.spec_from_file_location("k4_window_bay_recipe", os.path.join(_HERE, "k4_window_bay.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build(bpy, np, lod0s, kind="k4_balcony_bay")
