## (P2-1135) The ring's density near a saturated junction (game/ai/traffic_jx_density.gd): the saturation rule, the
## lanes upstream of a cluster's approaches, the spawn's hold with its latch and keep share, ring.json's numbers, and on
## the made four approach site of test_traffic_junction.gd (saturated by design: a main lane every 2.6 s) the longest
## wait with the hold against without it. Pure.
extends RefCounted

const Density := preload("res://ai/traffic_jx_density.gd")
const Space := preload("res://ai/traffic_space.gd")
const Junction := preload("res://ai/traffic_junction.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")
const JxTest := preload("res://tests/test_traffic_junction.gd")
const Live := preload("res://ai/traffic_live.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")

var t
var tree: SceneTree


func test_saturated_rule() -> void:
	var d := Density.conf({})
	t.ok(not Density.saturated(3, 0, 0.0, d), "fewer than min_asks asks is never saturated by rate")
	t.ok(Density.saturated(14, 9, 0.0, d), "13.5 asks against 9 grants a minute (the frame) is saturated")
	t.ok(not Density.saturated(10, 10, 0.0, d) and not Density.saturated(11, 10, 0.0, d), "asks within ratio 1.1 of grants is not")
	t.ok(Density.saturated(0, 0, 12.0, d) and not Density.saturated(0, 0, 11.9, d), "a request waiting wait_s (12 s) is")
	var s := Density.since(PackedFloat32Array([1.0, 5.0, 9.0, 30.0]), 5.0)
	t.ok(s == PackedFloat32Array([5.0, 9.0, 30.0]), "the window keeps the times at or after its start (%s)" % [s])


func test_ring_json_numbers() -> void:
	var c: Dictionary = (Live.cfg() as Dictionary).duplicate(true)
	var d := Density.conf(c)
	t.ok(float(d.up_m) > 0.0 and float(d.win_s) > 0.0 and float(d.ratio) >= 1.0 and float(d.keep) >= 0.0 and float(d.keep) <= 1.0,
		"ring.json junction.density is set (%s)" % [d])
	t.ok(Live.problems(c, Bodies.kinds()).is_empty(), "ring.json has no problems (%s)" % [Live.problems(c, Bodies.kinds())])
	c.junction.density = {"up_m": -1, "keep": 2.0}
	var bad: Array = Live.problems(c, Bodies.kinds())
	t.ok(bad.has("junction.density.up_m is not a number 0 or more") and bad.has("junction.density.keep is over 1"), "bad numbers are ring.json problems (%s)" % [bad])


## A chain of three 60 m lanes into a path, a side lane into the middle one: up_m 100 takes the approach and the lanes
## whose end lies under 100 m from the line.
func test_upstream_walk() -> void:
	var o := SpaceTest.O + Vector3(9000, 0, 0)
	var lanes: RefCounted = SpaceTest.new()._made([
		["L0", "lane", SpaceTest._line(o, Vector3(0, 0, 180), Vector3(0, 0, 120)), ["L1"], []],
		["L1", "lane", SpaceTest._line(o, Vector3(0, 0, 120), Vector3(0, 0, 60)), ["L2"], ["L0", "S"]],
		["S", "lane", SpaceTest._line(o, Vector3(-60, 0, 120), Vector3(0, 0, 120)), ["L1"], []],
		["L2", "lane", SpaceTest._line(o, Vector3(0, 0, 60), Vector3(0, 0, 0)), ["P"], ["L1"]],
		["P", "path", SpaceTest._line(o, Vector3(0, 0, 0), Vector3(0, 0, -20)), [], ["L2"]]])
	var up := Density.upstream(lanes, ["L2"], 100.0)
	var ids := up.keys()
	ids.sort()
	t.ok(ids == ["L1", "L2"], "up 100 m: the approach and the lane before it (%s)" % [up])
	up = Density.upstream(lanes, ["L2"], 150.0)
	ids = up.keys()
	ids.sort()
	t.ok(ids == ["L0", "L1", "L2", "S"] and is_equal_approx(float(up.L0), 120.0), "up 150 m: both lanes into L1 too, L0's end 120 m back (%s)" % [up])


