## The mission chaser's flee mode (P2-1143, M03 beats 2 and 3: the stolen car that runs from the patrol car): the
## junction choice of game/missions/actors/flee_model.gd on seeded junctions (the way out that grows the car's distance
## from the player), the route kept while it grows the gap, the ways out and the next junction read from a lane graph
## double, the got-away fail ('He got away': over 300 m behind for 10 s, through the mission core), the arrival that ends
## the tail, and drill COP1 through the schema.
extends RefCounted

const Model := preload("res://missions/actors/chaser_model.gd")
const Flee := preload("res://missions/actors/flee_model.gd")
const Core := preload("res://missions/mission_core.gd")
const Schema := preload("res://missions/mission_schema.gd")
const DT := 1.0 / 60.0

var t


static func _me(x: float, z: float, speed := 10.0) -> Dictionary:
	return {"pos": Vector3(x, 0.0, z), "heading": 0.0, "speed": speed}


static func _pl(x: float, z: float) -> Dictionary:
	return {"pos": Vector3(x, 0.0, z), "vel": Vector3.ZERO, "speed": 0.0}


## A junction with its mouth at the origin, the car coming in northbound, and 3 or 4 ways out at random compass
## angles within 150 degrees of north, each a 10 m junction path and an 80 m road after it.
static func _junction(rng: RandomNumberGenerator) -> Array:
	var exits := []
	var n := rng.randi_range(3, 4)
	for k in n:
		var a := deg_to_rad(rng.randf_range(-150.0, 150.0))
		var d := Vector3(sin(a), 0.0, -cos(a))
		exits.append({"id": "x%d" % k, "pts": PackedVector3Array([Vector3.ZERO, d * 10.0, d * 90.0])})
	return exits


func test_flee_takes_the_way_out_that_grows_its_distance_from_the_player() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 1143
	var grows := 0
	var best := 0
	var kept := 0
	var lines := []
	for j in 10:
		var exits := _junction(rng)
		# the player anywhere round the junction, 20 to 150 m off
		var pa := deg_to_rad(rng.randf_range(-180.0, 180.0))
		var pd := rng.randf_range(20.0, 150.0)
		var pp := Vector3(sin(pa) * pd, 0.0, -cos(pa) * pd)
		var route := str(exits[rng.randi_range(0, exits.size() - 1)].id)
		var pick := Flee.pick(exits, pp, route)
		var g := float(pick.gain)
		var max_g := -INF
		for e: Dictionary in exits:
			max_g = maxf(max_g, Flee.gain(e.pts, pp))
		if g > 0.0:
			grows += 1
		var route_g := float(pick.gains[route])
		if route_g > Flee.KEEP_GAIN_M:
			kept += 1 if str(pick.id) == route else 0
		elif absf(g - max_g) < 0.001:
			best += 1
		lines.append("%s->%s %.0f/%.0f" % [route, pick.id, g, max_g])
		# with no route (no place to flee to) it always takes the way out that grows the gap most
		var free := Flee.pick(exits, pp)
		t.ok(absf(float(free.gain) - max_g) < 0.001, "junction %d without a route: the best way out (%.1f of %.1f)" % [j, free.gain, max_g])
	t.ok(grows >= 8, "the way out taken grows the distance from the player in %d of 10 seeded junctions (want 8; %s)" % [grows, lines])
	print("  flee junctions: the way out grows the gap in %d of 10, the route kept while it grows it in %d, the best way out taken in the other %d (%s)" % [grows, kept, best, lines])
	t.ok(kept + best == 10, "each junction keeps a growing route or takes the best way out (%d + %d)" % [kept, best])


## A crossing: lane `in` runs north into the junction at (0, 10); paths go left (west), straight and right (east).
class Cross:
	var p := {}

	func _init() -> void:
		p["in"] = {"id": "in", "kind": "lane", "pts": PackedVector3Array([Vector3(0, 0, 100), Vector3(0, 0, 10)]), "next": ["jl", "js", "jr"]}
		p["jl"] = {"id": "jl", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, 10), Vector3(-3, 0, 3), Vector3(-10, 0, 0)]), "next": ["wl"]}
		p["js"] = {"id": "js", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, 10), Vector3(0, 0, -10)]), "next": ["nl"]}
		p["jr"] = {"id": "jr", "kind": "path", "pts": PackedVector3Array([Vector3(0, 0, 10), Vector3(3, 0, 3), Vector3(10, 0, 0)]), "next": ["el"]}
		p["wl"] = {"id": "wl", "kind": "lane", "pts": PackedVector3Array([Vector3(-10, 0, 0), Vector3(-160, 0, 0)]), "next": []}
		p["nl"] = {"id": "nl", "kind": "lane", "pts": PackedVector3Array([Vector3(0, 0, -10), Vector3(0, 0, -160)]), "next": []}
		p["el"] = {"id": "el", "kind": "lane", "pts": PackedVector3Array([Vector3(10, 0, 0), Vector3(160, 0, 0)]), "next": []}

	func piece(id: String) -> Dictionary:
		return p.get(id, {})


