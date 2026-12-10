## (P2-1106) The traffic space ledger (game/ai/traffic_space.gd, TRAFFIC_FOUNDATION.md 3.2, 3.4 and 3.6) on made graphs
## far from every tile: a seeded property test of 10,000 random claims, moves and releases on a straight lane, a merge,
## three crossing paths, two lanes 2.2 m apart and a 12 m body over a piece end and round a 15 m bend, with invariants
## L and C checked after every one (and broken when the conflict check is off); the pose bound for every kind at the
## extremes of lat and of the steered curve, the drawn box (traffic.gd place) inside the corridors of its spans; a
## parked car 1.2 m off a lane's middle that blocks the body behind on a 3.0 m lane and lets it by on a 4.5 m lane;
## the cost of one claim printed with the machine load. Pure: nothing in play calls the ledger yet.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Traffic := preload("res://ai/traffic.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const LanesSys := preload("res://world/systems/lanes.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")

var t
var tree: SceneTree

## The made graphs, far from every zone and every tile (test_traffic_way.gd O), each site 300 m east of the last.
const O := Vector3(-21000.0, 0.0, 21000.0)
const OPS := 10000
const KINDS := ["car", "car_any", "auto", "two_wheeler", "erick", "cycle_rick", "bus"]
## The routes the property test drives.
const ROUTES := [["FA", "A", "EA"], ["FB", "B", "EB"], ["FC", "C", "EC"], ["FM1", "M1", "L"], ["FM2", "M2", "L"],
	["S"], ["P"], ["P22"], ["BL1", "BB", "BL2"]]


## pieces [id, kind, points (world), next, back, width] -> a lane system with them attached.
func _made(list: Array) -> RefCounted:
	var lanes: RefCounted = LanesSys.new()
	var made: Array[Dictionary] = []
	for w: Array in list:
		var pts := PackedVector3Array(w[2])
		var length := 0.0
		for k in range(1, pts.size()):
			length += pts[k - 1].distance_to(pts[k])
		made.append({"id": w[0], "of": "", "kind": w[1], "cls": "service", "layer": 0, "width": float(w[5]) if w.size() > 5 else 3.5,
			"next": w[3], "back": w[4], "modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO, "pts": pts,
			"length": length, "cells": LanesSys._cells_of(pts)})
	lanes.attach({}, {"pieces": made, "on": false})
	return lanes


static func _line(o: Vector3, a: Vector3, b: Vector3, n := 2) -> Array:
	var out := []
	for k in n + 1:
		out.append(o + a.lerp(b, float(k) / n))
	return out


## A quarter turn of radius r to the right (from heading north to heading east), starting at o + a.
static func _arc(o: Vector3, r: float) -> Array:
	var out := []
	for k in 19:
		var th := PI + PI * 0.5 * k / 18.0
		out.append(o + Vector3(r + r * cos(th), 0.0, r * sin(th)))
	return out


