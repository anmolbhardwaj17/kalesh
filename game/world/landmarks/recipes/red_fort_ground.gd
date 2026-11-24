## What the Red Fort stands in and on (P2-311 round 2, the verifier's round 1 report): the dry moat's retaining wall
## along the band the bake cut (tools/bake/landmarks/moat.ts, layout fact wall_from_moat: "a dry grass moat of 20 to
## 25 m with a 1 m red stone parapet"), the floodlights on the forecourt that light the barbican at night (night photo
## pd01_night_p1: a row of ground floods at the barbican's foot, the face bright low down and fading up), the lodges out
## on the open ground (ticket and security rooms) and the round drum of a bastion.
## Landmark frame: x east, z south, y up from the fort's foot; the kit's own winding rules (kit_mesh.gd).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Gate := preload("res://world/landmarks/recipes/red_fort_gate.gd")

## The retaining wall's inner face stands this far in from the band's edge (m): just past the bank the bake cuts
## (moat.ts MOAT_BANK_M 1.5), so the steep bank of the ground is behind it.
const FACE_IN := 1.65
## Its parapet (the sheet: about 1 m of red stone over the ground) and the paved ledge between it and the lawn.
const PARAPET_H := 0.95
const PARAPET_T := 0.45
const LEDGE_UP := 0.08
## An edge of the band this near a wall line runs under the wall's body: no retaining wall there.
const UNDER_WALL_M := 3.5
## A face runs on this far past each end, so faces meet at the band's corners (m).
const RUN_ON := 1.6
## The damp, darker band at the foot of the moat's walls (m).
const DAMP_M := 1.8
## The lodges: walls over the plinth (m), a single storey and its parapet; the fort's stone, dustier and lighter than
## round 1's dark brown (the verifier: "plain dark boxes").
const LODGE_H := 3.6
const LODGE := Color("#9a6656")
const LODGE_DARK := Color("#76493b")
const LODGE_LIGHT := Color("#ad7b67")
const DOOR_PAINT := Color("#4d5a4c")
## The floodlights: 6 m out from the lit face, at the two places the look's floodlight puts its lamps
## (stylised_b.gd `_floodlight`: the box's west side, 0.3 of its depth either side of its middle, 0.4 m up).
const FLOOD_OUT := 6.0
const FLOOD_SPREAD := 0.3
const HOUSING := Color("#3a3a38")
const LENS := Color("#fff1d6")


## The faceted drum of a round bastion: flat faces (round 1, the critic: fine vertical stripes on the smooth one, the
## stone's frame turning with the normal far from the frame's middle), a soot-dark foot to `foot`, the face leaning
## in from r to r * lean at the top, a flat top. `c` the middle of its foot.
static func drum(m: KitMesh, c: Vector3, r: float, foot: float, h: float, lean: float, lod: int, col: Color, dark: Color, cap: Color) -> void:
	var n := Parts.seg(lod, 24)
	var rings := [[-0.6, r, dark], [foot, r, dark], [foot, r, col], [h, r * lean, col]]
	for j in n:
		var a0 := TAU * j / n
		var a1 := TAU * (j + 1) / n
		var d0 := Vector3(cos(a0), 0, sin(a0))
		var d1 := Vector3(cos(a1), 0, sin(a1))
		var out := (d0 + d1).normalized()
		for k in [0, 2]:
			var lo: Array = rings[k]
			var hi: Array = rings[k + 1]
			Gate._q(m, c + d0 * float(lo[1]) + Vector3(0, float(lo[0]), 0), c + d1 * float(lo[1]) + Vector3(0, float(lo[0]), 0),
				c + d1 * float(hi[1]) + Vector3(0, float(hi[0]), 0), c + d0 * float(hi[1]) + Vector3(0, float(hi[0]), 0), out, lo[2])
	m.cap(KitMesh.ngon_poly(c, r * lean, n), c.y + h, cap)


