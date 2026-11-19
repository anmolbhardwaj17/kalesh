## Chandni Chowk heritage lamp post (P2-155, plan PD-01 no. 7; owner photos 01 and 02, 2026-11-14): a black cast iron
## post 4.5 m to its finial: a fluted base (sixteen flat flutes) on a plinth ring, a tapered round shaft with two rings
## and a collar, a ball and spike finial, and two swan-neck arms that curl out and down to east and west, each with a
## pendant lantern: a dark dome cap, a short hanger and a glass globe that glows warm white at night (the street
## lamp lens shader: dull by day). Cast iron in the library's dark painted metal: chips, rust runs and dust, rust at
## the foot. The arms hang the lanterns 0.82 m out, their foot 3.6 m over the paving.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [30.0, 90.0, 260.0]
const SHADOW := [true, true, false]
const OPTS := {"metal_painted_dark": {"wear": 0.6, "contact": 1, "age": [5.0, 0.35, 0.35, 0.3],
	# its wear recipe (round 3): shoes, carts and rickshaw wheels knock the fluted base to 0.3 m, and hands (people
	# lean on it, hold it, paste and tear notices) wear the coat through to primer and iron round 1.1 m
	"marks": [0.3, 0.0, 1.1, 0.0]}}
const COLLISION := {"shape": "capsule", "radius": 0.17, "height": 4.5}
## Where the lanterns hang (the globes' centres): the night lights of a scene, and their energy and reach.
const LIGHTS := [Vector3(-0.82, 3.62, 0.0), Vector3(0.82, 3.62, 0.0)]
const LIGHT := {"energy": 1.6, "range": 9.0}
const WARM := Color(1.0, 0.86, 0.64)


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("metal_painted_dark")
	var round_n: int = [14, 8, 6][lod]
	if lod == 0:
		# plinth ring, the fluted base, the neck into the shaft
		m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.17, 0.0), Vector2(0.17, 0.05), Vector2(0.155, 0.07), Vector2(0.125, 0.09)]), 16, false)
		# (round 3) the base and the collar under the arms are cast with round flutes, as the photo's posts are
		_fluted(m, 0.13, 0.116, 0.09, 0.4, 12, false)
		m.lathe(PackedVector2Array([Vector2(0.116, 0.4), Vector2(0.1, 0.44), Vector2(0.07, 0.47)]), 16, false)
		_fluted(m, 0.074, 0.064, 3.5, 3.68, 8)
		var shaft := PackedVector2Array([Vector2(0.07, 0.47), Vector2(0.062, 1.3), Vector2(0.075, 1.32), Vector2(0.075, 1.36), Vector2(0.06, 1.38),
			Vector2(0.052, 2.5), Vector2(0.066, 2.52), Vector2(0.066, 2.56), Vector2(0.05, 2.58), Vector2(0.046, 3.5),
			Vector2(0.046, 3.68), Vector2(0.045, 3.7), Vector2(0.045, 3.9), Vector2(0.07, 3.97), Vector2(0.074, 4.02), Vector2(0.06, 4.07),
			Vector2(0.02, 4.1), Vector2(0.012, 4.38), Vector2(0.0, 4.5)])
		m.lathe(shaft, round_n, true, 0.0, false)
	elif lod == 1:
		m.lathe(PackedVector2Array([Vector2(0.17, 0.0), Vector2(0.17, 0.06), Vector2(0.125, 0.09), Vector2(0.125, 0.4), Vector2(0.07, 0.47)]), 8, false)
		m.lathe(PackedVector2Array([Vector2(0.07, 0.47), Vector2(0.046, 3.5), Vector2(0.07, 3.6), Vector2(0.045, 3.9), Vector2(0.074, 4.0), Vector2(0.0, 4.5)]), round_n, true)
	else:
		m.lathe(PackedVector2Array([Vector2(0.15, 0.0), Vector2(0.12, 0.45), Vector2(0.05, 3.6), Vector2(0.0, 4.5)]), 4, false)
	# the two arms: out of the collar, up and over, curling down to the lantern hanger
	var arm_n: int = [6, 4, 3][lod]
	for sx: float in [-1.0, 1.0]:
		var pts := PackedVector3Array()
		var curve := [Vector2(0.04, 3.58), Vector2(0.18, 3.72), Vector2(0.32, 3.92), Vector2(0.5, 4.05), Vector2(0.68, 4.06), Vector2(0.78, 3.99), Vector2(0.82, 3.9), Vector2(0.82, 3.84)]
		var step := 1 if lod == 0 else 2
		for k in range(0, curve.size(), step):
			pts.append(Vector3(sx * (curve[k] as Vector2).x, (curve[k] as Vector2).y, 0.0))
		if lod > 0:
			pts.append(Vector3(sx * 0.82, 3.84, 0.0))
		m.tube(pts, 0.024, arm_n, false)
		if lod == 0:
			# the scroll under the arm: a small curl from the collar to the arm
			var sc := PackedVector3Array()
			for k in 7:
				var a := PI * (1.1 - 0.22 * k)
				sc.append(Vector3(sx * (0.2 + cos(a) * 0.09 * (1.0 - k * 0.08)), 3.62 + sin(a) * 0.09 * (1.0 - k * 0.08), 0.0))
			m.tube(sc, 0.012, 4, false)
		_lantern(m, Vector3(sx * 0.82, 0.0, 0.0), lod)
	return m


