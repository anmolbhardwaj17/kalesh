## One Connaught Place colonnade interval overhead (P2-836, CP kit 1; harness/design/areas/cp_kit_sheet.md piece 2):
## the beam on the column line (4.30 to 5.30 m), a cross beam to the shop face (underside 4.60 m), the walk ceiling
## (4.95 m) and the wall strip over the shop front, all whitewashed lime plaster, 2.3 m along the face and 3.5 m deep.
## It hangs on the shop face 4.10 m up (the wall bay pivot). No code build: made in Blender
## (tools/assets/blender_models/cp_colonnade_bay.py, bake recipe tools/assets/bake_recipes/cp_colonnade_bay.py) and
## taken in through the intake as the kind's baked model. Placed by the CP kit (game/world/kits/kits.json `cp`).
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [40.0, 110.0, 300.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_limewash": {}}
const COLLISION := {}
const PIVOT := "bay foot centre, on the wall face"
