## (P2-1108) Lane change and passing as claims on the space ledger (game/ai/traffic_shift.gd, TRAFFIC_FOUNDATION.md 3.7)
## on made two lane roads far from every tile, driven by a small kinematic driver (test_traffic_junction.gd's): each
## body thinks every 6 ticks (traffic_shift.gd decide: go, follow, change or queue), asks every tick for its stopping
## distance plus the gap ahead, moves inside what it owns and gives back what its rear has passed; a body on a change
## steps its curve (lat and yaw, the old lane given back). Every tick: invariants L and C of the ledger, the pose bound
## (a drawn corner, traffic_habits.gd pose about the rear axle, inside the corridor of a piece lies inside a span the
## body owns there), and no two drawn boxes (nor a box and the parked car) meeting. Acceptance 1: the ITO bus beside the player's parked car (P2-1093 seed 11) and the
## frame f:s1842.3 car nosed out at a crawl with a body coming up beside it on the side it leaves. Acceptance 2: two
## bodies asking for each other's lane in one tick; a one lane road with a parked car. Pure: nothing in play calls it.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Shift := preload("res://ai/traffic_shift.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const TG := preload("res://ai/traffic_geo.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")

var t
var tree: SceneTree

const DT := 1.0 / 30.0
## Far from every tile and the other made sites (test_traffic_space.gd O, 3,000 m on).
const O := Vector3(-18000.0, 0.0, 21000.0)
## A change must end, and the queue behind move again, within this, seconds.
const DUE_S := 20.0


## Two lanes `a` and `b` (b 3.5 m left of a), heading north from o for 400 m, 3.5 m wide; or one lane of width w.
func _road(o: Vector3, a: String, b: String, w := 3.5, c := "") -> RefCounted:
	var list := [[a, "lane", SpaceTest._line(o, Vector3(0, 0, 0), Vector3(0, 0, -400), 16), [], [], w]]
	if b != "":
		list.append([b, "lane", SpaceTest._line(o, Vector3(-3.5, 0, 0), Vector3(-3.5, 0, -400), 16), [], [], w])
	if c != "":
		list.append([c, "lane", SpaceTest._line(o, Vector3(-7.0, 0, 0), Vector3(-7.0, 0, -400), 16), [], [], w])
	var lanes: RefCounted = SpaceTest.new()._made(list)
	Conf.build(lanes, ConfTest._all(lanes))
	return lanes


## A body of the cast on `pid`, its middle at s, speed v; `vmax` 0 takes its kind's; `crawl` caps its speed while it
## changes lane; `decides` false: it never changes lane (it only follows).
func _body(id: Variant, kind: String, pid: String, s: float, v: float, decides := true, crawl := 0.0, vmax := 0.0) -> Dictionary:
	var size := SpaceTest._size(kind, int(str(id).hash()) % 1000 if typeof(id) != TYPE_INT else id)
	var k: Dictionary = Bodies.kind(kind)
	return {"id": id, "kind": kind, "route": PackedStringArray([pid]), "u": s, "hl": size[0], "hw": size[1], "v": v,
		"vmax": vmax if vmax > 0.0 else float(k.get("speed", 10.0)), "acc": float(k.get("accel", 2.0)), "dec": float(k.get("brake", 5.0)),
		"decides": decides, "crawl": crawl, "hold": 0.0, "act": "", "by": null, "s0": s, "moved_at": INF, "grant": INF, "done": INF, "stops": 0}


## Puts the cast into the ledger (with their speeds). False when one could not be put down.
func _enter(S: RefCounted, cast: Array) -> bool:
	for a: Dictionary in cast:
		if not bool(S.sp.enter(a.id, a.route, a.u, a.hl, a.hw).ok):
			return false
		S.speed(a.id, a.v, a.dec)
	return true


