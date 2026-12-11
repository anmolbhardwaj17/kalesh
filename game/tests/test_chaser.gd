## The chaser (P2-1075, GAMEPLAY_TRACK.md GP-12): the pure logic of game/missions/actors/chaser_model.gd (caught within
## 10 m for 8 s, lost with no sight over 150 m for 10 s, the close event, the search, the cameo's end and its turn off
## at the next junction, the pursuit steering, the hold gap, the unstick, the stop log, the path maths) and the data
## (the CHS test missions through the schema, a bad chaser refused).
extends RefCounted

const Model := preload("res://missions/actors/chaser_model.gd")
const Schema := preload("res://missions/mission_schema.gd")
const DT := 1.0 / 60.0

var t


static func _me(x: float, z: float, heading := 0.0, speed := 0.0) -> Dictionary:
	return {"pos": Vector3(x, 0.0, z), "heading": heading, "speed": speed}


static func _pl(x: float, z: float, vel := Vector3.ZERO) -> Dictionary:
	return {"pos": Vector3(x, 0.0, z), "vel": vel, "speed": Vector2(vel.x, vel.z).length()}


## Steps the model with fixed inputs until `pred` holds or `max_s` passes; answers the seconds (INF when never).
static func _run(m: Model, me: Dictionary, pl: Dictionary, seen: bool, max_s: float, pred: Callable, evs: Array = []) -> float:
	var s := 0.0
	while s < max_s:
		evs.append_array(m.step(DT, me, pl, seen))
		s += DT
		if pred.call():
			return s
	return INF


func test_caught_within_10_m_for_8_s() -> void:
	var m := Model.new()
	m.setup("hunt", 60.0, 20.0)
	var evs := []
	var s := _run(m, _me(0, 0), _pl(0, -8.0), true, 12.0, func() -> bool: return m.state == "caught", evs)
	t.ok(absf(s - 8.0) < 0.05, "caught %.2f s within 8 m (want 8)" % s)
	t.ok(evs.has("caught") and evs.has("close"), "events close and caught (%s)" % [evs])
	var m2 := Model.new()
	m2.setup("hunt", 60.0, 20.0)
	_run(m2, _me(0, 0), _pl(0, -8.0), true, 7.0, func() -> bool: return false)
	m2.step(DT, _me(0, 0), _pl(0, -11.0), true)
	_run(m2, _me(0, 0), _pl(0, -8.0), true, 7.0, func() -> bool: return false)
	t.ok(m2.state == "hunt", "a gap over 10 m for one tick starts the 8 s again (state %s)" % m2.state)
	var m3 := Model.new()
	m3.setup("hunt", 60.0, 20.0)
	_run(m3, _me(0, 0), _pl(0, -10.5), true, 12.0, func() -> bool: return false)
	t.ok(m3.state == "hunt", "10.5 m away for 12 s is not caught")


func test_lost_without_sight_over_150_m_for_10_s() -> void:
	var m := Model.new()
	m.setup("hunt", 60.0, 20.0)
	m.step(DT, _me(0, 0), _pl(0, -100.0), true)
	var evs := []
	var s := _run(m, _me(0, 0), _pl(0, -160.0), false, 15.0, func() -> bool: return m.state == "lost", evs)
	t.ok(absf(s - 10.0) < 0.05, "lost %.2f s after the sight went at 160 m (want 10)" % s)
	t.ok(evs.has("lost"), "event lost")
	var m2 := Model.new()
	m2.setup("hunt", 60.0, 20.0)
	_run(m2, _me(0, 0), _pl(0, -160.0), true, 15.0, func() -> bool: return false)
	t.ok(m2.state == "hunt", "seen at 160 m is never lost")
	var m3 := Model.new()
	m3.setup("hunt", 60.0, 20.0)
	_run(m3, _me(0, 0), _pl(0, -140.0), false, 15.0, func() -> bool: return false)
	t.ok(m3.state != "lost", "out of sight at 140 m is not lost (state %s)" % m3.state)


