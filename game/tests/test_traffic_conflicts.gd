## (P2-1105) The traffic conflict table (game/ai/traffic_conflicts.gd, TRAFFIC_FOUNDATION.md 3.2 and 3.3): where two
## lane pieces' corridors meet, found once from geometry. Made graphs far from every tile (as test_traffic_way.gd builds
## them): three crossing paths give three crossings at the stretches the corridors' own geometry gives, within 0.5 m; a
## merge at 7.5 degrees gives one merge; lanes 3.5 m apart give none and 2.2 m apart side by side; a deck 6 m over a road
## none; a piece and its own next none. On the composite city's tiles of the three soak sites (test_traffic_separation.gd)
## the table is built tile by tile as they attach, its counts by kind and build times printed with the machine load,
## and every shared part traffic_way.gd parts() finds there is in it. Skips the sites without the city tiles.
extends RefCounted

const Conf := preload("res://ai/traffic_conflicts.gd")
const Way := preload("res://ai/traffic_way.gd")
const WayTest := preload("res://tests/test_traffic_way.gd")
const LanesSys := preload("res://world/systems/lanes.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")

var t
var tree: SceneTree

## The made graphs, far from every zone and every tile (test_traffic_way.gd O).
const O := Vector3(-21000.0, 0.0, 21000.0)
## A stretch end may be this far from where the corridors' geometry puts it, metres.
const TOL_M := 0.5
## The soak sites (test_traffic_separation.gd SITES) and the reach round each pin where parts() is compared, metres.
const SITES := ["cp_inner_circle", "ito_flyover_south", "frame_ring_road_isbt"]
const READ_M := 520.0
const PARTS_M := 260.0
## parts() measures its lines at points 1 m apart along the plan, the table along the line in 3D: a part whose lines
## come within this of the touch margin is judged by that sampling, not counted as missing, metres.
const EDGE_M := 0.03