## Every made site in one lane system, its conflict table built.
func _sites() -> RefCounted:
	var list := []
	# three junction paths crossing at 15, 22 and 7.5 degrees between their feeders and exits (test_traffic_way.gd _site)
	for w: Array in [["A", 0.0, -8.0], ["B", -4.0, 4.0], ["C", 4.0, -12.0]]:
		var id: String = w[0]
		var x0: float = w[1]
		var x1: float = w[2]
		list.append(["F" + id, "lane", _line(O, Vector3(x0, 0, 40), Vector3(x0, 0, 0)), [id], []])
		list.append([id, "path", _line(O, Vector3(x0, 0, 0), Vector3(x1, 0, -60)), ["E" + id], ["F" + id]])
		list.append(["E" + id, "lane", _line(O, Vector3(x1, 0, -60), Vector3(x1, 0, -120)), [], [id]])
	# two paths into one lane at 7.5 degrees
	var o2 := O + Vector3(300, 0, 0)
	var r := deg_to_rad(7.5)
	var j := Vector3(0, 0, -40)
	var m2 := j + Vector3(sin(r), 0, cos(r)) * 40.0
	list.append(["FM1", "lane", _line(o2, Vector3(0, 0, 40), Vector3.ZERO), ["M1"], []])
	list.append(["FM2", "lane", _line(o2, m2 + Vector3(sin(r), 0, cos(r)) * 40.0, m2), ["M2"], []])
	list.append(["M1", "path", _line(o2, Vector3.ZERO, j), ["L"], ["FM1"]])
	list.append(["M2", "path", _line(o2, m2, j), ["L"], ["FM2"]])
	list.append(["L", "lane", _line(o2, j, Vector3(0, 0, -140), 4), [], ["M1", "M2"]])
	# a straight lane; two lanes 2.2 m apart
	list.append(["S", "lane", _line(O + Vector3(600, 0, 0), Vector3(0, 0, 60), Vector3(0, 0, -60), 6), [], []])
	list.append(["P", "lane", _line(O + Vector3(900, 0, 0), Vector3.ZERO, Vector3(0, 0, -100), 4), [], []])
	list.append(["P22", "lane", _line(O + Vector3(900, 0, 0), Vector3(2.2, 0, 0), Vector3(2.2, 0, -100), 4), [], []])
	# a lane, a 15 m radius quarter turn to the right, a lane
	var o5 := O + Vector3(1200, 0, 0)
	list.append(["BL1", "lane", _line(o5, Vector3(0, 0, 40), Vector3.ZERO), ["BB"], []])
	list.append(["BB", "path", _arc(o5, 15.0), ["BL2"], ["BL1"]])
	list.append(["BL2", "lane", _line(o5, Vector3(15, 0, -15), Vector3(55, 0, -15)), [], ["BB"]])
	var lanes := _made(list)
	Conf.build(lanes, ConfTest._all(lanes))
	return lanes


## The drawn size [hl, hw] of a kind's body, as traffic.gd new_agent picks it (seeded by `id`).
static func _size(kind: String, id: int) -> Array:
	var a := {"id": id, "kind": kind, "k": Bodies.kind(kind)}
	Bodies.pick(a, 7, "")
	return [float(a.hl), float(a.hw)]


static func _total(lanes: RefCounted, route: Array) -> float:
	var s := 0.0
	for pid: String in route:
		s += float(lanes.piece(pid).length)
	return s


## One run of the property test: OPS random operations, invariants L and C after each. {bad (ops after which a break
## stood), first, counts, refused_c}.
func _property(lanes: RefCounted, seed: int, check_c: bool) -> Dictionary:
	var sp: RefCounted = Space.new(lanes)
	sp.check_c = check_c
	var rng := RandomNumberGenerator.new()
	rng.seed = seed
	var n := 28
	var sizes := []
	for i in n:
		sizes.append(_size(KINDS[i % KINDS.size()], i))
	var out := {"bad": 0, "first": "", "pose": 0, "counts": {}, "refused_c": 0, "refused_l": 0}
	var ids := (ConfTest._all(lanes) as PackedStringArray)
	for op in OPS:
		var i := rng.randi_range(0, n - 1)
		var x := rng.randf()
		var hl: float = sizes[i][0]
		var hw: float = sizes[i][1]
		var what := ""
		var r := {}
		if not sp.bodies.has(i) or x < 0.08:
			what = "enter"
			var route: Array = ROUTES[rng.randi_range(0, ROUTES.size() - 1)]
			var tot := _total(lanes, route)
			var u := rng.randf_range(hl + Space.E_M, maxf(hl + Space.E_M, tot - hl - Space.E_M))
			r = sp.enter(i, PackedStringArray(route), u, hl, hw)
		elif x < 0.40:
			what = "claim"
			var b: Dictionary = sp.bodies[i]
			r = sp.reach(i, float(b.front) + rng.randf_range(0.5, 25.0))
		elif x < 0.75:
			what = "move"
			r = {"ok": sp.move(i, rng.randf_range(0.0, 4.0))}
		elif x < 0.90:
			what = "release"
			sp.release(i, INF if rng.randf() < 0.7 else float(sp.bodies[i].u) - hl - 2.0)
			r = {"ok": true}
		elif x < 0.95:
			what = "leave"
			sp.drop(i)
			r = {"ok": true}
		else:
			# a bare claim of a stretch of any piece by an owner of no route (a lane change's target, later)
			what = "span"
			var pid := ids[rng.randi_range(0, ids.size() - 1)]
			var s0 := rng.randf_range(0.0, float(lanes.piece(pid).length))
			var owner := "x%d" % rng.randi_range(0, 5)
			sp.drop(owner)
			r = sp.claim(owner, [[pid, s0, s0 + rng.randf_range(1.0, 15.0)]], Space.CLAIM, 0.9)
		var c: Dictionary = out.counts.get(what, {"ok": 0, "no": 0})
		c["ok" if bool(r.get("ok", false)) else "no"] += 1
		out.counts[what] = c
		if str(r.get("why", "")) == "C":
			out.refused_c += 1
		elif str(r.get("why", "")) == "L":
			out.refused_l += 1
		# a body's own body span always inside what it owns
		if sp.bodies.has(i):
			var b: Dictionary = sp.bodies[i]
			if float(b.rear) > float(b.u) - hl - Space.E_M + 1e-4 or float(b.front) < float(b.u) + hl + Space.E_M - 1e-4:
				out.pose += 1
		var bad: Array = sp.violations()
		if not bad.is_empty():
			out.bad += 1
			if str(out.first) == "":
				out.first = "op %d %s of %s: %s" % [op, what, i, bad[0]]
				out["first_kind"] = str(bad[0]).substr(0, 1)
		# a body at its route's end leaves (the ring takes it out)
		if sp.bodies.has(i) and float(sp.bodies[i].u) + hl + Space.E_M > (sp.bodies[i].off as PackedFloat32Array)[(sp.bodies[i].route as PackedStringArray).size()] - 0.5:
			sp.drop(i)
	return out


