## (P2-1109) The wait-for graph of the traffic (game/ai/traffic_waits.gd, TRAFFIC_FOUNDATION.md 3.8) on made graphs far
## from every tile, driven by the small kinematic driver of test_traffic_junction.gd (asks, junction serve, moves inside
## what it owns, releases). A made block: four sides one way round it, a junction path at each corner into the next
## side and a straight path off the block to an exit lane. Acceptance 1: the block in gridlock (every side full to its
## start, the last body drives up to its line and closes the loop): the loop is found in the step it forms (the same
## tick an independent check of the waits first sees it) and broken within 5 s, by another way on when the exit off the
## block is free, by taking its last arrival out when every exit is full and it is out of sight; in sight it stands and
## counts one dead lock. Invariants L and C hold every tick. Acceptance 2: a queue behind a parked car on a one lane
## road is classed queued behind foreign (0 dead locks, taken out only out of sight after 20 s); a body made to stop
## with no blocker counts noBlocker with its id; the graph's cost for 56 bodies printed with the load. Pure.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Junction := preload("res://ai/traffic_junction.gd")
const Waits := preload("res://ai/traffic_waits.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")
const JTest := preload("res://tests/test_traffic_junction.gd")

var t
var tree: SceneTree

const DT := 1.0 / 60.0
## Far from every tile and the other made sites (test_traffic_shift.gd is at -18000).
const O := Vector3(-15000.0, 0.0, 21000.0)
## Room between two standing bodies' spans: under the 1.6 m gap a body asks for, so nobody creeps.
const PACK_M := 0.8
## The sides of the block in driving order; a side's corner path leads into the next one.
const SIDES := ["S", "E", "N", "W"]


## The made block: sides S (east), E (north), N (west), W (south), lx and lz long, corner paths 14 m across, at each
## corner a straight path X<side>p off the block (20 m) and its exit lane X<side> (50 m, 3.0 m wide). With `park` a
## car stands at the start of every exit lane: every way on is full.
func _block(o: Vector3, lx: float, lz: float) -> RefCounted:
	var c := {"S": [Vector3(10, 0, 0), Vector3(10 + lx, 0, 0)], "E": [Vector3(20 + lx, 0, -10), Vector3(20 + lx, 0, -10 - lz)],
		"N": [Vector3(10 + lx, 0, -20 - lz), Vector3(10, 0, -20 - lz)], "W": [Vector3(0, 0, -10 - lz), Vector3(0, 0, -10)]}
	var list := []
	for i in 4:
		var s: String = SIDES[i]
		var nx: String = SIDES[(i + 1) % 4]
		var pv: String = SIDES[(i + 3) % 4]
		var a: Vector3 = c[s][0]
		var b: Vector3 = c[s][1]
		var d := (b - a).normalized()
		list.append([s, "lane", SpaceTest._line(o, a, b, 4), ["C" + s, "X%sp" % s], ["C" + pv]])
		list.append(["C" + s, "path", SpaceTest._line(o, b, c[nx][0]), [nx], [s]])
		list.append(["X%sp" % s, "path", SpaceTest._line(o, b, b + d * 20.0), ["X" + s], [s]])
		list.append(["X" + s, "lane", SpaceTest._line(o, b + d * 20.0, b + d * 70.0), [], ["X%sp" % s], 3.0])
	var lanes: RefCounted = SpaceTest.new()._made(list)
	Conf.build(lanes, ConfTest._all(lanes))
	return lanes


## A car of the cast (one drawn size for all, so the sides pack evenly), standing with its middle at u on its route.
func _car(id: int, route: Array, u: float, vmax := -1.0) -> Dictionary:
	var size := SpaceTest._size("car", 7)
	var k: Dictionary = Bodies.kind("car")
	return {"id": id, "kind": "car", "route": PackedStringArray(route), "hl": size[0], "hw": size[1], "u": u, "v": 0.0,
		"vmax": float(k.get("speed", 10.0)) if vmax < 0.0 else vmax, "acc": float(k.get("accel", 2.0)), "dec": float(k.get("brake", 5.0)),
		"line": 0.0, "end": 0.0, "gone": 0.0, "passed": INF, "in_at": INF}


## The route of a body on side i: its side, the corner, the next side, its corner and the side after (so a body that
## goes round stands at the next line, not at its route's end).
static func _round(i: int) -> Array:
	var out := []
	for n in 3:
		var s: String = SIDES[(i + n) % 4]
		out.append(s)
		if n < 2:
			out.append("C" + s)
	return out


