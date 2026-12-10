## The lane reader keeps only links that join (P2-1097, game/world/systems/lane_joins.gd): on a small made graph a
## wrong-way link is retargeted to the lane that joins, one with no joining lane is dropped, a junction path keeps a
## `next` whenever a joining lane exists, and the result does not depend on the order the tiles arrive in. On the
## composite city's tiles round the CP arc, ITO and the frame Ring Road no `next` or `back` link is left whose ends are
## over 2 m apart (the counts as read are printed: about 319 at CP before), and a car route across the CP arc has no gap
## over 2 m between its pieces. The city tiles are gitignored (npm run rimtiles): a checkout without them skips those.
extends RefCounted

const Lanes := preload("res://world/systems/lanes.gd")
const LaneJoins := preload("res://world/systems/lane_joins.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")

const SITES := ["cp_inner_circle", "ito_flyover_south", "frame_ring_road_isbt"]
## Tiles whose middle lies within this of a site are read.
const READ_M := 520.0
## The made site, far from every tile.
const O := Vector3(-30000.0, 0.0, 30000.0)

var t

static var _index: RefCounted = null


func _piece(id: String, kind: String, a: Vector3, b: Vector3, next: Array, back: Array = [], of := "", tile := Vector2i.ZERO) -> Dictionary:
	var pts := PackedVector3Array([O + a, O + b])
	return {"id": id, "of": of, "kind": kind, "cls": "service", "layer": 0, "width": 3.5, "next": next, "back": back,
		"modes": Lanes.ALL_MODES, "private": false, "tile": tile, "pts": pts, "length": a.distance_to(b), "cells": Lanes._cells_of(pts)}


## The made junction: L0 runs north into the path J; W runs south and ENDS where J ends (J's wrong-way link); G starts
## at J's end and runs on north (the lane that joins). K is a path whose only link is wrong and nothing starts at its
## end; P is a path with no link at all whose end meets G's start; B's back link names W, which does not end at B's
## start, while L0 does.
func _made() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	out.append(_piece("L0", "lane", Vector3.ZERO, Vector3(0, 0, -40), ["J"]))
	out.append(_piece("J", "path", Vector3(0, 0, -40), Vector3(0, 0, -50), ["W"], ["L0"], "", Vector2i(1, 0)))
	out.append(_piece("W", "lane", Vector3(0, 0, -120), Vector3(0, 0, -50), ["Wx"], [], "road_w", Vector2i(1, 0)))
	out.append(_piece("G", "lane", Vector3(0, 0, -50), Vector3(0, 0, -100), ["Gx"], [], "road_g", Vector2i(2, 0)))
	out.append(_piece("K", "path", Vector3(50, 0, -40), Vector3(50, 0, -50), ["W"], [], "", Vector2i(1, 0)))
	out.append(_piece("P", "path", Vector3(3, 0, -38), Vector3(0.5, 0, -49.5), [], [], "", Vector2i(1, 0)))
	out.append(_piece("B", "lane", Vector3(0, 0, -40.5), Vector3(-20, 0, -60), [], ["W"], "", Vector2i(1, 0)))
	return out


func _attach_by_tile(lanes: RefCounted, made: Array[Dictionary], order: Array) -> void:
	for key: Vector2i in order:
		var part: Array[Dictionary] = []
		for p: Dictionary in made:
			if p.tile == key:
				part.append(p.duplicate(true))
		lanes.attach({"key": key}, {"pieces": part, "on": false})


func test_a_wrong_way_link_is_retargeted_or_dropped() -> void:
	var lanes: RefCounted = Lanes.new()
	_attach_by_tile(lanes, _made(), [Vector2i.ZERO, Vector2i(1, 0), Vector2i(2, 0)])
	var P: Dictionary = lanes.pieces
	t.ok(P.J.next == ["G"], "the wrong-way link J > W goes to the lane that joins, G (next %s)" % [P.J.next])
	t.ok(P.J.nx0 == ["W"], "and the link as read stays in nx0 (%s)" % [P.J.nx0])
	t.ok(P.K.next.is_empty(), "K > W with no lane starting at K's end is dropped (next %s)" % [P.K.next])
	t.ok(P.P.next == ["G"], "the path P with no link keeps a next: the lane that starts at its end (next %s)" % [P.P.next])
	t.ok(P.B.back == ["L0"], "the back link B < W goes to L0, which ends at B's start (back %s)" % [P.B.back])
	t.ok(P.W.next == ["Wx"] and P.G.next == ["Gx"], "links into tiles not loaded stay (W %s, G %s)" % [P.W.next, P.G.next])
	var r: Dictionary = lanes.joins.report()
	print("    made junction: %s" % [r.pilot])
	t.ok(int(r.pilot.next.retarget) == 1 and int(r.pilot.next.drop) == 1 and int(r.pilot.next.add) == 1 and int(r.pilot.back.retarget) == 1,
		"counted: next 1 retargeted, 1 dropped, 1 added; back 1 retargeted (%s)" % [r.pilot])
	# every link of the loaded pieces now joins
	for id: String in P:
		for n: Variant in P[id].next:
			if P.has(str(n)):
				t.ok(LaneJoins.joined(P[id], P[str(n)], true), "%s > %s joins" % [id, n])