## One tick of the driver: think, ask, move, release, step the curves.
func _tick(S: RefCounted, cast: Array, n: int, now: float) -> void:
	var sp: RefCounted = S.sp
	for k in cast.size():
		var a: Dictionary = cast[k]
		if (n + k) % 6 == 0 and bool(a.decides) and not S.changing(a.id):
			var d: Dictionary = S.decide(a.id)
			a.act = d.act
			a.by = d.by
			a.hold = float(d.hold) if str(d.act) == "queue" else 0.0
			if str(d.act) == "change" and is_inf(float(a.grant)):
				a.grant = now
				a["wide"] = (S.changes[a.id].wide as Array).map(func(r: Array) -> String: return "%s %.1f-%.1f" % r.slice(0, 3))
		var b: Dictionary = sp.bodies[a.id]
		var v := float(a.v)
		sp.reach_most(a.id, float(b.u) + float(a.hl) + Space.E_M + v * v / (2.0 * float(a.dec)) + v * DT * 2.0 + Shift.GAP_M)
	for a: Dictionary in cast:
		var b: Dictionary = sp.bodies[a.id]
		var free := maxf(0.0, float(b.front) - (float(b.u) + float(a.hl) + Space.E_M))
		if float(a.hold) > 0.0:
			free = minf(free, maxf(0.0, float(sp.room(a.id).m) - float(a.hold)))
		var top := float(a.vmax)
		var on: bool = S.changing(a.id)
		if on and float(a.crawl) > 0.0:
			top = minf(top, float(a.crawl))
		var v := minf(minf(float(a.v) + float(a.acc) * DT, top), sqrt(2.0 * float(a.dec) * free))
		var du := minf(v * DT, free)
		if du <= 1e-6 or not sp.move(a.id, du):
			du = 0.0
		a.v = du / DT
		S.speed(a.id, a.v, a.dec)
		if on and du <= 1e-6 and float(S.x_of(a.id)) > 0.2:
			a.stops = int(a.stops) + 1
		sp.release(a.id)
		if on and S.step(a.id) >= 1.0:
			a.done = now
		# (P2-1154) the ledger keeps the offset it stands at (its curve's lat) and its bound: invariant B in _checks
		sp.slide(a.id, float(b.get("lat", 0.0)))
		if is_inf(float(a.moved_at)) and absf(float(_along(S, a)) - float(a.s0)) > 3.0:
			a.moved_at = now


## Where the body's middle is along its road (both lanes run from one start: a piece's s is the road's).
static func _along(S: RefCounted, a: Dictionary) -> float:
	var b: Dictionary = S.sp.bodies[a.id]
	return float(b.u) - float((b.off as PackedFloat32Array)[Shift._index(b, float(b.u))]) + 0.0


## The breaks this tick: [violations of L and C, the pose bound as a margin (a drawn corner inside the corridor of a
## piece lies inside a span the body owns there: the worst such margin, under 0 a break), drawn boxes meeting, where
## the worst margin was, corners past every corridor (a long body's nose over the road's edge)]. `parked`: its box.
func _checks(S: RefCounted, cast: Array, parked: PackedVector2Array) -> Array:
	var sp: RefCounted = S.sp
	var v: Array = sp.violations()
	var out_m := INF
	var out_id: Variant = null
	var past := 0
	var boxes := {}
	for a: Dictionary in cast:
		var b: Dictionary = sp.bodies[a.id]
		var box: PackedVector2Array = S.corners(b, float(b.u), float(b.get("lat", 0.0)), float(b.get("yaw", 0.0)), float(a.hl), float(a.hw))
		boxes[a.id] = box
		for q: Vector2 in box:
			var any := false
			for pid: String in S.lanes.near(q.x, q.y, Conf.MAX_C + 1.0):
				var P: Dictionary = S.lanes.piece(pid)
				if Space.gap(P, 0.0, float(P.length), q) < 1e-3:
					continue
				any = true
				var m := -INF
				for s_: Array in sp.on(pid):
					if Space.same(s_[2], a.id):
						m = maxf(m, Space.gap(P, float(s_[0]), float(s_[1]), q))
				if m < out_m:
					out_id = "%s on %s u %.2f lat %.2f yaw %.3f corner %s" % [a.id, pid, float(b.u), float(b.get("lat", 0.0)), float(b.get("yaw", 0.0)), q]
				out_m = minf(out_m, m)
			if not any:
				past += 1
	var meet := []
	var ids := boxes.keys()
	for i in ids.size():
		if not parked.is_empty() and not Geometry2D.intersect_polygons(boxes[ids[i]], parked).is_empty():
			meet.append("%s-parked" % [ids[i]])
		for j in range(i + 1, ids.size()):
			if not Geometry2D.intersect_polygons(boxes[ids[i]], boxes[ids[j]]).is_empty():
				meet.append("%s-%s" % [ids[i], ids[j]])
	return [v, out_m, meet, out_id, past]


