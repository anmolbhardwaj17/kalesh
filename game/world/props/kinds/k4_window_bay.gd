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
## (P2-968) No two bays of a block alike, from one mesh (prop_baked.gdshader, prop_library.gd _vary): per instance its
## wear state shifts a step either way (every slot, so a bay wears as one), the plaster and the chhajja take one of the
## block's repaint tints, the curtains (the glass slot's light tone, CURTAIN in the model) one of seven faded cottons,
## and three bays in ten have a leaf swung in on the dark room (OPEN, in the model's space: x and height on the face,
## behind the bars).
const OPEN := {"rect": [-0.437, -0.005, 1.013, 2.087], "z": -0.085, "share": 0.3}
const VARY := {
	"kit_masonry": {"wear": true, "tint": 1.0},
	"kit_structure": {"wear": true, "tint": 1.0},
	"kit_satin": {"wear": true, "open": OPEN},
	"kit_paint": {"wear": true},
	"kit_glass": {"wear": true, "curtain": "#b3a78f", "open": OPEN},
}
