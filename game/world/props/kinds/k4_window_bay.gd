## One upper storey window bay of the K4 family, the government flats and quarters (P2-968, K4 kit piece 1; the board
## harness/design/families/K4.md, photos k4_kit_02, k4_kit_01, k4_kit_07): a 3 m bay of a 3.2 m storey in the module
## frame of the area kits, faded cream cement plaster, a small timber window of two glazed shutters behind seven steel
## bars, a cement sill, a chhajja wider than the window and a barred ventilator beside it. No code build: the mesh is
## made in Blender (tools/assets/blender_models/k4_window_bay.py, the bake recipe tools/assets/bake_recipes/k4_window_bay.py)
## and comes in through the intake as the kind's baked model. This script only says how the game draws it. It hangs on
## a kit bay (PIVOT); upper floors only, so no collision (the building shell carries it). Not placed yet: the K4 kit
## lays it once its pieces are approved.
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_masonry": {}, "kit_structure": {}, "kit_satin": {}, "kit_paint": {}, "kit_glass": {}}
const COLLISION := {}
const PIVOT := "bay foot centre, on the wall face"
## (P2-968) No two bays of a block alike, from one mesh (prop_baked.gdshader, prop_library.gd _vary, vary_custom: one
## code per instance by its place): its wear state a step either way (every slot, so a bay wears as one; it fades to
## the base state at the bay's ends), the block's one tint (per mass, never per bay), one of three grime levels, half
## the bays with a freshly painted patch with a soft uneven edge (PATCH: the flat's lower wall up to arm's reach, or
## round its opening), the joinery's paint (brown, green, grey blue or cream), the curtains (the glass slot's light
## tone, CURTAIN in the model) in one of seven faded cottons, three in ten with a leaf swung in on the dark room (OPEN),
## and half with a household add-on, a desert cooler or a split AC's box (ADDONS, the model's ADDONS boxes in Godot's
## space: min x, y, z, max x, y, z; the model space is x, height, -depth; blender_model.test.mjs checks them).
const OPEN := {"rect": [-0.437, -0.005, 1.013, 2.087], "z": -0.085}
const ADDONS := [[-0.40, 0.975, -0.90, 0.40, 1.76, -0.2005], [0.60, 0.90, -0.64, 1.44, 1.56, -0.2005]]
const PATCH := [[-1.3, 1.3, 0.15, 1.75], [-0.95, 0.95, 0.55, 2.2]]
const VARY := {
	"all": {"addons": ADDONS},
	"kit_masonry": {"wear": true, "tint": 1.0, "grime": 1.0, "patch": PATCH},
	"kit_structure": {"wear": true, "tint": 1.0, "grime": 1.0},
	"kit_satin": {"wear": true, "open": OPEN, "paint": "#7a5b42"},
	"kit_paint": {"wear": true},
	"kit_glass": {"wear": true, "curtain": "#b3a78f", "open": OPEN},
}
