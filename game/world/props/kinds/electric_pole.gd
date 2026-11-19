## Electric pole (P2-156, plan PD-01 no. 19; Street View 05 of Netaji Subhash Marg, 2025-10, and "Old Delhi Bazaar",
## Wikimedia Commons, 2026-02-07): a swaged steel tube pole 9 m tall (0.17 m round to 5.5 m, then 0.13 m), set in a
## concrete muff; two angle iron cross arms at 8.5 and 8.0 m on V braces, each with three porcelain pin insulators; an
## LT fuse box bolted on at 3 m with its cable dropping into a GI pipe to the ground and a riser tied up the pole to the
## arms; a coil of spare service cable tied to the pole at 4.6 m; and the posters every Delhi pole carries on its lower part (a coaching ad, a room to let, a plumber's
## number), pasted round it and torn. Tied loops and coils only: no wire ends in the air (WORLD_LOGIC 2).
## Wear recipe (the lamp pole and the heritage lamp, which passed): grey paint gone chalky with rust runs from the arm
## joints and the box bolts, black grime and splash to 0.5 m, the muff stained; hands rub the paint at 1.2 m.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [45.0, 140.0, 380.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_painted": {"wear": 0.8, "contact": 1, "age": [4.0, 0.5, 0.85, 0.7], "marks": [0.3, 0.0, 1.2, 0.0]},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.8, "contact": 1, "age": [3.0, 0.35, 0.6, 0.8]},
	"plastic_moulded": {"wear": 0.6, "contact": 0, "age": [3.0, 0.0, 0.3, 0.6]},
	"print_sign": {"wear": 0.75, "fade": 0.55, "sheen": 0.0, "tone2": Color("#9a958a")},
}
const COLLISION := {"shape": "capsule", "radius": 0.15, "height": 9.0}
const IMAGES := {"print_sign": "electric_pole_posters.png"}
const GREY := Color("#8b8d8a")
const CABLE := Color("#1f1f1e")
const PORCELAIN := Color("#7a4a32")
const H := 9.0
const R0 := 0.085
const R1 := 0.065
const SWAGE := 5.5
const ARMS := [8.5, 8.0]
## A pin insulator's profile [radius, y] from its pin up.
const INSULATOR := [Vector2(0.012, 0.0), Vector2(0.06, 0.03), Vector2(0.045, 0.05), Vector2(0.055, 0.075), Vector2(0.035, 0.1),
	Vector2(0.03, 0.12), Vector2(0.0, 0.13)]
## The posters: [y bottom, height, angle from the road face (radians), arc width (radians), uv rect in the atlas].
const POSTERS := [[1.25, 0.36, 0.25, 2.8, Rect2(0.0, 0.0, 0.333, 1.0)], [1.7, 0.33, -2.3, 2.55, Rect2(0.333, 0.0, 0.333, 1.0)],
	[0.9, 0.3, 2.4, 2.3, Rect2(0.666, 0.0, 0.334, 1.0)]]


static func build(lod: int) -> PM:
	var m := PM.new()
	var n: int = [12, 8, 5][lod]
	m.use("concrete_precast")
	m.lathe(PackedVector2Array([Vector2(0.2, 0.0), Vector2(0.19, 0.42), Vector2(0.16, 0.5), Vector2(R0, 0.53)]) if lod < 2 else PackedVector2Array([Vector2(0.2, 0.0), Vector2(0.17, 0.5)]), n, lod == 0)
	m.use("metal_painted", GREY)
	m.prism(n, R0, R0, 0.5, SWAGE, 0.0, true, 0.0, false)
	m.lathe(PackedVector2Array([Vector2(R0, SWAGE), Vector2(R1, SWAGE + 0.12)]), n, true)
	m.prism(n, R1, R1, SWAGE + 0.12, H, 0.01 if lod == 0 else 0.0, true)
	_arms(m, lod)
	if lod < 2:
		_box(m, lod)
	if lod == 0:
		_cables(m)
		m.use("print_sign")
		for p: Array in POSTERS:
			_poster(m, p)
	return m


static func _arms(m: PM, lod: int) -> void:
	for y: float in ARMS:
		m.use("metal_painted", GREY)
		if lod == 2:
			m.box(Vector3(-0.7, y - 0.04, -0.04), Vector3(0.7, y + 0.04, 0.04))
			continue
		# the arm on the pole's road face, its heel up; the V brace under it
		if lod == 0:
			PP.angle(m, Vector3(-0.7, y, -R1 - 0.065), Vector3(0.7, y, -R1 - 0.065), 0.065, 0.007, Vector3.UP)
			for sx: float in [-1.0, 1.0]:
				PP.angle(m, Vector3(sx * 0.03, y - 0.5, -R1 - 0.02), Vector3(sx * 0.5, y - 0.01, -R1 - 0.03), 0.04, 0.005, Vector3.FORWARD)
			m.box(Vector3(-0.06, y - 0.1, -R1 - 0.07), Vector3(0.06, y + 0.07, -R1), 0.004)
		else:
			PP.bar(m, Vector3(-0.7, y, -R1 - 0.03), Vector3(0.7, y, -R1 - 0.03), 0.065, 0.065, 0.0, Vector3.FORWARD)
		m.use("plastic_moulded", PORCELAIN)
		for x: float in [-0.6, -0.2, 0.6]:
			var c := Vector3(x, y + 0.065, -R1 - 0.032)
			m.push(Transform3D(Basis.IDENTITY, c))
			if lod == 0:
				# a pin insulator: two sheds and a crown with the wire groove
				m.lathe(PackedVector2Array(INSULATOR), 10, true)
			else:
				m.prism(5, 0.05, 0.03, 0.0, 0.12, 0.0, true)
			m.pop()


