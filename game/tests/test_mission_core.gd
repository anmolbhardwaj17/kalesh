## The mission core (P2-1065, game/missions/mission_core.gd and mission_schema.gd) on a fake world: a three objective
## fixture runs start to done with the 7 event kinds in order and the goal set on the first tick; a timer fail names
## its reason and a retry restores the checkpoint snapshot exactly within 1 tick; skip is offered only after the 3rd
## fail at one checkpoint; leaving the suggested route never fails; the schema refuses 4 bad fixtures naming the rule;
## completion pays the ledger once and a slower rerun keeps the best.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Core := preload("res://missions/mission_core.gd")
const Schema := preload("res://missions/mission_schema.gd")
const Save := preload("res://core/save.gd")
const FIX := "res://tests/fixtures/missions/"
const DT := 1.0 / 60.0

var t
var tree: SceneTree


## The world as the core sees it: a player at (x, z) in plain metres, a speed, a mode, a vehicle health.
class FakeWorld extends RefCounted:
	var pos := Vector2.ZERO
	var spd := 0.0
	var mode_now := "vehicle"
	var health := 1000.0
	var checks := {}
	var fails := {}
	var placed := 0

	func distance_to(p: Dictionary) -> float:
		return pos.distance_to(Vector2(float(p.x), float(p.z)))

	func speed() -> float:
		return spd

	func mode() -> String:
		return mode_now

	func vehicle_health() -> float:
		return health

	func check(kind: String, _o: Dictionary) -> bool:
		return bool(checks.get(kind, false))

	func failing(when: String, _o: Dictionary) -> bool:
		return bool(fails.get(when, false))

	func snapshot() -> Dictionary:
		return {"x": pos.x, "z": pos.y, "speed": spd, "mode": mode_now, "health": health}

	func restore(s: Dictionary) -> void:
		pos = Vector2(float(s.x), float(s.z))
		spd = float(s.speed)
		mode_now = str(s.mode)
		health = float(s.health)

	func place_at(o: Dictionary) -> void:
		placed += 1
		if o.has("marker"):
			pos = Vector2(float(o.marker.x), float(o.marker.z) + 30.0)


func _fixture(name := "TST3") -> Dictionary:
	return Schema.read(FIX + name + ".json")


func _make(save_name: String) -> Array:
	var w := FakeWorld.new()
	var s := Save.new(Check.tmp_dir(save_name), "slot")
	s.new_game()
	var c := Core.new(_fixture(), w, s)
	return [c, w, s]


func _ticks(c: Core, seconds: float) -> void:
	for i in int(round(seconds / DT)):
		c.tick(DT)


## Runs the fixture from start to done with no fail in about `seconds` of play.
func _clean_run(c: Core, w: FakeWorld, seconds: float) -> void:
	w.pos = Vector2.ZERO
	w.spd = 8.0
	w.mode_now = "vehicle"
	t.ok(c.start(), "the mission starts")
	_ticks(c, seconds * 0.3)
	w.pos = Vector2(0, -50)
	_ticks(c, seconds * 0.3)
	w.pos = Vector2(100, -50)
	_ticks(c, seconds * 0.3)
	w.pos = Vector2(100, -80)
	w.spd = 0.2
	_ticks(c, seconds * 0.1)
	c.tick(DT)


func _kinds(c: Core) -> Array[String]:
	var out: Array[String] = []
	for e in c.events:
		if not out.has(str(e.type)):
			out.append(str(e.type))
	return out


