## (P2-1105, harness/design/TRAFFIC_FOUNDATION.md 3.2 and 3.3) The conflict table of the lane graph: where two pieces'
## corridors meet, found once from geometry. A piece's corridor is its centre line widened to its half width (at least
## the widest body's) plus the largest overhang a body has on it: the longest body's chord cut on its bends (the sagitta) and
## the swing of its ends when it is steered round a corner of the line (traffic_geo.gd frame, the body's middle on the
## line); round at its ends and corners. For every pair of pieces at one level (lines under LEVEL_M apart in height)
## whose corridors meet (their lines come nearer than the two half widths, less TOUCH_M), the stretch
## on each (s0, s1 on the piece, q0, q1 on the other) and the kind: crossing, merge (both end at one point or go into
## one piece), diverge (both start at one point or come from one piece) or side (two lines that run beside each other
## nearer than their corridors allow: bad bake geometry). A piece and its own next (or back) is not a conflict; a
## piece and the one after a very short piece is (two bodies following each other there wait as at a crossing).
## Built for a tile's pieces when it attaches (with the pieces already loaded in the grid cells round them), dropped
## when it goes; kept on each piece as `cf`: [{q, kind, s0, s1, q0, q1}], the corridor half width as `cor`.
## Pure: nothing in play reads it yet (the space ledger, P2-1106, does). Starts from traffic_way.gd parts() (the shared
## parts of junction paths), widened to every pair of pieces; lanes.gd is read, never changed.
extends RefCounted

const TG := preload("res://ai/traffic_geo.gd")

## The longest body and the widest half width: a DTC bus, 12 m in kinds.json and 12.6 m as drawn (P2-1104 sizes a
## body by its drawn mesh), 2.6 m wide and a little more as drawn. The table is safe for every kind. (P2-1106) The
## bus model the seeded pick gives is 12.96 m by its drawn box about its middle (traffic_bodies.gd _size_of): 13 m.
const BODY_L := 13.0
const BODY_HW := 1.4
## A piece with no width in its tile is taken as this wide, metres.
const WIDTH_M := 3.5
## Two lines this far apart in height are on two levels (a deck over a road), metres (traffic_way.gd LEVEL_M).
const LEVEL_M := 3.0
## The step along a piece at which its line is looked at, metres; the ends of a stretch are then halved REFINE times.
const STEP_M := 1.0
const REFINE := 5
## Corridors that overlap by less than this only touch (the bake's lane offsets wobble by a few centimetres), metres.
const TOUCH_M := 0.1
## The overhang is capped here (a 12 m body on a hairpin path), metres; and no corridor is wider than MAX_C.
const OVER_MAX := 3.0
const MAX_C := 8.0
## Headings nearer than this (cosine, about 30 degrees) where two lines come nearest: side by side, else a crossing.
const SIDE_C := 0.87
## The side of a lane grid cell (lanes.gd CELL), metres.
const GRID_M := 32.0
const KINDS := ["crossing", "merge", "diverge", "side"]


## The conflicts of a piece: [{q, kind, s0, s1, q0, q1}] ([] before its tile is built).
static func of(p: Dictionary) -> Array:
	return p.get("cf", [])


## The corridor half width of a piece, worked out once and kept on it (`cor`; the overhang alone in `cov`).
static func corridor(p: Dictionary) -> float:
	if p.has("cor"):
		return float(p.cor)
	var w := float(p.get("width", 0.0))
	if w <= 0.0:
		w = WIDTH_M
	var o := overhang(p)
	p["cov"] = o
	p["cor"] = minf(MAX_C, maxf(0.5 * w, BODY_HW) + o)
	return float(p.cor)


## The largest sideways reach of a BODY_L body beyond piece p's line, metres (0 on a straight piece): the sagitta of
## its chord on every bend, and its ends' offset when its middle rides the line steered along the smoothed direction.
static func overhang(p: Dictionary) -> float:
	var pts: PackedVector3Array = p.get("pts", PackedVector3Array())
	if pts.size() < 3:
		return 0.0
	var acc := _acc(p)
	var total := acc[acc.size() - 1]
	var hl := 0.5 * BODY_L
	var best := 0.0
	var s := 0.0
	while s <= total + 1e-4:
		var a := maxf(0.0, s - hl)
		var b := minf(total, s + hl)
		var A := _flat(_at(pts, acc, a))
		var B := _flat(_at(pts, acc, b))
		for k in pts.size():
			if acc[k] > a and acc[k] < b:
				best = maxf(best, _to_seg(_flat(pts[k]), A, B))
		var f: Array = TG.frame(p, s, 0.0, false)
		var at := _flat(f[0])
		var d := _flat(f[1]).normalized()
		best = maxf(best, maxf(_lat(pts, at + d * hl), _lat(pts, at - d * hl)))
		s += STEP_M
	return minf(best, OVER_MAX)


