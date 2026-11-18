## Iron railing on a painted plinth wall (P2-155, plan PD-01 no. 14; Street View 02 and 06 of Netaji Subhash Marg,
## 2025-10: the red railing of the temple front and the fort walk): a parametric kind laid along a plot edge bay by
## bay (`BAY_M` along +X, centred on the origin). One bay: a plinth wall 0.45 m high and 0.3 m thick with a coping, a square
## post (60 mm) at its start with a cap, and the railing 1.2 m over the coping: 18 mm square bars every 12 cm between a
## bottom and a top rail, a flat bar cap. Red oxide paint over the iron, chipped, rust running at the feet and the
## joints; the plinth painted maroon and dirty at the foot (library painted metal and masonry). Far levels draw the
## bars with the plot fence shader's iron bars on one quad.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_parametric"
const BAY_M := 2.4
const LOD_M := [25.0, 70.0, 160.0]
const SHADOW := [true, true, false]
const OPTS := {"metal_painted": {"wear": 0.9, "contact": 1}, "kit_masonry": {"wear": 0.6, "contact": 1}, "plot_fence": {"kind": 0}}
const COLLISION := {"shape": "box", "size": [2.4, 1.65, 0.3], "centre": [0.0, 0.825, 0.0]}
const IRON := Color("#8e3326")
const PLINTH := Color("#8a3f33")
const WALL_H := 0.45
const TOP := 1.6


static func build(lod: int) -> PM:
	var m := PM.new()
	# a bay is authored with its middle on the origin (the intake's pivot rule); its post stands at -BAY_M / 2
	m.push(Transform3D(Basis.IDENTITY, Vector3(-BAY_M * 0.5, 0.0, 0.0)))
	var e := 0.012 if lod == 0 else 0.0
	m.use("kit_masonry", PLINTH)
	# (the bays' ends chamfer too: a 1 cm groove where two bays meet reads as the plinth's own joint)
	m.box(Vector3(0.0, 0.0, -0.15), Vector3(BAY_M, WALL_H - 0.04, 0.15), e * 0.8)
	m.box(Vector3(0.0, WALL_H - 0.04, -0.17), Vector3(BAY_M, WALL_H, 0.17), e)
	m.use("metal_painted", IRON)
	if lod < 2:
		m.box(Vector3(-0.03, WALL_H, -0.03), Vector3(0.03, TOP + 0.05, 0.03), e * 0.4)
	if lod == 0:
		m.cbox(Vector3(0.0, TOP + 0.07, 0.0), Vector3(0.08, 0.04, 0.08), 0.008)
	if lod == 0:
		for y: float in [WALL_H + 0.1, TOP - 0.04]:
			m.box(Vector3(0.03, y, -0.01), Vector3(BAY_M - 0.03, y + 0.04, 0.01), 0.0)
		m.box(Vector3(0.03, TOP, -0.02), Vector3(BAY_M - 0.03, TOP + 0.012, 0.02), 0.003)
		var x := 0.12
		while x < BAY_M - 0.06:
			m.box(Vector3(x - 0.009, WALL_H, -0.009), Vector3(x + 0.009, TOP, 0.009), 0.0, false, false)
			x += 0.12
	else:
		if lod == 1:
			m.box(Vector3(0.03, TOP - 0.04, -0.015), Vector3(BAY_M - 0.03, TOP + 0.012, 0.015), 0.0)
		m.use("plot_fence", IRON)
		var a := m.vert(Vector3(0.03, WALL_H, 0.0), Vector3.FORWARD, Vector2(0.03, 0.0))
		var b := m.vert(Vector3(BAY_M - 0.03, WALL_H, 0.0), Vector3.FORWARD, Vector2(BAY_M - 0.03, 0.0))
		var c := m.vert(Vector3(BAY_M - 0.03, TOP - 0.04, 0.0), Vector3.FORWARD, Vector2(BAY_M - 0.03, 1.0))
		var d := m.vert(Vector3(0.03, TOP - 0.04, 0.0), Vector3.FORWARD, Vector2(0.03, 1.0))
		m.tri_i(a, b, c)
		m.tri_i(a, c, d)
	m.pop()
	return m