## The plan box of a parked car (middle p on piece P at s, lat left of its line, half sizes).
static func _parked(P: Dictionary, s: float, lat: float, hl: float, hw: float) -> Array:
	var f: Array = TG.frame(P, s, 0.0, false)
	var d: Vector3 = f[1]
	d = Vector3(d.x, 0.0, d.z).normalized()
	var l := Vector3(d.z, 0.0, -d.x)
	var p: Vector3 = (f[0] as Vector3) + l * lat
	var box := PackedVector2Array()
	for c: Vector3 in [p + d * hl + l * hw, p + d * hl - l * hw, p - d * hl - l * hw, p - d * hl + l * hw]:
		box.append(Vector2(c.x, c.z))
	return [p, d, box]


## Runs the cast for `secs` (or until `until` returns true): {bad (ticks with an L or C break), first, out (worst corner
## margin), meet (ticks with boxes meeting), first_meet}.
func _run(S: RefCounted, cast: Array, parked: PackedVector2Array, secs: float, until := Callable()) -> Dictionary:
	var res := {"bad": 0, "first": "", "out": INF, "meet": 0, "first_meet": "", "t": 0.0}
	var n := 0
	var now := 0.0
	while now < secs:
		n += 1
		now += DT
		_tick(S, cast, n, now)
		var c := _checks(S, cast, parked)
		if not (c[0] as Array).is_empty():
			res.bad += 1
			if res.first == "":
				res.first = "t %.2f %s" % [now, c[0][0]]
		if float(c[1]) < float(res.out):
			res["worst_at"] = "t %.2f %s" % [now, c[3]]
		res.out = minf(float(res.out), float(c[1]))
		res.past = maxi(int(res.get("past", 0)), int(c[4]))
		if not (c[2] as Array).is_empty():
			res.meet += 1
			if res.first_meet == "":
				res.first_meet = "t %.2f %s" % [now, c[2]]
		res.t = now
		if until.is_valid() and bool(until.call(now)):
			break
	return res


func _row(S: RefCounted, a: Dictionary) -> String:
	var b: Dictionary = S.sp.bodies[a.id]
	return "%s %s on %s at %.1f m v %.2f lat %.2f (act %s by %s, granted %.2f s, done %.2f s, moved %.2f s, stops on its curve %d)" % [a.id, a.kind,
		b.route[Shift._index(b, float(b.u))], _along(S, a), float(a.v), float(b.get("lat", 0.0)), a.act, a.by, float(a.grant), float(a.done), float(a.moved_at), int(a.stops)]


## Acceptance 1a: the ITO bus (P2-1093 seed 11). The player's car parked on the middle of lane s6120.7:0's stand-in
## (s9001.1:0); bus 166 queued 18.9 m behind it (middles), a queue of two cars behind the bus, a car coming up in the
## lane beside. The bus changes lane at a crawl (speed held under 1.76 m/s on its curve, the speed the band check
## stopped it at) past the parked car beside it on the side it leaves, and never stops on its curve; the cars behind
## move again; all within 20 s; L and C, the pose bound and no boxes meeting every tick.
func test_ito_bus_passes_the_parked_car() -> void:
	for far: String in ["", "s9001.3:0"]:
		_ito(far)