func test_the_route_is_kept_until_the_player_is_on_it() -> void:
	var lanes := Cross.new()
	var all := func(_q: Dictionary) -> bool: return true
	var exits := Flee.exits_of(lanes, "in", all)
	t.ok(exits.size() == 3 and str(exits[1].after) == "nl", "three ways out, each with the road after it (%s)" % [exits.map(func(e: Dictionary) -> String: return "%s>%s" % [e.id, e.after])])
	# the patrol car behind (south): straight on, the route's way, grows the gap: kept
	var behind := Flee.pick(exits, Vector3(0, 0, 60), "js")
	t.ok(str(behind.id) == "js" and not bool(behind.flee), "player behind: the route straight on is kept (%s)" % behind)
	# the player cut ahead onto the road north, a little west: the car turns right, away
	var ahead := Flee.pick(exits, Vector3(-20, 0, -60), "js")
	t.ok(str(ahead.id) == "jr" and bool(ahead.flee), "player ahead on the route: it turns away to the right (%s)" % ahead)
	# a route ahead of the car with the junction 40 m on: found; 60 m on: not yet
	var ids := PackedStringArray(["in", "js", "nl"])
	var pts := PackedVector3Array([Vector3(0, 0, 100), Vector3(0, 0, 10), Vector3(0, 0, -10), Vector3(0, 0, -160)])
	var jn := Flee.next_junction(lanes, ids, pts, 50.0, {})
	t.ok(str(jn.get("path", "")) == "js" and str(jn.get("lane", "")) == "in" and absf(float(jn.mouthS) - 90.0) < 0.01, "the junction 40 m ahead (%s)" % jn)
	t.ok(Flee.next_junction(lanes, ids, pts, 30.0, {}).is_empty(), "60 m ahead it is not decided yet")
	t.ok(Flee.next_junction(lanes, ids, pts, 50.0, {"js": true}).is_empty(), "a decided junction is not asked again")


## The mission core over a world double whose got-away fail and tail read a flee model stepped each tick.
class FleeWorld extends RefCounted:
	var m: Model
	var car := Vector3.ZERO
	var player := Vector3.ZERO

	func _init(model: Model) -> void:
		m = model

	func step(dt: float) -> void:
		m.step(dt, {"pos": car, "heading": 0.0, "speed": 10.0}, {"pos": player, "vel": Vector3.ZERO, "speed": 0.0}, true)

	func distance_to(_p: Dictionary) -> float:
		return 0.0

	func speed() -> float:
		return 5.0

	func mode() -> String:
		return "vehicle"

	func vehicle_health() -> float:
		return 1000.0

	func check(kind: String, _o: Dictionary) -> bool:
		return kind == "tail" and m.state == "arrived" and m.dist <= 60.0

	func failing(when: String, _o: Dictionary) -> bool:
		return when == "chaser_away" and m.state == "away"

	func snapshot() -> Dictionary:
		return m.snapshot()

	func restore(s: Dictionary) -> void:
		m.restore(s)


static func _drill() -> Dictionary:
	return {"id": "T1", "lead": "cop", "name": "mission_cop1", "giver": {"kind": "phone", "who": "test"},
		"start": {"pin": "cp_outer_east_patrol", "vehicle": "patrol_car", "hour": 15.0},
		"actors": [{"id": "stolen", "kind": "chaser", "vehicle": "car", "mode": "flee", "top_kmh": 55, "at": {"block": "", "x": 0, "z": 0, "h": 0}, "to": {"block": "", "x": 2000, "z": 0}}],
		"objectives": [{"id": "tail", "kind": "tail", "actor": "stolen", "goal": "goal_cop1_tail", "expected_s": 60,
			"fails": [{"when": "chaser_away", "reason": "fail_cop_away"}]}],
		"checkpoints": [], "fails": [], "rewards": {"money": {"cop": 40}, "flag": "t1_done"},
		"score": {"kind": "time", "medals": {"gold": 40, "silver": 50, "bronze": 60}}}


## Runs the core and the world `secs` with the player `gap` m behind the car; answers the sim second the mission failed
## (INF when it did not).
static func _run(core: Core, w: FleeWorld, gap: float, secs: float, t0: float) -> float:
	var s := 0.0
	w.player = w.car + Vector3(-gap, 0.0, 0.0)
	while s < secs - 0.0001:
		w.step(DT)
		core.tick(DT)
		s += DT
		if core.state == "failed":
			return t0 + s
	return INF


