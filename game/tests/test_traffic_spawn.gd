## (P2-1110, harness/design/TRAFFIC_FOUNDATION.md 3.9) Spawn and despawn through the space ledger (game/ai/traffic_spawn.gd
## by traffic_live.gd put and drop when the ring's state holds a ledger) on made graphs far from every tile: 1,000 puts on
## the busy made sites of test_traffic_space.gd (route bodies entering, claiming and leaving, two parked cars as foreign
## bodies, agents taken out) with invariants L and C after every put, each new body's spawn window free of every other
## owner and no drawn overlap between put bodies; the same seed run with every spot granted and with every spot refused
## draws one stream (the rng state and the candidate piece, spot, kind and model after every attempt); drop() leaves no
## span of the body; a 12 m car_any beside standing cars 2.1 m away is refused, 3.0 m away put down, 0 m drawn overlap.
## The cost of one put printed with the machine load. Pure for play: nothing in play sets ls.space yet.
extends RefCounted

const Live := preload("res://ai/traffic_live.gd")
const Spawn := preload("res://ai/traffic_spawn.gd")
const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Traffic := preload("res://ai/traffic.gd")
const TG := preload("res://ai/traffic_geo.gd")
const LanesSys := preload("res://world/systems/lanes.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")

var t
var tree: SceneTree

const PUTS := 1000
const MIX := {"car_any": 0.4, "auto": 0.15, "two_wheeler": 0.2, "bus": 0.15, "erick": 0.1}
## The standing cars site (acceptance 2), east of the made sites of test_traffic_space.gd.
const SC_O := Vector3(-19000.0, 0.0, 21000.0)


## The made sites of test_traffic_space.gd with their conflict table; a lane that ends leads on to a piece not loaded
## (a way on for the spawn's dead end check).
func _sites() -> RefCounted:
	var lanes: RefCounted = SpaceTest.new()._sites()
	for id: String in lanes.pieces:
		if str(lanes.pieces[id].kind) == "lane" and (lanes.pieces[id].next as Array).is_empty():
			lanes.pieces[id]["next"] = ["off:" + id]
	return lanes


## A traffic node on `lanes` in the live ring (started round a point far from them, so its own step puts nothing), its
## state a ledger ring over `cands`.
func _traffic(lanes: RefCounted, seed: int, cands: PackedStringArray) -> Node3D:
	var traffic: Node3D = Traffic.new()
	traffic.setup(lanes, null)
	tree.root.add_child(traffic)
	var clock: Node = tree.root.get_node_or_null("SimClock")
	if clock != null and clock.sim_tick.is_connected(traffic._tick):
		clock.sim_tick.disconnect(traffic._tick)
	# (P2-1112) a bare ledger of its own below, not the space ring (the ring's default since P2-1112)
	traffic.start({"live": true, "seed": seed, "at": [0.0, 0.0], "space": false})
	var cum := PackedFloat32Array()
	var total := 0.0
	for id in cands:
		total += float(lanes.piece(id).length)
		cum.append(total)
	traffic.opts.ls = {"cands": cands, "cum": cum, "total": total, "zones": [], "byClass": {}, "frame": 0, "space": Space.new(lanes), "target": 0}
	return traffic


static func _cfg(mix: Dictionary) -> Dictionary:
	return {"groups": {"local": ["default"]}, "mix": {"local": mix}, "clear_m": 0.0, "radius_m": 100000.0, "sight_m": 0.0}


static func _lanes_of(lanes: RefCounted) -> PackedStringArray:
	var ids := PackedStringArray()
	for id: String in lanes.pieces:
		if str(lanes.pieces[id].kind) == "lane":
			ids.append(id)
	ids.sort()
	return ids


## Every span the ledger holds of owner o, on any piece.
static func _spans_of(sp: RefCounted, o: Variant) -> int:
	var n := 0
	for k: String in sp.spans:
		for s: Array in sp.spans[k]:
			n += 1 if Space.same(s[2], o) else 0
	return n


## The other owners' spans (any kind) inside the new agent's spawn window on its piece.
static func _in_window(sp: RefCounted, a: Dictionary) -> int:
	var w := Spawn.window(float(a.hl), float(a.speed))
	var n := 0
	for s: Array in sp.on(str(a.piece)):
		if not Space.same(s[2], a.id) and float(s[0]) < float(a.s) + float(w[1]) and float(s[1]) > float(a.s) - float(w[0]):
			n += 1
	return n


