## The roof parapet of an old city shop-house front (P2-747 tracer, counts toward P2-750): one 3 m bay, 1 m high in the
## module frame (placed on a kit roof_parapet bay by game/world/kits/tracer_front.gd), red-painted plaster carried back
## over the roof edge, the trim sheet's cement coping on top and a moulded band at the roof line under it.
## Wear recipe (old city, heavy): the coping's soot drip and the plaster's fade; rain streaks from the coping are the
## tracer's decals.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const T := preload("res://world/props/facade_trim.gd")
const SOURCE := "code_model"
## (P2-776) How it stands: it hangs on a kit bay, its pivot the bay's foot centre on the wall face (prop_kinds.gd
## WALL_BAY_PIVOT, the intake's rule tools/assets/intake_lib.mjs WALL_BAY_PIVOT; asset_library.json spec.pivot), not on
## the ground.
const PIVOT := "bay foot centre, on the wall face"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, false]
const TRIM_SHEET := {"sheet": "old_city", "slots": ["trim_old_city"]}
const OPTS := {
	"trim_old_city": {"wear": 0.65, "contact": 4},
	"plaster_painted": {"wear": 0.8, "contact": 4, "use_color": 1},
}
const COLLISION := {"shape": "box", "size": [3.0, 1.0, 0.45], "centre": [0.0, 0.5, 0.02]}
const HW := 1.5
const FC := -0.2
const RED := Color("#d27459")


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("plaster_painted", RED)
	# the parapet wall, carried 25 cm back over the roof edge so no gap shows from above the street
	m.box(Vector3(-HW, 0.0, FC), Vector3(HW, 0.86, 0.25), 0.012 if lod < 2 else 0.0, false, lod == 2)
	if lod == 2:
		return m
	m.use("trim_old_city")
	T.strip(m, "parapet_coping", -HW - 0.02, HW + 0.02, 0.86, 0.0, 0.16, -0.26, 0.31)
	T.strip(m, "string_course", -HW, HW, -0.24, 0.0, 0.18, -0.26, FC)
	if lod == 0:
		T.strip(m, "string_course", -HW, HW, -0.06, 0.0, 0.06, -0.22, FC)
	return m