## The ITO case on two lanes, or with a third lane `far` beyond the one the bus moves to: the bus's nose swings over
## it on the curve, so the change claims that stretch of it too (wide) and gives it back at the curve's end.
func _ito(far: String) -> void:
	var A := "s9001.1:0"
	var B := "s9001.2:0"
	var lanes := _road(O + (Vector3(0, 0, 600) if far != "" else Vector3.ZERO), A, B, 3.5, far)
	print("    %s:" % ("three lanes" if far != "" else "two lanes"))
	print("    conflicts between the two lanes: %d" % (Conf.of(lanes.piece(A)) as Array).size())
	var S: RefCounted = Shift.new(Space.new(lanes))
	var pc: Array = SpaceTest._size("car", 2)
	var pk := _parked(lanes.piece(A), 100.0, 0.0, pc[0], pc[1])
	S.sp.foreign("player_car", pk[0], pk[1], pc[0], pc[1], 0.0)
	var bus := _body(166, "bus", A, 100.0 - 18.9, 0.0, true, 1.76)
	var gap := 2.0 * Space.E_M + Shift.GAP_M
	var c269 := _body(269, "car", A, 0.0, 0.0)
	c269.u = float(bus.u) - float(bus.hl) - float(c269.hl) - gap
	var c253 := _body(253, "car", A, 0.0, 0.0)
	c253.u = float(c269.u) - float(c269.hl) - float(c253.hl) - gap
	var c268 := _body(268, "car", B, 40.0, 6.0, false)
	for a: Dictionary in [c269, c253, c268]:
		a.s0 = a.u
	var cast := [bus, c269, c253, c268]
	t.ok(_enter(S, cast), "the ITO cast is put down")
	var r := _run(S, cast, pk[2], 30.0)
	for a: Dictionary in cast:
		print("    " + _row(S, a))
	print("    %s; %d ticks with an L or C break (%s), pose bound worst margin %.3f m (%s), at most %d corners past every corridor, %d ticks with boxes meeting (%s)" % [
		S.stats, r.bad, r.first, r.out, r.get("worst_at", ""), r.get("past", 0), r.meet, r.first_meet])
	print("    the bus claimed beyond its two lanes: %s; on %s after its change: %s" % [bus.get("wide", []), far, S.sp.on(far) if far != "" else []])
	if far != "":
		t.ok(not (bus.get("wide", []) as Array).is_empty() and str(bus.wide[0]).begins_with(far) and S.sp.on(far).all(func(x: Array) -> bool: return not Space.same(x[2], 166)),
			"three lanes: the bus's change claims the stretch of the far lane its nose swings over and gives it back (%s)" % [bus.get("wide", [])])
	t.ok(float(bus.grant) < 1.0 and float(bus.done) <= DUE_S, "the bus is granted the lane beside and ends its change within %d s (granted %.2f s, done %.2f s)" % [int(DUE_S), bus.grant, bus.done])
	t.ok(int(bus.stops) == 0, "the bus never stops on its curve (%d ticks stood)" % bus.stops)
	for a: Dictionary in [c269, c253, c268]:
		t.ok(float(a.moved_at) <= DUE_S, "the %s %s behind the bus moves again within %d s (%.2f s)" % [a.kind, a.id, int(DUE_S), a.moved_at])
	t.ok(int(r.bad) == 0, "invariants L and C hold every tick (%d broken: %s)" % [r.bad, r.first])
	t.ok(float(r.out) >= -1e-3 and int(r.meet) == 0, "no drawn corner in a corridor where the body owns no span (worst margin %.3f m) and none meets another or the parked car (%d: %s)" % [r.out, r.meet, r.first_meet])
	# (P2-1154) the bus's curve runs inside the band of both lanes its change holds: never clamped
	var ls: Dictionary = S.sp.lat_stats
	print("    sideways offsets: largest %.3f m, largest bound %.3f m, clamps %d" % [float(ls.ofsMax), float(ls.boundMax), int(ls.clamps)])
	t.ok(int(ls.clamps) == 0 and float(ls.ofsMax) > 2.0, "the lane change curve stays inside the band of both lanes (largest offset %.3f m, bound %.3f m, clamps %d)" % [float(ls.ofsMax), float(ls.boundMax), int(ls.clamps)])


