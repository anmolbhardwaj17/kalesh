## (P2-1155, built for P2-1138) The apart rule of the space ledger (traffic_follow.gd apart) on the frame junction
## cluster f:jf4962/63 (the Ring Road at the ISBT), a made site of its real lines (fixtures/frame_jf4962_cluster.json,
## read from the city tiles): which of its movements the junction ledger (traffic_junction.gd on traffic_space.gd) lets
## run together, against which share space by their bands; the capacity ceiling with every approach saturated; and a
## body slid sideways toward the other lane (its offset band, P2-1154) is never run together with it. Driven by the
## kinematic driver of test_traffic_junction.gd. The exit queue rule's test is test_traffic_exit_queue.gd. Pure.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Junction := preload("res://ai/traffic_junction.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Follow := preload("res://ai/traffic_follow.gd")
const JTest := preload("res://tests/test_traffic_junction.gd")

var t
var tree: SceneTree

const DT := 1.0 / 60.0
## The driver (asks, serves, moves, releases) and the wait graph of test_traffic_junction.gd.
var _drv: RefCounted = JTest.new()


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
## (P2-1155) The made site's capacity ceiling the apart rule reached on branch task/P2-1138-frame-junction-capacity
## (8.7 grants a minute before it), grants a minute.
const CEIL_MIN := 20.0
## (P2-1155) How far a slid body stands off its lane's line toward the other lane: the lane's edge (3.5 m lanes), metres.
const SLID_M := 1.75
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
## first holds its reservation), follow, why (what refuses the second), lc}. (P2-1155) `slid` {id: offset (left +)}
## stands a body that far off its line before it asks (as mid lane change: its bound is the band of both lanes), and
## `slid_after` once the first is served, before the second asks.
func _frame_pair(lanes: RefCounted, ra: Array, rb: Array, ka: String, kb: String, slid := {}, slid_after := {}) -> Dictionary:
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	var routes := [ra, rb]
	var kinds := [ka, kb]
	for i in 2:
		var size := SpaceTest._size(kinds[i], i + 1)
		var line := float(lanes.piece(str(routes[i][0])).length)
		if not bool(sp.enter(i + 1, PackedStringArray(routes[i]), line - 20.0 - float(size[0]), float(size[0]), float(size[1])).ok):
			return {"put": false}
	for id: int in slid:
		_slide(sp, id, float(slid[id]))
	J.reach(1, 1e9, 0.0)
	J.serve(0.0)
	for id: int in slid_after:
		_slide(sp, id, float(slid_after[id]))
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
		for g: Variant in _drv.call("_tick", J, cast, now):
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
			out.loop = _drv.call("_loop", J, cast)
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
		ok_rate += 1 if per_min >= CEIL_MIN else 0
		ok_inv += 1 if int(r.w) == 0 and int(r.lc) == 0 and str(r.loop) == "" else 0
	print("    two saturated seeds in %.1f s (load %s)" % [(Time.get_ticks_msec() - t0) / 1000.0, ConfTest._load()])
	t.ok(ok_rate == 2, "the capacity ceiling is at least %.1f a minute (8.7 before the apart rule; %d of 2 seeds)" % [CEIL_MIN, ok_rate])
	t.ok(ok_inv == 2, "W, L and C hold and no loop of waits forms, saturated (%d of 2 seeds)" % ok_inv)


# ---- (P2-1155) the apart rule reads the offset band ----------------------------------------------------------------

## Body `id` slides to offset `ofs` (left +) off its line, with the band of both lanes as its bound (a lane change's
## cband, traffic_shift.gd), so Space.slide keeps it there.
static func _slide(sp: RefCounted, id: int, ofs: float) -> float:
	(sp.bodies[id] as Dictionary)["cband"] = Vector2(-absf(ofs), absf(ofs))
	return float(sp.slide(id, ofs))


## The sides of the first pair apart (Follow.apart) between a path of route ra and a path of route rb: [side (rb's
## line from ra's: +1 left), qside (ra's from rb's), gap], or [] when they have none.
static func _apart_sides(sp: RefCounted, ra: Array, rb: Array) -> Array:
	for pid: String in ra:
		if not Junction.is_path(sp.lanes.piece(pid)):
			continue
		for c: Dictionary in Conf.of(sp.lanes.piece(pid)):
			if not rb.has(str(c.q)) or not Junction.is_path(sp.lanes.piece(str(c.q))):
				continue
			var ap: Dictionary = Follow.apart(sp, pid, c)
			if not ap.is_empty():
				return [float(ap.side), float(ap.qside), float(ap.gap)]
	return []


## (P2-1155) Acceptance 1: the apart rule compares offset bands, never bare half widths. Two cars on the frame's Ring
## Road lanes side by side (f:jf4963.4 and .5, lines 3.5 m apart) run together centred; with either one slid SLID_M
## toward the other (its band 0.87 + 1.75 m; before it asks, or the first after its grant) the second is not granted
## while the first holds its reservation; and two
## granted centred, then one slid toward the other, break invariant C.
func test_a_body_slid_toward_the_lane_beside_is_not_run_together() -> void:
	var lanes := frame_site()
	var A: Array = FRAME_MOVES["f:jf4963.4"]
	var B: Array = FRAME_MOVES["f:jf4963.5"]
	var sides := _apart_sides(Space.new(lanes), A, B)
	t.ok(not sides.is_empty(), "the two Ring Road lanes' paths are a pair apart (lines never meet): %s" % [sides])
	if sides.is_empty():
		return
	var to_b := float(sides[0]) * SLID_M
	var to_a := float(sides[1]) * SLID_M
	var c0 := _frame_pair(lanes, A, B, "car", "car")
	t.ok(bool(c0.get("first", false)) and bool(c0.get("second", false)) and int(c0.get("lc", -1)) == 0, "centred, the two cars run together (%s)" % [c0])
	var c1 := _frame_pair(lanes, A, B, "car", "car", {2: to_a})
	t.ok(bool(c1.get("first", false)) and not bool(c1.get("second", false)), "the second slid %.2f m toward the first is not run together (%s)" % [SLID_M, c1])
	var c2 := _frame_pair(lanes, A, B, "car", "car", {1: to_b})
	t.ok(bool(c2.get("first", false)) and not bool(c2.get("second", false)), "beside the first slid %.2f m toward it the second is not run together (%s)" % [SLID_M, c2])
	var c3 := _frame_pair(lanes, B, A, "car", "car", {}, {1: to_a})
	t.ok(bool(c3.get("first", false)) and not bool(c3.get("second", false)), "the other order: beside a first that slid toward it after its grant the second waits (%s)" % [c3])
	# both granted centred, then one slides over: invariant C names the pair
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	for i in 2:
		var size := SpaceTest._size("car", i + 1)
		var r: Array = [A, B][i]
		sp.enter(i + 1, PackedStringArray(r), float(lanes.piece(str(r[0])).length) - 20.0 - float(size[0]), float(size[0]), float(size[1]))
	J.reach(1, 1e9, 0.0)
	J.serve(0.0)
	J.reach(2, 1e9, 1.0)
	J.serve(1.0)
	t.ok(J.held.has(1) and J.held.has(2) and sp.violations().is_empty(), "both granted centred, no break (%s)" % [sp.violations().slice(0, 2)])
	_slide(sp, 2, to_a)
	var br: Array = sp.violations().filter(func(v: String) -> bool: return v.begins_with("C "))
	t.ok(not br.is_empty(), "the second slid %.2f m toward the first breaks invariant C (%d breaks, %s)" % [SLID_M, br.size(), br.slice(0, 1)])
