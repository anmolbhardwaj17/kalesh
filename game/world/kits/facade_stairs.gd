## (P2-434) The outside stairs of a tile's facades (facade_logic.gd plan) and their clearance: the flight and landing
## (kit_fittings.gd _stair) against the doors, gates, shop openings, awnings and ledges of the ground floor bays on its
## wall, in metres in the wall's plane. A stair the bay hash puts by a door or awning moves to the nearest clear bay of
## its building's wall (round 2: dropping them left the old city's walls bare, 1000 flights to 49 in the ring); only
## one with no clear bay within MOVE_BAYS goes. A stair on a wall with no ground floor bay (a wall on a yard or open
## ground: tools/bake/areas/facade.ts gives it its upper floors only) stands when its foot is its building's ground.
## The first flight is stretched to reach the ground (a ground floor is up to 0.6 m taller than the floor it climbs
## from; the flight's foot hung over the street). Pure.
extends RefCounted

const Modules := preload("res://world/kits/kit_modules.gd")
const Fittings := preload("res://world/kits/kit_fittings.gd")
const MODULE_H := preload("res://world/kits/module_mesh.gd").MODULE_H

## the least gap (m) between an outside stair (flight, stringer, rail, landing) and a door, opening or awning
const STAIR_CLEAR_M := 0.3
## how far along its wall a stair by a door or awning may move to a clear bay (bays each way)
const MOVE_BAYS := 6
## the most the first flight may be stretched, over its own floor, to reach the ground (its railing grows with it)
const MAX_STRETCH := 1.3
## a stair on a wall with no ground floor bay: its building's ground bay (the same wall colour) within this (m) gives
## the ground, and its lowest bay must be that building's first floor (within FOOT_TOL_M); a building with no ground
## bay takes the ground of any ground bay within FOOT_ANY_M (the old city is flat) when its lowest bay stands a ground
## floor's height over it (FIRST_FLOOR_M; a wall over a neighbour's roof starts a floor higher), the foot then sunk
## FOOT_SINK_M so a slope does not leave it hanging. With the tile's open ground known (plan's `terrain`, facade_ground.gd)
## a yard wall's stair is scaled to that ground instead, and goes where it would need a stretch outside 0.85 to
## MAX_STRETCH (a wall over a neighbour's roof, a yard far under the floor)
const FOOT_NEAR_M := 30.0
const FOOT_TOL_M := 0.3
const FOOT_ANY_M := 20.0
const FIRST_FLOOR_M := Vector2(2.9, 4.6)
const FOOT_SINK_M := 0.15
## the upper bays a moved stair may take when its column has no blank bay: the first floor bay becomes the type's blank
## bay (the landing's door) with the stair
const SWAP_PARTS := ["up_window", "up_balcony"]


## The stairs of the columns `cols` (facade_logic.gd _columns). `has_stair` (column -> -1 it may carry none: no stair
## piece for its kit, its first floor not a blank bay; 0 it may; 1 the bay hash puts one on it). Returns {at: {column
## key: true} (the columns that carry a stair), add: {bay key: true} (the blank bays of the columns a stair moved to),
## swap: {bay key: true} (first floor window bays drawn as the blank bay of their type for a stair moved there),
## under: {bay key: open ground y} (a yard wall's stair: a plain ground floor bay drawn under it, buildings.gd),
## stretch: {bay key: y scale} (every first flight: the foot piece, scaled to reach the floor under it)}; counts stairCols, stairKept, stairMoved,
## stairDropped (and stairDroppedHigh: on a wall over a neighbour's roof) into `stats`.
static func plan(cols: Dictionary, has_stair: Callable, stats: Dictionary, terrain := Callable()) -> Dictionary:
	var at := {}
	var add := {}
	var swap := {}
	var stretch := {}
	var can := {}
	var moving := []
	for k in ["stairCols", "stairKept", "stairMoved", "stairDropped", "stairDroppedHigh"]:
		stats[k] = int(stats.get(k, 0))
	for col: Dictionary in cols.list:
		var h: int = has_stair.call(col)
		if h < 0:
			continue
		can[col.key] = true
		if h == 0:
			continue
		stats.stairCols += 1
		var foot := foot_scale(col, cols, terrain)
		if foot > 0.0 and clear(col, cols, foot):
			at[col.key] = foot
			stats.stairKept += 1
		elif (col.ground as Dictionary).is_empty():
			# a wall with no ground floor bay whose lowest bay is not its building's first floor (over a neighbour)
			stats.stairDropped += 1
			stats.stairDroppedHigh += 1
		else:
			moving.append(col)
	# two stairs side by side are one stair copied (round 2, the yard view): the second of a pair moves on
	var kept := []
	for col: Dictionary in cols.list:
		if at.has(col.key):
			kept.append(col)
	kept.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.key < b.key)
	for col: Dictionary in kept:
		for nb: Dictionary in beside(col, cols):
			if at.has(nb.key) and at.has(col.key) and nb.key < col.key:
				at.erase(col.key)
				stats.stairKept -= 1
				moving.append(col)
	moving.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.key < b.key)
	for col: Dictionary in moving:
		var to := _target(col, cols, can, at, terrain)
		if to.is_empty():
			stats.stairDropped += 1
			continue
		at[to.key] = foot_scale(to, cols, terrain)
		var first := first_bay(to)
		if str(first.part) != "up_blank":
			# a column of windows: its first floor bay becomes a blank bay with the stair to it (one flight)
			swap[first.key] = true
			add[first.key] = true
			stats.stairSwapped = int(stats.get("stairSwapped", 0)) + 1
		else:
			for b: Dictionary in to.bays:
				if str(b.part) == "up_blank" and (int(b.rank) >= 1 or int(b.rank) == -1):
					add[b.key] = true
		stats.stairMoved += 1
	var under := {}
	for col: Dictionary in cols.list:
		if at.has(col.key):
			# every first flight: drawn as the foot piece, its y scale reaching the floor under it
			var first := first_bay(col)
			stretch[first.key] = float(at[col.key])
			if (col.ground as Dictionary).is_empty() and terrain.is_valid():
				# a yard wall has no ground floor bay: the shell paints shutters there, so the stair gets a plain wall
				# under its flight (the type's gf_plain, from the open ground to the first floor)
				var ty := yard_ground(first, terrain)
				if not is_nan(ty):
					under[first.key] = ty
	return {"at": at, "add": add, "swap": swap, "stretch": stretch, "under": under}