## Acceptance 1b: the frame f:s1842.3 car (P2-1093 notes on P2-1096, seed 9, car 295). A bus stood at a stop on
## f:s1842.3:0; car 295 behind it noses out to f:s1842.4:0 at a crawl (held under 1.5 m/s on its curve), a car close
## behind it on f:s1842.3:0 comes up beside it on the side it leaves once the curve has taken its box out of that
## lane, and a car stood on f:s1842.4:0 behind waits for it. Car 295 never stops on its curve and ends it within 20 s;
## both cars behind move again; L and C, the pose bound and no boxes meeting every tick.
func test_frame_car_nosed_out_goes_on() -> void:
	var A := "f:s1842.3:0"
	var B := "f:s1842.4:0"
	var lanes := _road(O + Vector3(300, 0, 0), A, B)
	var S: RefCounted = Shift.new(Space.new(lanes))
	var stop := _body("bus_stop", "bus", A, 100.0, 0.0, false)
	stop.vmax = 0.0
	var x := _body(295, "car", A, 0.0, 1.5, true, 1.5)
	x.u = 100.0 - float(stop.hl) - float(x.hl) - 2.0 * Space.E_M - 8.0
	var y := _body(301, "car", A, 0.0, 1.5, false)
	y.u = float(x.u) - float(x.hl) - float(y.hl) - 2.0 * Space.E_M - 1.0
	var z := _body(302, "car", B, float(x.u) - 15.0, 0.0, false)
	for a: Dictionary in [x, y, z]:
		a.s0 = a.u
	var cast := [stop, x, y, z]
	t.ok(_enter(S, cast), "the frame cast is put down")
	var beside := {"n": 0, "at": INF}
	var watch := func(now: float) -> bool:
		if S.changing(295):
			var bx: Dictionary = S.sp.bodies[295]
			var by: Dictionary = S.sp.bodies[301]
			# the car behind on the lane it leaves reaches past its rear: beside it
			if _along(S, y) + float(y.hl) > _along(S, x) - float(x.hl) and str(by.route[0]) == A and float(bx.get("lat", 0.0)) < 0.0:
				beside.n = int(beside.n) + 1
				beside.at = minf(float(beside.at), now)
		return false
	var r := _run(S, cast, PackedVector2Array(), 30.0, watch)
	for a: Dictionary in cast:
		print("    " + _row(S, a))
	print("    car 301 beside car 295 on its curve for %d ticks from %.2f s; %s; %d L or C breaks (%s), pose bound worst margin %.3f m, at most %d corners past every corridor, %d ticks with boxes meeting (%s)" % [
		beside.n, beside.at, S.stats, r.bad, r.first, r.out, r.get("past", 0), r.meet, r.first_meet])
	t.ok(float(x.grant) < 1.0 and float(x.done) <= DUE_S, "car 295 is granted the lane beside and ends its change within %d s (granted %.2f s, done %.2f s)" % [int(DUE_S), x.grant, x.done])
	t.ok(int(beside.n) > 0, "a body comes up beside it on the side it leaves while its curve runs (%d ticks)" % beside.n)
	t.ok(int(x.stops) == 0, "car 295 never stops on its curve (%d ticks stood)" % x.stops)
	for a: Dictionary in [y, z]:
		t.ok(float(a.moved_at) <= DUE_S, "the car %s behind it moves again within %d s (%.2f s)" % [a.id, int(DUE_S), a.moved_at])
	t.ok(int(r.bad) == 0, "invariants L and C hold every tick (%d broken: %s)" % [r.bad, r.first])
	t.ok(float(r.out) >= -1e-3 and int(r.meet) == 0, "no drawn corner in a corridor where the body owns no span (worst margin %.3f m) and none meets another (%d: %s)" % [r.out, r.meet, r.first_meet])


