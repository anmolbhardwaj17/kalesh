## (P2-1107) Junction paths reserved before entry (game/ai/traffic_junction.gd, TRAFFIC_FOUNDATION.md 3.5) on the space
## ledger, driven by a small kinematic driver on made graphs far from every tile (test_traffic_space.gd _sites): each
## body asks every tick for its stopping distance plus the gap ahead, the junction serves, then each body moves inside
## what it owns (braking to stop at the end of its claim, the speeds, accelerations and brakes of kinds.json, the drawn
## sizes of traffic_bodies.gd pick) and gives back what its rear has passed. Acceptance 1: the three crossing paths of
## test_traffic_way.gd with a bus, a car and a two-wheeler due at their lines within 1 s, in every order of arrival.
## Acceptance 2: two paths merging into one lane whose first 15 m are full; a closed gate on one approach. The same-way
## follow of the ledger (traffic_follow.gd) only on shallow pairs: a 40 degree crossing stays whole-stretch. Pure.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Junction := preload("res://ai/traffic_junction.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const JxOrder := preload("res://ai/traffic_jx_order.gd")
const Follow := preload("res://ai/traffic_follow.gd")

var t
var tree: SceneTree

const DT := 1.0 / 60.0
## Each body must have passed its path (its rear past the path's end) within this, seconds.
const PASS_S := 15.0


## A body of the cast: kind, route, its drawn front `short` metres before the line of its path at speed v.
func _body(id: int, kind: String, route: Array, short: float, v: float, lanes: RefCounted) -> Dictionary:
	var size := SpaceTest._size(kind, id)
	var k: Dictionary = Bodies.kind(kind)
	var line := float(lanes.piece(str(route[0])).length)
	var hl: float = size[0]
	return {"id": id, "kind": kind, "route": PackedStringArray(route), "hl": hl, "hw": size[1], "u": line - short - hl, "v": v,
		"vmax": float(k.get("speed", 10.0)), "acc": float(k.get("accel", 2.0)), "dec": float(k.get("brake", 5.0)),
		"line": line, "end": line + float(lanes.piece(str(route[1])).length) if route.size() > 1 else line, "gone": 0.0,
		"passed": INF, "in_at": INF}


## (P2-1131) True when what body o lacks of its reservation up to route metre end_u (its front on) is held only by
## bodies ahead of it on its own way that already own the room to drive wholly past end_u (Junction._clearing): a
## follower granted behind a clearing leader. True when it owns all of it.
static func _lacks_only_clearing(J: RefCounted, o: Variant, end_u: float) -> bool:
	var b: Dictionary = J.sp.bodies[o]
	if float(b.front) >= end_u - 1e-3:
		return true
	var clear: Dictionary = J._clearing(o, b, end_u)
	return not clear.is_empty() and not J.sp.blocker(o, J.sp.route_spans(b, float(b.front), end_u), float(b.hw), {}, clear).has("by")


## Puts the cast into the ledger. False when a body could not be put down.
func _enter(sp: RefCounted, cast: Array) -> bool:
	for a: Dictionary in cast:
		if not bool(sp.enter(a.id, a.route, a.u, a.hl, a.hw).ok):
			return false
	return true


## One tick of the driver at time `now`: asks, serves, moves, releases. Bodies at their route's end leave. The owners
## granted this tick.
func _tick(J: RefCounted, cast: Array, now: float) -> Array:
	var sp: RefCounted = J.sp
	for a: Dictionary in cast:
		if not sp.bodies.has(a.id):
			continue
		var b: Dictionary = sp.bodies[a.id]
		var v := float(a.v)
		J.reach(a.id, float(b.u) + float(a.hl) + Space.E_M + v * v / (2.0 * float(a.dec)) + v * DT * 2.0 + Junction.GAP_M, now)
	var got: Array = J.serve()
	for a: Dictionary in cast:
		if not sp.bodies.has(a.id):
			continue
		var b: Dictionary = sp.bodies[a.id]
		var free := maxf(0.0, float(b.front) - (float(b.u) + float(a.hl) + Space.E_M))
		var v := minf(minf(float(a.v) + float(a.acc) * DT, float(a.vmax)), sqrt(2.0 * float(a.dec) * free))
		var du := minf(v * DT, free)
		if du > 1e-6 and sp.move(a.id, du):
			a.gone = float(a.gone) + du
		a.v = du / DT
		sp.release(a.id)
		var u := float(a.u) + float(a.gone)
		if is_inf(float(a.in_at)) and u + float(a.hl) > float(a.line) + 1e-3:
			a.in_at = now
		if is_inf(float(a.passed)) and u - float(a.hl) > float(a.end):
			a.passed = now
		b = sp.bodies[a.id]
		if float(b.u) + float(a.hl) + Space.E_M >= (b.off as PackedFloat32Array)[(b.route as PackedStringArray).size()] - 0.5:
			J.leave(a.id)
	return got


## The wait-for graph now: each standing body names one blocker (its request's, else the first span in its way); a
## loop is a chain of bodies back to one. The first loop found as a string, "" when none.
func _loop(J: RefCounted, cast: Array) -> String:
	var next := {}
	for a: Dictionary in cast:
		if not J.sp.bodies.has(a.id) or float(a.v) > 0.05:
			continue
		var w: Dictionary = J.waits(a.id)
		next[a.id] = w.by if not w.is_empty() else J.sp.room(a.id).get("by")
	for start: Variant in next:
		var seen := [start]
		var x: Variant = next[start]
		while x != null and next.has(x):
			if x in seen:
				return "%s" % [seen]
			seen.append(x)
			x = next[x]
	return ""