## Fills side i from its line back: n cars at rest, the first with its front span 0.05 m short of the line.
func _fill(cast: Array, lanes: RefCounted, i: int, n: int, first_id: int, vmax := -1.0) -> void:
	var line := float(lanes.piece(SIDES[i]).length)
	var c := _car(first_id, _round(i), 0.0, vmax)
	var span := 2.0 * (float(c.hl) + Space.E_M)
	for m in n:
		var a := _car(first_id + m, _round(i), line - 0.05 - 0.5 * span - m * (span + PACK_M), vmax)
		cast.append(a)


## An independent look at the waits (test_traffic_junction.gd _loop): each body that did not move names its request's
## blocker, else the first span in its way; true when the chains hold a cycle.
func _naive_loop(J: RefCounted, cast: Array) -> bool:
	var nxt := {}
	for a: Dictionary in cast:
		if J.sp.bodies.has(a.id) and float(a.v) <= 1e-4:
			var w: Dictionary = J.waits(a.id)
			nxt[a.id] = w.by if not w.is_empty() else J.sp.room(a.id).get("by")
	for s: Variant in nxt:
		var seen := {s: true}
		var x: Variant = nxt[s]
		while x != null and nxt.has(x):
			if seen.has(x):
				return true
			seen[x] = true
			x = nxt[x]
	return false


## One run of the gridlock: {first_naive, first_loop, max_age, bad, first_bad, counts, taken_at, rerouted_at, standing}.
func _gridlock(park: bool, in_sight: bool, secs: float) -> Dictionary:
	var c0 := _car(0, ["S"], 0.0)
	var span := 2.0 * (float(c0.hl) + Space.E_M)
	var lx := 6.0 * span + 5.0 * PACK_M + 0.25
	var lz := span + 3.5
	var lanes := _block(O, lx, lz)
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var W: RefCounted = Waits.new(sp, J)
	if park:
		for s: String in SIDES:
			var P: Dictionary = lanes.piece("X" + s)
			var d: Vector3 = Space.project(P, P.pts[0]).dir
			sp.foreign("park" + s, (P.pts[0] as Vector3) + d * 3.0, d, 2.2, 0.9)
	var cast := []
	_fill(cast, lanes, 0, 6, 1)
	_fill(cast, lanes, 1, 1, 11)
	_fill(cast, lanes, 2, 6, 21)
	# the last one: at rest at the start of W, it drives up to its line and closes the loop
	cast.append(_car(31, _round(3), 0.2 + 0.5 * span))
	var ok := true
	for a: Dictionary in cast:
		ok = ok and bool(sp.enter(a.id, a.route, a.u, a.hl, a.hw).ok)
	t.ok(ok, "the block in gridlock is put down (%d cars, sides %.1f and %.1f m)" % [cast.size(), lx, lz])
	var drv: RefCounted = JTest.new()
	var out := {"first_naive": INF, "first_loop": INF, "max_age": 0.0, "bad": 0, "first_bad": "", "taken_at": [], "rerouted_at": [], "formed": []}
	var sight := {}
	if in_sight:
		for a: Dictionary in cast:
			sight[a.id] = true
	var now := 0.0
	var seen_loops := 0
	while now < secs:
		now += DT
		drv._tick(J, cast, now)
		var v: Array = sp.violations()
		if not v.is_empty():
			out.bad += 1
			if out.first_bad == "":
				out.first_bad = "t %.2f %s" % [now, v[0]]
		if is_inf(float(out.first_naive)) and _naive_loop(J, cast):
			out.first_naive = now
		var stopped := []
		for a: Dictionary in cast:
			if sp.bodies.has(a.id) and float(a.v) <= 1e-4:
				stopped.append(a.id)
		var r: Dictionary = W.step(now, stopped, sight)
		if int(W.counts.loops) > seen_loops:
			seen_loops = int(W.counts.loops)
			(out.formed as Array).append(snappedf(now, 0.01))
			if is_inf(float(out.first_loop)):
				out.first_loop = now
		for o: Variant in r.taken:
			(out.taken_at as Array).append(snappedf(now, 0.01))
		for o: Variant in r.rerouted:
			(out.rerouted_at as Array).append(snappedf(now, 0.01))
		for L: Dictionary in W.loops.values():
			out.max_age = maxf(float(out.max_age), now - float(L.since))
	out["counts"] = W.counts
	out["standing"] = W.loops.size()
	out["gone"] = cast.filter(func(a: Dictionary) -> bool: return not sp.bodies.has(a.id)).size()
	return out