## A three objective fixture runs start to done with the 7 event kinds in order; the goal is set on the first tick.
func test_three_objectives_start_to_done() -> void:
	var m := _make("mission_flow")
	var c: Core = m[0]
	var w: FakeWorld = m[1]
	t.ok(c.ok(), "the fixture passes the schema (%s)" % [c.errors])
	t.ok(c.start(), "start")
	t.ok(c.state == "starting" and c.goal == "", "starting, no goal before the first tick")
	c.tick(DT)
	t.ok(c.state == "running" and c.goal == "goal_tst3_reach" and c.info().goal == "goal_tst3_reach",
		"the goal is set on the first tick (%s, %s)" % [c.state, c.goal])
	w.pos = Vector2(0, -50)
	c.tick(DT)
	t.ok(c.index == 1 and c.checkpoint == "cp_deliver" and c.flags.get("tst3_reached") == true,
		"objective 2 at the checkpoint, the first objective's flag set (%d, %s)" % [c.index, c.checkpoint])
	# three fails at the checkpoint: the timer, a wreck, the timer again; a retry after each of the first two
	for k in 3:
		if k == 1:
			w.health = 0.0
			c.tick(DT)
		else:
			_ticks(c, 31.0)
		t.ok(c.state == "failed", "fail %d at the checkpoint (%s)" % [k + 1, c.state])
		t.ok(c.skip_offered() == (k == 2), "skip offered only after the 3rd fail (fail %d: %s)" % [k + 1, c.skip_offered()])
		if k < 2:
			t.ok(c.retry(), "retry %d" % (k + 1))
			c.tick(DT)
	t.ok(c.events.filter(func(e: Dictionary) -> bool: return e.type == "mission:fail").map(
		func(e: Dictionary) -> String: return e.data.reason) == ["fail_tst3_late", "fail_tst3_wrecked", "fail_tst3_late"],
		"each fail names its reason")
	t.ok(c.skip(), "skip after the 3rd fail")
	t.ok(c.index == 2 and c.state == "running" and w.placed == 1, "the skip goes on to the last objective and places the player")
	w.pos = Vector2(100, -80)
	w.spd = 0.0
	c.tick(DT)
	t.ok(c.state == "completed" and c.info().done, "completed (%s)" % c.state)
	var want: Array[String] = ["mission:start", "mission:objective", "mission:checkpoint", "mission:fail", "mission:retry",
		"mission:skip", "mission:done"]
	t.ok(_kinds(c) == want, "the 7 event kinds in order (%s)" % [_kinds(c)])
	t.ok(c.result.medal == "" and c.result.skipped, "a skipped run gets no medal")


## A timer fail emits a reason; retry restores the snapshot exactly within 1 tick; restart goes to objective 1.
func test_fail_retry_snapshot() -> void:
	var m := _make("mission_retry")
	var c: Core = m[0]
	var w: FakeWorld = m[1]
	var got: Array[Dictionary] = []
	c.sink = func(type: String, d: Dictionary) -> void: got.append({"type": type, "data": d})
	c.start()
	c.tick(DT)
	w.pos = Vector2(0, -50)
	w.spd = 6.5
	c.tick(DT)
	var snap := {"objective": c.index, "timer": c.timer_left, "flags": c.flags.duplicate(true), "world": w.snapshot()}
	t.ok(snap.objective == 1 and is_equal_approx(snap.timer, 30.0), "at the checkpoint: objective 2, 30 s (%s)" % [snap])
	# play on: away from the route, the vehicle damaged, a flag set, then out of time
	w.pos = Vector2(-300, 200)
	w.health = 410.0
	w.mode_now = "foot"
	c.set_flag("tst3_detour", 3)
	_ticks(c, 10.0)
	t.ok(c.state == "running", "leaving the suggested route never fails (%s, reason '%s')" % [c.state, c.reason])
	_ticks(c, 21.0)
	var fail_ev := got.filter(func(e: Dictionary) -> bool: return e.type == "mission:fail")
	t.ok(fail_ev.size() == 1 and str(fail_ev[0].data.reason) != "" and fail_ev[0].data.reason == "fail_tst3_late",
		"a timer fail emits mission:fail with its reason (%s)" % [fail_ev])
	t.ok(c.info().timer == 0.0 and c.info().fails == 1, "the timer reads 0 and 1 fail at the checkpoint")
	t.ok(c.retry(), "retry")
	c.tick(DT)
	var now := {"objective": c.index, "timer": c.timer_left, "flags": c.flags, "world": w.snapshot()}
	t.ok(c.state == "running", "running again 1 tick after retry (%s)" % c.state)
	t.ok(now.objective == snap.objective and now.timer == snap.timer and now.flags == snap.flags,
		"objective, timer and flags are the snapshot's (%s vs %s)" % [now, snap])
	t.ok(now.world == snap.world, "player place, speed, mode and vehicle health are the snapshot's (%s vs %s)" % [now.world, snap.world])
	t.ok(got.back().type == "mission:objective" and got.back().data.goal == "goal_tst3_deliver", "the goal shows again after retry")
	t.ok(not c.skip_offered(), "no skip after 1 fail")
	# restart: objective 1, the start snapshot, the fail counts cleared
	t.ok(c.restart(), "restart")
	c.tick(DT)
	t.ok(c.index == 0 and c.goal == "goal_tst3_reach" and w.pos == Vector2.ZERO and c.flags.is_empty() and c.info().fails == 0,
		"restart goes to objective 1 with the start snapshot (%d, %s, %s)" % [c.index, w.pos, c.flags])
	# a fail from the runner (a passenger thrown) and a quit that pays nothing
	c.fail("fail_tst3_thrown")
	t.ok(c.state == "failed" and c.reason == "fail_tst3_thrown", "a runner fail names its reason")
	var s: Save = m[2]
	var money := s.money("driver")
	c.quit()
	t.ok(c.state == "idle" and s.money("driver") == money and not s.data.shared.missions.has("TST3"), "quit pays and records nothing")


