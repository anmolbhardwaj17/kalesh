## The traffic's data and pure parts (P2-161): the kinds and the golden street zone hold the numbers of
## GOLDEN_STREET.md section 6 row 9, a mix is dealt in its exact shares, the signal's phases, its countdown and what it
## tells a vehicle at each aspect, the footprint scan and the lane beside, the lanes beside a piece by its id, and the
## signal head's lenses and countdown face lying where the countdown shader looks for them. The run itself (2 minutes
## on the real tiles: no overlap, no body off its lane, stops at the red) is the scenario golden_pd01_life.
extends RefCounted

const Bodies := preload("res://ai/traffic_bodies.gd")
const Zone := preload("res://ai/traffic_zone.gd")
const Signals := preload("res://ai/traffic_signals.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Audit := preload("res://ai/traffic_audit.gd")
const Standins := preload("res://vehicles/vehicle_standins.gd")
const KitGeo := preload("res://scenes/standin/geo.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const SignalKind := preload("res://world/props/kinds/traffic_signal.gd")
const MODES := ["car", "auto", "two_wheeler", "cycle", "emergency"]

var t: RefCounted
var tree: SceneTree


## A lanes system with no tiles: every piece is unloaded.
class NoLanes extends RefCounted:
	func piece(_id: String) -> Dictionary:
		return {}


func test_kinds_are_whole_and_a_cycle_rickshaw_is_slow() -> void:
	var kinds := Bodies.kinds()
	for id: String in ["car", "car_any", "auto", "two_wheeler", "erick", "cycle_rick", "bus"]:
		t.ok(kinds.has(id), "kind %s is in kinds.json" % id)
	for id: String in kinds:
		var k: Dictionary = kinds[id]
		t.ok(str(k.get("mode", "")) in MODES, "%s drives as an access mode of the lane model (%s)" % [id, k.get("mode")])
		t.ok(float(k.get("speed", 0.0)) > 0.0 and (k.get("half", []) as Array).size() == 2, "%s has a speed and a footprint" % id)
		var body: Dictionary = k.get("body", {})
		t.ok(body.has("set") or body.has("model") or body.has("standin"), "%s names what is drawn for it" % id)
		var red: Dictionary = k.get("red", {})
		t.ok(float(red.get("jump", 0.0)) + float(red.get("creep", 0.0)) <= 1.0, "%s: the red habits are shares of one draw" % id)
	var rick: Dictionary = kinds.cycle_rick
	t.ok(str(rick.mode) == "cycle", "a cycle rickshaw drives as mode cycle (the only wheels the Chowk lets in)")
	t.less(float(rick.speed) * float((rick.vary as Array)[1]) * 3.6, 10.0, "the fastest cycle rickshaw stays under 10 km/h")
	t.ok(str(kinds.erick.mode) == "auto", "an e-rickshaw is kept out where autos are")
	# the owner's rule of 20 Nov: every car and bus stops, 5 to 15 percent of two-wheelers and autos creep or jump
	for id: String in ["car", "car_any", "bus"]:
		var r: Dictionary = kinds[id].red
		t.ok(float(r.creep) + float(r.jump) + float(r.early_p) == 0.0, "every %s stops at a red" % id)
	for id: String in ["two_wheeler", "auto"]:
		var r: Dictionary = kinds[id].red
		var share := float(r.creep) + float(r.jump) + float(r.early_p)
		t.ok(share >= 0.05 and share <= 0.15 + 1e-9, "5 to 15 percent of %s creep, jump or set off early (%.0f)" % [id, share * 100.0])
	for id: String in Bodies.RING_KIND.values():
		t.ok(kinds.has(id), "the ring's kind %s exists" % id)


func test_the_golden_zone_holds_the_design_numbers() -> void:
	var z: Dictionary = Zone.zones().get("pd01", {})
	t.ok(not z.is_empty(), "the zone pd01 is in zones.json")
	if z.is_empty():
		return
	# the day flow and mix of one carriageway, from its sources (northbound: ids nb_*)
	var per_min := {}
	var total := 0.0
	for s: Dictionary in z.sources:
		if not str(s.id).begins_with("nb_"):
			continue
		if s.has("everyS"):
			per_min[str(s.kind)] = float(per_min.get(str(s.kind), 0.0)) + 60.0 / float(s.everyS)
			total += 60.0 / float(s.everyS)
			continue
		var mix: Dictionary = z.mixes[str(s.mix)]
		var sum := 0.0
		for k: String in mix:
			sum += float(mix[k])
		for k: String in mix:
			per_min[k] = float(per_min.get(k, 0.0)) + float(s.perMin) * float(mix[k]) / sum
		total += float(s.perMin)
	t.ok(total * 2.0 >= 30.0 and total * 2.0 <= 60.0, "30 to 60 vehicles pass a carriageway's stand line in 2 minutes by day (%.1f)" % (total * 2.0))
	for row: Array in [["auto", 25.0, 35.0], ["two_wheeler", 30.0, 40.0], ["car", 15.0, 25.0], ["erick", 5.0, 15.0]]:
		var share := float(per_min.get(row[0], 0.0)) / total * 100.0
		t.ok(share >= float(row[1]) + 2.0 and share <= float(row[2]) - 2.0, "%s are %.1f percent of the day mix, well inside %d to %d" % [row[0], share, int(row[1]), int(row[2])])
	t.near(float(per_min.get("bus", 0.0)) * 2.0, 1.0, 0.3, "about one bus a minute over both carriageways")
	for s: Dictionary in z.sources:
		if str(s.id).begins_with("chowk"):
			t.ok((z.mixes[str(s.mix)] as Dictionary).keys() == ["cycle_rick"], "only cycle rickshaws are put down in the Chowk (%s)" % s.id)
	# no car turns at the crossing: every listed turn but the rickshaws' turn back is shut
	for path: String in z.turns:
		t.ok(float(z.turns[path]) == 0.0 or path == "jn560827592.8:0", "the turn %s is shut (the turn back inside the Chowk mouth is the one open)" % path)
	t.ok(Zone.light_of(15.0) == "day" and Zone.light_of(19.0) == "dusk" and Zone.light_of(22.0) == "night" and Zone.light_of(5.0) == "night", "day, dusk and night split as the target board does")
	var w := Zone.km_world([0.705, 4.71], Vector2(621.6, 467.2))
	t.near(w.x, 1326.6, 1e-3, "game km to world metres, x")
	t.near(w.z, -4242.8, 1e-3, "game km to world metres, z (north is -Z)")


func test_a_mix_is_dealt_in_its_exact_shares() -> void:
	var z := Zone.new()
	z.d = Zone.zones().get("pd01", {})
	z._rng.seed = 3
	var s := {"spec": {"mix": "nsm_kerb"}, "deck": []}
	var got := {}
	for n in Zone.DECK:
		var k := z._deal(s)
		got[k] = int(got.get(k, 0)) + 1
	var mix: Dictionary = z.d.mixes.nsm_kerb
	for k: String in mix:
		t.ok(absf(float(got.get(k, 0)) - float(mix[k]) * Zone.DECK) < 1.0, "one deck of %d holds %s in its share (%d of %.1f)" % [Zone.DECK, k, int(got.get(k, 0)), float(mix[k]) * Zone.DECK])
	t.ok((s.deck as Array).is_empty(), "the deck is dealt out, the next card starts a new one")
	t.ok(z.turn_weight("jn560827592.1:0", true) == 0.0 and z.turn_weight("jn560827592.8:0", false) == 3.0, "a listed turn has its weight, straightest or not")
	t.ok(z.turn_weight("s436.2:1", true) == 1.0 and z.turn_weight("jn11133944376.7:0", false) == 0.0, "a way not listed is taken only when it is the straightest on")


## A deck's cards are spread (P2-292): any 18 cards in a row (a source's 2 minutes) hold each kind of the mix to within
## 2 cards of its share, across deck boundaries, for every mix of the golden zone.
func test_any_run_of_cards_holds_the_mix() -> void:
	var z := Zone.new()
	z.d = Zone.zones().get("pd01", {})
	for mix: String in ["nsm_kerb", "nsm_median"]:
		z._rng.seed = 11
		var s := {"spec": {"mix": mix}, "deck": []}
		var cards := []
		for n in Zone.DECK * 4:
			cards.append(z._deal(s))
		var shares: Dictionary = z.d.mixes[mix]
		var total := 0.0
		for k: String in shares:
			total += float(shares[k])
		var worst := 0.0
		for at in cards.size() - 18:
			var run := cards.slice(at, at + 18)
			for k: String in shares:
				worst = maxf(worst, absf(float(run.count(k)) - float(shares[k]) / total * 18.0))
		t.ok(worst <= 2.0, "%s: every run of 18 cards within %.1f cards of the shares (2 at most)" % [mix, worst])
	var r := RandomNumberGenerator.new()
	r.seed = 1
	var spread := Zone.spread(["a", "a", "a", "a", "b", "b", "b", "b", "c", "c"], r)
	t.ok(spread.size() == 10 and spread.count("a") == 4 and spread.count("c") == 2, "spreading keeps every card")


func _signals() -> Node3D:
	var s: Node3D = Signals.new()
	s.setup(NoLanes.new(), null)
	return s


func test_the_signal_runs_its_phases_and_counts_down_to_one() -> void:
	var s := _signals()
	var sig: Dictionary = s.signals.get("pd01_crossing", {})
	t.ok(not sig.is_empty(), "the Red Fort crossing's signal is in signals.json")
	if sig.is_empty():
		s.free()
		return
	t.near(float(sig.cycle_s), 72.0, 1e-6, "its cycle is 72 s")
	for ph: Dictionary in sig.phases:
		var want_s := [20.0, 45.0] if ph.has("go") else [3.0, 3.0] if ph.has("amber") else [2.0, 2.0]
		t.ok(float(ph.s) >= want_s[0] and float(ph.s) <= want_s[1], "a phase of %s s is inside the owner's numbers (green 20 to 45, amber 3, all red 2)" % ph.s)
	# [sim second, main aspect, shows, chowk aspect]
	for row: Array in [[0.0, 2, 42, 0], [41.2, 2, 1, 0], [42.5, 1, 0, 0], [45.5, 0, 27, 0], [47.5, 0, 25, 2], [66.5, 0, 6, 2], [71.4, 0, 1, 0], [72.0, 2, 42, 0]]:
		s.t = float(row[0])
		var main: Dictionary = s._state(sig, "main")
		var chowk: Dictionary = s._state(sig, "chowk")
		t.ok(int(main.aspect) == int(row[1]) and int(chowk.aspect) == int(row[3]), "at %.1f s main is %s and the Chowk %s" % [row[0], ["red", "amber", "green"][int(row[1])], ["red", "amber", "green"][int(row[3])]])
		t.ok(Signals._shown(main) == int(row[2]), "at %.1f s the main heads show %d (%d)" % [row[0], int(row[2]), Signals._shown(main)])
	# the groups are never green together, and each second of a cycle the countdown steps by one
	var last := -1
	for k in 144:
		s.t = float(k) * 0.5
		var m: Dictionary = s._state(sig, "main")
		var c: Dictionary = s._state(sig, "chowk")
		t.ok(not (int(m.aspect) != 0 and int(c.aspect) != 0), "main and the Chowk are never open together (%.1f s)" % s.t)
		var shows := Signals._shown(m)
		if k % 2 == 0:
			t.ok(last < 0 or shows == 0 or last == 0 or shows == last - 1 or (last == 1 and shows > 1), "the countdown steps a second at a time (%d after %d at %.0f s)" % [shows, last, s.t])
			last = shows
	s.free()


func test_what_the_signal_tells_a_vehicle() -> void:
	var s := _signals()
	s.reset(5)
	var law := {"red": {"creep": 0.0, "creep_m": 0.0, "jump": 0.0, "early": 0.0, "early_p": 0.0}}
	var p := {"length": 43.0}
	var car := {"piece": "s436.2:1", "s": 20.0, "hl": 2.0, "speed": 8.0, "k": law}
	s.step(1.0 / 60.0, 10.0)
	t.ok(is_inf(s.room(car, p, "jn560827592.3:0", false, 0.05)), "green: go")
	t.ok(is_inf(s.room({"piece": "s125.1:0", "s": 1.0, "hl": 2.0, "speed": 8.0, "k": law}, p, "", false, 0.05)), "a piece with no signal: go")
	# amber at 42 s: 16 m from the line at 8 m/s it can stop (needs 10.7 m); at 3 m from it, it cannot and goes on
	s.step(1.0 / 60.0, 42.5)
	t.near(s.room(car, p, "jn560827592.3:0", false, 0.05), 43.0 - 5.0 - 22.0 - Signals.LINE_GAP_M, 1e-4, "amber with room to stop: its front may go to half a metre before the line")
	var late := {"piece": "s436.3:1", "s": 33.0, "hl": 2.0, "speed": 8.0, "k": law}
	t.ok(is_inf(s.room(late, p, "jn560827592.2:0", false, 0.05)), "amber too near to stop: it goes on")
	# red at 45 s
	s.step(1.0 / 60.0, 46.0)
	t.ok(is_inf(s.room(late, p, "jn560827592.2:0", false, 0.05)), "and it stays committed through the red that follows")
	t.near(s.room(car, p, "jn560827592.3:0", false, 0.05), 15.5, 1e-4, "red: the same stop point")
	var at_line := {"piece": "s436.2:1", "s": 35.6, "hl": 2.0, "speed": 0.0, "k": law}
	t.ok(s.room(at_line, p, "jn560827592.3:0", false, 0.05) == 0.0, "red, front at the stop point: stand")
	t.ok(is_inf(s.room({"piece": "s436.2:1", "s": 30.0, "hl": 1.2, "speed": 2.0, "k": law}, p, "jn560827592.0:0", false, 0.05)), "a movement that never waits (the left turn into the Chowk) goes on red")
	t.ok(int(s.audit.ranRed) == 0, "no front past the line on red so far")
	var runner := {"piece": "s5127.2:1", "s": 172.0, "hl": 2.0, "speed": 8.0, "k": law, "red": {"n": int(s.signals.pd01_crossing.groups.main.red), "habit": "stop", "early": 0.0, "creep": 0.0, "counted": false, "over": false, "ran": false}}
	s.room(runner, {"length": 175.0}, "jn560827592.6:0", false, 0.05)
	t.ok(int(s.audit.ranRed) == 1, "a law-abiding front 4 m past the line on red is counted")
	# a jumper goes when the box is empty, never when another group is in it
	var bike := {"piece": "s436.2:1", "s": 30.0, "hl": 1.0, "speed": 3.0, "k": {"red": {"creep": 0.0, "creep_m": 0.0, "jump": 1.0, "early": 0.0, "early_p": 0.0}}}
	t.ok(not is_inf(s.room(bike, p, "jn560827592.3:0", true, 0.05)), "a jumper waits while the box is busy")
	t.ok(is_inf(s.room(bike, p, "jn560827592.3:0", false, 0.05)) and int(s.audit.jumped) == 1, "and goes through when it is empty (counted once)")
	bike["kind"] = "two_wheeler"
	# a creeper at the front rolls on a little, never further than its kind says
	var creeper := {"piece": "s436.3:1", "s": 36.0, "hl": 1.0, "speed": 0.0, "k": {"red": {"creep": 1.0, "creep_m": 2.0, "jump": 0.0, "early": 0.0, "early_p": 0.0}}}
	var room := 0.0
	for k in 400:
		room = s.room(creeper, p, "jn560827592.2:0", false, 0.05)
	t.near(room, 43.0 - 5.0 - 37.0 - Signals.LINE_GAP_M + 2.0, 1e-3, "a creeper's stop point moves 2 m past its first one")
	t.ok(int(s.audit.crept) == 1 and int(s.audit.ranRed) == 1, "a creep is counted as a creep, not as running the red")
	s.free()


func _body(x: float, z: float, hl := 2.0, hw := 0.9) -> Dictionary:
	return {"p": Vector3(x, 0.0, z), "f": Vector3(0, 0, -1), "l": Vector3(-1, 0, 0), "hl": hl, "hw": hw, "vis": true}


func test_the_room_ahead_and_the_lane_beside() -> void:
	# a body heading north at the origin; east is +X, so the lane on its right is at x +3.3 (left is -X)
	var ahead := [_body(0, 0), _body(0, -12)]
	var fr := TG.free_ahead(0, ahead, TG.grid(ahead, 24.0), 24.0)
	t.near(fr.x, 8.0, 1e-4, "a body 12 m ahead in the lane: 8 m bumper to bumper")
	t.ok(int(fr.y) == 1, "and it is the body that limits the room")
	var beside := [_body(0, 0), _body(3.3, -12)]
	t.ok(is_inf(TG.free_ahead(0, beside, TG.grid(beside, 24.0), 24.0).x), "a body in the next lane is not in the way")
	var alongside := [_body(0, 0), _body(3.3, 1.0)]
	t.ok(not TG.side_free(0, alongside, TG.grid(alongside, 24.0), 24.0, -3.3, 6.0, 4.0), "no moving over with a body alongside in that lane")
	var clear := [_body(0, 0), _body(3.3, -30.0), _body(0, -6.0)]
	t.ok(TG.side_free(0, clear, TG.grid(clear, 24.0), 24.0, -3.3, 6.0, 4.0), "the lane is free when its bodies are far ahead, and the body in line ahead does not count")
	var half := [_body(0, 0), _body(2.3, 5.0)]
	t.ok(not TG.side_free(0, half, TG.grid(half, 24.0), 24.0, -3.3, 6.0, 4.0), "a body moving over between the two lanes, just behind, is in the way")
	var follower := [_body(0, 0), _body(0.4, 6.0)]
	t.ok(TG.side_free(0, follower, TG.grid(follower, 24.0), 24.0, -3.3, 6.0, 4.0), "the body that follows in line is not: it sees the one ahead move")
	var bikes := [_body(-1.0, 0, 0.95, 0.3), _body(0.9, -0.5, 0.95, 0.3)]
	t.ok(is_inf(TG.free_ahead(0, bikes, TG.grid(bikes, 24.0), 24.0).x), "two bikes ride side by side in one lane")
	var hit := [_body(0, 0), _body(0.5, -3.0)]
	var found := TG.overlaps(hit, 2, TG.grid(hit, 24.0), 24.0, 0.1)
	t.ok(found.size() == 1 and float(found[0][2]) > 0.5, "two bodies inside each other are found through the grid (%s)" % [found])


## The traffic node as Habits.slide reads it: the bodies and their grid.
class SlideHost extends Node:
	const CELL_M := 24.0
	var bodies: Array = []
	var grid: Dictionary = {}


## (P2-546) One lane change at a steady speed: the most the body's heading (a.yaw, left of the lane) is off the
## path it drives (the chord of each tick), in degrees, the largest yaw, and the metres driven to the new lane.
func _lane_change(speed: float, shift: float) -> Dictionary:
	var host := SlideHost.new()
	var a := _body(0, 0)
	a.merge({"lat": shift, "bias": 0.0, "from": "s1.1:0", "speed": speed, "k": {}})
	host.bodies = [a]
	host.grid = TG.grid(host.bodies, 24.0)
	var dt := 1.0 / 60.0
	var worst := 0.0
	var top := 0.0
	var driven := 0.0
	for n in 3600:
		var lat0 := float(a.lat)
		var yaw0 := float(a.get("yaw", 0.0))
		Habits.slide(host, a, 0, dt)
		var yaw1 := float(a.get("yaw", 0.0))
		driven += speed * dt
		var path := atan2(float(a.lat) - lat0, speed * dt)
		worst = maxf(worst, absf(path - (yaw0 + yaw1) * 0.5))
		top = maxf(top, absf(yaw1))
		if str(a.from) == "":
			break
	host.free()
	return {"worst": rad_to_deg(worst), "top": rad_to_deg(top), "driven": driven, "lat": float(a.lat), "done": str(a.from) == ""}


func test_a_lane_change_steers_and_never_slides_sideways() -> void:
	# standing still: no sideways move at all (the owner's 2026-11-27 note: traffic slid left round the player)
	var host := SlideHost.new()
	var a := _body(0, 0)
	a.merge({"lat": 3.3, "bias": 0.0, "from": "s1.1:0", "speed": 0.0, "k": {}})
	host.bodies = [a]
	host.grid = TG.grid(host.bodies, 24.0)
	for n in 120:
		Habits.slide(host, a, 0, 1.0 / 60.0)
	t.near(float(a.lat), 3.3, 1e-6, "a body that stands does not move sideways (lat %.3f after 2 s)" % float(a.lat))
	host.free()
	var runs := {}
	for v: float in [1.0, 4.0, 8.0, 14.0]:
		var r := _lane_change(v, 3.3)
		runs[v] = r
		print("P2-546 lane change at %.0f m/s: heading off its path %.2f deg at most, turn %.1f deg at most, %.1f m to the new lane" % [v, float(r.worst), float(r.top), float(r.driven)])
		t.ok(bool(r.done) and absf(float(r.lat)) < 0.03, "at %.0f m/s the body reaches the new lane (lat %.2f)" % [v, float(r.lat)])
		t.less(float(r.worst), 5.0, "at %.0f m/s the heading follows the path within 5 degrees (%.2f)" % [v, float(r.worst)])
		t.ok(float(r.top) > 4.0, "at %.0f m/s the body turns toward the new lane (%.1f degrees at most)" % [v, float(r.top)])
		t.less(float(r.top), 45.0, "at %.0f m/s it never turns more than 45 degrees (%.1f)" % [v, float(r.top)])
	t.ok(float(runs[14.0].driven) > float(runs[4.0].driven) * 1.5, "the curve grows with speed (%.1f m at 4 m/s, %.1f m at 14 m/s)" % [float(runs[4.0].driven), float(runs[14.0].driven)])
	t.less(float(runs[14.0].top), 15.0, "at 50 km/h the turn is gentle (%.1f degrees)" % float(runs[14.0].top))
	# a car standing 1.6 m behind a body that stands pulls out round it: its turned body's inner front corner passes
	# the body's side; on a long curve (begun at 8 m/s) it would not, so it brakes for it instead
	var me := _body(0, 0)
	me.merge({"lat": -3.3, "bias": 0.0, "from": "s1.1:0", "speed": 0.0, "k": {}})
	Habits._curve(me, 0.0)
	var stopped := _body(0, -5.6)
	t.ok(Habits._clears(me, stopped, 1.6, 1.0), "from a stand the pull-out clears the body 1.6 m ahead (curve %.1f m)" % float(me.cl))
	me.speed = 8.0
	Habits._curve(me, 0.0)
	t.ok(not Habits._clears(me, stopped, 1.6, 1.0), "a long curve (%.1f m) does not clear a body 1.6 m ahead" % float(me.cl))
	me.speed = 1.0
	me.cu = 0.1
	me.lat = Habits.curve_at(me, 0.1).x
	var host2 := SlideHost.new()
	host2.bodies = [me]
	host2.grid = TG.grid(host2.bodies, 24.0)
	var yaw_before := atan(Habits.curve_at(me, 0.1).y)
	me.yaw = yaw_before
	Habits.slide(host2, me, 0, 1.0 / 60.0)
	t.less(float(me.cl), 10.0, "slowed to a crawl, it takes the rest on a tighter curve (%.1f m)" % float(me.cl))
	t.less(absf(float(me.yaw) - yaw_before), deg_to_rad(1.0), "and keeps its turn across the change (%.2f to %.2f degrees)" % [rad_to_deg(yaw_before), rad_to_deg(float(me.yaw))])
	host2.free()


func test_the_lanes_beside_a_piece() -> void:
	t.ok(Array(Habits.siblings("s3815.2:1")) == ["s3815.3:1", "s3815.1:1"], "the lanes beside s3815.2:1 are lanes 3 and 1 of the same strip and part")
	t.ok(Habits.siblings("oddname").is_empty(), "an id with no lane number has none")


func test_stand_in_bodies_fit_their_footprints() -> void:
	for kind: String in Standins.SIZES:
		var s := KitGeo.Sink.new()
		t.ok(Standins.build(s, kind, 1), "%s is a body this file builds" % kind)
		var mesh := s.to_mesh({})
		var box := mesh.get_aabb()
		var size: Array = Standins.SIZES[kind]
		t.ok(mesh.get_surface_count() > 0 and box.size.y > 1.0, "%s is a real shape (%.2f m tall)" % [kind, box.size.y])
		t.less(box.size.z, float(size[0]) + 0.1, "%s is no longer than its footprint (%.2f m)" % [kind, box.size.z])
		t.less(box.size.x, float(size[1]) + 0.1, "%s is no wider than its footprint (%.2f m)" % [kind, box.size.x])
		t.near(box.position.y, 0.0, 0.06, "%s stands on the ground" % kind)
	t.ok(not Standins.build(KitGeo.Sink.new(), "hatch", 0), "a kind it does not build is left to the caller")


## The countdown shader finds a signal head's parts by where they lie on the model: the kind must put them there.
func test_the_signal_head_is_where_the_countdown_shader_looks() -> void:
	var k := PropLib.kind("traffic_signal")
	t.ok(not k.is_empty(), "the traffic signal is in the prop library")
	if k.is_empty():
		return
	var mesh: Mesh = k.lods[0]
	var lens_y := SignalKind.HEAD_C.y
	var found := false
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if not (mat is ShaderMaterial) or (mat as ShaderMaterial).shader != PropLib.GLOW_SHADER:
			continue
		found = true
		var sm := mat as ShaderMaterial
		t.near(float(sm.shader.get_shader_uniform_list().size()), 4.0, 0.0, "the shader has its four numbers (energy and the three heights)")
		var verts: PackedVector3Array = mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX]
		var lens := [0, 0, 0]
		var face_lo := INF
		var face_hi := -INF
		var face_x := 0.0
		for v in verts:
			if v.y > lens_y - 0.55:
				var idx := 0 if v.y - lens_y > 0.165 else 2 if v.y - lens_y < -0.165 else 1
				lens[idx] += 1
				t.ok(absf(v.y - (lens_y + [0.33, 0.0, -0.33][idx])) <= SignalKind.LENS_R + 0.02, "a lens vertex lies in its own band (%.3f)" % v.y)
			else:
				face_lo = minf(face_lo, v.y)
				face_hi = maxf(face_hi, v.y)
				face_x = maxf(face_x, absf(v.x))
		t.ok(lens[0] > 0 and lens[0] == lens[1] and lens[1] == lens[2], "three lenses of the same build, red at the top (%s)" % [lens])
		t.near(face_lo, SignalKind.TIMER_C.y - 0.12, 0.002, "the countdown face starts 12 cm under its middle")
		t.near(face_hi, SignalKind.TIMER_C.y + 0.12, 0.002, "and ends 12 cm over it")
		t.near(face_x, 0.15, 0.002, "and is 30 cm wide: two digits at plus and minus 6.5 cm")
	t.ok(found, "the head has a surface drawn by the countdown shader")
	t.near(SignalKind.TIMER_C.y, 2.8, 1e-6, "the shader's timer_y is the kind's")
	t.near(lens_y, 3.55, 1e-6, "the shader's lens_y is the kind's")


## (P2-648) The traffic e-rickshaw draws the procedural model (vehicle_proc_erick.gd), not the old grey stand-in: inside
## the traffic budget (6,000 triangles, a fifth of a car's), its box the kind's footprint, every part inside that box,
## and a seated driver on the front seat under the canopy with his hands at the handlebar.
func test_the_erickshaw_draws_its_model_and_a_seated_driver() -> void:
	const VehicleModels := preload("res://vehicles/vehicle_models.gd")
	var a := {"id": 4, "k": Bodies.kind("erick")}
	var mesh: Mesh = Bodies.mesh_for(a, 7, "default", false, {})
	t.ok(str(a.get("model", "")) == "proc_veh_erickshaw", "an e-rickshaw draws proc_veh_erickshaw (%s)" % a.get("model", ""))
	if not mesh is ArrayMesh:
		return
	var tris := VehicleModels.triangles(mesh)
	print("  e-rickshaw: %d triangles" % tris)
	t.ok(tris > 1000 and tris <= 6000, "e-rickshaw %d triangles (traffic budget 6,000)" % tris)
	var half: Array = a.k.half
	t.near(float(a.hl), float(half[0]), 0.05, "its length is the kind's footprint")
	t.near(float(a.hw), float(half[1]), 0.05, "its width is the kind's footprint")
	var box := mesh.get_aabb()
	t.ok(box.position.x >= -float(a.hw) - 0.01 and box.end.x <= float(a.hw) + 0.01 and box.position.z >= -float(a.hl) - 0.01
		and box.end.z <= float(a.hl) + 0.01 and box.position.y >= -0.01 and box.end.y <= float(a.hh) + 0.01, "every part inside its box (%s)" % box)
	t.ok(a.get("rider") is Mesh, "a driver sits on it")
	if not a.get("rider") is Mesh:
		return
	var r: AABB = (a.rider as Mesh).get_aabb()
	t.ok(r.end.y < 1.86 and r.end.y > 1.6, "the driver's head is under the canopy (top %.2f m)" % r.end.y)
	t.ok(r.position.z > -1.2 and r.end.z < -0.25, "the driver sits at the front, behind the cowl (z %.2f to %.2f)" % [r.position.z, r.end.z])
	t.ok(absf(r.get_center().x) < 0.02 and r.size.x < 0.8, "the driver sits in the middle (%.2f m wide)" % r.size.x)


## (P2-775) Every traffic auto has its driver: the delivered model (model_veh_auto_rickshaw, 1.74 m high, roof underside
## 1.64 m, seat cushion 0.75 m from z -0.40 to 0, floor 0.25 m, cabin walls 0.38 m off the middle) carries a seated
## driver as a child mesh inside that cabin, his head under the roof and his hands forward at the handlebar (z -0.85);
## the stand-in auto (--vehicle-models=off) draws one in its own mesh. His clothes are the v1 auto_driver look.
func test_every_auto_has_a_seated_driver() -> void:
	t.ok(bool((Bodies.kind("auto").body as Dictionary).get("rider", false)), "the auto kind seats a rider")
	var a := {"id": 5, "k": Bodies.kind("auto")}
	var mesh: Mesh = Bodies.mesh_for(a, 7, "default", false, {})
	t.ok(str(a.get("model", "")) == "model_veh_auto_rickshaw", "an auto draws the delivered model (%s)" % a.get("model", ""))
	if not mesh is Mesh or str(a.get("model", "")) != "model_veh_auto_rickshaw":
		return
	t.ok(a.get("rider") is Mesh, "a driver sits in it")
	if not a.get("rider") is Mesh:
		return
	var r: AABB = (a.rider as Mesh).get_aabb()
	print("  auto driver box: %s" % r)
	t.ok(r.end.y < 1.635 and r.end.y > 1.5, "his head is under the roof (top %.3f m, roof 1.64)" % r.end.y)
	t.ok(r.position.y > 0.22, "his feet rest on the floor (lowest %.3f m, floor 0.25)" % r.position.y)
	t.ok(absf(r.get_center().x) < 0.02 and r.size.x < 0.74, "he sits in the middle, inside the cabin walls (%.2f m wide)" % r.size.x)
	t.ok(r.position.z > -1.0 and r.position.z < -0.8, "his hands reach the handlebar (front %.2f m)" % r.position.z)
	t.ok(r.end.z < 0.05, "his back is at the seat back (z %.2f)" % r.end.z)
	# the stand-in body draws its driver as a child mesh of its own (P2-308: a crowd rider takes his seat near)
	var sa := {"id": 5, "k": {"body": {"standin": "auto", "rider": true}}}
	var sm: Mesh = Bodies.mesh_for(sa, 7, "default", false, {})
	t.ok(sm is Mesh and sa.get("rider") is Mesh and (sa.rider as Mesh).get_aabb().end.y < 1.84, "the stand-in auto keeps its driver under its canopy")
	t.ok(sa.get("seat") is Vector3 and a.get("seat") is Vector3, "both autos name the seat a crowd rider takes")
	# his clothes: the v1 auto_driver look of looks.json
	var looks: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/people/looks.json"))
	var drv := {}
	for l: Dictionary in looks.get("looks", []):
		if str(l.get("id", "")) == "auto_driver":
			drv = l
	t.ok(not drv.is_empty(), "looks.json has the auto_driver look")
	for i in Bodies.DRIVER_TOP.size():
		t.ok((drv.get("top", []) as Array).has("#" + (Bodies.DRIVER_TOP[i] as Color).to_html(false)), "shirt %d is the look's" % i)
		t.ok((drv.get("bottom", []) as Array).has("#" + (Bodies.DRIVER_BOTTOM[i] as Color).to_html(false)), "trousers %d are the look's" % i)


## (P2-653) A parked e-rickshaw draws the same procedural model from the parked table (plot_dress.gd), not the old grey
## stand-in: a pick of the kind is proc_veh_erickshaw in one of the set's e-rickshaw paints with wear, its parked bands
## (close, near, mid, far) built, and no driver (the parked table hands out bodies only). The rolled curtains sag and
## the route stickers sit on the valances: still every part inside the footprint, under the traffic budget.
func test_parked_erickshaw_draws_the_model() -> void:
	const VehicleSet := preload("res://vehicles/vehicle_set.gd")
	const VehicleModels := preload("res://vehicles/vehicle_models.gd")
	t.ok(VehicleSet.has_parked("erick"), "the parked table has an e-rickshaw mix")
	var paints: Array = (VehicleSet.data().paints as Dictionary).get("erick", [])
	var seen := {}
	for seed in 12:
		var pk := VehicleSet.parked_pick("erick", 1000 + seed * 7919, "")
		t.ok(str(pk.get("id", "")) == "proc_veh_erickshaw", "a parked e-rickshaw picks proc_veh_erickshaw (%s)" % pk.get("id", ""))
		if pk.is_empty():
			return
		t.ok(("#" + (pk.paint as Color).to_html(false)) in paints, "its paint is one of the set's e-rickshaw paints (%s)" % (pk.paint as Color).to_html(false))
		t.ok(float(pk.wear) >= 0.25 and float(pk.wear) <= 0.85, "it wears (%.2f)" % float(pk.wear))
		seen[(pk.paint as Color).to_html(false)] = true
	t.ok(seen.size() >= 3, "a rank shows several paints (%d of 12 picks)" % seen.size())
	var m := VehicleModels.model("proc_veh_erickshaw")
	var bands := VehicleModels.parked_bands(m)
	for b: String in ["close", "near", "mid", "far"]:
		t.ok(bands.get(b) is ArrayMesh, "parked band %s built" % b)
	var dims: Array = (m.meta as Dictionary).dims
	var box: AABB = (m.traffic as ArrayMesh).get_aabb()
	var tris := VehicleModels.triangles(m.traffic as ArrayMesh)
	print("  parked e-rickshaw: %d triangles, box %s" % [tris, box])
	t.ok(tris <= 6000, "the e-rickshaw %d triangles (traffic budget 6,000)" % tris)
	t.ok(box.end.x <= float(dims[0]) * 0.5 + 0.01 and box.position.x >= -float(dims[0]) * 0.5 - 0.01
		and absf(box.position.z) <= float(dims[2]) * 0.5 + 0.01 and box.end.z <= float(dims[2]) * 0.5 + 0.01,
		"the sagging curtains and the stickers stay inside its dims (%s)" % box)


## The traffic node as the audit reads it: the bodies, the audit and the clock.
class AuditHost extends Node:
	var bodies: Array = []
	var audit: Dictionary = {}
	var now := 0.0


## (P2-769) The slide count (traffic_audit.gd slides): a body whose rear axle moves along its heading is not counted, one
## pushed sideways (standing, or at a slant over 12 degrees) is, and a put down far away is not.
func test_a_body_sliding_sideways_is_counted() -> void:
	var host := AuditHost.new()
	host.audit = Audit.fresh()
	var a := _body(0, 0)
	a["dp"] = Vector3(0, 0, 0)
	a["hd"] = Vector3(0, 0, -1)
	a["kind"] = "bus"
	host.bodies = [a]
	Audit.slides(host, 1)
	a.dp = Vector3(0.02, 0, -1.0)
	Audit.slides(host, 1)
	t.ok(int(host.audit.slides) == 0, "a body driving on (1 m ahead, 2 cm across) does not slide")
	a.dp = Vector3(0.32, 0, -1.0)
	Audit.slides(host, 1)
	t.ok(int(host.audit.slides) == 1 and float(host.audit.slideMaxM) >= 0.29, "a body pushed 0.3 m sideways while standing slides (%s)" % [host.audit.slideList])
	a.dp = Vector3(0.62, 0, -2.0)
	Audit.slides(host, 1)
	t.ok(int(host.audit.slides) == 2, "one moving 1 m on and 0.3 m across with its body straight slides (17 degrees)")
	a.dp = Vector3(40.0, 0, -2.0)
	Audit.slides(host, 1)
	t.ok(int(host.audit.slides) == 2, "a put down 40 m away is not a slide")
	host.free()


## (P2-769) A body beside its lane's line (lat) moves smoothly round a corner of the polyline: before, the direction
## snapped at the corner and a body 3.3 m off the line (just after it moved over, s5150.3:1) jumped 0.1 m sideways.
func test_a_body_off_the_line_rounds_a_corner_smoothly() -> void:
	var c := deg_to_rad(8.0)
	var p := {"pts": PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -10), Vector3(-10.0 * sin(c), 0, -10.0 - 10.0 * cos(c))]), "width": 3.3}
	var worst := 0.0
	var last := Vector3.INF
	for n in 200:
		var s := 9.0 + n * 0.01
		var fr := TG.frame(p, s, 0.9, false)
		var dir: Vector3 = fr[1]
		var at: Vector3 = (fr[0] as Vector3) + Vector3(dir.z, 0.0, -dir.x).normalized() * 3.3
		if last != Vector3.INF:
			var mv := at - last
			worst = maxf(worst, absf(mv.dot(Vector3(dir.z, 0.0, -dir.x).normalized())))
		last = at
	t.less(worst, 0.005, "3.3 m beside an 8 degree corner, no step moves the body more than 5 mm across (%.4f m)" % worst)
	var mid := TG.frame(p, 5.0, 0.9, false)
	t.ok((mid[1] as Vector3).distance_to(Vector3(0, 0, -1)) < 0.25 and (mid[0] as Vector3).distance_to(Vector3(0, 0, -5)) < 1e-4, "mid segment the point stays on the line (%s)" % [mid])


