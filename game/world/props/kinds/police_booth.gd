## Traffic police booth (P2-156, plan PD-01 no. 27; "Hyderabad Traffic Police booth", Wikimedia Commons, 2025-01-27,
## the closest dated photo of the type, with the Delhi booths' colours): an octagonal steel cabin 1.56 m across its
## corners on an octagonal concrete plinth 0.2 m high. White panels to 1.12 m with the force's blue band (दिल्ली
## यातायात पुलिस over the front corner, DELHI TRAFFIC POLICE round both sides), a sill, glazed windows with a middle bar
## on seven sides between corner posts, the door on the back with a step, a head ring and a red octagonal roof, and on
## the roof the sign box (TRAFFIC POLICE in two scripts and the sweet shop that sponsored it) and a loudspeaker horn.
## The faces and band are tools/assets/prop_faces_street.mjs. A corner faces the road (-Z).
## Wear recipe: the white panels grey with road grime up to 0.6 m and splash on the plinth (kick band 0.35 m), rust runs
## from the sill and the roof's edge, the roof's red sun faded, the glass dusty, the band and sign faded.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [40.0, 120.0, 300.0]
const SHADOW := [true, true, false]
const OPTS := {
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.5, 0.75]},
	"metal_painted": {"wear": 0.38, "contact": 1, "age": [6.0, 0.6, 0.6, 0.6], "marks": [0.35, 0.0, 1.0, 0.0]},
	"kit_glass": {"tone2": Color("#6f746f"), "wear": 0.45},
	"print_sign": {"wear": 0.6, "fade": 0.45, "sheen": 0.5, "tone2": Color("#8b8a84")},
}
const COLLISION := {"shape": "box", "size": [1.9, 2.95, 1.9], "centre": [0.0, 1.47, 0.0]}
const BAKE := {"lods": [0], "texel": 0.02, "scale": [3], "cage": 0.01, "ao": 0.25, "height": 0.004, "crease": 40, "ground": true}
const IMAGES := {"print_sign": "police_booth_face.png"}
## The octagon: corner radius R (a corner on -Z), its plinth top PY, the sill, the head and the roof.
const R := 0.78
const PY := 0.2
const SILL := 1.12
const HEAD := 2.12
const ROOF := 2.22
const PHASE := -PI * 0.5
const WHITE := Color("#e2e0d8")
const BLUE := Color("#1b3d8f")
const RED := Color("#b23229")
const DOOR := 3
const BAND := [0.92, 1.069]


