## The Red Fort's dry moat (P2-440, owner walk 2026-11-26: "these ditches in front of Redfort look so fake, so thin, so
## deep"): what the kit draws of the dated photos' section (C6, C7 2025-02-15, C9 2026-04-03) on the band the bake cut
## and lowered (tools/bake/landmarks/moat.ts: a bed 2.5 m down, the outer bank a 6 m grass slope): a low red coping on
## the top of the outer bank (`moat_walls`), and the red washed stone revetment that slopes from the wall's foot down to
## the bed along the wall (`apron`) and round each bastion's drum (`drum_apron`). Before P2-440 the band was a 12 m deep
## slot behind a retaining wall with a parapet.
## Landmark frame: x east, z south, y up from the fort's foot; the kit's own winding rules (kit_mesh.gd).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Gate := preload("res://world/landmarks/recipes/red_fort_gate.gd")
const FloodLight := preload("res://world/landmarks/flood_light.gd")

## The coping on the top of the moat's outer bank (P2-440; C5 people sit on it, C7 a low red coping on the grass):
## its height over the ground at the band's edge, its width (its inner face this far inside the band, the rest out on
## the ground beyond) and how far it goes into the ground (the bank falls under its inner face).
const COPING_H := 0.5
const COPING_T := 0.45
const COPING_IN := 0.05
const COPING_SINK := 0.6
## An edge of the band this near a wall line runs under the wall's body: no coping there (moat.ts MOAT_UNDER_WALL_M).
const UNDER_WALL_M := 3.5
## Two edges of the coping turning less than this (degrees) are one straight run.
const STRAIGHT_DEG := 2.0
## The revetment at the wall's foot (P2-440; C6, C7: a red washed stone slope from the bed up to the wall's lowest
## moulding, steeper than the bank): its height over the bed, its run out from the wall's outer foot, how far its toe
## goes into the bed and the moulding at its head.
const APRON_H := 3.0
const APRON_RUN := 3.6
const APRON_SINK := 0.35
const MOULD_H := 0.28
const MOULD_OUT := 0.3
## How far a closed end of the revetment stops short of its wall piece's end (m).
const END_IN := 0.05
## How far the moulding's foot goes down into the slope (the slope's face is out past the moulding's front 0.25 m under
## its head).
const MOULD_BURY := 0.45
## The revetment's and the coping's red lime wash: redder and brighter than the wall's dressed stone (C6, C7), drawn in
## the set's "wash" (material_library.gd FORT_WASH, red washed rubble).
## Round 2 (the critic: "bright orange", the photos' wash "darker red"): darker and duller.
const WASH := Color("#5e3933")
const WASH_LIGHT := Color("#704740")

## The wall's ground floods on the moat's bed (P2-440 round 2, the critic on rf_moat_bridge_night: "a cream flood
## washes the near grass bank and bed, about a third of the frame, no visible lamp"): each throws this share of a
## flood's ground spill over a pool this fraction of its size (flood_light.gd note_fitting `reach`: the pool is gone
## some 1.8 m out since P2-547's round pool, the bank's toe stands 6.4 m out from the fitting).
const FLOOD_SPILL := 0.4
const FLOOD_REACH := 0.55
## A moat flood's pool ends this far short of the outer bank's toe; one with less room than MIN_REACH throws none (the
## round 1 pool at the barbican's end lay on the bank: the band's end is a bank too).
const FLOOD_CLEAR_M := 0.5
const FLOOD_MIN_REACH := 0.2
## The spill's light is gone this far out from its fitting at reach 1 (flood_light.gd POOL_R, P2-547's round pool).
const SPILL_GONE_M := FloodLight.POOL_R