func test_close_fires_once_until_the_gap_opens() -> void:
	var m := Model.new()
	m.setup("hunt", 60.0, 20.0)
	var evs := []
	evs.append_array(m.step(DT, _me(0, 0), _pl(0, -40.0), true))
	evs.append_array(m.step(DT, _me(0, 0), _pl(0, -25.0), true))
	evs.append_array(m.step(DT, _me(0, 0), _pl(0, -20.0), true))
	evs.append_array(m.step(DT, _me(0, 0), _pl(0, -40.0), true))
	evs.append_array(m.step(DT, _me(0, 0), _pl(0, -25.0), true))
	t.ok(evs.count("close") == 1, "one close inside 30 m while the gap stays under 45 m (%d)" % evs.count("close"))
	evs.append_array(m.step(DT, _me(0, 0), _pl(0, -50.0), true))
	evs.append_array(m.step(DT, _me(0, 0), _pl(0, -25.0), true))
	t.ok(evs.count("close") == 2, "close again after the gap opened past 45 m")


func test_out_of_sight_it_goes_to_the_last_seen_point_then_searches() -> void:
	var m := Model.new()
	m.setup("hunt", 60.0, 20.0)
	m.step(DT, _me(0, 0), _pl(0, -60.0, Vector3(0, 0, -10.0)), true)
	t.ok(m.target(Vector3(50, 0, -90)) == Vector3(50, 0, -90), "seen: the route goes to the player")
	m.step(DT, _me(0, 0), _pl(50, -90.0), false)
	var tg := m.target(Vector3(50, 0, -90))
	t.ok(tg.distance_to(Vector3(0, 0, -75.0)) < 0.01, "unseen: the last seen point 1.5 s on the way they went (%s)" % tg)
	var evs := m.step(DT, _me(0, -55.0), _pl(50, -90.0), false)
	t.ok(m.state == "search" and evs.has("search"), "at the last seen point it searches (%s)" % m.state)
	t.ok(m.target(Vector3(50, 0, -90)).distance_to(Vector3(0, 0, -140.0)) < 0.01, "the search goes 80 m on past it")
	m.step(DT, _me(0, -55.0), _pl(50, -90.0), true)
	t.ok(m.state == "hunt", "seen again: back to the hunt")


func test_cameo_follows_never_catches_and_leaves_after_cameo_s() -> void:
	var m := Model.new()
	m.setup("cameo", 60.0, 20.0)
	t.ok(m.state == "cameo", "a cameo starts following")
	var evs := []
	var s := _run(m, _me(0, 0), _pl(0, -5.0), true, 25.0, func() -> bool: return m.state == "leave", evs)
	t.ok(absf(s - 20.0) < 0.05, "it leaves %.2f s in (want 20)" % s)
	t.ok(evs.has("cameo_end") and not evs.has("caught"), "cameo_end, never caught (%s)" % [evs])
	t.ok(not m.wants_route(), "leaving, it asks for no route to the player")
	m.set_leave(PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -100)]))
	var cmd := m.drive(DT, _me(0, 0, 0.0, 5.0), _pl(0, 30.0))
	t.ok(float(cmd.throttle) > 0.0, "leaving, it drives on along its way off")


func test_pursuit_steers_toward_the_route_and_holds_the_gap() -> void:
	var m := Model.new()
	m.setup("hunt", 60.0, 20.0)
	m.step(DT, _me(0, 0), _pl(80, -80.0), false)
	m.set_route(PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -40), Vector3(60, 0, -40)]))
	var cmd := m.drive(DT, _me(0, 0, 0.0, 5.0), _pl(80, -80.0))
	t.ok(absf(float(cmd.steer)) < 0.05 and float(cmd.throttle) > 0.0, "north on a north route: straight and on the throttle (%s)" % cmd)
	cmd = m.drive(DT, _me(-3.0, -20.0, 0.0, 5.0), _pl(80, -80.0))
	t.ok(float(cmd.steer) > 0.1, "left of the route: steers right (%s)" % cmd)
	cmd = m.drive(DT, _me(3.0, -20.0, 0.0, 5.0), _pl(80, -80.0))
	t.ok(float(cmd.steer) < -0.1, "right of the route: steers left (%s)" % cmd)
	# seen within 30 m: straight at the player, braking to hold about 6.5 m behind a parked one
	var m2 := Model.new()
	m2.setup("hunt", 60.0, 20.0)
	m2.step(DT, _me(0, 0), _pl(0, -7.0), true)
	cmd = m2.drive(DT, _me(0, 0, 0.0, 6.0), _pl(0, -7.0))
	t.ok(float(cmd.brake) > 0.0 and float(cmd.throttle) == 0.0, "7 m behind a parked player at 6 m/s: brakes (%s)" % cmd)
	m2.step(DT, _me(0, 0), _pl(0, -25.0), true)
	cmd = m2.drive(DT, _me(0, 0, 0.0, 2.0), _pl(0, -25.0))
	t.ok(float(cmd.throttle) > 0.0, "25 m behind: closes in (%s)" % cmd)
	m2.step(DT, _me(0, 0), _pl(0, -6.0), true)
	cmd = m2.drive(DT, _me(0, 0, 0.0, 0.0), _pl(0, -6.0))
	t.ok(float(cmd.brake) == 0.0 and float(cmd.throttle) == 0.0, "held behind at a standstill: no pedal (a brake would reverse) (%s)" % cmd)