## Acceptance 1: a bus, a car and a two-wheeler on the three crossing paths, due at their lines within 1 s (fronts 6,
## 9 and 12 m short at 6 m/s), in every one of the six orders: each passes its path within 15 s, invariants L and C hold
## every tick, no loop in the waits. The cost of a serve printed with the load.
func test_three_crossing_paths_each_pass() -> void:
	var lanes: RefCounted = SpaceTest.new()._sites()
	for p: String in ["A", "B", "C"]:
		var qs := (lanes.piece(p).get("cf", []) as Array).map(func(c: Dictionary) -> String: return "%s %s %.1f-%.1f" % [c.q, c.kind, c.s0, c.s1])
		print("    path %s conflicts: %s" % [p, qs])
	var orders := [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
	var worst := 0.0
	var cost_us := 0
	var serves := 0
	for order: Array in orders:
		var sp: RefCounted = Space.new(lanes)
		var J: RefCounted = Junction.new(sp)
		var kinds := ["bus", "car", "two_wheeler"]
		var cast := []
		for n in 3:
			var w := "ABC"[n]
			cast.append(_body(n + 1, kinds[n], ["F" + w, w, "E" + w], [6.0, 9.0, 12.0][order.find(n)], 6.0, lanes))
		t.ok(_enter(sp, cast), "order %s: the three are put down" % [order])
		var bad := 0
		var first_bad := ""
		var loops := 0
		var first_loop := ""
		var grants := []
		var now := 0.0
		while now < 25.0:
			now += DT
			for o: Variant in _tick(J, cast, now):
				grants.append("%s@%.1f" % [cast[int(o) - 1].kind, now])
			var v: Array = sp.violations()
			if not v.is_empty():
				bad += 1
				if first_bad == "":
					first_bad = "t %.2f %s" % [now, v[0]]
			var l := _loop(J, cast)
			if l != "":
				loops += 1
				if first_loop == "":
					first_loop = "t %.2f %s" % [now, l]
			if cast.all(func(a: Dictionary) -> bool: return not is_inf(float(a.passed))):
				break
		var passed := cast.map(func(a: Dictionary) -> float: return snappedf(float(a.passed), 0.01))
		var due := cast.map(func(a: Dictionary) -> float: return snappedf([6.0, 9.0, 12.0][order.find(int(a.id) - 1)] / 6.0, 0.01))
		print("    order %s: due %s s, granted %s, on the path at %s s, passed %s s; %d ticks with a violation (%s), %d with a loop (%s); %s" % [
			order, due, grants, cast.map(func(a: Dictionary) -> float: return snappedf(float(a.in_at), 0.01)), passed, bad, first_bad, loops, first_loop, J.stats])
		for a: Dictionary in cast:
			worst = maxf(worst, float(a.passed))
			t.ok(float(a.passed) <= PASS_S, "order %s: the %s passed its path %s within %d s (%.2f s)" % [order, a.kind, a.route[1], int(PASS_S), float(a.passed)])
		t.ok(bad == 0, "order %s: invariants L and C hold every tick (%d ticks broken: %s)" % [order, bad, first_bad])
		t.ok(loops == 0, "order %s: no loop in the waits (%d ticks: %s)" % [order, loops, first_loop])
		cost_us += int(J.stats.serve_us)
		serves += int(J.stats.serves)
	print("    worst pass %.2f s; one serve %.1f us over %d serves (load %s)" % [worst, float(cost_us) / maxf(1.0, serves), serves, ConfTest._load()])


## (P2-1137) A request asked at t1 and granted at t2 reads ask t1 and grant t2 in its hold record and in what the debug
## traffic('junctions') byInfo prints (JxOrder.times): the bus, car and two-wheeler of acceptance 1, the car's approach
## gate closed until 3 s so it waits at its line. P2-1136: the hold kept one t, the ask, and heldAt was read as the grant.
func test_a_hold_keeps_its_ask_and_its_grant_time() -> void:
	var lanes: RefCounted = SpaceTest.new()._sites()
	var J: RefCounted = Junction.new(Space.new(lanes))
	var cast := [_body(1, "bus", ["FA", "A", "EA"], 6.0, 6.0, lanes), _body(2, "car", ["FB", "B", "EB"], 9.0, 6.0, lanes), _body(3, "two_wheeler", ["FC", "C", "EC"], 12.0, 6.0, lanes)]
	t.ok(_enter(J.sp, cast), "the three are put down")
	# (called by name, so this test runs and fails on code without JxOrder.times)
	var jo: Variant = JxOrder
	var has_times := (JxOrder as GDScript).get_script_method_list().any(func(m: Dictionary) -> bool: return str(m.name) == "times")
	var asked := {}
	var rows := []
	var waited := 0
	var now := 0.0
	J.gate("FB", false)
	while now < 20.0 and rows.size() < 3:
		now += DT
		if now >= 3.0 and J.gates.has("FB"):
			J.gate("FB", true)
		for o: Variant in _tick(J, cast, now):
			var h: Dictionary = J.held.get(o, {})
			var tm: Dictionary = jo.call("times", J, o) if has_times else {}
			var t1 := float(asked.get(o, now))  # (not seen waiting: it asked and was granted this tick)
			rows.append("body %s asked %.2f granted %.2f: hold ask %s grant %s, byInfo askedAt %s grantedAt %s" % [o, t1, now, h.get("ask", "none"), h.get("grant", "none"),
				tm.get("askedAt", "none"), tm.get("grantedAt", "none")])
			waited += 1 if now - t1 > 0.5 else 0
			t.ok(absf(float(h.get("ask", -1.0)) - t1) < 1e-4 and absf(float(h.get("grant", -1.0)) - now) < 1e-4,
				"body %s: the hold record reads ask %.2f and grant %.2f (%s)" % [o, t1, now, h])
			t.ok(absf(float(tm.get("askedAt", -9.0)) - t1) < 0.006 and absf(float(tm.get("grantedAt", -9.0)) - now) < 0.006,
				"body %s: byInfo (JxOrder.times) reads askedAt %.2f and grantedAt %.2f (%s)" % [o, t1, now, tm])
		for o: Variant in J.reqs:
			if not asked.has(o):
				asked[o] = float(J.reqs[o].t)
				var w: Dictionary = jo.call("times", J, o) if has_times else {}
				t.ok(w.get("grantedAt", 0.0) == -1.0 and absf(float(w.get("askedAt", -9.0)) - float(asked[o])) < 0.006, "body %s waiting: askedAt %.2f, grantedAt -1 (%s)" % [o, float(asked[o]), w])
	for r: String in rows:
		print("    " + r)
	t.ok(rows.size() == 3 and waited >= 1, "all three granted, at least one after waiting at its line over 0.5 s (%d granted, %d waited)" % [rows.size(), waited])


## Acceptance 2a: two paths merging into one lane whose first 15 m are full (three standing cars): no body enters either
## path, nor holds any of it, until the exit has room for its whole length and the gap; each enters owning that room,
## or (P2-1131) behind a body driving away on the exit that already owns the room to clear it.
## The first to come (the car on M2) goes first.
func test_merge_waits_for_exit_room() -> void:
	var lanes: RefCounted = SpaceTest.new()._sites()
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var cast := [_body(1, "bus", ["FM1", "M1", "L"], 9.0, 6.0, lanes), _body(2, "car", ["FM2", "M2", "L"], 6.0, 6.0, lanes)]
	var jam := []
	for n in 3:
		var j := {"id": 10 + n, "kind": "car", "route": PackedStringArray(["L"]), "hl": 2.2, "hw": 0.9, "u": 2.5 + 5.0 * n, "v": 0.0,
			"vmax": 0.0, "acc": 2.0, "dec": 5.0, "line": 0.0, "end": 0.0, "gone": 0.0, "passed": INF, "in_at": INF}
		jam.append(j)
	t.ok(_enter(sp, jam) and _enter(sp, cast), "the jam and the two bodies are put down")
	var held_l: Array = sp.on("L").filter(func(x: Array) -> bool: return int(x[2]) >= 10)
	t.ok(not held_l.is_empty() and float(held_l[0][0]) <= 0.0 and float(held_l[held_l.size() - 1][1]) >= 15.0, "the first 15 m of L are full (%s)" % [held_l.map(func(x: Array) -> String: return "%.1f-%.1f" % [x[0], x[1]])])
	var all := cast + jam
	var now := 0.0
	var early := 0
	var order := []
	var room_bad := 0
	var bad := 0
	while now < 45.0:
		now += DT
		# the jam stands 8 s, then drives away
		if now > 8.0:
			for j: Dictionary in jam:
				j.vmax = 8.0
		for o: Variant in _tick(J, all, now):
			order.append(o)
		if not sp.violations().is_empty():
			bad += 1
		for a: Dictionary in cast:
			if not sp.bodies.has(a.id):
				continue
			var on_path := false
			for pid: String in ["M1", "M2"]:
				for x: Array in sp.on(pid):
					if Space.same(x[2], a.id):
						on_path = true
			if on_path and now <= 8.0:
				early += 1
			# holding the path means owning L from its start for its whole length and the gap
			if on_path and float(a.u) + float(a.gone) - float(a.hl) < float(a.end):
				var need := 2.0 * (float(a.hl) + Space.E_M) + Junction.GAP_M
				var got := 0.0
				for x: Array in sp.on("L"):
					if Space.same(x[2], a.id) and float(x[0]) <= got + 1e-4:
						got = maxf(got, float(x[1]))
				var bl: Dictionary = sp.bodies[a.id]
				if got < need - 1e-3 and not _lacks_only_clearing(J, a.id, (bl.off as PackedFloat32Array)[(bl.route as PackedStringArray).find("L")] + need):
					room_bad += 1
		if cast.all(func(a: Dictionary) -> bool: return not is_inf(float(a.passed))):
			break
	print("    merge: granted in order %s, on the path at %s s, passed %s s; %d ticks holding a path while L was full, %d holding it without the exit room, %d with a violation; requests left %s; %s" % [
		order, cast.map(func(a: Dictionary) -> float: return snappedf(float(a.in_at), 0.01)), cast.map(func(a: Dictionary) -> float: return snappedf(float(a.passed), 0.01)),
		early, room_bad, bad, J.reqs, J.stats])
	t.ok(early == 0, "no body enters or holds either path while the exit's first 15 m are full (%d ticks)" % early)
	t.ok(room_bad == 0, "a body on its path always owns its whole length and the gap on the exit (%d ticks without)" % room_bad)
	t.ok(order.size() == 2 and order[0] == 2 and float(cast[0].in_at) > 8.0 and float(cast[1].in_at) > 8.0, "after the jam leaves the first to come goes first, then the other (%s)" % [order])
	t.ok(bad == 0 and not is_inf(float(cast[0].passed)) and not is_inf(float(cast[1].passed)), "both pass, invariants L and C every tick (%d broken)" % bad)


## Acceptance 2b: a closed gate holds its approach. On FM1 a car granted early (still short of the line) and a car
## behind it; a car on FM2. Closing FM1's gate takes back the first car's reservation: both FM1 cars stop short of the
## line holding nothing on M1, while the car on FM2 (its gate open) passes. Opening it lets the first in line go first.
func test_gate_holds_its_approach() -> void:
	var lanes: RefCounted = SpaceTest.new()._sites()
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var g1 := _body(1, "car", ["FM1", "M1", "L"], 12.0, 6.0, lanes)
	var g2 := _body(2, "car", ["FM1", "M1", "L"], 12.0 + 2.0 * float(g1.hl) + 4.0, 6.0, lanes)
	var h := _body(3, "car", ["FM2", "M2", "L"], 20.0, 6.0, lanes)
	var cast := [g1, g2, h]
	t.ok(_enter(sp, cast), "the three are put down")
	var now := 0.0
	var revoked := []
	var order := []
	var held_bad := 0
	var closed_at := -1.0
	while now < 40.0:
		now += DT
		# close FM1's gate the first tick the first car holds its path while still short of the line
		if closed_at < 0.0 and J.held.has(1):
			closed_at = now
			revoked = J.gate("FM1", false)
		if closed_at > 0.0 and now > closed_at + 10.0 and J.gates.has("FM1"):
			J.gate("FM1", true)
		for o: Variant in _tick(J, cast, now):
			order.append([o, snappedf(now, 0.01)])
		if J.gates.has("FM1"):
			for x: Array in sp.on("M1"):
				if not (x[2] is String):
					held_bad += 1
			for a: Dictionary in [g1, g2]:
				if float(a.u) + float(a.gone) + float(a.hl) > float(a.line) + 1e-3:
					held_bad += 1
		if cast.all(func(a: Dictionary) -> bool: return not is_inf(float(a.passed))):
			break
	print("    gate: closed at %.2f s (taken back %s), opened at %.2f s; granted %s; on the path at %s s; passed %s s; %d ticks a held approach body on or holding M1; %s" % [
		closed_at, revoked, closed_at + 10.0, order, cast.map(func(a: Dictionary) -> float: return snappedf(float(a.in_at), 0.01)),
		cast.map(func(a: Dictionary) -> float: return snappedf(float(a.passed), 0.01)), held_bad, J.stats])
	t.ok(closed_at > 0.0 and revoked == [1], "closing the gate takes back the reservation of the first car, still short of the line (%s)" % [revoked])
	t.ok(held_bad == 0, "while the gate is closed no FM1 car is on or holds any of M1 (%d ticks)" % held_bad)
	t.ok(float(h.in_at) < closed_at + 10.0 and not is_inf(float(h.passed)), "the car on FM2 goes through while FM1's gate is closed (on its path at %.2f s)" % float(h.in_at))
	var after := order.filter(func(w: Array) -> bool: return float(w[1]) >= closed_at + 10.0 - 1e-3).map(func(w: Array) -> int: return int(w[0]))
	t.ok(after.size() >= 2 and after[0] == 1 and after[1] == 2, "opening the gate lets the first in line go first, then the one behind (%s)" % [after])
	t.ok(not is_inf(float(g1.passed)) and not is_inf(float(g2.passed)), "both FM1 cars pass after the gate opens (%.2f, %.2f s)" % [float(g1.passed), float(g2.passed)])


## The same-way follow is only for shallow pairs: on the 7.5 degree cut A-C of the made site two owners may hold the two
## ends of the shared stretch at once (by position along it) and not overlapping places; on a 40 degree crossing (same
## way) the stretch stays whole: an owner at its far end refuses a claim at its near end.
func test_follow_only_on_shallow_pairs() -> void:
	var lanes: RefCounted = SpaceTest.new()._sites()
	var sp: RefCounted = Space.new(lanes)
	var ac: Dictionary = (lanes.piece("A").cf as Array).filter(func(c: Dictionary) -> bool: return str(c.q) == "C")[0]
	var fw: Dictionary = sp.follow_of("A", ac)
	var far: Dictionary = sp.claim(1, [["C", float(ac.q1) - 6.0, float(ac.q1)]])
	var near: Dictionary = sp.claim(2, [["A", float(ac.s0), float(ac.s0) + 6.0]])
	var over: Dictionary = sp.claim(2, [["A", float(ac.s1) - 6.0, float(ac.s1)]])
	print("    A-C %.1f to %.1f m: follow %s; far end held, near end %s, far end %s" % [ac.s0, ac.s1, fw, near, over])
	t.ok(not fw.is_empty() and float(fw.m) < 1.0, "the 7.5 degree cut is a shallow pair (margin %.2f m)" % float(fw.get("m", -1.0)))
	t.ok(bool(far.ok) and bool(near.ok) and not bool(over.ok) and str(over.why) == "C", "both ends of its stretch held at once, the same place refused (%s)" % [over])
	t.ok(sp.violations().is_empty(), "invariant C holds by position (%s)" % [sp.violations()])
	var o := SpaceTest.O + Vector3(3000, 0, 0)
	var r := deg_to_rad(40.0)
	var steep: RefCounted = SpaceTest.new()._made([
		["X", "path", SpaceTest._line(o, Vector3(0, 0, 40), Vector3(0, 0, -40)), [], []],
		["Y", "path", SpaceTest._line(o, Vector3(-40.0 * sin(r), 0, 40.0 * cos(r)), Vector3(40.0 * sin(r), 0, -40.0 * cos(r))), [], []]])
	Conf.build(steep, ConfTest._all(steep))
	var sp2: RefCounted = Space.new(steep)
	var xy: Dictionary = (steep.piece("X").get("cf", []) as Array)[0]
	var far2: Dictionary = sp2.claim(1, [["Y", float(xy.q1) - 0.5, float(xy.q1)]])
	var near2: Dictionary = sp2.claim(2, [["X", float(xy.s0), float(xy.s0) + 0.5]])
	print("    X-Y (40 deg) %s %.1f to %.1f m: follow %s; near end %s" % [xy.kind, xy.s0, xy.s1, sp2.follow_of("X", xy), near2])
	t.ok(sp2.follow_of("X", xy).is_empty() and bool(far2.ok) and not bool(near2.ok) and str(near2.why) == "C", "a 40 degree crossing stays whole-stretch (%s)" % [near2])


## (P2-1112, the CP soak's car standing 22.7 s on jn10922054273.3) A reservation runs on through every path of a run
## joined by lanes too short to hold the body with its gap: P1 (10 m), S (4 m), P2 (8 m), E (40 m). A 4.4 m car (half
## 2.2) needs 6.6 m after a path: P1 alone is never granted, P1 and P2 together are, all or nothing (while P2 is held by
## another, the car waits at P1's line holding nothing on P1); with S 10 m long the reservation is P1 alone.
func test_a_run_of_paths_across_a_short_lane_is_one_reservation() -> void:
	var o := SpaceTest.O + Vector3(6000, 0, 0)
	for s_m: float in [4.0, 10.0]:
		var lanes: RefCounted = SpaceTest.new()._made([
			["F", "lane", SpaceTest._line(o, Vector3(0, 0, 40), Vector3.ZERO), ["P1"], []],
			["P1", "path", SpaceTest._line(o, Vector3.ZERO, Vector3(0, 0, -10)), ["S"], ["F"]],
			["S", "lane", SpaceTest._line(o, Vector3(0, 0, -10), Vector3(0, 0, -10.0 - s_m)), ["P2"], ["P1"]],
			["P2", "path", SpaceTest._line(o, Vector3(0, 0, -10.0 - s_m), Vector3(0, 0, -18.0 - s_m)), ["E"], ["S"]],
			["E", "lane", SpaceTest._line(o, Vector3(0, 0, -18.0 - s_m), Vector3(0, 0, -58.0 - s_m)), [], ["P2"]]])
		Conf.build(lanes, ConfTest._all(lanes))
		var sp: RefCounted = Space.new(lanes)
		var J: RefCounted = Junction.new(sp)
		var route := PackedStringArray(["F", "P1", "S", "P2", "E"])
		var line := float(lanes.piece("F").length)
		t.ok(bool(sp.enter(1, route, line - 0.5 - 2.2, 2.2, 0.9).ok), "S %.0f m: the car is put down short of P1's line" % s_m)
		var b: Dictionary = sp.bodies[1]
		t.ok(Junction.short_exit(b, 4.0) and not Junction.short_exit(b, 10.0), "S %.0f m: 4 m is too short for a 4.4 m car and its gap, 10 m is not" % s_m)
		t.ok(J.last_path(b, 1) == (3 if s_m < 6.6 else 1), "S %.0f m: the reservation from P1 runs to route index %d" % [s_m, J.last_path(b, 1)])
		# a body standing on P2 first: a run reservation waits, P1 alone does not
		var on_p2: Dictionary = sp.enter(2, PackedStringArray(["P2", "E"]), 4.0, 2.2, 0.9)
		J.reach(1, line + 10.0, 0.0)
		J.serve()
		var got_p1: bool = sp.on("P1").any(func(x: Array) -> bool: return Space.same(x[2], 1))
		if s_m < 6.6:
			t.ok(bool(on_p2.ok) and not J.held.has(1) and not got_p1, "S %.0f m: with P2 taken the car holds nothing on P1 (held %s)" % [s_m, J.held])
			J.leave(2)
			J.reach(1, line + 10.0, 1.0)
			J.serve()
			t.ok(J.held.has(1) and Array(J.held[1].paths) == ["P1", "P2"], "S %.0f m: P2 free, one reservation of P1 and P2 (%s)" % [s_m, J.held])
		else:
			t.ok(J.held.has(1) and Array(J.held[1].paths) == ["P1"], "S %.0f m: P1 alone is reserved (%s)" % [s_m, J.held])
		t.ok(sp.violations().is_empty(), "S %.0f m: invariants L and C hold (%s)" % [s_m, sp.violations()])


## (P2-1127) A junction path baked as two pieces with no lane between (CP jn249782337.0:0 then .0:1) straight into an
## exit lane whose first 15 m are full (three standing cars, 8 s). The reservation takes both pieces and the exit room
## after the second, all or nothing: no body rolls onto the first piece while the exit is full, a body granted owns the
## exit room after the second piece, and a body never holds a path piece (body or claim) without a reservation naming
## it. On the code before the fix the car was granted the first piece and room on the second, drove on and stood there
## holding nothing once its rear left the first.
func test_split_path_is_reserved_whole() -> void:
	var o := SpaceTest.O + Vector3(4200, 0, 0)
	var lanes: RefCounted = SpaceTest.new()._made([
		["SF", "lane", SpaceTest._line(o, Vector3(0, 0, 40), Vector3.ZERO), ["SP1"], []],
		["SP1", "path", SpaceTest._line(o, Vector3.ZERO, Vector3(0, 0, -12)), ["SP2"], ["SF"]],
		["SP2", "path", SpaceTest._line(o, Vector3(0, 0, -12), Vector3(0, 0, -20)), ["SE"], ["SP1"]],
		["SE", "lane", SpaceTest._line(o, Vector3(0, 0, -20), Vector3(0, 0, -120), 4), [], ["SP2"]]])
	Conf.build(lanes, ConfTest._all(lanes))
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var car := _body(1, "car", ["SF", "SP1", "SP2", "SE"], 8.0, 6.0, lanes)
	var tw := _body(2, "two_wheeler", ["SF", "SP1", "SP2", "SE"], 8.0 + 2.0 * float(car.hl) + 5.0, 6.0, lanes)
	# passed: the rear past the second piece's end
	for a: Dictionary in [car, tw]:
		a.end = float(a.line) + float(lanes.piece("SP1").length) + float(lanes.piece("SP2").length)
	var jam := []
	for n in 3:
		jam.append({"id": 10 + n, "kind": "car", "route": PackedStringArray(["SE"]), "hl": 2.2, "hw": 0.9, "u": 2.5 + 5.0 * n, "v": 0.0,
			"vmax": 0.0, "acc": 2.0, "dec": 5.0, "line": 0.0, "end": 0.0, "gone": 0.0, "passed": INF, "in_at": INF})
	var cast := [car, tw]
	t.ok(_enter(sp, jam) and _enter(sp, cast), "the jam and the two bodies are put down")
	var all := cast + jam
	var now := 0.0
	var early := 0
	var bare := 0
	var first_bare := ""
	var room_bad := 0
	var grants := []
	var bad := 0
	while now < 45.0:
		now += DT
		if now > 8.0:
			for j: Dictionary in jam:
				j.vmax = 8.0
		for g: Variant in _tick(J, all, now):
			var b: Dictionary = sp.bodies[g]
			var a: Dictionary = cast[int(g) - 1]
			var k := (b.route as PackedStringArray).find("SE")
			var need: float = (b.off as PackedFloat32Array)[k] + 2.0 * (float(a.hl) + Space.E_M) + Junction.GAP_M if k >= 0 else INF
			grants.append("%s@%.2f paths %s front %.2f need %.2f" % [a.kind, now, J.held[g].get("paths", [J.held[g].path]), float(b.front), need])
			if float(b.front) < need - 1e-3 and not _lacks_only_clearing(J, g, need):
				room_bad += 1
		if not sp.violations().is_empty():
			bad += 1
		for a: Dictionary in cast:
			if not sp.bodies.has(a.id):
				continue
			for pid: String in ["SP1", "SP2"]:
				for x: Array in sp.on(pid):
					if not Space.same(x[2], a.id):
						continue
					if now <= 8.0:
						early += 1
					var h: Dictionary = J.held.get(a.id, {})
					if h.is_empty() or not (pid == str(h.path) or pid in (h.get("paths", PackedStringArray()) as PackedStringArray)):
						bare += 1
						if first_bare == "":
							first_bare = "t %.2f %s on %s %.2f-%.2f, reservation %s, request %s" % [now, a.kind, pid, x[0], x[1], h, J.reqs.get(a.id, {})]
		if cast.all(func(a: Dictionary) -> bool: return not is_inf(float(a.passed))):
			break
	print("    split path: granted %s; on the path at %s s, passed %s s; %d ticks on a path while the exit was full, %d holding a path piece without a reservation (%s), %d granted short of the exit room, %d with a violation; %s" % [
		grants, cast.map(func(a: Dictionary) -> float: return snappedf(float(a.in_at), 0.01)), cast.map(func(a: Dictionary) -> float: return snappedf(float(a.passed), 0.01)),
		early, bare, first_bare, room_bad, bad, J.stats])
	t.ok(early == 0, "no body holds either path piece while the exit's first 15 m are full (%d ticks)" % early)
	t.ok(bare == 0, "a body never holds a path piece without a reservation naming it (%d ticks: %s)" % [bare, first_bare])
	t.ok(grants.size() == 2 and room_bad == 0, "each grant takes both pieces and the exit room after the second (%s)" % [grants])
	t.ok(bad == 0 and not is_inf(float(car.passed)) and not is_inf(float(tw.passed)), "both pass, invariants L and C every tick (%d broken; passed %.2f, %.2f s)" % [bad, float(car.passed), float(tw.passed)])


## (P2-1135) A made four approach site far from the others: a main road north-south, two lanes each way (northbound
## AN1 x -3.0 and AN2 x -6.6 on the west, Delhi drives on the left; southbound AS1 x 3.0 and AS2 x 6.6), crossing a
## minor road one lane each way (eastbound AE z -2.5, westbound AW z 2.5); straight paths only, 24 m across the box,
## approaches 40 m, exits 40 m. Classes main/minor on the pieces (traffic_jx_order.gd rank_of reads `cls`).
func four_way(main_cls: String, minor_cls: String) -> RefCounted:
	var o := SpaceTest.O + Vector3(7500, 0, 0)
	var list := []
	var cls := {}
	for w: Array in [["N1", -3.0, -1.0], ["N2", -6.6, -1.0], ["S1", 3.0, 1.0], ["S2", 6.6, 1.0]]:
		var id: String = w[0]
		var x: float = w[1]
		var d: float = w[2]
		list.append(["A" + id, "lane", SpaceTest._line(o, Vector3(x, 0, 52.0 * -d), Vector3(x, 0, 12.0 * -d), 4), ["P" + id], []])
		list.append(["P" + id, "path", SpaceTest._line(o, Vector3(x, 0, 12.0 * -d), Vector3(x, 0, 12.0 * d), 4), ["X" + id], ["A" + id]])
		list.append(["X" + id, "lane", SpaceTest._line(o, Vector3(x, 0, 12.0 * d), Vector3(x, 0, 52.0 * d), 4), [], ["P" + id]])
		for p: String in ["A", "P", "X"]:
			cls[p + id] = main_cls
	for w: Array in [["E", -2.5, 1.0], ["W", 2.5, -1.0]]:
		var id: String = w[0]
		var z: float = w[1]
		var d: float = w[2]
		list.append(["A" + id, "lane", SpaceTest._line(o, Vector3(52.0 * -d, 0, z), Vector3(12.0 * -d, 0, z), 4), ["P" + id], []])
		list.append(["P" + id, "path", SpaceTest._line(o, Vector3(12.0 * -d, 0, z), Vector3(12.0 * d, 0, z), 4), ["X" + id], ["A" + id]])
		list.append(["X" + id, "lane", SpaceTest._line(o, Vector3(12.0 * d, 0, z), Vector3(52.0 * d, 0, z), 4), [], ["P" + id]])
		for p: String in ["A", "P", "X"]:
			cls[p + id] = minor_cls
	var lanes: RefCounted = SpaceTest.new()._made(list)
	for id: String in cls:
		lanes.piece(id).cls = cls[id]
	Conf.build(lanes, ConfTest._all(lanes))
	return lanes


const MAIN_AP := ["AN1", "AN2", "AS1", "AS2"]
const MINOR_AP := ["AE", "AW"]
const FOUR_S := 120.0


## One seed of the four approach site for FOUR_S seconds, steady arrivals on all six approach lanes (a main lane every
## 2.6 s, a minor lane every 5 s, each +-20 % by the seed; a body waits at the lane's start while it is full), kinds
## by the seed. `cap`: the junction's cap_s (0 is plain first come first served). `check`: W, L and C every tick.
## {through (bodies past their path), grants, together (main grants while another main approach held a reservation),
## mainGrants, minorWait (the longest a minor request waited, granted or still waiting), mainWait, w, lc, first}.
## out.waitMax is the longest any request waited (granted or still waiting), out.dwellMax the longest a body stood on
## its approach from its arrival to its grant (or to the end, still there).
func _four(lanes: RefCounted, seed: int, cap: float, check: bool) -> Dictionary:
	var SL: GDScript = load("res://tests/test_traffic_safe_line.gd")
	var rng := RandomNumberGenerator.new()
	rng.seed = seed
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	J.set("cap_s", cap)
	var kinds := ["car", "auto", "two_wheeler", "bus", "car", "two_wheeler"]
	var due := {}
	for apr: String in MAIN_AP + MINOR_AP:
		due[apr] = rng.randf_range(0.0, 2.0)
	var cast := []
	var next_id := 1
	var asked := {}
	var out := {"through": 0, "grants": 0, "together": 0, "mainGrants": 0, "minorWait": 0.0, "mainWait": 0.0, "w": 0, "lc": 0, "first": "", "arrived": 0,
		"waitMax": 0.0, "dwellMax": 0.0}
	var born := {}
	var now := 0.0
	while now < FOUR_S:
		now += DT
		for apr: String in due:
			if now < float(due[apr]):
				continue
			var id := str(apr).substr(1)
			var kind: String = kinds[rng.randi() % kinds.size()]
			var size := SpaceTest._size(kind, next_id)
			var k: Dictionary = Bodies.kind(kind)
			var route := PackedStringArray(["A" + id, "P" + id, "X" + id])
			var a := {"id": next_id, "kind": kind, "route": route, "hl": size[0], "hw": size[1], "u": float(size[0]) + 0.5,
				"v": minf(float(k.get("speed", 10.0)), 8.0), "vmax": float(k.get("speed", 10.0)), "acc": float(k.get("accel", 2.0)),
				"dec": float(k.get("brake", 5.0)), "line": float(lanes.piece("A" + id).length),
				"end": float(lanes.piece("A" + id).length) + float(lanes.piece("P" + id).length), "gone": 0.0, "passed": INF, "in_at": INF}
			if bool(sp.enter(a.id, a.route, a.u, a.hl, a.hw).ok):
				cast.append(a)
				born[next_id] = now
				next_id += 1
				out.arrived = int(out.arrived) + 1
				var h := 2.6 if apr in MAIN_AP else 5.0
				due[apr] = now + h * rng.randf_range(0.8, 1.2)
		for o: Variant in J.reqs:
			asked[o] = float(J.reqs[o].t)
		for g: Variant in _tick(J, cast, now):
			out.grants = int(out.grants) + 1
			var apr := str(J.held[g].approach) if J.held.has(g) else ""
			var w := now - float(asked.get(g, now))
			out.waitMax = maxf(float(out.waitMax), w)
			out.dwellMax = maxf(float(out.dwellMax), now - float(born.get(g, now)))
			born.erase(g)
			if apr in MAIN_AP:
				out.mainGrants = int(out.mainGrants) + 1
				out.mainWait = maxf(float(out.mainWait), w)
				for h: Variant in J.held:
					if not Space.same(h, g) and str(J.held[h].approach) in MAIN_AP and str(J.held[h].approach) != apr:
						out.together = int(out.together) + 1
						break
			else:
				out.minorWait = maxf(float(out.minorWait), w)
			asked.erase(g)
		if check:
			var br: Array = SL.w_breaks(J)
			var v: Array = sp.violations()
			if not br.is_empty() or not v.is_empty():
				out.w = int(out.w) + (1 if not br.is_empty() else 0)
				out.lc = int(out.lc) + (1 if not v.is_empty() else 0)
				if str(out.first) == "":
					out.first = "t %.2f %s %s" % [now, br.slice(0, 1), v.slice(0, 1)]
		for a: Dictionary in cast:
			if not is_inf(float(a.passed)) and not a.has("n"):
				a["n"] = true
				out.through = int(out.through) + 1
		cast = cast.filter(func(a: Dictionary) -> bool: return sp.bodies.has(a.id) or not a.has("n"))
	for o: Variant in born:
		out.dwellMax = maxf(float(out.dwellMax), now - float(born[o]))
	for o: Variant in J.reqs:
		out.waitMax = maxf(float(out.waitMax), now - float(J.reqs[o].t))
		if str(J.reqs[o].approach) in MINOR_AP:
			out.minorWait = maxf(float(out.minorWait), now - float(J.reqs[o].t))
	return out


## (P2-1135) The pure parts of the order (traffic_jx_order.gd): ranks by class only (one class ranks equal, so it stays
## in plain time order), a `_link` and an override, a request's place before and after the cap, cap 0 as plain time
## order, the sort, ring.json's cap.
func test_rank_order_pure() -> void:
	var Order: GDScript = load("res://ai/traffic_jx_order.gd")
	var Live: GDScript = load("res://ai/traffic_live.gd")
	var lanes: RefCounted = four_way("primary", "tertiary")
	var J: RefCounted = Junction.new(Space.new(lanes))
	var rk := [Order.rank_of(J, "AN1"), Order.rank_of(J, "AN2"), Order.rank_of(J, "AS1"), Order.rank_of(J, "AE"), Order.rank_of(J, "")]
	t.ok(rk == [60, 60, 60, 40, 0], "rank: class times ten only, the main road's lanes equal whatever their lanes beside (%s)" % [rk])
	lanes.piece("AW").cls = "primary_link"
	J.forget()
	t.ok(Order.rank_of(J, "AW") == 55, "a primary_link ranks five under a primary (%d)" % Order.rank_of(J, "AW"))
	J.rank_by = {"tertiary": 9}
	J.forget()
	t.ok(Order.rank_of(J, "AE") == 90, "ring.json rank overrides the class table (%d)" % Order.rank_of(J, "AE"))
	J.rank_by = {}
	J.forget()
	J.now = 20.0
	J._top["c"] = 60
	var places := [Order.eff_of(J, "c", "AE", 10.0), Order.eff_of(J, "c", "AE", 8.0), Order.eff_of(J, "c", "AN1", 19.0)]
	t.ok(places == [40, 60, 60], "a minor request keeps its rank for 12 s waited, then ranks top; a main one its own (%s)" % [places])
	J.cap_s = 0.0
	t.ok(Order.eff_of(J, "c", "AE", 20.0) == 60, "cap 0: every request ranks top, plain time order")
	J.cap_s = 12.0
	J.reqs = {1: {"t": 5.0}, 2: {"t": 9.0}, 3: {"t": 9.0}, 4: {"t": 1.0}}
	J._eff = {1: 41, 2: 62, 3: 62, 4: 41}
	var order := [4, 3, 1, 2]
	order.sort_custom(Order.before.bind(J))
	t.ok(order == [2, 3, 4, 1], "the sort: rank, then the earlier ask, then the lower id (%s)" % [order])
	var c: Dictionary = (Live.cfg() as Dictionary).duplicate(true)
	t.ok(float(c.get("junction", {}).get("cap_s", -1.0)) == 12.0, "ring.json junction cap_s is 12 s")
	c.junction = {"cap_s": -1.0}
	var bad: Array = Live.problems(c, Bodies.kinds())
	t.ok(bad.has("junction.cap_s is not a number 0 or more"), "a negative cap is a ring.json problem (%s)" % [bad])


## Acceptance 1 (P2-1135): on the four approach site (main primary, two lanes each way; minor tertiary) seeds 0 to 5,
## the rule (cap 12 s) against plain first come first served (cap 0, the order before the rule): main road requests
## that do not cross are granted together, no minor request waits longer than the cap plus 8 s, bodies through per
## minute at least 1.3 times first come first served, and W, L and C hold every tick under the rule.
func test_rank_runs_the_main_road_in_platoons() -> void:
	var lanes: RefCounted = four_way("primary", "tertiary")
	var cap := float((load("res://ai/traffic_junction.gd") as GDScript).get_script_constant_map().get("CAP_S", 12.0))
	var ranks := {}
	var J0: RefCounted = Junction.new(Space.new(lanes))
	if ResourceLoader.exists("res://ai/traffic_jx_order.gd"):
		var Order: GDScript = load("res://ai/traffic_jx_order.gd")
		for apr: String in MAIN_AP + MINOR_AP:
			ranks[apr] = Order.rank_of(J0, apr)
	print("    four way: ranks %s (cap %.0f s; load %s)" % [ranks, cap, ConfTest._load()])
	var ok_ratio := 0
	var ok_wait := 0
	var ok_together := 0
	var ok_inv := 0
	var t0 := Time.get_ticks_msec()
	var ms := [0, 0]
	for seed in 6:
		var m0 := Time.get_ticks_msec()
		var f := _four(lanes, seed, 0.0, false)
		var m1 := Time.get_ticks_msec()
		var r := _four(lanes, seed, cap, true)
		ms = [int(ms[0]) + m1 - m0, int(ms[1]) + Time.get_ticks_msec() - m1]
		var per_f := float(f.through) / (FOUR_S / 60.0)
		var per_r := float(r.through) / (FOUR_S / 60.0)
		var share := float(r.together) / maxf(1.0, float(r.mainGrants))
		print("    seed %d: first come first served %.1f a minute (arrived %d, main grants %d, together %d, longest minor wait %.1f s, main %.1f s); by rank %.1f a minute (x%.2f; arrived %d, main grants %d, together %d = %.0f %%, longest minor wait %.1f s, main %.1f s); W broken %d ticks, L or C %d (%s)" % [
			seed, per_f, int(f.arrived), int(f.mainGrants), int(f.together), float(f.minorWait), float(f.mainWait), per_r, per_r / maxf(0.1, per_f), int(r.arrived),
			int(r.mainGrants), int(r.together), 100.0 * share, float(r.minorWait), float(r.mainWait), int(r.w), int(r.lc), r.first])
		ok_ratio += 1 if per_r >= 1.3 * per_f else 0
		ok_wait += 1 if float(r.minorWait) <= cap + 8.0 else 0
		ok_together += 1 if share >= 0.5 and int(r.together) > int(f.together) else 0
		ok_inv += 1 if int(r.w) == 0 and int(r.lc) == 0 else 0
	print("    six seeds in %.1f s (first come first served %.1f s, by rank with the checks %.1f s)" % [(Time.get_ticks_msec() - t0) / 1000.0, ms[0] / 1000.0, ms[1] / 1000.0])
	t.ok(ok_together == 6, "main road requests that do not cross are granted together: half or more of the main grants while another main approach holds one, more than first come first served (%d of 6 seeds)" % ok_together)
	t.ok(ok_wait == 6, "no minor road request waits longer than the cap plus 8 s, %.0f s (%d of 6 seeds)" % [cap + 8.0, ok_wait])
	t.ok(ok_ratio == 6, "bodies through per minute at least 1.3 times first come first served (%d of 6 seeds)" % ok_ratio)
	t.ok(ok_inv == 6, "invariants W, L and C hold every tick by rank (%d of 6 seeds)" % ok_inv)


# ---- (P2-1138) the frame cluster f:jf4962/63 ------------------------------------------------------------------------

## The cluster as read from the city tiles (its 12 paths, the stubs between, the approaches' last 60 m, the exits).
const FRAME_FIX := "res://tests/fixtures/frame_jf4962_cluster.json"
## Its movements at the frame (traffic_ring_frame_space): the two runs over the stub lanes and three single paths into
## f:s1887 from the Ring Road lanes P2-1135 measured, each from its approach to past its exit.
const FRAME_MOVES := {
	"run f:jf4962.0": ["f:s2067.2:3", "f:jf4962.0:0", "f:s1578.4:0", "f:s1579.4:0", "f:jf4963.0:0", "f:s1887.4:0", "f:s1887.4:1", "f:s1887.4:x"],
	"run f:jf4962.1": ["f:s2067.1:3", "f:jf4962.1:0", "f:s1578.3:0", "f:s1579.3:0", "f:jf4963.1:0", "f:s1887.3:0", "f:s1887.3:1", "f:s1887.3:x"],
	"f:jf4963.4": ["f:s1842.4:0", "f:jf4963.4:0", "f:s1887.4:0", "f:s1887.4:1", "f:s1887.4:x"],
	"f:jf4963.5": ["f:s1842.3:0", "f:jf4963.5:0", "f:s1887.3:0", "f:s1887.3:1", "f:s1887.3:x"],
	"f:jf4963.7": ["f:s1842.1:0", "f:jf4963.7:0", "f:s1887.1:0", "f:s1887.1:1", "f:s1887.1:x"],
}
## The cluster's grants a minute in play today (P2-1136: 20 in 107 s at traffic_ring_frame_space).
const FRAME_RATE := 11.2
## Seconds a saturated seed runs.
const FRAME_SAT_S := 60.0
## Two bodies keep this much room beside each other (traffic_follow.gd OPP_PASS_M), metres.
const BESIDE_M := 0.3


## The frame cluster on a made graph far from every tile, its conflict table built.
func frame_site() -> RefCounted:
	var doc: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(FRAME_FIX))
	var o := SpaceTest.O + Vector3(9500, 0, 0)
	var back := {}
	for p: Dictionary in doc.pieces:
		for n: String in p.next:
			back[n] = (back.get(n, []) as Array) + [p.id]
	var list := []
	for p: Dictionary in doc.pieces:
		var pts := []
		for q: Array in p.pts:
			pts.append(o + Vector3(float(q[0]), float(q[1]), float(q[2])))
		list.append([p.id, p.kind, pts, p.next, back.get(p.id, []), float(p.width)])
	var lanes: RefCounted = SpaceTest.new()._made(list)
	Conf.build(lanes, ConfTest._all(lanes))
	return lanes


