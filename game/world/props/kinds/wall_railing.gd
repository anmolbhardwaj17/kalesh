## Iron railing on a painted plinth wall (P2-155, plan PD-01 no. 14; Street View 02 and 06 of Netaji Subhash Marg,
## 2025-10: the railing of the temple front and the fort walk): a parametric kind laid along a plot edge bay by bay
## (`BAY_M` along +X, centred on the origin). One bay: a plastered plinth wall 0.45 m high and 0.3 m thick on a
## projecting skirting, under a coping that overhangs it with a drip; a 75 mm square post at the bay's start on a
## bolted flange plate, with a pyramid cap; flat iron bars (25 by 10 mm) every 12 cm from the bottom rail through the
## top rail, ending in blunt points 4 cm over it. Red oxide paint gone dark and rusting through at the joints, the
## flange and the bar feet, runs down the bars; the plinth painted maroon, dusty and splashed from the road, stained
## under the coping (library painted metal and masonry, with their age). Far levels draw the bars with the plot fence
## shader's iron bars on one quad.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_parametric"
const BAY_M := 2.4
const LOD_M := [25.0, 70.0, 160.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_painted": {"wear": 0.95, "contact": 1, "tone2": Color("#4a2c1e"), "age": [5.0, 0.0, 0.85, 0.75]},
	"kit_masonry": {"wear": 0.75, "contact": 1, "age": [3.0, 0.38, 0.7, 0.75]},
	"plot_fence": {"kind": 0},
	# (P2-867) the Blender kerb guard rail's brushed SS 304 (tools/assets/railings_blender.py; the bake reads this tone,
	# blender_wear.mjs materialTones): the Mathura Road photo of 2014, a mid grey dull steel that reads as a dark line on the
	# paving at 10 m (reader rounds 1 and 2, 2026-12-11: #9a9c98 read pale near white, #747672 still pale cream in shade). The code model has no such slot.
	"metal_galvanised": {"tone": Color("#5a5c58")},
}
const COLLISION := {"shape": "box", "size": [2.4, 1.65, 0.36], "centre": [0.0, 0.825, 0.0]}
const IRON := Color("#4a2620")
const PLINTH := Color("#7f3a30")
const WALL_H := 0.45
const RAIL_LO := 0.56
const RAIL_HI := 1.5
const TOP := 1.6


static func build(lod: int) -> PM:
	var m := PM.new()
	# a bay is authored with its middle on the origin (the intake's pivot rule); its post stands at -BAY_M / 2
	m.push(Transform3D(Basis.IDENTITY, Vector3(-BAY_M * 0.5, 0.0, 0.0)))
	var e := 0.012 if lod == 0 else 0.0
	m.use("kit_masonry", PLINTH)
	# (the bays' ends chamfer too: a 1 cm groove where two bays meet reads as the plinth's own joint)
	if lod < 2:
		m.box(Vector3(0.0, 0.0, -0.165), Vector3(BAY_M, 0.12, 0.165), e)
		m.box(Vector3(0.0, 0.12, -0.15), Vector3(BAY_M, WALL_H - 0.06, 0.15), e * 0.8)
		m.box(Vector3(0.0, WALL_H - 0.06, -0.18), Vector3(BAY_M, WALL_H, 0.18), e)
	else:
		m.box(Vector3(0.0, 0.0, -0.17), Vector3(BAY_M, WALL_H, 0.17))
	m.use("metal_painted", IRON)
	if lod < 2:
		m.box(Vector3(-0.0375, WALL_H, -0.0375), Vector3(0.0375, TOP + 0.04, 0.0375), e * 0.4)
	if lod == 0:
		# the flange plate and the pyramid cap
		m.box(Vector3(-0.075, WALL_H, -0.075), Vector3(0.075, WALL_H + 0.01, 0.075), 0.003)
		m.face_out([Vector3(-0.045, TOP + 0.04, -0.045), Vector3(0.045, TOP + 0.04, -0.045), Vector3(0.0, TOP + 0.09, 0.0)], Vector3(0, TOP, 0))
		m.face_out([Vector3(0.045, TOP + 0.04, -0.045), Vector3(0.045, TOP + 0.04, 0.045), Vector3(0.0, TOP + 0.09, 0.0)], Vector3(0, TOP, 0))
		m.face_out([Vector3(0.045, TOP + 0.04, 0.045), Vector3(-0.045, TOP + 0.04, 0.045), Vector3(0.0, TOP + 0.09, 0.0)], Vector3(0, TOP, 0))
		m.face_out([Vector3(-0.045, TOP + 0.04, 0.045), Vector3(-0.045, TOP + 0.04, -0.045), Vector3(0.0, TOP + 0.09, 0.0)], Vector3(0, TOP, 0))
		m.box(Vector3(-0.045, TOP + 0.03, -0.045), Vector3(0.045, TOP + 0.04, 0.045), 0.0, true)
		# the rails: flat bars 40 by 12 mm, the bars through them
		for y: float in [RAIL_LO, RAIL_HI]:
			m.box(Vector3(0.0375, y, -0.012), Vector3(BAY_M - 0.0375, y + 0.04, 0.012), 0.003)
		var x := 0.12
		while x < BAY_M - 0.06:
			m.box(Vector3(x - 0.0125, WALL_H, -0.005), Vector3(x + 0.0125, TOP, 0.005), 0.0, false, false)
			# a blunt point: two slopes meeting 4 cm over the top of the bar
			m.face_out([Vector3(x - 0.0125, TOP, -0.005), Vector3(x + 0.0125, TOP, -0.005), Vector3(x + 0.0, TOP + 0.04, -0.003), Vector3(x - 0.0, TOP + 0.04, -0.003)], Vector3(x, TOP, 0.0))
			m.face_out([Vector3(x - 0.0125, TOP, 0.005), Vector3(x + 0.0125, TOP, 0.005), Vector3(x + 0.0, TOP + 0.04, 0.003), Vector3(x - 0.0, TOP + 0.04, 0.003)], Vector3(x, TOP, 0.0))
			m.face_out([Vector3(x - 0.0125, TOP, -0.005), Vector3(x - 0.0125, TOP, 0.005), Vector3(x, TOP + 0.04, 0.003), Vector3(x, TOP + 0.04, -0.003)], Vector3(x, TOP, 0.0))
			m.face_out([Vector3(x + 0.0125, TOP, -0.005), Vector3(x + 0.0125, TOP, 0.005), Vector3(x, TOP + 0.04, 0.003), Vector3(x, TOP + 0.04, -0.003)], Vector3(x, TOP, 0.0))
			x += 0.12
	else:
		if lod == 1:
			m.box(Vector3(0.0375, RAIL_HI, -0.012), Vector3(BAY_M - 0.0375, RAIL_HI + 0.04, 0.012), 0.0)
		m.use("plot_fence", IRON)
		var a := m.vert(Vector3(0.04, WALL_H, 0.0), Vector3.FORWARD, Vector2(0.04, 0.0))
		var b := m.vert(Vector3(BAY_M - 0.04, WALL_H, 0.0), Vector3.FORWARD, Vector2(BAY_M - 0.04, 0.0))
		var c := m.vert(Vector3(BAY_M - 0.04, TOP, 0.0), Vector3.FORWARD, Vector2(BAY_M - 0.04, 1.0))
		var d := m.vert(Vector3(0.04, TOP, 0.0), Vector3.FORWARD, Vector2(0.04, 1.0))
		m.tri_i(a, b, c)
		m.tri_i(a, c, d)
	m.pop()
	return m