## The tops of the moat's outer banks (`_bank_lines` of every ring of the kit's moat), against the city wall's `runs`.
static func bank_tops(kit: Dictionary, runs: Array) -> Array:
	var moat: Variant = kit.get("moat")
	if not moat is Dictionary:
		return []
	var lines := []
	for run: Dictionary in runs:
		var pts: Array = run.pts
		for i in pts.size() - 1:
			lines.append([Vector2(float(pts[i][0]), float(pts[i][2])), Vector2(float(pts[i + 1][0]), float(pts[i + 1][2]))])
	var out := []
	for ring: Array in moat.get("rings", []):
		out.append_array(_bank_lines(ring, lines))
	return out


## The reach of a flood's spill on the moat's bed at `p` (flood_light.gd note_fitting `reach`): FLOOD_REACH, less where
## the outer bank's toe (`bank_m` in from its top, `tops` from bank_tops) is nearer than its pool; 0 (no spill) where
## there is no room for MIN_REACH.
static func flood_reach(p: Vector3, tops: Array, bank_m: float) -> float:
	var q := Vector2(p.x, p.z)
	var d := INF
	for line: Array in tops:
		for i in line.size() - 1:
			var a := Vector2((line[i] as Vector3).x, (line[i] as Vector3).z)
			var b := Vector2((line[i + 1] as Vector3).x, (line[i + 1] as Vector3).z)
			d = minf(d, Geometry2D.get_closest_point_to_segment(q, a, b).distance_to(q))
	var r := minf(FLOOD_REACH, (d - bank_m - FLOOD_CLEAR_M) / SPILL_GONE_M)
	return r if r >= FLOOD_MIN_REACH else 0.0

## The coping on the top of the moat's outer bank (P2-440): a low wall of washed red stone along every edge of its band
## but the ones under the wall, each straight run of edges one piece with mitred joins (no two faces in one plane), its
## lighter coping slab, and a collider so a car does not roll off the edge. `runs` are the city wall's runs; `part_at`
## gives the part a point belongs to (the nearest stretch of wall). Level 3 draws nothing (the band is under the haze
## far off).
static func moat_walls(m: KitMesh, kit: Dictionary, runs: Array, lod: int, part_at: Callable) -> void:
	var moat: Variant = kit.get("moat")
	if not moat is Dictionary or lod >= 3:
		return
	# (the city wall's runs only: a barbican's loop stands on the forecourt, so the moat's end beside it gets its coping)
	var lines := []
	for run: Dictionary in runs:
		var pts: Array = run.pts
		for i in pts.size() - 1:
			lines.append([Vector2(float(pts[i][0]), float(pts[i][2])), Vector2(float(pts[i + 1][0]), float(pts[i + 1][2]))])
	var keep := m.part
	for ring: Array in moat.get("rings", []):
		for line: Array in _bank_lines(ring, lines):
			var mid: Vector3 = (line[int(line.size() / 2)] as Vector3)
			m.use(str(part_at.call(Vector2(mid.x, mid.z))))
			_coping(m, line, ring, lod)
	m.use(keep)


## The edges of a band's ring that are not under a wall, as polylines of (x, ground y, z) with straight runs joined.
static func _bank_lines(ring: Array, lines: Array) -> Array:
	var poly: Array = []
	for q: Array in ring:
		poly.append(Vector3(float(q[0]), float(q[1]), float(q[2])))
	var n := poly.size()
	if n < 3:
		return []
	var outer: Array = []
	for k in n:
		var a: Vector3 = poly[k]
		var b: Vector3 = poly[(k + 1) % n]
		var mid := Vector2(a.x + b.x, a.z + b.z) * 0.5
		var under := Vector2(a.x, a.z).distance_to(Vector2(b.x, b.z)) < 0.05
		for l: Array in lines:
			if under:
				break
			under = Geometry2D.get_closest_point_to_segment(mid, l[0], l[1]).distance_to(mid) < UNDER_WALL_M
		outer.append(not under)
	# start after an edge under the wall, so each line runs from one under-wall edge to the next
	var start := outer.find(false)
	var out: Array = []
	var cur: Array = []
	for j in n:
		var k := (j + start + 1) % n if start >= 0 else j
		if outer[k]:
			if cur.is_empty():
				cur.append(poly[k])
			cur.append(poly[(k + 1) % n])
		elif not cur.is_empty():
			out.append(cur)
			cur = []
	if not cur.is_empty():
		out.append(cur)
	# straight runs: drop the points where the line turns by less than STRAIGHT_DEG
	var lines_out: Array = []
	for l: Array in out:
		var keep_pts: Array = [l[0]]
		for i in range(1, l.size() - 1):
			var p0: Vector3 = keep_pts[keep_pts.size() - 1]
			var p1: Vector3 = l[i]
			var p2: Vector3 = l[i + 1]
			var d0 := Vector2(p1.x - p0.x, p1.z - p0.z)
			var d1 := Vector2(p2.x - p1.x, p2.z - p1.z)
			if d0.length() < 0.05 or d1.length() < 0.05:
				continue
			if absf(rad_to_deg(d0.angle_to(d1))) >= STRAIGHT_DEG:
				keep_pts.append(p1)
		keep_pts.append(l[l.size() - 1])
		if keep_pts.size() >= 2:
			lines_out.append(keep_pts)
	return lines_out