## The schema refuses the 4 bad fixtures naming the rule each time; the good one passes.
func test_schema_refuses_bad_fixtures() -> void:
	t.ok(Schema.check(_fixture()).is_empty(), "the good fixture has no refusal (%s)" % [Schema.check(_fixture())])
	var cases := {"bad_no_goal": "first_goal", "bad_no_drive": "drive", "bad_gap": "checkpoint_gap", "bad_no_reason": "fail_reason"}
	for f: String in cases:
		var d: Variant = _fixture(f)
		t.ok(d is Dictionary, "%s reads" % f)
		var errs := Schema.check(d)
		var rules := errs.map(func(e: Dictionary) -> String: return e.rule)
		t.ok(rules == [cases[f]], "%s is refused by %s alone (%s)" % [f, cases[f], errs])
		var c := Core.new(d, FakeWorld.new(), null)
		t.ok(not c.start() and c.state == "idle", "%s never starts" % f)
	var gap := Schema.check(_fixture("bad_gap"))
	t.ok(not gap.is_empty() and str(gap[0].msg).begins_with("120 s"), "the gap refusal names 120 s (%s)" % [gap])
	# the route is advice: a fail for leaving it is refused
	var r := _fixture()
	r.objectives[0]["fails"] = [{"when": "off_route", "reason": "fail_off"}]
	t.ok(Schema.check(r).map(func(e: Dictionary) -> String: return e.rule) == ["route_is_advice"], "a route fail is refused")
	t.ok(Core.medal_for(_fixture().score, 40.0) == "gold" and Core.medal_for(_fixture().score, 60.5) == "bronze"
		and Core.medal_for(_fixture().score, 91.0) == "", "medals by time")


## Completion pays the ledger once, keeps the best on a slower rerun and autosaves.
func test_reward_once_best_kept() -> void:
	var m := _make("mission_reward")
	var c: Core = m[0]
	var w: FakeWorld = m[1]
	var s: Save = m[2]
	var m0 := s.money("driver")
	_clean_run(c, w, 30.0)
	t.ok(c.state == "completed", "first run passes (%s)" % c.state)
	var t1: float = c.result.timeS
	t.ok(c.result.medal == "gold" and c.result.paid == 250 and c.result.best, "gold, 250 paid, a best (%s)" % [c.result])
	t.ok(s.money("driver") == m0 + 250 and s.state_of("driver").ledger.back().why == "mission_tst3", "the ledger pays 250 once")
	t.ok(s.flag("tst3_done") == true and s.is_open("RL") and s.data.shared.checkpoint == null, "the reward flag and place")
	t.ok(s.last_write.get("reason", "") == "mission_tst3" and s.last_write.get("ok", false), "an autosave after the pass (%s)" % [s.last_write])
	_clean_run(c, w, 70.0)
	t.ok(c.state == "completed" and c.result.timeS > t1, "a slower rerun passes (%s > %s)" % [c.result.get("timeS"), t1])
	t.ok(c.result.paid == 0 and s.money("driver") == m0 + 250, "the rerun pays nothing (%d)" % s.money("driver"))
	var rec: Dictionary = s.data.shared.missions.TST3
	t.ok(is_equal_approx(float(rec.bestS), t1) and rec.medal == "gold" and int(rec.passes) == 2,
		"the best time and medal are kept (%s)" % [rec])
	var r := Save.new(s.dir, "slot")
	t.ok(r.load() and is_equal_approx(float(r.data.shared.missions.TST3.bestS), t1), "the best is in the autosave on disk")


## P2-1076: rolling checkpoints (checkpoint_every_s). A 200 s timed drive objective takes a checkpoint every 60 s of
## play at a safe moment (deferred while the adapter says no); a fail retries from the last one with its place and
## the timer left there; the schema splits the objective's expected play at them and refuses a step under 20 s.
class SafeWorld extends FakeWorld:
	var safe := true

	func safe_checkpoint() -> bool:
		return safe


