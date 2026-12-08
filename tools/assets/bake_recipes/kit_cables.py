# High mesh recipe of kit_cables (P2-840; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is built in Blender too (tools/assets/cables_blender.py, through tools/assets/cables_model.mjs), and both
# come from the one description there, so the high always sits on the low: each bundle as its 3 to 5 strands laid round
# one another, the service, TV and phone lines round, the PVC tape wound in overlapping turns with its end lifting, the
# galvanised clamp bands with their bolt lugs and nuts, the coil and its tape, the slack loop.
# Sources searched 2026-12-08 (none fits, so the mesh and the high are built here): Poly Haven models (API, every model
# named cable, wire, electric or power): modular_electric_cables (CC0, an industrial wiring kit of conduit runs, trays
# and straight sheathed cables with connectors: no aerial bundled cable laid in strands, no sag, no tape; its parts are
# rigid straight pieces a bay sheared pole to pole could not use), modular_electricity_poles (CC0: timber pole kit with
# single drop wires, no bundles); ambientCG (API, "cable", "wire"): materials only (no model); Sketchfab (API,
# downloadable, "power lines", "cable bundle", "india wires"): CC-BY scenes of whole streets with wires baked into the
# buildings, or single straight cables, none a laid aerial bundle bay that keeps its look when stretched along x.
import importlib.util
import os


def build(bpy, np, lod0s):
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    spec = importlib.util.spec_from_file_location("cables_blender", os.path.join(here, "cables_blender.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_high(bpy, np, "kit_cables")
