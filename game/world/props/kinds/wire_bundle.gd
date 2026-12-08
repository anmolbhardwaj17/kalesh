## Overhead wire bundle bay (P2-1039, P2-1041): one 8 m bay of the fat bundle of the Delhi wire mass ("Old Delhi
## Bazaar", Wikimedia Commons, 2026-02-07, add_01: a dozen and more lines, a slack line, tape and ties). No code build:
## the mesh is made in Blender (tools/assets/wires_blender.py, the bake recipe tools/assets/bake_recipes/wire_bundle.py)
## and comes in through the intake as the kind's baked model. Only code places it (tools/bake/areas/wire_mass.ts
## layMass): its ends TOP over its floor, sheared along its chord pole to pole or pole to wall with the sag kept
## vertical, as kit_cables (game/world/systems/dressing.gd record_xf). The street hangs it only behind --wire-mass=on.
extends RefCounted

const SOURCE := "blender_model"
const BAY_M := 8.0
const TOP := 1.55
const LOD_M := [40.0, 120.0, 260.0]
## Thin lines overhead: no sun shadow at any level (as kit_cables)
const SHADOW := [false, false, false]
const OPTS := {"plastic_moulded": {}}
const COLLISION := {}
const PIVOT := "fitted to its data (no free pivot)"