## (P2-769) A long body whose middle a body has passed still limits its room by its nose: a bus standing on a bend of
## the next lane, turned 12 degrees toward it, its middle 1 m behind (before: no room limit, a two-wheeler rode through
## the bus's nose at 9.4 m/s on s3815, golden_pd01_life).
func test_a_bus_nose_over_the_lane_limits_the_room() -> void:
	var a := _body(0, 0)
	var bus := _body(-2.9, 1.0, 6.0, 1.47)
	var yaw := deg_to_rad(12.0)
	bus["hd"] = Vector3(sin(yaw), 0.0, -cos(yaw))
	var bodies := [a, bus]
	var fr := TG.free_ahead(0, bodies, TG.grid(bodies, 24.0), 24.0)
	t.ok(int(fr.y) == 1 and fr.x < 3.0, "the bus's nose 4.6 m ahead over the lane limits the room (%.2f m)" % fr.x)
	var straight := _body(-3.3, 1.0, 6.0, 1.47)
	var b2 := [a, straight]
	t.ok(is_inf(TG.free_ahead(0, b2, TG.grid(b2, 24.0), 24.0).x), "a bus straight in the next lane does not")


## (P2-788) A 12 m bus with a two-wheeler beside its front, 0.15 m clear of its side (inside the SIDE_M margin): before
## the fix the bus read it as ahead (room -2.4 m) and waited for good while the two-wheeler waited on the bus's nose
## (P2-769); the bus was taken out as stuck on s3815 (golden_pd01_life). A body beside the front is passed, not followed.
func test_a_bus_is_not_held_by_a_two_wheeler_beside_its_front() -> void:
	var bus := _body(0, 0, 6.0, 1.3)
	var bike := _body(-1.8, -4.6, 0.93, 0.35)
	var bodies := [bus, bike]
	var fb := TG.free_ahead(0, bodies, TG.grid(bodies, 24.0), 24.0)
	t.ok(is_inf(fb.x), "the bus is not held by the two-wheeler beside its front (room %.2f m, body %d)" % [fb.x, int(fb.y)])
	t.ok(TG.box_overlap(bus, bike, 0.0) == 0.0, "and the two do not touch")
	var ahead := [bus, _body(-1.0, -8.5, 0.93, 0.35)]
	t.ok(TG.free_ahead(0, ahead, TG.grid(ahead, 24.0), 24.0).x < 2.0, "a two-wheeler in the bus's path ahead of its front still holds it")
	var inside := [bus, _body(-1.5, -4.6, 0.93, 0.35)]
	t.ok(TG.free_ahead(0, inside, TG.grid(inside, 24.0), 24.0).x < 0.0, "one that reaches into the bus's side still does")