## Acceptance 1: 10,000 random claims, moves and releases on the made graphs; after every one invariants L and C hold
## (0 violations); with the conflict check off the same seed breaks C.
func test_property_invariants_hold() -> void:
	var lanes := _sites()
	var pairs := ConfTest._pairs(lanes)
	t.ok(pairs.size() >= 5, "the made graphs have their conflicts: %s" % [pairs.map(func(w: Array) -> String: return "%s-%s %s" % [w[0], w[1].q, w[1].kind])])
	var t0 := Time.get_ticks_msec()
	var on := _property(lanes, 1106, true)
	print("    check on: %d ops in %d ms, %d after which a violation stood (%s), %d body spans outside what they own; by op %s; refused by L %d, by C %d" % [
		OPS, Time.get_ticks_msec() - t0, on.bad, on.first, on.pose, on.counts, on.refused_l, on.refused_c])
	t.ok(int(on.bad) == 0, "invariants L and C hold after every one of %d operations (%d violations: %s)" % [OPS, on.bad, on.first])
	t.ok(int(on.pose) == 0, "a body's own span is always inside what it owns (%d)" % on.pose)
	t.ok(int(on.refused_c) > 0 and int(on.refused_l) > 0 and int((on.counts.claim as Dictionary).ok) > 100 and int((on.counts.move as Dictionary).ok) > 100,
		"the test reaches both checks and grants work (%d refused by C, %d by L)" % [on.refused_c, on.refused_l])
	var off := _property(lanes, 1106, false)
	print("    check off: %d ops after which a violation stood (first: %s)" % [off.bad, off.first])
	t.ok(int(off.bad) > 0 and str(off.get("first_kind", "")) == "C", "with the conflict check removed invariant C breaks (%d ops, %s)" % [off.bad, off.first])


