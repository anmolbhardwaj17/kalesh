## Coils and riser down a pole shaft of the Delhi wire mass (P2-1039, P2-1041; add_01): spare cable coils strapped to
## the shaft and the riser down its back face, 2.1 to 7.6 m over the pole's foot. No code build: the mesh is made in
## Blender (tools/assets/wires_blender.py, the bake recipe tools/assets/bake_recipes/wire_coil.py) and comes in through
## the intake as the kind's baked model. Only code places it (tools/bake/areas/wire_mass.ts layMass): its origin at the
## pole's foot, turned with the pole. The street places it only behind --wire-mass=on.
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [30.0, 90.0, 200.0]
## The coils sit on the shaft a player walks past: the nearest level casts the sun's shadow (rule lk_prop_near_shadow)
const SHADOW := [true, false, false]
const OPTS := {"plastic_moulded": {}, "metal_galvanised": {}}
const COLLISION := {}
## its origin at the pole foot, the coils from 2.1 m up the shaft (the placement fits it, as kit_cables)
const PIVOT := "fitted to its data (no free pivot)"
