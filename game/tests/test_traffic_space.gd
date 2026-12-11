## (P2-1106) The traffic space ledger (game/ai/traffic_space.gd, TRAFFIC_FOUNDATION.md 3.2, 3.4 and 3.6) on made graphs
## far from every tile: a seeded property test of 10,000 random claims, moves and releases on a straight lane, a merge,
## three crossing paths, two lanes 2.2 m apart and a 12 m body over a piece end and round a 15 m bend, with invariants
## L and C checked after every one (and broken when the conflict check is off); the pose bound for every kind at the
## extremes of lat and of the steered curve, the drawn box (traffic.gd place) inside the corridors of its spans; a
## parked car 1.2 m off a lane's middle that blocks the body behind on a 3.0 m lane and lets it by on a 4.5 m lane;
## the cost of one claim printed with the machine load. Pure: nothing in play calls the ledger yet.
## (P2-1137) One made site runs the real live ring on the ledger (traffic.gd, traffic_space_ring.gd think and go): a
## body waits at its line behind a crossing, is granted, and advances every tick; invariant A (watch) is checked.
## (P2-1139) A body creeping at a junction line under a closed gate reads its request age (JxOrder.req_age) whole while
## its stand (SpaceRing.stood, a.wait) goes back to 0 at every creep; the request age check fails on it at 30 s.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Traffic := preload("res://ai/traffic.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const LanesSys := preload("res://world/systems/lanes.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")
const SpaceRing := preload("res://ai/traffic_space_ring.gd")
const Live := preload("res://ai/traffic_live.gd")
const Follow := preload("res://ai/traffic_follow.gd")
const Junction := preload("res://ai/traffic_junction.gd")
const JxOrder := preload("res://ai/traffic_jx_order.gd")
const LifeProbe := preload("res://debug/life_probe.gd")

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


