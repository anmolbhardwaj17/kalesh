## A car nobody drives is a body the traffic sees (P2-576, owner note 2026-11-27: "the other traffic just pushes the
## car"): traffic_player.gd puts the player and every vehicle that is not the player into the traffic's bodies, a
## vehicle nobody drives as `still`, with its own collision box; the footprint scan (traffic_geo.gd) finds a still body
## in its way whichever way it faces (along the lane, facing the traffic, left across the lane), and the lane beside
## counts its full reach. An agent with no lane beside it (a narrow road) stays in the queue behind it. The run on the
## real street (the owner's view, 60 s of traffic past the car) is the scenario golden_pd01_empty_car.
extends RefCounted

const TG := preload("res://ai/traffic_geo.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const PlayerBodies := preload("res://ai/traffic_player.gd")

var t: RefCounted
var tree: SceneTree


## A body at (x, z) heading north (-Z), half length hl and half width hw.
func _body(x: float, z: float, hl := 2.0, hw := 0.9) -> Dictionary:
	return {"p": Vector3(x, 0.0, z), "f": Vector3(0, 0, -1), "l": Vector3(-1, 0, 0), "hl": hl, "hw": hw, "vis": true, "speed": 0.0}


## A still car (half extents of the default car) at (x, z) facing compass `deg` (0 north, 90 east).
func _parked(x: float, z: float, deg: float) -> Dictionary:
	var f := Vector3(sin(deg_to_rad(deg)), 0.0, -cos(deg_to_rad(deg)))
	return {"p": Vector3(x, 0.0, z), "f": f, "l": Vector3(f.z, 0.0, -f.x), "hl": 2.395, "hw": 0.95, "vis": true, "speed": 0.0, "still": true}


func _room(bodies: Array) -> Vector2:
	return TG.free_ahead(0, bodies, TG.grid(bodies, 24.0), 24.0)


func test_a_car_nobody_drives_is_in_the_way_whichever_way_it_faces() -> void:
	var along := _room([_body(0, 0), _parked(0, -14, 0)])
	t.near(along.x, 14.0 - 2.0 - 2.395 - TG.STILL_GAP_M, 1e-3, "a car left along the lane 14 m ahead: room to its rear bumper less the pull-out room (%.2f m)" % along.x)
	t.ok(int(along.y) == 1, "and it is the body that limits the room")
	var facing := _room([_body(0, 0), _parked(0, -14, 180)])
	t.near(facing.x, 14.0 - 2.0 - 2.395 - TG.STILL_GAP_M, 1e-3, "a car left facing the traffic is in the way too (%.2f m)" % facing.x)
	var moving := _parked(0, -14, 180)
	moving.erase("still")
	t.ok(is_inf(_room([_body(0, 0), moving]).x), "(a driven body coming the other way passes by: only a still one blocks)")
	var across := _room([_body(0, 0), _parked(0, -14, 90)])
	t.near(across.x, 14.0 - 2.0 - 0.95 - TG.STILL_GAP_M, 1e-3, "a car left across the lane: room to its near side (%.2f m)" % across.x)
	var beside := _room([_body(0, 0), _parked(3.3, -14, 0)])
	t.ok(is_inf(beside.x), "a car left in the next lane is not in the way")
	var nose := _room([_body(0, 0), _parked(2.6, -14, 60)])
	t.ok(not is_inf(nose.x), "a car in the next lane turned 60 degrees with its nose in this lane is (%.2f m)" % nose.x)


func test_the_lane_beside_counts_a_still_cars_full_reach() -> void:
	t.near(TG.side_reach(_body(0, 0), _parked(0, -10, 0)), 0.95, 1e-4, "along the lane it reaches its half width")
	t.near(TG.side_reach(_body(0, 0), _parked(0, -10, 90)), 2.395, 1e-4, "across the lane its half length")
	# a car left across the next lane, its middle 4 m to the left: the lane beside is not free beside it
	var across := [_body(0, 0), _parked(-4.0, -1.0, 90)]
	t.ok(not TG.side_free(0, across, TG.grid(across, 24.0), 24.0, 3.3, 6.0, 4.0), "no moving over into a lane a car stands across")
	var clear := [_body(0, 0), _parked(0, -6.0, 0)]
	t.ok(TG.side_free(0, clear, TG.grid(clear, 24.0), 24.0, 3.3, 6.0, 4.0), "the still car in line ahead does not close the lane beside")


func test_from_where_it_stops_the_pull_out_clears_the_car() -> void:
	# a scooter riding 0.6 m left of its lane's middle stops behind a car left in the lane, then moves over to the lane on
	# its right (3.3 m): from its new lane it stands 3.9 m to the left
	for run: Array in [[TG.GAP_M, false], [TG.GAP_M + TG.STILL_GAP_M, true]]:
		var room: float = run[0]
		var me := _body(-0.6, 0.0, 0.95, 0.3)
		me.merge({"lat": 3.9, "bias": 0.0, "from": "s1.2:0", "speed": 0.0, "k": {}})
		Habits._curve(me, 0.0)
		var car := _parked(0.0, -(room + 0.95 + 2.395), 0.0)
		t.ok(Habits._clears(me, car, room, -1.0) == bool(run[1]), "stopped %.1f m behind the car the pull-out %s it" % [room, "clears" if run[1] else "does not clear (the old stand-off)"])


## The traffic node as Habits.step reads it: no lane beside any piece (a narrow road).
class NarrowHost extends Node:
	const CELL_M := 24.0
	const ZONE_STUCK_S := 45.0
	var bodies: Array = []
	var grid: Dictionary = {}
	var now := 0.0
	var rng := RandomNumberGenerator.new()
	var audit := {"laneChanges": 0, "stuck": 0}
	var lanes := NoLanes.new()
	var horns := 0

	func sound_horn(_a: Dictionary, _why: String) -> void:
		horns += 1

	func _focus() -> Vector3:
		return Vector3.ZERO

	func lost(a: Dictionary, _why: String) -> void:
		a["dead"] = true


class NoLanes extends RefCounted:
	func piece(_id: String) -> Dictionary:
		return {}

	func closest_on(_id: String, _x: float, _y: float, _z: float, _r: float) -> Dictionary:
		return {}


func test_on_a_narrow_road_the_traffic_queues_behind_it() -> void:
	var host := NarrowHost.new()
	host.rng.seed = 7
	var a := _body(0, 0)
	a.merge({"k": {"horn": 1.0, "lane_change": true}, "piece": "s1.1:0", "from": "", "held": false, "wait": 0.0,
		"horn_at": 0.0, "horn_t": -99.0, "lc": 0.0, "s": 40.0, "speed": 0.0, "mode": "car", "id": 0})
	host.bodies = [a, _parked(0, -6.0, 0)]
	host.grid = TG.grid(host.bodies, 24.0)
	var p := {"kind": "lane", "length": 200.0}
	for n in 600:
		host.now += 1.0 / 60.0
		a.wait = float(a.wait) + 1.0 / 60.0
		Habits.step(host, a, 0, p, 1.0 / 60.0, 1, 10.0, true)
	t.ok(str(a.from) == "" and str(a.piece) == "s1.1:0", "with no lane beside it the agent stays in its lane (piece %s)" % a.piece)
	t.ok(int(host.audit.laneChanges) == 0, "no lane change")
	t.ok(host.horns >= 1, "it sounds its horn while it waits (%d)" % host.horns)
	t.ok(not a.has("dead"), "it is not taken out near the player")
	host.free()


## (P2-635) A scooter 0.6 m left of its lane's middle stopped behind a car left in the lane (the scan keeps STILL_GAP_M
## more, so it stands GAP_M + STILL_GAP_M back) and moving over to the lane on its right, keeping its place (0.6 m left
## of the new lane's middle): its pull-out is judged from the real bumper gap, so the car stops limiting its room. In the
## 2026-11-28 runs it stood there for the whole watch (the scan's room, 2 m short, said the corner would not clear).
func test_a_scooter_stopped_behind_a_still_car_pulls_out() -> void:
	var host := NarrowHost.new()
	var me := _body(-0.6, 0.0, 0.95, 0.3)
	me.merge({"lat": 3.9, "bias": 0.6, "from": "s1.2:0", "speed": 0.0, "k": {}})
	Habits._curve(me, 0.0)
	host.bodies = [me, _parked(0.0, -(TG.GAP_M + TG.STILL_GAP_M + 0.95 + 2.395), 0.0)]
	host.grid = TG.grid(host.bodies, 24.0)
	var fr := TG.free_ahead(0, host.bodies, host.grid, 24.0)
	t.ok(int(fr.y) == 1, "standing still, the car limits its room (%.2f m)" % fr.x)
	var ra: Vector2 = Habits.room_ahead(host, me, 0)
	t.ok(int(ra.y) != 1, "on its pull-out the car no longer does (room %.2f m, body %d)" % [ra.x, int(ra.y)])
	host.free()


## (P2-635) An e-rickshaw at 3.5 m/s behind a scooter slowing to the queue behind an empty car: with the car in its
## path it stops in the queue first (no look at the lane beside at speed); with no car it swings out past the scooter.
func test_the_queue_behind_a_still_car_does_not_swing_out_at_speed() -> void:
	for with_car: bool in [true, false]:
		var host := NarrowHost.new()
		host.rng.seed = 7
		var a := _body(0, 0, 1.42, 0.58)
		a.merge({"k": {"horn": 0.0, "lane_change": true}, "piece": "s1.1:0", "from": "", "held": false, "wait": 0.0,
			"horn_at": 0.0, "horn_t": -99.0, "lc": 0.0, "s": 40.0, "speed": 3.5, "mode": "car", "id": 0})
		var scooter := _body(0.6, -5.0, 0.95, 0.3)
		scooter.merge({"speed": 0.75, "k": {}})
		host.bodies = [a, scooter]
		if with_car:
			host.bodies.append(_parked(0, -11.0, 0))
		host.grid = TG.grid(host.bodies, 24.0)
		Habits.step(host, a, 0, {"kind": "lane", "length": 200.0}, 1.0 / 60.0, 1, 6.2, true)
		if with_car:
			t.ok(is_zero_approx(float(a.lc)), "a car left in the lane 11 m ahead: it does not look at the lane beside at speed (lc %.1f)" % a.lc)
		else:
			t.ok(float(a.lc) > 0.0, "no car ahead: it looks at the lane beside to pass the slow scooter (lc %.1f)" % a.lc)
		host.free()
	t.ok(TG.still_ahead(0, [_body(0, 0), _body(0, -5), _parked(1.2, -20, 0)], TG.LOOK_M), "a still car 20 m ahead, 1.2 m off its middle, is in its path")
	t.ok(not TG.still_ahead(0, [_body(0, 0), _parked(3.3, -12, 0)], TG.LOOK_M), "one in the lane beside is not")
	t.ok(not TG.still_ahead(0, [_body(0, 0), _parked(0, 6, 0)], TG.LOOK_M), "nor one behind it")


func test_the_traffic_sees_the_player_and_the_car_it_left() -> void:
	var root := Node3D.new()
	tree.root.add_child(root)
	var person := Node3D.new()
	person.add_to_group("player")
	root.add_child(person)
	person.global_position = Vector3(5, 0, 0)
	var car := Node3D.new()
	car.add_to_group("vehicles")
	root.add_child(car)
	car.global_position = Vector3(0, 0, -10)
	car.rotation.y = -PI * 0.5  # facing east
	var bodies := []
	PlayerBodies.append(bodies, tree)
	var me := bodies.filter(func(b: Dictionary) -> bool: return (b.p as Vector3).is_equal_approx(person.global_position))
	var left := bodies.filter(func(b: Dictionary) -> bool: return (b.p as Vector3).is_equal_approx(car.global_position))
	t.ok(me.size() == 1 and left.size() == 1, "the person and the car are bodies (%d and %d of %d)" % [me.size(), left.size(), bodies.size()])
	if me.size() == 1 and left.size() == 1:
		t.ok(not me[0].has("still") and is_equal_approx(float(me[0].hl), 0.35), "the person: a 0.35 m footprint, not still")
		var b: Dictionary = left[0]
		t.ok(b.has("still") and is_equal_approx(float(b.hl), 2.395) and is_equal_approx(float(b.hw), 0.95), "the empty car is still, with the car's box (%s)" % [[b.hl, b.hw]])
		t.ok((b.f as Vector3).is_equal_approx(Vector3(1, 0, 0)), "facing where it faces (%s)" % b.f)
	root.free()


## Two lanes the same way, 3.3 m apart: s1.1:0 on x = 0 and s1.2:0 on x = 3.3 (to the right of a body heading north).
class TwoLanes extends NoLanes:
	func piece(id: String) -> Dictionary:
		if id in ["s1.1:0", "s1.2:0"]:
			return {"kind": "lane", "modes": ["car", "auto", "two_wheeler"], "length": 200.0, "width": 3.3}
		return {}

	func closest_on(id: String, _x: float, _y: float, z: float, _r: float) -> Dictionary:
		return {"pos": Vector3(3.3, 0.0, z), "t": 40.0} if id == "s1.2:0" else {}


class WideHost extends NarrowHost:
	func _init() -> void:
		lanes = TwoLanes.new()


## An agent of kind `k` at (0, 0) heading north on s1.1:0, standing `wait` seconds.
func _queued(hl: float, hw: float, k: Dictionary, wait: float) -> Dictionary:
	var a := _body(0, 0, hl, hw)
	k.merge({"horn": 0.0})
	a.merge({"k": k, "piece": "s1.1:0", "from": "", "held": false, "wait": wait, "horn_at": 0.0, "horn_t": -99.0, "lc": 0.0,
		"s": 40.0, "speed": 0.0, "mode": "car", "id": 0, "lat": 0.0, "bias": 0.0})
	return a


## (P2-629) A bus keeps its lane (kinds.json lane_change false), so behind an empty car it queued for ever: standing
## behind a vehicle nobody drives it moves over to a clear lane beside, and from where it stands its pull-out clears
## the car (the car stops limiting its room once it is on its curve).
func test_a_bus_goes_round_an_empty_car_on_a_clear_lane() -> void:
	var host := WideHost.new()
	var bus := _queued(6.0, 1.3, {"lane_change": false, "brake": 3.5}, 3.0)
	host.bodies = [bus, _parked(0, -(6.0 + TG.GAP_M + TG.STILL_GAP_M + 2.395), 0)]
	host.grid = TG.grid(host.bodies, 24.0)
	Habits.step(host, bus, 0, {"kind": "lane", "length": 200.0}, 1.0 / 60.0, 1, 9.0, true)
	t.ok(str(bus.piece) == "s1.2:0" and str(bus.from) == "s1.1:0", "the bus moves over to the clear lane (piece %s)" % bus.piece)
	if str(bus.piece) == "s1.2:0":
		Habits._curve(bus, 0.0)
		var ra: Vector2 = Habits.room_ahead(host, bus, 0)
		t.ok(int(ra.y) != 1, "on its pull-out the car no longer limits its room (room %.2f m, body %d)" % [ra.x, int(ra.y)])
	# behind a body that is driven (a slow auto, no empty car) it keeps its lane as before
	var host2 := WideHost.new()
	var bus2 := _queued(6.0, 1.3, {"lane_change": false, "brake": 3.5}, 3.0)
	var auto := _body(0, -11.0, 1.32, 0.7)
	auto.merge({"k": {}})
	host2.bodies = [bus2, auto]
	host2.grid = TG.grid(host2.bodies, 24.0)
	Habits.step(host2, bus2, 0, {"kind": "lane", "length": 200.0}, 1.0 / 60.0, 1, 9.0, true)
	t.ok(str(bus2.piece) == "s1.1:0", "behind a driven body the bus keeps its lane (piece %s)" % bus2.piece)
	host.free()
	host2.free()


## (P2-629) A scooter queued behind an empty car, a car coming up the lane beside at 9 m/s: the old look (16 m clear
## behind) never found such a gap in dense flow (40 s waits). Queued over PATIENT_S it takes a gap the car can stop
## for (its bumper 13.1 m back), never one it cannot (9.1 m back), and before PATIENT_S it waits for the long gap.
func test_a_scooter_queued_behind_an_empty_car_takes_a_gap_the_car_behind_can_stop_for() -> void:
	for run: Array in [[16.0, 7.0, true], [12.0, 7.0, false], [16.0, 3.0, false]]:
		var host := WideHost.new()
		var me := _queued(0.95, 0.3, {"lane_change": true, "brake": 5.5}, float(run[1]))
		var coming := _body(3.3, float(run[0]), 1.95, 0.87)
		coming.merge({"speed": 9.0, "k": {"brake": 5.0}}, true)
		host.bodies = [me, coming, _parked(0, -(0.95 + TG.GAP_M + TG.STILL_GAP_M + 2.395), 0)]
		host.grid = TG.grid(host.bodies, 24.0)
		Habits.step(host, me, 0, {"kind": "lane", "length": 200.0}, 1.0 / 60.0, 2, 8.5, true)
		var moved := str(me.piece) == "s1.2:0"
		t.ok(moved == bool(run[2]), "queued %.0f s, a car at 9 m/s %.0f m behind in the lane beside: it %s" % [run[1], run[0], "moves over" if run[2] else "waits"])
		host.free()



## (P2-786) The grid of bodies is made every few ticks; a vehicle nobody drives that is freed in between (bench('worst')
## takes its cars out) left the grid naming bodies past the end of the list: free_ahead indexed out of bounds (about 50
## SCRIPT ERRORs an aa_cost_people run). The scans skip an index past the bodies, and the tick makes the grid again
## when the bodies change in number.
func test_a_grid_made_from_more_bodies_than_there_are_is_read_safely() -> void:
	var three := [_body(0, 0), _parked(0, -10, 0), _parked(0.5, -14, 0)]
	var old := TG.grid(three, 24.0)
	var two := [_body(0, 0), _parked(0, -10, 0)]
	var fr := TG.free_ahead(0, two, old, 24.0)
	t.near(fr.x, 10.0 - 2.0 - 2.395 - TG.STILL_GAP_M, 1e-3, "with an old grid of three, the room to the car that is still there (%.2f m)" % fr.x)
	t.ok(int(fr.y) == 1, "and the index past the bodies is not looked at")
	t.ok(TG.side_free(0, two, old, 24.0, 3.3, 6.0, 4.0), "the lane beside is read from the old grid too")
	t.ok(TG.overlaps(two, 3, old, 24.0, 0.1).is_empty(), "and the overlap count asks for no body past the end")


## A stand-in for the traffic's signals: the tick steps them.
class NoSignals extends Node3D:
	func step(_dt: float, _now: float) -> void:
		pass


func test_the_tick_makes_the_grid_again_when_a_car_nobody_drives_goes() -> void:
	const Traffic := preload("res://ai/traffic.gd")
	const Audit := preload("res://ai/traffic_audit.gd")
	var traffic: Node3D = Traffic.new()
	traffic.signals = NoSignals.new()
	traffic.lanes = NoLanes.new()
	traffic.audit = Audit.fresh()
	traffic.running = true
	traffic.opts = {"at": Vector3.ZERO}
	tree.root.add_child(traffic)
	var cars: Array[Node3D] = []
	for k in 3:
		var c := Node3D.new()
		c.position = Vector3(3.3 * k, 0.0, -10.0 * k)
		c.add_to_group("vehicles")
		tree.root.add_child(c)
		cars.append(c)
	traffic._tick(1.0 / 60.0)
	var n0 := (traffic.bodies as Array).size()
	cars[2].free()
	cars[1].free()
	# ticks 2 and 3: not a tick the grid is made on by the clock (every GRID_EVERY = 4)
	traffic._tick(1.0 / 60.0)
	var past := 0
	for key: Vector2i in traffic.grid:
		for j: int in traffic.grid[key]:
			if j >= (traffic.bodies as Array).size():
				past += 1
	t.ok(n0 >= 3 and (traffic.bodies as Array).size() == n0 - 2, "three cars nobody drives were bodies, then one (%d, %d)" % [n0, (traffic.bodies as Array).size()])
	t.ok(past == 0, "the grid names no body past the end after two cars went (%d)" % past)
	cars[0].free()
	traffic.signals.free()
	traffic.free()