## (P2-1111) The same-way follow is one way, on the side pair of the two lanes 2.2 m apart (margin 0.1 m): a claim
## overlapping a span along the pair is refused; one starting 0.05 m past a span's end (wholly ahead of it, inside the
## margin) is granted; the owner behind then keeps the margin (its claim on stops 0.1 m short: refused at its front).
## Two abreast at a line (padded ends 0.2 m into each other, under a pad) do not hold each other; 0.5 m in does.
## Invariant C holds by overlap: the two spans 0.05 m apart are no violation, an overlap made with the check off is.
func test_follow_is_one_way() -> void:
	var lanes := _sites()
	var sp: RefCounted = Space.new(lanes)
	var pc: Array = (lanes.piece("P").cf as Array).filter(func(c: Dictionary) -> bool: return str(c.q) == "P22")
	var fw: Dictionary = sp.follow_of("P", pc[0]) if not pc.is_empty() else {}
	t.ok(not fw.is_empty() and absf(float(fw.m) - 0.1) < 0.01, "P and P22 are a shallow pair, margin 0.1 m (%s)" % [fw])
	var a: Dictionary = sp.claim(1, [["P", 0.0, 10.0]])
	var over: Dictionary = sp.claim(2, [["P22", 5.0, 15.0]])
	var ahead: Dictionary = sp.claim(2, [["P22", 10.05, 20.0]])
	var on: Dictionary = sp.claim(1, [["P", 10.0, 12.0]])
	print("    one way on P-P22: overlap %s, 0.05 m ahead %s, the one behind claims on %s; violations %s" % [over, ahead, on, sp.violations()])
	t.ok(bool(a.ok) and not bool(over.ok) and str(over.why) == "C", "an overlapping claim along the pair is refused (%s)" % [over])
	t.ok(bool(ahead.ok), "a claim wholly ahead of a span, inside the margin, is granted: the span behind never holds it (%s)" % [ahead])
	t.ok(not bool(on.ok) and str(on.why) == "C" and absf(float(on.get("s", -1.0)) - 10.0) < 1e-3, "the owner behind keeps the margin: its claim on stops at its front (%s)" % [on])
	t.ok(sp.violations().is_empty(), "invariant C holds: spans 0.05 m apart along the pair (%s)" % [sp.violations()])
	# abreast at a line: padded ends overlapping by under a pad do not hold (the one that asks first goes), by more do
	sp.claim(5, [["P", 60.0, 70.0]])
	var tie: Dictionary = sp.claim(6, [["P22", 69.8, 80.0]])
	var deep: Dictionary = sp.claim(7, [["P22", 69.5 - 20.0, 69.5]])
	print("    abreast within a pad %s, overlapping 0.5 m %s" % [tie, deep])
	t.ok(bool(tie.ok) and not bool(deep.ok) and str(deep.why) == "C", "abreast within a pad (0.2 m) is granted, 0.5 m into a span is refused (%s, %s)" % [tie, deep])
	t.ok(sp.violations().is_empty(), "invariant C holds with two bodies abreast at a line (%s)" % [sp.violations()])
	sp.check_c = false
	sp.claim(3, [["P22", 40.0, 50.0]])
	sp.claim(4, [["P", 45.0, 55.0]])
	var v: Array = sp.violations()
	t.ok(v.size() == 2 and str(v[0]).begins_with("C"), "an overlap along the pair breaks invariant C from both sides (%s)" % [v])