## (P2-1137) The frame run f:jf4962.0:0 -> stubs -> f:jf4963.0:0 (P2-1136's scratch site) made: F1 (40 m) -> P1 (path
## 10 m) -> S1 (5.24 m) -> S2 (1.68 m) -> P2 (path 10.08 m) -> E1, a crossing F3 -> P3 -> E3 over the stubs (the exits
## lead on to unloaded pieces E1x and E3x: a lane with no next is a dead end the ring never routes into). The real
## traffic node, live ring on the ledger (the table built at once, the ring's own puts taken out, no refresh), real
## think and go. Body B on F3 is granted P3 first; then body A is put on F1, waits at its line (wait over 0, its request
## refused) and is granted the run. Then: A advances (a.dist) every tick for 3 s after its grant; a refused move reads
## speed 0; invariant A counts 0 over the run, and counts an injected body that reads 5 m/s and does not advance.
func test_ring_wait_then_grant_moves() -> void:
	var o := O + Vector3(0, 0, -2000)
	var lanes := _made([
		["F1", "lane", _line(o, Vector3(0, 0, 60), Vector3(0, 0, 20), 4), ["P1"], []], ["P1", "path", _line(o, Vector3(0, 0, 20), Vector3(0, 0, 10)), ["S1"], ["F1"]],
		["S1", "lane", _line(o, Vector3(0, 0, 10), Vector3(0, 0, 4.76)), ["S2"], ["P1"]], ["S2", "lane", _line(o, Vector3(0, 0, 4.76), Vector3(0, 0, 3.08)), ["P2"], ["S1"]],
		["P2", "path", _line(o, Vector3(0, 0, 3.08), Vector3(0, 0, -7)), ["E1"], ["S2"]], ["E1", "lane", _line(o, Vector3(0, 0, -7), Vector3(0, 0, -127), 12), ["E1x"], ["P2"]],
		["F3", "lane", _line(o, Vector3(-80, 0, 33), Vector3(-20, 0, 12), 6), ["P3"], []], ["P3", "path", _line(o, Vector3(-20, 0, 12), Vector3(20, 0, -2), 4), ["E3"], ["F3"]],
		["E3", "lane", _line(o, Vector3(20, 0, -2), Vector3(110, 0, -33), 9), ["E3x"], ["P3"]],
	])
	for P: Dictionary in (lanes.pieces as Dictionary).values():
		P.cls = "trunk"
	var dt := 1.0 / 60.0
	var clock: Node = tree.root.get_node_or_null("SimClock")
	var t_was := float(clock.t) if clock != null else 0.0
	var traffic: Node3D = Traffic.new()
	traffic.setup(lanes, null)
	tree.root.add_child(traffic)
	if clock != null and clock.sim_tick.is_connected(traffic._tick):
		clock.sim_tick.disconnect(traffic._tick)
	traffic.start({"live": true, "seed": 3, "at": [o.x, o.z + 8.0], "space": true, "build": "now"})
	var ls: Dictionary = traffic.opts.ls
	for ag: Dictionary in traffic.agents.duplicate():
		Live.drop(traffic, ag, "far")
	ls.cands = PackedStringArray()
	ls.refresh = INF
	var tick := func() -> void:
		if clock != null:
			clock.t = float(clock.t) + dt
		traffic._tick(dt)
	var b_ag := _ring_put(traffic, "car_any", "F3", 50.0, 6.0)
	var k := 0
	while k < 600 and not b_ag.is_empty() and not (ls.jn.held as Dictionary).has(b_ag.id):
		tick.call()
		k += 1
	t.ok(not b_ag.is_empty() and (ls.jn.held as Dictionary).has(b_ag.id), "body B (car_any on F3) was put down and granted P3 (after %d ticks)" % k)
	var a_ag := _ring_put(traffic, "car_any", "F1", 30.0, 6.0)
	t.ok(not a_ag.is_empty(), "body A (car_any on F1, its middle 10 m from the path) was put down")
	if b_ag.is_empty() or a_ag.is_empty():
		traffic.free()
		return
	var t0 := float(traffic.now)
	var stood := 0.0
	var asked := -1.0
	var why := ""
	var grant := -1.0
	var ticks := 0
	var moved := 0
	var rows := []
	while float(traffic.now) - t0 < 30.0 and (grant < 0.0 or float(traffic.now) - grant < 3.0 - 1e-6):
		var d0 := float(a_ag.dist)
		tick.call()
		var now := float(traffic.now)
		if grant >= 0.0:
			ticks += 1
			moved += 1 if float(a_ag.dist) > d0 + 1e-9 else 0
			if ticks % 30 == 0:
				var b: Dictionary = ls.space.bodies.get(a_ag.id, {})
				rows.append("%.1f s after: %s u %.2f speed %.2f front %.2f moved %d of %d ticks" % [now - grant, a_ag.piece, float(b.get("u", -1.0)), float(a_ag.speed), float(b.get("front", -1.0)), moved, ticks])
		else:
			if (ls.jn.reqs as Dictionary).has(a_ag.id):
				asked = float(ls.jn.reqs[a_ag.id].t)
				stood += dt if float(a_ag.speed) <= SpaceRing.STAND_V else 0.0
				if str(ls.jn.reqs[a_ag.id].why) != "":
					why = "%s/%s" % [ls.jn.reqs[a_ag.id].why, ls.jn.reqs[a_ag.id].by]
			if (ls.jn.held as Dictionary).has(a_ag.id):
				grant = now
				t.ok(absf(float(ls.jn.held[a_ag.id].grant) - now) < 1e-4 and absf(float(ls.jn.held[a_ag.id].ask) - asked) < 1e-4, "A's hold reads ask %.2f and grant %.2f (%s)" % [
					asked - t0, now - t0, ls.jn.held[a_ag.id]])
	print("    A asked at %.2f s, refused %s, stood at its line %.2f s, granted at %.2f s; then %s" % [asked - t0, why, stood, grant - t0 if grant >= 0.0 else -1.0, rows])
	t.ok(grant >= 0.0 and grant - asked > 1.0 and stood > 0.5 and why.begins_with("C/"), "A waits at its line behind B's crossing (asked %.2f s, refused %s, stood %.2f s), then is granted (%.2f s)" % [
		asked - t0, why, stood, grant - t0])
	t.ok(ticks > 170 and moved == ticks, "A advances every tick for 3 s after its grant (%d of %d ticks)" % [moved, ticks])
	t.ok(int(ls.get("stall", -1)) == 0 and int(traffic.audit.space.get("stall", -1)) == 0, "invariant A over the run: stall 0 (%s)" % [ls.get("stallList", [])])
	# a refused move reads speed 0: A's rear bound put past its body, so Space.move refuses any step
	var bA: Dictionary = ls.space.bodies.get(a_ag.id, {})
	if bA.is_empty() or a_ag.has("dead"):
		t.ok(false, "A is still on the ledger after its run")
		traffic.free()
		return
	var rear_was := float(bA.rear)
	var d1 := float(a_ag.dist)
	bA.rear = float(bA.u)
	a_ag.speed = 5.0
	SpaceRing.go(traffic, a_ag, 0, dt)
	print("    refused move: speed %.2f, moved %.4f m" % [float(a_ag.speed), float(a_ag.dist) - d1])
	t.ok(float(a_ag.speed) == 0.0 and float(a_ag.dist) == d1, "a refused move reads speed 0 and moves nothing (speed %.2f, moved %.4f m)" % [float(a_ag.speed), float(a_ag.dist) - d1])
	bA.rear = rear_was
	# invariant A on an injected body: it reads 5 m/s for 3.5 s and its dist never changes (a control moves 0.1 m/s)
	var keep: Array[Dictionary] = traffic.agents
	var ctl: Dictionary = b_ag
	var two: Array[Dictionary] = [a_ag, ctl]
	traffic.agents = two
	var n0 := int(ls.stall)
	var dd := float(ctl.dist)
	for i in int(3.5 / dt):
		traffic.now = float(traffic.now) + dt
		a_ag.speed = 5.0
		ctl.speed = 5.0
		ctl.dist = dd + 0.1 * i * dt * 10.0
		SpaceRing.watch(traffic, ls)
	traffic.agents = keep
	var got: Array = (ls.stallList as Array).slice(0)
	print("    stall check on an injected body (reads 5 m/s, moves 0 m): stall %d, audit.space.stall %d, list %s" % [int(ls.stall) - n0, int(traffic.audit.space.stall), got])
	t.ok(int(ls.stall) - n0 == 1 and got.size() == 1 and Space.same(got[0].id, a_ag.id) and int(traffic.audit.space.stall) == int(ls.stall),
		"invariant A counts the injected body once in 3.5 s and not the control that moves (%d: %s)" % [int(ls.stall) - n0, got])
	traffic.stop()
	traffic.free()
	if clock != null:
		clock.t = t_was


