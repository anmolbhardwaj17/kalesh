## Red sandstone jaali screen of the Chowk (P2-155, plan PD-01 no. 2; owner photo 05, 2026-11-14): a pierced stone
## lattice 1.06 by 0.82 m and 7 cm thick between two posts with caps, a top rail with a small moulding, a bottom rail
## and a plinth block; 1.3 m wide and 1.25 m tall in all. The lattice is cut as real holes at level 0: a floral scroll
## (round 3, owner photo 05: the Chowk screens are organic, not geometric), each cell a curling quatrefoil whose petals
## bend one way, so the stone between them reads as curving tendrils, mirrored about the panel's middle;
## diamonds at level 1, solid past 60 m. The Chowk's sandstone as the bollards (kit_stone tinted), chamfered arrises,
## dust in the cuts (the hole walls' tint), salt bloom and knocks on the plinth, the library's edge wear and foot grime.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [22.0, 60.0, 150.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_stone": {"piece": [3.0, 3.0], "joint": 0.0005, "wear": 0.55, "contact": 1, "age": [3.0, 0.25, 0.6, 0.6],
	# its wear recipe (round 3): feet and brooms knock the plinth to 0.18 m, salt blooms on it to 0.15 m
	"marks": [0.18, 0.15, 0.0, 0.0]}}
const COLLISION := {"shape": "box", "size": [1.3, 1.25, 0.22], "centre": [0.0, 0.625, 0.0]}
const STONE := Color("#a96752")
## The cut walls: the same stone greyed by the dust that settles in a jaali's holes.
const DUSTY := Color("#8f6e60")
## Points round each leaf hole (level 0): a multiple of 8, so the cell's corners are among the ring's points.
const LEAF_N := 24
const COLS := 4
const ROWS := 3
const X0 := -0.53
const X1 := 0.53
const Y0 := 0.24
const Y1 := 1.06
const T := 0.07


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	var e := 0.012 if lod == 0 else 0.0
	# plinth, posts with caps, the rails and the moulding
	m.box(Vector3(-0.65, 0.0, -0.11), Vector3(0.65, 0.18, 0.11), e)
	for sx in [-1.0, 1.0]:
		m.box(Vector3(sx * 0.59 - 0.06, 0.18, -0.06), Vector3(sx * 0.59 + 0.06, 1.2, 0.06), e * 0.8)
		m.box(Vector3(sx * 0.59 - 0.075, 1.2, -0.075), Vector3(sx * 0.59 + 0.075, 1.25, 0.075), e * 0.8)
	m.box(Vector3(X0, 0.18, -0.045), Vector3(X1, Y0, 0.045), e * 0.6)
	m.box(Vector3(X0, Y1, -0.045), Vector3(X1, Y1 + 0.07, 0.045), e * 0.6)
	if lod < 2:
		m.box(Vector3(X0 - 0.005, Y1 + 0.07, -0.05), Vector3(X1 + 0.005, Y1 + 0.09, 0.05), e * 0.5)
	var cell := Vector2((X1 - X0) / COLS, (Y1 - Y0) / ROWS)
	if lod == 2:
		m.box(Vector3(X0, Y0, -T * 0.5), Vector3(X1, Y1, T * 0.5))
		return m
	var hole := func(i: int, j: int) -> PackedVector2Array:
		var c := Vector2(X0 + (i + 0.5) * cell.x, Y0 + (j + 0.5) * cell.y)
		var out := PackedVector2Array()
		if lod == 1:
			for k in 4:
				var a := PI * 0.5 * k
				out.append(c + Vector2(cos(a) * cell.x * 0.36, sin(a) * cell.y * 0.36))
			return out
		# a curling quatrefoil (a polar outline round the cell's middle, so the cut stays one simple hole): four petals
		# that reach the cell's edges, each bent the same way (the phase warp), so the stone left between the cells runs
		# as thin curving tendrils round fat knots at the corners; the right half turns the other way (mirrored, as a
		# carver lays out a panel), alternate rows turn back (the scroll)
		var mirror := i >= COLS / 2
		var turn := (-1.0 if mirror else 1.0) * (1.0 if j % 2 == 0 else -1.0)
		for k in LEAF_N:
			var th := TAU * float(k) / LEAF_N
			var w := 4.0 * th
			var petal := pow(0.5 + 0.5 * cos(w + turn * 0.9 * sin(w)), 1.4)
			var r := minf(0.27 + 0.2 * petal, 0.47)
			out.append(c + Vector2(cos(th) * cell.x * r, sin(th) * cell.y * r))
		return out
	m.pierced(Vector2(X0, Y0), cell, COLS, ROWS, -T * 0.5, T, hole, DUSTY if lod == 0 else Color(0, 0, 0, 0))
	return m