## Acceptance 1: four junctions round a made block, every side full: the loop is found in the step it forms and broken
## within 5 s (another way on when the way off the block is free; the last arrival taken out when every exit is full and
## it is out of sight); in sight it stands and counts one dead lock. Invariants L and C hold every tick.
func test_gridlock_loop_found_and_broken() -> void:
	for w: Array in [["the way off the block free", false, false], ["every exit full, out of sight", true, false], ["every exit full, in sight", true, true]]:
		var name: String = w[0]
		var r := _gridlock(bool(w[1]), bool(w[2]), 20.0)
		var c: Dictionary = r.counts
		print("    %s: loop seen by the plain check at %.2f s, by the graph at %.2f s; loops formed at %s, rerouted at %s, taken out at %s; standing %d, oldest %.2f s; gone %d; counts %s" % [
			name, float(r.first_naive), float(r.first_loop), r.formed, r.rerouted_at, r.taken_at, int(r.standing), float(r.max_age), int(r.gone),
			{"loops": c.loops, "broken": c.broken, "rerouted": c.rerouted, "takenOut": c.takenOut, "deadLocks": c.deadLocks, "noBlocker": c.noBlocker, "list": c.noBlockerList}])
		t.ok(not is_inf(float(r.first_loop)) and is_equal_approx(float(r.first_loop), float(r.first_naive)), "%s: the loop is found in the step it forms (%.2f s, the plain check %.2f s)" % [name, float(r.first_loop), float(r.first_naive)])
		t.ok(int(r.bad) == 0, "%s: invariants L and C hold every tick (%d ticks broken: %s)" % [name, int(r.bad), r.first_bad])
		if not bool(w[2]):
			t.ok(int(c.broken) >= 1 and float(r.max_age) < Waits.LOOP_S, "%s: every loop is broken within 5 s (%d formed, %d broken, oldest %.2f s)" % [name, int(c.loops), int(c.broken), float(r.max_age)])
			t.ok(int(c.deadLocks) == 0, "%s: no dead lock (%d)" % [name, int(c.deadLocks)])
			if not bool(w[1]):
				var first_re: float = (r.rerouted_at as Array)[0] if not (r.rerouted_at as Array).is_empty() else INF
				t.ok(int(c.rerouted) >= 1 and is_equal_approx(first_re, snappedf(float(r.first_loop), 0.01)) and int(c.takenOut) == 0, "%s: the last arrival takes the way off the block in the step the loop forms (%s), nobody taken out" % [name, r.rerouted_at])
			else:
				var first_out: float = (r.taken_at as Array)[0] if not (r.taken_at as Array).is_empty() else INF
				t.ok(int(c.rerouted) == 0 and first_out - float(r.first_loop) <= Waits.LOOP_S + DT + 1e-4, "%s: no way on; the last arrival is taken out %.2f s after the loop formed" % [name, first_out - float(r.first_loop)])
		else:
			t.ok(int(c.deadLocks) == 1 and int(c.takenOut) == 0 and int(r.standing) == 1, "%s: the loop stands and counts one dead lock (%d), nobody taken out (%d)" % [name, int(c.deadLocks), int(c.takenOut)])
		t.ok(int(c.noBlocker) == 0, "%s: every stopped body names a blocker (%s)" % [name, c.noBlockerList])