## (P2-1139, P2-1136 finding 3: body 90 queued 58 s at f:jf4962/63 and its wait never read over 15.3 s) A car short of
## a junction path's line under a closed gate (F -> P (path) -> E, the ledger and the junction as the ring drives them:
## it asks every step for the room it wants, the junction serves, it moves what its claim allows) creeps 0.5 m every
## 5 s for 40 s. Its stand (SpaceRing.stood, the ring's a.wait) never reads over 5 s; its request age (JxOrder.req_age,
## now less the ask time of its open request) reads 40 s; the request age check (LifeProbe.req_age_fail, the rule of
## traffic_ring.js reqAgeS) fails on it at 30 s. Opened, the gate grants it and its request age reads 0.
func test_creeping_body_keeps_its_request_age() -> void:
	var o := O + Vector3(900, 0, -2600)
	var lanes := _made([
		["F", "lane", _line(o, Vector3(0, 0, 40), Vector3.ZERO, 4), ["P"], []],
		["P", "path", _line(o, Vector3.ZERO, Vector3(0, 0, -10)), ["E"], ["F"]],
		["E", "lane", _line(o, Vector3(0, 0, -10), Vector3(0, 0, -70), 6), [], ["P"]]])
	Conf.build(lanes, ConfTest._all(lanes))
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	J.gate("F", false)
	var route := PackedStringArray(["F", "P", "E"])
	var hl := 2.2
	t.ok(bool(sp.enter(1, route, 40.0 - 5.0 - hl - Space.E_M, hl, 0.9).ok), "the car is put down with its front 5 m short of P")
	var b: Dictionary = sp.bodies[1]
	var line: float = J.line_u(b, 1)
	var dt := 1.0 / 60.0
	var wait := 0.0
	var stand_max := 0.0
	var crept := 0.0
	var refused := 0
	var now := 0.0
	var n := int(round(40.0 / dt))
	for i in n:
		now = i * dt
		# a creep of 0.5 m (1 m/s for 0.5 s) at 5, 10, ... 35 s; standing (and wanting to) in between
		var phase := fmod(now + 1e-6, 5.0)
		var creep := now >= 5.0 - 1e-6 and phase < 0.5 - 1e-6
		var v := 1.0 if creep else 0.0
		J.reach(1, float(b.front) + 8.0, now)
		J.serve(now)
		if creep:
			if sp.move(1, v * dt):
				crept += v * dt
			else:
				refused += 1
		wait = SpaceRing.stood(wait, v, v, dt)
		stand_max = maxf(stand_max, wait)
	now = n * dt
	var age := JxOrder.req_age(J, 1, now)
	var fail := LifeProbe.req_age_fail(age, 30.0, "body 1 on F asking P")
	print("    crept %.2f m in %d creeps (refused moves %d), front %.2f of line %.2f; request %s; stand max %.2f s, now %.2f s; request age %.2f s; check at 30 s: %s" % [
		crept, 7, refused, float(b.front), line, J.reqs.get(1, {}), stand_max, wait, age, fail if fail != "" else "passes"])
	t.ok(absf(crept - 3.5) < 0.05 and refused == 0 and not J.held.has(1), "the car crept 3.5 m (0.5 m every 5 s, %.2f m, %d refused) and was never granted under the closed gate" % [crept, refused])
	t.ok(stand_max <= 5.0, "its stand (a.wait) never reads over 5 s while it creeps (%.2f s)" % stand_max)
	t.ok(absf(age - 40.0) <= 0.5, "its request age reads 40 s plus or minus 0.5 (%.2f s)" % age)
	t.ok(fail != "" and LifeProbe.req_age_fail(stand_max, 30.0) == "", "the request age check fails on it with a 30 s bar (%s), and would pass on its stand (%.2f s)" % [fail, stand_max])
	J.gate("F", true)
	J.reach(1, float(b.front) + 8.0, now + dt)
	J.serve(now + dt)
	t.ok(J.held.has(1) and JxOrder.req_age(J, 1, now + dt) == 0.0 and float(J.held[1].ask) == 0.0, "opened, the gate grants it, its hold keeps the ask time 0 and its request age reads 0 (%s)" % [J.held.get(1, {})])