func test_the_clean_links_do_not_depend_on_the_order_tiles_arrive() -> void:
	var a: RefCounted = Lanes.new()
	var b: RefCounted = Lanes.new()
	_attach_by_tile(a, _made(), [Vector2i.ZERO, Vector2i(1, 0), Vector2i(2, 0)])
	_attach_by_tile(b, _made(), [Vector2i(2, 0), Vector2i(1, 0), Vector2i.ZERO])
	for id: String in a.pieces:
		t.ok(a.pieces[id].next == b.pieces[id].next and a.pieces[id].back == b.pieces[id].back,
			"%s: the same links either way (%s %s against %s %s)" % [id, a.pieces[id].next, a.pieces[id].back, b.pieces[id].next, b.pieces[id].back])
	# G's tile first gone, then back: J loses its way on (no joining lane loaded: dropped), then gets G again
	var c: RefCounted = Lanes.new()
	_attach_by_tile(c, _made(), [Vector2i(1, 0)])
	t.ok(c.pieces.J.next.is_empty(), "before G's tile arrives J has no way on (next %s)" % [c.pieces.J.next])
	_attach_by_tile(c, _made(), [Vector2i(2, 0)])
	t.ok(c.pieces.J.next == ["G"], "once it arrives J goes on to G (next %s)" % [c.pieces.J.next])
	var part := {"pieces": [c.pieces.G], "on": true}
	c.dispose({"key": Vector2i(2, 0)}, part)
	_attach_by_tile(c, _made(), [Vector2i(2, 0)])
	t.ok(c.pieces.J.next == ["G"], "after G's tile went and came back, still G (next %s)" % [c.pieces.J.next])
	c.dispose({"key": Vector2i(1, 0)}, {"pieces": c.pieces.values().filter(func(p: Dictionary) -> bool: return p.tile == Vector2i(1, 0)), "on": true})
	c.dispose({"key": Vector2i(2, 0)}, {"pieces": c.pieces.values().filter(func(p: Dictionary) -> bool: return p.tile == Vector2i(2, 0)), "on": true})
	t.ok(c.joins.tally.is_empty() and c.pieces.is_empty(), "with every tile gone the counts are empty (%s)" % [c.joins.tally])


## The lane graph round a world point, read straight from the composite tiles; also the counts of links as read whose
## ends are over 2 m apart and the reader's time.
func _lanes_round(at: Vector2, reverse := false) -> Dictionary:
	var lanes: RefCounted = Lanes.new()
	var keys: Array[Vector2i] = []
	for key: Vector2i in _index.tiles:
		if Vector2((key.x + 0.5) * _index.size - at.x, (key.y + 0.5) * _index.size - at.y).length() < READ_M:
			keys.append(key)
			lanes.prefix[key] = CityIndex.lane_prefix(_index, key)
	keys.sort()
	if reverse:
		keys.reverse()
	lanes.sets = _index.sets
	lanes.add_bridges(_index.bridges)
	var us := 0
	var prep_us := 0
	for key in keys:
		var tile: Dictionary = TileReader.read(_index.path(key))
		if tile.ok:
			var t1 := Time.get_ticks_usec()
			var part: Variant = lanes.prepare(tile)
			prep_us += Time.get_ticks_usec() - t1
			var t0 := Time.get_ticks_usec()
			lanes.attach(tile, part)
			us += Time.get_ticks_usec() - t0
	return {"lanes": lanes, "tiles": keys.size(), "attachMs": us / 1000.0, "prepareMs": prep_us / 1000.0}


## Links of the loaded pieces whose ends are over 2 m apart, by source and side; `raw` reads the links as read.
static func _bad(lanes: RefCounted, raw: bool) -> Dictionary:
	var out := {"total": 0, "links": 0}
	for id: String in lanes.pieces:
		var p: Dictionary = lanes.pieces[id]
		for side: String in ["next", "back"]:
			var list: Array = p[("nx0" if side == "next" else "bk0") if raw else side]
			for r: Variant in list:
				var q: Dictionary = lanes.pieces.get(str(r), {})
				if q.is_empty():
					continue
				out.links = int(out.links) + 1
				if LaneJoins.joined(p, q, side == "next"):
					continue
				var src := "bridge" if str(r) in (p.br as Array) else str(p.src)
				var k := "%s %s" % [src, side]
				out[k] = int(out.get(k, 0)) + 1
				out.total = int(out.total) + 1
	return out


func _site_at(pin_id: String) -> Variant:
	var pin: Dictionary = (SpawnPins.load_all().get("pins", {}) as Dictionary).get(pin_id, {})
	if pin.is_empty():
		return null
	var w: Dictionary = WorldFrame.from_index(_index.raw).geo_to_world(float(pin.lat), float(pin.lon))
	return Vector2(float(w.x), float(w.z))


