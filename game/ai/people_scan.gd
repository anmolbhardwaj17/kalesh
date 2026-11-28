## What stands in a person's way (P2-162): one answer for the people system and for its checks, so nobody is put down
## or walks inside something. Three sources, because not everything the street draws has a collider:
##   colliders   the world's physics bodies (layer 1): buildings, walls, library props, landmark parts, steps
##   things      the placed plot things of the tiles (plots/<tile>.json `p`: parked cars, autos, two-wheelers, carts,
##               benches and site props, as boxes by kind; `w`: walls, railings and hedges, as lines) and the trees and
##               shrubs of game/data/vegetation/<tile>.json (trunks and bushes, as circles)
##   lanes       the lane pieces a car or an auto may use (lanes.gd): a live carriageway
## probe() is the one question: is there ground here, how high, and may a person stand on it. It is asked when a zone
## wakes (the walk grid of every path, every standing spot) and by the checks; never per person per tick.
## The P3 nav export (footpath graph and navmesh in the tiles) replaces the hand drawn paths, not this question.
extends RefCounted

const PlotDress := preload("res://world/systems/plot_dress.gd")
const VEG := "res://data/vegetation/%s.json"
const CELL := 4.0
## A standing person: the cylinder that must be free (m), from knee height up: what is lower (a kerb, a slab edge, the
## low skirts some baked ground edges carry) is stepped over, and anything with a top is found by its height instead
## (probe()'s `step`, and the walk grid's rule that two cells next to each other differ by STEP_M at most).
const BODY_R := 0.24
const BODY_H := 1.3
const BODY_LIFT := 0.42
const STEP_M := 0.28
## A collider between COVER_M and SKY_M over the ground is a roof: the spot is inside a building shell (or under a
## deck), where nobody is put.
const COVER_M := 2.4
const SKY_M := 120.0
## Half width and half length of placed plot things with no entry in PlotDress.STANDIN_DIMS (carts, benches, heaps).
const THING_HALF := Vector2(0.7, 0.9)
const WALL_HALF := 0.22
const TRUNK_R := 0.42
const BUSH_R := 0.6
## Modes that make a lane piece a live carriageway.
const VEHICLE_MODES := ["car", "auto"]
const LANE_CELL := 6.0

var boxes := 0
var circles := 0
var walls := 0
var _grid := {}
var _lanes := {}
var _lanes_loaded := false
## A cylinder, not a capsule: a capsule's round foot with room (radius 0.54 m) rises 0.34 m at its rim and missed a
## 0.64 m bollard 0.5 m off a cell's middle, so a walker stood in it (P2-299 flakecheck); a flat foot at knee height
## meets anything taller than a knee across the whole room.
var _shape := CylinderShape3D.new()
var _query := PhysicsShapeQueryParameters3D.new()
## The street dressing (dressing.gd) or null: its props are solid to a body (the cylinder) but never the ground under
## one (the ground ray leaves them out, P2-299).
var props: RefCounted = null


func _init() -> void:
	_shape.radius = BODY_R
	_shape.height = BODY_H
	_query.shape = _shape
	_query.collision_mask = 1


## Reads the placed things of every tile that touches `rect` (world metres, x and z). `index` is the tile index
## (tile_index.gd), `folder` the tile folder.
func load_things(index: RefCounted, folder: String, rect: Rect2) -> void:
	_grid.clear()
	boxes = 0
	circles = 0
	walls = 0
	for key: Vector2i in index.tiles:
		var o: Vector3 = index.tiles[key].origin
		if not Rect2(o.x, o.z, 250.0, 250.0).grow(20.0).intersects(rect):
			continue
		var tid := "%d_%d" % [key.x, key.y]
		var rec: Variant = _json(folder + "plots/%s.json" % tid)
		if rec is Dictionary:
			for p: Array in rec.get("p", []):
				var kind := str(p[0])
				var wl: Array = PlotDress.STANDIN_DIMS.get(kind, [THING_HALF.x * 2.0, THING_HALF.y * 2.0])
				var basis := Basis(Vector3.UP, float(p[4]))
				var f := Vector2(-basis.z.x, -basis.z.z).normalized()
				_add({"k": 0, "c": Vector2(o.x + float(p[1]), o.z + float(p[3])), "f": f, "hw": float(wl[0]) * 0.5, "hl": float(wl[1]) * 0.5, "kind": kind})
				boxes += 1
			for w: Array in rec.get("w", []):
				var flat: Array = w[1]
				for k in range(0, flat.size() - 5, 3):
					_add({"k": 1, "a": Vector2(o.x + float(flat[k]), o.z + float(flat[k + 2])), "b": Vector2(o.x + float(flat[k + 3]), o.z + float(flat[k + 5])), "kind": str(w[0])})
					walls += 1
		var veg: Variant = _json(VEG % tid)
		if veg is Dictionary:
			for t: Array in veg.get("t", []):
				_add({"k": 2, "c": Vector2(o.x + float(t[1]), o.z + float(t[3])), "r": TRUNK_R, "kind": "tree"})
				circles += 1
			for b: Array in veg.get("b", []):
				_add({"k": 2, "c": Vector2(o.x + float(b[1]), o.z + float(b[3])), "r": BUSH_R, "kind": "shrub"})
				circles += 1


