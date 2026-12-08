## The rolling shutter of an old city shop bay, rolled up for the day (P2-862, BLENDER_TASKS.md C1; the board
## harness/design/families/K1.md, refs k1_shop_bay): the steel box over a 2.6 m shop opening (its foot 2.33 m, top
## 2.58 m over the shop floor), the guide channels down both jambs to the floor and the curtain's last laths with the
## bottom rail, two pull handles and the padlock hasps. No code build: the mesh is made in Blender
## (tools/assets/blender_models/facade_shutter_box.py, the bake recipe tools/assets/bake_recipes/facade_shutter_box.py)
## and comes in through the intake as the kind's baked model. This script only says how the game draws it. It hangs on
## a kit shop bay in the frame of kit_modules.gd _shop (PIVOT); no collision (the bay's piers carry it). Not placed
## yet: the old city kit lays it once the owner says yes on the CP side by side (P2-863).
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [25.0, 60.0, 150.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_paint": {}, "kit_metal": {}}
const COLLISION := {}
const PIVOT := "bay foot centre, on the wall face"