## (P2-792) Whenever _clears lets a body on its curve stop braking for the body it pulls out round, its drawn box (turned
## about its rear axle, as pose draws it) never touches that body's on the rest of the curve. The inner front corner of
## a body turning left is its right one, and turning sweeps it forward (by hw sin yaw), not back: read the other way, an
## auto pulling out from behind the player's car at a 0.5 rad turn put that corner 0.3 m into the car's rear
## (golden_pd01_corridor_day t 28.65).
func test_a_pull_out_that_clears_never_touches_the_body() -> void:
	var cases := 0
	var cleared := 0
	var worst := 0.0
	var worst_at := ""
	for size: Array in [[1.32, 0.7], [0.95, 0.35], [2.2, 0.9]]:
		for across: float in [-3.3, -2.0, 2.0, 3.3]:
			for gap: float in [0.4, 0.8, 1.2, 1.6, 2.4, 3.6]:
				for side: float in [0.0, -0.4, 0.4]:
					for bsize: Array in [[2.395, 0.95], [1.32, 0.7]]:
						for v: float in [0.0, 1.5, 3.0]:
							var me := _body(0, 0, float(size[0]), float(size[1]))
							me.merge({"lat": across, "bias": 0.0, "from": "s1.1:0", "speed": v, "k": {}})
							Habits._curve(me, 0.0)
							var b := _body(side, -(gap + float(size[0]) + float(bsize[0])), float(bsize[0]), float(bsize[1]))
							var dir := signf(-across)
							# a body that reaches into the new lane is the lane beside's matter (side_free), not the pull-out's
							if absf(across) - float(size[1]) < side * -dir + float(bsize[1]) + Habits.CLEAR_M:
								continue
							cases += 1
							if not Habits._clears(me, b, gap, dir):
								continue
							cleared += 1
							var o := _curve_touch(me, b, gap)
							if o > worst:
								worst = o
								worst_at = "size %s across %.1f gap %.1f side %.1f body %s v %.1f" % [str(size), across, gap, side, str(bsize), v]
	print("P2-792 pull-outs: %d of %d cases clear; worst overlap on a cleared curve %.3f m (%s)" % [cleared, cases, worst, worst_at])
	t.ok(cleared > cases / 6, "some pull-outs clear (%d of %d)" % [cleared, cases])
	t.less(worst, 0.001, "a cleared pull-out never touches the body (worst %.3f m: %s)" % [worst, worst_at])
	# the car the player sits in reaches across the lane by its own heading (it has no yaw off a lane)
	var car := _body(0, -6, 2.395, 0.95)
	var yaw := deg_to_rad(8.0)
	car.f = Vector3(sin(yaw), 0.0, -cos(yaw))
	car["drv"] = true
	t.near(TG.side_reach(_body(0, 0), car), 0.95 * cos(yaw) + 2.395 * sin(yaw), 1e-4, "the player's car turned 8 degrees reaches %.2f m to its side" % TG.side_reach(_body(0, 0), car))


## The most the drawn box of `a` (on its curve from where it is, the middle travelling forward) overlaps body b over
## the travel up to the gap plus a body length (the window _clears judges), as pose draws it.
func _curve_touch(a: Dictionary, b: Dictionary, gap: float) -> float:
	var hl := float(a.hl)
	var d := hl * Habits.PIVOT_K
	var f: Vector3 = a.f
	var l: Vector3 = a.l
	var lat0 := float(a.lat)
	var worst := 0.0
	for n in 81:
		var x := (gap + hl) * float(n) / 80.0
		var u := minf(1.0, float(a.cu) + x / float(a.cl))
		var c := Habits.curve_at(a, u)
		var y := atan(c.y)
		var h := (f * cos(y) + l * sin(y)).normalized()
		var axle: Vector3 = (a.p as Vector3) + f * (x - d) + l * (c.x - lat0)
		var drawn := {"p": axle + h * d, "f": h, "hl": hl, "hw": a.hw}
		worst = maxf(worst, TG.box_overlap(drawn, b, 0.0))
	return worst