## Builds the table for the pieces of tile `key` against themselves and every loaded piece in the grid cells round
## them; earlier entries of these pieces are dropped first (so a tile read again is built again, never doubled).
## {pieces, pairs, crossing, merge, diverge, side, ms}.
static func build_tile(lanes: RefCounted, key: Variant) -> Dictionary:
	var t0 := Time.get_ticks_usec()
	var mine := PackedStringArray()
	for id: String in lanes.pieces:
		if (lanes.pieces[id] as Dictionary).get("tile") == key:
			mine.append(id)
	var out := build(lanes, mine)
	out["ms"] = (Time.get_ticks_usec() - t0) / 1000.0
	return out


## The table for the pieces `ids` (see build_tile).
static func build(lanes: RefCounted, ids: PackedStringArray) -> Dictionary:
	drop(lanes, ids)
	var own := {}
	for id in ids:
		own[id] = true
	var out := {"pieces": ids.size(), "pairs": 0}
	for k: String in KINDS:
		out[k] = 0
	for id in ids:
		var X: Dictionary = lanes.piece(id)
		if (X.get("pts", PackedVector3Array()) as PackedVector3Array).size() < 2:
			continue
		var cx := corridor(X)
		var seen := {}
		for cell: Vector2i in X.get("cells", []):
			var mid := (Vector2(cell) + Vector2(0.5, 0.5)) * GRID_M
			for qid: String in lanes.near(mid.x, mid.y, 0.5 * GRID_M + cx + MAX_C):
				if qid == id or seen.has(qid) or (own.has(qid) and qid < id):
					continue
				seen[qid] = true
				var Q: Dictionary = lanes.piece(qid)
				if (Q.get("pts", PackedVector3Array()) as PackedVector3Array).size() < 2 or _linked(X, Q):
					continue
				var c := pair(X, Q)
				if c.is_empty():
					continue
				_add(X, Q, c)
				out.pairs = int(out.pairs) + 1
				out[c.kind] = int(out[c.kind]) + 1
	return out


## Drops the table entries of tile `key`'s pieces, on them and on the pieces they meet (call before lanes.gd dispose).
static func drop_tile(lanes: RefCounted, key: Variant) -> void:
	var mine := PackedStringArray()
	for id: String in lanes.pieces:
		if (lanes.pieces[id] as Dictionary).get("tile") == key:
			mine.append(id)
	drop(lanes, mine)


static func drop(lanes: RefCounted, ids: PackedStringArray) -> void:
	for id in ids:
		var X: Dictionary = lanes.piece(id)
		if not X.has("cf"):
			continue
		for c: Dictionary in X.cf:
			var Q: Dictionary = lanes.piece(str(c.q))
			if Q.has("cf"):
				Q.cf = (Q.cf as Array).filter(func(e: Dictionary) -> bool: return str(e.q) != id)
		X.erase("cf")


## Where the corridors of X and Q meet: {kind, s0, s1 (on X), q0, q1 (on Q)}, or {} when they do not (or only on
## another level). Links are not looked at here (build skips linked pieces).
static func pair(X: Dictionary, Q: Dictionary) -> Dictionary:
	var cx := corridor(X)
	var cq := corridor(Q)
	if not _boxes_meet(X, Q, cx + cq) or not _lines_near(X, Q, cx + cq - TOUCH_M):
		return {}
	var sx := _stretch(X, cx, Q, cq)
	if sx.x > sx.y:
		return {}
	var sq := _stretch(Q, cq, X, cx)
	if sq.x > sq.y:
		return {}
	return {"kind": _kind(X, Q), "s0": sx.x, "s1": sx.y, "q0": sq.x, "q1": sq.y}


static func _add(X: Dictionary, Q: Dictionary, c: Dictionary) -> void:
	var xid := str(X.id)
	var qid := str(Q.id)
	for w: Array in [[X, qid, c.s0, c.s1, c.q0, c.q1], [Q, xid, c.q0, c.q1, c.s0, c.s1]]:
		var P: Dictionary = w[0]
		var other: String = w[1]
		var list: Array = (P.get("cf", []) as Array).filter(func(e: Dictionary) -> bool: return str(e.q) != other)
		list.append({"q": other, "kind": c.kind, "s0": w[2], "s1": w[3], "q0": w[4], "q1": w[5]})
		P["cf"] = list


## True when X and Q follow each other (one is the other's next or back).
static func _linked(X: Dictionary, Q: Dictionary) -> bool:
	var xid := str(X.id)
	var qid := str(Q.id)
	return qid in (X.get("next", []) as Array) or xid in (Q.get("next", []) as Array) or qid in (X.get("back", []) as Array) or xid in (Q.get("back", []) as Array)