## A corner of the octagon at radius r (corner 0 on -Z, counting towards +X).
static func corner(k: int, r: float, y: float) -> Vector3:
	var a := PHASE + PI * 0.25 * k
	return Vector3(cos(a) * r, y, sin(a) * r)


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself, so the bake gives it its occlusion (the ground, the
## crevices and the parts on each other), its curvature (chips on the arrises) and smooth normals across the chamfers.
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


static func _draw(m: PM, lod: int) -> PM:
	m.use("concrete_precast")
	m.prism(8, 1.0, 0.98, 0.0, PY, 0.015 if lod < 2 else 0.0, false, PHASE)
	m.use("metal_painted", WHITE)
	m.prism(8, R, R, PY, SILL, 0.0, false, PHASE, false)
	m.prism(8, R + 0.03, R + 0.03, SILL, SILL + 0.05, 0.01 if lod == 0 else 0.0, false, PHASE, true, true)
	m.use("kit_glass", Color("#8c9592"))
	m.prism(8, R - 0.03, R - 0.03, SILL + 0.05, HEAD, 0.0, false, PHASE, false)
	m.use("metal_painted", BLUE)
	m.prism(8, R + 0.02, R + 0.02, HEAD, ROOF, 0.008 if lod == 0 else 0.0, false, PHASE, false, true)
	m.use("metal_painted", RED)
	var roof := PackedVector2Array([Vector2(R + 0.16, ROOF), Vector2(R + 0.16, ROOF + 0.04), Vector2(0.28, ROOF + 0.3), Vector2(0.0, ROOF + 0.32)])
	m.lathe(roof, 8, false, PHASE, true)
	m.lathe(PackedVector2Array([Vector2(R + 0.16, ROOF), Vector2(R, ROOF)]), 8, false, PHASE, true)
	if lod == 2:
		return m
	_frames(m, lod)
	_door(m, lod)
	_sign(m, lod)
	m.use("print_sign")
	_bands(m)
	return m


## The corner posts between the panes, a middle bar on each pane.
static func _frames(m: PM, lod: int) -> void:
	m.use("metal_painted", WHITE)
	for k in 8:
		var c := corner(k, R - 0.01, 0.0)
		m.box(Vector3(c.x - 0.03, SILL + 0.05, c.z - 0.03), Vector3(c.x + 0.03, HEAD, c.z + 0.03), 0.006 if lod == 0 else 0.0)
	if lod == 1:
		return
	for k in 8:
		if k == DOOR:
			continue
		var a := corner(k, R - 0.02, 1.62)
		var b := corner(k + 1, R - 0.02, 1.62)
		var d := (b - a).normalized()
		var o := (a + b) * 0.5
		m.push(Transform3D(Basis(d, Vector3.UP, d.cross(Vector3.UP)), o))
		m.box(Vector3(-a.distance_to(b) * 0.5 + 0.03, -0.02, -0.02), Vector3(a.distance_to(b) * 0.5 - 0.03, 0.02, 0.02), 0.004)
		m.pop()


## The door on the back face (panel and handle, a step under it).
static func _door(m: PM, lod: int) -> void:
	var a := corner(DOOR, R, 0.0)
	var b := corner(DOOR + 1, R, 0.0)
	var o := (a + b) * 0.5
	var out := Vector3(o.x, 0.0, o.z).normalized()
	var d := (b - a).normalized()
	var w := a.distance_to(b)
	m.use("metal_painted", WHITE)
	m.push(Transform3D(Basis(d, Vector3.UP, d.cross(Vector3.UP)), o))
	# (in this frame x runs along the face and +Z or -Z is out: pick the one that points out)
	var zs := 1.0 if (d.cross(Vector3.UP)).dot(out) > 0.0 else -1.0
	m.box(Vector3(-w * 0.5 + 0.06, PY + 0.02, 0.0 if zs > 0.0 else -0.008), Vector3(w * 0.5 - 0.06, HEAD - 0.06, 0.008 if zs > 0.0 else 0.0), 0.004 if lod == 0 else 0.0)
	m.use("metal_painted", Color("#3a3a3a"))
	m.box(Vector3(w * 0.5 - 0.14, 1.0, zs * 0.008 - 0.01), Vector3(w * 0.5 - 0.1, 1.14, zs * 0.008 + 0.01) + Vector3(0, 0, zs * 0.025), 0.003 if lod == 0 else 0.0)
	m.pop()
	m.use("concrete_precast")
	var s0 := o + out * 0.2
	m.push(Transform3D(Basis(d, Vector3.UP, d.cross(Vector3.UP)), s0))
	m.box(Vector3(-0.32, 0.0, -0.18), Vector3(0.32, 0.1, 0.18), 0.012 if lod == 0 else 0.0)
	m.pop()


## The sign box on the roof (its two posts, faces both ways) and the loudspeaker horn.
static func _sign(m: PM, lod: int) -> void:
	m.use("metal_painted", BLUE)
	var y0 := ROOF + 0.36
	var y1 := y0 + 0.296
	for x: float in [-0.3, 0.3]:
		m.tube(PackedVector3Array([Vector3(x, ROOF + 0.18, 0.0), Vector3(x, y0 + 0.02, 0.0)]), 0.018, 5 if lod == 0 else 3, false)
	m.box(Vector3(-0.62, y0, -0.06), Vector3(0.62, y1, 0.06), 0.008 if lod == 0 else 0.0, true)
	m.use("print_sign")
	var uv := Rect2(0.0, 0.5, 1.0, 0.5)
	var zf := -0.064
	m.picture(Vector3(0.592, y0 + 0.004, zf), Vector3(-0.592, y0 + 0.004, zf), Vector3(-0.592, y1 - 0.004, zf), Vector3(0.592, y1 - 0.004, zf), Vector3.FORWARD, uv)
	m.picture(Vector3(-0.592, y0 + 0.004, -zf), Vector3(0.592, y0 + 0.004, -zf), Vector3(0.592, y1 - 0.004, -zf), Vector3(-0.592, y1 - 0.004, -zf), Vector3.BACK, uv)
	if lod == 0:
		# the horn on its bracket at the roof's east side, turned to the crossing
		m.use("metal_painted", Color("#d9d6cc"))
		m.push(Transform3D(Basis(Vector3.RIGHT, -PI * 0.5 - 0.25), Vector3(0.5, ROOF + 0.2, -0.25)))
		m.lathe(PackedVector2Array([Vector2(0.0, -0.08), Vector2(0.04, -0.08), Vector2(0.05, 0.02), Vector2(0.13, 0.16), Vector2(0.125, 0.165), Vector2(0.0, 0.1)]), 12, true)
		m.pop()


## The band round the panels: the Hindi line over the front corner (faces 7 and 0), the English line round each side
## pair (faces 1 and 2, faces 5 and 6), each read left to right by someone facing that side.
static func _bands(m: PM) -> void:
	# [face, uv x from, uv x to, row]: the picture's left on the reader's left
	var parts := [[0, 0.0, 0.5, 0.0], [7, 0.5, 1.0, 0.0], [2, 0.0, 0.5, 0.25], [1, 0.5, 1.0, 0.25], [6, 0.0, 0.5, 0.25], [5, 0.5, 1.0, 0.25]]
	for p: Array in parts:
		var k: int = p[0]
		var a := corner(k, R + 0.005, 0.0)
		var b := corner(k + 1, R + 0.005, 0.0)
		# the reader faces the face from outside: their left is the corner that comes first going clockwise seen
		# from above (corner k + 1 for these faces)
		var left := b
		var right := a
		var out := ((a + b) * 0.5).normalized()
		var u0: float = p[1]
		var u1: float = p[2]
		var row: float = p[3]
		m.picture(left + Vector3(0, BAND[0], 0), right + Vector3(0, BAND[0], 0), right + Vector3(0, BAND[1], 0), left + Vector3(0, BAND[1], 0), out, Rect2(u0, row, u1 - u0, 0.25))