func test_rolling_checkpoints() -> void:
	var d: Dictionary = _fixture().duplicate(true)
	d.objectives[1]["timer"] = 300
	d.objectives[1]["expected_s"] = 200
	d.objectives[1]["checkpoint_every_s"] = 60
	t.ok(Schema.check(d).is_empty(), "a 200 s objective with a checkpoint every 60 s passes the gap rule (%s)" % [Schema.check(d)])
	var segs := Schema.segments(d)
	t.ok(segs.all(func(s: Dictionary) -> bool: return float(s.expected_s) <= Schema.MAX_GAP_S), "every segment is 90 s or less (%s)" % [segs])
	var plain: Dictionary = d.duplicate(true)
	plain.objectives[1].erase("checkpoint_every_s")
	t.ok(Schema.check(plain).any(func(e: Dictionary) -> bool: return e.rule == "checkpoint_gap"), "without it the 200 s drive breaks the gap rule")
	var tight: Dictionary = d.duplicate(true)
	tight.objectives[1]["checkpoint_every_s"] = 10
	t.ok(Schema.check(tight).any(func(e: Dictionary) -> bool: return e.rule == "checkpoint"), "a checkpoint every 10 s is refused")
	var w := SafeWorld.new()
	var c := Core.new(d, w, null)
	t.ok(c.ok() and c.start(), "the mission starts")
	w.spd = 8.0
	c.tick(DT)
	w.pos = Vector2(0, -50)
	c.tick(DT)
	t.ok(c.index == 1 and c.checkpoint == "cp_deliver", "at the declared checkpoint (%d, %s)" % [c.index, c.checkpoint])
	w.pos = Vector2(10, -50)
	_ticks(c, 61.0)
	t.ok(c.checkpoint == "deliver_1", "a rolling checkpoint after 60 s of play (%s)" % c.checkpoint)
	var rolled := c.events.filter(func(e: Dictionary) -> bool: return e.type == "mission:checkpoint" and e.data.get("rolling", false))
	t.ok(rolled.size() == 1 and absf(float(rolled[0].data.timer) - 240.0) < 0.1, "mission:checkpoint rolling with the timer then (%s)" % [rolled])
	w.safe = false
	w.pos = Vector2(40, -50)
	_ticks(c, 62.0)
	t.ok(c.checkpoint == "deliver_1", "no rolling checkpoint while the adapter says it is not safe (%s)" % c.checkpoint)
	w.safe = true
	c.tick(DT)
	t.ok(c.checkpoint == "deliver_2", "taken at the first safe tick (%s)" % c.checkpoint)
	var snap_timer := c.timer_left
	w.pos = Vector2(70, -50)
	w.health = 0.0
	c.tick(DT)
	t.ok(c.state == "failed" and c.reason == "fail_tst3_wrecked", "the wreck fails with its reason (%s %s)" % [c.state, c.reason])
	t.ok(c.retry(), "retry")
	c.tick(DT)
	t.ok(c.state == "running" and c.index == 1 and w.pos == Vector2(40, -50) and is_equal_approx(c.timer_left, snap_timer) and w.health == 1000.0,
		"retry restores the last rolling checkpoint: place, timer %.2f, health (%s, %.2f, %.0f)" % [snap_timer, w.pos, c.timer_left, w.health])
	_ticks(c, 30.0)
	t.ok(c.checkpoint == "deliver_2", "no new rolling checkpoint right after the retry (%s)" % c.checkpoint)
	_ticks(c, 100.0)
	var late := c.events.filter(func(e: Dictionary) -> bool:
		return e.type == "mission:checkpoint" and e.data.get("rolling", false) and float(e.data.timer) < 120.0)
	t.ok(c.state == "running" and c.timer_left < 120.0 and late.is_empty(),
		"with under 2 periods left no rolling checkpoint is taken (%.1f s left, %s, late %s)" % [c.timer_left, c.checkpoint, late])


## P2-1077: the flags the objectives set are kept in the save on the pass (M01's bag under the seat, which M02 reads).
func test_objective_flags_go_to_the_save_on_the_pass() -> void:
	var m := _make("mission_flags")
	var c: Core = m[0]
	var w: FakeWorld = m[1]
	var s: Save = m[2]
	c.data.objectives[0]["sets"] = {"bag_seen": true}
	_clean_run(c, w, 30.0)
	t.ok(c.state == "completed" and s.flag("bag_seen") == true, "the objective's flag is in the save after the pass (%s)" % [s.data.shared.flags])