## True when the lines of X and Q come within `reach` of each other in plan anywhere on one level: a pair of lanes
## side by side whose corridors only touch is let go here, before any cross-section is looked at.
static func _lines_near(X: Dictionary, Q: Dictionary, reach: float) -> bool:
	var xp: PackedVector3Array = X.pts
	var qp: PackedVector3Array = Q.pts
	for i in xp.size() - 1:
		var a0 := _flat(xp[i])
		var a1 := _flat(xp[i + 1])
		var ra := Rect2(a0, Vector2.ZERO).expand(a1).grow(reach)
		for j in qp.size() - 1:
			var b0 := _flat(qp[j])
			var b1 := _flat(qp[j + 1])
			if not ra.intersects(Rect2(b0, Vector2.ZERO).expand(b1)):
				continue
			var cp := Geometry2D.get_closest_points_between_segments(a0, a1, b0, b1)
			if cp[0].distance_to(cp[1]) < reach and absf(lerpf(xp[i].y, xp[i + 1].y, _frac(a0, a1, cp[0])) - lerpf(qp[j].y, qp[j + 1].y, _frac(b0, b1, cp[1]))) < LEVEL_M:
				return true
	return false


## The kind of a meeting of X and Q (their corridors meet).
static func _kind(X: Dictionary, Q: Dictionary) -> String:
	var xp: PackedVector3Array = X.pts
	var qp: PackedVector3Array = Q.pts
	var xn: Array = X.get("next", [])
	var xb: Array = X.get("back", [])
	if xp[xp.size() - 1].distance_to(qp[qp.size() - 1]) < TG.JOIN_M or (Q.get("next", []) as Array).any(func(n: Variant) -> bool: return n in xn):
		return "merge"
	if xp[0].distance_to(qp[0]) < TG.JOIN_M or (Q.get("back", []) as Array).any(func(n: Variant) -> bool: return n in xb):
		return "diverge"
	var best := INF
	var cs := 1.0
	for i in xp.size() - 1:
		var a0 := _flat(xp[i])
		var a1 := _flat(xp[i + 1])
		if a0.distance_squared_to(a1) < 1e-8:
			continue
		for j in qp.size() - 1:
			var b0 := _flat(qp[j])
			var b1 := _flat(qp[j + 1])
			if b0.distance_squared_to(b1) < 1e-8:
				continue
			var cp := Geometry2D.get_closest_points_between_segments(a0, a1, b0, b1)
			var fa := _frac(a0, a1, cp[0])
			var fb := _frac(b0, b1, cp[1])
			if absf(lerpf(xp[i].y, xp[i + 1].y, fa) - lerpf(qp[j].y, qp[j + 1].y, fb)) >= LEVEL_M:
				continue
			var d := cp[0].distance_to(cp[1])
			if d < 1e-3:
				return "crossing"
			if d < best:
				best = d
				cs = absf((a1 - a0).normalized().dot((b1 - b0).normalized()))
	return "side" if cs >= SIDE_C else "crossing"


## The stretch of X whose corridor meets Q's: Vector2(s0, s1), or Vector2(INF, -INF) when none. A corridor is every
## point within its half width of the line (round at the ends and corners: a body straddling into the next piece at a
## kink, or a piece that ends pointing at another's line, reaches there), so the two meet where X's line comes within
## cx + cq (less TOUCH_M) of Q's on its level. Looked at every STEP_M and at each end of a stretch halved REFINE times.
static func _stretch(X: Dictionary, cx: float, Q: Dictionary, cq: float) -> Vector2:
	var acc := _acc(X)
	var pts: PackedVector3Array = X.pts
	var total := acc[acc.size() - 1]
	var reach := cx + cq - TOUCH_M
	var out := Vector2(INF, -INF)
	var n := int(ceil(total / STEP_M))
	# a point outside Q's box grown by both corridors cannot meet Q
	var qr := (_box(Q)[0] as Rect2).grow(reach)
	var was := false
	var prev := 0.0
	for k in n + 1:
		var s := minf(k * STEP_M, total)
		var inn := _inside(pts, acc, s, Q, reach, qr)
		if k > 0 and inn != was:
			var lo := prev
			var hi := s
			for _r in REFINE:
				var m := 0.5 * (lo + hi)
				if _inside(pts, acc, m, Q, reach, qr) == was:
					lo = m
				else:
					hi = m
			var e := 0.5 * (lo + hi)
			out = Vector2(minf(out.x, e), maxf(out.y, e))
		if inn:
			out = Vector2(minf(out.x, s), maxf(out.y, s))
		was = inn
		prev = s
	# a corner of X's line between two samples
	for k in pts.size():
		if (acc[k] < out.x or acc[k] > out.y) and _inside(pts, acc, acc[k], Q, reach, qr):
			out = Vector2(minf(out.x, acc[k]), maxf(out.y, acc[k]))
	return out


