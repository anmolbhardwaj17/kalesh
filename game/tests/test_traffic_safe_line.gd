## (P2-1112, harness/reports/rootcause/P2-1112_loops.md) Invariant W of the junction reservation on the space ledger:
## a body waiting at a junction line (a request not granted) holds no span, body or claim, that meets its junction's
## footprint (a path of the cluster whole, or the first Junction.ROOM_M of a piece after one) by the ledger's own pair
## compare: a shallow same-way pair from where it comes level with the footprint's start, an opposite pair (a two-way
## road) where it is abreast and the gap does not fit it beside the widest body, any other pair anywhere in its
## stretch. Checked every tick on made sites driven by the kinematic driver of test_traffic_junction.gd and the wait
## graph, random kinds and arrival offsets per seed: the head-on of two two-way roads (CP jn10246421063, shape A), a
## merge whose waiting approach is a 1.7 m stub lane beside a bent path (the frame f:jf4962, shape B), and three
## crossing paths. Any waiting body that holds footprint space breaks W in the tick it does, so the test fails on any
## instance of the class, not only on the loops that happen to close (before the safe line: 12 of 12 head-on seeds).
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Junction := preload("res://ai/traffic_junction.gd")
const Waits := preload("res://ai/traffic_waits.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Follow := preload("res://ai/traffic_follow.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")
const JTest := preload("res://tests/test_traffic_junction.gd")

var t
var tree: SceneTree

const DT := 1.0 / 60.0
const O := Vector3(-15000.0, 0.0, 25000.0)
const KINDS := ["car", "auto", "two_wheeler", "bus"]
const SEEDS := 12


static func _site(list: Array) -> RefCounted:
	var lanes: RefCounted = SpaceTest.new()._made(list)
	Conf.build(lanes, ConfTest._all(lanes))
	return lanes


## Shape A (east +X, north -Z): road A west of the junction (AI east-bound in, AO west-bound out), road B north of it
## (BI south-bound in, BO north-bound out), lines 3.0 m apart and lanes 3.2 m wide (the opposite lanes' corridors
## overlap: a whole-length opposite side pair, as at CP), P1 AI -> BO and P2 BI -> AO crossing.
static func head_on() -> RefCounted:
	return _site([
		["A0", "lane", SpaceTest._line(O, Vector3(-120, 0, -3.5), Vector3(-60, 0, -3.5), 4), ["AI"], [], 3.2],
		["AI", "lane", SpaceTest._line(O, Vector3(-60, 0, -3.5), Vector3(0, 0, -3.5), 4), ["P1"], ["A0"], 3.2],
		["AO", "lane", SpaceTest._line(O, Vector3(0, 0, -6.5), Vector3(-60, 0, -6.5), 4), [], ["P2"], 3.2],
		["B0", "lane", SpaceTest._line(O, Vector3(6.5, 0, -130), Vector3(6.5, 0, -70), 4), ["BI"], [], 3.2],
		["BI", "lane", SpaceTest._line(O, Vector3(6.5, 0, -70), Vector3(6.5, 0, -10), 4), ["P2"], ["B0"], 3.2],
		["BO", "lane", SpaceTest._line(O, Vector3(3.5, 0, -10), Vector3(3.5, 0, -70), 4), [], ["P1"], 3.2],
		["P1", "path", SpaceTest._line(O, Vector3(0, 0, -3.5), Vector3(3.5, 0, -10), 4), ["BO"], ["AI"], 3.2],
		["P2", "path", SpaceTest._line(O, Vector3(6.5, 0, -10), Vector3(0, 0, -6.5), 4), ["AO"], ["BI"], 3.2]])


## Shape B: a merge into E (north from J). PA comes from the south-west, straight north 3.8 m left of the stub lanes
## and then bent in to J; LB runs north into a 1.7 m stub lane SB and the short path PB, so SB's end lies in a shallow
## side stretch of PA's bend (the frame's f:s1579.4 beside f:jf4963.4).
static func stub_merge() -> RefCounted:
	var o := O + Vector3(400, 0, 0)
	return _site([
		["LA", "lane", SpaceTest._line(o, Vector3(-3.8, 0, 110), Vector3(-3.8, 0, 30), 4), ["PA"], [], 3.2],
		["PA", "path", [o + Vector3(-3.8, 0, 30), o + Vector3(-3.8, 0, 19), o + Vector3(-3.8, 0, 8), o + Vector3(-1.9, 0, 4), o], ["E"], ["LA"], 3.2],
		["LB", "lane", SpaceTest._line(o, Vector3(0, 0, 100), Vector3(0, 0, 6.7), 4), ["SB"], [], 3.2],
		["SB", "lane", SpaceTest._line(o, Vector3(0, 0, 6.7), Vector3(0, 0, 5.0)), ["PB"], ["LB"], 3.2],
		["PB", "path", SpaceTest._line(o, Vector3(0, 0, 5.0), Vector3.ZERO), ["E"], ["SB"], 3.2],
		["E", "lane", SpaceTest._line(o, Vector3.ZERO, Vector3(0, 0, -100), 4), [], ["PA", "PB"], 3.2]])


## Three paths crossing at 15, 22 and 7.5 degrees between their feeders and exits (test_traffic_space.gd _sites).
static func crossings() -> RefCounted:
	var list := []
	var o := O + Vector3(800, 0, 0)
	for w: Array in [["A", 0.0, -8.0], ["B", -4.0, 4.0], ["C", 4.0, -12.0]]:
		list.append(["F" + w[0], "lane", SpaceTest._line(o, Vector3(w[1], 0, 60), Vector3(w[1], 0, 0)), [w[0]], []])
		list.append([w[0], "path", SpaceTest._line(o, Vector3(w[1], 0, 0), Vector3(w[2], 0, -60)), ["E" + w[0]], ["F" + w[0]]])
		list.append(["E" + w[0], "lane", SpaceTest._line(o, Vector3(w[2], 0, -60), Vector3(w[2], 0, -120)), [], [w[0]]])
	return _site(list)


## Invariant W now: ["o on piece [s0,s1] vs q [q0,q1] kind", ...] (empty when it holds).
static func w_breaks(J: RefCounted) -> Array:
	var sp: RefCounted = J.sp
	var lanes: RefCounted = sp.lanes
	var out := []
	for o: Variant in J.reqs:
		var b: Dictionary = sp.bodies.get(o, {})
		if b.is_empty():
			continue
		var cl := str(J.reqs[o].cluster)
		for r: Array in sp.route_spans(b, float(b.rear), float(b.front)):
			var pid := str(r[0])
			var X: Dictionary = lanes.piece(pid)
			for c: Dictionary in Conf.of(X):
				var a0 := maxf(float(r[1]), float(c.s0))
				var a1 := minf(float(r[2]), float(c.s1))
				if a1 <= a0 + 1e-3:
					continue
				var q := str(c.q)
				var Q: Dictionary = lanes.piece(q)
				var f1 := -1.0
				if Junction.is_path(Q) and J.cluster(q) == cl:
					f1 = float(Q.length)
				else:
					for bk: String in Q.get("back", []):
						if Junction.is_path(lanes.piece(bk)) and J.cluster(bk) == cl:
							f1 = Junction.ROOM_M
				var g0 := maxf(float(c.q0), 0.0)
				var g1 := minf(float(c.q1), f1)
				if g1 <= g0:
					continue
				# (P2-1155) a pair whose lines never meet: no break when the body's band fits beside the widest one
				var ap: Dictionary = Follow.apart(sp, pid, c)
				if not ap.is_empty() and Follow.opp_fits(ap, X, Follow.band(b, float(ap.side)), float(b.hl), Q, Junction.WIDE_HW, 0.5 * Conf.BODY_L):
					continue
				var fw: Dictionary = sp.follow_of(pid, c)
				if fw.is_empty():
					# an opposite pair: no break when the body fits beside the widest one (else whole-stretch)
					var op: Dictionary = Follow.opp(sp, pid, c)
					if not op.is_empty() and Follow.opp_fits(op, X, Follow.band(b, float(op.side)), float(b.hl), Q, Junction.WIDE_HW, 0.5 * Conf.BODY_L):
						continue
				elif Follow.along(X, a1, fw.u) <= minf(Follow.along(Q, g0, fw.u), Follow.along(Q, g1, fw.u)) + 1e-3:
					# a shallow pair: only from level with the footprint's start
					continue
				out.append("%s on %s [%.2f,%.2f] vs %s [%.2f,%.2f] %s" % [o, pid, a0, a1, q, g0, g1, c.kind])
	return out


## One seed on `lanes`: a body per route, kinds and start offsets (0 to `spread` m back) from the seed. {wFirst,
## wTicks, loops, maxAge, passed, n, bad}.
func _run(lanes: RefCounted, routes: Array, seed: int, secs: float, spread: float) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var W: RefCounted = Waits.new(sp, J)
	var drv: RefCounted = JTest.new()
	var cast := []
	var sight := {}
	var out := {"wFirst": "", "wTicks": 0, "loops": 0, "maxAge": 0.0, "passed": 0, "n": routes.size(), "bad": 0, "put": true}
	for i in routes.size():
		var route: Array = routes[i][0]
		var kind: String = KINDS[rng.randi() % KINDS.size()]
		var k: Dictionary = Bodies.kind(kind)
		var size := SpaceTest._size(kind, i + 1)
		var a := {"id": i + 1, "kind": kind, "route": PackedStringArray(route), "hl": size[0], "hw": size[1], "v": 0.0,
			"vmax": float(k.get("speed", 10.0)), "acc": float(k.get("accel", 2.0)), "dec": float(k.get("brake", 5.0)),
			"line": 0.0, "end": 0.0, "gone": 0.0, "passed": INF, "in_at": INF}
		a.u = float(routes[i][1]) - float(a.hl) - 0.5 - rng.randf_range(0.0, spread)
		if not bool(sp.enter(a.id, a.route, a.u, a.hl, a.hw).ok):
			out.put = false
		cast.append(a)
		sight[a.id] = true
	var now := 0.0
	while now < secs and cast.any(func(a: Dictionary) -> bool: return sp.bodies.has(a.id)):
		now += DT
		drv._tick(J, cast, now)
		var br := w_breaks(J)
		if not br.is_empty():
			out.wTicks = int(out.wTicks) + 1
			if str(out.wFirst) == "":
				out.wFirst = "t %.2f %s" % [now, br[0]]
		if not sp.violations().is_empty():
			out.bad = int(out.bad) + 1
		var stopped := []
		for a: Dictionary in cast:
			if sp.bodies.has(a.id) and float(a.v) <= 1e-4:
				stopped.append(a.id)
		W.step(now, stopped, sight)
		for L: Dictionary in W.loops.values():
			out.maxAge = maxf(float(out.maxAge), now - float(L.since))
	out.loops = int(W.counts.loops)
	out.passed = cast.filter(func(a: Dictionary) -> bool: return not sp.bodies.has(a.id)).size()
	return out


## Runs SEEDS seeds of one site and checks W every tick, no loop standing Waits.LOOP_S, invariants L and C, every body
## through in `secs`.
func _judge(name: String, lanes: RefCounted, routes: Array, secs: float, spread: float) -> void:
	var w_bad := 0
	var stood := 0
	var all := 0
	var lc := 0
	var put := 0
	for seed in SEEDS:
		var r := _run(lanes, routes, seed, secs, spread)
		print("    %s seed %d: W broken %d ticks (first %s), loops %d, oldest %.1f s, %d ticks L or C broken, passed %d of %d" % [
			name, seed, int(r.wTicks), r.wFirst, int(r.loops), float(r.maxAge), int(r.bad), int(r.passed), int(r.n)])
		w_bad += 1 if int(r.wTicks) > 0 else 0
		stood += 1 if float(r.maxAge) >= Waits.LOOP_S else 0
		all += 1 if int(r.passed) == int(r.n) else 0
		lc += 1 if int(r.bad) > 0 else 0
		put += 1 if bool(r.put) else 0
	t.ok(put == SEEDS, "%s: every body put down (%d of %d seeds)" % [name, put, SEEDS])
	t.ok(w_bad == 0, "%s: invariant W, no waiting body holds space its junction's reservations need (%d of %d seeds broke it)" % [name, w_bad, SEEDS])
	t.ok(stood == 0, "%s: no loop of the wait graph stands %d s (%d of %d seeds)" % [name, int(Waits.LOOP_S), stood, SEEDS])
	t.ok(lc == 0, "%s: invariants L and C every tick (%d of %d seeds broke one)" % [name, lc, SEEDS])
	t.ok(all == SEEDS, "%s: every body passes in %d s (%d of %d seeds)" % [name, int(secs), all, SEEDS])


func test_head_on_at_a_junction_of_two_way_roads() -> void:
	var lanes := head_on()
	_judge("head-on", lanes, [[["A0", "AI", "P1", "BO"], 60.0], [["B0", "BI", "P2", "AO"], 60.0]], 40.0, 25.0)


func test_stub_lane_beside_a_bent_merge_path() -> void:
	var lanes := stub_merge()
	_judge("stub merge", lanes, [[["LA", "PA", "E"], 75.0], [["LB", "SB", "PB", "E"], 60.0], [["LA", "PA", "E"], 50.0], [["LB", "SB", "PB", "E"], 35.0]], 50.0, 6.0)


func test_three_crossing_paths() -> void:
	var lanes := crossings()
	_judge("crossings", lanes, [[["FA", "A", "EA"], 60.0], [["FB", "B", "EB"], 60.0], [["FC", "C", "EC"], 60.0]], 40.0, 30.0)


## Two cars pass each other on a two-way road whose lanes' corridors overlap (lines 3.0 m apart, 3.2 m lanes): the
## opposite pair compares their real widths, so both claim the whole road at once. Two buses do not fit beside each
## other: the pair stays whole-stretch between them (they could never pass in it), abreast or not.
func test_two_way_road_is_not_single_file() -> void:
	var lanes := head_on()
	var sp: RefCounted = Space.new(lanes)
	var car := SpaceTest._size("car", 1)
	var bus := SpaceTest._size("bus", 2)
	var ai := float(lanes.piece("AI").length)
	var ao := float(lanes.piece("AO").length)
	t.ok(bool(sp.enter(1, PackedStringArray(["AI"]), 10.0, car[0], car[1]).ok), "a car on AI")
	var r: Dictionary = sp.enter(2, PackedStringArray(["AO"]), ao - 10.0, car[0], car[1])
	t.ok(bool(r.ok), "a car on AO abreast of it, the other way (%s)" % [r])
	t.ok(bool(sp.reach(1, ai).ok) and bool(sp.reach(2, ao).ok), "both claim their whole lane")
	t.ok(sp.violations().is_empty(), "no break of L or C (%s)" % [sp.violations()])
	var sp2: RefCounted = Space.new(lanes)
	t.ok(bool(sp2.enter(1, PackedStringArray(["AI"]), 10.0, bus[0], bus[1]).ok), "a bus on AI")
	var r2: Dictionary = sp2.enter(2, PackedStringArray(["AO"]), ao - 10.0, bus[0], bus[1])
	print("    car %s, bus %s; car abreast %s, bus abreast %s" % [car, bus, r, r2])
	t.ok(not bool(r2.ok) and str(r2.get("why", "")) == "C", "a bus abreast of a bus the other way is refused (%s)" % [r2])
	var r3: Dictionary = sp2.enter(3, PackedStringArray(["AO"]), 10.0, bus[0], bus[1])
	t.ok(not bool(r3.ok) and str(r3.get("why", "")) == "C", "a bus the other way not abreast of it is refused too (%s)" % [r3])
	t.ok(bool(sp2.enter(4, PackedStringArray(["AO"]), 10.0, car[0], car[1]).ok), "a car the other way is put down beside the bus")


## (P2-1130, P2-1131) Shape C, the frame f:jf4962 / f:jf4963: a run of two paths of one junction box joined by two stub
## lanes (F1 -> P1 (10 m) -> S1 (5.24 m) -> S2 (1.68 m) -> P2 -> E1), a crossing path P3 over the stubs (P2 and P3 one
## cluster; S1 and S2 in crossing stretches of P3). Together the stubs are longer than a car's exit room, so a
## reservation of P1 alone (the run only across one lane) puts the body on the stubs waiting for P2, its body in P3's
## stretch: W broken by construction (5 of 6 seeds on the code before P2-1131).
static func stub_run() -> RefCounted:
	var o := O + Vector3(1200, 0, 0)
	return _site([
		["F1", "lane", SpaceTest._line(o, Vector3(0, 0, 60), Vector3(0, 0, 20), 4), ["P1"], [], 3.2],
		["P1", "path", SpaceTest._line(o, Vector3(0, 0, 20), Vector3(0, 0, 10)), ["S1"], ["F1"], 3.2],
		["S1", "lane", SpaceTest._line(o, Vector3(0, 0, 10), Vector3(0, 0, 4.76)), ["S2"], ["P1"], 3.2],
		["S2", "lane", SpaceTest._line(o, Vector3(0, 0, 4.76), Vector3(0, 0, 3.08)), ["P2"], ["S1"], 3.2],
		["P2", "path", SpaceTest._line(o, Vector3(0, 0, 3.08), Vector3(0, 0, -7)), ["E1"], ["S2"], 3.2],
		["E1", "lane", SpaceTest._line(o, Vector3(0, 0, -7), Vector3(0, 0, -70), 4), [], ["P2"], 3.2],
		["F3", "lane", SpaceTest._line(o, Vector3(-80, 0, 33), Vector3(-20, 0, 12), 4), ["P3"], [], 3.2],
		["P3", "path", SpaceTest._line(o, Vector3(-20, 0, 12), Vector3(20, 0, -2), 4), ["E3"], ["F3"], 3.2],
		["E3", "lane", SpaceTest._line(o, Vector3(20, 0, -2), Vector3(80, 0, -23), 4), [], ["P3"], 3.2]])


## Shape C every tick, six seeds (a car, auto, two-wheeler and bus through the run, a car on P3 behind it), the exit
## after P2 held 6 s by a standing body: no waiting body ever stands on the stubs (W), every body through in 40 s.
func test_a_run_through_stub_lanes_inside_a_junction_keeps_w() -> void:
	var lanes := stub_run()
	var bad_seeds := 0
	var slow := 0
	var lc := 0
	for seed in 6:
		var sp: RefCounted = Space.new(lanes)
		var J: RefCounted = Junction.new(sp)
		var drv: RefCounted = JTest.new()
		var kinds := ["car", "auto", "two_wheeler", "bus", "car", "auto"]
		var cast := [drv._body(1, kinds[seed], ["F1", "P1", "S1", "S2", "P2", "E1"], 1.0 + seed, 6.0, lanes),
			drv._body(3, "car", ["F3", "P3", "E3"], 12.0 + 2.0 * seed, 8.0, lanes)]
		var hold := SpaceTest._size("car", 9)
		var ok: bool = drv._enter(sp, cast) and bool(sp.enter(9, PackedStringArray(["E1"]), 3.0, hold[0], hold[1]).ok)
		var w_ticks := 0
		var bad := 0
		var first := ""
		var now := 0.0
		while now < 40.0 and cast.any(func(a: Dictionary) -> bool: return sp.bodies.has(a.id)):
			now += JTest.DT
			if now >= 6.0 and sp.bodies.has(9):
				sp.drop(9)
			drv._tick(J, cast, now)
			var br := w_breaks(J)
			if not br.is_empty():
				w_ticks += 1
				if first == "":
					first = "t %.2f %s" % [now, br[0]]
			if not sp.violations().is_empty():
				bad += 1
		var passed: int = cast.filter(func(a: Dictionary) -> bool: return not sp.bodies.has(a.id)).size()
		print("    stub run seed %d (%s first): put %s, W broken %d ticks (first %s), %d ticks L or C broken, passed %d of 2" % [
			seed, kinds[seed], ok, w_ticks, first, bad, passed])
		bad_seeds += 1 if w_ticks > 0 or not ok else 0
		slow += 1 if passed < 2 else 0
		lc += 1 if bad > 0 else 0
	t.ok(bad_seeds == 0, "a run through stub lanes inside one junction: invariant W every tick (%d of 6 seeds broke it)" % bad_seeds)
	t.ok(lc == 0, "a run through stub lanes: invariants L and C every tick (%d of 6 seeds broke one)" % lc)
	t.ok(slow == 0, "a run through stub lanes: every body passes in 40 s (%d of 6 seeds did not)" % slow)


## (P2-1131) The ring's route reaches on past every lane after a path that may be too short to stand on (Junction
## tail_short, read by traffic_space_ring.gd _extend), so last_path sees the next path of the run: a route that ends on
## the first or the second stub of shape C is short, one that ends on the long exit after P2 is not; with the whole run
## on the route a car's reservation of P1 runs through P2.
func test_the_route_reaches_past_stub_lanes_to_the_next_path() -> void:
	var lanes := stub_run()
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var car := SpaceTest._size("car", 1)
	var b := {"hl": car[0], "hw": car[1]}
	var look := 30.0
	for r: Array in [[["F1", "P1", "S1"], true], [["F1", "P1", "S1", "S2"], true], [["F1", "P1", "S1", "S2", "P2", "E1"], false], [["F1"], false]]:
		b.route = PackedStringArray(r[0])
		t.ok(Junction.tail_short(lanes, b, look) == bool(r[1]), "route %s: tail short %s" % [r[0], r[1]])
	t.ok(bool(sp.enter(1, PackedStringArray(["F1", "P1", "S1", "S2", "P2", "E1"]), 20.0, car[0], car[1]).ok), "a car on F1")
	var k := 1
	t.ok(J.last_path(sp.bodies[1], k) == 4, "the reservation of P1 runs through S1, S2 and P2 (last path index %d)" % J.last_path(sp.bodies[1], k))


## (P2-1131) Shape C with a queue: three bodies the same way through the run (F1 -> P1 -> S1 -> S2 -> P2 -> E1) and a
## car on P3 across the stubs asking after the second. A body behind a leader of its own way is granted its whole
## run while that leader is still inside it, once the leader owns the room to drive wholly out of the follower's
## reservation (the frame f:jf4962/63 granted one whole run at a time, about 8 s each, and a crossing request four
## deep stood 25.6 s). Before P2-1131 the second run was granted only when the first body's rear was past its exit room.
## Every tick W, L and C hold; every body through in 30 s. Bodies claim ahead as the ring does (_tick_ring).
func test_a_run_follows_its_leader_while_the_leader_clears() -> void:
	var lanes := stub_run()
	var run := ["F1", "P1", "S1", "S2", "P2", "E1"]
	var kinds := [["car", "car", "car"], ["auto", "two_wheeler", "car"], ["two_wheeler", "car", "auto"], ["car", "auto", "two_wheeler"]]
	var early := 0
	var bad_seeds := 0
	var slow := 0
	for seed in kinds.size():
		var sp: RefCounted = Space.new(lanes)
		var J: RefCounted = Junction.new(sp)
		var drv: RefCounted = JTest.new()
		var ks: Array = kinds[seed]
		var cast := [drv._body(1, ks[0], run, 1.0, 0.0, lanes), drv._body(2, ks[1], run, 8.0, 0.0, lanes),
			drv._body(4, ks[2], run, 15.0, 0.0, lanes), drv._body(3, "car", ["F3", "P3", "E3"], 55.0, 0.0, lanes)]
		var ok: bool = drv._enter(sp, cast)
		var granted := {}
		var lead_rear := INF
		var w_ticks := 0
		var bad := 0
		var now := 0.0
		while now < 30.0 and cast.any(func(a: Dictionary) -> bool: return sp.bodies.has(a.id)):
			now += JTest.DT
			for o: Variant in _tick_ring(drv, J, cast, now):
				granted[o] = now
				if int(o) == 2 and sp.bodies.has(1):
					var b1: Dictionary = sp.bodies[1]
					lead_rear = float(b1.u) - float(b1.hl) - ((b1.off as PackedFloat32Array)[(b1.route as PackedStringArray).find("E1")] if (b1.route as PackedStringArray).has("E1") else 0.0)
			if not w_breaks(J).is_empty():
				w_ticks += 1
			if not sp.violations().is_empty():
				bad += 1
		var passed: int = cast.filter(func(a: Dictionary) -> bool: return not sp.bodies.has(a.id)).size()
		# the second body granted while the first one's rear is still short of the exit lane E1 (inside the run)
		var is_early := granted.has(2) and lead_rear < 0.0
		print("    run queue seed %d %s: put %s, grants %s (follows %d), leader's rear %.2f m past E1's start at the second grant, W broken %d ticks, %d ticks L or C broken, passed %d of 4 by %.1f s" % [
			seed, ks, ok, granted, int(J.stats.follow), lead_rear, w_ticks, bad, passed, now])
		early += 1 if is_early else 0
		bad_seeds += 1 if w_ticks > 0 or bad > 0 or not ok else 0
		slow += 1 if passed < 4 else 0
	t.ok(early == kinds.size(), "a run behind a leader of its own way is granted while the leader is still inside it (%d of %d seeds)" % [early, kinds.size()])
	t.ok(bad_seeds == 0, "a run queue: invariants W, L and C every tick (%d of %d seeds broke one)" % [bad_seeds, kinds.size()])
	t.ok(slow == 0, "a run queue: every body through in 30 s (%d of %d seeds did not)" % [slow, kinds.size()])


## One tick of test_traffic_junction.gd's driver, each body asking as far ahead as the live ring does
## (traffic_space_ring.gd think: the gap, a time gap at its cruise speed and its stopping distance past its front).
func _tick_ring(drv: RefCounted, J: RefCounted, cast: Array, now: float) -> Array:
	var sp: RefCounted = J.sp
	for a: Dictionary in cast:
		if not sp.bodies.has(a.id):
			continue
		var b: Dictionary = sp.bodies[a.id]
		var v := float(a.v)
		J.reach(a.id, float(b.u) + float(a.hl) + Space.E_M + Junction.GAP_M + maxf(2.0, float(a.vmax) * 1.1 + 2.0) + v * v / (2.0 * float(a.dec)) + v * JTest.DT + 1.0, now)
	# then the driver's own tick: its asks keep the claims above (reach never takes a claim back)
	return drv._tick(J, cast, now)