## The plan line of route `route` from its first path's start to the end of a reservation from there (the exit room
## after its last path, Junction._end_u), and the largest overhang a body of half length hl has on it.
static func _band(J: RefCounted, route: Array, hl: float) -> Array:
	var off := PackedFloat32Array([0.0])
	for pid: String in route:
		off.append(off[off.size() - 1] + float(J.lanes.piece(pid).length))
	var b := {"route": PackedStringArray(route), "off": off, "hl": hl, "hw": Conf.BODY_HW}
	var k := 1
	var j: int = J.last_path(b, k)
	var a: float = (b.off as PackedFloat32Array)[k]
	var z: float = J._end_u(b, j)
	var line := PackedVector2Array()
	var cov := 0.0
	for r: Array in J.sp.route_spans(b, a, z):
		var P: Dictionary = J.lanes.piece(str(r[0]))
		line.append_array(Follow._sub(P, float(r[1]), float(r[2])))
		cov = maxf(cov, Follow.cov_of(P, hl))
	return [line, cov]


## True when two bodies (half widths hwa, hwb) on bands A and B ([line, overhang]) come within their half widths, their
## overhangs and BESIDE_M of each other anywhere: the two movements share space.
static func _share(A: Array, hwa: float, B: Array, hwb: float) -> bool:
	var a: PackedVector2Array = A[0]
	var b: PackedVector2Array = B[0]
	var need := hwa + hwb + float(A[1]) + float(B[1]) + BESIDE_M
	for i in a.size() - 1:
		for j in b.size() - 1:
			var cp := Geometry2D.get_closest_points_between_segments(a[i], a[i + 1], b[j], b[j + 1])
			if cp[0].distance_to(cp[1]) < need:
				return true
	return false