## Acceptance 2a: two cars in the two lanes, one a little ahead, each asking for the other's lane in one tick, in both
## orders, standing and at 5 m/s: the one ahead is granted, the other is refused naming it and goes on in its lane.
## Side by side exactly, both are refused (neither has the room), each naming the other.
func test_two_ask_for_each_others_lane() -> void:
	var A := "s9003.1:0"
	var B := "s9003.2:0"
	var lanes := _road(O + Vector3(600, 0, 0), A, B)
	for w: Array in [[0.0, 7.0], [5.0, 12.0]]:
		for first: int in [1, 2]:
			var S: RefCounted = Shift.new(Space.new(lanes))
			var p := _body(1, "car", A, 60.0, float(w[0]), false)
			var q := _body(2, "car", B, 60.0 - float(w[1]), float(w[0]), false)
			var cast := [p, q]
			t.ok(_enter(S, cast), "the two are put down")
			for a: Dictionary in cast:
				var b: Dictionary = S.sp.bodies[a.id]
				var v := float(a.v)
				S.sp.reach_most(a.id, float(b.u) + float(a.hl) + Space.E_M + v * v / (2.0 * float(a.dec)) + Shift.GAP_M)
			var asks := {}
			for id: int in ([1, 2] if first == 1 else [2, 1]):
				asks[id] = S.ask(id, B if id == 1 else A)
			var ok1 := bool(asks[1].ok)
			var ok2 := bool(asks[2].ok)
			var r := _run(S, cast, PackedVector2Array(), 10.0)
			var qb: Dictionary = S.sp.bodies[2]
			print("    speed %.0f, car 2 %.0f m behind, car %d asks first: car 1 %s, car 2 %s; after 10 s %s | %s; %d L or C breaks, %d ticks meeting" % [
				w[0], w[1], first, asks[1], asks[2], _row(S, p), _row(S, q), r.bad, r.meet])
			t.ok(ok1 and not ok2 and Space.same(asks[2].get("by"), 1), "speed %.0f, car %d first: the car ahead is granted, the other refused naming it (%s)" % [w[0], first, asks[2]])
			t.ok(str(qb.route[0]) == B and not S.changing(2) and float(S.sp.bodies[2].u) > 60.0 - float(w[1]) + 3.0, "speed %.0f, car %d first: the refused car goes on in its lane (%.1f m)" % [w[0], first, float(qb.u)])
			t.ok(int(r.bad) == 0 and int(r.meet) == 0 and float(p.done) < 10.0, "speed %.0f, car %d first: the granted change ends (%.2f s), L and C hold (%d), no boxes meet (%d)" % [w[0], first, p.done, r.bad, r.meet])
	var S2: RefCounted = Shift.new(Space.new(lanes))
	S2.sp.enter(1, PackedStringArray([A]), 60.0, 2.2, 0.9)
	S2.sp.enter(2, PackedStringArray([B]), 60.0, 2.2, 0.9)
	var e1: Dictionary = S2.ask(1, B)
	var e2: Dictionary = S2.ask(2, A)
	t.ok(not bool(e1.ok) and not bool(e2.ok) and Space.same(e1.get("by"), 2) and Space.same(e2.get("by"), 1), "side by side exactly both are refused, each naming the other (%s, %s)" % [e1, e2])