func test_he_got_away_at_10_s_over_300_m_and_not_when_the_gap_closes_at_9_s() -> void:
	var m := Model.new()
	m.setup("flee", 55.0, 0.0, 0.0, Vector3(2000, 0, 0))
	var w := FleeWorld.new(m)
	var core := Core.new(_drill(), w, null)
	t.ok(core.ok(), "the drill passes the schema (%s)" % [core.errors])
	core.start()
	core.tick(DT)
	# 9 s over 300 m, then the gap closes for a tick, then 9 s again: never away
	var f1 := _run(core, w, 320.0, 9.0, 0.0)
	var f2 := _run(core, w, 250.0, DT, 9.0)
	var f3 := _run(core, w, 320.0, 9.0, 9.0 + DT)
	t.ok(f1 == INF and f2 == INF and f3 == INF and core.state == "running" and m.state == "flee", "9 s over 300 m, the gap closed, 9 s again: no fail (state %s, model %s)" % [core.state, m.state])
	# then 10 s over 300 m: away at 10.0 s within one tick, and the mission fails with 'He got away'
	var m2 := Model.new()
	m2.setup("flee", 55.0, 0.0, 0.0, Vector3(2000, 0, 0))
	var w2 := FleeWorld.new(m2)
	var core2 := Core.new(_drill(), w2, null)
	core2.start()
	core2.tick(DT)
	var at := _run(core2, w2, 301.0, 12.0, 0.0)
	t.ok(absf(at - 10.0) <= DT + 0.0001, "the got-away fail fires %.4f s after the gap went over 300 m (want 10.0 within one tick)" % at)
	t.ok(core2.reason == "fail_cop_away" and m2.state == "away", "the fail says why: %s (model %s)" % [core2.reason, m2.state])
	print("  got away: the fail fired at %.4f s over 300 m; 9 s, a closed gap and 9 s again did not fail" % at)
	# exactly 300 m is not over it
	var m3 := Model.new()
	m3.setup("flee", 55.0, 0.0, 0.0, Vector3(2000, 0, 0))
	for i in 900:
		m3.step(DT, _me(0, 0), _pl(-300.0, 0), true)
	t.ok(m3.state == "flee", "300 m behind for 15 s is not away (state %s)" % m3.state)


func test_the_tail_ends_once_the_car_is_at_its_place_with_the_player_up_with_it() -> void:
	var m := Model.new()
	m.setup("flee", 55.0, 0.0, 0.0, Vector3(500, 0, 0))
	var evs: Array[String] = []
	evs.append_array(m.step(DT, _me(400, 0), _pl(370, 0), true))
	t.ok(m.state == "flee", "100 m short of its place it flees on")
	evs.append_array(m.step(DT, _me(480, 0), _pl(450, 0), true))
	t.ok(m.state == "arrived" and evs.has("arrived"), "within 25 m of its place it has arrived (%s, %s)" % [m.state, evs])
	var cmd := m.drive(DT, _me(480, 0, 6.0), _pl(450, 0))
	t.ok(float(cmd.brake) > 0.0 and float(cmd.throttle) == 0.0, "an arrived car brakes and stands (%s)" % cmd)
	var w := FleeWorld.new(m)
	t.ok(w.check("tail", {}), "the tail is done with the player 30 m off")
	# a fleeing car with no route stands rather than drive at the player (hunt steers at the player then)
	var m2 := Model.new()
	m2.setup("flee", 55.0, 0.0, 0.0, Vector3(500, 0, 0))
	var c2 := m2.drive(DT, _me(0, 0, 0.0), _pl(0, -40))
	t.ok(float(c2.throttle) == 0.0, "a fleeing car with no route does not drive at the player (%s)" % c2)
	# its stands are its stuck time, near the player or not
	for i in 120:
		m2.step(DT, _me(0, 0, 0.0), _pl(0, -12), true)
	t.ok(absf(m2.stand_s - 2.0) < 0.05, "2 s standing 12 m from the player count as stuck time (%.2f)" % m2.stand_s)


func test_drill_cop1_passes_the_schema_and_a_bad_tail_is_refused() -> void:
	var d: Variant = Schema.read("COP1")
	t.ok(d is Dictionary, "COP1 loads")
	var errs := Schema.check(d)
	t.ok(errs.is_empty(), "COP1 passes the schema (%s)" % [errs])
	t.ok(str(d.lead) == "cop" and str(d.start.vehicle) == "patrol_car" and str(d.objectives[0].kind) == "tail", "the cop's drill in the patrol car with a tail")
	var bad: Dictionary = (d as Dictionary).duplicate(true)
	bad.actors[0].erase("to")
	t.ok(Schema.check(bad).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a fleeing chaser without its place is refused")
	var bad2: Dictionary = (d as Dictionary).duplicate(true)
	bad2.actors[0]["mode"] = "hunt"
	t.ok(Schema.check(bad2).any(func(e: Dictionary) -> bool: return str(e.rule) == "actors"), "a tail of a chaser that does not flee is refused")