## The retaining wall of the moat round every edge of its band but the ones under the wall: a stone face from below
## the bed to the parapet's top, darker and damp low down, the parapet with its coping, a paved ledge to the lawn, and
## a collider so nobody walks or drives off the edge. `runs` are the city wall's runs; `part_at` gives the part a point belongs to (the nearest stretch
## of wall). Level 3 draws nothing (the band is under the haze far off).
static func moat_walls(m: KitMesh, kit: Dictionary, runs: Array, lod: int, part_at: Callable) -> void:
	var moat: Variant = kit.get("moat")
	if not moat is Dictionary or lod >= 3:
		return
	var depth := float(moat.get("depthM", 0.0))
	# (the city wall's runs only: a barbican's loop stands on the forecourt, so the moat's end beside it gets its wall)
	var lines := []
	for run: Dictionary in runs:
		var pts: Array = run.pts
		for i in pts.size() - 1:
			lines.append([Vector2(float(pts[i][0]), float(pts[i][2])), Vector2(float(pts[i + 1][0]), float(pts[i + 1][2]))])
	var keep := m.part
	for ring: Array in moat.get("rings", []):
		var poly := PackedVector2Array()
		var ys := PackedFloat32Array()
		for q: Array in ring:
			poly.append(Vector2(float(q[0]), float(q[2])))
			ys.append(float(q[1]))
		var n := poly.size()
		if n < 3:
			continue
		for k in n:
			var a := poly[k]
			var b := poly[(k + 1) % n]
			var len := a.distance_to(b)
			if len < 0.3:
				continue
			var mid := (a + b) * 0.5
			var under := false
			for l: Array in lines:
				if Geometry2D.get_closest_point_to_segment(mid, l[0], l[1]).distance_to(mid) < UNDER_WALL_M:
					under = true
					break
			if under:
				continue
			var e := (b - a) / len
			var inn := Vector2(-e.y, e.x)
			if not Geometry2D.is_point_in_polygon(mid + inn * 0.3, poly):
				inn = -inn
			m.use(str(part_at.call(mid)))
			_retain(m, a - e * RUN_ON, b + e * RUN_ON, ys[k], ys[(k + 1) % n], inn, depth, lod)
	m.use(keep)


## One stretch of the retaining wall from a to b (the band's edge), `inn` into the moat, the ground ya to yb at the edge.
static func _retain(m: KitMesh, a: Vector2, b: Vector2, ya: float, yb: float, inn: Vector2, depth: float, lod: int) -> void:
	var n3 := Vector3(inn.x, 0, inn.y)
	var bed := minf(ya, yb) - depth - 0.8
	var at := func(p: Vector2, off: float, y: float) -> Vector3:
		return Vector3(p.x + inn.x * off, y, p.y + inn.y * off)
	# the face into the moat: its damp foot, then the coursed stone to the parapet's top
	var damp := minf(ya, yb) - depth + DAMP_M
	Gate._q(m, at.call(a, FACE_IN, bed), at.call(b, FACE_IN, bed), at.call(b, FACE_IN, damp), at.call(a, FACE_IN, damp), n3, Gate.RED_DARK)
	Gate._q(m, at.call(a, FACE_IN, damp), at.call(b, FACE_IN, damp), at.call(b, FACE_IN, yb + PARAPET_H), at.call(a, FACE_IN, ya + PARAPET_H), n3, Gate.RED)
	# the parapet's outer face over the ledge, its coping, the ledge and its lip at the lawn
	var po := FACE_IN - PARAPET_T
	Gate._q(m, at.call(a, po, ya + LEDGE_UP), at.call(b, po, yb + LEDGE_UP), at.call(b, po, yb + PARAPET_H), at.call(a, po, ya + PARAPET_H), -n3, Gate.RED)
	var trim := m.part
	m.use(trim, "lodge")
	Gate._q(m, at.call(a, po - 0.05, ya + PARAPET_H), at.call(b, po - 0.05, yb + PARAPET_H), at.call(b, FACE_IN + 0.05, yb + PARAPET_H + 0.1), at.call(a, FACE_IN + 0.05, ya + PARAPET_H + 0.1), Vector3.UP, Gate.RED_LIGHT)
	Gate._q(m, at.call(a, -0.05, ya + LEDGE_UP), at.call(b, -0.05, yb + LEDGE_UP), at.call(b, po, yb + LEDGE_UP), at.call(a, po, ya + LEDGE_UP), Vector3.UP, Gate.RED_LIGHT.darkened(0.06))
	Gate._q(m, at.call(a, -0.05, ya - 0.4), at.call(b, -0.05, yb - 0.4), at.call(b, -0.05, yb + LEDGE_UP), at.call(a, -0.05, ya + LEDGE_UP), -n3, Gate.RED_DARK)
	m.use(trim)
	if m.collide:
		var c := (a + b) * 0.5 + inn * (FACE_IN - PARAPET_T * 0.5)
		var top := maxf(ya, yb) + PARAPET_H
		m.solid(Vector3(c.x, (top + bed) * 0.5, c.y), Vector3(a.distance_to(b), top - bed, PARAPET_T), atan2(-(b - a).y, (b - a).x))