## One coping along a polyline of the bank's top (`pts`, ground points): its inner face COPING_IN inside the band, the
## rest out on the ground, the joins mitred; the faces into the moat and out to the ground, the coping slab on top and
## the two ends.
static func _coping(m: KitMesh, pts: Array, ring: Array, lod: int) -> void:
	var poly := PackedVector2Array()
	for q: Array in ring:
		poly.append(Vector2(float(q[0]), float(q[2])))
	var n := pts.size()
	# the side of the line the band lies on, from the middle of its first piece
	var p0: Vector3 = pts[0]
	var p1: Vector3 = pts[1]
	var e0 := Vector2(p1.x - p0.x, p1.z - p0.z).normalized()
	var side := 1.0 if Geometry2D.is_point_in_polygon(Vector2(p0.x + p1.x, p0.z + p1.z) * 0.5 + Vector2(-e0.y, e0.x) * 0.3, poly) else -1.0
	# the inward normal at each point, mitred between its two pieces
	var inn: Array = []
	for i in n:
		var a: Vector3 = pts[maxi(0, i - 1)]
		var b: Vector3 = pts[mini(n - 1, i + 1)]
		var c: Vector3 = pts[i]
		var da := Vector2(c.x - a.x, c.z - a.z).normalized() if i > 0 else Vector2.ZERO
		var db := Vector2(b.x - c.x, b.z - c.z).normalized() if i < n - 1 else Vector2.ZERO
		var na := Vector2(-da.y, da.x) * side
		var nb := Vector2(-db.y, db.x) * side
		var nn := (na + nb) if i > 0 and i < n - 1 else (nb if i == 0 else na)
		nn = nn.normalized()
		# (the mitre's length: 1 over the cosine of half the turn, capped for a sharp corner)
		var cosh := nn.dot(nb if i < n - 1 else na)
		inn.append(nn / maxf(0.5, cosh))
	var at := func(i: int, off: float, dy: float) -> Vector3:
		var p: Vector3 = pts[i]
		var o: Vector2 = inn[i]
		return Vector3(p.x + o.x * off, p.y + dy, p.z + o.y * off)
	var wash := WASH if lod == 0 else WASH.lerp(Gate.RED_DARK, 0.3)
	var keep := m.part
	for i in n - 1:
		var a: Vector3 = pts[i]
		var b: Vector3 = pts[i + 1]
		var e := Vector2(b.x - a.x, b.z - a.z)
		if e.length() < 0.05:
			continue
		var nin := Vector2(-e.y, e.x).normalized() * side
		var n3 := Vector3(nin.x, 0, nin.y)
		var lo := -COPING_SINK
		var hi := COPING_H
		var po := COPING_IN - COPING_T
		m._foot = minf(a.y, b.y) + lo
		m._top = minf(a.y, b.y) + hi
		m.use(keep, "wash")
		# the face into the moat and the face out to the ground
		Gate._q(m, at.call(i, COPING_IN, lo), at.call(i + 1, COPING_IN, lo), at.call(i + 1, COPING_IN, hi), at.call(i, COPING_IN, hi), n3, wash)
		Gate._q(m, at.call(i, po, lo), at.call(i + 1, po, lo), at.call(i + 1, po, hi), at.call(i, po, hi), -n3, wash)
		m._foot = NAN
		m._top = NAN
		# the coping slab, a little proud of both faces
		m.use(keep, "lodge")
		Gate._q(m, at.call(i, po - 0.04, hi), at.call(i + 1, po - 0.04, hi), at.call(i + 1, COPING_IN + 0.04, hi + 0.06), at.call(i, COPING_IN + 0.04, hi + 0.06), Vector3.UP, WASH_LIGHT)
		Gate._q(m, at.call(i, COPING_IN + 0.04, hi - 0.06), at.call(i + 1, COPING_IN + 0.04, hi - 0.06), at.call(i + 1, COPING_IN + 0.04, hi + 0.06), at.call(i, COPING_IN + 0.04, hi + 0.06), n3, WASH_LIGHT.darkened(0.08))
		Gate._q(m, at.call(i, po - 0.04, hi - 0.06), at.call(i + 1, po - 0.04, hi - 0.06), at.call(i + 1, po - 0.04, hi), at.call(i, po - 0.04, hi), -n3, WASH_LIGHT.darkened(0.08))
		m.use(keep)
		if m.collide:
			var c := (Vector2(a.x, a.z) + Vector2(b.x, b.z)) * 0.5 + nin * (COPING_IN - COPING_T * 0.5)
			var y0 := minf(a.y, b.y) + lo
			var y1 := maxf(a.y, b.y) + hi
			m.solid(Vector3(c.x, (y0 + y1) * 0.5, c.y), Vector3(e.length(), y1 - y0, COPING_T), atan2(-e.y, e.x))
	# the two ends
	m.use(keep, "wash")
	for i: int in [0, n - 1]:
		var j := 1 if i == 0 else n - 2
		var p: Vector3 = pts[i]
		var q: Vector3 = pts[j]
		var along := Vector3(p.x - q.x, 0, p.z - q.z).normalized()
		Gate._q(m, at.call(i, COPING_IN - COPING_T, -COPING_SINK), at.call(i, COPING_IN, -COPING_SINK), at.call(i, COPING_IN, COPING_H), at.call(i, COPING_IN - COPING_T, COPING_H), along, wash)
	m.use(keep)