static func _json(path: String) -> Variant:
	return JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else null


func _add(t: Dictionary) -> void:
	var lo: Vector2
	var hi: Vector2
	if int(t.k) == 1:
		lo = (t.a as Vector2).min(t.b) - Vector2.ONE * WALL_HALF
		hi = (t.a as Vector2).max(t.b) + Vector2.ONE * WALL_HALF
	else:
		var r := float(t.r) if int(t.k) == 2 else Vector2(float(t.hw), float(t.hl)).length()
		lo = (t.c as Vector2) - Vector2.ONE * r
		hi = (t.c as Vector2) + Vector2.ONE * r
	for cx in range(floori(lo.x / CELL), floori(hi.x / CELL) + 1):
		for cz in range(floori(lo.y / CELL), floori(hi.y / CELL) + 1):
			var key := Vector2i(cx, cz)
			if not _grid.has(key):
				_grid[key] = []
			(_grid[key] as Array).append(t)


## Bins the segments of every live lane piece that touches `rect` (LANE_CELL metres a bin), so the lane question is a
## few segment tests instead of a walk through the lane graph (it is asked for every cell of every walk grid).
func load_lanes(lanes: RefCounted, rect: Rect2) -> void:
	_lanes.clear()
	_lanes_loaded = lanes != null
	if lanes == null:
		return
	var reach := 2.6
	for id: String in lanes.pieces:
		var p: Dictionary = lanes.pieces[id]
		var live := false
		for m: String in VEHICLE_MODES:
			if (p.modes as Array).has(m):
				live = true
		if not live:
			continue
		var pts: PackedVector3Array = p.pts
		var half := float(p.get("width", 3.3)) * 0.5
		for i in pts.size() - 1:
			var a := Vector2(pts[i].x, pts[i].z)
			var b := Vector2(pts[i + 1].x, pts[i + 1].z)
			var lo := a.min(b) - Vector2.ONE * (half + reach)
			var hi := a.max(b) + Vector2.ONE * (half + reach)
			if not Rect2(lo, hi - lo).intersects(rect):
				continue
			var seg := {"a": a, "b": b, "half": half, "id": id, "y": (pts[i].y + pts[i + 1].y) * 0.5}
			for cx in range(floori(lo.x / LANE_CELL), floori(hi.x / LANE_CELL) + 1):
				for cz in range(floori(lo.y / LANE_CELL), floori(hi.y / LANE_CELL) + 1):
					var key := Vector2i(cx, cz)
					if not _lanes.has(key):
						_lanes[key] = []
					(_lanes[key] as Array).append(seg)


## The live lane piece (x, z) is in (its id, "" when in none), from the bins of load_lanes(); a piece more than 4 m
## above or below is another level (a deck over a road).
func lane_near(x: float, y: float, z: float, margin := 0.0) -> String:
	var at := Vector2(x, z)
	for seg: Dictionary in _lanes.get(Vector2i(floori(x / LANE_CELL), floori(z / LANE_CELL)), []):
		if absf(float(seg.y) - y) > 4.0:
			continue
		var a: Vector2 = seg.a
		var ab: Vector2 = (seg.b as Vector2) - a
		var l2 := ab.length_squared()
		var q := a + ab * clampf((at - a).dot(ab) / l2, 0.0, 1.0) if l2 > 1e-6 else a
		if at.distance_to(q) < float(seg.half) + margin:
			return str(seg.id)
	return ""


