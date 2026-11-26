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
const FloodLight := preload("res://world/landmarks/flood_light.gd")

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
## round 1's dark brown (the verifier: "plain dark boxes"), as greyed as the fort's own (P2-316, red_fort_gate.gd RED).
const LODGE_H := 3.6
## (P2-364: warmed and lifted with the fort's stone, red_fort_gate.gd LIFT)
const LODGE := Color("#6a4e4b")
const LODGE_DARK := Color("#543e3c")
const LODGE_LIGHT := Color("#765a56")
const DOOR_PAINT := Color("#4d5a4c")
## The forecourt's floodlights: 6 m out from the lit face, 0.3 of the part's depth either side of its middle (gate_lamps).
const FLOOD_OUT := 6.0
const FLOOD_SPREAD := 0.3
## How far the forecourt's floods reach (m: the barbican's face 6 to 20 m off, the gate 45 m on, never lit by them),
## and the courtyard's floods in front of the gate: from COURT_OUT m out of its front, COURT_SPREAD of its width either
## side of its middle, reaching its face's head over the barbican.
const FOOT_RANGE := 30.0
const COURT_OUT := 9.0
const COURT_SPREAD := 0.22
const COURT_RANGE := 48.0
const HOUSING := Color("#3a3a38")
const LENS := Color("#fff1d6")


## The faceted drum of a round bastion: flat faces (round 1, the critic: fine vertical stripes on the smooth one, the
## stone's frame turning with the normal far from the frame's middle), a soot-dark foot to `foot`, the face leaning
## in from r to r * lean at the top, a flat top. `c` the middle of its foot.
static func drum(m: KitMesh, c: Vector3, r: float, foot: float, h: float, lean: float, lod: int, col: Color, dark: Color, cap: Color) -> void:
	var n := Parts.seg(lod, 24)
	# (P2-316: the foot in the same stone, its damp drawn by the stone's weathering from the drum's foot and crest;
	# `dark` stays for the far levels, which have no weathering)
	var low: Color = col.lerp(dark, 0.5) if lod >= 1 else col
	var rings := [[-0.6, r, low], [foot, r, low], [foot, r, col], [h, r * lean, col]]
	m._foot = (m.xf * c).y
	m._top = (m.xf * (c + Vector3(0, h, 0))).y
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
	m._foot = NAN
	m._top = NAN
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
	# (P2-316: one stone from the bed to the parapet, the damp drawn by its weathering from the bed and the coping)
	m._foot = minf(ya, yb) - depth
	m._top = minf(ya, yb) + PARAPET_H
	Gate._q(m, at.call(a, FACE_IN, bed), at.call(b, FACE_IN, bed), at.call(b, FACE_IN, damp), at.call(a, FACE_IN, damp), n3, Gate.RED)
	Gate._q(m, at.call(a, FACE_IN, damp), at.call(b, FACE_IN, damp), at.call(b, FACE_IN, yb + PARAPET_H), at.call(a, FACE_IN, ya + PARAPET_H), n3, Gate.RED)
	m._foot = NAN
	m._top = NAN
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


## The lamps that light a gate's part at night (P2-316), landmark frame: [{p, at, range, angle, energy, court}].
## Its box `lo` to `hi` (the gate faces west, -x, as the look's default lamps assumed), `ground` the forecourt's level.
## - Three groups of ground floods on the forecourt, 6 m out from the barbican's face, at its middle and 0.3 of the
##   box's depth either side (round 2's places), aimed low at the face (the photo's even wash); their reach ends short
##   of the gate.
## - Where the barbican leaves a courtyard in front of the gate (`barbican` its footprint), two floods there a third of
##   the gate's width either side of its middle, aimed up at its face over the barbican's crest: the photo's lit gate.
static func gate_lamps(lo: Vector3, hi: Vector3, ground: float, g: Dictionary, barbican: PackedVector2Array) -> Array:
	var out := []
	var c := (lo + hi) * 0.5
	var size := hi - lo
	for side: float in [-1.0, 0.0, 1.0]:
		var p := Vector3(lo.x - FLOOD_OUT, ground, c.z + side * size.z * FLOOD_SPREAD)
		out.append({"p": p + Vector3(0, 0.55, 0), "at": Vector3(lo.x + 3.0, ground + 5.0, p.z), "range": FOOT_RANGE, "angle": 58.0, "energy": 8.5 / Gate.LIFT / Gate.RED_UP, "court": false, "foot": p})
	if barbican.size() < 3:
		return out
	var f: Vector2 = g.front
	var n: Vector2 = g.out
	var along := Vector2(-n.y, n.x)
	var face := float(g.h) + Gate.FACE_OVER * float(g.scale)
	for side: float in [-1.0, 1.0]:
		var d := COURT_OUT
		while d < 30.0:
			var q := f + n * d + along * side * float(g.w) * COURT_SPREAD
			if not Geometry2D.is_point_in_polygon(q, barbican):
				var p := Vector3(q.x, ground, q.y)
				var t := Vector3(f.x, ground + face * 0.62, f.y) + Vector3(along.x, 0, along.y) * side * float(g.w) * 0.2
				out.append({"p": p + Vector3(0, 0.55, 0), "at": t, "range": COURT_RANGE, "angle": 38.0, "energy": 9.0 / Gate.LIFT / Gate.RED_UP, "court": true, "foot": p})
				break
			d += 1.0
	return out