## (P2-1154) The sideways offset of a body on the ledger, on two opposite-way lanes 3.5 m apart (3.8 m wide, so their
## corridors overlap: an opposite side pair, a wide two-way road). Two cars centred abreast fit (granted, invariants
## hold). One slid 1.75 m toward the other with its record written past the ledger (as the live ring's slide was
## before: the ledger copied the offset only in _decide) breaks invariant C by the offset widened widths and the bound
## (B). The ledger's slide of the same step is clamped to the body's bound (lane half width less its half width), and
## C holds again. A claim beside a body slid to its bound compares the widened width: the widest body fits beside the
## car centred and not beside it slid. Fails on the code before P2-1154 (no offset, no bound).
func test_offset_widens_the_width_check() -> void:
	var o := O + Vector3(2400, 0, 0)
	var lanes := _made([
		["ON", "lane", _line(o, Vector3.ZERO, Vector3(0, 0, -100), 4), [], [], 3.8],
		["OS", "lane", _line(o, Vector3(3.5, 0, -100), Vector3(3.5, 0, 0), 4), [], [], 3.8]])
	Conf.build(lanes, ConfTest._all(lanes))
	var sp: RefCounted = Space.new(lanes)
	var pc: Array = Conf.of(lanes.piece("ON")).filter(func(c: Dictionary) -> bool: return str(c.q) == "OS")
	var op: Dictionary = Follow.opp(sp, "ON", pc[0]) if not pc.is_empty() else {}
	t.ok(not op.is_empty() and absf(float(op.get("gap", 0.0)) - 3.5) < 0.05, "ON and OS are an opposite side pair 3.5 m apart (%s)" % [op])
	var ea: Dictionary = sp.enter(1, PackedStringArray(["ON"]), 50.0, 2.2, 0.9)
	var eb: Dictionary = sp.enter(2, PackedStringArray(["OS"]), 50.0, 2.2, 0.9)
	var v0: Array = sp.violations()
	t.ok(bool(ea.ok) and bool(eb.ok) and v0.is_empty(), "two cars centred abreast on the two-way road fit (%s, %s, %s)" % [ea, eb, v0])
	# OS lies right of ON (east of a north-bound line): left is +, so 1.75 m toward it is -1.75
	var rec: Dictionary = sp.bodies[1]
	rec["ofs"] = -1.75
	rec["lat"] = -1.75
	var v1: Array = sp.violations()
	var c1 := v1.filter(func(x: String) -> bool: return x.begins_with("C "))
	print("    slid 1.75 m toward the other past the ledger: violations %s" % [v1])
	t.ok(not c1.is_empty(), "a car slid 1.75 m toward the car abreast breaks invariant C by the offset widened widths (%s)" % [v1])
	rec["ofs"] = 0.0
	rec["lat"] = 0.0
	var has := sp.has_method("slide") and sp.has_method("bound")
	t.ok(has, "the ledger keeps a body's sideways offset and its bound (slide, bound)")
	if not has:
		return
	var got: float = sp.slide(1, -1.75)
	var bd: Vector2 = sp.bound(1)
	var st: Dictionary = sp.lat_stats
	print("    the ledger's slide of 1.75 m toward the other: offset %.3f m, bound [%.3f, %.3f] m, clamps %d, largest offset %.3f m, largest bound %.3f m" % [
		got, bd.x, bd.y, int(st.clamps), float(st.ofsMax), float(st.boundMax)])
	t.ok(absf(got - bd.x) < 1e-4 and absf(bd.x + (1.9 - 0.9 - Space.SPARE_M)) < 1e-3 and int(st.clamps) == 1,
		"a slide step past the bound is clamped to it: offset %.3f m, bound %.3f m (lane half width 1.9 less half width 0.9 less %.2f), clamps %d" % [got, bd.x, Space.SPARE_M, int(st.clamps)])
	var v2: Array = sp.violations()
	t.ok(v2.is_empty() and absf(float(sp.bodies[1].ofs) - got) < 1e-6, "clamped, invariant C holds and the record keeps the offset (%s)" % [v2])
	# a claim beside: the widest body (hw 1.4) fits beside the car centred (1.4 + 0.9 + 0.3 = 2.6 m) and not beside it
	# slid to its bound (1.4 + 0.9 + 0.98 + 0.3 = 3.58 m over the 3.5 m gap)
	sp.drop(2)
	var slid: Dictionary = sp.claim(3, [["OS", 40.0, 60.0]], Space.CLAIM, Conf.BODY_HW)
	sp.slide(1, 0.0)
	var mid: Dictionary = sp.claim(3, [["OS", 40.0, 60.0]], Space.CLAIM, Conf.BODY_HW)
	print("    the widest body beside the car slid to its bound %s, beside it centred %s" % [slid, mid])
	t.ok(not bool(slid.ok) and str(slid.get("why", "")) == "C" and bool(mid.ok), "a claim beside reads the widened width: refused beside the slid car, granted beside it centred (%s, %s)" % [slid, mid])
	t.ok(sp.violations().is_empty(), "invariants hold after (%s)" % [sp.violations()])


## A ring body put down by hand as traffic_spawn.gd does (P2-1136 scratch): entered, a short claim, joined and drawn.
static func _ring_put(traffic: Node3D, kind: String, piece: String, s: float, v: float) -> Dictionary:
	var ls: Dictionary = traffic.opts.ls
	var a: Dictionary = traffic.new_agent(kind)
	var e: Dictionary = ls.space.enter(a.id, PackedStringArray([piece]), s, float(a.hl), float(a.hw))
	if not bool(e.ok):
		return {}
	ls.space.reach(a.id, s + float(a.hl) + 6.0)
	a.piece = piece
	a.s = s
	a.speed = v
	SpaceRing.joined(ls, a)
	traffic.body(a, "")
	traffic.place(a, traffic.lanes.piece(piece))
	traffic.agents.append(a)
	traffic._dirty = true
	return a
