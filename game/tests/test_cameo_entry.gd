## The cameo's way in (P2-1152, refine row R-202): the police jeep waits up a side arm of a junction ahead of the
## player and meets them there, not from behind. game/missions/actors/cameo_entry.gd on a lane graph double (the side
## arms of the next junction 60 to 260 m ahead, the near side first, the hold 35 m up the arm through the lane before
## it, a junction too near or an arm in line left out), the held, enter, meet and join states of chaser_model.gd (the
## release as the player nears, the stop at the stop line, the meet until the player has passed, cameo_s from the join,
## no pin or lost while held) and M02's entry and riders through the schema.
extends RefCounted

const Entry := preload("res://missions/actors/cameo_entry.gd")
const Model := preload("res://missions/actors/chaser_model.gd")
const Schema := preload("res://missions/mission_schema.gd")
const DT := 1.0 / 60.0

var t


## A crossing at the origin (junction node jn7): the player's lane `in` runs north into it; a west arm (w1 then w2,
## eastbound, from the player's left), an east arm e1 (westbound, from their right), the oncoming lane s_in (in line,
## the way back), an oblique arm o1 (57 degrees off, from behind the player) and a 4 m stub k1 from the west that
## nothing feeds; every path ends on out_n, northbound.
class Crossing:
	var p := {}

	func _init(with_arms := true) -> void:
		_lane("in", [Vector3(0, 0, 150), Vector3(0, 0, 8)], ["jn7.1:0"])
		_path("jn7.1:0", [Vector3(0, 0, 8), Vector3(0, 0, -8)], ["out_n"])
		_lane("out_n", [Vector3(0, 0, -8), Vector3(0, 0, -150)], [])
		if not with_arms:
			return
		_lane("w1", [Vector3(-200, 0, 2), Vector3(-60, 0, 2)], ["w2"])
		_lane("w2", [Vector3(-60, 0, 2), Vector3(-8, 0, 2)], ["jn7.3:0"])
		_path("jn7.3:0", [Vector3(-8, 0, 2), Vector3(-2, 0, 0), Vector3(0, 0, -8)], ["out_n"])
		_lane("e1", [Vector3(100, 0, -2), Vector3(8, 0, -2)], ["jn7.4:0"])
		_path("jn7.4:0", [Vector3(8, 0, -2), Vector3(2, 0, -4), Vector3(0, 0, -8)], ["out_n"])
		_lane("s_in", [Vector3(3, 0, -150), Vector3(3, 0, -8)], ["jn7.5:0"])
		_path("jn7.5:0", [Vector3(3, 0, -8), Vector3(3, 0, 8)], [])
		_lane("o1", [Vector3(-60, 0, 40), Vector3(-8, 0, 6)], ["jn7.7:0"])
		_path("jn7.7:0", [Vector3(-8, 0, 6), Vector3(0, 0, -8)], ["out_n"])
		_lane("k1", [Vector3(-12, 0, 5), Vector3(-8, 0, 5)], ["jn7.6:0"])
		_path("jn7.6:0", [Vector3(-8, 0, 5), Vector3(0, 0, -8)], ["out_n"])

	func _lane(id: String, pts: Array, nx: Array, kind := "lane") -> void:
		var pv := PackedVector3Array(pts)
		p[id] = {"id": id, "kind": kind, "layer": 0, "pts": pv, "next": nx, "length": Model.length_of(pv), "modes": ["car", "auto"]}

	func _path(id: String, pts: Array, nx: Array) -> void:
		_lane(id, pts, nx, "path")

	func piece(id: String) -> Dictionary:
		return p.get(id, {})

	func near(_x: float, _z: float, _reach: float) -> PackedStringArray:
		return PackedStringArray(p.keys())

	func closest_on(id: String, x: float, _y: float, z: float, _max_dy := INF) -> Dictionary:
		var q: Dictionary = p.get(id, {})
		if q.is_empty():
			return {}
		var pts: PackedVector3Array = q.pts
		var pr := Model.project(pts, Vector3(x, 0, z))
		var i := int(pr.seg)
		return {"id": id, "pos": Model.point_at(pts, float(pr.s)), "d": float(pr.off), "i": i - 1,
			"heading": Model.compass(pts[i - 1], pts[i]), "t": float(pr.s)}

	func closest(x: float, y: float, z: float, reach: float, accept := Callable(), _max_dy := INF) -> Dictionary:
		var best := {}
		for id: String in p:
			if accept.is_valid() and not accept.call(p[id]):
				continue
			var c := closest_on(id, x, y, z)
			if float(c.d) < reach and (best.is_empty() or float(c.d) < float(best.d)):
				best = c
		return best