## A ground flood on a short concrete plinth (lamp `l` of gate_lamps), its housing turned to where it aims, its lens
## drawn in the glow material. Leaves the part on its material.
static func lamp(m: KitMesh, l: Dictionary) -> void:
	var keep := m.part
	var mat := m.mat
	var q: Vector3 = l.foot
	var target: Vector3 = l.at
	# (P2-441) the stretch of face it lights, along the face either side of its aim (the face's foot under the target)
	var side := Vector3(target.x - q.x, 0.0, target.z - q.z).normalized().cross(Vector3.UP)
	FloodLight.note_face(m, Vector3(target.x, q.y, target.z) - side * 4.0, Vector3(target.x, q.y, target.z) + side * 4.0)
	var group: Array = [-0.9, 0.0, 0.9] if not l.court else [-0.6, 0.6]
	for dz: float in group:
		var qq := q + Vector3(0, 0, dz)
		m.use(keep, "matte")
		m.box(qq + Vector3(0, 0.12, 0), Vector3(0.7, 0.4, 0.55), Color("#8d8a82"))
		m.use(keep, "metal")
		var aim := (target - (qq + Vector3(0, 0.5, 0))).normalized()
		var basis := Basis.looking_at(aim, Vector3.UP)
		m.push(Transform3D(basis, qq + Vector3(0, 0.55, 0)))
		m.box(Vector3(0, 0, 0.05), Vector3(0.5, 0.36, 0.22), HOUSING, 0.0, false, false)
		m.box(Vector3(0, -0.24, 0.05), Vector3(0.08, 0.14, 0.08), HOUSING, 0.0, false, false)
		m.use(keep, "glow")
		Gate._q(m, Vector3(-0.21, -0.14, -0.065), Vector3(0.21, -0.14, -0.065), Vector3(0.21, 0.14, -0.065), Vector3(-0.21, 0.14, -0.065), Vector3(0, 0, -1), LENS)
		# (P2-441) its glare and spill (flood_light.gd)
		# (round 2) one spill for the plinth's group, on its middle housing
		FloodLight.note_fitting(m, m.xf * Vector3(0, 0, -0.065), (m.xf.basis * Vector3(0, 0, -1)).normalized(), 1, Vector2(target.x - qq.x, target.z - qq.z).length(), float(group.size()) if dz == group[int(group.size() * 0.5)] else 0.0)
		m.pop()
	m.use(keep, mat)


## (P2-164) The ground floods along one piece of the city wall's outer foot (a to b, ground points, `out2` away from the
## fort), one every `every` metres of the walked wall, 1.4 m out from the foot of the batter (`out_foot` out from the
## wall line), aimed at the face 7 m up; (P2-441) the piece's outer face noted as washed (flood_light.gd).
static func wall_floods(m: KitMesh, a: Vector3, b: Vector3, h: float, out2: Vector2, walked: Dictionary, out_foot: float, every: float) -> void:
	var o := Vector3(out2.x, 0, out2.y)
	FloodLight.note_face(m, a + o * out_foot, b + o * out_foot)
	var len := Vector2(a.x, a.z).distance_to(Vector2(b.x, b.z))
	var next: float = walked.get("flood", every * 0.5)
	var start := float(walked.m) - len
	# (a stretch left out by a gate walked on without floods)
	while next < start:
		next += every
	while next <= float(walked.m):
		var t := (next - start) / maxf(len, 0.01)
		var p := a.lerp(b, t)
		var foot := p + o * (out_foot + 1.4)
		wall_flood(m, foot, p + o * (out_foot * 0.5) + Vector3.UP * minf(7.0, h * 0.4))
		next += every
	walked["flood"] = next