## Body 1 on route ra asks alone and is served, then body 2 on route rb asks: {put, first, second (granted while the
## first holds its reservation), follow, why (what refuses the second), lc}.
func _frame_pair(lanes: RefCounted, ra: Array, rb: Array, ka: String, kb: String) -> Dictionary:
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var routes := [ra, rb]
	var kinds := [ka, kb]
	for i in 2:
		var size := SpaceTest._size(kinds[i], i + 1)
		var line := float(lanes.piece(str(routes[i][0])).length)
		if not bool(sp.enter(i + 1, PackedStringArray(routes[i]), line - 20.0 - float(size[0]), float(size[0]), float(size[1])).ok):
			return {"put": false}
	J.reach(1, 1e9, 0.0)
	J.serve(0.0)
	J.reach(2, 1e9, 1.0)
	J.serve(1.0)
	var q: Dictionary = J.reqs.get(2, {})
	return {"put": true, "first": J.held.has(1), "second": J.held.has(2), "follow": bool((J.held.get(2, {}) as Dictionary).get("follow", false)),
		"why": "" if q.is_empty() else "%s by %s" % [q.why, q.by], "lc": sp.violations().size()}


## One seed of the cluster saturated: every approach of FRAME_MOVES full for `secs` (a body put down at its start
## whenever there is room, kinds by the seed), the driver of this file. {grants, through, together (grants made while
## another movement held a reservation), waitMax, w and lc (ticks checked with a break, every third), loop, first, per
## (grants per movement), stand (bodies standing at the end and what holds them)}.
func _frame_sat(lanes: RefCounted, seed: int, secs: float) -> Dictionary:
	var SL: GDScript = load("res://tests/test_traffic_safe_line.gd")
	var rng := RandomNumberGenerator.new()
	rng.seed = seed
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var kinds := ["car", "auto", "two_wheeler", "car_any", "bus", "car", "two_wheeler"]
	var due := {}
	for m: String in FRAME_MOVES:
		due[m] = rng.randf_range(0.0, 1.0)
	var cast := []
	var move_of := {}
	var asked := {}
	var next_id := 1
	var out := {"grants": 0, "through": 0, "together": 0, "waitMax": 0.0, "w": 0, "lc": 0, "loop": "", "first": "", "per": {}}
	var now := 0.0
	while now < secs:
		now += DT
		for m: String in FRAME_MOVES:
			if now < float(due[m]):
				continue
			var kind: String = kinds[rng.randi() % kinds.size()]
			var size := SpaceTest._size(kind, next_id)
			var k: Dictionary = Bodies.kind(kind)
			var route := PackedStringArray(FRAME_MOVES[m])
			var line := float(lanes.piece(route[0]).length)
			var a := {"id": next_id, "kind": kind, "route": route, "hl": size[0], "hw": size[1], "u": float(size[0]) + 0.5,
				"v": minf(float(k.get("speed", 10.0)), 6.0), "vmax": float(k.get("speed", 10.0)), "acc": float(k.get("accel", 2.0)),
				"dec": float(k.get("brake", 5.0)), "line": line, "end": line + float(lanes.piece(route[1]).length), "gone": 0.0, "passed": INF, "in_at": INF}
			if bool(sp.enter(a.id, a.route, a.u, a.hl, a.hw).ok):
				cast.append(a)
				move_of[next_id] = m
				next_id += 1
				due[m] = now + 1.0
		for o: Variant in J.reqs:
			if not asked.has(o):
				asked[o] = float(J.reqs[o].t)
		for g: Variant in _tick(J, cast, now):
			out.grants = int(out.grants) + 1
			out.per[move_of[g]] = int((out.per as Dictionary).get(move_of[g], 0)) + 1
			out.waitMax = maxf(float(out.waitMax), now - float(asked.get(g, now)))
			asked.erase(g)
			for h: Variant in J.held:
				if not Space.same(h, g) and str(move_of.get(h, "")) != str(move_of[g]):
					out.together = int(out.together) + 1
					break
		# W, L and C every third tick (a break stands until a body moves, 5 cm at most in that time)
		var br: Array = SL.w_breaks(J) if int(round(now / DT)) % 3 == 0 else []
		var v: Array = sp.violations() if int(round(now / DT)) % 3 == 0 else []
		if not br.is_empty() or not v.is_empty():
			out.w = int(out.w) + (1 if not br.is_empty() else 0)
			out.lc = int(out.lc) + (1 if not v.is_empty() else 0)
			if str(out.first) == "":
				out.first = "t %.2f %s %s" % [now, br.slice(0, 1), v.slice(0, 1)]
		if str(out.loop) == "" and int(now / DT) % 30 == 0:
			out.loop = _loop(J, cast)
		for a: Dictionary in cast:
			if not is_inf(float(a.passed)) and not a.has("n"):
				a["n"] = true
				out.through = int(out.through) + 1
		cast = cast.filter(func(a: Dictionary) -> bool: return sp.bodies.has(a.id))
	for o: Variant in J.reqs:
		out.waitMax = maxf(float(out.waitMax), now - float(J.reqs[o].t))
	var stand := []
	for a: Dictionary in cast:
		if sp.bodies.has(a.id) and float(a.v) < 0.05 and stand.size() < 8:
			var w: Dictionary = J.waits(a.id)
			var rm: Dictionary = sp.room(a.id)
			stand.append("%d %s %s u %.1f %s" % [a.id, a.kind, move_of[a.id], float(sp.bodies[a.id].u), ("req %s/%s" % [w.why, w.by]) if not w.is_empty() else ("room %s %s %s" % [rm.get("why", ""), rm.get("by"), rm.get("piece", "")])])
	out["stand"] = stand
	return out


