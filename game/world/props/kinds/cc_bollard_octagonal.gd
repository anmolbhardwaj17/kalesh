## Chandni Chowk carved sandstone bollard (P2-155, plan PD-01 no. 1; owner photos 05 and 07, 2026-11-14 and 18): a
## square block 0.30 m with tall stop chamfers (the pointed triangles at its top corners turn it into an octagon), an
## octagram cut into each face (two squares, one turned 45 degrees, and an inner line: the library surface's `carve`,
## a cut line in shade with depth, inside the small prop budget), three chamfered octagonal tiers stepping in, the top
## one flat; 0.75 m tall. Red sandstone of the Chowk (kit_stone tinted: the dusty salmon red of the photos, not the
## darker fort stone); the library surface gives edge wear, dust on the tops, grime at the foot and the kind's marks.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [14.0, 40.0, 110.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_stone": {"piece": [3.0, 3.0], "joint": 0.0005, "wear": 0.55, "contact": 1, "age": [3.0, 0.28, 0.55, 0.6],
	# its wear recipe (round 3): kicks and rickshaw wheels knock the block's arrises to 0.3 m, salt blooms white to
	# 0.2 m where the washed paving's water wicks up, the top tier is polished dark by hands and by people sitting on
	# it; the star is cut into each face of the block (two squares, the outer line and an inner one)
	"marks": [0.3, 0.16, 0.68, 0.0], "carve": [0.17, 0.074, 0.0035, 0.004]}}
const COLLISION := {"shape": "capsule", "radius": 0.17, "height": 0.75}
## The Chowk's sandstone (sRGB, as drawn).
const STONE := Color("#a96752")
const W := 0.15
const H := 0.75
## The octagonal tiers over the block (owner photo 05): each a drum with a 45 degree chamfer round its top, a crisp
## step in under the next, the top tier flat with its own chamfer. [apothem, foot, top of the face, chamfer] in metres.
const TIERS := [[0.15, 0.45, 0.52, 0.024], [0.145, 0.548, 0.615, 0.024], [0.14, 0.643, 0.712, 0.026]]


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	var n := W * tan(deg_to_rad(22.5))
	var k := 1.0 / cos(deg_to_rad(22.5))
	if lod < 2:
		_block(m, n, 0.31, 0.43)
	if lod == 2:
		m.lathe(PackedVector2Array([Vector2(W * k, 0.0), Vector2(W * k, 0.69), Vector2(0.12 * k, H), Vector2(0.0, H)]), 8, false, deg_to_rad(22.5))
		return m
	# the tiers: a vertical octagon face, the chamfer in, and (level 0) a small bevel out under the next tier; level 1
	# (14 to 40 m) cuts each step to a V and the top to a low cap, inside the small prop budget
	var prof := PackedVector2Array()
	if lod == 1:
		for i in TIERS.size():
			var t: Array = TIERS[i]
			prof.append(Vector2(float(t[0]) * k, float(t[1]) + (0.022 if i > 0 else 0.0)))
			prof.append(Vector2(float(t[0]) * k, t[2]))
			if i < TIERS.size() - 1:
				prof.append(Vector2((float(t[0]) - float(t[3])) * k, float(t[2]) + float(t[3])))
		prof.append(Vector2(0.0, H))
		m.lathe(prof, 8, false, deg_to_rad(22.5))
		return m
	for i in TIERS.size():
		var t: Array = TIERS[i]
		var a: float = t[0]
		var c: float = t[3]
		if i > 0 and lod == 0:
			prof.append(Vector2((a - 0.006) * k, t[1]))
		prof.append(Vector2(a * k, t[1] + (0.004 if i > 0 and lod == 0 else 0.0)))
		prof.append(Vector2(a * k, t[2]))
		prof.append(Vector2((a - c) * k, t[2] + c))
	prof.append(Vector2(0.0, H))
	m.lathe(prof, 8, false, deg_to_rad(22.5))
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
