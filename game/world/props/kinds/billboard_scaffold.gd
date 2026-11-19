## Billboard on a steel scaffold (P2-156, plan PD-01 no. 17; Street View 05 of Netaji Subhash Marg, 2025-10): an empty
## hoarding frame 6 by 3 m, a box truss 1.2 m deep of 50 mm angle iron (the front grid that held the flex, a back face
## braced with diagonals, struts between them and across its ends), on a tubular steel mast 0.4 m round that stands
## 6.6 m on a bolted base plate and a concrete footing, a cross head under the frame, step bars up the mast, a grating
## walkway along the front with its brackets, and three flood lights on arms over the top. The last flex is torn:
## its upper part still laced over the west two thirds of the grid, faded to off white with the ghost of its print, and
## three torn strips caught on the bottom chord.
## Wear recipe (galvanised kinds that passed: road_sign, lamp_street_pole): the lattice is dull galvanised with rust
## running from every joint (runs strong) and soot from the road; the mast's paint is chalky grey, rubbed through where
## the climbers' feet go (hand band) and splashed at its foot; the footing carries road grime.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [60.0, 180.0, 500.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_galvanised": {"wear": 0.85, "contact": 0, "age": [3.0, 0.0, 0.95, 0.75]},
	"metal_painted": {"tone": Color("#8e9396"), "tone2": Color("#6a4a36"), "wear": 0.5, "contact": 1, "age": [4.0, 0.4, 0.7, 0.6], "marks": [0.0, 0.0, 1.5, 0.0]},
	"plastic_moulded": {"wear": 0.8, "contact": 0, "cull": false},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.7, "contact": 1, "age": [3.0, 0.3, 0.5, 0.7]},
}
const COLLISION := {"shape": "box", "size": [0.9, 6.6, 0.9], "centre": [0.0, 3.3, 0.6]}
## The frame: x from -HW to HW, y from Y0 to Y1, its front grid at z ZF and its back at ZB (the mast under the back).
const HW := 3.0
const Y0 := 6.6
const Y1 := 9.6
const ZF := -0.6
const ZB := 0.6
const LEG := 0.05
const T := 0.006
const MAST_R := 0.2
## The torn strips of flex left on the bottom chord: [x, width, length, tint].
const STRIPS := [[-2.2, 0.55, 1.1, Color("#d8d2bf")], [0.4, 0.35, 0.7, Color("#c9a948")], [1.9, 0.8, 1.6, Color("#d3ccb6")]]


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("concrete_precast")
	m.box(Vector3(-0.55, 0.0, ZB - 0.55), Vector3(0.55, 0.12, ZB + 0.55), 0.02 if lod < 2 else 0.0)
	_mast(m, lod)
	_frame(m, lod)
	if lod < 2:
		_walkway(m, lod)
		_lights(m, lod)
	if lod < 2:
		m.use("plastic_moulded")
		_flex(m, lod)
	if lod == 0:
		for s: Array in STRIPS:
			_strip(m, s)
	return m


## What is left of the last flex: the upper part of the sheet still laced to the front grid over its west two thirds,
## torn off in a ragged line below, sun faded to off white with the ghost of its print in blocks, sagging between the
## lacing points (a two sided sheet a step in front of the grid).
static func _flex(m: PM, lod: int) -> void:
	var nx: int = 8 if lod == 0 else 4
	var x0 := -HW + 0.06
	var x1 := 1.1
	var z := ZF - 0.045
	for i in nx:
		var u0 := float(i) / nx
		var u1 := float(i + 1) / nx
		var xa := lerpf(x0, x1, u0)
		var xb := lerpf(x0, x1, u1)
		# the torn edge: deep in the middle, high at the east end where it gave way
		var da := 1.1 + 0.9 * sin(u0 * 2.6) - u0 * 0.9 + 0.12 * sin(u0 * 23.0)
		var db := 1.1 + 0.9 * sin(u1 * 2.6) - u1 * 0.9 + 0.12 * sin(u1 * 23.0)
		var rows := 3 if lod == 0 else 1
		for j in rows:
			var t0 := float(j) / rows
			var t1 := float(j + 1) / rows
			var bow0 := 0.03 * sin(PI * t0)
			var bow1 := 0.03 * sin(PI * t1)
			var a := Vector3(xa, Y1 - 0.08 - da * t0, z - bow0)
			var b := Vector3(xb, Y1 - 0.08 - db * t0, z - bow0)
			var c := Vector3(xb, Y1 - 0.08 - db * t1, z - bow1)
			var d := Vector3(xa, Y1 - 0.08 - da * t1, z - bow1)
			# faded print: a red band along the top, a blue block, the rest bleached
			var col := Color("#d6d0bf")
			if j == 0 and i < 5:
				col = Color("#b8796a")
			elif j == 1 and i >= 2 and i <= 4:
				col = Color("#7f93ad")
			m.tint(col.darkened(0.05 * absf(sin(float(i) * 4.1 + float(j) * 2.3))))
			m.face([a, b, c, d], Vector3.FORWARD)