## The revetment at the foot of a stretch of the city wall that stands in the moat (P2-440): a red washed stone slope
## from the wall's face APRON_H over the bed (its moulding there) down and out to its toe APRON_RUN past the wall's outer
## foot, sunk into the bed. `a`, `b` the wall line's points on the bed, `o` out of the fort, `wa`/`wb` whether each end
## stands in the moat (a dry end draws no slope), `face` the wall's outer face's offset at a height, `ea`/`eb` how far
## to run on past each end (the turn to the next piece leaves a wedge on the moat's side), `first`/`last` closes an end.
static func apron(m: KitMesh, a: Vector3, b: Vector3, o: Vector3, wa: bool, wb: bool, face: Callable, ea: float, eb: float, first: bool, last: bool, lod: int) -> void:
	if lod >= 3 or not (wa or wb):
		return
	var along := (b - a)
	along.y = 0.0
	along = along.normalized()
	var ha := APRON_H if wa else 0.0
	var hb := APRON_H if wb else 0.0
	var foot := float(face.call(0.0))
	var toe := foot + APRON_RUN
	# (a closed end stops END_IN short of the wall piece's own end, whose end face lies in the same plane: the two
	# fought, test_mesh_finish "two faces in one plane", P2-440 round 2)
	var a0 := a - along * ea + (along * END_IN if first and ea <= 0.0 else Vector3.ZERO)
	var b0 := b + along * eb - (along * END_IN if last and eb <= 0.0 else Vector3.ZERO)
	var top_a := a0 + o * (float(face.call(ha)) - 0.1) + Vector3(0, ha, 0)
	var top_b := b0 + o * (float(face.call(hb)) - 0.1) + Vector3(0, hb, 0)
	var toe_a := a0 + o * toe - Vector3(0, APRON_SINK, 0)
	var toe_b := b0 + o * toe - Vector3(0, APRON_SINK, 0)
	var up := (o * APRON_H + Vector3(0, APRON_RUN, 0)).normalized()
	var wash := WASH if lod == 0 else WASH.lerp(Gate.RED_DARK, 0.3)
	var keep := m.part
	var mat := m.mat
	m.use(keep, "wash")
	m._foot = minf(a.y, b.y) - APRON_SINK
	m._top = minf(a.y, b.y) + APRON_H
	Gate._q(m, toe_a, toe_b, top_b, top_a, up, wash)
	m._foot = NAN
	m._top = NAN
	# the ends: a triangle from the face down to the toe
	for end: Array in [[first, a0, top_a, toe_a, -along, ha], [last, b0, top_b, toe_b, along, hb]]:
		if not end[0] or float(end[5]) <= 0.0:
			continue
		var base: Vector3 = (end[1] as Vector3) + o * (foot - 0.1) - Vector3(0, APRON_SINK, 0)
		var t: Vector3 = end[2]
		var to: Vector3 = end[3]
		var nn: Vector3 = end[4]
		if (to - base).cross(t - base).dot(nn) >= 0.0:
			m.tri(base, to, t, wash.darkened(0.06))
		else:
			m.tri(base, t, to, wash.darkened(0.06))
	# the moulding at its head (the wall's lowest course in the photos), level 0 and 1 only
	if lod <= 1 and wa and wb:
		m.use(keep, "course")
		# (round 2, the critic: "a dark open seam between the wall foot and the revetment top at 2 m": the moulding's
		# underside stood 0.2 m proud of the slope's head over a shadowed slot) its foot goes MOULD_BURY down into the
		# slope, so the revetment runs into it with no underside to see
		var mid := (top_a + top_b) * 0.5 + o * (MOULD_OUT * 0.5 - 0.05) + Vector3(0, (MOULD_H - MOULD_BURY) * 0.5, 0)
		m.box(mid, Vector3(top_a.distance_to(top_b), MOULD_H + MOULD_BURY, MOULD_OUT + 0.1), Gate.RED, atan2(-(b.z - a.z), b.x - a.x), false, false)
	m.use(keep, mat)


