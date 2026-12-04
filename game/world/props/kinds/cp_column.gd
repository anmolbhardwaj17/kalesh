## Connaught Place Tuscan column (P2-836, CP kit 1; harness/design/areas/cp_kit_sheet.md piece 1, photos cp_kit_27,
## cp_kit_04, cp_kit_28, cp_kit_29): whitewashed lime plaster over brick, a 1.1 m plinth, a torus base, a 0.70 m shaft
## tapering to 0.85 of that, astragal, echinus and a 0.9 m abacus, 4.30 m from the plinth foot to the abacus top. No
## code build: the mesh is made in Blender (tools/assets/blender_models/cp_column.py, the bake recipe
## tools/assets/bake_recipes/cp_column.py) and comes in through the intake as the kind's baked model. This script only
## says how the game draws it. Placed by the CP kit (game/world/kits/kits.json `cp`), never on the street prop list.
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [30.0, 90.0, 260.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_limewash": {}}
const COLLISION := {"shape": "convex"}
