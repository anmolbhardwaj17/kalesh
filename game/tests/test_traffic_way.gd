## (P2-1094) Right of way at the shared parts of the live ring (game/ai/traffic_way.gd): where junction paths, or a path
## and a lane, run into one piece or cross, the first body to come claims the part, then by arrival time, then by id,
## so no loop of bodies each waiting on the next can form. A made site like the frame Ring Road's f:jf4853.8 and .12:
## three junction paths that cross each other at shallow angles (7 to 22 degrees), a bus, a car and a two-wheeler
## arriving within 1 s: each passes the shared parts of its path within 15 s and no two boxes are ever over 0.05 m inside each other.
## These are regression guards: the code before the order passes them too; the frame soak (test_traffic_separation.gd) is
## the before and after proof (its loops need the guard's hold history of a busy junction).
extends RefCounted

const Traffic := preload("res://ai/traffic.gd")
const Way := preload("res://ai/traffic_way.gd")
const TG := preload("res://ai/traffic_geo.gd")
const LanesSys := preload("res://world/systems/lanes.gd")
const Soak := preload("res://tests/test_traffic_separation.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")

var t
var tree: SceneTree

## The made site, far from every zone and every tile.
const O := Vector3(-21000.0, 0.0, 21000.0)
## A pair deeper inside each other than this is an overlap (test_traffic_separation.gd OVER_M), metres.
const OVER_M := 0.05
## Each body must have passed its path (its tail on its way out) within this, seconds.
const PASS_S := 15.0


