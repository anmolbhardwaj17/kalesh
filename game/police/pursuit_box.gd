## Box-in slots for the pursuit planner (P2-1161, game/police/pursuit_plan.gd box_in): four places round a stopped
## vehicle where pursuit cars stand so it cannot drive off (wanted_core.gd reads `boxed` for busted). Pure logic: the
## lane graph only, no node or physics. Each role tries its places in order and keeps the first whose footprint is clear
## (`clear`, the caller's building test, or by default on the road surface) and touches no taken footprint.
extends RefCounted

## A pursuit car's stand-in size (the patrol jeep of P2-1151 is about this), metres.
const CAR_LEN := 4.6
const CAR_W := 1.9
## Gap between a stopped vehicle and a box-in car, metres.
const BOX_GAP := 0.6
## How far round the road surface counts as clear for the default test (kerb, shoulder), metres.
const ROAD_MARGIN := 1.0


static func dir_of(h: float) -> Vector2:
	return Vector2(sin(h), -cos(h))


## The right hand of a heading (east when heading north).
static func right_of(h: float) -> Vector2:
	return Vector2(cos(h), sin(h))


## The four corners of a car footprint {pos, heading} in plan (len along, wid across).
static func corners(pos: Vector3, h: float, len_m := CAR_LEN, wid_m := CAR_W) -> PackedVector2Array:
	var d := dir_of(h) * (len_m * 0.5)
	var r := right_of(h) * (wid_m * 0.5)
	var c := Vector2(pos.x, pos.z)
	return PackedVector2Array([c + d + r, c + d - r, c - d - r, c - d + r])


## True when two footprints (corners()) overlap, grown by `pad` (separating axes of two rectangles).
static func overlaps(a: PackedVector2Array, b: PackedVector2Array, pad := 0.0) -> bool:
	for poly: PackedVector2Array in [a, b]:
		for i in 2:
			var axis := (poly[i + 1] - poly[i]).normalized()
			var amin := INF
			var amax := -INF
			var bmin := INF
			var bmax := -INF
			for q in a:
				amin = minf(amin, q.dot(axis))
				amax = maxf(amax, q.dot(axis))
			for q in b:
				bmin = minf(bmin, q.dot(axis))
				bmax = maxf(bmax, q.dot(axis))
			if amax + pad <= bmin or bmax + pad <= amin:
				return false
	return true


## Four slots round a stopped vehicle {pos, heading, half_w (0.95), half_l (2.3)}: front and rear across its nose and
## tail, left and right beside it; each tries its places in order until one is clear. `clear(point) -> bool` is the
## caller's test (buildings); without it a point is clear on the road surface (a lane or path within its half width
## plus ROAD_MARGIN, within 2.5 m in height). {ok, slots [{role, pos, heading}], reason}.
static func box_in(lanes: RefCounted, car: Dictionary, clear := Callable()) -> Dictionary:
	var pos: Vector3 = car.pos
	var h := float(car.heading)
	var hw := float(car.get("half_w", 0.95))
	var hl := float(car.get("half_l", 2.3))
	var dd := dir_of(h)
	var rr := right_of(h)
	var fa := hl + BOX_GAP + CAR_W * 0.5
	var fl := hl + BOX_GAP + CAR_LEN * 0.5
	var sl := hw + BOX_GAP + CAR_W * 0.5
	var dg := hw + BOX_GAP + 0.5
	# [role, [[ahead, right, turn]...]]: the first place of each role that is clear wins
	var roles := [
		["front", [[fa, 0.0, PI / 2.0], [fl, 0.0, 0.0], [fl, -dg, PI / 4.0], [fl, dg, -PI / 4.0]]],
		["rear", [[-fa, 0.0, PI / 2.0], [-fl, 0.0, 0.0], [-fl, -dg, -PI / 4.0], [-fl, dg, PI / 4.0]]],
		["left", [[0.0, -sl, 0.0], [1.5, -sl, 0.0], [-1.5, -sl, 0.0], [fl + 1.0, -sl, 0.0], [-fl - 1.0, -sl, 0.0]]],
		["right", [[0.0, sl, 0.0], [1.5, sl, 0.0], [-1.5, sl, 0.0], [fl + 1.0, sl, 0.0], [-fl - 1.0, sl, 0.0]]],
	]
	var taken: Array = [corners(pos, h, hl * 2.0, hw * 2.0)]
	var slots: Array = []
	for r: Array in roles:
		var got := {}
		for c: Array in r[1]:
			var p2 := Vector2(pos.x, pos.z) + dd * float(c[0]) + rr * float(c[1])
			var at := Vector3(p2.x, pos.y, p2.y)
			var sh := wrapf(h + float(c[2]), -PI, PI)
			var fp := corners(at, sh)
			var free := true
			for o: PackedVector2Array in taken:
				if overlaps(fp, o, 0.2):
					free = false
					break
			if free and _clear(lanes, fp, at, clear):
				got = {"role": r[0], "pos": at, "heading": sh}
				taken.append(fp)
				break
		if got.is_empty():
			return {"ok": false, "slots": slots, "reason": "no clear place %s of the vehicle" % str(r[0])}
		slots.append(got)
	return {"ok": true, "slots": slots, "reason": ""}


## A footprint is clear when its centre, corners and edge middles all pass the test.
static func _clear(lanes: RefCounted, fp: PackedVector2Array, at: Vector3, clear: Callable) -> bool:
	var pts: Array[Vector2] = [Vector2(at.x, at.z)]
	for i in 4:
		pts.append(fp[i])
		pts.append((fp[i] + fp[(i + 1) % 4]) * 0.5)
	for q: Vector2 in pts:
		var p3 := Vector3(q.x, at.y, q.y)
		if not (clear.call(p3) if clear.is_valid() else _on_road(lanes, p3)):
			return false
	return true


static func _on_road(lanes: RefCounted, p: Vector3) -> bool:
	var c: Dictionary = lanes.closest(p.x, p.y, p.z, 8.0, Callable(), 2.5)
	return not c.is_empty() and float(c.d) <= float(lanes.piece(str(c.id)).width) * 0.5 + ROAD_MARGIN