## Deepest drawn overlap of agent a with any other put agent, metres.
static func _drawn(a: Dictionary, agents: Array) -> float:
	var worst := 0.0
	for b: Dictionary in agents:
		if not is_same(a, b) and not b.has("dead"):
			worst = maxf(worst, TG.box_overlap(a, b, 0.0))
	return worst


## Acceptance 1 and 2: 1,000 puts on the busy made sites never claim into an owned span; a dropped body holds no span.
func test_puts_on_a_busy_graph_never_claim_into_an_owned_span() -> void:
	var lanes := _sites()
	var cands := _lanes_of(lanes)
	var traffic := _traffic(lanes, 1110, cands)
	var ls: Dictionary = traffic.opts.ls
	var sp: RefCounted = ls.space
	var c := _cfg(MIX)
	var rng := RandomNumberGenerator.new()
	rng.seed = 1110
	# two parked cars (foreign bodies) on the straight lane and on the lane 2.2 m beside another
	sp.foreign("park1", SpaceTest.O + Vector3(600.4, 0, -10), Vector3(0, 0, -1), 1.95, 0.87)
	sp.foreign("park2", SpaceTest.O + Vector3(902.6, 0, -50), Vector3(0, 0, -1), 1.95, 0.87)
	var out := {"granted": 0, "bad": 0, "first": "", "window": 0, "drawn": 0.0, "dropped": 0, "left": 0, "route": 0, "us": 0.0, "long": 0}
	for i in PUTS:
		# the other traffic: route bodies come, claim ahead, move and leave
		for _j in 3:
			var o := "r%d" % rng.randi_range(0, 23)
			var route: Array = SpaceTest.ROUTES[rng.randi_range(0, SpaceTest.ROUTES.size() - 1)]
			if not sp.bodies.has(o):
				var tot := SpaceTest._total(lanes, route)
				if bool(sp.enter(o, PackedStringArray(route), rng.randf_range(3.0, tot - 3.0), 2.0, 0.9).ok):
					out.route += 1
			elif rng.randf() < 0.25:
				sp.drop(o)
			else:
				sp.reach(o, float(sp.bodies[o].front) + rng.randf_range(1.0, 15.0))
				sp.move(o, rng.randf_range(0.0, 3.0))
				sp.release(o)
		var n0: int = traffic.agents.size()
		var t0 := Time.get_ticks_usec()
		var ok := Live.put(traffic, ls, c, Vector3.ZERO)
		out.us = float(out.us) + float(Time.get_ticks_usec() - t0)
		if ok:
			out.granted += 1
			var a: Dictionary = traffic.agents[n0]
			out.long += 1 if float(a.hl) >= 5.0 else 0
			out.window += _in_window(sp, a)
			out.drawn = maxf(float(out.drawn), _drawn(a, traffic.agents))
		var bad: Array = sp.violations()
		if not bad.is_empty():
			out.bad += 1
			if str(out.first) == "":
				out.first = "put %d: %s" % [i, bad[0]]
		# agents are taken out as the ring would (far, stuck): keeps it busy, not full
		if traffic.agents.size() > 40 or rng.randf() < 0.2:
			var a: Dictionary = traffic.agents[rng.randi_range(0, traffic.agents.size() - 1)]
			Live.drop(traffic, a, "far")
			out.dropped += 1
			out.left += _spans_of(sp, a.id)
			Live._sweep(traffic)
	print("    %d puts: %d granted (%d long bodies), %d retries, %d skipped; %d route bodies entered; %d puts after which a violation stood (%s); %d spans of others in a new body's window; worst drawn overlap %.3f m; %d drops, %d spans left after them" % [
		PUTS, out.granted, out.long, int(traffic.audit.get("spawnRetries", 0)), int(traffic.audit.get("spawnSkipped", 0)), out.route, out.bad, out.first, out.window, out.drawn, out.dropped, out.left])
	print("    cost: one put %.1f us among %d agents and %d route bodies (load %s)" % [float(out.us) / PUTS, traffic.agents.size(), sp.bodies.size() - traffic.agents.size(), ConfTest._load()])
	t.ok(int(out.granted) > 300 and int(out.long) > 10 and int(out.route) > 100, "the test puts many bodies, long ones among them, among route bodies (%d, %d long, %d route)" % [out.granted, out.long, out.route])
	t.ok(int(out.bad) == 0, "invariants L and C hold after every one of %d puts (%d violations: %s)" % [PUTS, out.bad, out.first])
	t.ok(int(out.window) == 0, "no new body has another owner's span inside its spawn window (%d)" % out.window)
	t.ok(float(out.drawn) <= 0.0, "no put body is inside another as drawn (worst %.3f m)" % out.drawn)
	t.ok(int(out.dropped) > 100 and int(out.left) == 0, "drop() gives back every span of the body (%d drops, %d spans left)" % [out.dropped, out.left])
	# every agent left is taken out: the ledger holds the route bodies and the parked cars only
	var ids := []
	for a: Dictionary in traffic.agents:
		ids.append(a.id)
		Live.drop(traffic, a, "far")
	Live._sweep(traffic)
	var left := 0
	for o: Variant in ids:
		left += _spans_of(sp, o) + (1 if sp.bodies.has(o) else 0) + (1 if sp._of.has(o) else 0)
	t.ok(left == 0 and not ids.is_empty(), "after every agent's drop the ledger holds nothing of them (%d agents, %d left)" % [ids.size(), left])
	traffic.stop()
	traffic.free()


