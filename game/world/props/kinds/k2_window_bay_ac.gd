## The K2 window bay with a split AC's outdoor unit (P2-1047, the AC box variant of k2_window_bay on the same frame;
## photos k2_kit_10, k2_kit_04; the K2 board's air conditioner under a window on a bracket): the bay unchanged, plus a
## cream outdoor unit hung under the sill on two steel angle brackets, its insulated pipe pair and cable into the wall. No code build: the mesh is made in Blender
## (tools/assets/blender_models/k2_window_bay_ac.py, the bake recipe tools/assets/bake_recipes/k2_window_bay_ac.py) and
## comes in through the intake as the kind's baked model. It hangs on a kit bay (PIVOT); upper floors only, so no
## collision. Not placed yet: the K2 kit lays it on a share of its window bays, never on every one.
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_masonry": {}, "kit_structure": {}, "kit_metal": {}, "kit_glass": {}, "kit_paint": {}, "metal_painted": {}, "plastic_moulded": {}}
const COLLISION := {}
const PIVOT := "bay foot centre, on the wall face"
