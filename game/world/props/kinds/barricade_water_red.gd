## Red water-filled road barrier (P2-155, plan PD-01 no. 12; Street View 03 of Netaji Subhash Marg, 2025-10): a
## roto-moulded plastic barrier 1.0 m long and 0.8 m tall: a hollow base 0.45 m deep sloping in to 0.32 m (filled
## with water through a cap on top), its long faces moulded with double chevrons and the maker's line (the print of
## prop_faces.mjs, with the grime of the road at the foot), an upper frame 0.16 m deep with four
## upright hand holes cut right through, a rounded top rail with white reflective tape, and the lugs at the ends that
## lock one barrier to the next. Sun-faded red plastic, scuffed and dusty at the foot (library moulded plastic).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [25.0, 70.0, 160.0]
const SHADOW := [true, true, false]
const OPTS := {"plastic_moulded": {"wear": 0.7, "tone2": Color("#b6584a"), "contact": 1}, "kit_paint": {"wear": 0.45}, "print_sign": {"wear": 0.6, "fade": 0.35, "tone2": Color("#9a4a3e")}}
const IMAGES := {"print_sign": "water_barrier_face.png"}
const COLLISION := {"shape": "box", "size": [1.08, 0.8, 0.45], "centre": [0.0, 0.4, 0.0]}
const RED := Color("#c4372a")
const TAPE := Color("#e8e4da")
const L := 0.5


## The frame that maps an outline in (z, y) and an extrusion along -X... +X: local x is world +Z, local z is world -X.
const SIDE := Transform3D(Basis(Vector3(0, 0, 1), Vector3(0, 1, 0), Vector3(-1, 0, 0)), Vector3.ZERO)


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("plastic_moulded", RED)
	var e := 0.025 if lod == 0 else (0.012 if lod == 1 else 0.0)
	# the base: a trapezoid section extruded along x
	m.push(SIDE)
	# (the long edges rounded off in the section; the ends bevelled by the slab)
	m.slab(PackedVector2Array([Vector2(-0.205, 0.0), Vector2(0.205, 0.0), Vector2(0.222, 0.02), Vector2(0.1745, 0.33), Vector2(0.14, 0.36),
		Vector2(-0.14, 0.36), Vector2(-0.1745, 0.33), Vector2(-0.222, 0.02)]), -L, L, e)
	m.pop()
	# the upper frame: end uprights, a rounded top rail, the pierced middle
	var y0 := 0.36
	var y1 := 0.72
	m.box(Vector3(-L, y0, -0.08), Vector3(-L + 0.1, y1, 0.08), e * 0.5)
	m.box(Vector3(L - 0.1, y0, -0.08), Vector3(L, y1, 0.08), e * 0.5)
	m.push(SIDE)
	m.slab(PackedVector2Array([Vector2(-0.085, y1), Vector2(0.085, y1), Vector2(0.085, y1 + 0.05), Vector2(0.06, y1 + 0.08), Vector2(-0.06, y1 + 0.08), Vector2(-0.085, y1 + 0.05)]), -L, L, e * 0.4)
	m.pop()
	var cell := Vector2((2.0 * L - 0.2) / 4.0, y1 - y0)
	if lod < 2:
		var slot := func(i: int, _j: int) -> PackedVector2Array:
			var c := Vector2(-L + 0.1 + (i + 0.5) * cell.x, y0 + cell.y * 0.5)
			var out := PackedVector2Array()
			var hw := cell.x * 0.19
			var hh := cell.y * 0.4
			# a stadium (round ends top and bottom) of 12 points; a diamond at level 1
			if lod == 1:
				for k in 4:
					var a := TAU * float(k) / 4.0
					out.append(c + Vector2(cos(a) * hw, sin(a) * hh))
				return out
			for k in 12:
				var a := TAU * float(k) / 12.0
				var q := Vector2(cos(a) * hw, sin(a) * hw)
				q.y += signf(sin(a)) * (hh - hw) if absf(sin(a)) > 0.01 else 0.0
				out.append(c + q)
			return out
		m.pierced(Vector2(-L + 0.1, y0), cell, 4, 1, -0.08, 0.16, slot)
	else:
		m.box(Vector3(-L + 0.1, y0, -0.06), Vector3(L - 0.1, y1, 0.06))
	if lod == 0:
		# the lugs: a male pin at +X, a female socket ring at -X
		m.push(Transform3D(Basis(Vector3(0, -1, 0), Vector3(1, 0, 0), Vector3(0, 0, 1)), Vector3(L, 0.2, 0.0)))
		m.prism(8, 0.045, 0.045, 0.0, 0.06, 0.01, true)
		m.pop()
		m.push(Transform3D(Basis(Vector3(0, 1, 0), Vector3(-1, 0, 0), Vector3(0, 0, 1)), Vector3(-L, 0.55, 0.0)))
		m.prism(8, 0.05, 0.05, 0.0, 0.04, 0.008, true)
		m.pop()
		# the filler cap on the base top
		m.lathe(PackedVector2Array([Vector2(0.05, 0.355), Vector2(0.05, 0.375), Vector2(0.0, 0.38)]), 10, true)
	# the moulded long faces of the base: the print 1 mm over each sloping face (chevrons, the maker's line, grime)
	m.use("print_sign")
	for sz: float in [-1.0, 1.0]:
		var lo := Vector3(0, 0.025, sz * (0.2215 + 0.001))
		var hi := Vector3(0, 0.325, sz * (0.1755 + 0.001))
		# seen from +Z the reader's right is +X; from -Z it is -X
		var r := L - 0.03 if sz > 0.0 else -(L - 0.03)
		m.picture(Vector3(-r, lo.y, lo.z), Vector3(r, lo.y, lo.z), Vector3(r, hi.y, hi.z), Vector3(-r, hi.y, hi.z), Vector3(0, 0.153, sz).normalized())
	# white reflective tape round the top rail
	m.use("kit_paint", TAPE)
	for sz in [-1.0, 1.0]:
		m.face([Vector3(-L + 0.1, y1 + 0.012, sz * 0.0865), Vector3(L - 0.1, y1 + 0.012, sz * 0.0865), Vector3(L - 0.1, y1 + 0.042, sz * 0.0865), Vector3(-L + 0.1, y1 + 0.042, sz * 0.0865)], Vector3(0, 0, sz))
	return m