func _lanes(list: Array) -> RefCounted:
	var lanes: RefCounted = LanesSys.new()
	var made: Array[Dictionary] = []
	for w: Array in list:
		var pts := PackedVector3Array()
		var length := 0.0
		for v: Vector3 in w[2]:
			pts.append(O + v)
			if pts.size() > 1:
				length += pts[pts.size() - 2].distance_to(pts[pts.size() - 1])
		made.append({"id": w[0], "of": "", "kind": w[1], "cls": "service", "layer": 0, "width": 3.5, "next": w[3], "back": w[4] if w.size() > 4 else [],
			"modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO, "pts": pts, "length": length, "cells": LanesSys._cells_of(pts)})
	lanes.attach({}, {"pieces": made, "on": false})
	return lanes


static func _all(lanes: RefCounted) -> PackedStringArray:
	var ids := PackedStringArray()
	for id: String in lanes.pieces:
		ids.append(id)
	return ids


## Every pair once: [[x, entry on x]] with x < entry.q.
static func _pairs(lanes: RefCounted) -> Array:
	var out := []
	for id: String in lanes.pieces:
		for c: Dictionary in Conf.of(lanes.pieces[id]):
			if id < str(c.q):
				out.append([id, c])
	return out


## Where two straight pieces' corridors (half widths cx, cq) meet on X, by their geometry: X's line at u metres from
## the crossing comes within cx + cq of Q's line (less the touch margin) while |u| sin a < cx + cq - TOUCH_M.
static func _expect(X: Dictionary, Q: Dictionary, cx: float, cq: float) -> Vector2:
	var xp: PackedVector3Array = X.pts
	var qp: PackedVector3Array = Q.pts
	var a0 := Vector2(xp[0].x, xp[0].z)
	var a1 := Vector2(xp[xp.size() - 1].x, xp[xp.size() - 1].z)
	var b0 := Vector2(qp[0].x, qp[0].z)
	var b1 := Vector2(qp[qp.size() - 1].x, qp[qp.size() - 1].z)
	var hit: Variant = Geometry2D.segment_intersects_segment(a0, a1, b0, b1)
	if hit == null:
		return Vector2(INF, -INF)
	var cs := absf((a1 - a0).normalized().dot((b1 - b0).normalized()))
	var half := (cx + cq - Conf.TOUCH_M) / sqrt(1.0 - cs * cs)
	var at := a0.distance_to(hit as Vector2)
	return Vector2(maxf(0.0, at - half), minf(a0.distance_to(a1), at + half))


## Acceptance 1: the made site of test_traffic_way.gd (paths A, B, C crossing at 15, 22 and 7.5 degrees between their
## feeder and exit lanes): three crossings, each stretch within 0.5 m of where the corridors' geometry puts it.
func test_three_crossing_paths_give_three_crossings() -> void:
	var lanes: RefCounted = WayTest.new()._site()
	var r := Conf.build(lanes, _all(lanes))
	var pairs := _pairs(lanes)
	var names := pairs.map(func(w: Array) -> String: return "%s-%s %s" % [w[0], w[1].q, w[1].kind])
	t.ok(pairs.size() == 3 and int(r.crossing) == 3, "three crossings and nothing else (%s, %s)" % [names, r])
	for w: Array in pairs:
		var X: Dictionary = lanes.piece(str(w[0]))
		var Q: Dictionary = lanes.piece(str(w[1].q))
		var c: Dictionary = w[1]
		t.ok(str(c.kind) == "crossing", "%s-%s is a crossing (%s)" % [X.id, Q.id, c.kind])
		var cx := Conf.corridor(X)
		var cq := Conf.corridor(Q)
		var ex := _expect(X, Q, cx, cq)
		var eq := _expect(Q, X, cq, cx)
		print("    %s-%s: on %s %.2f to %.2f m (geometry %.2f to %.2f), on %s %.2f to %.2f m (geometry %.2f to %.2f)" % [X.id, Q.id, X.id, c.s0, c.s1, ex.x, ex.y, Q.id, c.q0, c.q1, eq.x, eq.y])
		t.near(float(c.s0), ex.x, TOL_M, "%s-%s starts on %s" % [X.id, Q.id, X.id])
		t.near(float(c.s1), ex.y, TOL_M, "%s-%s ends on %s" % [X.id, Q.id, X.id])
		t.near(float(c.q0), eq.x, TOL_M, "%s-%s starts on %s" % [X.id, Q.id, Q.id])
		t.near(float(c.q1), eq.y, TOL_M, "%s-%s ends on %s" % [X.id, Q.id, Q.id])
	var a: Dictionary = lanes.piece("A")
	t.ok(Conf.of(a).size() == 2 and Conf.of(lanes.piece("FA")).is_empty(), "the table is kept on both pieces of a pair; a feeder lane and its own path are not a conflict")


## Acceptance 1: two junction paths 40 m long into one lane at 7.5 degrees give one merge, ending where they join; two
## paths out of one lane's end give one diverge.
func test_a_merge_at_7_5_degrees_and_a_diverge() -> void:
	var r := deg_to_rad(7.5)
	var j := Vector3(0, 0, -40)
	var m2 := j + Vector3(sin(r), 0, cos(r)) * 40.0
	var lanes := _lanes([
		["M1", "path", [Vector3.ZERO, Vector3(0, 0, -20), j], ["L"]],
		["M2", "path", [m2, m2.lerp(j, 0.5), j], ["L"]],
		["L", "lane", [j, Vector3(0, 0, -100)], ["D1", "D2"], ["M1", "M2"]],
		["D1", "path", [Vector3(0, 0, -100), Vector3(0, 0, -140)], [], ["L"]],
		["D2", "path", [Vector3(0, 0, -100), Vector3(0, 0, -100) + Vector3(-sin(r), 0, -cos(r)) * 40.0], [], ["L"]],
	])
	var res := Conf.build(lanes, _all(lanes))
	var pairs := _pairs(lanes)
	t.ok(pairs.size() == 2 and int(res.merge) == 1 and int(res.diverge) == 1, "one merge and one diverge (%s)" % [res])
	for w: Array in pairs:
		var c: Dictionary = w[1]
		if str(c.kind) == "merge":
			var cx := Conf.corridor(lanes.piece("M1"))
			var half := (cx + cx - Conf.TOUCH_M) / sin(r)
			print("    merge M1-M2 on M1 %.2f to %.2f m (geometry %.2f to 40.00)" % [c.s0, c.s1, 40.0 - half])
			t.near(float(c.s1), 40.0, TOL_M, "the merge runs to the join on M1")
			t.near(float(c.s0), 40.0 - half, TOL_M, "the merge starts where the corridors first meet on M1")


## Acceptance 1: two lanes 3.5 m wide side by side 3.5 m apart only touch; 2.2 m apart they meet side by side along
## their whole length. A lane coming the other way 3.5 m off is no conflict either.
func test_lanes_side_by_side() -> void:
	var lanes := _lanes([
		["P", "lane", [Vector3.ZERO, Vector3(0, 0, -100)], []],
		["P35", "lane", [Vector3(3.5, 0, 0), Vector3(3.5, 0, -100)], []],
		["P35o", "lane", [Vector3(-3.5, 0, -100), Vector3(-3.5, 0, 0)], []],
	])
	var res := Conf.build(lanes, _all(lanes))
	t.ok(int(res.pairs) == 0, "lanes 3.5 m apart give no conflict (%s)" % [res])
	var near := _lanes([
		["P", "lane", [Vector3.ZERO, Vector3(0, 0, -100)], []],
		["P22", "lane", [Vector3(2.2, 0, 0), Vector3(2.2, 0, -50), Vector3(2.2, 0, -100)], []],
	])
	res = Conf.build(near, _all(near))
	var pairs := _pairs(near)
	t.ok(pairs.size() == 1 and int(res.side) == 1, "lanes 2.2 m apart give one side by side (%s)" % [res])
	if pairs.size() == 1:
		var c: Dictionary = pairs[0][1]
		t.ok(absf(float(c.s0)) < TOL_M and absf(float(c.s1) - 100.0) < TOL_M and absf(float(c.q0)) < TOL_M and absf(float(c.q1) - 100.0) < TOL_M, "side by side along the whole of both (%s)" % [c])


## Acceptance 1: a deck 6 m over a road it crosses is no conflict; at 2 m it would be a crossing (one level).
func test_a_deck_over_a_road() -> void:
	for w: Array in [[6.0, 0], [2.0, 1]]:
		var h: float = w[0]
		var lanes := _lanes([
			["R", "lane", [Vector3(-50, 0, -50), Vector3(50, 0, -50)], []],
			["D", "lane", [Vector3(0, h, 0), Vector3(0, h, -50), Vector3(0, h, -100)], []],
		])
		var res := Conf.build(lanes, _all(lanes))
		t.ok(int(res.pairs) == int(w[1]) and int(res.crossing) == int(w[1]), "a deck %.0f m over the road: %d conflicts (%s)" % [h, int(w[1]), res])


## A piece and its own next are no conflict; dropping a piece takes its entries off the pieces it met; building again
## never doubles an entry.
func test_next_drop_and_rebuild() -> void:
	var lanes := _lanes([
		["L1", "lane", [Vector3.ZERO, Vector3(0, 0, -50)], ["L2"]],
		["L2", "lane", [Vector3(0, 0, -50), Vector3(0, 0, -100)], [], ["L1"]],
		["X", "lane", [Vector3(-30, 0, -70), Vector3(30, 0, -70)], []],
	])
	var res := Conf.build(lanes, _all(lanes))
	t.ok(int(res.pairs) == 1 and Conf.of(lanes.piece("L1")).is_empty(), "a lane and its own next: no conflict; the cross lane meets L2 (%s)" % [res])
	Conf.build(lanes, PackedStringArray(["X"]))
	Conf.build(lanes, _all(lanes))
	t.ok(Conf.of(lanes.piece("L2")).size() == 1 and Conf.of(lanes.piece("X")).size() == 1, "built again: one entry each, never doubled")
	Conf.drop(lanes, PackedStringArray(["X"]))
	t.ok(Conf.of(lanes.piece("L2")).is_empty() and not lanes.piece("X").has("cf"), "dropped: off both pieces")


## Acceptance 2: on the composite city's tiles of the three soak sites, read and built tile by tile as they attach;
## counts by kind and build time per tile printed with the load; every shared part parts() finds round the pin is in
## the table and every entry has its mirror on the other piece.
func test_the_soak_sites() -> void:
	var index: RefCounted = TileIndex.open(CityIndex.CITY_DIR)
	if index.error != "" or str(index.stage) != "city":
		t.skip("no composite city tiles here (%s): npm run rimtiles in the main checkout" % index.error)
		return
	print("    machine load %s" % _load())
	for pin_id: String in SITES:
		_site(index, pin_id)


func _site(index: RefCounted, pin_id: String) -> void:
	var pin: Dictionary = (SpawnPins.load_all().get("pins", {}) as Dictionary).get(pin_id, {})
	t.ok(not pin.is_empty(), "the pin %s is known" % pin_id)
	if pin.is_empty():
		return
	var w: Dictionary = WorldFrame.from_index(index.raw).geo_to_world(float(pin.lat), float(pin.lon))
	var at := Vector2(float(w.x), float(w.z))
	var lanes: RefCounted = LanesSys.new()
	var keys: Array[Vector2i] = []
	for key: Vector2i in index.tiles:
		if Vector2((key.x + 0.5) * index.size - at.x, (key.y + 0.5) * index.size - at.y).length() < READ_M:
			keys.append(key)
			lanes.prefix[key] = CityIndex.lane_prefix(index, key)
	lanes.add_bridges(index.bridges)
	var sum := {"pairs": 0, "crossing": 0, "merge": 0, "diverge": 0, "side": 0, "ms": 0.0, "pieces": 0}
	var worst := 0.0
	var rows := PackedStringArray()
	for key in keys:
		var tile: Dictionary = TileReader.read(index.path(key))
		if not tile.ok:
			continue
		lanes.attach(tile, lanes.prepare(tile))
		var r := Conf.build_tile(lanes, key)
		for k: String in sum:
			sum[k] = sum[k] + r[k]
		worst = maxf(worst, float(r.ms))
		rows.append("%s %d pieces %d pairs (%d x, %d m, %d d, %d s) %.0f ms" % [key, r.pieces, r.pairs, r.crossing, r.merge, r.diverge, r.side, r.ms])
	print("    %s: %d tiles, %d pieces: %d conflicts: %d crossing, %d merge, %d diverge, %d side; build %.0f ms in all, %.0f ms a tile, worst tile %.0f ms (load %s)" % [
		pin_id, keys.size(), sum.pieces, sum.pairs, sum.crossing, sum.merge, sum.diverge, sum.side, sum.ms, float(sum.ms) / maxf(1.0, keys.size()), worst, _load()])
	print("      " + "\n      ".join(rows))
	t.ok(int(sum.pairs) > 0, "%s: conflicts found (%d)" % [pin_id, int(sum.pairs)])
	# every entry has its mirror
	var bad_mirror := 0
	for id: String in lanes.pieces:
		for c: Dictionary in Conf.of(lanes.pieces[id]):
			var back: Array = Conf.of(lanes.piece(str(c.q))).filter(func(e: Dictionary) -> bool: return str(e.q) == id)
			if back.size() != 1 or str(back[0].kind) != str(c.kind):
				bad_mirror += 1
	t.ok(bad_mirror == 0, "%s: every entry has one mirror of its kind on the other piece (%d without)" % [pin_id, bad_mirror])
	# every shared part of traffic_way.gd parts() round the pin is in the table, where the corridors meet. parts() looks
	# at every two lines within 5 m (CONF_M): two turning paths side by side 3.5 m apart are one of its parts, and by
	# acceptance 1 no conflict. So a part whose lines never come nearer than the two corridors is counted apart (the
	# corridors cannot meet there); every other part must be in the table.
	var host := _Host.new()
	host.lanes = lanes
	var seen := 0
	var apart := 0
	var miss := PackedStringArray()
	var t0 := Time.get_ticks_msec()
	for id: String in lanes.pieces:
		var X: Dictionary = lanes.pieces[id]
		var pts: PackedVector3Array = X.pts
		if pts.size() < 2 or str(X.kind) != "path" or Vector2(pts[0].x, pts[0].z).distance_to(at) > PARTS_M:
			continue
		for c: Dictionary in Way.parts(host, X):
			seen += 1
			if Conf.of(X).any(func(e: Dictionary) -> bool: return str(e.q) == str(c.q)):
				continue
			var sum_c := Conf.corridor(X) + Conf.corridor(lanes.piece(str(c.q)))
			if float(c.d) >= sum_c - Conf.TOUCH_M - EDGE_M:
				apart += 1
			else:
				var Q: Dictionary = lanes.piece(str(c.q))
				miss.append("%s-%s (lines %.2f m apart, corridors %.2f, linked %s, next %s / %s, back %s / %s)" % [id, c.q, float(c.d), sum_c, Conf._linked(X, Q), X.next, Q.next, X.back, Q.back])
	var side := {}
	for wp: Array in _pairs(lanes):
		if str(wp[1].kind) == "side":
			var kk := "%s-%s" % [str(lanes.piece(str(wp[0])).kind), str(lanes.piece(str(wp[1].q)).kind)]
			kk = "lane-path" if kk == "path-lane" else kk
			side[kk] = int(side.get(kk, 0)) + 1
	print("    %s: side by side by kinds %s; %d shared parts of parts() on paths within %.0f m: %d in the table, %d with lines the corridors apart, %d missing (%d ms)%s" % [pin_id, side, seen, PARTS_M, seen - apart - miss.size(), apart, miss.size(), Time.get_ticks_msec() - t0, (": " + ", ".join(miss.slice(0, 12))) if not miss.is_empty() else ""])
	t.ok(seen > 0 and miss.is_empty(), "%s: every shared part parts() finds where the corridors meet is in the table (%d of %d missing)" % [pin_id, miss.size(), seen - apart])
	host.free()


static func _load() -> String:
	var out := []
	if OS.execute("sysctl", ["-n", "vm.loadavg"], out) == 0 and not out.is_empty():
		return str(out[0]).strip_edges().trim_prefix("{ ").trim_suffix(" }")
	var f := FileAccess.open("/proc/loadavg", FileAccess.READ)
	return f.get_line() if f != null else "?"


class _Host extends Node:
	var agents: Array = []
	var lanes: RefCounted
	var now := 0.0
