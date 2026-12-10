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
