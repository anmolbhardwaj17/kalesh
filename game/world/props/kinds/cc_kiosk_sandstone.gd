## Sandstone kiosk of the Chowk (P2-155, plan PD-01 no. 8; owner photos 03 and 07, 2026-11-14 and 18): a booth 2.0 by
## 1.5 m clad in the Chowk's red sandstone, 2.6 m to its parapet: a base course, raised panels on the sides and back,
## a chhajja (the sloping stone eave of old Delhi) on small brackets all round at 2.3 m, a flat roof slab with a
## cornice. (P2-313 round 2: the Chowk's kiosks are open by day, verifier round 1.) The front (-Z) is open: its steel
## rolling shutter rolled up into the shutter box between its guide channels, a stone counter front to 0.86 m under a
## stone counter ledge at 0.9 m, and behind it a booth 0.7 m deep: three steel shelves of packets, boxes and bottles on
## the back wall, strips of snack packets hanging inside the lintel, toffee tins on the ledge, a tube light under the
## ceiling (lit at night with the bulkhead lamp: the kiosk keeps a late trade). Kiosk owners paint the shutter; this one
## is the grey green of the photos, its paint chipped to rust; the stone dirty at its foot and streaked under the eave
## where the rain drips (the library's painted metal and stone with their age).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, true]
const OPTS := {
	"kit_stone": {"piece": [0.6, 0.3], "joint": 0.004, "wear": 0.55, "contact": 1, "age": [3.0, 0.35, 0.65, 0.6]},
	# (round 2: the shutter is rolled up and the stock on the shelves is painted too: a light age, no rust on packets)
	"metal_painted": {"wear": 0.3, "contact": 1, "age": [2.0, 0.15, 0.3, 0.35]},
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
## (P2-313 round 2) the booth's depth behind the front, its side walls and the packet colours (Delhi kiosk stock: chips,
## biscuits, soap, toffee, gutka strips: bright print on foil, a little faded in the shade)
const BOOTH := 0.72
const SIDE := 0.1
const PACKS := [Color("#9c4a40"), Color("#b99a4e"), Color("#4a6488"), Color("#5a7a4e"), Color("#b87a44"), Color("#6e4a66"),
	Color("#cdc8b8"), Color("#4a7a7c"), Color("#d6d2c6"), Color("#8a8478")]


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	var e := 0.015 if lod == 0 else 0.0
	# the body: base course, walls (the front wall is two piers and a lintel round the shutter opening)
	m.box(Vector3(-W - 0.04, 0.0, -D - 0.04), Vector3(W + 0.04, 0.2, D + 0.04), e)
	# the back of the booth, its side walls and ceiling (the booth itself is open to the front)
	m.box(Vector3(-W, 0.2, -D + BOOTH), Vector3(W, H + 0.14, D), e)
	for sx in [-1.0, 1.0]:
		m.box(Vector3(-W if sx < 0 else W - SIDE, 0.2, -D + 0.1), Vector3(-W + SIDE if sx < 0 else W, H + 0.14, -D + BOOTH), e)
	m.box(Vector3(-W + SIDE, 1.98, -D + 0.1), Vector3(W - SIDE, H + 0.14, -D + BOOTH), e, true, true)
	for sx in [-1.0, 1.0]:
		m.box(Vector3(sx * W - (0.22 if sx > 0 else 0.005), 0.2, -D), Vector3(sx * W + (0.005 if sx > 0 else 0.22), H, -D + 0.1), e)
	m.box(Vector3(-W + 0.22, 1.98, -D), Vector3(W - 0.22, H, -D + 0.1), e)
	# the counter front under the ledge
	m.box(Vector3(-W + 0.22, 0.2, -D), Vector3(W - 0.22, 0.86, -D + 0.08), e)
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
	# the shutter rolled up into its box over the opening, its guide channels down the piers
	m.use("metal_painted", SHUTTER)
	var sx0 := -W + 0.22
	var sx1 := W - 0.22
	var z := -D + 0.04
	if lod == 0:
		for gx in [sx0, sx1]:
			m.box(Vector3(gx - 0.03, 0.86, z - 0.035), Vector3(gx + 0.03, 1.84, z + 0.01), 0.005)
	m.box(Vector3(sx0 - 0.03, 1.84, z - 0.15), Vector3(sx1 + 0.03, 1.98, z + 0.02), e * 0.5, true)
	if lod < 2:
		_booth(m, lod)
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


## (P2-313 round 2) The open booth's stock (the kind's three slots only: painted steel shelves, the stock in tinted
## paint): three shelves on the back wall with rows of packets, boxes and
## bottles, strips of snack packets hanging inside the lintel, a row of toffee tins on the ledge, a tube light under the
## ceiling. The draws are fixed (one model for every kiosk), the colours from PACKS.
static func _booth(m: PM, lod: int) -> void:
	var zb := -D + BOOTH
	var x0 := -W + SIDE + 0.01
	var x1 := W - SIDE - 0.01
	var k := 0
	for sy: float in [1.02, 1.34, 1.66]:
		m.use("metal_painted", Color("#5b5f5c"))
		m.box(Vector3(x0, sy - 0.025, zb - 0.24), Vector3(x1, sy, zb), 0.0, true)
		if lod > 0:
			continue
		# a row of stock on the shelf: boxes and packets standing, now and then a bottle
		var x := x0 + 0.02
		while x < x1 - 0.1:
			var h := _h(k * 3 + int(sy * 10.0))
			var wd := 0.11 + 0.09 * _h(k * 5 + 1)
			var ht := 0.1 + 0.16 * _h(k * 7 + 2)
			var dp := 0.08 + 0.1 * _h(k * 11 + 3)
			if h < 0.22:
				m.use("metal_painted", PACKS[(k + 3) % PACKS.size()])
				m.push(Transform3D(Basis(), Vector3(x + 0.035, sy, zb - 0.12)))
				m.prism(6, 0.032, 0.018, 0.0, ht + 0.08)
				m.pop()
				wd = 0.07
			else:
				m.use("metal_painted", PACKS[k % PACKS.size()])
				m.box(Vector3(x, sy, zb - 0.04 - dp), Vector3(x + wd, sy + ht, zb - 0.04))
			x += wd + 0.012
			k += 1
	if lod > 0:
		return
	# strips of snack packets hanging inside the lintel, each packet a little puffed and turned
	for i in 5:
		var cx := -0.56 + 0.28 * float(i)
		var y := 1.93
		for j in 4:
			var c: Color = PACKS[(i * 3 + j * 5) % PACKS.size()]
			m.use("metal_painted", c)
			var tw := (_h(i * 13 + j) - 0.5) * 0.12
			m.push(Transform3D(Basis(Vector3.UP, tw), Vector3(cx, y, -D + 0.16)))
			m.box(Vector3(-0.055, -0.1, -0.01), Vector3(0.055, 0.0, 0.01), 0.0, true)
			m.pop()
			y -= 0.106
	# toffee tins on the ledge with coloured lids
	for i in 3:
		var jx := -0.42 + 0.42 * float(i)
		m.use("metal_painted", Color("#b9b6aa"))
		m.push(Transform3D(Basis(), Vector3(jx, 0.93, -D - 0.16)))
		m.prism(6, 0.06, 0.055, 0.0, 0.17)
		m.use("metal_painted", PACKS[(i * 2 + 1) % PACKS.size()])
		m.prism(6, 0.045, 0.045, 0.17, 0.2)
		m.pop()
	# the tube light under the ceiling, its batten
	m.use("metal_painted", TRIM)
	m.box(Vector3(-0.4, 1.94, -D + 0.24), Vector3(0.4, 1.98, -D + 0.28), 0.004)
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis(Vector3.BACK, -PI * 0.5), Vector3(0.0, 1.927, -D + 0.26)))
	m.prism(6, 0.013, 0.013, -0.38, 0.38, 0.0, true, 0.0, true, true)
	m.pop()


## A hash of an integer, 0..1 (the stock's fixed draws).
static func _h(i: int) -> float:
	return fposmod(sin(float(i) * 12.9898 + 1.3) * 43758.5453, 1.0)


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
