## Sandstone kiosk of the Chowk (P2-155, plan PD-01 no. 8; owner photos 03 and 07, 2026-11-14 and 18): a booth 2.0 by
## 1.5 m clad in the Chowk's red sandstone, 2.6 m to its parapet: a base course, raised panels on the sides and back,
## a chhajja (the sloping stone eave of old Delhi) on small brackets all round at 2.3 m, a flat roof slab with a
## cornice. The front (-Z) is a steel rolling shutter between its guide channels under the shutter box, closed and
## locked at the foot, with a stone counter ledge in front of it at 0.9 m. Kiosk owners paint the shutter; this one is
## the grey green of the photos: its ribs rolled 18 mm deep, the paint chipped to rust in small flakes, dust in the
## valleys, splash up from the paving; the stone dirty at its foot and streaked under the eave where the rain drips
## (the library's painted metal and stone with their age).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, true]
const OPTS := {
	"kit_stone": {"piece": [0.6, 0.3], "joint": 0.004, "wear": 0.55, "contact": 1, "age": [3.0, 0.35, 0.65, 0.6]},
	"metal_painted": {"wear": 0.75, "contact": 1, "age": [5.0, 0.3, 0.6, 0.7]},
	"emit_lamp_head": {"body": Color("#dcd8cc")},
}
## (P2-160) The caged bulkhead lamp on the lintel over the shutter: lit at night, it lights the counter ledge and the
## paving in front (dressing.gd gives the nearest heads a real light).
const LIGHTS := [Vector3(0.0, 2.06, -0.81)]
const LIGHT := {"energy": 0.9, "range": 5.0}
const COLLISION := {"shape": "box", "size": [2.0, 2.6, 1.5], "centre": [0.0, 1.3, 0.0]}
const STONE := Color("#a96752")
const SHUTTER := Color("#6f7a6c")
const TRIM := Color("#3a3d3a")
const W := 1.0
const D := 0.75
const H := 2.3


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	var e := 0.015 if lod == 0 else 0.0
	# the body: base course, walls (the front wall is two piers and a lintel round the shutter opening)
	m.box(Vector3(-W - 0.04, 0.0, -D - 0.04), Vector3(W + 0.04, 0.2, D + 0.04), e)
	m.box(Vector3(-W, 0.2, -D + 0.06), Vector3(W, H + 0.14, D), e)
	for sx in [-1.0, 1.0]:
		m.box(Vector3(sx * W - (0.22 if sx > 0 else 0.005), 0.2, -D), Vector3(sx * W + (0.005 if sx > 0 else 0.22), H, -D + 0.1), e)
	m.box(Vector3(-W + 0.22, 1.98, -D), Vector3(W - 0.22, H, -D + 0.1), e)
	if lod < 2:
		# raised panels on the sides and back
		for p: Array in [[Vector3.RIGHT, 0.0], [Vector3.LEFT, 0.0], [Vector3.BACK, -0.45], [Vector3.BACK, 0.45]]:
			var d: Vector3 = p[0]
			var off: float = p[1]
			var face := (W if absf(d.x) > 0.5 else D)
			var hw := 0.5 if absf(d.x) > 0.5 else 0.38
			m.push(PM.on_face(d, d * face + Vector3(0, 1.15, 0) + d.cross(Vector3.UP) * -off))
			m.slab(PackedVector2Array([Vector2(-hw, -0.75), Vector2(hw, -0.75), Vector2(hw, 0.75), Vector2(-hw, 0.75)]), 0.0, 0.025, 0.012 if lod == 0 else 0.0, false)
			m.pop()
	# the chhajja: a stone eave sloping down and out 0.3 m all round, on brackets; the roof slab and cornice
	_eave(m, H + 0.02, 0.3, 0.12)
	if lod == 0:
		for k in 6:
			var x := -W + 0.25 + k * (2.0 * W - 0.5) / 5.0
			for sz in [-1.0, 1.0]:
				m.box(Vector3(x - 0.04, H - 0.3, sz * D - (0.16 if sz < 0 else 0.0)), Vector3(x + 0.04, H - 0.155, sz * D + (0.0 if sz < 0 else 0.16)), 0.008)
	m.box(Vector3(-W - 0.05, H + 0.14, -D - 0.05), Vector3(W + 0.05, 2.48, D + 0.05), e)
	m.box(Vector3(-W - 0.09, 2.48, -D - 0.09), Vector3(W + 0.09, 2.6, D + 0.09), e)
	# the counter ledge in front of the shutter
	m.box(Vector3(-0.82, 0.86, -D - 0.32), Vector3(0.82, 0.93, -D + 0.02), e)
	if lod == 0:
		for sx in [-0.7, 0.7]:
			m.box(Vector3(sx - 0.05, 0.6, -D - 0.12), Vector3(sx + 0.05, 0.86, -D), 0.008)
	# the shutter: corrugated slats between guide channels under its box, the bottom bar with two locks
	m.use("metal_painted", SHUTTER)
	var sx0 := -W + 0.22
	var sx1 := W - 0.22
	var z := -D + 0.04
	if lod == 0:
		# the slats: 76 mm ribs, each a flat valley, a slope out, a flat crest 18 mm proud and a slope back (the rolled
		# profile of a shutter slat, deep enough to cast its own shade line under the crest)
		var y := 0.24
		var rib := 0.076
		var prof := [[0.0, 0.0], [0.012, 0.0], [0.024, 0.018], [0.05, 0.018], [0.062, 0.0], [rib, 0.0]]
		while y + rib <= 1.9:
			for k in prof.size() - 1:
				var a: Array = prof[k]
				var b: Array = prof[k + 1]
				var ya := y + float(a[0])
				var yb := y + float(b[0])
				var za := z - float(a[1])
				var zb := z - float(b[1])
				var nrm := Vector3(0, zb - za, -(yb - ya)).normalized()
				m.face([Vector3(sx0, ya, za), Vector3(sx1, ya, za), Vector3(sx1, yb, zb), Vector3(sx0, yb, zb)], nrm)
			y += rib
		m.box(Vector3(sx0, 0.2, z - 0.03), Vector3(sx1, 0.25, z), 0.006)
		for lx in [-0.45, 0.45]:
			m.box(Vector3(lx - 0.04, 0.22, z - 0.07), Vector3(lx + 0.04, 0.3, z - 0.03), 0.005)
		for gx in [sx0, sx1]:
			m.box(Vector3(gx - 0.03, 0.2, z - 0.035), Vector3(gx + 0.03, 1.98, z + 0.01), 0.005)
	else:
		m.face([Vector3(sx0, 0.2, z - 0.01), Vector3(sx1, 0.2, z - 0.01), Vector3(sx1, 1.98, z - 0.01), Vector3(sx0, 1.98, z - 0.01)], Vector3.FORWARD)
	m.box(Vector3(sx0 - 0.03, 1.9, z - 0.13), Vector3(sx1 + 0.03, 1.98, z + 0.02), e * 0.5)
	if lod < 2:
		_bulkhead(m, lod)
	return m