## Acceptance 2: every kind (its drawn size) at the extremes of lat and of the steered curve the ledger allows, along a
## straight route over a piece end and along a lane, a 15 m radius quarter turn and a lane, stood by traffic.gd place:
## each corner of the drawn box (dp, hd) lies inside the corridor of a span it owns. Worst margin printed.
func test_pose_bound() -> void:
	var o := O + Vector3(1500, 0, 0)
	var lanes := _made([
		["T1", "lane", _line(o, Vector3(0, 0, 40), Vector3.ZERO), ["T2"], []],
		["T2", "lane", _line(o, Vector3.ZERO, Vector3(0, 0, -40)), [], ["T1"]],
		["BL1", "lane", _line(o + Vector3(300, 0, 0), Vector3(0, 0, 40), Vector3.ZERO), ["BB"], []],
		["BB", "path", _arc(o + Vector3(300, 0, 0), 15.0), ["BL2"], ["BL1"]],
		["BL2", "lane", _line(o + Vector3(300, 0, 0), Vector3(15, 0, -15), Vector3(55, 0, -15)), [], ["BB"]],
	])
	Conf.build(lanes, ConfTest._all(lanes))
	var clock: Node = tree.root.get_node_or_null("SimClock")
	var traffic: Node3D = Traffic.new()
	traffic.setup(lanes, null)
	tree.root.add_child(traffic)
	if clock != null and clock.sim_tick.is_connected(traffic._tick):
		clock.sim_tick.disconnect(traffic._tick)
	traffic.start({"live": true, "seed": 7, "at": [o.x, o.z - 400.0]})
	var sp: RefCounted = Space.new(lanes)
	var worst := INF
	var where := ""
	var poses := 0
	var rows := PackedStringArray()
	for kind: String in KINDS:
		var a: Dictionary = traffic.new_agent(kind)
		traffic.body(a, "")
		var hl := float(a.hl)
		var hw := float(a.hw)
		var kw := INF
		for route: Array in [["T1", "T2"], ["BL1", "BB", "BL2"]]:
			var ymax := INF
			for pid: String in route:
				ymax = minf(ymax, Space.yaw_room(lanes.piece(pid), hl, hw))
			var tot := _total(lanes, route)
			var u := hl + Space.E_M
			while u <= tot - hl - Space.E_M:
				sp.enter(0, PackedStringArray(route), u, hl, hw)
				var b: Dictionary = sp.bodies[0]
				var k := 0
				while k < route.size() - 1 and u >= (b.off as PackedFloat32Array)[k + 1]:
					k += 1
				var P: Dictionary = lanes.piece(str(route[k]))
				var s: float = u - (b.off as PackedFloat32Array)[k]
				var owned: Array = sp.route_spans(b, b.rear, b.front)
				var f0: Array = TG.frame(P, s, hw, false)
				var f1: Array = TG.frame(P, s, hw, TG.keeps_left(lanes, P))
				var left := Vector3((f0[1] as Vector3).z, 0.0, -(f0[1] as Vector3).x).normalized()
				var shift := ((f1[0] as Vector3) - (f0[0] as Vector3)).dot(left)
				for yaw: float in [-ymax, -0.5 * ymax, 0.0, 0.5 * ymax, ymax]:
					var room := INF
					for r: Array in owned:
						room = minf(room, Space.lat_room(lanes.piece(str(r[0])), hl, hw, yaw))
					for side: float in [-1.0, 1.0]:
						a.piece = route[k]
						a.s = s
						a.pv = route[k - 1] if k > 0 else ""
						a.nxt = route[k + 1] if k < route.size() - 1 else ""
						a.lat = side * room - shift
						a.yaw = yaw
						traffic.place(a, P)
						var hd: Vector3 = a.hd
						var hl_v := Vector3(hd.z, 0.0, -hd.x)
						var dp: Vector3 = a.dp
						poses += 1
						for c: Vector3 in [dp + hd * hl + hl_v * hw, dp + hd * hl - hl_v * hw, dp - hd * hl + hl_v * hw, dp - hd * hl - hl_v * hw]:
							var m := -INF
							for r: Array in owned:
								var Q: Dictionary = lanes.piece(str(r[0]))
								m = maxf(m, Space.gap(Q, float(r[1]), float(r[2]), Vector2(c.x, c.z)))
							kw = minf(kw, m)
							if m < worst:
								worst = m
								where = "%s on %s at %.1f m, lat %.2f (keep left %.2f), yaw %.3f" % [kind, route[k], s, a.lat, shift, yaw]
				u += 0.5
		rows.append("%s %.2f x %.2f: yaw room %.3f straight, %.3f bend; lat room %.2f straight; worst %.3f m" % [kind, 2 * hl, 2 * hw,
			Space.yaw_room(lanes.piece("T1"), hl, hw), Space.yaw_room(lanes.piece("BB"), hl, hw), Space.lat_room(lanes.piece("T1"), hl, hw, 0.0), kw])
	traffic.stop()
	traffic.free()
	print("    corridors: straight %.2f m, bend %.2f m (overhang %.2f)" % [Conf.corridor(lanes.piece("T1")), Conf.corridor(lanes.piece("BB")), float(lanes.piece("BB").cov)])
	print("      " + "\n      ".join(rows))
	print("    %d poses: worst margin of a drawn corner inside its spans' corridors %.3f m (%s)" % [poses, worst, where])
	t.ok(poses > 1000 and worst >= 0.0, "every drawn box inside the corridors of the spans it owns (%d poses, worst margin %.3f m: %s)" % [poses, worst, where])


