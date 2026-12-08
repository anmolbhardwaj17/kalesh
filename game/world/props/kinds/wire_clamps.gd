## Clamp cluster of the Delhi wire mass (P2-1039, P2-1041; add_01): the steel bands, insulator ties and short loops
## where the bays meet a pole at one band. No code build: the mesh is made in Blender (tools/assets/wires_blender.py,
## the bake recipe tools/assets/bake_recipes/wire_clamps.py) and comes in through the intake as the kind's baked model.
## Only code places it (tools/bake/areas/wire_mass.ts layMass): its origin on the pole's axis at the band's height,
## local x along the street. The street places it only behind --wire-mass=on.
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [30.0, 90.0, 200.0]
const SHADOW := [false, false, false]
const OPTS := {"plastic_moulded": {}, "metal_galvanised": {}}
const COLLISION := {}
## its origin on the pole axis at the band (the placement fits it, as kit_cables)
const PIVOT := "fitted to its data (no free pivot)"