## True when p (x, z) lies in the moat's band.
static func in_moat(kit: Dictionary, p: Vector2) -> bool:
	var moat: Variant = kit.get("moat")
	if not moat is Dictionary:
		return false
	for ring: Array in moat.get("rings", []):
		var poly := PackedVector2Array()
		for q: Array in ring:
			poly.append(Vector2(float(q[0]), float(q[2])))
		if Geometry2D.is_point_in_polygon(p, poly):
			return true
	return false


## The two floodlights of a lit part (its box `lo` to `hi`, landmark frame): ground lamps on short concrete plinths
## at the places the look lights it from (`_floodlight`), tilted up at the box's middle, their lenses drawn in the glow
## material. `ground` is the forecourt's level there. Level 2 and on: none.
static func floods(m: KitMesh, lo: Vector3, hi: Vector3, ground: float, lod: int) -> void:
	if lod >= 2:
		return
	var c := (lo + hi) * 0.5
	var size := hi - lo
	var target := Vector3(c.x, lo.y + size.y * 0.6, c.z)
	var keep := m.part
	var mat := m.mat
	for side: float in [-1.0, 1.0]:
		var p := Vector3(lo.x - FLOOD_OUT, ground, c.z + side * size.z * FLOOD_SPREAD)
		for dz: float in [-0.9, 0.0, 0.9]:
			var q := p + Vector3(0, 0, dz)
			m.use(keep, "matte")
			m.box(q + Vector3(0, 0.12, 0), Vector3(0.7, 0.4, 0.55), Color("#8d8a82"))
			m.use(keep, "metal")
			var aim := (target - (q + Vector3(0, 0.5, 0))).normalized()
			var basis := Basis.looking_at(aim, Vector3.UP)
			m.push(Transform3D(basis, q + Vector3(0, 0.55, 0)))
			m.box(Vector3(0, 0, 0.05), Vector3(0.5, 0.36, 0.22), HOUSING, 0.0, false, false)
			m.box(Vector3(0, -0.24, 0.05), Vector3(0.08, 0.14, 0.08), HOUSING, 0.0, false, false)
			m.use(keep, "glow")
			Gate._q(m, Vector3(-0.21, -0.14, -0.065), Vector3(0.21, -0.14, -0.065), Vector3(0.21, 0.14, -0.065), Vector3(-0.21, 0.14, -0.065), Vector3(0, 0, -1), LENS)
			m.pop()
	m.use(keep, mat)