## Acceptance 2: a queue behind a parked car on a one lane road is queued behind foreign (0 dead locks; taken out only
## out of sight after 20 s); a body made to stop with no blocker counts noBlocker with its id; the cost for 56 bodies.
func test_queue_foreign_no_blocker_and_cost() -> void:
	var o := O + Vector3(400, 0, 0)
	var lanes: RefCounted = SpaceTest.new()._made([
		["Q", "lane", SpaceTest._line(o, Vector3(0, 0, 0), Vector3(0, 0, -200), 8), [], [], 3.0],
		["Z", "lane", SpaceTest._line(o + Vector3(50, 0, 0), Vector3(0, 0, 0), Vector3(0, 0, -200), 8), [], []],
	])
	Conf.build(lanes, ConfTest._all(lanes))
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var W: RefCounted = Waits.new(sp, J)
	var P: Dictionary = lanes.piece("Q")
	var d: Vector3 = Space.project(P, P.pts[0]).dir
	sp.foreign("parked", (P.pts[0] as Vector3) + d * 100.0, d, 2.2, 0.9)
	var cast := []
	for n in 5:
		var a := _car(1 + n, ["Q"], 60.0 - 10.0 * n)
		a.v = 6.0
		cast.append(a)
	var ok := true
	for a: Dictionary in cast:
		ok = ok and bool(sp.enter(a.id, a.route, a.u, a.hl, a.hw).ok)
	t.ok(ok, "five cars put down behind the parked car")
	var drv: RefCounted = JTest.new()
	var sight := {}
	for a: Dictionary in cast:
		sight[a.id] = true
	var now := 0.0
	var taken_in_sight := 0
	var stuck_at := []
	while now < 50.0:
		now += DT
		if now > 25.0:
			sight = {}
		drv._tick(J, cast, now)
		var stopped := []
		for a: Dictionary in cast:
			if sp.bodies.has(a.id) and float(a.v) <= 1e-4:
				stopped.append(a.id)
		var r: Dictionary = W.step(now, stopped, sight)
		if now <= 25.0:
			taken_in_sight += (r.taken as Array).size()
			if absf(now - 25.0) < DT * 0.5:
				print("    queue at 25 s: classes %s, edges %s, counts %s" % [W.now_classes, W.edges, {"queuedForeign": W.counts.queuedForeign, "deadLocks": W.counts.deadLocks, "loops": W.counts.loops, "noBlocker": W.counts.noBlocker}])
				t.ok(int(W.now_classes[Waits.FOREIGN]) == 5 and W.classes.size() == 5, "at 25 s all five stand queued behind the parked car (%s)" % [W.now_classes])
				t.ok(int(W.counts.queuedForeign) == 5 and int(W.counts.deadLocks) == 0 and int(W.counts.loops) == 0 and int(W.counts.noBlocker) == 0, "queued behind foreign 5, dead locks 0, loops 0, no blocker 0 (%s)" % [W.counts])
				var head: Array = W.edges.get(1, [])
				t.ok(not head.is_empty() and str(head[0]) == "foreign" and str(head[1]) == "parked", "the first names the parked car (%s); the others the body ahead (%s)" % [head, W.edges.get(2, [])])
		for o2: Variant in r.taken:
			stuck_at.append(snappedf(now, 0.01))
	print("    out of sight from 25 s: taken out at %s (stuckOut %d)" % [stuck_at, int(W.counts.stuckOut)])
	t.ok(taken_in_sight == 0 and int(W.counts.stuckOut) >= 1 and float(stuck_at[0] if not stuck_at.is_empty() else 0.0) > 25.0, "taken out only out of sight after 20 s standing (in sight %d, out of sight at %s)" % [taken_in_sight, stuck_at])
	# a body made to stop with no blocker: alone on Z (its route's end ahead), and one 20 m behind a moving body
	var lone := _car(101, ["Z"], 20.0)
	var far := _car(102, ["Z"], 60.0)
	var mover := _car(103, ["Z"], 85.0)
	for a: Dictionary in [lone, far, mover]:
		sp.enter(a.id, a.route, a.u, a.hl, a.hw)
	var W2: RefCounted = Waits.new(sp, J)
	W2.step(1.0, [101, 102], {})
	W2.step(1.1, [101, 102], {})
	var ids: Array = (W2.counts.noBlockerList as Array).map(func(x: Dictionary) -> Variant: return x.id)
	print("    no blocker: %s, classes %s" % [W2.counts.noBlockerList, W2.classes])
	t.ok(int(W2.counts.noBlocker) == 2 and 101 in ids and 102 in ids and str(W2.classes.get(101, "")) == Waits.NONE, "a body made to stop with no blocker counts noBlocker with its id, once a stand (%d: %s)" % [int(W2.counts.noBlocker), W2.counts.noBlockerList])
	_cost()


## The graph's cost for 56 bodies: the block with 14 standing cars a side (all in one loop, every exit full, in sight),
## the graph built, followed and the breaking rule tried each step.
func _cost() -> void:
	var c0 := _car(0, ["S"], 0.0)
	var span := 2.0 * (float(c0.hl) + Space.E_M)
	var l := 14.0 * span + 13.0 * PACK_M + 0.25
	var lanes := _block(O + Vector3(800, 0, 0), l, l)
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var W: RefCounted = Waits.new(sp, J)
	for s: String in SIDES:
		var P: Dictionary = lanes.piece("X" + s)
		var d: Vector3 = Space.project(P, P.pts[0]).dir
		sp.foreign("park" + s, (P.pts[0] as Vector3) + d * 3.0, d, 2.2, 0.9)
	var cast := []
	for i in 4:
		_fill(cast, lanes, i, 14, 100 * (i + 1), 0.0)
	var sight := {}
	var ids := []
	for a: Dictionary in cast:
		sp.enter(a.id, a.route, a.u, a.hl, a.hw)
		sight[a.id] = true
		ids.append(a.id)
	var drv: RefCounted = JTest.new()
	var n := 200
	var us := 0
	for k in n:
		drv._tick(J, cast, k * DT)
		var t0 := Time.get_ticks_usec()
		W.step(k * DT, ids, sight)
		us += Time.get_ticks_usec() - t0
	var per := float(us) / n
	print("    cost: one graph step %.1f us for %d stopped bodies (%s), %.2f us a body, over %d steps (load %s)" % [per, ids.size(), W.now_classes, per / ids.size(), n, ConfTest._load()])
	t.ok(ids.size() == 56 and int(W.now_classes[Waits.LOOP]) == 56, "56 bodies, all in the one loop (%s)" % [W.now_classes])
	t.ok(per < 20000.0, "one graph step for 56 bodies costs %.1f us (load %s)" % [per, ConfTest._load()])