func test_small_roads_cap_the_speed() -> void:
	var m := Model.new()
	m.setup("hunt", 70.0, 20.0)
	m.step(DT, _me(0, 0), _pl(0, -300.0), false)
	m.set_route(PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -300)]))
	m.small = true
	var cmd := m.drive(DT, _me(0, 0, 0.0, 12.0), _pl(0, -300.0))
	t.ok(float(cmd.brake) > 0.0, "12 m/s on a small road (cap 30 km/h): brakes (%s)" % cmd)
	m.small = false
	cmd = m.drive(DT, _me(0, 0, 0.0, 12.0), _pl(0, -300.0))
	t.ok(float(cmd.throttle) > 0.0, "12 m/s on a main road (cap 70 km/h): throttle (%s)" % cmd)


func test_a_car_that_wants_to_move_and_does_not_reverses_out() -> void:
	var m := Model.new()
	m.setup("hunt", 60.0, 20.0)
	m.step(DT, _me(0, 0), _pl(0, -100.0), true)
	m.set_route(PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -100)]))
	var s := 0.0
	while s < 2.0 and m.unsticks == 0:
		m.drive(DT, _me(0, 0, 0.0, 0.0), _pl(0, -100.0))
		s += DT
	t.ok(m.unsticks == 1 and absf(s - Model.STUCK_S) < 0.05, "reverses after %.2f s at a stand (want %.1f)" % [s, Model.STUCK_S])
	var cmd := m.drive(DT, _me(0, 0, 0.0, 0.0), _pl(0, -100.0))
	t.ok(float(cmd.brake) == 1.0 and float(cmd.throttle) == 0.0, "the brake pedal reverses at a standstill (%s)" % cmd)


func test_a_stand_away_from_the_player_over_5_s_is_logged() -> void:
	var m := Model.new()
	m.setup("hunt", 60.0, 20.0)
	_run(m, _me(0, 0), _pl(0, -60.0), true, 6.0, func() -> bool: return false)
	var evs := m.step(DT, _me(0, 0, 0.0, 3.0), _pl(0, -60.0), true)
	t.ok(evs.has("stop") and m.stops.size() == 1 and float(m.stops[0].s) > 5.9, "a 6 s stand 60 m from the player is logged (%s)" % [m.stops])
	var m2 := Model.new()
	m2.setup("hunt", 60.0, 20.0)
	_run(m2, _me(0, 0), _pl(0, -9.0), true, 7.0, func() -> bool: return false)
	t.ok(m2.max_stop_s == 0.0, "the hold 9 m behind the player is no stop")


## A crossing: lane `in` runs north into the junction at (0, 0); paths go left (west), straight and right (east).
class FakeLanes:
	var p := {}

	func _init() -> void:
		p["in"] = {"id": "in", "kind": "lane", "pts": PackedVector3Array([Vector3(0, 0, 100), Vector3(0, 0, 10)]), "next": ["jl", "js", "jr"], "length": 90.0}
		p["jl"] = {"id": "jl", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, 10), Vector3(-3, 0, 3), Vector3(-10, 0, 0)]), "next": ["wl"], "length": 12.0}
		p["js"] = {"id": "js", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, 10), Vector3(0, 0, -10)]), "next": ["nl"], "length": 20.0}
		p["jr"] = {"id": "jr", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, 10), Vector3(3, 0, 3), Vector3(10, 0, 0)]), "next": ["el"], "length": 12.0}
		p["wl"] = {"id": "wl", "kind": "lane", "pts": PackedVector3Array([Vector3(-10, 0, 0), Vector3(-160, 0, 0)]), "next": [], "length": 150.0}
		p["nl"] = {"id": "nl", "kind": "lane", "pts": PackedVector3Array([Vector3(0, 0, -10), Vector3(0, 0, -160)]), "next": [], "length": 150.0}
		p["el"] = {"id": "el", "kind": "lane", "pts": PackedVector3Array([Vector3(10, 0, 0), Vector3(160, 0, 0)]), "next": [], "length": 150.0}

	func piece(id: String) -> Dictionary:
		return p.get(id, {})