## A lodge on the open ground outside the fort (a ticket or security room): a single storey of dusty sandstone on a
## plinth, a chhajja band, a plain parapet, and on its long faces bays of barred windows in arched
## frames with a pair of painted iron doors in the middle of the longest face (round 1: "plain dark boxes"). Not drawn
## far off (level 2 on).
static func lodge(m: KitMesh, b: Dictionary, lod: int) -> void:
	if lod >= 2:
		return
	var poly := Gate._poly(b.ring)
	if poly.size() < 3:
		return
	var keep := m.part
	m.use(keep, "lodge")
	var y0 := float(b.base) - 1.0
	var foot := float(b.top) + 0.5
	var top := foot + LODGE_H
	var plinth := Geometry2D.offset_polygon(poly, 0.25)
	if plinth.size() == 1:
		m.prism(plinth[0], y0, foot, LODGE_DARK, LODGE_LIGHT.darkened(0.05))
	else:
		m.prism(poly, y0, foot, LODGE_DARK, Color(0, 0, 0, 0))
	m.prism(poly, foot, top, LODGE, LODGE_LIGHT.darkened(0.12))
	var area := KitMesh._area(poly)
	var longest := 0.0
	for k in poly.size():
		longest = maxf(longest, poly[k].distance_to(poly[(k + 1) % poly.size()]))
	for k in poly.size():
		var a2 := poly[k]
		var b2 := poly[(k + 1) % poly.size()]
		var len := a2.distance_to(b2)
		if len < 2.5:
			continue
		var d := (b2 - a2) / len
		var o2 := Vector2(d.y, -d.x) if area > 0.0 else Vector2(-d.y, d.x)
		var o := Vector3(o2.x, 0, o2.y)
		# a plain parapet with its coping (kanguras on 47 small rooms cost the fort's parts 27,000 triangles)
		var yaw := atan2(-d.y, d.x)
		var mid := Vector3((a2.x + b2.x) * 0.5, top, (a2.y + b2.y) * 0.5)
		m.box(mid + Vector3(0, 0.39, 0) - o * 0.12, Vector3(len, 0.78, 0.26), LODGE, yaw, false, false)
		m.box(Vector3((a2.x + b2.x) * 0.5, top - 0.9, (a2.y + b2.y) * 0.5) + o * 0.3, Vector3(len, 0.22, 0.6), LODGE_LIGHT, yaw, false, false)
		if lod == 0 and len > 6.0:
			var lb := Basis(Vector3.UP, yaw)
			if (lb * Vector3(0, 0, -1)).dot(o) < 0.0:
				lb = Basis(Vector3.UP, yaw + PI)
			var na := maxi(1, int(len / 4.2))
			var door := na / 2 if absf(len - longest) < 0.01 else -1
			for i in na:
				var pa := a2.lerp(b2, (i + 0.5) / float(na))
				m.push(Transform3D(lb, Vector3(pa.x, foot + 0.15, pa.y)))
				if i == door:
					# a pair of painted iron doors in an arched frame: two leaves a hand proud of the dark opening, a
					# meeting line between them (the jali fanlight of the metro lodge's doors cost 400 triangles a room)
					Parts.blind_arch(m, 0.0, 0.0, 1.9, 2.3, 0.9, lod, LODGE_LIGHT, Parts.SHADOW, 0.07)
					m.use(keep, "paint")
					for side: float in [-1.0, 1.0]:
						var x0 := side * 0.02
						var x1 := side * 0.9
						Gate._q(m, Vector3(minf(x0, x1), 0.02, -0.05), Vector3(maxf(x0, x1), 0.02, -0.05), Vector3(maxf(x0, x1), 2.25, -0.05), Vector3(minf(x0, x1), 2.25, -0.05), Vector3(0, 0, -1), DOOR_PAINT.darkened(0.04 * (side + 1.0)))
						Gate._q(m, Vector3(minf(x0, x1) + 0.08, 0.12, -0.055), Vector3(maxf(x0, x1) - 0.08, 0.12, -0.055), Vector3(maxf(x0, x1) - 0.08, 0.32, -0.055), Vector3(minf(x0, x1) + 0.08, 0.32, -0.055), Vector3(0, 0, -1), DOOR_PAINT.darkened(0.3))
					m.use(keep, "lodge")
				else:
					# a barred window in an arched frame: the frame, the dark opening over a sill and three iron bars (flat
					# strips: 47 rooms of boxed bars took the fort's wall parts over the hero rule's 25,000 triangles)
					Parts.blind_arch(m, 0.0, 0.0, 1.8, 1.9, 0.8, lod, LODGE_LIGHT, LODGE.darkened(0.08), 0.07)
					Gate._q(m, Vector3(-0.5, 1.0, -0.03), Vector3(0.5, 1.0, -0.03), Vector3(0.5, 2.1, -0.03), Vector3(-0.5, 2.1, -0.03), Vector3(0, 0, -1), Color("#2b2420"))
					Gate._q(m, Vector3(-0.6, 1.0, -0.17), Vector3(0.6, 1.0, -0.17), Vector3(0.6, 1.0, 0.0), Vector3(-0.6, 1.0, 0.0), Vector3.UP, LODGE_LIGHT)
					Gate._q(m, Vector3(-0.6, 0.92, -0.17), Vector3(0.6, 0.92, -0.17), Vector3(0.6, 1.0, -0.17), Vector3(-0.6, 1.0, -0.17), Vector3(0, 0, -1), LODGE_LIGHT.darkened(0.08))
					m.use(keep, "metal")
					for bx: float in [-0.3, 0.0, 0.3]:
						Gate._q(m, Vector3(bx - 0.014, 1.0, -0.07), Vector3(bx + 0.014, 1.0, -0.07), Vector3(bx + 0.014, 2.1, -0.07), Vector3(bx - 0.014, 2.1, -0.07), Vector3(0, 0, -1), Color("#2f2c29"))
					m.use(keep, "lodge")
				m.pop()
	m.use(keep)