## The revetment round the foot of a bastion's drum in the moat (P2-440): a cone of the same slope from the drum's face
## APRON_H up down to its toe, `c` the drum's middle on the bed, `r` its radius.
static func drum_apron(m: KitMesh, c: Vector3, r: float, lod: int) -> void:
	if lod >= 3:
		return
	var seg := Parts.seg(lod, 24)
	var wash := WASH if lod == 0 else WASH.lerp(Gate.RED_DARK, 0.3)
	var keep := m.part
	var mat := m.mat
	m.use(keep, "wash")
	m._foot = c.y - APRON_SINK
	m._top = c.y + APRON_H
	for j in seg:
		var a0 := TAU * j / seg
		var a1 := TAU * (j + 1) / seg
		var d0 := Vector3(cos(a0), 0, sin(a0))
		var d1 := Vector3(cos(a1), 0, sin(a1))
		var out := (d0 + d1).normalized()
		var up := (out * APRON_H + Vector3(0, APRON_RUN, 0)).normalized()
		Gate._q(m, c + d0 * (r + APRON_RUN) - Vector3(0, APRON_SINK, 0), c + d1 * (r + APRON_RUN) - Vector3(0, APRON_SINK, 0), c + d1 * (r - 0.1) + Vector3(0, APRON_H, 0), c + d0 * (r - 0.1) + Vector3(0, APRON_H, 0), up, wash)
	m._foot = NAN
	m._top = NAN
	m.use(keep, mat)