## The LT fuse box on the road face at 3 m: a grey steel box, its door, a sloped hood.
static func _box(m: PM, lod: int) -> void:
	m.use("metal_painted", Color("#9a9c98"))
	var z0 := -R0 - 0.005
	m.box(Vector3(-0.2, 2.75, z0 - 0.2), Vector3(0.2, 3.35, z0), 0.012 if lod == 0 else 0.0, true)
	if lod == 0:
		m.tint(Color("#8f918d"))
		m.box(Vector3(-0.18, 2.78, z0 - 0.212), Vector3(0.18, 3.27, z0 - 0.2), 0.004)
		# a hood over the door, sloping off the rain
		m.push(Transform3D(Basis(Vector3.RIGHT, deg_to_rad(18.0)), Vector3(0.0, 3.35, z0 - 0.1)))
		m.box(Vector3(-0.23, 0.0, -0.14), Vector3(0.23, 0.02, 0.12), 0.006, true)
		m.pop()
		m.tint(Color("#2a2a2a"))
		m.box(Vector3(0.13, 3.0, z0 - 0.225), Vector3(0.15, 3.06, z0 - 0.212), 0.003)
		# the clamp bands round the pole
		m.tint(GREY)
		for y: float in [2.85, 3.25]:
			m.lathe(PackedVector2Array([Vector2(R0 + 0.006, y), Vector2(R0 + 0.006, y + 0.04)]), 12, true)


## The service cables: the box's feed dropping into its GI pipe, the riser tied up the pole to the lower arm, and a coil
## of spare cable tied at 4.6 m; each with clamps where it meets the pole.
static func _cables(m: PM) -> void:
	var z := -R0 - 0.03
	m.use("metal_painted", GREY)
	m.tube(PackedVector3Array([Vector3(0.12, 0.0, z - 0.05), Vector3(0.12, 1.6, z - 0.05)]), 0.022, 6, true)
	m.use("plastic_moulded", CABLE)
	m.tube(PackedVector3Array([Vector3(0.12, 1.55, z - 0.05), Vector3(0.12, 2.3, z - 0.09), Vector3(0.1, 2.72, z - 0.12)]), 0.012, 5, false)
	# the riser from the box's top to the lower arm, swinging off the pole between its ties
	var riser := PackedVector3Array()
	var top := ARMS[1] as float
	for k in 13:
		var t := float(k) / 12.0
		var y := lerpf(3.33, top - 0.02, t)
		var off := absf(sin(t * PI * 4.0)) * 0.025
		riser.append(Vector3(-0.09, y, -R0 + 0.02 - off - (R0 - R1) * smoothstep(0.4, 0.5, t)))
	m.tube(riser, 0.01, 5, false)
	m.tube(PackedVector3Array([Vector3(-0.09, top - 0.02, -R1 - 0.03), Vector3(-0.2, top + 0.02, -R1 - 0.05), Vector3(-0.6, top + 0.1, -R1 - 0.03)]), 0.009, 4, false)
	# the coil: three loose turns tied together, hanging from a tie at 4.6 m
	var coil := PackedVector3Array()
	for k in 37:
		var a := TAU * 3.0 * float(k) / 36.0
		var r := 0.21 + 0.015 * sin(a * 1.7)
		coil.append(Vector3(R0 + 0.03 + sin(a) * 0.04, 4.6 - r - cos(a) * r, -0.02 + sin(a) * r * 0.25 + float(k) * 0.0012))
	m.tube(coil, 0.008, 4, false)
	m.use("metal_painted", Color("#2c2c2a"))
	for y: float in [4.6, 4.0, 5.4, 6.6]:
		m.lathe(PackedVector2Array([Vector2((R0 if y < SWAGE else R1) + 0.012, y - 0.012), Vector2((R0 if y < SWAGE else R1) + 0.012, y + 0.012)]), 8, true)


## A poster pasted round the pole: a strip of quads on the shaft, 1 mm off it, its picture across the arc.
static func _poster(m: PM, p: Array) -> void:
	var y0: float = p[0]
	var h: float = p[1]
	var a0: float = float(p[2]) - float(p[3]) * 0.5
	var arc: float = p[3]
	var uv: Rect2 = p[4]
	var r := R0 + 0.0015
	var seg := 6
	for k in seg:
		# angle 0 is the road face (-Z); the picture reads left to right for someone facing the pole
		var t0 := float(k) / seg
		var t1 := float(k + 1) / seg
		var b0 := a0 + arc * t0
		var b1 := a0 + arc * t1
		var d0 := Vector3(-sin(b0), 0.0, -cos(b0))
		var d1 := Vector3(-sin(b1), 0.0, -cos(b1))
		var u0 := uv.position.x + uv.size.x * (1.0 - t0)
		var u1 := uv.position.x + uv.size.x * (1.0 - t1)
		var nm := (d0 + d1).normalized()
		m.picture(d1 * r + Vector3(0, y0, 0), d0 * r + Vector3(0, y0, 0), d0 * r + Vector3(0, y0 + h, 0), d1 * r + Vector3(0, y0 + h, 0), nm,
			Rect2(u1, uv.position.y, u0 - u1, uv.size.y))