## (P2-1138) Acceptance 1: the frame cluster f:jf4962/63 on a made site of its real lines. Every pair of its movements
## is asked in both orders with two cars (the first granted alone, then the second): a pair whose bands keep two bodies'
## widths, overhangs and the pass room apart shares no space and must be granted together. Printed: the table (and with
## a bus), the capacity ceiling (grants a minute with every approach saturated, two seeds of FRAME_SAT_S) beside today's rate
## at the frame (11.2 a minute), and W, L and C every third tick of the saturated runs.
func test_frame_cluster_runs_what_shares_no_space() -> void:
	var lanes := frame_site()
	var J: RefCounted = Junction.new(Space.new(lanes))
	t.ok(J.cluster("f:jf4962.0:0") == J.cluster("f:jf4963.7:0"), "the made site's twelve paths are one cluster, as at the frame")
	var names: Array = FRAME_MOVES.keys()
	var car := SpaceTest._size("car", 1)
	var bus := SpaceTest._size("bus", 2)
	var bands := {}
	for m: String in names:
		bands[m] = {"car": _band(J, FRAME_MOVES[m], float(car[0])), "bus": _band(J, FRAME_MOVES[m], float(bus[0]))}
	var free := 0
	var free_together := 0
	var missed: Array = []
	print("    frame cluster pairs (two cars; load %s):" % ConfTest._load())
	for i in names.size():
		for j in range(i + 1, names.size()):
			var a: String = names[i]
			var b: String = names[j]
			var share := _share(bands[a].car, float(car[1]), bands[b].car, float(car[1]))
			var ab := _frame_pair(lanes, FRAME_MOVES[a], FRAME_MOVES[b], "car", "car")
			var ba := _frame_pair(lanes, FRAME_MOVES[b], FRAME_MOVES[a], "car", "car")
			var both := bool(ab.get("second", false)) and bool(ba.get("second", false))
			var bus_ab := _frame_pair(lanes, FRAME_MOVES[a], FRAME_MOVES[b], "bus", "car")
			var bus_share := _share(bands[a].bus, float(bus[1]), bands[b].car, float(car[1]))
			print("      %-15s + %-15s shares space %-5s | together %-5s (%s then %s: %s%s; reverse: %s%s) | a bus first: shares %s, together %s %s" % [a, b, share, both,
				a, b, ab.get("second", false), "" if bool(ab.get("second", false)) else " " + str(ab.get("why", "")), ba.get("second", false),
				"" if bool(ba.get("second", false)) else " " + str(ba.get("why", "")), bus_share, bus_ab.get("second", false), "" if bool(bus_ab.get("second", false)) else str(bus_ab.get("why", ""))])
			if not share:
				free += 1
				if both:
					free_together += 1
				else:
					missed.append("%s + %s" % [a, b])
	t.ok(free > 0, "the cluster has movement pairs that share no space (%d)" % free)
	t.ok(free_together == free, "every pair that shares no space is granted together in both orders (%d of %d; never together: %s)" % [free_together, free, missed])
	var t0 := Time.get_ticks_msec()
	var ok_rate := 0
	var ok_inv := 0
	for seed in 2:
		var r := _frame_sat(lanes, seed, FRAME_SAT_S)
		var per_min := float(r.grants) / (FRAME_SAT_S / 60.0)
		print("    saturated seed %d: capacity ceiling %.1f grants a minute (today at the frame %.1f; x%.2f), through %.1f a minute, %d of %d grants made while another movement held one, longest wait %.1f s, per movement %s; W broken %d ticks, L or C %d (%s), loop %s" % [
			seed, per_min, FRAME_RATE, per_min / FRAME_RATE, float(r.through) / (FRAME_SAT_S / 60.0), int(r.together), int(r.grants), float(r.waitMax), r.per, int(r.w), int(r.lc), r.first, r.loop])
		print("      standing at the end: %s" % [r.stand])
		ok_rate += 1 if per_min >= 1.3 * FRAME_RATE else 0
		ok_inv += 1 if int(r.w) == 0 and int(r.lc) == 0 and str(r.loop) == "" else 0
	print("    two saturated seeds in %.1f s (load %s)" % [(Time.get_ticks_msec() - t0) / 1000.0, ConfTest._load()])
	t.ok(ok_rate == 2, "the capacity ceiling is at least 1.3 times today's rate, %.1f a minute (%d of 2 seeds)" % [1.3 * FRAME_RATE, ok_rate])
	t.ok(ok_inv == 2, "W, L and C hold and no loop of waits forms, saturated (%d of 2 seeds)" % ok_inv)