## Acceptance 1: a refused attempt uses exactly as many draws as a granted one. One seed, two runs of 300 attempts: one
## with the ledger empty before each attempt (granted where the spot fits), one with every candidate lane claimed end
## to end (every attempt refused by the ledger). After every attempt the rng state and the candidate (piece, spot, kind,
## model) are the same in both.
func test_a_refused_attempt_draws_as_much_as_a_granted_one() -> void:
	var lanes := _sites()
	var cands := _lanes_of(lanes)
	var runs := []
	for blocked: bool in [false, true]:
		var traffic := _traffic(lanes, 1110, cands)
		var ls: Dictionary = traffic.opts.ls
		if blocked:
			var wall := []
			for id in cands:
				wall.append([id, 0.0, float(lanes.piece(id).length)])
			t.ok(bool((ls.space as RefCounted).claim("wall", wall, Space.CLAIM, 0.9).ok), "the wall on every candidate lane is claimed")
		var rec := []
		var why := {}
		var us := 0
		for i in 300:
			var t0 := Time.get_ticks_usec()
			var r := Spawn.attempt(traffic, ls, _cfg(MIX), Vector3.ZERO)
			us += Time.get_ticks_usec() - t0
			rec.append([traffic.rng.state, str(r.piece), snappedf(float(r.s), 0.001), str(r.kind), str(r.model)])
			var w := "granted" if bool(r.ok) else str(r.why)
			why[w] = int(why.get(w, 0)) + 1
			if bool(r.ok):
				Live.drop(traffic, r.agent, "far")
				Live._sweep(traffic)
		runs.append({"rec": rec, "why": why, "us": us / 300.0})
		traffic.stop()
		traffic.free()
	var same := 0
	var first := ""
	for i in 300:
		if runs[0].rec[i] == runs[1].rec[i]:
			same += 1
		elif first == "":
			first = "attempt %d: %s against %s" % [i, runs[0].rec[i], runs[1].rec[i]]
	print("    granted run %s; refused run %s; %d of 300 attempts the same stream (%s)" % [runs[0].why, runs[1].why, same, first])
	print("    cost: one attempt %.1f us granted (the body made and placed), %.1f us refused by the ledger (load %s)" % [runs[0].us, runs[1].us, ConfTest._load()])
	t.ok(int(runs[0].why.get("granted", 0)) > 150, "the open run grants most attempts (%s)" % runs[0].why)
	t.ok(int(runs[1].why.get("granted", 0)) == 0 and int(runs[1].why.get("L", 0)) + int(runs[1].why.get("C", 0)) > 150, "the walled run refuses every attempt by the ledger (%s)" % runs[1].why)
	t.ok(same == 300, "after every attempt the rng state and the candidate are the same, granted or refused (%d of 300; %s)" % [same, first])
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var st := rng.state
	Spawn.draw(rng)
	var after := rng.state
	rng.state = st
	for _k in Spawn.DRAWS:
		rng.randf()
	t.ok(after == rng.state, "an attempt's draw is DRAWS (%d) draws of the rng" % Spawn.DRAWS)


