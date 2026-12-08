## One upper storey window bay of the K2 family, the mixed and commercial midrise (P2-966, K2 kit piece 1; the board
## harness/design/families/K2.md, photos k2_kit_04, k2_kit_01, k2_kit_10, k2_kit_08): a 3 m bay of a 3.2 m storey in
## the module frame of the area kits, cream cement plaster, a two sash aluminium slider behind a steel box grille, a
## cement sill, a thin RCC chhajja and the floor slab's edge band. No code build: the mesh is made in Blender
## (tools/assets/blender_models/k2_window_bay.py, the bake recipe tools/assets/bake_recipes/k2_window_bay.py) and comes
## in through the intake as the kind's baked model. This script only says how the game draws it. It hangs on a kit bay
## (PIVOT); upper floors only, so no collision (the building shell carries it). Not placed yet: the K2 kit lays it
## once its pieces are approved.
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_masonry": {}, "kit_structure": {}, "kit_metal": {}, "kit_glass": {}, "kit_paint": {}}
const COLLISION := {}
const PIVOT := "bay foot centre, on the wall face"