func _city() -> bool:
	if _index == null:
		_index = TileIndex.open(CityIndex.CITY_DIR)
	if _index.error != "" or str(_index.stage) != "city":
		t.skip("no composite city tiles here (%s): npm run rimtiles in the main checkout" % _index.error)
		return false
	return true


func test_no_link_left_whose_ends_do_not_meet_round_three_sites() -> void:
	if not _city():
		return
	for pin_id: String in SITES:
		var at: Variant = _site_at(pin_id)
		t.ok(at != null, "the pin %s is known" % pin_id)
		if at == null:
			continue
		var r := _lanes_round(at)
		var lanes: RefCounted = r.lanes
		var before := _bad(lanes, true)
		var after := _bad(lanes, false)
		print("    %s: %d tiles, %d pieces, %d links; over 2 m as read %s" % [pin_id, int(r.tiles), lanes.pieces.size(), int(before.links), before])
		print("      clean: over 2 m %d; reader %s; main thread attach %.1f ms in all (%.2f ms a tile), of it the join check %.1f ms; worker prepare %.1f ms; %d pieces checked again on the main thread" % [int(after.total), lanes.joins.report(), float(r.attachMs), float(r.attachMs) / maxf(1.0, float(r.tiles)), lanes.joins.cost_us / 1000.0, float(r.prepareMs), lanes.joins.cleaned])
		t.ok(int(after.total) == 0, "%s: no next or back link whose ends are over 2 m apart (%d; %d as read)" % [pin_id, int(after.total), int(before.total)])
		# every junction path with a lane starting at its end keeps a next
		var lost := 0
		for id: String in lanes.pieces:
			var p: Dictionary = lanes.pieces[id]
			if str(p.kind) == "path" and (p.next as Array).is_empty() and lanes.joins.joiner_loaded(p) != "":
				lost += 1
		t.ok(lost == 0, "%s: every junction path with a joining lane keeps a next (%d without)" % [pin_id, lost])
		if pin_id == "cp_inner_circle":
			var rev: RefCounted = _lanes_round(at, true).lanes
			var differ := 0
			for id: String in lanes.pieces:
				if lanes.pieces[id].next != rev.pieces[id].next or lanes.pieces[id].back != rev.pieces[id].back:
					differ += 1
			t.ok(differ == 0, "%s: tiles read in the other order give the same links (%d pieces differ)" % [pin_id, differ])


## The route's pieces in order: the largest gap from one piece's end to the next one's start, and its length.
static func _gaps(lanes: RefCounted, ids: PackedStringArray) -> Dictionary:
	var worst := 0.0
	var at := ""
	for k in ids.size() - 1:
		var a: PackedVector3Array = lanes.pieces[ids[k]].pts
		var b: PackedVector3Array = lanes.pieces[ids[k + 1]].pts
		var g := a[a.size() - 1].distance_to(b[0])
		if g > worst:
			worst = g
			at = "%s > %s" % [ids[k], ids[k + 1]]
	return {"max": worst, "at": at}


func test_a_car_route_across_the_cp_arc_has_no_gap() -> void:
	if not _city():
		return
	var at: Variant = _site_at("cp_inner_circle")
	if at == null:
		t.ok(false, "the pin cp_inner_circle is known")
		return
	var lanes: RefCounted = _lanes_round(at).lanes
	var pin: Dictionary = (SpawnPins.load_all().pins as Dictionary).cp_inner_circle
	var start: Dictionary = lanes.snap(at.x, at.y, deg_to_rad(float(pin.headingDeg)), 30.0)
	t.ok(not start.is_empty(), "a lane under the cp_inner_circle pin")
	if start.is_empty():
		return
	var router := LaneRouter.new(lanes)
	# across the arc: the far side of the inner circle, 260 m north of the pin
	var to := Vector3(at.x, float((start.pos as Vector3).y), at.y - 260.0)
	var r: Dictionary = router.route_to(start.pos, to, "car", float(start.heading))
	t.ok(bool(r.ok), "a car route from the pin across the CP arc (%s)" % r.reason)
	if not bool(r.ok):
		return
	var g := _gaps(lanes, r.ids)
	# the same route on the links as read
	for id: String in lanes.pieces:
		lanes.pieces[id]["next"] = lanes.pieces[id].nx0
		lanes.pieces[id]["back"] = lanes.pieces[id].bk0
	var r0: Dictionary = router.route_to(start.pos, to, "car", float(start.heading))
	var g0 := _gaps(lanes, r0.ids) if bool(r0.ok) else {"max": -1.0, "at": ""}
	print("    CP arc route: %d pieces, %.0f m, largest gap %.2f m (%s); on the links as read %.0f m, largest gap %.2f m (%s)" % [
		r.ids.size(), float(r.lengthM), float(g.max), g.at, float(r0.get("lengthM", 0.0)), float(g0.max), g0.at])
	t.ok(float(g.max) <= LaneJoins.JOIN_M, "the route's pieces join: largest gap %.2f m (at most 2 m)" % float(g.max))
	t.ok(r.ids.size() > 3 and float(r.lengthM) > 150.0, "and it goes round the arc (%d pieces, %.0f m)" % [r.ids.size(), float(r.lengthM)])