func test_the_cameo_turns_off_left_at_the_next_junction() -> void:
	var lanes := FakeLanes.new()
	var all := func(_q: Dictionary) -> bool: return true
	var lp: Dictionary = Model.leave_path(lanes, "in", 0, Vector3(0, 0, 90), all)
	t.ok(str(lp.turn) == "jl", "the left turn (the near side) is taken (%s)" % lp.turn)
	t.ok(float(lp.turnDeg) < -60.0, "the turn reads as a left turn (%.1f deg)" % float(lp.turnDeg))
	t.ok(Array(lp.ids) == ["in", "jl", "wl"], "the way off: the lane, the turn, the road after it (%s)" % [lp.ids])
	var pts: PackedVector3Array = lp.points
	t.ok(pts[pts.size() - 1].x < -100.0, "it goes on past the turn (ends at %s)" % pts[pts.size() - 1])
	var no_left := func(q: Dictionary) -> bool: return str(q.id) != "jl"
	var lp2: Dictionary = Model.leave_path(lanes, "in", 0, Vector3(0, 0, 90), no_left)
	t.ok(str(lp2.turn) == "jr", "with the left turn closed to its mode it turns right (%s)" % lp2.turn)


func test_path_maths() -> void:
	var pts := PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -10), Vector3(10, 0, -10)])
	t.ok(absf(Model.length_of(pts) - 20.0) < 0.001, "length 20 m")
	t.ok(Model.point_at(pts, 15.0).distance_to(Vector3(5, 0, -10)) < 0.001, "15 m along is at (5, -10)")
	var pr := Model.project(pts, Vector3(4, 0, -12))
	t.ok(absf(float(pr.s) - 14.0) < 0.001 and absf(float(pr.off) - 2.0) < 0.001, "projection s 14, off 2 (%s)" % pr)
	t.ok(absf(Model.compass(Vector3.ZERO, Vector3(0, 0, -1))) < 0.001, "north is -Z: compass 0")
	t.ok(absf(Model.compass(Vector3.ZERO, Vector3(1, 0, 0)) - PI / 2.0) < 0.001, "east is +X: compass 90 degrees")


func test_the_chs_missions_pass_the_schema_and_a_bad_chaser_is_refused() -> void:
	for id in ["CHS0", "CHS1"]:
		var m: Variant = Schema.read(id)
		t.ok(m is Dictionary, "%s loads" % id)
		var errs := Schema.check(m)
		t.ok(errs.is_empty(), "%s passes the schema (%s)" % [id, errs])
	var bad: Dictionary = (Schema.read("CHS1") as Dictionary).duplicate(true)
	bad.actors[0].erase("cameo_s")
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a cameo without cameo_s is refused")
	bad.actors[0]["mode"] = "ram"
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "an unknown chase mode is refused")


func test_the_cameo_turns_away_from_where_the_player_will_be() -> void:
	var lanes := FakeLanes.new()
	var all := func(_q: Dictionary) -> bool: return true
	# the player will be on the road west of the crossing: the jeep takes the right turn instead
	var lp: Dictionary = Model.leave_path(lanes, "in", 0, Vector3(0, 0, 90), all, 120.0, 3, PackedVector3Array([Vector3(-40, 0, 0)]))
	t.ok(str(lp.turn) == "jr", "the turn away from the player (%s)" % lp.turn)
	var m := Model.new()
	m.setup("cameo", 60.0, 1.0)
	_run(m, _me(0, 0), _pl(0, -8.0), true, 1.5, func() -> bool: return false)
	m.set_leave(PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -200)]))
	var cmd := m.drive(DT, _me(0, 0, 0.0, 8.0), _pl(0, -8.0, Vector3(0, 0, -5.0)))
	t.ok(float(cmd.brake) > 0.0, "on its way off it keeps the gap behind a player 8 m ahead (%s)" % cmd)


