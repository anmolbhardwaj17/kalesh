## (P2-434) The outside stair's clearance (facade_logic.gd stair_clear): its flight and landing (kit_fittings.gd _stair)
## against the doors, gates, shop openings, awnings and ledges of the ground floor bays on its wall, in metres in the
## wall's plane. Pure.
extends RefCounted

const Modules := preload("res://world/kits/kit_modules.gd")

## the least gap (m) between an outside stair (flight, stringer, rail, landing) and a door, opening or awning
const STAIR_CLEAR_M := 0.3
## the outside stair in its bay frame (kit_fittings.gd _stair; module units, the floor below from y -MODULE_H): the
## flight from the underside of its stringer to the top of its handrail, and the landing with its railing
const FLIGHT := [Vector2(-1.35, -3.35), Vector2(1.0, -0.15), Vector2(1.0, 0.97), Vector2(-1.35, -2.23)]
const LANDING := Rect2(-1.5, -0.14, 3.0, 1.09)


## The least gap (m) between the outside stair of bay `st` (its flight and landing) and the openings and awnings of
## the ground bays `grounds` on its wall, and what is nearest: [gap, kind ("door", "opening", "awning" or ""), part].
static func stair_gap(st: Dictionary, grounds: Array) -> Array:
	var sx := (st.ax as Vector3).length()
	var sy := float(st.sy)
	var flight := PackedVector2Array()
	for p: Vector2 in FLIGHT:
		flight.append(Vector2(p.x * sx, p.y * sy))
	var landing := _rect_poly(Rect2(LANDING.position * Vector2(sx, sy), LANDING.size * Vector2(sx, sy)))
	var along := (st.ax as Vector3).normalized()
	var best := [INF, "", ""]
	for g: Dictionary in grounds:
		var rec: Array = Modules.RECIPES.get(str(g.kit), {}).get(str(g.part), Modules.DEFAULT.get(str(g.part), ["", {}]))
		var gx := (g.ax as Vector3).length()
		var gy := float(g.sy)
		var d: Vector3 = g.o - st.o
		var du := d.dot(along)
		for bl: Array in blocks(str(rec[0]), rec[1]):
			var r: Rect2 = bl[0]
			var poly := _rect_poly(Rect2(Vector2(du + r.position.x * gx, d.y + r.position.y * gy), r.size * Vector2(gx, gy)))
			var gap := minf(poly_gap(flight, poly), poly_gap(landing, poly))
			if gap < float(best[0]):
				best = [gap, bl[1], str(g.part)]
	return best


## What an outside stair must keep clear of on a ground floor bay of a design (bay frame, module units): [[Rect2,
## kind]]: the door or gate, the shop opening, the shop's awning or ledge, a colonnade's whole bay; a plain wall's
## small window is not on the list (a stair climbs past a grilled window in the old city photos), its office band is.
static func blocks(design: String, o: Dictionary) -> Array:
	match design:
		"shop":
			var w := 1.15 if o.get("narrow", false) else 1.3
			var out := [[Rect2(-w, 0.0, w * 2.0, 2.55), "opening"]]
			if o.get("awning", false):
				out.append([Rect2(-1.5, 2.18, 3.0, 0.58), "awning"])
			if o.get("chhajja", false):
				out.append([Rect2(-1.5, 2.55, 3.0, 0.25), "awning"])
			return out
		"door":
			var r := Modules.door_rect(o)
			var out := [[r, "door"]]
			if o.get("canopy", false) or o.get("portico", false):
				out.append([Rect2(r.position.x - 0.3, r.end.y, r.size.x + 0.6, 0.3), "awning"])
			return out
		"gate":
			return [[Rect2(-1.15, 0.0, 2.3, 2.35), "door"]]
		"colonnade", "arcade":
			return [[Rect2(-1.5, 0.0, 3.0, 3.2), "opening"]]
		"plain":
			if o.get("band", false):
				return [[Rect2(-1.35, 1.1, 2.7, 1.3), "opening"]]
	return []


static func _rect_poly(r: Rect2) -> PackedVector2Array:
	return PackedVector2Array([r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)])


## The gap between two convex polygons (0 when they overlap).
static func poly_gap(a: PackedVector2Array, b: PackedVector2Array) -> float:
	if _overlap(a, b):
		return 0.0
	var best := INF
	for pass_i in 2:
		var p: PackedVector2Array = a if pass_i == 0 else b
		var q: PackedVector2Array = b if pass_i == 0 else a
		for v: Vector2 in p:
			for i in q.size():
				var s0: Vector2 = q[i]
				var s1: Vector2 = q[(i + 1) % q.size()]
				best = minf(best, v.distance_to(Geometry2D.get_closest_point_to_segment(v, s0, s1)))
	return best


static func _overlap(a: PackedVector2Array, b: PackedVector2Array) -> bool:
	for poly: PackedVector2Array in [a, b]:
		for i in poly.size():
			var e: Vector2 = poly[(i + 1) % poly.size()] - poly[i]
			var ax := Vector2(-e.y, e.x)
			var amin := INF
			var amax := -INF
			for v: Vector2 in a:
				amin = minf(amin, v.dot(ax))
				amax = maxf(amax, v.dot(ax))
			var bmin := INF
			var bmax := -INF
			for v: Vector2 in b:
				bmin = minf(bmin, v.dot(ax))
				bmax = maxf(bmax, v.dot(ax))
			if amax <= bmin or bmax <= amin:
				return false
	return true