## True when X's line (its points `pts`, distances `acc`) at s comes within `reach` of Q's line on its level.
static func _inside(pts: PackedVector3Array, acc: PackedFloat32Array, s: float, Q: Dictionary, reach: float, qr: Rect2) -> bool:
	var P := _at(pts, acc, s)
	var at := _flat(P)
	if not qr.has_point(at):
		return false
	var qp: PackedVector3Array = Q.pts
	for j in qp.size() - 1:
		var a := _flat(qp[j])
		var b := _flat(qp[j + 1])
		if minf(a.x, b.x) > at.x + reach or maxf(a.x, b.x) < at.x - reach or minf(a.y, b.y) > at.y + reach or maxf(a.y, b.y) < at.y - reach:
			continue
		var f := _frac(a, b, at)
		if at.distance_to(a.lerp(b, f)) < reach and absf(lerpf(qp[j].y, qp[j + 1].y, f) - P.y) < LEVEL_M:
			return true
	return false


## True when the plan boxes of X and Q, grown by `grow`, meet and their heights come within LEVEL_M.
static func _boxes_meet(X: Dictionary, Q: Dictionary, grow: float) -> bool:
	var bx := _box(X)
	var bq := _box(Q)
	if bx[1] - LEVEL_M > bq[2] or bq[1] - LEVEL_M > bx[2]:
		return false
	return (bx[0] as Rect2).grow(grow).intersects(bq[0] as Rect2)


## [plan Rect2, lowest y, highest y] of a piece, kept on it (`cbx`).
static func _box(p: Dictionary) -> Array:
	if p.has("cbx"):
		return p.cbx
	var pts: PackedVector3Array = p.pts
	var r := Rect2(_flat(pts[0]), Vector2.ZERO)
	var lo := pts[0].y
	var hi := pts[0].y
	for q in pts:
		r = r.expand(_flat(q))
		lo = minf(lo, q.y)
		hi = maxf(hi, q.y)
	p["cbx"] = [r, lo, hi]
	return p.cbx


## The distance along the piece of each of its points (traffic_geo.gd frame keeps the same list on the piece, `acc`).
static func _acc(p: Dictionary) -> PackedFloat32Array:
	if not p.has("acc"):
		var pts: PackedVector3Array = p.pts
		var runs := PackedFloat32Array([0.0])
		for k in range(1, pts.size()):
			runs.append(runs[k - 1] + pts[k - 1].distance_to(pts[k]))
		p["acc"] = runs
	return p.acc


## The segment of a point list that holds distance s (a zero length segment skipped forward).
static func _seg(acc: PackedFloat32Array, s: float) -> int:
	var i := clampi(acc.bsearch(s, false) - 1, 0, maxi(0, acc.size() - 2))
	while i < acc.size() - 2 and acc[i + 1] - acc[i] < 1e-4:
		i += 1
	return i


static func _at(pts: PackedVector3Array, acc: PackedFloat32Array, s: float) -> Vector3:
	var i := _seg(acc, s)
	var seg := acc[i + 1] - acc[i]
	return pts[i].lerp(pts[i + 1], clampf((s - acc[i]) / seg, 0.0, 1.0) if seg > 1e-6 else 0.0)


## The plan distance of q from a polyline whose first and last segments run on past its ends (a body's nose past the
## piece's end is measured square to the line, not to its end point).
static func _lat(pts: PackedVector3Array, q: Vector2) -> float:
	var best := INF
	var last := pts.size() - 2
	for i in last + 1:
		var a := _flat(pts[i])
		var ab := _flat(pts[i + 1]) - a
		var l2 := ab.length_squared()
		if l2 < 1e-8:
			continue
		var f := (q - a).dot(ab) / l2
		f = clampf(f, -INF if i == 0 else 0.0, INF if i == last else 1.0)
		best = minf(best, q.distance_to(a + ab * f))
	return 0.0 if is_inf(best) else best


static func _to_seg(q: Vector2, a: Vector2, b: Vector2) -> float:
	return q.distance_to(Geometry2D.get_closest_point_to_segment(q, a, b))


static func _frac(a: Vector2, b: Vector2, q: Vector2) -> float:
	var l2 := a.distance_squared_to(b)
	return clampf((q - a).dot(b - a) / l2, 0.0, 1.0) if l2 > 1e-8 else 0.0


static func _flat(v: Vector3) -> Vector2:
	return Vector2(v.x, v.z)