## update() on a junction with made counts: a saturated cluster holds its approach's upstream lanes until hold_s after
## it stops being saturated; holds() counts each refusal; keep lets that share of draws through.
func test_update_and_hold() -> void:
	var o := SpaceTest.O + Vector3(9500, 0, 0)
	var lanes: RefCounted = SpaceTest.new()._made([
		["A", "lane", SpaceTest._line(o, Vector3(0, 0, 60), Vector3(0, 0, 0)), ["P"], []],
		["P", "path", SpaceTest._line(o, Vector3(0, 0, 0), Vector3(0, 0, -20)), ["X"], ["A"]],
		["X", "lane", SpaceTest._line(o, Vector3(0, 0, -20), Vector3(0, 0, -80)), [], ["P"]]])
	var J: RefCounted = Junction.new(Space.new(lanes))
	var d := Density.conf({})
	J.ap = {"A": {"cluster": "P"}}
	var asks := PackedFloat32Array()
	for i in 14:
		asks.append(float(i) * 4.0)
	J.times = {"P": {"asks": asks, "grants": PackedFloat32Array([2.0, 9.0, 16.0, 23.0, 30.0, 37.0, 44.0, 51.0, 58.0])}}
	var ls := {}
	Density.update(J, lanes, ls, 60.0, d)
	t.ok((ls.dense.pieces as Dictionary).has("A") and not (ls.dense.pieces as Dictionary).has("X"), "saturated: its approach is held, its exit is not (%s)" % [ls.dense.pieces])
	var e: Dictionary = ls.dense.clusters.P
	t.ok(is_equal_approx(float(e.asksPerMin), 14.0) and is_equal_approx(float(e.grantsPerMin), 9.0), "asks and grants a minute over the window (%s)" % [e])
	t.ok(Density.holds(ls, "A", 0.5, 0.0) and not Density.holds(ls, "X", 0.5, 0.0) and int(ls.dense.held) == 1, "the spawn is refused on A, not on X; one counted")
	var kept := 0
	for i in 1000:
		kept += 0 if Density.holds(ls, "A", (float(i) + 0.5) / 1000.0, 0.25) else 1
	t.ok(kept > 200 and kept < 300, "keep 0.25 lets about a quarter through (%d of 1000)" % kept)
	# no new asks: grants catch up, the latch holds hold_s (20 s) after the last saturated update, then frees A
	J.times.P.asks = PackedFloat32Array()
	J.times.P.grants = PackedFloat32Array([61.0])
	Density.update(J, lanes, ls, 75.0, d)
	t.ok((ls.dense.pieces as Dictionary).has("A"), "15 s after: still held (the latch)")
	Density.update(J, lanes, ls, 81.0, d)
	t.ok(not (ls.dense.pieces as Dictionary).has("A") and not Density.holds(ls, "A", 0.5, 0.0), "21 s after: free again")
	var sm: Array = Density.summary(ls, 81.0)
	t.ok(sm.size() == 1 and not bool(sm[0].on) and int(sm[0].held) > 0, "the summary keeps a cluster that held bodies back (%s)" % [sm])


## On the made four approach site (two lanes each way of one class crossing a road of the same class, as at the frame
## f:jf4962/63 where every approach is trunk, so plain time order; a main lane every 2.6 s, a cross lane every 5 s:
## saturated by design) seeds 0 to 5: the ring's density hold cuts the longest a body stands on its approach from its
## arrival to its grant against no hold, and W, L and C hold every tick with it.
func test_density_shortens_the_queue_at_a_saturated_site() -> void:
	var jt: RefCounted = JxTest.new()
	jt.t = t
	var lanes: RefCounted = jt.four_way("trunk", "trunk")
	var d := Density.conf(Live.cfg())
	var ok := 0
	var inv := 0
	for seed in 6:
		var a: Dictionary = jt._four(lanes, seed, Junction.CAP_S, false)
		var b: Dictionary = jt._four(lanes, seed, Junction.CAP_S, true, d)
		print("    seed %d: no hold: arrived %d, through %d, longest stand on the approach %.1f s (request %.1f s); density hold: arrived %d, held back %d, through %d, longest stand %.1f s (request %.1f s); W broken %d ticks, L or C %d %s (load %s)" % [
			seed, int(a.arrived), int(a.through), float(a.dwellMax), float(a.waitMax), int(b.arrived), int(b.held), int(b.through), float(b.dwellMax), float(b.waitMax),
			int(b.w), int(b.lc), b.first, load("res://tests/test_traffic_conflicts.gd")._load()])
		ok += 1 if int(b.held) > 0 and float(b.dwellMax) < float(a.dwellMax) else 0
		inv += 1 if int(b.w) == 0 and int(b.lc) == 0 else 0
	t.ok(ok == 6, "the hold holds arrivals back and cuts the longest stand on an approach (%d of 6 seeds)" % ok)
	t.ok(inv == 6, "W, L and C hold every tick with the hold (%d of 6 seeds)" % inv)