## (P2-164) A ground flood at the foot of the city wall (the wall's own floods, lit by the wall's wash, lib_surface
## `flood`): a low concrete block with one housing turned up at the face, its lens drawn in the glow material. `foot`
## on the ground, `target` the point of the face it aims at. Leaves the part on its material.
static func wall_flood(m: KitMesh, foot: Vector3, target: Vector3) -> void:
	var keep := m.part
	var mat := m.mat
	m.use(keep, "matte")
	m.box(foot + Vector3(0, 0.1, 0), Vector3(0.6, 0.32, 0.6), Color("#8d8a82"))
	m.use(keep, "metal")
	var aim := (target - (foot + Vector3(0, 0.4, 0))).normalized()
	m.push(Transform3D(Basis.looking_at(aim, Vector3.UP), foot + Vector3(0, 0.4, 0)))
	# (the housing sits on the block: no stem, the wall parts keep under the hero rule's 25,000 triangles)
	m.box(Vector3(0, 0, 0.05), Vector3(0.46, 0.32, 0.2), HOUSING, 0.0, false, false)
	m.use(keep, "glow")
	Gate._q(m, Vector3(-0.19, -0.12, -0.055), Vector3(0.19, -0.12, -0.055), Vector3(0.19, 0.12, -0.055), Vector3(-0.19, 0.12, -0.055), Vector3(0, 0, -1), LENS)
	# (P2-441) its glare and spill (flood_light.gd)
	FloodLight.note_fitting(m, m.xf * Vector3(0, 0, -0.055), (m.xf.basis * Vector3(0, 0, -1)).normalized(), 0, Vector2(target.x - foot.x, target.z - foot.z).length())
	m.pop()
	m.use(keep, mat)


## The plinth and the chhajja band of a range of touching lodges (`rooms`, P2-316 round 2): one plinth and one band
## round their joined outline, at the level of the highest room's ground (a room's own, at its own level, ended in a
## stub and a slanted wedge where it met the next; the default square join cut every outside corner on a slant).
## Mitred corners; the band a slab 0.6 m proud of the walls with its underside, its middle hidden inside the rooms.
## Returns the rooms' floor level (NAN: no rooms, or level 2 on, where lodges are not drawn).
static func lodge_range(m: KitMesh, rooms: Array, lod: int) -> float:
	if lod >= 2 or rooms.is_empty():
		return NAN
	var foot := -INF
	var y0 := INF
	var outline: Array = []
	for b: Dictionary in rooms:
		var poly := Gate._poly(b.ring)
		if poly.size() < 3:
			continue
		foot = maxf(foot, float(b.top) + 0.5)
		y0 = minf(y0, float(b.base) - 1.0)
		outline.append(poly)
	if outline.is_empty():
		return NAN
	var keep := m.part
	m.use(keep, "lodge")
	var top := foot + LODGE_H
	for ring: PackedVector2Array in _joined(outline, 0.25):
		m.prism(ring, y0, foot, LODGE_DARK, LODGE_LIGHT.darkened(0.05))
	for ring: PackedVector2Array in _joined(outline, 0.6):
		m.prism(ring, top - 1.01, top - 0.79, LODGE_LIGHT, LODGE_LIGHT, false)
		m.cap(ring, top - 1.01, LODGE_LIGHT.darkened(0.1), false)
	m.use(keep)
	return foot


## The outlines `polys` each grown by `by` metres with mitred corners, joined where they meet (outer rings only).
static func _joined(polys: Array, by: float) -> Array:
	var out: Array = []
	for poly: PackedVector2Array in polys:
		var grown := Geometry2D.offset_polygon(poly, by, Geometry2D.JOIN_MITER)
		if not grown.is_empty():
			out.append(grown[0])
	var merged := true
	while merged and out.size() > 1:
		merged = false
		for i in out.size():
			for j in range(i + 1, out.size()):
				var u := Geometry2D.merge_polygons(out[i], out[j])
				var outer: Array = []
				for g: PackedVector2Array in u:
					# (a hole of the union winds the other way)
					if Geometry2D.is_polygon_clockwise(g) == Geometry2D.is_polygon_clockwise(out[i]):
						outer.append(g)
				if outer.size() == 1:
					out[i] = outer[0]
					out.remove_at(j)
					merged = true
					break
			if merged:
				break
	return out


