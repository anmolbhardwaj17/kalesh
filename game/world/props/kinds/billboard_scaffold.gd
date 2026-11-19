## Billboard on a steel scaffold (P2-156, plan PD-01 no. 17; Street View 05 of Netaji Subhash Marg, 2025-10): an empty
## hoarding frame 6 by 3 m, a box truss 1.2 m deep of 50 mm angle iron (the front grid that held the flex, a back face
## braced with diagonals, struts between them and across its ends), on a tubular steel mast 0.4 m round that stands
## 6.6 m on a bolted base plate and a concrete footing, a cross head under the frame, step bars up the mast, a grating
## walkway along the front with its brackets, and three flood lights on arms over the top. The last flex is torn:
## its upper part still laced over the west two thirds of the grid, faded to off white with the ghost of its print, and
## three torn strips caught on the bottom chord.
## Round 2 (critic: "the face is a flat smooth poster, no rust streaks, no torn flex"; reference photos "Bhagat Singh
## More in Bishnupur", Wikimedia Commons, 2026-11-12): the flex is its print (tools/assets/prop_faces_street.mjs
## `billboard_flex.png`: a jeweller's ad sun faded, rust run from every lacing hook, droppings, soot), laced to the top
## chord and billowing out between the hooks, its torn lower edge ragged and curling forward; its grey backing behind it;
## the catwalk has a guard rail on stanchions and toe board, so its close board (`head` in the props street) shows it.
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
	"plastic_moulded": {"tone2": Color("#8d8676"), "wear": 0.8, "contact": 0, "age": [4.0, 0.0, 0.6, 0.8]},
	"print_sign": {"wear": 0.85, "fade": 0.5, "sheen": 0.25, "tone2": Color("#8a8070")},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.7, "contact": 1, "age": [3.0, 0.3, 0.5, 0.7]},
}
const COLLISION := {"shape": "box", "size": [0.9, 6.6, 0.9], "centre": [0.0, 3.3, 0.6]}
const IMAGES := {"print_sign": "billboard_flex.png"}
## The frame: x from -HW to HW, y from Y0 to Y1, its front grid at z ZF and its back at ZB (the mast under the back).
const HW := 3.0
const Y0 := 6.6
const Y1 := 9.6
const ZF := -0.6
const ZB := 0.6
const LEG := 0.05
const T := 0.006
const MAST_R := 0.2
## What is left of the flex (its print, billboard_flex.png): from FX0 to FX1, from FTOP down FH at most.
const FX0 := -2.94
const FX1 := 1.16
const FTOP := 9.52
const FH := 2.05
const BACKING := Color("#bdb8aa")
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
		_flex(m, lod)
	if lod == 0:
		m.use("plastic_moulded")
		for s: Array in STRIPS:
			_strip(m, s)
	return m


## What is left of the last flex: the upper part of the sheet still laced to the top chord over its west two thirds,
## torn off in a ragged line below, billowing out between the lacing hooks (every 0.5 m) and curling forward at the torn
## edge; its print on the front (UVs from the sheet's own place in the picture), its grey backing a step behind.
static func _flex(m: PM, lod: int) -> void:
	var nx: int = 16 if lod == 0 else 5
	var rows := 5 if lod == 0 else 1
	var grid := []
	for j in rows + 1:
		var t := float(j) / rows
		var row := []
		for i in nx + 1:
			var u := float(i) / nx
			var x := lerpf(FX0, FX1, u)
			var d := _tear(u)
			var y := FTOP - d * t
			# billow between the hooks (deeper away from the chord), the torn edge curling out
			var hook := absf(sin(PI * (x - FX0) / 0.5))
			var z := ZF - 0.045 - (0.02 + 0.07 * hook) * sin(PI * minf(t * 1.4, 1.0)) - 0.16 * pow(t, 3.0) * (0.6 + 0.4 * sin(u * 9.0))
			# the picture reads left to right for someone facing the board (+X is their left)
			row.append([Vector3(x, y, z), Vector2(1.0 - u, (FTOP - y) / FH)])
		grid.append(row)
	for j in rows:
		for i in nx:
			var a: Array = grid[j][i]
			var b: Array = grid[j][i + 1]
			var c: Array = grid[j + 1][i + 1]
			var d: Array = grid[j + 1][i]
			m.use("print_sign")
			_quad_print(m, a, b, c, d)
			# the backing, 5 mm behind, facing the frame
			m.use("plastic_moulded", BACKING)
			var off := Vector3(0, 0, 0.005)
			m.face([(b[0] as Vector3) + off, (a[0] as Vector3) + off, (d[0] as Vector3) + off, (c[0] as Vector3) + off], Vector3.BACK)


## How far the sheet is torn down at u (0 to 1 across it): deep in the middle, high at the east end where it gave way,
## ragged.
static func _tear(u: float) -> float:
	return clampf(1.1 + 0.9 * sin(u * 2.6) - u * 0.9 + 0.12 * sin(u * 23.0) + 0.05 * sin(u * 61.0), 0.25, FH)


## A printed quad of the flex in two triangles (each its own normal: the sheet billows), corners [point, uv].
static func _quad_print(m: PM, a: Array, b: Array, c: Array, d: Array) -> void:
	for tri: Array in [[a, b, c], [a, c, d]]:
		var p0: Vector3 = (tri[0] as Array)[0]
		var p1: Vector3 = (tri[1] as Array)[0]
		var p2: Vector3 = (tri[2] as Array)[0]
		var n := (p1 - p0).cross(p2 - p0).normalized()
		if n.z > 0.0:
			n = -n
		var ids := []
		for v: Array in tri:
			ids.append(m.vert(v[0], n, v[1]))
		m.tri_i(ids[0], ids[1], ids[2])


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
			m.box(Vector3(sx * MAST_R - 0.01 if sx > 0 else -MAST_R - 0.2, y, ZB - 0.012), Vector3(MAST_R + 0.2 if sx > 0 else -MAST_R + 0.01, y + 0.024, ZB + 0.012), 0.0, true)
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
		# the guard rail: pipe stanchions on the toe board's line, a top rail and a knee rail
		var zr := ZF - 0.62
		for x: float in [-HW + 0.05, -1.0, 1.0, HW - 0.05]:
			m.tube(PackedVector3Array([Vector3(x, Y0 - 0.025, zr), Vector3(x, Y0 + 1.0, zr)]), 0.016, 4, true)
		for y: float in [Y0 + 0.5, Y0 + 1.0]:
			m.tube(PackedVector3Array([Vector3(-HW + 0.05, y, zr), Vector3(HW - 0.05, y, zr)]), 0.017, 4, false)
		# the grating's bearing bars along the walkway, 7.5 cm apart, standing proud of its plate
		var z := ZF - 0.6
		while z < ZF - 0.05:
			m.box(Vector3(-HW, Y0 - 0.025, z - 0.003), Vector3(HW, Y0 - 0.012, z + 0.003), 0.0, false)
			z += 0.075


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
			# its backing, 3 mm behind
			var o := -nrm * 0.003
			m.face([(prev[1] as Vector3) + o, (prev[0] as Vector3) + o, a + o, b + o], -nrm)
		prev = [a, b]