static func _all(_q: Dictionary) -> bool:
	return true


func test_the_side_arms_of_the_next_junction_ahead_near_side_first() -> void:
	var lanes := Crossing.new()
	var list := Entry.find(lanes, Vector3(0, 0, 120), 0.0, _all)
	t.ok(list.size() == 2, "two side arms: west and east; the oncoming lane, the 57 degree arm from behind (o1) and the unfed stub left out (%s)" % [list.map(func(c: Dictionary) -> String: return str(c.arm))])
	if list.size() < 2:
		return
	var c: Dictionary = list[0]
	t.ok(str(c.arm) == "w2" and str(c.side) == "left", "the near side (left, the west arm) first (%s %s)" % [c.arm, c.side])
	t.ok(str(c.junction) == "jn7" and absf(float(c.aheadM) - 112.0) < 0.5, "junction jn7, 112 m ahead along the lane (%s, %.1f)" % [c.junction, float(c.aheadM)])
	t.ok(absf(float(c.turnDeg) - 90.0) < 1.0, "the arm comes in square from the left (+90, %.1f)" % float(c.turnDeg))
	t.ok((c.stop as Vector3).distance_to(Vector3(-10.5, 0, 2)) < 0.05, "the stop line 2.5 m short of the mouth (%s)" % c.stop)
	t.ok((c.hold as Vector3).distance_to(Vector3(-45.5, 0, 2)) < 0.05 and absf(float(c.holdM) - 35.0) < 0.05, "held 35 m up the arm (%s, %.1f)" % [c.hold, float(c.holdM)])
	t.ok(Array(c.ids) == ["w2"], "35 m fit on the arm (%s)" % [c.ids])
	var far: Dictionary = Entry.find(lanes, Vector3(0, 0, 120), 0.0, _all, 60.0, 260.0, 60.0)[0]
	t.ok(Array(far.ids) == ["w1", "w2"] and (far.hold as Vector3).distance_to(Vector3(-70.5, 0, 2)) < 0.05, "held 60 m up: back onto the lane before the arm (%s, %s)" % [far.ids, far.hold])
	t.ok(absf(float(c.holdHeading) - PI / 2.0) < 0.01, "the jeep faces the junction, east (%.3f)" % float(c.holdHeading))
	var pts: PackedVector3Array = c.points
	t.ok(pts[0].distance_to(c.hold) < 0.01 and pts[pts.size() - 1].distance_to(c.stop) < 0.01, "the drive in runs from the hold to the stop line")
	t.ok(str((list[1] as Dictionary).arm) == "e1" and str((list[1] as Dictionary).side) == "right", "then the far side, the east arm (%s)" % (list[1] as Dictionary).arm)


func test_a_junction_too_near_or_no_side_arm_gives_no_way_in() -> void:
	var lanes := Crossing.new()
	t.ok(Entry.find(lanes, Vector3(0, 0, 50), 0.0, _all).is_empty(), "the junction 42 m ahead is under 60 m: none")
	t.ok(not Entry.find(lanes, Vector3(0, 0, 50), 0.0, _all, 30.0).is_empty(), "with ahead 30 m it counts")
	t.ok(Entry.find(lanes, Vector3(0, 0, 120), PI, _all).is_empty(), "facing south no lane runs the player's way: none")
	t.ok(Entry.find(Crossing.new(false), Vector3(0, 0, 120), 0.0, _all).is_empty(), "a junction without side arms: none")
	var no_west := func(q: Dictionary) -> bool: return not str(q.id).begins_with("w")
	var list := Entry.find(lanes, Vector3(0, 0, 120), 0.0, no_west)
	t.ok(list.size() == 1 and str((list[0] as Dictionary).arm) == "e1", "an arm the jeep may not use is left out (%s)" % [list.map(func(c: Dictionary) -> String: return str(c.arm))])