## Acceptance 2b: a one lane road 3.0 m wide, a car parked 1.2 m left of its middle (no room to pass inside the lane,
## no lane beside): the car coming up behind queues behind it and names it as its blocker; the car behind that queues
## behind the first and names it. On a 4.5 m lane the same car passes inside its lane (the ledger's foreign pass).
## The cost of an ask printed with the load.
func test_one_lane_queue_names_the_parked_car() -> void:
	var lanes := _road(O + Vector3(900, 0, 0), "s9004.1:0", "", 3.0)
	var S: RefCounted = Shift.new(Space.new(lanes))
	var pc: Array = SpaceTest._size("car", 2)
	var pk := _parked(lanes.piece("s9004.1:0"), 100.0, 1.2, pc[0], pc[1])
	S.sp.foreign("parked", pk[0], pk[1], pc[0], pc[1], 0.0)
	var c1 := _body(1, "car", "s9004.1:0", 60.0, 8.0)
	var c2 := _body(2, "car", "s9004.1:0", 45.0, 8.0)
	var cast := [c1, c2]
	t.ok(_enter(S, cast), "the two cars are put down")
	var r := _run(S, cast, pk[2], 15.0)
	var d1: Dictionary = S.decide(1)
	var d2: Dictionary = S.decide(2)
	var rm: Dictionary = S.sp.room(1)
	var gap1 := float(rm.m)
	print("    3.0 m lane: %s | %s; car 1 decides %s, car 2 %s; room of car 1 %s; %d L or C breaks, %d meeting" % [_row(S, c1), _row(S, c2), d1, d2, rm, r.bad, r.meet])
	t.ok(str(d1.act) == "queue" and str(d1.by) == "parked" and str(rm.get("by")) == "parked" and float(c1.v) < 0.05 and gap1 < 2.5,
		"car 1 queues behind the parked car and names it as its blocker (%s, %.2f m short of it)" % [d1.act, gap1])
	t.ok(Space.same(d2.by, 1) and float(c2.v) < 0.05, "car 2 queues behind car 1 and names it (%s by %s)" % [d2.act, d2.by])
	t.ok(int(r.bad) == 0 and int(r.meet) == 0, "L and C hold and no boxes meet (%d, %d)" % [r.bad, r.meet])
	# a 4.5 m lane: the ledger's pass inside the lane
	var wide := _road(O + Vector3(1200, 0, 0), "s9005.1:0", "", 4.5)
	var S3: RefCounted = Shift.new(Space.new(wide))
	var pk3 := _parked(wide.piece("s9005.1:0"), 100.0, 1.2, pc[0], pc[1])
	S3.sp.foreign("parked", pk3[0], pk3[1], pc[0], pc[1], 0.0)
	var c3 := _body(1, "car", "s9005.1:0", 60.0, 8.0)
	_enter(S3, [c3])
	var r3: Dictionary = S3.sp.reach(1, 60.0 + float(c3.hl) + 60.0)
	print("    4.5 m lane: claim past the parked car %s, decide %s" % [r3, S3.decide(1)])
	t.ok(bool(r3.ok) and (r3.get("pass", {}) as Dictionary).has("s9005.1:0") and str(S3.decide(1).act) == "go", "on a 4.5 m lane it passes the parked car inside its lane (%s)" % [r3])
	# the cost of an ask: a car asking for the lane beside among 20 bodies on the two lane road
	var two := _road(O + Vector3(1500, 0, 0), "s9006.1:0", "s9006.2:0")
	var S4: RefCounted = Shift.new(Space.new(two))
	for i in 20:
		S4.sp.enter(10 + i, PackedStringArray(["s9006.1:0" if i % 2 == 0 else "s9006.2:0"]), 10.0 + 20.0 * i, 2.2, 0.9)
	var n := 2000
	var granted := 0
	var t0 := Time.get_ticks_usec()
	for k in n:
		S4.sp.enter(1, PackedStringArray(["s9006.1:0"]), 20.0 + float(k % 360), 2.2, 0.9)
		var ar: Dictionary = S4.ask(1, "s9006.2:0")
		if bool(ar.ok):
			granted += 1
		S4.leave(1)
	var us := float(Time.get_ticks_usec() - t0) / float(n)
	print("    cost: one enter, ask and leave %.1f us (asks alone %.1f us, %d of %d granted) among 20 bodies (load %s)" % [us, float(S4.stats.ask_us) / float(S4.stats.asks), granted, n, ConfTest._load()])
	t.ok(float(S4.stats.ask_us) / float(S4.stats.asks) < 1000.0, "one ask costs under 1 ms (%.1f us, load %s)" % [float(S4.stats.ask_us) / float(S4.stats.asks), ConfTest._load()])


