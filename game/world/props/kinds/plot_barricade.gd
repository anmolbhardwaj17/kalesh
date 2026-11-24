## Delhi Police steel barricade (P2-155, plan PD-01 no. 11; owner photo 05, 2026-11-14, and the Commons barricade
## photos of 2017 and 2020): a frame of 40 mm square tube 2.0 m long and 1.1 m tall on two flat feet, a top, middle
## and bottom rail, upright bars below the middle rail, and a steel sheet between the middle and top rails printed both
## sides (prop_faces.mjs: yellow with black hazard stripes at the ends, "दिल्ली पुलिस" and "DELHI POLICE"). Yellow paint
## chipped to the primer, rust at the welds and the feet (library painted metal; the sheet is the library print).
## One bar is knocked a little out of line: these are dragged across roads every day.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PF := preload("res://world/props/prop_finish.gd")
const SOURCE := "code_model"
const LOD_M := [25.0, 70.0, 160.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_painted": {"wear": 0.85, "contact": 1, "age": [5.0, 0.3, 0.6, 0.75]},
	"print_sign": {"wear": 0.7, "fade": 0.45, "tone2": Color("#6b5a48")},
}
const COLLISION := {"shape": "box", "size": [2.0, 1.1, 0.7], "centre": [0.0, 0.55, 0.0]}
## The printed sheet's picture (tools/assets/prop_faces.mjs writes it; the exporter puts it in the model).
const IMAGES := {"print_sign": "plot_barricade_panel.png"}
const YELLOW := Color("#d6a427")
const L := 0.98
const T := 0.02


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("metal_painted", YELLOW)
	var e := 0.004 if lod == 0 else 0.0
	for sx in [-1.0, 1.0]:
		m.box(Vector3(sx * L - T, 0.03, -T), Vector3(sx * L + T, 1.1, T), e)
		# the foot: a flat bar across, a pad at each end
		m.box(Vector3(sx * L - 0.03, 0.0, -0.35), Vector3(sx * L + 0.03, 0.03, 0.35), e)
	for y: float in [0.16, 0.58, 1.06]:
		m.box(Vector3(-L + T, y, -T * 0.8), Vector3(L - T, y + 0.04, T * 0.8), e)
	if lod < 2:
		var n := 12
		for k in n:
			var x := -L + 0.08 + k * (2.0 * L - 0.16) / (n - 1)
			if k == 7:
				# the knocked bar, bent out of line at its middle
				m.tube(PackedVector3Array([Vector3(x, 0.2, 0.0), Vector3(x + 0.03, 0.38, -0.012), Vector3(x, 0.58, 0.0)]), 0.014, 4, false)
			else:
				m.box(Vector3(x - 0.0125, 0.2, -0.0125), Vector3(x + 0.0125, 0.58, 0.0125), 0.0)
	# the printed sheet: both faces carry the print (each reads the right way round), its edges paint
	var y0 := 0.62
	var y1 := 1.06
	var x0 := -L + T
	var x1 := L - T
	m.box(Vector3(x0, y0, -0.0015), Vector3(x1, y1, 0.0015), 0.0)
	m.use("print_sign")
	# (seen from -Z the reader's right is -X, from +Z it is +X; P2-301: the print one layer step, 4 mm, off the sheet's
	# faces, WORLD_LOGIC.md "Coplanar layers": at 1 mm it flickered at every level, 241 px in the Lahori Gate view)
	var zp := 0.0015 + PF.LIFT
	m.picture(Vector3(x1, y0, -zp), Vector3(x0, y0, -zp), Vector3(x0, y1, -zp), Vector3(x1, y1, -zp), Vector3.FORWARD)
	m.picture(Vector3(x0, y0, zp), Vector3(x1, y0, zp), Vector3(x1, y1, zp), Vector3(x0, y1, zp), Vector3.BACK)
	return m