static func _me(x: float, z: float, heading := 0.0, speed := 0.0) -> Dictionary:
	return {"pos": Vector3(x, 0.0, z), "heading": heading, "speed": speed}


static func _pl(x: float, z: float, vel := Vector3.ZERO) -> Dictionary:
	return {"pos": Vector3(x, 0.0, z), "vel": vel, "speed": Vector2(vel.x, vel.z).length()}


func test_held_then_enter_meet_and_join() -> void:
	var m := Model.new()
	m.setup("cameo", 55.0, 18.0, 5.0)
	m.set_entry(Vector3(-8, 0, 2), PackedVector3Array([Vector3(-45.5, 0, 2), Vector3(-10.5, 0, 2)]))
	t.ok(m.state == "held", "a way in starts held")
	var north := Vector3(0, 0, -6.7)
	var evs: Array = []
	# far off, out of sight, standing near the jeep: never lost, never pinned
	for i in 900:
		evs.append_array(m.step(DT, _me(-45.5, 2, PI / 2.0), _pl(0, 200, north), false))
	t.ok(m.state == "held" and not evs.has("lost"), "held 15 s with the player 200 m off out of sight: not lost (%s)" % m.state)
	var cmd := m.drive(DT, _me(-45.5, 2, PI / 2.0), _pl(0, 200, north))
	t.ok(float(cmd.throttle) == 0.0, "held: no throttle (%s)" % cmd)
	# at 6.7 m/s, 6 s off is 40.2 m: 41.8 m off the mouth, not yet; 38.8 m off, released
	evs = m.step(DT, _me(-45.5, 2, PI / 2.0), _pl(0, 43, north), true)
	t.ok(m.state == "held", "41.8 m off at 24 km/h: still held")
	evs = m.step(DT, _me(-45.5, 2, PI / 2.0), _pl(0, 40, north), true)
	t.ok(m.state == "enter" and evs.has("release") and absf(m.release_m - 38.83) < 0.05, "released 38.8 m off the mouth (%s, %.1f)" % [m.state, m.release_m])
	cmd = m.drive(DT, _me(-45.5, 2, PI / 2.0), _pl(0, 40, north))
	t.ok(float(cmd.throttle) > 0.0 and absf(float(cmd.steer)) < 0.2, "enter: drives straight down the arm (%s)" % cmd)
	cmd = m.drive(DT, _me(-20, 2, PI / 2.0, 12.0), _pl(0, 30, north))
	t.ok(float(cmd.brake) > 0.0, "at 43 km/h on the arm it brakes (the arm is driven at 30 at most, %s)" % cmd)
	cmd = m.drive(DT, _me(-11.0, 2, PI / 2.0, 0.0), _pl(0, 30, north))
	t.ok(float(cmd.throttle) == 0.0, "at the stop line it stands (%s)" % cmd)
	evs = m.step(DT, _me(-10.6, 2, PI / 2.0, 0.0), _pl(0, 20, north), true)
	t.ok(m.state == "meet" and evs.has("meet"), "stopped on the stop line: the meet (%s)" % m.state)
	# the player crawls past the nose: standing 4 s close by is no pin in the meet
	for i in 240:
		evs.append_array(m.step(DT, _me(-10.6, 2, PI / 2.0), _pl(0, 6, Vector3.ZERO), true))
	t.ok(m.state == "meet" and m.pin_t == 0.0, "4 s standing by the jeep in the meet: no pin (%s, %.2f)" % [m.state, m.pin_t])
	evs = m.step(DT, _me(-10.6, 2, PI / 2.0), _pl(0, -5, north), true)
	t.ok(m.state == "cameo" and evs.has("join") and m.cameo_t == 0.0, "the player 5 m past the mouth: the jeep joins (%s)" % m.state)
	t.ok(m.wants_route(), "it asks for a route to the player at once")
	var s := 0.0
	while m.state == "cameo" and s < 30.0:
		m.step(DT, _me(0, 10, 0.0, 8.0), _pl(0, -5, north), true)
		s += DT
	t.ok(absf(s - 18.0) < 0.05, "cameo_s counts from the join: it turns off 18 s later (%.2f)" % s)


