## Connaught Place colonnade lamp (P2-1011; harness/design/areas/cp_kit_sheet.md, photos cp_kit_25 and cp_kit_27,
## 2021-03-09): the well glass fitting under the colonnade walk's ceiling: a cast canopy, a short stem, a grey flared
## housing with a guard ring and a clear prismatic glass dome, 0.32 m deep and 0.34 m across. No code build: the mesh
## is made in Blender (tools/assets/blender_models/cp_colonnade_lamp.py, the bake recipe
## tools/assets/bake_recipes/cp_colonnade_lamp.py) and comes in through the intake as the kind's baked model. This
## script only says how the game draws it and where its light is. It hangs under a ceiling (PIVOT): the origin on the
## ceiling face, the body below. Not placed yet: the CP kit hangs it under cp_colonnade_bay (MOUNT_Y over the walk) once
## the owner's yes on the CP side by side lets the trial street change (P2-857).
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [25.0, 70.0, 160.0]
const SHADOW := [true, false, false]
# (P2-1034) the bake's tone is white: the Blender model's own paint is the fitting's silver (cp_colonnade_lamp.py GREY,
# cp_kit_25); the library grey's tone (#5d6166) multiplied over it baked a dark grey fitting the reader blocked at 3 m
const OPTS := {"metal_painted_grey": {"tone": Color("#ffffff")},
	# the dome: clear prismatic glass, pale by day (the lens shader's body colour), warm white at night
	"emit_lamp_head": {"body": Color("#c3c4be")}}
const COLLISION := {"shape": "convex"}
const PIVOT := "mount centre, under the ceiling"
## The ceiling it hangs from: the colonnade walk's ceiling slab, 4.95 m over the walk (cp_colonnade_bay.py CEIL_Z).
const MOUNT_Y := 4.95
## Where the lamp is (the dome's centre, under the pivot): the night light of a scene, and its energy and reach. A
## fitting about every 4.6 m down a 3.5 m deep walk: a soft pool under each, the walk lit end to end (cp_kit_01 at night).
const LIGHTS := [Vector3(0.0, -0.25, 0.0)]
const LIGHT := {"energy": 1.4, "range": 6.0, "color": Color(1.0, 0.92, 0.82)}