## The kind of the placed thing within `margin` metres of (x, z), or "" when the spot is clear of them.
func thing_at(x: float, z: float, margin := BODY_R) -> String:
	var at := Vector2(x, z)
	for t: Dictionary in _grid.get(Vector2i(floori(x / CELL), floori(z / CELL)), []):
		match int(t.k):
			0:
				var d: Vector2 = at - (t.c as Vector2)
				var f: Vector2 = t.f
				if absf(d.dot(f)) < float(t.hl) + margin and absf(d.dot(Vector2(-f.y, f.x))) < float(t.hw) + margin:
					return str(t.kind)
			1:
				var a: Vector2 = t.a
				var ab: Vector2 = (t.b as Vector2) - a
				var l2 := ab.length_squared()
				var q := a + ab * clampf((at - a).dot(ab) / l2, 0.0, 1.0) if l2 > 1e-6 else a
				if at.distance_to(q) < WALL_HALF + margin:
					return str(t.kind)
			2:
				if at.distance_to(t.c) < float(t.r) + margin:
					return str(t.kind)
	return ""


## The live lane piece under (x, z): its id, or "" (lanes: lanes.gd). `margin` widens every lane by that much.
static func lane_at(lanes: RefCounted, x: float, y: float, z: float, margin := 0.0) -> String:
	var hit: Dictionary = lanes.closest(x, y, z, 6.0, func(p: Dictionary) -> bool:
		for m: String in VEHICLE_MODES:
			if (p.modes as Array).has(m):
				return true
		return false, 4.0)
	if hit.is_empty():
		return ""
	var width := float((lanes.pieces[hit.id] as Dictionary).get("width", 3.3))
	return str(hit.id) if float(hit.d) < width * 0.5 + margin else ""


## May a person stand at (x, z)? `y_hint` is a height near the ground there (the last answer along a path).
## {ok, y (the ground), why: "" | "no ground" | "step" | "cover" | "collider" | "<thing kind>" | "lane <id>"}.
## `room`: metres of extra room round the body (the walk grid asks with some, so a walker between two cells is clear).
func probe(space: PhysicsDirectSpaceState3D, lanes: RefCounted, x: float, z: float, y_hint: float, lane_margin := 0.15, room := 0.0) -> Dictionary:
	var ray := PhysicsRayQueryParameters3D.create(Vector3(x, y_hint + 1.9, z), Vector3(x, y_hint - 2.5, z), 1)
	# a street prop's top is not ground: a stall roof 2.5 m up read as ground put walkers on it (P2-299); the body
	# test below still finds the prop
	if props != null:
		ray.exclude = props.body_rids()
	var hit := space.intersect_ray(ray)
	if hit.is_empty():
		return {"ok": false, "y": y_hint, "why": "no ground"}
	var y := float(hit.position.y)
	# something to stand on that is not the ground: a cart's top, a plinth, a parapet
	if y > y_hint + 0.75:
		return {"ok": false, "y": y, "why": "step"}
	# under a roof: the tiles' building shells are hollow and their walls face out, so from inside one neither a body
	# nor a ray finds them. The first thing a ray from the sky meets tells: a roof over the ground, not the ground
	var sky := space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(x, y + SKY_M, z), Vector3(x, y + COVER_M, z), 1))
	if not sky.is_empty():
		return {"ok": false, "y": y, "why": "cover"}
	var thing := thing_at(x, z, BODY_R + room)
	if thing != "":
		return {"ok": false, "y": y, "why": thing}
	# with room the cylinder is wider and taller by it (a low awning a walker's head would meet counts too)
	_shape.radius = BODY_R + room
	_shape.height = BODY_H + room
	_query.transform = Transform3D(Basis.IDENTITY, Vector3(x, y + BODY_LIFT + (BODY_H + room) * 0.5, z))
	if not space.intersect_shape(_query, 1).is_empty():
		return {"ok": false, "y": y, "why": "collider"}
	var lane := ""
	if lanes != null:
		lane = lane_near(x, y, z, lane_margin) if _lanes_loaded else lane_at(lanes, x, y, z, lane_margin)
	if lane != "":
		return {"ok": false, "y": y, "why": "lane " + lane}
	return {"ok": true, "y": y, "why": ""}


## (P2-659) The ground at (x, z) between heights `top` and `bottom` (NAN when the ray meets nothing): street props are
## not ground, as in probe().
func ground(space: PhysicsDirectSpaceState3D, x: float, z: float, top: float, bottom: float) -> float:
	var ray := PhysicsRayQueryParameters3D.create(Vector3(x, top, z), Vector3(x, bottom, z), 1)
	if props != null:
		ray.exclude = props.body_rids()
	var hit := space.intersect_ray(ray)
	return float(hit.position.y) if not hit.is_empty() else NAN