## Feeder lanes F* (40 m north to the path's start), junction paths A, B, C (60 m, crossing each other: A-B at 15
## degrees, B-C 22, A-C 7.5) and exit lanes E* (60 m on). Lanes of class service: the ring puts nothing down on them.
func _site() -> RefCounted:
	var lanes: RefCounted = LanesSys.new()
	var made: Array[Dictionary] = []
	var add := func(id: String, kind: String, a: Vector3, b: Vector3, next: Array) -> void:
		var pts := PackedVector3Array([O + a, O + a.lerp(b, 0.5), O + b])
		made.append({"id": id, "of": "", "kind": kind, "cls": "service", "layer": 0, "width": 3.5, "next": next, "back": [],
			"modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO, "pts": pts, "length": a.distance_to(b), "cells": LanesSys._cells_of(pts)})
	for w: Array in [["A", 0.0, -8.0], ["B", -4.0, 4.0], ["C", 4.0, -12.0]]:
		var id: String = w[0]
		add.call("F" + id, "lane", Vector3(float(w[1]), 0, 40), Vector3(float(w[1]), 0, 0), [id])
		add.call(id, "path", Vector3(float(w[1]), 0, 0), Vector3(float(w[2]), 0, -60), ["E" + id])
		add.call("E" + id, "lane", Vector3(float(w[2]), 0, -60), Vector3(float(w[2]), 0, -120), ["X" + id])
	lanes.attach({}, {"pieces": made, "on": false})
	return lanes


## The shared parts found on the made site: the three crossings, never a feeder or exit lane with another lane.
func test_the_shared_parts_of_the_made_site() -> void:
	var host := _Host.new()
	host.lanes = _site()
	var pa: Array = Way.parts(host, host.lanes.piece("A"))
	var qs: Array = []
	for c: Dictionary in pa:
		qs.append(str(c.q))
	t.ok("B" in qs and "C" in qs, "path A shares a part with B and with C (%s)" % [qs])
	for c: Dictionary in pa:
		if str(c.q) == "B":
			t.ok(float(c.s0) < 15.0 and float(c.s1) > 15.0 and float(c.s0) < float(c.s1) and str(c.into) == "", "A meets B as a crossing round 15 m along A (looked at from %.1f to %.1f m)" % [float(c.s0), float(c.s1)])
	t.ok(Way.parts(host, host.lanes.piece("FA")).is_empty() or _only_paths(host, Way.parts(host, host.lanes.piece("FA"))), "a feeder lane shares parts only with paths")
	host.free()


func _only_paths(host: Node, list: Array) -> bool:
	for c: Dictionary in list:
		if str(host.lanes.piece(str(c.q)).kind) != "path":
			return false
	return true


## Where two paths run into one lane, the body that came first goes and the other keeps behind it as if it were
## ahead in that lane; a body arriving later never jumps the order, though its front is nearer the join.
func test_at_a_merge_the_first_to_come_goes() -> void:
	var host := _Host.new()
	var lanes: RefCounted = LanesSys.new()
	var made: Array[Dictionary] = []
	for w: Array in [["M1", Vector3(-6, 0, 0)], ["M2", Vector3(6, 0, 0)]]:
		var a: Vector3 = w[1]
		var pts := PackedVector3Array([O + a, O + Vector3(0, 0, -30)])
		made.append({"id": w[0], "of": "", "kind": "path", "cls": "service", "layer": 0, "width": 3.5, "next": ["L"], "back": [],
			"modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO, "pts": pts, "length": (O + a).distance_to(O + Vector3(0, 0, -30)), "cells": LanesSys._cells_of(pts)})
	var lp := PackedVector3Array([O + Vector3(0, 0, -30), O + Vector3(0, 0, -90)])
	made.append({"id": "L", "of": "", "kind": "lane", "cls": "service", "layer": 0, "width": 3.5, "next": [], "back": [], "modes": LanesSys.ALL_MODES,
		"private": false, "tile": Vector2i.ZERO, "pts": lp, "length": 60.0, "cells": LanesSys._cells_of(lp)})
	lanes.attach({}, {"pieces": made, "on": false})
	host.lanes = lanes
	var m1: Dictionary = lanes.piece("M1")
	var m2: Dictionary = lanes.piece("M2")
	var c1: Array = Way.parts(host, m1)
	t.ok(c1.size() == 1 and str(c1[0].into) == "L", "M1 and M2 run into L: one merge (%s)" % [c1])
	var a := _agent(1, "M1", 22.0, m1)
	var b := _agent(2, "M2", 18.0, m2)
	a["rk"] = 5.0
	b["rk"] = 3.0
	host.agents = [a, b]
	host.now = 6.0
	var ra := Way.room(host, a, 0, m1)
	var rb := Way.room(host, b, 1, m2)
	t.ok(is_inf(rb), "the one that came first goes on, though its front is farther from the join (room %s)" % rb)
	t.ok(ra < 0.0 and int(a.mb) == 2, "the later one, nearer the join, keeps behind it (room %.2f, waits on %d)" % [ra, int(a.mb)])
	t.ok((b.rwgo as Dictionary).has(1), "the footprint scan is told the first one goes before the other")
	host.free()


func _agent(id: int, piece: String, s: float, p: Dictionary) -> Dictionary:
	var at: Vector3 = TG.frame(p, s, 0.87)[0]
	return {"id": id, "piece": piece, "s": s, "p": at, "hl": 1.95, "hw": 0.87, "vis": true, "nxt": "", "speed": 4.0}


## Acceptance 1: a bus, a car and a two-wheeler on the three crossing paths, all arriving within 1 s: each passes the
## shared parts of its path (its tail past the last) within 15 s and no two boxes are ever over 0.05 m inside each other. Four seeds.
func test_three_bodies_on_crossing_paths_each_pass() -> void:
	for seed in [3, 7, 11, 19]:
		var r := _loop_run(seed)
		print("    crossing loop, seed %d: due at their paths %s s, fronts there %s s, passed %s s, deepest pair %.3f m, guard %s" % [seed, r.due, r.arrive, r.passed, float(r.deep), r.guard])
		var times: Array = r.due
		t.ok(times.size() == 3 and float(times.max()) - float(times.min()) <= 1.0, "seed %d: all three are due at their paths within 1 s (%s)" % [seed, times])
		for k in 3:
			t.ok(float(r.passed[k]) <= PASS_S, "seed %d: the %s passed the shared parts of its path within %d s (%.1f s)" % [seed, ["bus", "car", "two-wheeler"][k], int(PASS_S), float(r.passed[k])])
		t.ok(float(r.deep) <= OVER_M, "seed %d: no two bodies over %.2f m inside each other (deepest %.3f m)" % [seed, OVER_M, float(r.deep)])


## The same on the frame Ring Road's own lane graph by the ISBT (f:jf4853, the junction of the P2-1085 three body loop,
## soak seed 15 t 190 on the code before the order: a bus on f:jf4853.12 and a car on f:jf4853.8, where .8 cuts across
## .12, each held by the other by the scan and the guard, and a two-wheeler on f:jf4853.9 queued behind): the three come
## to where they met (middles at 36.9, 39.7 and 28.3 m) from 4 m short at 4 m/s, all there within 1 s. Each passes within
## 15 s, never over 0.05 m inside another. A regression guard: the code before the order passes it too (the soak's loop
## needs the guard's hold history), so the soak is the before and after proof. Skips without the composite city tiles.
func test_three_bodies_at_the_frame_junction_each_pass() -> void:
	var index: RefCounted = TileIndex.open(CityIndex.CITY_DIR)
	if index.error != "" or str(index.stage) != "city":
		t.skip("no composite city tiles here (%s)" % index.error)
		return
	var soak: RefCounted = Soak.new()
	var lanes: RefCounted = soak._lanes_round(index, Vector2(860.0, -5790.0))
	var ids := ["f:jf4853.12:0", "f:jf4853.8:0", "f:jf4853.9:0"]
	for id: String in ids:
		t.ok(not lanes.piece(id).is_empty(), "the frame junction path %s is read" % id)
		if lanes.piece(id).is_empty():
			return
	var met := [36.9, 39.7, 28.3]
	var back := 4.0
	for seed in [3, 7]:
		var r := _loop_run(seed, lanes, ids, [met[0] - back, met[1] - back, met[2] - back], back)
		print("    frame junction jf4853, seed %d, %.0f m short: passed %s s, deepest pair %.3f m, guard %s" % [seed, back, r.passed, float(r.deep), r.guard])
		for k in 3:
			t.ok(float(r.passed[k]) <= PASS_S, "seed %d: the %s passed the shared parts of %s within %d s (%.1f s)" % [seed, ["bus", "car", "two-wheeler"][k], ids[k], int(PASS_S), float(r.passed[k])])
		t.ok(float(r.deep) <= OVER_M, "seed %d: no two bodies over %.2f m inside each other (deepest %.3f m)" % [seed, OVER_M, float(r.deep)])


## One run: a bus, a car and a two-wheeler on `paths` (default the made site's A, B, C, from their feeders 10, 10 and
## 6 m short at 6 m/s; given paths: each middle at `at` metres along its path at speed `v`) for up to 20 s of sim.
func _loop_run(seed: int, lanes: RefCounted = null, paths: Array = [], at: Array = [], v := 6.0) -> Dictionary:
	var made := lanes == null
	if made:
		lanes = _site()
		paths = ["A", "B", "C"]
	var clock: Node = tree.root.get_node_or_null("SimClock")
	var t_was := float(clock.t) if clock != null else 0.0
	var traffic: Node3D = Traffic.new()
	traffic.setup(lanes, null)
	tree.root.add_child(traffic)
	if clock != null and clock.sim_tick.is_connected(traffic._tick):
		clock.sim_tick.disconnect(traffic._tick)
	var mid: Vector3 = (lanes.piece(str(paths[0])).pts as PackedVector3Array)[0]
	# (P2-1133) a camera on the junction: the three are watched, so one whose way on ends within the ring's route
	# horizon (the bus on f:jf4853.12:0, its chain ends 261 m on) is doomed but drives on, not taken out unseen
	var cam := Camera3D.new()
	tree.root.add_child(cam)
	var look: Vector3 = mid if not made else O + Vector3(0, 0, -40)
	cam.global_position = look + Vector3(40, 50, 40)
	cam.look_at(look)
	cam.current = true
	# (P2-1112) the old ring's way order (traffic_way.gd) with bodies put down by hand: the space ring is the default
	# from P2-1132 and has its own junction reservation (test_traffic_space.gd); the old ring goes in P2-1113
	traffic.start({"live": true, "seed": seed, "at": [mid.x, mid.z - 30.0] if not made else [O.x, O.z - 30.0], "space": false})
	var put := [["bus", "FA"], ["car_any", "FB"], ["two_wheeler", "FC"]] if made else [["bus", paths[0]], ["car_any", paths[1]], ["two_wheeler", paths[2]]]
	var out := {"due": [], "arrive": [], "passed": [INF, INF, INF], "deep": 0.0, "guard": {}}
	var bodies: Array[Dictionary] = []
	for w: Array in put:
		var a: Dictionary = traffic.new_agent(str(w[0]))
		traffic.body(a, "")
		a.v0 = 1.0
		a.piece = str(w[1])
		# each front 10 m short of its path at 6 m/s: all three reach their paths within a second of each other
		var short := 6.0 if str(w[0]) == "two_wheeler" else 10.0
		a.s = 40.0 - short - float(a.hl) if made else float(at[bodies.size()])
		a.speed = 6.0 if made else v
		# when it is due at its path: its front's way there at its speed (it then yields or not)
		(out.due as Array).append(snappedf(short / 6.0, 0.01))
		traffic.place(a, lanes.piece(str(w[1])))
		(a.node as Node3D).visible = true
		traffic.agents.append(a)
		bodies.append(a)
	traffic._dirty = true
	var arrived := [false, false, false]
	# passed: its tail past the last shared part of its path (the widest look, CONF_M)
	var last := []
	for n in 3:
		var end := 0.0
		for c: Dictionary in Way.parts(traffic, lanes.piece(str(paths[n]))):
			end = maxf(end, float(c.s1))
		last.append(end)
	var dt := 1.0 / 60.0
	for k in int(20.0 / dt):
		if clock != null:
			clock.t = float(clock.t) + dt
		traffic._tick(dt)
		var time := (k + 1) * dt
		for n in 3:
			var a: Dictionary = bodies[n]
			# arrived: its front at its path's start
			if not arrived[n] and (str(a.piece) == str(paths[n]) or (str(a.piece) == "F" + "ABC"[n] and float(a.s) + float(a.hl) >= 40.0)):
				arrived[n] = true
				(out.arrive as Array).append(snappedf(time, 0.01))
			var on := str(a.piece) == str(paths[n])
			if is_inf(float(out.passed[n])) and ((on and float(a.s) - float(a.hl) > float(last[n])) or (not on and arrived[n])):
				out.passed[n] = snappedf(time, 0.01)
		for x in 3:
			for y in range(x + 1, 3):
				var A: Dictionary = bodies[x]
				var B: Dictionary = bodies[y]
				if A.has("dead") or B.has("dead"):
					continue
				var da := {"p": A.get("dp", A.p), "f": A.get("hd", A.f), "hl": A.hl, "hw": A.hw}
				var db := {"p": B.get("dp", B.p), "f": B.get("hd", B.f), "hl": B.hl, "hw": B.hw}
				out.deep = maxf(float(out.deep), TG.box_overlap(da, db, 0.0))
		if OS.get_environment("KALESH_WAY_TRACE") != "" and k % 60 == 0:
			for a: Dictionary in bodies:
				print("      t %.1f id %s %s %s s %.1f v %.2f free %.1f lim %s mb %s ld %s rk %s gh %s" % [time, a.id, a.kind, a.piece, float(a.s), float(a.speed), float(a.get("free", 0.0)), a.get("lim", "-"), a.get("mb", "-"), a.get("ld", "-"), a.get("rk", "-"), a.get("gh", "-")])
		if not is_inf(float(out.passed[0])) and not is_inf(float(out.passed[1])) and not is_inf(float(out.passed[2])):
			break
	out.guard = (traffic.audit as Dictionary).get("guard", {})
	traffic.stop()
	traffic.free()
	cam.free()
	if clock != null:
		clock.t = t_was
	return out


class _Host extends Node:
	var agents: Array = []
	var lanes: RefCounted
	var now := 0.0
