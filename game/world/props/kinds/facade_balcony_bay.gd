## A first floor balcony bay of an old city shop-house front (P2-747 tracer, counts toward P2-750): one 3 m bay of a
## 3.2 m storey in the module frame (placed on the middle first floor bay by game/world/kits/tracer_front.gd). A cast
## balcony slab on two brackets with a square-bar iron railing (Delhi house railings, Anmol 2026-11-13), a plank door
## pair behind it under a sandstone lintel, and a window AC unit on two angle brackets beside the door (owner photo 03:
## AC units on every market front). Red-painted plaster 17 cm proud of the shell.
## Wear recipe (old city, heavy): rust at the rail feet and the AC brackets (the library metal's wear), the slab's damp
## underside; the AC's drip stain and the rust runs under the rail are the tracer's decals.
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
	"wood_plank": {"wear": 0.7, "piece": [2.1, 0.14], "tone": Color("#5d4a36"), "tone2": Color("#3f5a52")},
	"concrete_cast": {"wear": 0.7, "contact": 3},
	"metal_painted_dark": {"wear": 0.75},
	"plastic_moulded": {"wear": 0.6},
}
const COLLISION := {"shape": "box", "size": [3.0, 3.2, 1.0], "centre": [0.0, 1.6, -0.5]}
const HW := 1.5
const H := 3.2
const BK := -0.03
const FC := -0.2
const DX := 0.55
const DY1 := 2.3
## the slab: its front edge and half width
const SZ := -1.0
const SW := 1.25
const RED := Color("#d27459")


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("plaster_painted", RED)
	if lod == 2:
		m.box(Vector3(-HW, 0.0, FC), Vector3(HW, H, BK), 0.0)
		m.use("concrete_cast")
		m.box(Vector3(-SW, -0.02, SZ), Vector3(SW, 0.12, FC), 0.0, true, true)
		return m
	T.wall_round(m, HW, H, -DX, DX, 0.12, DY1, FC, BK, 0.012)
	# the door pair, planks, set back in the reveal
	m.use("wood_plank", Color("#5d4a36"))
	m.box(Vector3(-DX, 0.12, -0.08), Vector3(-0.005, DY1, -0.055), 0.004)
	m.box(Vector3(0.005, 0.12, -0.08), Vector3(DX, DY1, -0.055), 0.004)
	m.use("trim_old_city")
	T.strip(m, "lintel", -0.7, 0.7, DY1, 0.0, 0.24, -0.245, FC)
	# the slab and its two brackets
	m.use("concrete_cast", Color("#9a948a"))
	m.box(Vector3(-SW, -0.02, SZ), Vector3(SW, 0.12, FC), 0.015, true, true)
	if lod == 0:
		for x: float in [-1.0, 1.0]:
			m.box(Vector3(x - 0.08, -0.4, -0.62), Vector3(x + 0.08, 0.0, FC + 0.01), 0.01, true, false)
		# the window AC on its angle brackets, on the wall right of the door (viewer's right is -X)
		m.use("plastic_moulded", Color("#d8d2c4"))
		m.box(Vector3(-1.42, 1.45, -0.56), Vector3(-0.66, 1.98, FC + 0.01), 0.02, true, true)
		m.use("metal_painted_dark", Color("#3a3632"))
		m.box(Vector3(-1.34, 1.56, -0.57), Vector3(-0.74, 1.9, -0.555), 0.0)
		for x: float in [-1.32, -0.76]:
			m.box(Vector3(x - 0.015, 1.41, -0.58), Vector3(x + 0.015, 1.46, FC + 0.01), 0.0, true, true)
	# the railing: square bars between a flat top rail and a bottom rail, along the front and both sides
	m.use("metal_painted_dark", Color("#24221f"))
	var top := 1.08
	var z := SZ + 0.04
	m.box(Vector3(-SW + 0.01, top - 0.04, z - 0.025), Vector3(SW - 0.01, top, z + 0.025), 0.004, true, true)
	for sx: float in [-SW + 0.045, SW - 0.045]:
		m.box(Vector3(sx - 0.025, top - 0.035, z), Vector3(sx + 0.025, top - 0.005, FC - 0.01), 0.004, true, true)
	if lod == 1:
		m.box(Vector3(-SW + 0.02, 0.12, z - 0.006), Vector3(SW - 0.02, top - 0.04, z + 0.006), 0.0)
		return m
	m.box(Vector3(-SW + 0.01, 0.2, z - 0.015), Vector3(SW - 0.01, 0.23, z + 0.015), 0.0, true, true)
	var n := 19
	for i in n:
		var x := lerpf(-SW + 0.06, SW - 0.06, float(i) / float(n - 1))
		m.box(Vector3(x - 0.008, 0.12, z - 0.008), Vector3(x + 0.008, top - 0.04, z + 0.008), 0.0, false, false)
	for sx: float in [-SW + 0.045, SW - 0.045]:
		for k in 6:
			var zz := lerpf(z + 0.12, FC - 0.06, float(k) / 5.0)
			m.box(Vector3(sx - 0.008, 0.12, zz - 0.008), Vector3(sx + 0.008, top - 0.04, zz + 0.008), 0.0, false, false)
	return m