## (P2-160) A bulkhead lamp on the lintel: a cast base plate on four screws, a frosted globe out from it, a wire guard
## of three bars over the globe; its conduit runs up under the eave.
static func _bulkhead(m: PM, lod: int) -> void:
	var c: Vector3 = LIGHTS[0]
	var wz := -D
	m.use("metal_painted", TRIM)
	m.box(Vector3(c.x - 0.075, c.y - 0.075, wz - 0.025), Vector3(c.x + 0.075, c.y + 0.075, wz), 0.006 if lod == 0 else 0.0)
	if lod == 0:
		for k in 3:
			var a := PI * 0.5 + TAU * float(k) / 3.0
			m.tube(PackedVector3Array([Vector3(c.x + cos(a) * 0.05, c.y + sin(a) * 0.05, wz - 0.025), Vector3(c.x + cos(a) * 0.054, c.y + sin(a) * 0.054, c.z - 0.005),
				Vector3(c.x, c.y, c.z - 0.04)]), 0.0035, 3, false)
		m.tube(PackedVector3Array([Vector3(c.x, c.y + 0.075, wz - 0.012), Vector3(c.x, H + 0.0, wz - 0.012)]), 0.008, 5, false)
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis(Vector3.RIGHT, -PI * 0.5), Vector3(c.x, c.y, wz - 0.025)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.046, 0.0), Vector2(0.048, 0.03), Vector2(0.036, 0.062), Vector2(0.0, 0.07)]), 10 if lod == 0 else 6, true)
	m.pop()


## A sloping eave round the box at height y: out `reach` metres, dropping `drop`, a fascia under its edge.
static func _eave(m: PM, y: float, reach: float, drop: float) -> void:
	var a := [Vector3(-W, y, -D), Vector3(W, y, -D), Vector3(W, y, D), Vector3(-W, y, D)]
	var b := [Vector3(-W - reach, y - drop, -D - reach), Vector3(W + reach, y - drop, -D - reach), Vector3(W + reach, y - drop, D + reach), Vector3(-W - reach, y - drop, D + reach)]
	var c := Vector3(0, y - 1.0, 0)
	for k in 4:
		var k2 := (k + 1) % 4
		# the sloping top, the fascia (4 cm) and the underside back to the wall
		m.face_out([a[k], a[k2], b[k2], b[k]], c)
		var b2: Vector3 = b[k2] + Vector3(0, -0.04, 0)
		var bk: Vector3 = b[k] + Vector3(0, -0.04, 0)
		m.face_out([b[k], b[k2], b2, bk], Vector3(0, y, 0))
		var w2: Vector3 = (a[k2] as Vector3) + Vector3(0, -drop - 0.06, 0)
		var wk: Vector3 = (a[k] as Vector3) + Vector3(0, -drop - 0.06, 0)
		m.face_out([bk, b2, w2, wk], Vector3(0, y + 1.0, 0))
