## An upper floor window bay of an old city shop-house front (P2-747 tracer, counts toward P2-749): one 3 m bay of a
## 3.2 m storey in the module frame of the area kits (placed on a kit up_window bay by game/world/kits/tracer_front.gd,
## so the bay's own transform scales it). Red-painted plaster (owner photo 03, the Old Lajpat Rai Market fronts: red
## distemper over cement plaster) 17 cm proud of the shell; a pair of painted plank shutters set back in a deep reveal
## behind an iron grille; the sandstone sill and lintel and the moulded frame of the old city trim sheet (P2-746); the
## concrete chhajja over it with its drip; a string course at the floor line.
## Wear recipe (old city, heavy): the trim sheet's soot under the sill and chhajja, the library plaster's patchy fade and
## contact damp at the foot; the decals (leak under the sill, rain streaks from the chhajja ends) are layers of the
## tracer (tracer_decals.gd).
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
	"trim_old_city": {"wear": 0.6, "contact": 4},
	"plaster_painted": {"wear": 0.75, "contact": 4, "use_color": 1},
	"wood_plank": {"wear": 0.7, "piece": [1.1, 0.12], "tone": Color("#3f5a52"), "tone2": Color("#5d4a36")},
	"concrete_cast": {"wear": 0.7, "contact": 3},
	"metal_painted_dark": {"wear": 0.6},
}
const COLLISION := {"shape": "box", "size": [3.0, 3.2, 0.2], "centre": [0.0, 1.6, -0.115]}
const HW := 1.5
const H := 3.2
## the wall's back (3 cm off the shell) and its face
const BK := -0.03
const FC := -0.2
## the opening
const OX := 0.6
const OY0 := 0.95
const OY1 := 2.25
const RED := Color("#d27459")


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("plaster_painted", RED)
	if lod == 2:
		m.box(Vector3(-HW, 0.0, FC), Vector3(HW, H, BK), 0.0)
		m.use("concrete_cast")
		m.box(Vector3(-0.95, 2.56, -0.78), Vector3(0.95, 2.66, FC), 0.0)
		return m
	T.wall_round(m, HW, H, -OX, OX, OY0, OY1, FC, BK, 0.012)
	# the shutters, two leaves of painted planks deep in the reveal, the left one a hand's width ajar (dark behind)
	m.use("wood_plank", Color("#3f5a52"))
	m.box(Vector3(-OX, OY0, -0.075), Vector3(-0.02, OY1, -0.05), 0.004)
	m.box(Vector3(0.06, OY0, -0.11), Vector3(OX, OY1, -0.085), 0.004)
	m.use("metal_painted_dark", Color("#1c1a18"))
	m.box(Vector3(-0.02, OY0, -0.045), Vector3(0.06, OY1, -0.04), 0.0)
	m.use("trim_old_city")
	T.strip(m, "sill", -0.78, 0.78, OY0 - 0.14, 0.0, 0.14, -0.3, FC)
	T.strip(m, "lintel", -0.78, 0.78, OY1, 0.0, 0.24, -0.25, FC)
	if lod == 0:
		T.strip(m, "string_course", -HW, HW, 0.0, 0.0, 0.18, -0.25, FC)
		T.strip(m, "window_frame", -OX - 0.1, OX + 0.1, OY1 - 0.1, 0.0, 0.1, -0.235, FC)
		T.jamb(m, "window_frame", -OX - 0.1, OY0, OY1 - 0.1, -0.235, FC)
		T.jamb(m, "window_frame", OX, OY0, OY1 - 0.1, -0.235, FC)
	# the chhajja: a cast slab over the window, its drip lip under the front edge
	m.use("concrete_cast", Color("#9a948a"))
	m.box(Vector3(-0.98, 2.58, -0.8), Vector3(0.98, 2.68, FC), 0.012, true, true)
	m.box(Vector3(-0.98, 2.53, -0.8), Vector3(0.98, 2.58, -0.76), 0.006, true, false)
	if lod == 0:
		# the iron grille in front of the shutters: flat bars in a frame, set into the reveal's sides
		m.use("metal_painted_dark", Color("#2a2826"))
		# (inside the reveal, ends let into the wall: no face shares a plane with the reveal or the frame)
		for x: float in [-0.45, -0.225, 0.0, 0.225, 0.45]:
			m.box(Vector3(x - 0.008, OY0 - 0.02, -0.188), Vector3(x + 0.008, OY1 + 0.02, -0.174), 0.0)
		for y: float in [OY0 + 0.4, OY1 - 0.45]:
			m.box(Vector3(-OX - 0.02, y - 0.012, -0.195), Vector3(OX + 0.02, y + 0.012, -0.18), 0.0)
	return m