func test_the_meet_ends_after_meet_max_s_and_a_late_jeep_joins_at_once() -> void:
	var m := Model.new()
	m.setup("cameo", 55.0, 18.0, 5.0)
	m.set_entry(Vector3(-8, 0, 2), PackedVector3Array([Vector3(-45.5, 0, 2), Vector3(-10.5, 0, 2)]))
	m.step(DT, _me(-45.5, 2), _pl(0, 20), true)
	t.ok(m.state == "enter", "a standing player 20 m off releases it")
	m.step(DT, _me(-10.6, 2), _pl(0, 20), true)
	var s := 0.0
	while m.state == "meet" and s < 20.0:
		m.step(DT, _me(-10.6, 2), _pl(0, 20), true)
		s += DT
	t.ok(m.state == "cameo" and absf(s - Model.MEET_MAX_S) < 0.05, "a player who never passes: the meet ends after %.0f s (%.2f)" % [Model.MEET_MAX_S, s])
	var late := Model.new()
	late.setup("cameo", 55.0, 18.0, 5.0)
	late.set_entry(Vector3(-8, 0, 2), PackedVector3Array([Vector3(-45.5, 0, 2), Vector3(-10.5, 0, 2)]))
	late.step(DT, _me(-45.5, 2), _pl(0, 30, Vector3(0, 0, -14)), true)
	t.ok(late.state == "enter", "released")
	late.step(DT, _me(-30, 2, PI / 2.0, 8.0), _pl(0, -10, Vector3(0, 0, -14)), true)
	t.ok(late.state == "cameo", "the player already 10 m past the mouth: no meet, it joins (%s)" % late.state)
	var snap := m.snapshot()
	var back := Model.new()
	back.setup("cameo", 55.0, 18.0, 5.0)
	back.restore(snap)
	t.ok(back.state == "cameo" and back.mouth == Vector3(-8, 0, 2) and absf(back.cameo_t - m.cameo_t) < 0.001, "the way in is in the snapshot")


func test_m02_entry_and_riders_pass_the_schema_and_bad_ones_are_refused() -> void:
	var m: Variant = Schema.read("M02")
	var errs := Schema.check(m)
	t.ok(errs.is_empty(), "M02 with the jeep's way in and the riders passes (%s)" % [errs])
	var jeep: Dictionary = (m as Dictionary).actors[1]
	t.ok(str(jeep.entry.kind) == "side_arm" and str(jeep.riders[0].look) == "meera" and str(jeep.riders[0].seat) == "driver", "Meera at the jeep's wheel")
	t.ok(((m as Dictionary).actors[0].riders as Array).size() == 2, "two men in the dark car")
	var bad: Dictionary = (m as Dictionary).duplicate(true)
	bad.actors[0]["entry"] = {"kind": "side_arm"}
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a way in on a hunter is refused")
	bad = (m as Dictionary).duplicate(true)
	bad.actors[1].entry["ahead_m"] = [200, 100]
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "ahead_m min over max is refused")
	bad = (m as Dictionary).duplicate(true)
	bad.actors[0]["riders"] = [{"seat": "driver", "look": "a"}, {"seat": "driver", "look": "b"}]
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a seat twice is refused")
	bad.actors[0]["riders"] = [{"seat": "back", "look": "a"}]
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a seat that is not driver or front is refused")
	t.ok(str((m as Dictionary).objectives[1].say.on) == "chaser:release", "the jeep's lines wait for its release from the side road")
	bad = (m as Dictionary).duplicate(true)
	bad.objectives[1].say["on"] = 5
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "say"), "a say.on that is no event type is refused")
	t.ok(str(jeep.get("marks", "")) == "police" and str(jeep.riders[0].get("dress", "")) == "police", "the jeep carries police marks and Meera the uniform read")
	bad = (m as Dictionary).duplicate(true)
	bad.actors[1]["marks"] = "taxi"
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "marks other than police are refused")
	bad = (m as Dictionary).duplicate(true)
	bad.actors[1].riders[0]["dress"] = "clown"
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a dress other than police is refused")
