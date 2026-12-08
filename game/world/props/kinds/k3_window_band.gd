## One upper storey office window bay of the K3 family, the office slab (P2-967, K3 kit piece 1; the board
## harness/design/families/K3.md, photos k3_kit_01, k3_kit_08, k3_kit_03, k3_kit_06): a 3.6 m bay of a 3.6 m storey in
## the module frame of the area kits: the floor band at its head (a faded blue fascia over a cement top), shallow RCC piers
## every 1.2 m, a ribbon of two aluminium windows between them, a split AC unit on brackets and a conduit (round 2). No code build: the mesh is made in Blender
## (tools/assets/blender_models/k3_window_band.py, the bake recipe tools/assets/bake_recipes/k3_window_band.py) and
## comes in through the intake as the kind's baked model. This script only says how the game draws it. It hangs on a kit
## bay (PIVOT); upper floors only, so no collision (the building shell carries it). Not placed yet: the K3 kit lays it
## once its pieces are approved.
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_masonry": {}, "kit_structure": {}, "kit_metal": {}, "kit_glass": {}, "metal_painted": {}, "plastic_moulded": {}}
const COLLISION := {}
const PIVOT := "bay foot centre, on the wall face"
