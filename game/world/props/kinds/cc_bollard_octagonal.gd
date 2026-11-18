## Chandni Chowk carved sandstone bollard (P2-155, plan PD-01 no. 1; owner photos 05 and 07, 2026-11-14 and 18): a
## square block 0.30 m with stop chamfers (the little triangles at its top corners turn it into an octagon), an
## incised eight point star on each face (the dark carved line, 1.5 mm proud of the face so it reads at 1 m without
## a texture), three octagonal rings with grooves between them and a round cap with a soft edge; 0.75 m tall. Red
## sandstone of the Chowk (kit_stone tinted: the dusty salmon red of the photos, not the darker fort stone); the
## library surface gives edge wear, dust on the cap and grime at the foot (contact by the mesh height).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [14.0, 40.0, 110.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_stone": {"piece": [3.0, 3.0], "wear": 0.55, "contact": 1, "age": [3.0, 0.28, 0.55, 0.6]}}
const COLLISION := {"shape": "capsule", "radius": 0.17, "height": 0.75}
## The Chowk's sandstone (sRGB, as drawn) and the carved line.
const STONE := Color("#a96752")
const LINE := Color("#5a3026")
const W := 0.15
const H := 0.75


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	var n := W * tan(deg_to_rad(22.5))
	if lod < 2:
		_block(m, n, 0.33, 0.40)

	# the octagonal rings (apothem W + 5 mm) with grooves between them, then the round cap
	var r := (W + 0.005) / cos(deg_to_rad(22.5))
	var g := (W - 0.01) / cos(deg_to_rad(22.5))
	var o := W / cos(deg_to_rad(22.5))
	if lod == 0:
		# (V grooves: a groove's floor is a crease, not a band, so the rings stay inside the small prop budget)
		m.lathe(PackedVector2Array([Vector2(o, 0.45), Vector2(r, 0.456), Vector2(r, 0.51), Vector2(g, 0.527), Vector2(r, 0.544),
			Vector2(r, 0.594), Vector2(g, 0.611), Vector2(r, 0.628), Vector2(r, 0.672), Vector2(0.125, 0.68)]), 8, false, deg_to_rad(22.5))
		m.lathe(PackedVector2Array([Vector2(0.125, 0.68), Vector2(0.158, 0.688), Vector2(0.163, 0.722), Vector2(0.152, 0.745), Vector2(0.0, H)]), 12, true)
	elif lod == 1:
		m.lathe(PackedVector2Array([Vector2(o, 0.45), Vector2(r, 0.456), Vector2(r, 0.672), Vector2(0.125, 0.68)]), 8, false, deg_to_rad(22.5))
		m.lathe(PackedVector2Array([Vector2(0.125, 0.68), Vector2(0.16, 0.7), Vector2(0.155, 0.742), Vector2(0.0, H)]), 8, true)
	else:
		m.lathe(PackedVector2Array([Vector2(o, 0.0), Vector2(o, 0.66), Vector2(0.16, 0.7), Vector2(0.0, H)]), 8, false, deg_to_rad(22.5))
	if lod == 0:
		# the carved star on each face of the block
		m.tint(LINE)
		var outer := PM.star(8, 0.105, 0.105 * 0.765)
		var inner := PM.inset(outer, 0.009)
		for d: Vector3 in [Vector3.FORWARD, Vector3.BACK, Vector3.LEFT, Vector3.RIGHT]:
			m.push(PM.on_face(d, d * (W + 0.0015) + Vector3(0, 0.17, 0)))
			m.band(outer, inner)
			m.pop()
	return m


## The square block with stop chamfers: each side a face from the ground to the octagon above, narrowing over the
## stop (y0 to y1) to the octagon's side; each corner a triangle (the stop) and the corner face above it.
static func _block(m: PM, n: float, y0: float, y1: float) -> void:
	var top := 0.45
	for k in 4:
		var a := PI * 0.5 * k
		var d := Vector3(cos(a), 0.0, sin(a))
		var s := Vector3(-sin(a), 0.0, cos(a))
		var c := d * W
		m.face([c - s * W, c + s * W, c + s * W + Vector3(0, y0, 0), c + s * n + Vector3(0, y1, 0), c + s * n + Vector3(0, top, 0),
			c - s * n + Vector3(0, top, 0), c - s * n + Vector3(0, y1, 0), c - s * W + Vector3(0, y0, 0)].map(func(p: Vector3) -> Vector3: return p if p.y > 0.0 else p), d)
		# the corner between this face and the next (at +s)
		var corner := c + s * W
		var d2 := Vector3(cos(a + PI * 0.5), 0.0, sin(a + PI * 0.5))
		var p_a := c + s * n + Vector3(0, y1, 0)
		var p_b := d2 * W + (-d) * (-n) + Vector3(0, y1, 0)
		var cn := (d + d2).normalized()
		m.face([corner + Vector3(0, y0, 0), p_a, p_b], (cn + Vector3(0, 0.6, 0)).normalized())
		m.face([p_a, p_b, p_b + Vector3(0, top - y1, 0), p_a + Vector3(0, top - y1, 0)], cn)
		# the square corner below the stop is the arris of the two faces (no face of its own)
	# (no cap: the rings stand on the block)