## (P2-1155) A lane change across pieces the ledger takes off the route behind (Space.release starts the route metres
## again at the new first piece, `based`): two lanes made of 6 m pieces, a car changes from one to the other at 8 m/s.
## The change ends within DUE_S (its curve read from the metres driven, not from route metres that start again), its
## lat ends on the new line, its bound is the lane's again, and it holds nothing of the old lane after (the CP soak of
## P2-1155: a two-wheeler's change never ended, its lat stood 3.24 m off its line and it held the old lane's junction
## path 30 s while it drove 200 m on).
func test_a_change_ends_across_released_pieces() -> void:
	var o := O + Vector3(1500, 0, 0)
	var list := []
	var n := 60
	for i in n:
		for side: Array in [["A", 0.0], ["B", -3.5]]:
			var id := "s9006.%d:%d" % [1 if side[0] == "A" else 2, i]
			var nx := ["s9006.%d:%d" % [1 if side[0] == "A" else 2, i + 1]] if i < n - 1 else []
			var bk := ["s9006.%d:%d" % [1 if side[0] == "A" else 2, i - 1]] if i > 0 else []
			list.append([id, "lane", SpaceTest._line(o, Vector3(float(side[1]), 0, -6.0 * i), Vector3(float(side[1]), 0, -6.0 * (i + 1)), 1), nx, bk])
	var lanes: RefCounted = SpaceTest.new()._made(list)
	Conf.build(lanes, ConfTest._all(lanes))
	var S: RefCounted = Shift.new(Space.new(lanes))
	var sp: RefCounted = S.sp
	var route := PackedStringArray()
	for i in range(0, 12):
		route.append("s9006.1:%d" % i)
	t.ok(bool(sp.enter(1, route, 40.0, 2.2, 0.9).ok), "a car put down on lane 1 at 40 m")
	S.speed(1, 8.0, 5.0)
	sp.reach_most(1, 40.0 + 2.2 + Space.E_M + 12.0)
	var r: Dictionary = S.ask(1, "s9006.2:6", 0.0)
	t.ok(bool(r.get("ok", false)), "its change to lane 2 is granted (%s)" % [r])
	var now := 0.0
	var done := INF
	var based_on := 0.0
	var lat_max := 0.0
	while now < DUE_S and S.changing(1):
		now += DT
		var b: Dictionary = sp.bodies[1]
		var rt: PackedStringArray = b.route
		var last: Dictionary = lanes.piece(rt[rt.size() - 1])
		var off: PackedFloat32Array = b.off
		if off[rt.size()] - float(b.u) < 40.0 and not (last.next as Array).is_empty():
			sp.extend_route(1, PackedStringArray([str(last.next[0])]))
		sp.reach_most(1, float(b.u) + 2.2 + Space.E_M + 8.0 * 8.0 / 10.0 + Shift.GAP_M)
		var free := maxf(0.0, float(b.front) - (float(b.u) + 2.2 + Space.E_M))
		sp.move(1, minf(8.0 * DT, free))
		sp.release(1)
		if S.changing(1):
			based_on = float(b.get("based", 0.0))
		if S.step(1) >= 1.0:
			done = now
		lat_max = maxf(lat_max, absf(float(b.get("lat", 0.0))))
		sp.slide(1, float(b.get("lat", 0.0)))
	var b1: Dictionary = sp.bodies[1]
	var old := 0
	for i in n:
		for s_: Array in sp.on("s9006.1:%d" % i):
			if Space.same(s_[2], 1):
				old += 1
	print("    the change ended at %.2f s, %.1f m of route taken off behind while it ran, lat %.2f at most then %.2f, bound %s, old lane spans %d" % [
		done, based_on, lat_max, float(b1.get("lat", 0.0)), sp.bound(1), old])
	t.ok(based_on > 0.0, "the ledger took pieces off the route behind while the change ran (%.1f m)" % based_on)
	t.ok(done < DUE_S and not S.changing(1), "the change ends within %.0f s (%.2f s)" % [DUE_S, done])
	t.ok(absf(float(b1.get("lat", 0.0))) < 1e-3 and not b1.has("cband") and old == 0, "its lat is back on the new line (%.3f), its bound is the lane's, and it holds nothing of the old lane (%d spans)" % [float(b1.get("lat", 0.0)), old])
	t.ok(sp.violations().is_empty(), "L, C and B hold (%s)" % [sp.violations().slice(0, 2)])