## A pendant lantern hanging at x (its globe centre at LANTERNS' height): the hanger, a dome cap with a finial knob,
## the globe in the lens material.
static func _lantern(m: PM, at: Vector3, lod: int) -> void:
	var n: int = [16, 10, 6][lod]
	m.use("metal_painted_dark")
	m.push(Transform3D(Basis.IDENTITY, at))
	if lod == 0:
		m.lathe(PackedVector2Array([Vector2(0.012, 3.76), Vector2(0.012, 3.85), Vector2(0.03, 3.86), Vector2(0.0, 3.89)]), 6, true)
	m.lathe(PackedVector2Array([Vector2(0.135, 3.7), Vector2(0.16, 3.705), Vector2(0.155, 3.72), Vector2(0.11, 3.75), Vector2(0.04, 3.775), Vector2(0.0, 3.78)]) if lod == 0 else PackedVector2Array([Vector2(0.16, 3.705), Vector2(0.11, 3.75), Vector2(0.0, 3.78)]), n, true, 0.0, false)
	m.use("emit_lamp_head", WARM)
	var g := PackedVector2Array()
	var rows: int = [6, 3, 2][lod]
	for k in rows + 1:
		var a := PI * 0.5 * float(k) / rows
		g.append(Vector2(0.135 * cos(a) + 0.0001, 3.7 - 0.16 * sin(a)))
	g.append(Vector2(0.0, 3.54))
	# the globe hangs under the cap: its profile runs down, so turn it into the outward order (bottom up)
	g.reverse()
	m.lathe(g, n, true, 0.0, false)
	m.pop()


## A fluted drum (cast iron): `n` round flutes between `r_out` (the fillets) and `r_in` (the bottom of each flute) from
## y0 to y1, each flute three facets with smooth normals across it, a flat ring closing its top and (`foot`) its foot.
static func _fluted(m: PM, r_out: float, r_in: float, y0: float, y1: float, n: int, foot := true) -> void:
	var ring := PackedVector2Array()
	for k in n * 4:
		var t := TAU * float(k) / (n * 4)
		# fillet, the flute's shoulder, its bottom, the other shoulder
		var r: float = [r_out, lerpf(r_out, r_in, 0.7), r_in, lerpf(r_out, r_in, 0.7)][k % 4]
		ring.append(Vector2(cos(t), sin(t)) * r)
	var cnt := ring.size()
	for k in cnt:
		var a := ring[k]
		var b := ring[(k + 1) % cnt]
		# a flute's normal turns across it: the side normals of the polygon, averaged at each point
		var na := _ring_normal(ring, k)
		var nb := _ring_normal(ring, (k + 1) % cnt)
		var i0 := m.vert(Vector3(a.x, y0, a.y), Vector3(na.x, 0.0, na.y), Vector2(float(k) * 0.01, -y0))
		var i1 := m.vert(Vector3(b.x, y0, b.y), Vector3(nb.x, 0.0, nb.y), Vector2(float(k + 1) * 0.01, -y0))
		var i2 := m.vert(Vector3(b.x, y1, b.y), Vector3(nb.x, 0.0, nb.y), Vector2(float(k + 1) * 0.01, -y1))
		var i3 := m.vert(Vector3(a.x, y1, a.y), Vector3(na.x, 0.0, na.y), Vector2(float(k) * 0.01, -y1))
		m.tri_i(i0, i1, i2)
		m.tri_i(i0, i2, i3)
	# the rings at the top and the foot, from the flutes in to the drum's core
	for y: float in ([y0, y1] if foot else [y1]):
		var up := 1.0 if y == y1 else -1.0
		for k in range(0, cnt, 2):
			var a := ring[k]
			var b := ring[(k + 1) % cnt]
			var c := ring[(k + 2) % cnt]
			m.face([Vector3(a.x, y, a.y), Vector3(b.x, y, b.y), Vector3(c.x, y, c.y), Vector3(0.0, y, 0.0)], Vector3(0, up, 0))


static func _ring_normal(ring: PackedVector2Array, k: int) -> Vector2:
	var cnt := ring.size()
	var p := ring[(k + cnt - 1) % cnt]
	var q := ring[(k + 1) % cnt]
	var d := (q - p).normalized()
	return Vector2(d.y, -d.x)
