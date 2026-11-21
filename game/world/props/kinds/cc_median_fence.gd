## Green mesh fence of the planted median garden (P2-155, plan PD-01 no. 5; owner photos 03 and 06, 2026-11-14 and
## 18): a parametric kind. The game lays it round a bed bay by bay (`BAY_M` along +X, centred on its origin, the next
## bay starting where this one ends, so the ring round a bed is a chain of bays: `RUN`); this script builds one bay: a
## thin green pipe post at its start (1.0 m, capped), the diamond mesh 0.9 m tall (the plot fence shader's welded
## mesh, cut out per pixel: real holes, light through), sagging 2 cm at mid bay and bellied out a little where the
## plants push it, with a tension wire along its top and foot. Green paint faded and chipped, rust at the post feet,
## dust and soil splashed up the mesh from the bed (the fence shader and the library's painted metal with its age).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_parametric"
const BAY_M := 1.5
const LOD_M := [20.0, 55.0, 120.0]
const SHADOW := [true, false, false]
const OPTS := {"metal_painted": {"wear": 0.95, "contact": 1, "tone2": Color("#5a3a26"), "age": [5.0, 0.22, 0.6, 0.75]}, "plot_fence": {"kind": 3, "panel_h": 0.9}}
## How the test street and the city lay it: round a planted bed (a stadium `size` metres over its sandstone kerb, the
## fence `inset` metres inside the kerb's outer edge), the bed planted with `plant` at `per_m2`.
const RUN := {"shape": "stadium", "size": [4.4, 2.2], "inset": 0.3, "kerb": [0.24, 0.18], "plant": "veg_median_shrub", "per_m2": 2.4}
const COLLISION := {"shape": "box", "size": [1.5, 1.0, 0.06], "centre": [0.0, 0.5, 0.0]}
## The mesh is open (the fence shader cuts real holes): the box stops a walker, but the eye sees through it, so a sight
## line (the people counting rule) leaves this kind's collider out (dressing.gd sight_skip_rids; P2-160: on the Chowk's
## raised beds its top stands 1.6 m over the paving, at head height across the median).
const SEE_THROUGH := true
const GREEN := Color("#2f6b3c")
const PANEL_H := 0.9


static func build(lod: int) -> PM:
	var m := PM.new()
	# a bay is authored with its middle on the origin (the intake's pivot rule); its post stands at -BAY_M / 2
	m.push(Transform3D(Basis.IDENTITY, Vector3(-BAY_M * 0.5, 0.0, 0.0)))
	m.use("metal_painted", GREEN)
	# the post: a round pipe on its start, 1.0 m, capped
	m.lathe(PackedVector2Array([Vector2(0.024, 0.0), Vector2(0.021, 0.03), Vector2(0.021, 0.98), Vector2(0.012, 1.0), Vector2(0.0, 1.005)]) if lod == 0 else PackedVector2Array([Vector2(0.021, 0.0), Vector2(0.021, 1.0), Vector2(0.0, 1.0)]), 8 if lod == 0 else 4, true)
	# the panel: columns of quads whose top sags toward mid bay and whose face bulges out a little
	m.use("plot_fence", GREEN)
	var cols := 6 if lod == 0 else (3 if lod == 1 else 1)
	for k in cols:
		var u0 := float(k) / cols
		var u1 := float(k + 1) / cols
		var p := []
		for u: float in [u0, u1]:
			var sag := sin(PI * u) * 0.02
			var bulge := sin(PI * u) * 0.018
			p.append([Vector3(u * BAY_M, 0.04, bulge * 0.5), Vector3(u * BAY_M, 0.04 + PANEL_H - sag, bulge)])
		var a := m.vert(p[0][0], Vector3.FORWARD, Vector2(u0 * BAY_M, 0.0))
		var b := m.vert(p[1][0], Vector3.FORWARD, Vector2(u1 * BAY_M, 0.0))
		var c := m.vert(p[1][1], Vector3.FORWARD, Vector2(u1 * BAY_M, 1.0))
		var d := m.vert(p[0][1], Vector3.FORWARD, Vector2(u0 * BAY_M, 1.0))
		m.tri_i(a, b, c)
		m.tri_i(a, c, d)
	if lod == 0:
		m.use("metal_painted", GREEN)
		for y: float in [0.04, PANEL_H + 0.04]:
			var w := PackedVector3Array()
			for k in 5:
				var u := float(k) / 4.0
				var sag := sin(PI * u) * (0.02 if y > 0.5 else 0.0)
				w.append(Vector3(u * BAY_M, y - sag, sin(PI * u) * (0.018 if y > 0.5 else 0.009)))
			m.tube(w, 0.003, 3, false)
	m.pop()
	return m