## A crossing with only a left turn (the player's way) and a straight on into a second crossing with a right turn.
class TwoJunctions:
	var p := {}

	func _init() -> void:
		p["in"] = {"id": "in", "kind": "lane", "pts": PackedVector3Array([Vector3(0, 0, 100), Vector3(0, 0, 10)]), "next": ["jl", "js"], "length": 90.0}
		p["jl"] = {"id": "jl", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, 10), Vector3(-3, 0, 3), Vector3(-10, 0, 0)]), "next": ["wl"], "length": 12.0}
		p["js"] = {"id": "js", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, 10), Vector3(0, 0, -10)]), "next": ["mid"], "length": 20.0}
		p["wl"] = {"id": "wl", "kind": "lane", "pts": PackedVector3Array([Vector3(-10, 0, 0), Vector3(-160, 0, 0)]), "next": [], "length": 150.0}
		p["mid"] = {"id": "mid", "kind": "lane", "pts": PackedVector3Array([Vector3(0, 0, -10), Vector3(0, 0, -90)]), "next": ["jr2"], "length": 80.0}
		p["jr2"] = {"id": "jr2", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, -90), Vector3(3, 0, -97), Vector3(10, 0, -100)]), "next": ["el2"], "length": 12.0}
		p["el2"] = {"id": "el2", "kind": "lane", "pts": PackedVector3Array([Vector3(10, 0, -100), Vector3(160, 0, -100)]), "next": [], "length": 150.0}

	func piece(id: String) -> Dictionary:
		return p.get(id, {})


func test_the_cameo_leaves_the_players_way_at_the_next_junction() -> void:
	var lanes := TwoJunctions.new()
	var all := func(_q: Dictionary) -> bool: return true
	var lp: Dictionary = Model.leave_path(lanes, "in", 0, Vector3(0, 0, 90), all, 120.0, 3, PackedVector3Array([Vector3(-40, 0, 0)]))
	t.ok(str(lp.turn) == "js" and int(lp.junctions) == 1, "off the player's left turn: straight on at the next junction (%s)" % lp.turn)
	t.ok(Array(lp.ids) == ["in", "js", "mid", "jr2", "el2"], "the way off (%s)" % [lp.ids])
	# the player went straight on: the only other way is the left turn
	var lp2: Dictionary = Model.leave_path(lanes, "in", 0, Vector3(0, 0, 90), all, 120.0, 3, PackedVector3Array([Vector3(0, 0, -50)]))
	t.ok(str(lp2.turn) == "jl", "the player straight on: the jeep turns left (%s)" % lp2.turn)
	# every way out is the player's at the first junction: on behind them, off at the second
	var only := func(q: Dictionary) -> bool: return str(q.id) != "jl"
	var lp3: Dictionary = Model.leave_path(lanes, "in", 0, Vector3(0, 0, 90), only, 120.0, 3, PackedVector3Array([Vector3(0, 0, -50)]))
	t.ok(str(lp3.turn) == "jr2" and int(lp3.junctions) == 2, "follows through the first, off at the second (%s at %d)" % [lp3.turn, lp3.junctions])


