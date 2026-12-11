## The pursuit planner (P2-1161, game/police/pursuit_plan.gd), pure logic on the lane graph: on the committed test tiles
## (game/world/test_tiles, the ITO flyover and part of Connaught Place, read as data) 20 seeded target states each get a
## barricade at a real junction 80 to 400 m ahead on the target's own lane chain, at grade, with the kerb lane left open
## and the cars clear of buildings; intercept routes keep to pieces the car mode may use and end on the arm; four box-in
## slots round a stopped car, clear of buildings; one plan's cost. A made site checks the walk past a too-near, a deck
## and a too-narrow junction and the spawn filter.
extends RefCounted

const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const Lanes := preload("res://world/systems/lanes.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const Plan := preload("res://police/pursuit_plan.gd")
const TILES := "res://world/test_tiles/"
const SEED := 1161
const STATES := 20
## The made site, far from every tile and every other test's site.
const O := Vector3(-31000.0, 0.0, 31000.0)

var t
var tree: SceneTree

static var _lanes_cache: RefCounted = null
## Roof triangles of the test tiles' building and landmark meshes: 16 m cell -> [[a, b, c (Vector2), y]].
static var _roofs: Dictionary = {}


func _lanes() -> RefCounted:
	if _lanes_cache != null:
		return _lanes_cache
	var index: RefCounted = TileIndex.open(TILES)
	if index.error != "":
		t.ok(false, "the test tiles open (%s)" % index.error)
		return null
	var lanes: RefCounted = Lanes.new()
	for key: Vector2i in index.tiles:
		var tile: Dictionary = TileReader.read(index.path(key))
		if not tile.ok:
			continue
		lanes.attach(tile, lanes.prepare(tile))
		_add_roofs(tile)
	_lanes_cache = lanes
	return lanes


## The up-facing triangles of a tile's building and landmark meshes (their roofs: the footprints in plan).
func _add_roofs(tile: Dictionary) -> void:
	var o: Vector3 = tile.origin
	for m: Dictionary in tile.header.meshes:
		if not (str(m.get("material", "")) in ["building", "landmark"]):
			continue
		var pos := TileReader.vec3(tile, int(m.pos), int(m.vertices))
		var idx := TileReader.ints(tile, int(m.idx), int(m.indices))
		for k in range(0, idx.size() - 2, 3):
			var a := pos[idx[k]] + o
			var b := pos[idx[k + 1]] + o
			var c := pos[idx[k + 2]] + o
			var n := (b - a).cross(c - a)
			if n.length() < 1e-4 or absf(n.normalized().y) < 0.7:
				continue
			var tri := [Vector2(a.x, a.z), Vector2(b.x, b.z), Vector2(c.x, c.z), maxf(a.y, maxf(b.y, c.y))]
			var lo := Vector2i(floori(minf(a.x, minf(b.x, c.x)) / 16.0), floori(minf(a.z, minf(b.z, c.z)) / 16.0))
			var hi := Vector2i(floori(maxf(a.x, maxf(b.x, c.x)) / 16.0), floori(maxf(a.z, maxf(b.z, c.z)) / 16.0))
			for cx in range(lo.x, hi.x + 1):
				for cz in range(lo.y, hi.y + 1):
					var key := Vector2i(cx, cz)
					if not _roofs.has(key):
						_roofs[key] = []
					(_roofs[key] as Array).append(tri)


## True when a roof stands over the point more than 1.5 m above it: the point is inside a building.
static func in_building(p: Vector3) -> bool:
	var q := Vector2(p.x, p.z)
	for tri: Array in _roofs.get(Vector2i(floori(p.x / 16.0), floori(p.z / 16.0)), []):
		if float(tri[3]) > p.y + 1.5 and Geometry2D.point_is_inside_triangle(q, tri[0], tri[1], tri[2]):
			return true
	return false


## A footprint is clear of buildings: a 0.5 m grid over it, edges included.
static func footprint_clear(pos: Vector3, h: float, len_m := Plan.CAR_LEN, wid_m := Plan.CAR_W) -> bool:
	var d := Plan.dir_of(h)
	var r := Plan.right_of(h)
	var na := int(ceil(len_m / 0.5))
	var nb := int(ceil(wid_m / 0.5))
	for i in na + 1:
		for j in nb + 1:
			var q := Vector2(pos.x, pos.z) + d * (len_m * (float(i) / na - 0.5)) + r * (wid_m * (float(j) / nb - 0.5))
			if in_building(Vector3(q.x, pos.y, q.y)):
				return false
	return true


## The lane pieces a target may start on: lanes the car mode may use, 12 m long or more, sorted by id.
func _starts(lanes: RefCounted, layer := 99) -> Array:
	var out: Array = []
	for id: String in lanes.pieces:
		var p: Dictionary = lanes.pieces[id]
		if str(p.kind) == "lane" and LaneRouter.usable(p, "car") and float(p.length) >= 12.0 and (layer == 99 or int(p.layer) == layer):
			out.append(id)
	out.sort()
	return out


## The point `m` metres along a piece.
static func _at(p: Dictionary, m: float) -> Vector3:
	var pts: PackedVector3Array = p.pts
	var left := m
	for i in pts.size() - 1:
		var l := pts[i].distance_to(pts[i + 1])
		if left <= l and l > 1e-4:
			return pts[i].lerp(pts[i + 1], left / l)
		left -= l
	return pts[pts.size() - 1]


## A seeded target state on a start piece: {piece, pos, heading, speed}.
func _state(lanes: RefCounted, rng: RandomNumberGenerator, ids: Array) -> Dictionary:
	var id: String = ids[rng.randi_range(0, ids.size() - 1)]
	var p: Dictionary = lanes.piece(id)
	var pos := _at(p, float(p.length) * rng.randf_range(0.1, 0.9))
	var c: Dictionary = lanes.closest_on(id, pos.x, pos.y, pos.z)
	return {"piece": id, "pos": pos, "heading": float(c.heading), "speed": rng.randf_range(4.0, 22.0)}


## Up to `want` seeded states that get a barricade, with the draws and the reasons of those that did not.
func _plans(lanes: RefCounted, want: int, ids: Array, seed: int) -> Dictionary:
	var planner: RefCounted = Plan.new(lanes)
	var rng := RandomNumberGenerator.new()
	rng.seed = seed
	var got: Array = []
	var why := {}
	var draws := 0
	while got.size() < want and draws < want * 10:
		draws += 1
		var s := _state(lanes, rng, ids)
		var bar: Dictionary = planner.barricade(s)
		if bar.ok:
			got.append([s, bar])
		else:
			why[bar.reason.get_slice(" (", 0)] = int(why.get(bar.reason.get_slice(" (", 0), 0)) + 1
	return {"got": got, "draws": draws, "why": why}


## The faults of one barricade against the rules, read from the graph on its own (not the planner's helpers).
func _faults(lanes: RefCounted, s: Dictionary, bar: Dictionary) -> Array:
	var f: Array = []
	var ahead := float(bar.aheadM)
	if ahead < 80.0 or ahead > 400.0 or ahead < float(bar.minAheadM) - 1e-3:
		f.append("ahead %.1f m (min %.1f)" % [ahead, float(bar.minAheadM)])
	# ahead on the target's own lane chain: a next-linked run from its piece to the junction's entry path
	var chain: PackedStringArray = bar.chain
	var run := -float(bar.target.t)
	var linked := chain.size() >= 2 and chain[0] == str(s.piece)
	for k in chain.size() - 1:
		linked = linked and str(chain[k + 1]) in (lanes.piece(chain[k]).next as Array)
		run += float(lanes.piece(chain[k]).length)
	if not linked or absf(run - ahead) > 0.5:
		f.append("the chain to the junction is not the target's (linked %s, %.1f m against %.1f)" % [linked, run, ahead])
	var jid := str(bar.junction.id)
	var entry: Dictionary = lanes.piece(chain[chain.size() - 1])
	if Plan.junction_of(entry) != jid:
		f.append("the chain ends on %s, not a path of %s" % [entry.id, jid])
	# the junction at grade, and real: three roads or more run into or out of its paths
	var paths := {}
	for id: String in lanes.pieces:
		if Plan.junction_of(lanes.pieces[id]) == jid:
			paths[id] = true
			if int(lanes.pieces[id].layer) != 0:
				f.append("path %s of the junction is on layer %d" % [id, int(lanes.pieces[id].layer)])
	var roads := {}
	for id: String in lanes.pieces:
		var p: Dictionary = lanes.pieces[id]
		if str(p.kind) != "lane":
			continue
		for n: Variant in p.next:
			if paths.has(str(n)):
				roads[Plan.road_of(p)] = true
		if not roads.has(Plan.road_of(p)):
			for pid: String in paths:
				if id in (lanes.piece(pid).next as Array):
					roads[Plan.road_of(p)] = true
	if roads.size() < 3:
		f.append("junction %s joins %d roads" % [jid, roads.size()])
	# the arm: two lanes or more, 6 m or more, at grade; the kerb lane open; the cars across the rest, clear of buildings
	var arm: Dictionary = bar.arm
	if (arm.lanes as Array).size() < 2 or float(arm.widthM) < 6.0:
		f.append("arm %d lanes %.1f m" % [(arm.lanes as Array).size(), float(arm.widthM)])
	for l: Dictionary in arm.lanes:
		if int(lanes.piece(str(l.piece)).layer) != 0:
			f.append("arm lane %s off grade" % l.piece)
	var open_w := float(arm.openEdge) - float(arm.leftEdge)
	if open_w < 2.0 or absf(open_w - float((arm.lanes as Array)[0].width)) > 1e-3:
		f.append("open %.2f m is not the kerb lane's width" % open_w)
	var ref: Vector3 = arm.ref
	var rr := Plan.right_of(float(arm.heading))
	var stands: Array = bar.stands
	for st: Dictionary in stands:
		for c: Vector2 in Plan.corners(st.pos, float(st.heading)):
			var lat := (c - Vector2(ref.x, ref.z)).dot(rr)
			if lat < float(arm.openEdge) - 0.01 or lat > float(arm.rightEdge) + 0.01:
				f.append("a car corner at %.2f m across, outside %.2f to %.2f" % [lat, float(arm.openEdge), float(arm.rightEdge)])
		if int(lanes.piece(str(st.piece)).layer) != 0 or not footprint_clear(st.pos, float(st.heading)):
			f.append("a car stands off grade or in a building at %s" % st.pos)
	if stands.size() != Plan.BARRICADE_CARS or Plan.overlaps(Plan.corners(stands[0].pos, stands[0].heading), Plan.corners(stands[1].pos, stands[1].heading)):
		f.append("the barricade cars overlap or are not %d" % Plan.BARRICADE_CARS)
	return f


func test_twenty_seeded_targets_get_a_barricade_ahead_at_grade_with_the_kerb_lane_open() -> void:
	var lanes := _lanes()
	if lanes == null:
		return
	var res := _plans(lanes, STATES, _starts(lanes), SEED)
	var got: Array = res.got
	t.ok(got.size() == STATES, "%d seeded targets got a barricade in %d draws (the others: %s)" % [got.size(), int(res.draws), res.why])
	var bad := 0
	var lo := INF
	var hi := 0.0
	var js := {}
	for g: Array in got:
		var f := _faults(lanes, g[0], g[1])
		bad += 0 if f.is_empty() else 1
		t.ok(f.is_empty(), "target on %s: %s" % [g[0].piece, f])
		lo = minf(lo, float(g[1].aheadM))
		hi = maxf(hi, float(g[1].aheadM))
		js[g[1].junction.id] = true
	print("    %d barricades, %d with a fault, %.0f to %.0f m ahead, %d junctions" % [got.size(), bad, lo, hi, js.size()])


func test_a_target_on_the_flyover_deck_gets_its_barricade_at_grade() -> void:
	var lanes := _lanes()
	if lanes == null:
		return
	var res := _plans(lanes, 3, _starts(lanes, 1), SEED + 1)
	var got: Array = res.got
	t.ok(got.size() >= 1, "targets on the ITO deck get a barricade (%d in %d draws: %s)" % [got.size(), int(res.draws), res.why])
	for g: Array in got:
		t.ok(_faults(lanes, g[0], g[1]).is_empty(), "deck target on %s: the barricade is ahead and at grade (%s)" % [g[0].piece, _faults(lanes, g[0], g[1])])


func test_intercept_routes_keep_to_the_mode_and_end_on_the_arm() -> void:
	var lanes := _lanes()
	if lanes == null:
		return
	var planner: RefCounted = Plan.new(lanes)
	var ids := _starts(lanes, 0)
	var got: Array = _plans(lanes, STATES, _starts(lanes), SEED).got
	var rng := RandomNumberGenerator.new()
	rng.seed = SEED + 2
	var routes := 0
	var wrong := 0
	var off_arm := 0
	var near := 0
	for g: Array in got:
		var s: Dictionary = g[0]
		var bar: Dictionary = g[1]
		var spawns: Array = []
		while spawns.size() < 16:
			var p: Dictionary = lanes.piece(ids[rng.randi_range(0, ids.size() - 1)])
			var at := _at(p, float(p.length) * 0.5)
			if at.distance_to(s.pos) < 700.0:
				spawns.append({"pos": at, "piece": p.id, "heading": NAN, "hidden": spawns.size() % 5 != 4})
		for mode: String in ["emergency", "car"]:
			var list: Array = planner.intercepts(bar, s.pos, spawns, 3, mode)
			for r: Dictionary in list:
				routes += 1
				var sp: Dictionary = spawns[int(r.spawn)]
				var sv: Vector3 = sp.pos
				if not bool(sp.hidden) or Vector2(sv.x - s.pos.x, sv.z - s.pos.z).length() <= 120.0:
					near += 1
				var rid: PackedStringArray = r.ids
				for k in rid.size():
					if not LaneRouter.usable(lanes.piece(rid[k]), mode) or (k > 0 and not (rid[k] in (lanes.piece(rid[k - 1]).next as Array))):
						wrong += 1
				if not (rid[rid.size() - 1] in (bar.arm.pieces as PackedStringArray)):
					off_arm += 1
	t.ok(routes >= STATES, "intercept routes found for the 20 barricades (%d)" % routes)
	t.ok(wrong == 0, "0 route pieces the mode may not use or that do not follow on (%d)" % wrong)
	t.ok(off_arm == 0, "every route ends on the chosen arm (%d do not)" % off_arm)
	t.ok(near == 0, "no route starts from a spawn in sight or within 120 m (%d)" % near)


func test_four_box_in_slots_round_a_stopped_car_clear_of_buildings() -> void:
	var lanes := _lanes()
	if lanes == null:
		return
	var planner: RefCounted = Plan.new(lanes)
	var ids := _starts(lanes, 0)
	var rng := RandomNumberGenerator.new()
	rng.seed = SEED + 3
	var clear := func(p: Vector3) -> bool: return not in_building(p)
	var four := 0
	var faults: Array = []
	var roles := {}
	for k in STATES:
		var s := _state(lanes, rng, ids)
		var res: Dictionary = planner.box_in({"pos": s.pos, "heading": s.heading}, clear)
		var slots: Array = res.slots
		if res.ok and slots.size() == 4:
			four += 1
		else:
			faults.append("%s: %s" % [s.piece, res.reason])
		var car := Plan.corners(s.pos, float(s.heading), 4.6, 1.9)
		for i in slots.size():
			var sl: Dictionary = slots[i]
			roles[str(sl.role) + ":" + str(snappedf(wrapf(float(sl.heading) - float(s.heading), -PI, PI), 0.01))] = true
			if not footprint_clear(sl.pos, float(sl.heading)):
				faults.append("%s slot %s in a building" % [s.piece, sl.role])
			var fp := Plan.corners(sl.pos, float(sl.heading))
			if Plan.overlaps(fp, car):
				faults.append("%s slot %s overlaps the car" % [s.piece, sl.role])
			for j in i:
				if Plan.overlaps(fp, Plan.corners(slots[j].pos, float(slots[j].heading))):
					faults.append("%s slots %s and %s overlap" % [s.piece, sl.role, slots[j].role])
	t.ok(four == STATES, "%d of %d stopped cars get 4 box-in slots" % [four, STATES])
	t.ok(faults.is_empty(), "every slot clear of buildings, the car and the others (%s)" % [faults])
	print("    box-in places used: %s" % [roles.keys()])


func test_one_plan_costs_under_two_ms() -> void:
	var lanes := _lanes()
	if lanes == null:
		return
	var planner: RefCounted = Plan.new(lanes)
	var got: Array = _plans(lanes, STATES, _starts(lanes), SEED).got
	var ids := _starts(lanes, 0)
	var rng := RandomNumberGenerator.new()
	rng.seed = SEED + 4
	var us: Array = []
	var bar_us: Array = []
	var routes := 0
	var searches := 0
	var misses := 0
	for g: Array in got:
		var s: Dictionary = g[0]
		var spawns: Array = []
		while spawns.size() < 12:
			var p: Dictionary = lanes.piece(ids[rng.randi_range(0, ids.size() - 1)])
			var at := _at(p, float(p.length) * 0.5)
			if at.distance_to(s.pos) < 700.0:
				spawns.append({"pos": at, "piece": p.id, "hidden": true})
		planner.plan(s, spawns, 2)
		var full: Dictionary = planner.plan(s, spawns, 2)
		us.append(int(full.us))
		searches += int(planner.last.searches)
		misses += int(planner.last.misses)
		var t0 := Time.get_ticks_usec()
		planner.barricade(s)
		bar_us.append(Time.get_ticks_usec() - t0)
		routes += (full.routes as Array).size()
	us.sort()
	bar_us.sort()
	print("    the barricade alone: median %.2f ms, max %.2f ms" % [float(bar_us[bar_us.size() / 2]) / 1000.0, float(bar_us[bar_us.size() - 1]) / 1000.0])
	var med := float(us[us.size() / 2]) / 1000.0
	print("    one plan (barricade and 2 intercept routes from 12 spawns): median %.2f ms, max %.2f ms, %d routes in %d plans (%d searches, %d found no way to the arm)" % [med, float(us[us.size() - 1]) / 1000.0, routes, us.size(), searches, misses])
	t.ok(med < 2.0, "one plan costs under 2 ms headless (median %.2f ms of %d)" % [med, us.size()])


## The made site: a road north from O, two lanes (kerb lane .1 west), junctions j1 at 60 m (at grade), j2 at 150 m
## (its paths on a deck), j3 at 240 m (into a one-lane road), j4 at 330 m (two lanes on, a road in from the east).
## Each junction has a road out to the east, so each joins three roads or more.
func _site() -> RefCounted:
	var lanes: RefCounted = Lanes.new()
	var made: Array[Dictionary] = []
	var add := func(id: String, of: String, kind: String, layer: int, a: Vector3, b: Vector3, next: Array) -> void:
		var pts := PackedVector3Array([O + a, O + a.lerp(b, 0.5), O + b])
		made.append({"id": id, "of": of, "kind": kind, "cls": "secondary", "layer": layer, "width": 3.5, "next": next, "back": [],
			"modes": Lanes.ALL_MODES, "private": false, "tile": Vector2i.ZERO, "pts": pts, "length": a.distance_to(b), "cells": Lanes._cells_of(pts)})
	var z := [0.0, -60.0, -70.0, -150.0, -160.0, -240.0, -250.0, -330.0, -340.0, -460.0]
	for k in 5:
		var s := "s%d" % (k + 1)
		var two := k != 3
		var j := "j%d" % (k + 1)
		var last := k == 4
		var nx1: Array = [] if last else [j + ".0:0", j + ".2:0"]
		var nx2: Array = [] if last else [j + ".1:0"]
		add.call(s + ".1:0", s + ".1", "lane", 0, Vector3(-1.75, 0, z[k * 2]), Vector3(-1.75, 0, z[k * 2 + 1]), nx1)
		if two:
			add.call(s + ".2:0", s + ".2", "lane", 0, Vector3(1.75, 0, z[k * 2]), Vector3(1.75, 0, z[k * 2 + 1]), nx2)
		if last:
			break
		var layer := 1 if k == 1 else 0
		var on2 := k != 2
		var za: float = z[k * 2 + 1]
		var zb: float = z[k * 2 + 2]
		var zs := "s%d" % (k + 2)
		add.call(j + ".0:0", j + ".0", "path", layer, Vector3(-1.75, 0, za), Vector3(-1.75, 0, zb), [zs + ".1:0"])
		if two:
			add.call(j + ".1:0", j + ".1", "path", layer, Vector3(1.75, 0, za), Vector3(1.75 if on2 else -1.75, 0, zb), [zs + (".2:0" if on2 else ".1:0")])
		add.call(j + ".2:0", j + ".2", "path", layer, Vector3(-1.75, 0, za), Vector3(12, 0, (za + zb) * 0.5), ["x%d.1:0" % (k + 1)])
		add.call("x%d.1:0" % (k + 1), "x%d.1" % (k + 1), "lane", 0, Vector3(12, 0, (za + zb) * 0.5), Vector3(80, 0, (za + zb) * 0.5), [])
	# a road in from the east at j4: west along z -339 into a left turn onto s5's kerb lane
	add.call("y4.1:0", "y4.1", "lane", 0, Vector3(260, 0, -339), Vector3(12, 0, -339), ["j4.3:0"])
	add.call("j4.3:0", "j4.3", "path", 0, Vector3(12, 0, -339), Vector3(-1.75, 0, -340), ["s5.1:0"])
	lanes.attach({}, {"pieces": made, "on": false})
	return lanes


func test_the_walk_passes_a_near_a_deck_and_a_narrow_junction_and_filters_spawns() -> void:
	var lanes := _site()
	var planner: RefCounted = Plan.new(lanes)
	var target := {"piece": "s1.1:0", "pos": O + Vector3(-1.75, 0, 0), "heading": 0.0, "speed": 10.0}
	var bar: Dictionary = planner.barricade(target)
	t.ok(bar.ok and str(bar.junction.id) == "j4", "the barricade goes to j4 (%s %s)" % [bar.get("junction", {}).get("id", "-"), bar.reason])
	t.near(float(bar.aheadM), 330.0, 0.01, "j4 lies 330 m ahead along the chain")
	var why := {}
	for s: Array in bar.skipped:
		why[s[0]] = s[1]
	t.ok(not why.has("j1"), "j1 at 60 m is nearer than 80 m and never judged (%s)" % [why])
	t.ok(str(why.get("j2", "")).contains("deck"), "j2 is passed: its paths are on a deck (%s)" % why.get("j2", "-"))
	t.ok(str(why.get("j3", "")).contains("narrow"), "j3 is passed: its arm has one lane (%s)" % why.get("j3", "-"))
	t.ok((bar.arm.lanes as Array).size() == 2 and str(bar.arm.lanes[0].piece) == "s5.1:0", "the arm is s5's two lanes, the kerb lane first (%s)" % [bar.arm.lanes])
	t.near(float(bar.arm.openEdge) - float(bar.arm.leftEdge), 3.5, 0.01, "the kerb lane, 3.5 m, is left open")
	for st: Dictionary in bar.stands:
		t.ok(str(st.piece) == "s5.2:0", "a car stands on the outer lane (%s at %s)" % [st.piece, st.pos - O])
	t.ok((bar.arm.inbound as PackedStringArray).is_empty(), "no lane runs against the arm here (%s)" % [bar.arm.inbound])
	var fast: Dictionary = planner.barricade(target.merged({"speed": 70.0}, true))
	t.ok(float(fast.minAheadM) == 300.0 and fast.ok and str(fast.junction.id) == "j4", "at 70 m/s the window starts 300 m ahead and j4 still fits (%.0f)" % float(fast.minAheadM))
	var later: Dictionary = planner.barricade({"pos": O + Vector3(-1.75, 0, -100), "heading": 0.0, "speed": 0.0})
	t.ok(later.ok and str(later.junction.id) == "j4" and is_equal_approx(float(later.aheadM), 230.0), "from 100 m on, found by position alone: j4 at 230 m (%s %.1f)" % [later.get("junction", {}).get("id", "-"), float(later.aheadM)])
	var spawns := [
		{"pos": O + Vector3(1.75, 0, -40), "hidden": true},
		{"pos": O + Vector3(200, 0, -339), "hidden": false},
		{"pos": O + Vector3(220, 0, -339), "heading": -PI / 2.0, "hidden": true},
	]
	var routes: Array = planner.intercepts(bar, target.pos, spawns, 3)
	t.ok(routes.size() == 1 and int(routes[0].spawn) == 2, "only the hidden spawn over 120 m away drives (%s)" % [routes])
	if routes.size() == 1:
		t.ok(Array(routes[0].ids) == ["y4.1:0", "j4.3:0", "s5.1:0"], "it comes in from the east onto the arm (%s)" % [routes[0].ids])
		t.ok(float(routes[0].etaS) > 0.0 and float(routes[0].lengthM) > 200.0, "with its length and arrival time (%.0f m, %.1f s)" % [float(routes[0].lengthM), float(routes[0].etaS)])


func test_the_planner_is_pure_logic() -> void:
	var src := FileAccess.get_file_as_string("res://police/pursuit_plan.gd")
	for bad: String in ["get_tree", "get_node", "Node3D", "PhysicsServer", "get_world_3d", "Engine.get_main_loop", "lane_router.gd\").new"]:
		t.ok(not src.contains(bad), "pursuit_plan.gd does not use %s" % bad)
	t.ok(src.contains("extends RefCounted"), "it is a RefCounted, no node")
