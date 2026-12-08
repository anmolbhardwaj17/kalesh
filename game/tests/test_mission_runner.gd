## The mission runner's pure parts (P2-1066, GAMEPLAY_TRACK.md GP-3): the triggers get_in and get_out, the fail
## left_area on the mission's area, the schema rules for the area and the actors, block metres to world through the
## world frame (world_adapter.gd place_to_world), and DRV0, the golden street test mission: it passes the schema, its
## places are in block centre and land on the golden street about 300 m south of the auto stand, and a run on a fake
## world (drive, timer fail, retry, pass) restores the checkpoint and pays once.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Core := preload("res://missions/mission_core.gd")
const Schema := preload("res://missions/mission_schema.gd")
const Adapter := preload("res://missions/world_adapter.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const Save := preload("res://core/save.gd")
const DT := 1.0 / 60.0
## The centre block's offset of the tile index (game/world/tiles*/index.json) and the auto stand in block metres.
const CENTRE := [621.6, 467.2]
const STAND := Vector2(713.3, -4651.1)

var t
var tree: SceneTree


## A fake world in block "centre" metres: the player at `pos`, a speed, a mode, a health.
class Fake extends RefCounted:
	var frame: RefCounted
	var pos := Vector2.ZERO
	var spd := 0.0
	var mode_now := "vehicle"
	var health := 1000.0

	func distance_to(p: Dictionary) -> float:
		var w: Variant = Adapter.place_to_world(p, frame)
		return INF if w == null else pos.distance_to(w)

	func speed() -> float:
		return spd

	func mode() -> String:
		return mode_now

	func vehicle_health() -> float:
		return health

	func check(_k: String, _o: Dictionary) -> bool:
		return false

	func failing(_w: String, _o: Dictionary) -> bool:
		return false

	func snapshot() -> Dictionary:
		return {"x": pos.x, "z": pos.y, "health": health, "mode": mode_now}

	func restore(s: Dictionary) -> void:
		pos = Vector2(float(s.x), float(s.z))
		health = float(s.health)
		mode_now = str(s.mode)
		spd = 0.0


func _frame() -> RefCounted:
	return WorldFrame.from_index({"block": "centre", "offset": CENTRE})


func _world(block_xz: Vector2) -> Vector2:
	return block_xz + Vector2(CENTRE[0], CENTRE[1])


func _ticks(c: Core, seconds: float) -> void:
	for i in int(round(seconds / DT)):
		c.tick(DT)


func _mission(objs: Array, extra := {}) -> Dictionary:
	var d := {"id": "TRG", "lead": "driver", "name": "mission_trg", "giver": {"kind": "phone", "who": "test"},
		"start": {"pin": "", "vehicle": "auto"}, "objectives": objs, "checkpoints": [],
		"rewards": {"money": {"driver": 10}}, "score": {"kind": "time", "medals": {"gold": 10, "silver": 20, "bronze": 30}}}
	d.merge(extra, true)
	return d


## get_in and get_out are done on the player's mode; a get_in first then a drive is a good mission.
func test_get_in_and_out_triggers() -> void:
	var d := _mission([
		{"id": "in", "kind": "get_in", "goal": "goal_in", "expected_s": 5},
		{"id": "drive", "kind": "ride_to", "goal": "goal_drive", "marker": {"block": "", "x": 0, "z": -50, "r": 5}, "expected_s": 10},
		{"id": "out", "kind": "get_out", "goal": "goal_out", "expected_s": 5}])
	t.ok(Schema.check(d).is_empty(), "get_in and get_out pass the schema (%s)" % [Schema.check(d)])
	var w := Fake.new()
	w.mode_now = "foot"
	var c := Core.new(d, w, null)
	t.ok(c.start(), "starts")
	_ticks(c, 1.0)
	t.ok(c.index == 0 and c.goal == "goal_in", "on foot the get_in waits (%d)" % c.index)
	w.mode_now = "vehicle"
	c.tick(DT)
	t.ok(c.index == 1, "in the vehicle the get_in is done (%d)" % c.index)
	w.pos = Vector2(0, -48)
	c.tick(DT)
	t.ok(c.index == 2 and c.goal == "goal_out", "the drive is done in its marker (%d)" % c.index)
	_ticks(c, 0.5)
	t.ok(c.state == "running", "in the vehicle the get_out waits")
	w.mode_now = "foot"
	c.tick(DT)
	t.ok(c.state == "completed", "on foot the get_out is done and the mission passes (%s)" % c.state)


## left_area holds outside the mission's area only; the schema wants the area when a left_area fail is named.
func test_left_area() -> void:
	var objs := [{"id": "drive", "kind": "ride_to", "goal": "goal_drive", "marker": {"block": "", "x": 0, "z": -500, "r": 5}, "expected_s": 30}]
	var fails := [{"when": "left_area", "reason": "fail_left"}]
	var no_area := _mission(objs, {"fails": fails})
	t.ok(Schema.check(no_area).map(func(e: Dictionary) -> String: return e.rule) == ["area"], "a left_area fail without an area is refused")
	var bad := _mission(objs, {"fails": fails, "area": {"block": "", "x": 0, "z": 0, "r": 0}})
	t.ok(Schema.check(bad).map(func(e: Dictionary) -> String: return e.rule) == ["area"], "an area with r 0 is refused")
	var d := _mission(objs, {"fails": fails, "area": {"block": "", "x": 0, "z": -200, "r": 300}})
	t.ok(Schema.check(d).is_empty(), "with an area it passes (%s)" % [Schema.check(d)])
	var w := Fake.new()
	var c := Core.new(d, w, null)
	c.start()
	w.pos = Vector2(250, -200)
	_ticks(c, 1.0)
	t.ok(c.state == "running", "inside the area nothing fails (%s)" % c.state)
	w.pos = Vector2(301, -200)
	c.tick(DT)
	t.ok(c.state == "failed" and c.reason == "fail_left", "outside it the mission fails with its reason (%s, %s)" % [c.state, c.reason])


## The actors list: a unique id, kind vehicle, a known vehicle and a place.
func test_actor_schema() -> void:
	var objs := [{"id": "drive", "kind": "ride_to", "goal": "goal_drive", "marker": {"block": "", "x": 0, "z": -50, "r": 5}, "expected_s": 10}]
	var good := [{"id": "a", "kind": "vehicle", "vehicle": "car", "at": {"block": "centre", "x": 1, "z": 2, "h": 90}}]
	t.ok(Schema.check(_mission(objs, {"actors": good})).is_empty(), "a mission vehicle passes")
	var cases := [
		[{"id": "a", "kind": "vehicle", "vehicle": "tank", "at": {"block": "", "x": 0, "z": 0}}],
		[{"id": "a", "kind": "person", "vehicle": "car", "at": {"block": "", "x": 0, "z": 0}}],
		[{"id": "a", "kind": "vehicle", "vehicle": "car"}],
		[{"id": "a", "kind": "vehicle", "vehicle": "car", "at": {"block": "", "x": 0, "z": 0}}, {"id": "a", "kind": "vehicle", "vehicle": "auto", "at": {"block": "", "x": 0, "z": 0}}],
	]
	for i in cases.size():
		var rules := Schema.check(_mission(objs, {"actors": cases[i]})).map(func(e: Dictionary) -> String: return e.rule)
		t.ok(rules == ["actors"], "bad actors case %d is refused by actors alone (%s)" % [i + 1, rules])


## Block metres to world: block "" is plain metres, a frame block adds its offset, an unknown block is null.
func test_place_to_world() -> void:
	var f := _frame()
	t.ok(Adapter.place_to_world({"block": "", "x": 3.0, "z": -4.0}, f) == Vector2(3, -4), "block '' is world metres")
	t.ok(Adapter.place_to_world({"block": "", "x": 3.0, "z": -4.0}, null) == Vector2(3, -4), "block '' needs no frame")
	var w: Variant = Adapter.place_to_world({"block": "centre", "x": 713.3, "z": -4651.1}, f)
	t.ok(w is Vector2 and (w as Vector2).distance_to(Vector2(1334.9, -4183.9)) < 0.01, "the auto stand in block centre lands at its world place (%s)" % [w])
	t.ok(Adapter.place_to_world({"block": "nowhere", "x": 0, "z": 0}, f) == null, "an unknown block is null")
	t.ok(Adapter.place_to_world({"block": "centre", "x": 0, "z": 0}, null) == null, "a block without a frame is null")


## DRV0: the schema passes; markers south of the stand (the last about 300 m); a drive, a timer fail at the
## checkpoint, a retry that restores the checkpoint (place, health, timer), then the pass pays 150 once.
func test_drv0() -> void:
	var d: Variant = Schema.read("DRV0")
	t.ok(d is Dictionary, "DRV0.json reads")
	t.ok(Schema.check(d).is_empty(), "DRV0 passes the schema (%s)" % [Schema.check(d)])
	t.ok(str(d.start.pin) == "pd01_auto_stand" and str(d.start.vehicle) == "auto", "DRV0 starts at the auto stand in the auto")
	var objs: Array = d.objectives
	t.ok(objs.size() == 2 and d.checkpoints.size() == 1 and float(objs[1].timer) == 60.0, "two objectives, one checkpoint, a 60 s timer")
	var last := Vector2(float(objs[1].marker.x), float(objs[1].marker.z))
	var south := last.y - STAND.y
	t.ok(south > 250.0 and south < 350.0 and absf(last.x - STAND.x) < 80.0, "the drop zone is about 300 m south of the stand (%.0f m south, %.0f m east)" % [south, last.x - STAND.x])
	for o: Dictionary in objs:
		t.ok(str(o.marker.block) == "centre", "%s is placed in block centre" % o.id)
	var area: Dictionary = d.area
	for p: Vector2 in [STAND, last, Vector2(float(objs[0].marker.x), float(objs[0].marker.z))]:
		t.ok(p.distance_to(Vector2(float(area.x), float(area.z))) < float(area.r) - 50.0, "the area holds %s" % p)
	var w := Fake.new()
	w.frame = _frame()
	w.pos = _world(STAND)
	var s := Save.new(Check.tmp_dir("mission_drv0"), "slot")
	s.new_game()
	var m0 := s.money("driver")
	var c := Core.new(d, w, s)
	t.ok(c.start(), "DRV0 starts")
	c.tick(DT)
	t.ok(c.goal == "goal_drv0_leave", "the goal on the first tick")
	w.spd = 8.0
	w.pos = _world(Vector2(float(objs[0].marker.x), float(objs[0].marker.z)))
	_ticks(c, 15.0)
	t.ok(c.index == 1 and c.checkpoint == "cp_stop", "the checkpoint after the first marker (%d %s)" % [c.index, c.checkpoint])
	var cp_pos := w.pos
	w.pos += Vector2(0, 30)
	w.health = 700.0
	w.spd = 0.0
	_ticks(c, 61.0)
	t.ok(c.state == "failed" and c.reason == "fail_drv0_late", "the timer fails with its reason (%s %s)" % [c.state, c.reason])
	t.ok(c.retry(), "retry")
	c.tick(DT)
	t.ok(c.state == "running" and w.pos == cp_pos and w.health == 1000.0 and is_equal_approx(c.timer_left, 60.0),
		"the retry restores place, health and the 60 s timer (%s %s %s)" % [w.pos, w.health, c.timer_left])
	w.pos = _world(Vector2(float(objs[1].marker.x), float(objs[1].marker.z)))
	w.spd = 0.4
	_ticks(c, 0.5)
	t.ok(c.state == "completed" and c.result.paid == 150 and s.money("driver") == m0 + 150, "the pass pays 150 (%s)" % [c.result])
	t.ok(s.flag("drv0_done") == true and s.data.shared.missions.has("DRV0"), "the flag and the best are in the save")