## Acceptance 2: a 12 m car_any put beside standing cars is refused or placed clear. Three lanes run north: A with cars
## standing every 5 m (bodies on the ledger), B 2.1 m east of A (its corridor meets A's: the side conflict), C 3.0 m
## west (corridors only touch). 400 car_any attempts on B and C: no body on B, long bodies on C, 0 m drawn overlap.
func test_a_long_car_any_beside_standing_cars_is_refused_or_clear() -> void:
	var lanes: RefCounted = LanesSys.new()
	var made: Array[Dictionary] = []
	for row: Array in [["A", 0.0], ["B", 2.1], ["C", -3.0]]:
		var pts := PackedVector3Array([SC_O + Vector3(float(row[1]), 0, 0), SC_O + Vector3(float(row[1]), 0, -100), SC_O + Vector3(float(row[1]), 0, -200)])
		made.append({"id": str(row[0]), "of": "", "kind": "lane", "cls": "service", "layer": 0, "width": 3.0, "kl": false,
			"next": [str(row[0]) + "x"], "back": [], "modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO,
			"pts": pts, "length": 200.0, "cells": LanesSys._cells_of(pts)})
	lanes.attach({}, {"pieces": made, "on": false})
	Conf.build(lanes, ConfTest._all(lanes))
	var kinds := {}
	for c: Dictionary in Conf.of(lanes.piece("A")):
		kinds[str(c.q)] = str(c.kind)
	t.ok(kinds.get("B", "") == "side" and not kinds.has("C"), "B is a side conflict of A, C is not (%s)" % kinds)
	var traffic := _traffic(lanes, 10, PackedStringArray(["B", "C"]))
	var ls: Dictionary = traffic.opts.ls
	var sp: RefCounted = ls.space
	var cars := []
	for i in 40:
		var u := 2.5 + 5.0 * i
		var r: Dictionary = sp.enter(-1 - i, PackedStringArray(["A"]), u, 1.95, 0.87)
		t.ok(bool(r.ok), "standing car %d is on the ledger" % i)
		cars.append({"id": -1 - i, "p": SC_O + Vector3(0, 0, -u), "f": Vector3(0, 0, -1), "l": Vector3(-1, 0, 0), "hl": 1.95, "hw": 0.87, "vis": true})
	var on := {}
	var worst := 0.0
	var pair := ""
	var c := _cfg({"car_any": 1.0})
	for i in 400:
		var r := Spawn.attempt(traffic, ls, c, SC_O)
		if not bool(r.ok):
			continue
		var a: Dictionary = r.agent
		var key := "%s%s" % [str(a.piece), " long" if float(a.hl) >= 5.5 else ""]
		on[key] = int(on.get(key, 0)) + 1
		for b: Dictionary in cars + traffic.agents:
			if is_same(a, b) or b.has("dead"):
				continue
			var d := TG.box_overlap(a, b, 0.0)
			if d > worst:
				worst = d
				pair = "%s %d (%s, hl %.2f hw %.2f) on %s and %s" % [a.kind, int(a.id), str(a.model), float(a.hl), float(a.hw), str(a.piece), str(b.get("kind", "car %d" % int(b.id)))]
		# keep C open: past six bodies the oldest leaves (its spans go back)
		if traffic.agents.size() > 6:
			a = traffic.agents[0]
			var n := _spans_of(sp, a.id)
			Live.drop(traffic, a, "far")
			Live._sweep(traffic)
			t.ok(n >= 1 and _spans_of(sp, a.id) == 0 and not sp.bodies.has(a.id), "a dropped body holds no span (%d before, %d after)" % [n, _spans_of(sp, a.id)])
	print("    standing cars: put down %s, worst drawn overlap %.3f m %s; ledger violations %s" % [on, worst, pair, sp.violations()])
	t.ok(int(on.get("C long", 0)) >= 1, "a long car_any is put down where it has room (on C: %d)" % int(on.get("C long", 0)))
	t.ok(int(on.get("B long", 0)) == 0 and int(on.get("B", 0)) == 0, "none is put down beside the standing cars (on B: %d long, %d other)" % [int(on.get("B long", 0)), int(on.get("B", 0))])
	t.ok(worst <= 0.0, "no put body is inside another as drawn (worst %.3f m %s)" % [worst, pair])
	t.ok((sp.violations() as Array).is_empty(), "the ledger holds invariants L and C")
	traffic.stop()
	traffic.free()
