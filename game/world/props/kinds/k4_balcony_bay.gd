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
## (P2-968) No two bays of a block alike, from one mesh (prop_baked.gdshader, prop_library.gd _vary, vary_custom: one
## code per instance by its place): its wear state a step either way (every slot, so a bay wears as one; it fades to
## the base state at the bay's ends), the block's one tint (per mass, never per bay), one of three grime levels, half
## the bays with a freshly painted patch with a soft uneven edge (PATCH: the flat's lower wall up to arm's reach, or
## round its opening), the joinery's paint (brown, green, grey blue or cream), the curtains (the glass slot's light
## tone, CURTAIN in the model) in one of seven faded cottons, three in ten with a leaf swung in on the dark room (OPEN),
## and half with a household add-on, a desert cooler or a split AC's box, and half with an item, potted plants or a chik
## blind (ADDONS: the add-on pick's two, then the item pick's two; the model's ADDONS and ITEMS boxes in Godot's
## space: min x, y, z, max x, y, z; the model space is x, height, -depth; blender_model.test.mjs checks them).
const OPEN := {"rect": [0.729, 1.137, 1.013, 2.087], "z": -0.085}
const ADDONS := [[0.36, 0.1205, -1.0, 1.10, 1.25, -0.40], [-1.14, 2.30, -0.64, -0.26, 2.90, -0.2005], [-1.30, 0.50, -1.2245, -0.18, 1.15, -0.90], [-1.40, 1.90, -1.22, 1.40, 3.019, -1.08]]
const PATCH := [[-1.3, 1.3, 0.25, 1.75], [-1.3, -0.05, 0.25, 2.9]]
const VARY := {
	"all": {"addons": ADDONS},
	"kit_masonry": {"wear": true, "tint": 1.0, "grime": 1.0, "patch": PATCH},
	"kit_structure": {"wear": true, "tint": 1.0, "grime": 1.0},
	"kit_satin": {"wear": true, "open": OPEN, "paint": "#7a5b42"},
	"kit_paint": {"wear": true},
	"kit_glass": {"wear": true, "curtain": "#b3a78f", "open": OPEN},
	"metal_painted": {"wear": true},
}