## A lodge on the open ground outside the fort (a ticket or security room): a single storey of dusty sandstone on a
## plinth, a chhajja band, a plain parapet, and on its long faces bays of barred windows in arched
## frames with a pair of painted iron doors in the middle of the longest face (round 1: "plain dark boxes"). Not drawn
## far off (level 2 on). It stands on its range's plinth at `foot` (lodge_range).
static func lodge(m: KitMesh, b: Dictionary, lod: int, foot := NAN) -> void:
	if lod >= 2:
		return
	var poly := Gate._poly(b.ring)
	if poly.size() < 3:
		return
	var keep := m.part
	m.use(keep, "lodge")
	if is_nan(foot):
		foot = float(b.top) + 0.5
	var top := foot + LODGE_H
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
		if lod == 0 and len > 6.0:
			var lb := Basis(Vector3.UP, yaw)
			if (lb * Vector3(0, 0, -1)).dot(o) < 0.0:
				lb = Basis(Vector3.UP, yaw + PI)
			# (a bay every 5 m: the windows' sills, frames and glass, P2-316, cost a bay twice its old triangles)
			var na := maxi(1, int(len / 5.0))
			var door := na / 2 if absf(len - longest) < 0.01 else -1
			for i in na:
				var pa := a2.lerp(b2, (i + 0.5) / float(na))
				# (the bay stands on the plinth: 15 cm up, its jambs hung over a gap of shadow at 3 m, P2-316 round 2)
				m.push(Transform3D(lb, Vector3(pa.x, foot, pa.y)))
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
					# a window in an arched frame (P2-316, the verifier: "a flat black rectangle with a clipped sill stub")
					Parts.blind_arch(m, 0.0, 0.0, 1.8, 1.9, 0.8, lod, LODGE_LIGHT, LODGE.darkened(0.08), 0.07)
					_window(m, keep)
					m.use(keep, "lodge")
				m.pop()
	m.use(keep)


## A lodge window in the frame of its arch (y up from the plinth's top, -z out of the wall), as the ticket and guard
## rooms of the dated photos have them: a dressed stone sill proud of the wall with its ends, a painted timber frame
## with two glazed casements (their meeting stiles and a glazing bar each), glass that takes the sky (the room's dark
## behind it), and three iron bars in front. Flat faces where only the front shows (the fort's parts keep the
## hero rule's 25,000 triangles); the sill a box. Leaves the part on "lodge".
static func _window(m: KitMesh, keep: String) -> void:
	var x0 := -0.52
	var x1 := 0.52
	var y0 := 1.0
	var y1 := 2.12
	var n := Vector3(0, 0, -1)
	# the glass of the two casements (the meeting stiles drawn over it)
	m.use(keep, "glass")
	Gate._q(m, Vector3(x0, y0 + 0.06, -0.04), Vector3(x1, y0 + 0.06, -0.04), Vector3(x1, y1, -0.04), Vector3(x0, y1, -0.04), n, Color("#6d7a80"))
	# the painted timber: the outer frame, the meeting stiles and a glazing bar across each leaf
	m.use(keep, "paint")
	var paint := DOOR_PAINT.darkened(0.05)
	var fz := -0.065
	for r: Array in [[x0 - 0.06, y0, x1 + 0.06, y0 + 0.06], [x0 - 0.06, y1, x1 + 0.06, y1 + 0.06], [x0 - 0.06, y0 + 0.06, x0, y1], [x1, y0 + 0.06, x1 + 0.06, y1]]:
		Gate._q(m, Vector3(r[0], r[1], fz), Vector3(r[2], r[1], fz), Vector3(r[2], r[3], fz), Vector3(r[0], r[3], fz), n, paint)
	Gate._q(m, Vector3(-0.04, y0 + 0.06, -0.06), Vector3(0.04, y0 + 0.06, -0.06), Vector3(0.04, y1, -0.06), Vector3(-0.04, y1, -0.06), n, paint)
	var gy := y0 + (y1 - y0) * 0.62
	Gate._q(m, Vector3(x0, gy - 0.02, -0.05), Vector3(x1, gy - 0.02, -0.05), Vector3(x1, gy + 0.02, -0.05), Vector3(x0, gy + 0.02, -0.05), n, paint.darkened(0.08))
	# the iron bars in front
	m.use(keep, "metal")
	for bx: float in [-0.3, 0.0, 0.3]:
		Gate._q(m, Vector3(bx - 0.012, y0 + 0.02, -0.1), Vector3(bx + 0.012, y0 + 0.02, -0.1), Vector3(bx + 0.012, y1 + 0.02, -0.1), Vector3(bx - 0.012, y1 + 0.02, -0.1), n, Color("#2f2c29"))
	# the sill: a dressed stone box 20 cm proud of the wall, its top, front and ends
	m.use(keep, "lodge")
	var sill := LODGE_LIGHT.darkened(0.04)
	var sx := 0.68
	var sy0 := y0 - 0.08
	var sz := -0.22
	Gate._q(m, Vector3(-sx, y0, sz), Vector3(sx, y0, sz), Vector3(sx, y0, 0.0), Vector3(-sx, y0, 0.0), Vector3.UP, sill)
	Gate._q(m, Vector3(-sx, sy0, sz), Vector3(sx, sy0, sz), Vector3(sx, y0, sz), Vector3(-sx, y0, sz), n, sill.darkened(0.06))
	for e: float in [-1.0, 1.0]:
		Gate._q(m, Vector3(e * sx, sy0, sz), Vector3(e * sx, sy0, 0.0), Vector3(e * sx, y0, 0.0), Vector3(e * sx, y0, sz), Vector3(e, 0, 0), sill.darkened(0.1))
