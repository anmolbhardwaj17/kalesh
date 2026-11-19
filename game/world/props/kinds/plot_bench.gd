## Forecourt bench (P2-156, plan PD-01 no. 29; "An old bench inside IIIT-H Campus", Wikimedia Commons, 2026-07-11, the
## closest dated photo of the type the Lahori Gate forecourt uses): two cast iron ends painted dark green (a back leg
## that rises into the back support, a curved front leg, the seat bearer, an arm that ends in a scroll over the front
## leg, foot pads bolted to the paving) carrying four seat slats and three back slats of teak 1.8 m long. Faces the road
## (-Z). The high build (`high`) is the same bench with rounder iron and eased slat edges, baked onto the game level
## (BAKE): occlusion between the slats and under the seat, chips on the iron's arrises.
## Wear recipe (the heritage lamp's iron and the planter's pedestal, which passed): the green paint chipped to rusty iron
## on every arris (baked curvature), rust in the scroll, kicked at the feet (kick band 0.15 m); the teak grey and
## weathered, darker and polished where people sit and lean (hand band 0.45 m), dust in the gaps.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [25.0, 70.0, 180.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_painted_dark": {"tone": Color("#23382f"), "tone2": Color("#6a4632"), "wear": 0.75, "contact": 1, "age": [5.0, 0.25, 0.5, 0.5], "marks": [0.15, 0.0, 0.0, 0.0]},
	"wood_plank": {"tone": Color("#7d6650"), "tone2": Color("#5c4b3b"), "piece": [1.8, 0.09], "joint": 0.004, "wear": 0.7, "contact": 0, "age": [3.0, 0.0, 0.3, 0.5], "marks": [0.0, 0.0, 0.45, 0.0]},
}
const COLLISION := {"shape": "box", "size": [1.84, 0.86, 0.6], "centre": [0.0, 0.43, 0.03]}
const BAKE := {"lods": [0], "texel": 0.01, "scale": [3], "cage": 0.01, "ao": 0.18, "height": 0.004, "crease": 40, "ground": true}
const EX := 0.83
const SEAT_Y := 0.43
const L := 0.9


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake: the same bench, the iron round at 12 sides, the slats' edges eased.
static func high() -> PH:
	return _draw(PH.new(), -1) as PH


static func _draw(m: PM, lod: int) -> PM:
	var n: int = 12 if lod < 0 else [7, 4, 3][lod]
	m.use("metal_painted_dark")
	for sx: float in [-1.0, 1.0]:
		_end(m, sx * EX, n, lod)
	m.use("wood_plank")
	var e := 0.006 if lod <= 0 else 0.0
	var seats := 4 if lod < 2 else 1
	for k in seats:
		var z0 := -0.24 + k * 0.105
		var z1 := z0 + 0.09
		if lod == 2:
			z1 = 0.17
		m.box(Vector3(-L, SEAT_Y, z0), Vector3(L, SEAT_Y + 0.032, z1), e, true)
	# the back slats on the back support's lean
	var backs := 3 if lod < 2 else 1
	for k in backs:
		var t := 0.25 + k * 0.27 if lod < 2 else 0.5
		var c := Vector3(0.0, lerpf(0.5, 0.84, t), lerpf(0.21, 0.3, t) - 0.03)
		m.push(Transform3D(Basis(Vector3.RIGHT, -0.26), c))
		var hh := 0.04 if lod < 2 else 0.16
		m.box(Vector3(-L, -hh, -0.016), Vector3(L, hh, 0.016), e, true)
		m.pop()
	return m


## One cast iron end at x: back leg into the back support, the front leg, the seat bearer, the arm and its scroll, the
## foot pads.
static func _end(m: PM, x: float, n: int, lod: int) -> void:
	var r := 0.022
	var back := PackedVector3Array([Vector3(x, 0.02, 0.27), Vector3(x, 0.2, 0.235), Vector3(x, 0.42, 0.215), Vector3(x, 0.62, 0.25), Vector3(x, 0.86, 0.31)])
	var front := PackedVector3Array([Vector3(x, 0.02, -0.25), Vector3(x, 0.18, -0.205), Vector3(x, 0.32, -0.215), Vector3(x, SEAT_Y - 0.01, -0.245)])
	if lod >= 1:
		back = PackedVector3Array([back[0], back[2], back[4]])
		front = PackedVector3Array([front[0], front[3]])
	m.tube(back, r, n, true)
	m.tube(front, r, n, true)
	m.tube(PackedVector3Array([Vector3(x, SEAT_Y - 0.015, -0.26), Vector3(x, SEAT_Y - 0.03, 0.0), Vector3(x, SEAT_Y - 0.015, 0.22)]), r * 0.85, n, true)
	if lod == 2:
		return
	# the arm: from the back support forward, then curling down into a scroll over the front leg
	var arm := PackedVector3Array([Vector3(x, 0.63, 0.25), Vector3(x, 0.655, 0.05), Vector3(x, 0.65, -0.15), Vector3(x, 0.63, -0.23)])
	if lod <= 0:
		var c := Vector3(x, 0.575, -0.215)
		for k in 9:
			var a := PI * 0.5 + 0.35 - k * 0.7
			var rr := 0.055 - k * 0.0045
			arm.append(c + Vector3(0.0, sin(a) * rr, -cos(a) * rr * 0.9))
	m.tube(arm, r * 0.9, n, true)
	if lod <= 0:
		# the arm's post down to the seat bearer, the foot pads and their bolts
		m.tube(PackedVector3Array([Vector3(x, SEAT_Y - 0.01, -0.12), Vector3(x, 0.55, -0.13), Vector3(x, 0.645, -0.11)]), r * 0.7, n, false)
		for z: float in [0.27, -0.25]:
			m.box(Vector3(x - 0.04, 0.0, z - 0.05), Vector3(x + 0.04, 0.02, z + 0.05), 0.005, false)
			m.push(Transform3D(Basis.IDENTITY, Vector3(x, 0.02, z + 0.03)))
			m.prism(6, 0.009, 0.009, 0.0, 0.01, 0.0, false)
			m.pop()