static func _mast(m: PM, lod: int) -> void:
	m.use("metal_painted")
	var n: int = [14, 8, 6][lod]
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.0, 0.0, ZB)))
	if lod < 2:
		m.box(Vector3(-0.36, 0.12, -0.36), Vector3(0.36, 0.15, 0.36), 0.008 if lod == 0 else 0.0)
		m.lathe(PackedVector2Array([Vector2(MAST_R + 0.06, 0.15), Vector2(MAST_R + 0.01, 0.35), Vector2(MAST_R, 0.4)]), n, true)
	m.prism(n, MAST_R, MAST_R, 0.4 if lod < 2 else 0.12, Y0 - 0.25, 0.0, true, 0.0, false)
	# the head: a flange and the cross head the frame sits on
	m.prism(n, MAST_R + 0.06, MAST_R + 0.06, Y0 - 0.25, Y0 - 0.2, 0.01 if lod == 0 else 0.0, true)
	m.pop()
	m.use("metal_galvanised")
	m.box(Vector3(-2.4, Y0 - 0.2, ZB - 0.12), Vector3(2.4, Y0, ZB + 0.12), 0.01 if lod == 0 else 0.0, true)
	if lod == 0:
		m.use("metal_painted")
		for c: Vector2 in [Vector2(-0.28, -0.28), Vector2(0.28, -0.28), Vector2(0.28, 0.28), Vector2(-0.28, 0.28)]:
			PP.bolt(m, Vector3(c.x, 0.15, ZB + c.y), Vector3.UP, 0.04, 0.03)
		# step bars up the mast, left and right in turn, from 2.4 m (out of reach) to the head
		var y := 2.4
		var k := 0
		while y < Y0 - 0.5:
			var sx := -1.0 if k % 2 == 0 else 1.0
			m.box(Vector3(sx * MAST_R - 0.01 if sx > 0 else -MAST_R - 0.2, y, ZB - 0.012), Vector3(MAST_R + 0.2 if sx > 0 else -MAST_R + 0.01, y + 0.024, ZB + 0.012), 0.004)
			y += 0.36
			k += 1