## The open ground (tile metres) under the foot of a flight climbing to bay `first`, or NAN.
static func yard_ground(first: Dictionary, terrain: Callable) -> float:
	var at: Vector3 = first.o + (first.ax as Vector3) * -1.35 + Vector3(first.n.x, 0.0, first.n.y) * 0.55
	return terrain.call(at.x, at.z)


## The flight of a stair as stair_gap sees it: `foot` the first flight, run on FOOT_EXTRA_M under the floor below.
static func flight_poly(sx: float, sy: float, foot: bool) -> PackedVector2Array:
	var out := PackedVector2Array()
	var extra := Fittings.FOOT_EXTRA_M if foot else 0.0
	for i in FLIGHT.size():
		var p: Vector2 = FLIGHT[i]
		# the foot end (x -1.35) runs on down by `extra`, the top end stays
		out.append(Vector2(p.x * sx, (p.y - (extra if p.x < 0.0 else 0.0)) * sy))
	return out


## The bay of a column whose stair climbs from the ground: its first floor bay, or the lowest of a column with no ground
## floor bay; {} when that is no upper bay.
static func first_bay(col: Dictionary) -> Dictionary:
	for b: Dictionary in col.bays:
		if int(b.rank) == 1 or int(b.rank) == -1:
			return b if str(b.part).begins_with("up_") else {}
	return {}


## The y scale of the first flight of a stair on this column that puts its foot on the ground (the ground floor bay's
## floor, or for a column with no ground bay its building's: a ground bay of the same wall colour within FOOT_NEAR_M,
## the column's lowest bay its first floor), or 0 when it cannot stand (no blank first floor bay, no ground near, a
## stretch over MAX_STRETCH).
static func foot_scale(col: Dictionary, cols: Dictionary, terrain := Callable()) -> float:
	var first := first_bay(col)
	if first.is_empty():
		return 0.0
	var g: Dictionary = col.ground
	var sink := 0.0
	if g.is_empty() and terrain.is_valid():
		# a yard wall: the open ground under the flight's foot (facade_ground.gd), which may lie well under the house's
		# floor; the flight (the foot piece, run on FOOT_EXTRA_M) is scaled to put its foot just into it
		var ty := yard_ground(first, terrain)
		if is_nan(ty):
			return 0.0
		var sy := (float(first.o.y) - ty + FOOT_SINK_M) / (MODULE_H + Fittings.FOOT_EXTRA_M)
		var rr := sy / maxf(float(first.sy), 0.01)
		return sy if rr >= 0.85 and rr <= MAX_STRETCH else 0.0
	if g.is_empty():
		g = _building_ground(first, cols, true)
		if not g.is_empty() and absf(float(first.o.y) - float(g.o.y) - float(g.sy) * MODULE_H) > FOOT_TOL_M:
			return 0.0
		if g.is_empty():
			g = _building_ground(first, cols, false)
			var h := float(first.o.y) - float(g.o.y) if not g.is_empty() else 0.0
			if h < FIRST_FLOOR_M.x or h > FIRST_FLOOR_M.y:
				return 0.0
			sink = FOOT_SINK_M
	var s := (float(first.o.y) - float(g.o.y) + sink) / MODULE_H
	var r := s / maxf(float(first.sy), 0.01)
	return s if r <= MAX_STRETCH and r >= 0.9 else 0.0


