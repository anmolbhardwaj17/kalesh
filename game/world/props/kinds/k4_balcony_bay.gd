## One upper storey balcony bay of the K4 family (P2-968, K4 kit piece 4, the balcony swap on the k4_window_bay frame;
## the board harness/design/families/K4.md, photos k4_kit_03, k4_kit_11): the window bay's wall and window, a panelled
## timber door, an RCC balcony slab with a painted steel railing 1.0 m high, the slab of the floor above run out as its
## roof (no laundry: clothes are placed dressing, never the same on every balcony). No code build: the mesh is made in Blender
## (tools/assets/blender_models/k4_balcony_bay.py, the bake recipe tools/assets/bake_recipes/k4_balcony_bay.py) and comes
## in through the intake as the kind's baked model. This script only says how the game draws it. It hangs on a kit bay
## (PIVOT); upper floors only, so no collision (the building shell carries it). Not placed yet: the K4 kit lays it once
## its pieces are approved.
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_masonry": {}, "kit_structure": {}, "kit_satin": {}, "kit_paint": {}, "kit_glass": {}, "metal_painted": {}}
const COLLISION := {}
const PIVOT := "bay foot centre, on the wall face"
## (P2-968) No two bays of a block alike, from one mesh (prop_baked.gdshader, prop_library.gd _vary): per instance its
## wear state shifts a step either way (every slot, so a bay wears as one), the plaster and the chhajja take one of the
## block's repaint tints, the curtains (the glass slot's light tone, CURTAIN in the model) one of seven faded cottons,
## and three bays in ten have a leaf swung in on the dark room (OPEN, in the model's space: x and height on the face,
## behind the bars).
const OPEN := {"rect": [0.729, 1.137, 1.013, 2.087], "z": -0.085, "share": 0.3}
const VARY := {
	"kit_masonry": {"wear": true, "tint": 1.0},
	"kit_structure": {"wear": true, "tint": 1.0},
	"kit_satin": {"wear": true, "open": OPEN},
	"kit_paint": {"wear": true},
	"kit_glass": {"wear": true, "curtain": "#b3a78f", "open": OPEN},
	"metal_painted": {"wear": true},
}