## The box truss: the front grid, the braced back, the struts between and the end bracing.
static func _frame(m: PM, lod: int) -> void:
	m.use("metal_galvanised")
	var xs := [-HW, -HW * 0.5, 0.0, HW * 0.5, HW]
	if lod == 2:
		for z: float in [ZF, ZB]:
			for y: float in [Y0, Y1 - 0.08]:
				m.box(Vector3(-HW, y, z - 0.04), Vector3(HW, y + 0.08, z + 0.04))
			for x: float in [-HW, HW]:
				m.box(Vector3(x - 0.04, Y0, z - 0.04), Vector3(x + 0.04, Y1, z + 0.04))
		return
	var mem := func(a: Vector3, b: Vector3, hint: Vector3) -> void:
		if lod == 0:
			PP.angle(m, a, b, LEG, T, hint)
		else:
			PP.bar(m, a, b, LEG, LEG, 0.0, hint)
	# the chords run past the corners by nothing: verticals stand between them
	for z: float in [ZF, ZB]:
		mem.call(Vector3(-HW, Y0, z), Vector3(HW, Y0, z), Vector3.BACK)
		mem.call(Vector3(-HW, Y1, z), Vector3(HW, Y1, z), Vector3.BACK)
	for x: float in xs:
		mem.call(Vector3(x, Y0 + LEG, ZF), Vector3(x, Y1 - LEG, ZF), Vector3.BACK)
		# struts front to back at the top and the bottom
		mem.call(Vector3(x, Y0 + LEG, ZF + LEG), Vector3(x, Y0 + LEG, ZB - LEG), Vector3.UP)
		mem.call(Vector3(x, Y1 - LEG, ZF + LEG), Vector3(x, Y1 - LEG, ZB - LEG), Vector3.UP)
	for x: float in [-HW, 0.0, HW]:
		mem.call(Vector3(x, Y0 + LEG, ZB), Vector3(x, Y1 - LEG, ZB), Vector3.FORWARD)
	if lod == 0:
		# the front grid's middle rail, which the flex was laced to
		mem.call(Vector3(-HW, (Y0 + Y1) * 0.5, ZF), Vector3(HW, (Y0 + Y1) * 0.5, ZF), Vector3.BACK)
	# the back's diagonals, alternating panel to panel, and one across each end
	for k in 4:
		var x0: float = xs[k]
		var x1: float = xs[k + 1]
		var up := k % 2 == 0
		mem.call(Vector3(x0, Y0 + 0.08 if up else Y1 - 0.08, ZB), Vector3(x1, Y1 - 0.08 if up else Y0 + 0.08, ZB), Vector3.FORWARD)
	for x: float in [-HW, HW]:
		mem.call(Vector3(x, Y0 + 0.08, ZF + 0.06), Vector3(x, Y1 - 0.08, ZB - 0.06), Vector3.RIGHT)


## The grating walkway along the front at the frame's foot, on three brackets, with a toe rail.
static func _walkway(m: PM, lod: int) -> void:
	m.use("metal_galvanised")
	m.box(Vector3(-HW, Y0 - 0.06, ZF - 0.65), Vector3(HW, Y0 - 0.025, ZF - 0.02), 0.005 if lod == 0 else 0.0, true)
	if lod == 0:
		m.box(Vector3(-HW, Y0 - 0.025, ZF - 0.66), Vector3(HW, Y0 + 0.07, ZF - 0.65), 0.0)
		for x: float in [-2.4, 0.0, 2.4]:
			PP.angle(m, Vector3(x, Y0 - 0.06, ZF - 0.6), Vector3(x, Y0 - 0.6, ZB - 0.1), LEG, T, Vector3.RIGHT)


## Three flood lights on arms over the top, turned down at the face.
static func _lights(m: PM, lod: int) -> void:
	for x: float in [-2.0, 0.0, 2.0]:
		m.use("metal_galvanised")
		m.tube(PackedVector3Array([Vector3(x, Y1, ZF + 0.02), Vector3(x, Y1 + 0.25, ZF - 0.2), Vector3(x, Y1 + 0.3, ZF - 0.85)]), 0.018, 5 if lod == 0 else 3, false)
		m.use("metal_painted")
		m.push(Transform3D(Basis(Vector3.RIGHT, deg_to_rad(-35.0)), Vector3(x, Y1 + 0.24, ZF - 0.95)))
		m.box(Vector3(-0.17, -0.05, -0.12), Vector3(0.17, 0.08, 0.12), 0.012 if lod == 0 else 0.0, true)
		m.pop()


## A torn strip of flex hanging from the bottom chord: a ribbon that twists and narrows to its torn end.
static func _strip(m: PM, s: Array) -> void:
	m.tint(s[3])
	var x: float = s[0]
	var w: float = s[1]
	var l: float = s[2]
	var steps := 4
	var prev := []
	for k in steps + 1:
		var t := float(k) / steps
		var hw := w * 0.5 * (1.0 - t * 0.55)
		var tw := t * 0.5
		var c := Vector3(x + sin(t * 2.0) * 0.05, Y0 - t * l, ZF - 0.01 - t * t * 0.12)
		var a := c + Vector3(-hw * cos(tw), 0.0, -hw * sin(tw))
		var b := c + Vector3(hw * cos(tw), 0.0, hw * sin(tw))
		if k > 0:
			var nrm := ((b - a).cross((prev[0] as Vector3) - a)).normalized()
			if nrm.z > 0.0:
				nrm = -nrm
			m.face([prev[0], prev[1], b, a], nrm)
		prev = [a, b]
