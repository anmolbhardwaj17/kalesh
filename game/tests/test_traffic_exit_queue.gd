## (P2-1153) The exit queue rule of the junction ledger (game/ai/traffic_junction.gd serve, exit_q: don't block the
## box): a request refused only by the queue on its own exit (L on a piece after its last path) holds no later request
## by order. Built for P2-1138 (attempt 2) and landed alone, without the apart rule of traffic_follow.gd. Pure.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Junction := preload("res://ai/traffic_junction.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")
const ConfTest := preload("res://tests/test_traffic_conflicts.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")

var t
var tree: SceneTree


## Two paths crossing square on a made site: A (60 m) -> PA (path, 40 m south) -> XA, and B (50 m) -> PB (path, 20 m
## east, over PA at its fifth metre) -> XB.
func cross_site() -> RefCounted:
	var o := SpaceTest.O + Vector3(9900, 0, 0)
	var lanes: RefCounted = SpaceTest.new()._made([
		["A", "lane", SpaceTest._line(o, Vector3(0, 0, 60), Vector3(0, 0, 0)), ["PA"], []],
		["PA", "path", SpaceTest._line(o, Vector3(0, 0, 0), Vector3(0, 0, -40), 4), ["XA"], ["A"]],
		["XA", "lane", SpaceTest._line(o, Vector3(0, 0, -40), Vector3(0, 0, -100)), [], ["PA"]],
		["B", "lane", SpaceTest._line(o, Vector3(-60, 0, -5), Vector3(-10, 0, -5)), ["PB"], []],
		["PB", "path", SpaceTest._line(o, Vector3(-10, 0, -5), Vector3(10, 0, -5)), ["XB"], ["B"]],
		["XB", "lane", SpaceTest._line(o, Vector3(10, 0, -5), Vector3(70, 0, -5)), [], ["PB"]]])
	Conf.build(lanes, ConfTest._all(lanes))
	return lanes


## Puts car `id` on `route` with its front `short` metres before the end of route[0].
func _car(sp: RefCounted, id: int, route: Array, short: float) -> bool:
	var size := SpaceTest._size("car", id)
	var u := float(sp.lanes.piece(str(route[0])).length) - short - float(size[0]) - Space.E_M
	return bool(sp.enter(id, PackedStringArray(route), u, float(size[0]), float(size[1])).ok)


## Car 1 asks for PA first and its exit XA is taken (a car standing there); car 2 then asks for PB, which crosses PA,
## and is granted at once (before the rule it waited by order behind car 1 for as long as the exit queue stood). Once
## the exit frees car 1 waits by C for car 2 on the crossing, and L and C hold throughout.
func test_an_exit_queue_holds_no_crossing_request_by_order() -> void:
	var lanes := cross_site()
	var sp: RefCounted = Space.new(lanes)
	var J: RefCounted = Junction.new(sp)
	t.ok(_car(sp, 9, ["XA"], 50.0), "a car stands at the start of XA (the queue on car 1's exit)")
	t.ok(_car(sp, 1, ["A", "PA", "XA"], 8.0) and _car(sp, 2, ["B", "PB", "XB"], 8.0), "cars 1 and 2 put down short of their lines")
	J.reach(1, 1e9, 0.0)
	J.serve(0.0)
	var q1: Dictionary = J.reqs.get(1, {})
	t.ok(not J.held.has(1) and str(q1.get("why", "")) == "L" and Space.same(q1.get("by"), 9), "car 1 is refused by the car on its exit (%s)" % [q1])
	J.reach(2, 1e9, 1.0)
	J.serve(1.0)
	t.ok(J.held.has(2), "car 2, asking later for the crossing path, is granted at once, not held by order behind car 1 (%s)" % [J.reqs.get(2, {})])
	t.ok(sp.violations().is_empty(), "L and C hold (%s)" % [sp.violations()])
	sp.drop(9)
	J.reach(1, 1e9, 2.0)
	J.serve(2.0)
	var q1b: Dictionary = J.reqs.get(1, {})
	t.ok(not J.held.has(1) and str(q1b.get("why", "")) == "C" and Space.same(q1b.get("by"), 2), "with its exit free car 1 waits by C for car 2 on the crossing (%s)" % [q1b])
	t.ok(sp.violations().is_empty(), "L and C still hold (%s)" % [sp.violations()])


## exit_q itself: L after the last path is the exit queue; L on the path, C anywhere, or no refusal is not.
func test_exit_q_reads_the_refusal() -> void:
	var sp: RefCounted = Space.new(cross_site())
	var J: RefCounted = Junction.new(sp)
	var b := {"route": PackedStringArray(["A", "PA", "XA"])}
	t.ok(J.exit_q(b, 1, {"why": "L", "piece": "XA"}), "L on the exit piece is the exit queue")
	t.ok(not J.exit_q(b, 1, {"why": "L", "piece": "PA"}), "L on the path is not")
	t.ok(not J.exit_q(b, 1, {"why": "C", "piece": "XA"}), "C on the exit is not")
	t.ok(not J.exit_q(b, 1, {"ok": true}), "no refusal is not")