## Acceptance 3: a car parked 1.2 m left of a lane's middle blocks the car behind on a 3.0 m lane (its claim refused
## by the parked car, room to it) and lets it by inside a 4.5 m lane (its claim granted with a lat PASS_M clear of it;
## it moves past). The cost of one claim printed with the load.
func test_foreign_body() -> void:
	var o := O + Vector3(2100, 0, 0)
	var lanes := _made([
		["W30", "lane", _line(o, Vector3(0, 0, 0), Vector3(0, 0, -100), 4), [], [], 3.0],
		["W45", "lane", _line(o + Vector3(50, 0, 0), Vector3(0, 0, 0), Vector3(0, 0, -100), 4), [], [], 4.5],
	])
	Conf.build(lanes, ConfTest._all(lanes))
	var me := _size("car", 1)
	var pk := _size("car", 2)
	for w: Array in [["W30", false], ["W45", true]]:
		var pid: String = w[0]
		var P: Dictionary = lanes.piece(pid)
		var sp: RefCounted = Space.new(lanes)
		var f: Array = TG.frame(P, 50.0, 0.9, false)
		var d: Vector3 = f[1]
		var left := Vector3(d.z, 0.0, -d.x)
		var n: int = sp.foreign("parked", (f[0] as Vector3) + left * 1.2, d, pk[0], pk[1], 0.0)
		var fs: Array = sp.on(pid).filter(func(x: Array) -> bool: return int(x[3]) == Space.FOREIGN)
		t.ok(n == 1 and fs.size() == 1, "%s: the parked car is one foreign span (%d pieces)" % [pid, n])
		if fs.is_empty():
			continue
		var e: Dictionary = sp.enter(1, PackedStringArray([pid]), 30.0, me[0], me[1])
		var r: Dictionary = sp.reach(1, 30.0 + float(me[0]) + Space.E_M + 40.0)
		var room: Dictionary = sp.room(1)
		print("    %s: parked span %.2f to %.2f m, side %.2f to %.2f m; car %.2f x %.2f behind: claim %s, room %s" % [pid, fs[0][0], fs[0][1], fs[0][4], fs[0][5], 2 * me[0], 2 * me[1], r, room])
		if not bool(w[1]):
			t.ok(bool(e.ok) and not bool(r.ok) and str(r.by) == "parked" and str(r.why) == "foreign", "%s: the claim past the parked car is refused by it (%s)" % [pid, r])
			t.ok(str(room.by) == "parked" and absf(float(room.m) - (float(fs[0][0]) - 30.0 - float(me[0]))) < 0.05, "%s: room ends at the parked car (%.2f m)" % [pid, float(room.m)])
		else:
			var lat := float((r.get("pass", {}) as Dictionary).get(pid, NAN))
			t.ok(bool(r.ok) and not is_nan(lat) and room.by == null, "%s: the claim past the parked car is granted (%s)" % [pid, r])
			t.ok(lat + float(me[1]) + Space.PASS_M <= float(fs[0][4]) + 1e-4 and lat - float(me[1]) >= -2.25 - 1e-4, "%s: it passes at lat %.2f, %.2f m clear of the parked car inside the lane" % [pid, lat, float(fs[0][4]) - lat - float(me[1])])
			var moved := 0
			while sp.move(1, 0.5):
				moved += 1
				sp.release(1)
			t.ok(float(sp.bodies[1].u) > float(fs[0][1]) + float(me[0]), "%s: it moves past the parked car (to %.1f m in %d steps)" % [pid, float(sp.bodies[1].u), moved])
	# the cost of one claim: bodies on the made sites, each claim a body span and a stretch ahead (some refused)
	var site := _sites()
	var sp2: RefCounted = Space.new(site)
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	for i in 20:
		var route: Array = ROUTES[i % ROUTES.size()]
		sp2.enter(i, PackedStringArray(route), rng.randf_range(5.0, _total(site, route) - 10.0), 2.0, 0.9)
	var n2 := 4000
	var granted := 0
	var t0 := Time.get_ticks_usec()
	for k in n2:
		var i := 20 + k % 5
		var route: Array = ROUTES[rng.randi_range(0, ROUTES.size() - 1)]
		var u := rng.randf_range(5.0, _total(site, route) - 10.0)
		if bool(sp2.enter(i, PackedStringArray(route), u, 2.0, 0.9).ok):
			granted += 1
			sp2.reach(i, u + 12.0)
	var us := float(Time.get_ticks_usec() - t0) / float(n2 * 2)
	t0 = Time.get_ticks_usec()
	for k in n2:
		sp2.room(k % 20)
	var rus := float(Time.get_ticks_usec() - t0) / float(n2)
	print("    cost: one claim %.1f us (%d enter and reach pairs, %d granted), one room %.1f us, among %d bodies (load %s)" % [us, n2, granted, rus, sp2.bodies.size(), ConfTest._load()])
	t.ok(us < 200.0, "one claim costs under 200 us (%.1f us, load %s)" % [us, ConfTest._load()])