## P2-1077: a cameo with pin_s pins a player who stands within PIN_M of it for pin_s while it follows (M02's 'The police
## stopped you'); a moving player or one far off is never pinned, and without pin_s (CHS1) the cameo never pins.
func test_the_cameo_pins_a_player_who_stands_near_it() -> void:
	var m := Model.new()
	m.setup("cameo", 55.0, 18.0, 5.0)
	var evs := []
	var s := _run(m, _me(0, 0), _pl(0, -12.0), true, 10.0, func() -> bool: return m.state == "pinned", evs)
	t.ok(absf(s - 5.0) < 0.05 and evs.has("pinned"), "standing 12 m from it: pinned %.2f s in (want 5, %s)" % [s, evs])
	t.ok(not m.active(), "pinned, the jeep stands (not active)")
	var moving := Model.new()
	moving.setup("cameo", 55.0, 18.0, 5.0)
	_run(moving, _me(0, 0), _pl(0, -12.0, Vector3(0, 0, -6.0)), true, 10.0, func() -> bool: return moving.state == "pinned")
	t.ok(moving.state == "cameo", "a player driving on is never pinned (%s)" % moving.state)
	var far := Model.new()
	far.setup("cameo", 55.0, 18.0, 5.0)
	_run(far, _me(0, 0), _pl(0, -40.0), true, 10.0, func() -> bool: return far.state == "pinned")
	t.ok(far.state == "cameo", "a player standing 40 m off is never pinned (%s)" % far.state)
	var plain := Model.new()
	plain.setup("cameo", 55.0, 18.0)
	_run(plain, _me(0, 0), _pl(0, -12.0), true, 10.0, func() -> bool: return plain.state == "pinned")
	t.ok(plain.state == "cameo", "a cameo without pin_s never pins (%s)" % plain.state)
	var snap := m.snapshot()
	var back := Model.new()
	back.setup("cameo", 55.0, 18.0, 5.0)
	back.restore(snap)
	t.ok(back.state == "pinned" and absf(back.pin_t - m.pin_t) < 0.001, "the pin is in the snapshot")


## P2-1077: M02 through the schema (the jeep joins at its objective, the dark car stands behind the player); a bad
## join, a relative place without rel and pin_s on a hunter are refused. A relative place is behind and to the right.
func test_m02_passes_the_schema_and_bad_joins_are_refused() -> void:
	var m: Variant = Schema.read("M02")
	t.ok(m is Dictionary, "M02 loads")
	var errs := Schema.check(m)
	t.ok(errs.is_empty(), "M02 passes the schema (%s)" % [errs])
	var bad: Dictionary = (m as Dictionary).duplicate(true)
	bad.actors[1]["from"] = "nowhere"
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a join at no objective is refused")
	bad = (m as Dictionary).duplicate(true)
	bad.actors[0]["at"] = {"back": 70}
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a place with neither block nor rel is refused")
	bad = (m as Dictionary).duplicate(true)
	bad.actors[0]["pin_s"] = 5
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "pin_s on a hunter is refused")
	var WA := load("res://missions/world_adapter.gd")
	# facing north (heading 0, -Z): 70 m behind is +Z, 2 m right is +X
	var p: Dictionary = WA.rel_place(Vector2(10, 20), 0.0, 70.0, 2.0, 0.0)
	t.ok((p.pos as Vector2).distance_to(Vector2(12, 90)) < 0.01 and absf(float(p.heading)) < 0.001, "north: behind is south, right is east (%s)" % [p])
	p = WA.rel_place(Vector2(0, 0), PI / 2.0, 10.0, 0.0, 0.0)
	t.ok((p.pos as Vector2).distance_to(Vector2(-10, 0)) < 0.01, "east: behind is west (%s)" % [p])


## P2-1077: a cameo jeep the player outran (no sight, over 150 m for 10 s) is lost, following or leaving; in sight it
## never is.
func test_an_outrun_cameo_is_lost() -> void:
	var m := Model.new()
	m.setup("cameo", 55.0, 18.0, 5.0)
	var evs := []
	var s := _run(m, _me(0, 0), _pl(0, -200.0), false, 15.0, func() -> bool: return m.state == "lost", evs)
	t.ok(absf(s - 10.0) < 0.05 and evs.has("lost"), "out of sight 200 m off: lost %.2f s in (want 10, %s)" % [s, evs])
	var seen := Model.new()
	seen.setup("cameo", 55.0, 60.0)
	_run(seen, _me(0, 0), _pl(0, -200.0), true, 15.0, func() -> bool: return seen.state == "lost")
	t.ok(seen.state == "cameo", "in sight it is never lost (%s)" % seen.state)
	var leaving := Model.new()
	leaving.setup("cameo", 55.0, 1.0)
	_run(leaving, _me(0, 0), _pl(0, -5.0), true, 2.0, func() -> bool: return leaving.state == "leave")
	_run(leaving, _me(0, 0), _pl(0, -300.0), false, 15.0, func() -> bool: return leaving.state == "lost")
	t.ok(leaving.state == "lost", "a leaving jeep out of sight is lost (%s)" % leaving.state)