## The nearest ground floor bay of the building of bay `b` (its wall colour) within FOOT_NEAR_M, or with `same` false
## the nearest of any building within FOOT_ANY_M; {} when none.
static func _building_ground(b: Dictionary, cols: Dictionary, same: bool) -> Dictionary:
	var best: Dictionary = {}
	var bd := FOOT_NEAR_M if same else FOOT_ANY_M
	var c0 := Vector2i(floori(float(b.o.x) / 2.0), floori(float(b.o.z) / 2.0))
	var r := ceili(bd / 2.0)
	for dx in range(-r, r + 1):
		for dz in range(-r, r + 1):
			for other: Dictionary in cols.grid.get(c0 + Vector2i(dx, dz), []):
				var g: Dictionary = other.ground
				if g.is_empty() or (same and (int(g.get("c", -1)) != int(b.get("c", -2)) or int(g.get("c", -1)) < 0)):
					continue
				var d := Vector2(float(g.o.x) - float(b.o.x), float(g.o.z) - float(b.o.z)).length()
				if d < bd:
					bd = d
					best = g
	return best


## True when a stair on this column (its first flight at y scale `foot`) clears every door, gate, shop opening and awning
## of the ground floor bays under and beside it by STAIR_CLEAR_M (the floors over the first climb in front of the blank
## bays of their own column). A column with no ground bay stands on a wall with no ground floor openings.
static func clear(col: Dictionary, cols: Dictionary, foot: float) -> bool:
	var first := first_bay(col)
	if first.is_empty():
		return false
	var grounds := []
	if not (col.ground as Dictionary).is_empty():
		if col.ground.get("back", false):
			return false
		grounds.append(col.ground)
	for other: Dictionary in beside(col, cols):
		if not (other.ground as Dictionary).is_empty():
			grounds.append(other.ground)
	if grounds.is_empty():
		return true
	var st := first.duplicate()
	st.sy = foot
	st["foot"] = true
	return stair_gap(st, grounds)[0] >= STAIR_CLEAR_M


## The nearest column of the same building's wall (walking bay by bay, MOVE_BAYS each way, nearest first) that may carry
## a stair, carries none, has no stair beside it and whose stair clears its bays, or {}.
static func _target(col: Dictionary, cols: Dictionary, can: Dictionary, at: Dictionary, terrain := Callable()) -> Dictionary:
	var cur := [col, col]
	var c0 := int(col.bays[0].get("c", -1))
	for step in MOVE_BAYS:
		for si in 2:
			if (cur[si] as Dictionary).is_empty():
				continue
			var nx := side(cur[si], cols, -1.0 if si == 0 else 1.0)
			cur[si] = nx
			if nx.is_empty() or int(nx.bays[0].get("c", -1)) != c0 or not can.has(nx.key) or at.has(nx.key):
				continue
			var lone := true
			for nb: Dictionary in beside(nx, cols):
				if at.has(nb.key):
					lone = false
			if not lone:
				continue
			var foot := foot_scale(nx, cols, terrain)
			if foot > 0.0 and clear(nx, cols, foot):
				return nx
	return {}


## The columns beside `col` on its wall (the bays left and right of it, the same facing, within 0.4 m of where a bay
## of its own width would stand).
static func beside(col: Dictionary, cols: Dictionary) -> Array:
	var out := []
	for s: float in [-1.0, 1.0]:
		var o := side(col, cols, s)
		if not o.is_empty():
			out.append(o)
	return out


## The column beside `col` on side `s` (-1 left, 1 right seen from outside), or {}.
static func side(col: Dictionary, cols: Dictionary, s: float) -> Dictionary:
	var b0: Dictionary = col.bays[0]
	var o: Vector3 = b0.o
	var ax: Vector3 = b0.ax
	var want := o + ax * 3.0 * s
	var c := Vector2i(floori(want.x / 2.0), floori(want.z / 2.0))
	var best: Dictionary = {}
	var bd := 0.8
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			for other: Dictionary in cols.grid.get(c + Vector2i(dx, dz), []):
				if is_same(other, col):
					continue
				var ob: Dictionary = other.bays[0]
				if (ob.n as Vector2).dot(b0.n) < 0.95:
					continue
				var d := Vector2(float(ob.o.x) - want.x, float(ob.o.z) - want.z).length()
				if d >= 0.4:
					continue
				# (a column with a ground floor bay first: the upper floors of a wall a few millimetres off are its own)
				if (other.ground as Dictionary).is_empty():
					d += 0.4
				if d < bd:
					bd = d
					best = other
	return best
## the outside stair in its bay frame (kit_fittings.gd _stair; module units, the floor below from y -MODULE_H): the
## flight from the underside of its stringer to the top of its handrail, and the landing with its railing
const FLIGHT := [Vector2(-1.35, -3.35), Vector2(1.0, -0.15), Vector2(1.0, 0.97), Vector2(-1.35, -2.23)]
const LANDING := Rect2(-1.5, -0.14, 3.0, 1.09)


## The least gap (m) between the outside stair of bay `st` (its flight and landing) and the openings and awnings of
## the ground bays `grounds` on its wall, and what is nearest: [gap, kind ("door", "opening", "awning" or ""), part].
static func stair_gap(st: Dictionary, grounds: Array) -> Array:
	var sx := (st.ax as Vector3).length()
	var sy := float(st.sy)
	var flight := flight_poly(sx, sy, bool(st.get("foot", false)))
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
