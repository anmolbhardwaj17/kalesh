## M01 Train at 6:10 (P2-1076, GAMEPLAY_TRACK.md GP-13), the data of game/data/missions/M01.json against its milestone
## (harness/data/milestones.json M01): the schema passes with every checkpoint segment 90 s or less; the elder gives it
## by talk at the auto stand with five giver lines; the family hail is in block PD-01, the drop on the Ajmeri Gate
## forecourt (ST-01), Pahadi Market on Janpath (CP-05); the station objective has a timer with the train fail, the
## wreck and the family thrown out; every goal, fail and route hint key has a word in ui.csv; every say line is in
## the M01 line set; both passenger groups exist; the bag flag is set before the pass; DRV0 no longer has the elder.
extends RefCounted

const Schema := preload("res://missions/mission_schema.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const LinesModel := preload("res://missions/lines_model.gd")
const Adapter := preload("res://missions/world_adapter.gd")

var t
var tree: SceneTree


static func _lines(set_id: String) -> Dictionary:
	var j := JSON.new()
	j.parse(FileAccess.get_file_as_string("res://data/lines/%s.json" % set_id))
	return LinesModel.index(j.data)


static func _in(p: Dictionary, x0: float, x1: float, z0: float, z1: float) -> bool:
	return float(p.x) >= x0 and float(p.x) <= x1 and float(p.z) >= z0 and float(p.z) <= z1


func test_m01_data() -> void:
	var d: Variant = Schema.read("M01")
	t.ok(d is Dictionary, "M01.json reads")
	t.ok(Schema.check(d).is_empty(), "M01 passes the schema (%s)" % [Schema.check(d)])
	for s: Dictionary in Schema.segments(d):
		t.ok(float(s.expected_s) <= 90.0, "segment from %s: %.0f s of expected play (90 or less)" % [s.from, s.expected_s])
	t.ok(d.giver.kind == "talk" and d.giver.who == "elder" and (d.giver.lines.ids as Array).size() == 5 and str(d.start.pin) == "pd01_auto_stand",
		"the elder gives it by talk at the auto stand (%s)" % [d.giver])
	var givers := _lines("givers")
	t.ok((d.giver.lines.ids as Array).all(func(i: Variant) -> bool: return givers.has(str(i))), "the five giver lines are in givers.json")
	var ids: Array = d.objectives.map(func(o: Dictionary) -> String: return str(o.id))
	t.ok(ids == ["pickup", "station", "hail2", "pahadi", "bag"], "the beats in order (%s)" % [ids])
	var o: Array = d.objectives
	t.ok(_in(o[0].marker, 500, 1000, -5000, -4500), "the family hail is in PD-01 (%s)" % [o[0].marker])
	t.ok(_in(o[1].marker, -750, -250, -3750, -3250), "the drop is on the Ajmeri Gate forecourt, ST-01 (%s)" % [o[1].marker])
	t.ok(_in(o[3].marker, -1250, -750, -1750, -1500), "Pahadi Market on Janpath, CP-05 (%s)" % [o[3].marker])
	var whens: Array = o[1].fails.map(func(f: Dictionary) -> String: return str(f.when))
	t.ok(float(o[1].timer) > 0.0 and whens.has("timer") and whens.has("vehicle_wrecked") and whens.has("passenger_thrown"),
		"the station objective: a timer, the train fail, the wreck, the family thrown out (%s)" % [whens])
	# route_m01_main drove the 5.3 km main-road line in about 545 s of sim and route_m01_gali the 2.7 km gali in 280 s
	t.ok(float(o[1].timer) >= 600.0 and float(o[1].timer) <= 720.0,
		"the timer leaves the main road about a minute and the gali about six (%s s)" % [o[1].timer])
	t.ok(o[1].goal == "goal_m01_station" and float(o[1].checkpoint_every_s) <= 90.0, "New Delhi station before 6:10, a checkpoint every %s s" % o[1].checkpoint_every_s)
	var keys: Array = [d.name, d.hook]
	for ob: Dictionary in o:
		keys.append(ob.goal)
		for f: Dictionary in ob.get("fails", []):
			keys.append(f.reason)
		for r: Dictionary in ob.get("routes", []):
			keys.append(r.key)
	for f: Dictionary in d.fails:
		keys.append(f.reason)
	for k: Variant in keys:
		t.ok(Words.word(str(k)) != str(k), "ui.csv has a word for %s" % k)
	var hints: Array = o[1].get("routes", []).map(func(r: Dictionary) -> String: return str(r.key))
	t.ok(hints == ["route_m01_gali", "route_m01_main"], "the gali and the main road are both marked (%s)" % [hints])
	var m01 := _lines("M01")
	for ob: Dictionary in o:
		for i: Variant in (ob.get("say", {}).get("ids", []) as Array):
			t.ok(m01.has(str(i)), "line %s of %s is in M01.json lines" % [i, ob.id])
	var groups := Adapter.passenger_groups()
	t.ok(d.actors.all(func(a: Dictionary) -> bool: return groups.has(str(a.get("group", "")))), "the family and the nervous man are passenger groups")
	t.ok(o[4].get("sets", {}).get("m01_bag", false) == true and d.rewards.money.driver > 0, "the bag flag before the pass, a fare paid")
	var drv0: Variant = Schema.read("DRV0")
	t.ok(drv0.giver.who == "test", "DRV0 is a test mission again: the elder gives M01")
