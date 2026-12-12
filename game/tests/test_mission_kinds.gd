## The fight objectives and fails of a mission (P2-1169, game/missions/fight_kinds.gd through mission_core.gd and
## mission_schema.gd) on a fake world that feeds the facts: fight, catch, arrest and lose_wanted are done on the tick
## their event comes and not one tick before (n-1 and n ticks); player_down, busted, civilian_killed and
## actor_away_on_foot raise mission:fail with their reason key (the away fail on its 480th tick over the distance at
## 8 s, not on the 479th); a retry starts the away count again and restores the checkpoint's facts; the schema takes
## FGT0 and refuses fight objectives that name no fighter, and a non-drill mission with no drive.
extends RefCounted

const Core := preload("res://missions/mission_core.gd")
const Schema := preload("res://missions/mission_schema.gd")
const Kinds := preload("res://missions/fight_kinds.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


## The world as the core sees it, with the fight facts set by the test and the real fight rules.
class FakeFight extends RefCounted:
	const K := preload("res://missions/fight_kinds.gd")
	var kinds := K.new()
	var facts := {"beaten": {}, "dist": {}, "stagger": {}, "arrested": {}, "wanted": 0, "player_out": false,
		"busted": false, "civilians_killed": 0, "mode": "foot"}
	var fails_now: Array = []
	var steps := 0

	func distance_to(_p: Dictionary) -> float:
		return 1000.0

	func speed() -> float:
		return 0.0

	func mode() -> String:
		return str(facts.mode)

	func vehicle_health() -> float:
		return -1.0

	func step_fails(dt: float, _o: Dictionary, fails: Array) -> void:
		steps += 1
		fails_now = fails
		kinds.step(dt, fails, facts)

	func check(kind: String, o: Dictionary) -> bool:
		return K.done(kind, o, facts) if kind in K.KINDS else false

	func failing(when: String, _o: Dictionary) -> bool:
		return kinds.any_failing(when, fails_now, facts) if when in K.FAILS else false

	func snapshot() -> Dictionary:
		return {"facts": facts.duplicate(true)}

	func restore(s: Dictionary) -> void:
		facts = (s.facts as Dictionary).duplicate(true)
		kinds.reset()


static func _mission(objs: Array, fails: Array = []) -> Dictionary:
	return {"id": "FGTX", "lead": "fixer", "name": "mission_fgt0", "drill": true, "seed": 1,
		"giver": {"kind": "phone", "who": "test"}, "start": {"pin": "x", "vehicle": "", "hour": 15.0},
		"actors": [
			{"id": "a", "kind": "fighter", "fighter": "thug", "at": {"block": "", "x": 0, "z": 0, "h": 0}},
			{"id": "b", "kind": "fighter", "fighter": "thug", "at": {"block": "", "x": 1, "z": 0, "h": 0}},
			{"id": "c", "kind": "fighter", "fighter": "thug", "at": {"block": "", "x": 2, "z": 0, "h": 0}},
			{"id": "s", "kind": "fighter", "fighter": "suspect", "at": {"block": "", "x": 3, "z": 0, "h": 0}}],
		"objectives": objs, "checkpoints": [], "fails": fails,
		"rewards": {"money": {"fixer": 10}}, "score": {"kind": "time", "medals": {"gold": 10, "silver": 20, "bronze": 30}}}


static func _obj(id: String, kind: String, extra: Dictionary = {}) -> Dictionary:
	var o := {"id": id, "kind": kind, "goal": "goal_fgt0_fight", "expected_s": 20}
	o.merge(extra, true)
	return o


## A started core on the fake world, past its first tick (objective 1 begun).
func _run(m: Dictionary) -> Array:
	var w := FakeFight.new()
	var c := Core.new(m, w, null)
	t.ok(c.ok(), "the test mission passes the schema (%s)" % [c.errors])
	c.start()
	c.tick(DT)
	return [c, w]


static func _ticks(c: Core, n: int) -> void:
	for i in n:
		c.tick(DT)


static func _fails(c: Core) -> Array:
	return c.events.filter(func(e: Dictionary) -> bool: return e.type == "mission:fail")


## fight: done on the tick the n-th named fighter is beaten (n defaults to all; n 2 of 3 is done at the second).
func test_fight_edges() -> void:
	var r := _run(_mission([_obj("fight", "fight", {"actors": ["a", "b", "c"]}), _obj("next", "wait", {"wait_s": 5})]))
	var c: Core = r[0]
	var w: FakeFight = r[1]
	w.facts.beaten = {"a": true, "b": true}
	_ticks(c, 30)
	t.ok(c.index == 0, "two of three beaten for 30 ticks: still the fight (objective %d)" % c.index)
	w.facts.beaten["s"] = true
	_ticks(c, 1)
	t.ok(c.index == 0, "a fighter the objective does not name counts for nothing")
	w.facts.beaten["c"] = true
	_ticks(c, 1)
	t.ok(c.index == 1, "the tick the third is beaten the fight is done (objective %d)" % c.index)
	var r2 := _run(_mission([_obj("fight", "fight", {"actors": ["a", "b", "c"], "n": 2}), _obj("next", "wait", {"wait_s": 5})]))
	var c2: Core = r2[0]
	var w2: FakeFight = r2[1]
	w2.facts.beaten = {"a": true}
	_ticks(c2, 10)
	t.ok(c2.index == 0, "n 2: one beaten is not enough")
	w2.facts.beaten["b"] = true
	_ticks(c2, 1)
	t.ok(c2.index == 1, "n 2: done on the tick the second is beaten")
	t.ok(Kinds.done("fight", {"actor": "a"}, {"beaten": {"a": true}}), "a fight may name its one fighter in actor")
	t.ok(not Kinds.done("fight", {}, {"beaten": {"a": true}}), "a fight that names nobody is never done")


## catch: within 2 m on foot (2.0 done, 2.01 not), or the actor staggers or is beaten; never by distance in a vehicle.
func test_catch_edges() -> void:
	var r := _run(_mission([_obj("catch", "catch", {"actor": "s"}), _obj("next", "wait", {"wait_s": 5})]))
	var c: Core = r[0]
	var w: FakeFight = r[1]
	w.facts.dist = {"s": 2.01}
	_ticks(c, 20)
	t.ok(c.index == 0, "2.01 m from the suspect for 20 ticks: not caught")
	w.facts.dist = {"s": 2.0}
	_ticks(c, 1)
	t.ok(c.index == 1, "the tick the player is within 2 m he is caught")
	var o := {"actor": "s"}
	t.ok(not Kinds.done("catch", o, {"dist": {"s": 1.0}, "mode": "vehicle"}), "a car beside him is not a catch on foot")
	t.ok(Kinds.done("catch", o, {"dist": {"s": 30.0}, "stagger": {"s": true}}), "a staggered suspect is caught")
	t.ok(Kinds.done("catch", o, {"dist": {}, "beaten": {"s": true}}), "a beaten suspect is caught")
	t.ok(Kinds.done("catch", {"actor": "s", "within_m": 4.0}, {"dist": {"s": 3.5}}), "within_m widens the reach")


## arrest: done on the tick an arrest event names the actor; one on someone else counts for nothing.
func test_arrest_edges() -> void:
	var r := _run(_mission([_obj("arrest", "arrest", {"actor": "s"}), _obj("next", "wait", {"wait_s": 5})]))
	var c: Core = r[0]
	var w: FakeFight = r[1]
	w.facts.arrested = {"a": true}
	_ticks(c, 20)
	t.ok(c.index == 0, "an arrest of another fighter is not this arrest")
	w.facts.arrested["s"] = true
	_ticks(c, 1)
	t.ok(c.index == 1, "the tick the arrest names the suspect it is done")


## lose_wanted: done on the tick the level is back to 0.
func test_lose_wanted_edges() -> void:
	var r := _run(_mission([_obj("fight", "wait", {"wait_s": 0.5}), _obj("lose", "lose_wanted"), _obj("next", "wait", {"wait_s": 5})]))
	var c: Core = r[0]
	var w: FakeFight = r[1]
	w.facts.wanted = 1
	_ticks(c, 31)
	t.ok(c.index == 1, "the wait is over and the lose begins at level 1 (objective %d)" % c.index)
	_ticks(c, 899)
	t.ok(c.index == 1, "level 1 for 899 ticks: still lose_wanted")
	w.facts.wanted = 0
	_ticks(c, 1)
	t.ok(c.index == 2, "the tick the level is 0 the wanted level is lost")


## Each fail raises mission:fail with its reason key the tick it holds and not the tick before.
func test_fails_raise_reasons() -> void:
	var cases := [["player_down", "player_out", true, "fail_m04_beaten"], ["busted", "busted", true, "fail_m04_busted"],
		["civilian_killed", "civilians_killed", 1, "fail_m03_civilian"]]
	for k: Array in cases:
		var r := _run(_mission([_obj("fight", "fight", {"actors": ["a"], "fails": [{"when": k[0], "reason": k[3]}]})]))
		var c: Core = r[0]
		var w: FakeFight = r[1]
		_ticks(c, 10)
		t.ok(_fails(c).is_empty(), "%s: no fail while it does not hold" % k[0])
		w.facts[k[1]] = k[2]
		_ticks(c, 1)
		var f := _fails(c)
		t.ok(f.size() == 1 and str(f[0].data.reason) == k[3] and c.state == "failed",
			"%s: mission:fail with reason %s on the tick it holds (%s)" % [k[0], k[3], f])


## actor_away_on_foot: over m (60) from the actor for s (8) seconds: no fail on the 479th tick, the fail on the 480th;
## coming back inside starts the count again; a retry starts it from 0 and restores the checkpoint's facts.
func test_away_on_foot() -> void:
	var away := {"when": "actor_away_on_foot", "actor": "s", "m": 60, "s": 8, "reason": "fail_m03_away"}
	var r := _run(_mission([_obj("catch", "catch", {"actor": "s", "fails": [away]})]))
	var c: Core = r[0]
	var w: FakeFight = r[1]
	w.facts.dist = {"s": 61.0}
	_ticks(c, 300)
	w.facts.dist = {"s": 59.0}
	_ticks(c, 1)
	w.facts.dist = {"s": 61.0}
	_ticks(c, 479)
	t.ok(_fails(c).is_empty(), "back inside 60 m once: the count starts again (479 ticks away after it, no fail)")
	_ticks(c, 1)
	var f := _fails(c)
	t.ok(f.size() == 1 and str(f[0].data.reason) == "fail_m03_away", "the 480th tick over 60 m: 'He got away' (%s)" % [f])
	t.ok(c.retry(), "the retry is taken")
	_ticks(c, 1)
	t.ok(c.state == "running" and is_equal_approx(float(w.facts.dist.get("s", -1.0)), -1.0) and w.kinds.away.values().all(
		func(v: float) -> bool: return v == 0.0), "the retry restores the checkpoint's facts and the away count is 0")
	w.facts.dist = {"s": 61.0}
	_ticks(c, 479)
	t.ok(_fails(c).size() == 1, "after the retry 479 ticks away do not fail again")
	_ticks(c, 1)
	t.ok(_fails(c).size() == 2, "and the 480th does")
	t.ok(not Kinds.new().failing(away, {"beaten": {"s": true}}), "a beaten actor is not getting away")


## The schema: FGT0 passes; a fight that names no fighter, n over its count, a catch with actors, an away fail on a
## thug that does not exist and a non-drill mission on foot are refused, each naming its rule.
func test_schema() -> void:
	var d: Variant = Schema.read("FGT0")
	t.ok(d is Dictionary and Schema.check(d).is_empty(), "FGT0 passes the schema (%s)" % [Schema.check(d) if d is Dictionary else "no file"])
	var bad := [
		[[_obj("f", "fight", {"actors": ["a", "zz"]})], [], "fights", "a fight naming a fighter that is not an actor"],
		[[_obj("f", "fight", {"actors": ["a", "b"], "n": 3})], [], "fights", "n over the fighters named"],
		[[_obj("f", "catch", {"actors": ["s"]})], [], "fights", "a catch with an actors list"],
		[[_obj("f", "arrest")], [], "fights", "an arrest naming nobody"],
		[[_obj("f", "fight", {"actors": ["a"]})], [{"when": "actor_away_on_foot", "actor": "q", "reason": "fail_m03_away"}],
			"fights", "an away fail on an actor that is not a fighter"],
	]
	for b: Array in bad:
		var errs := Schema.check(_mission(b[0], b[1]))
		t.ok(errs.any(func(e: Dictionary) -> bool: return e.rule == b[2]), "refused (%s): %s (%s)" % [b[2], b[3], errs])
	var story := _mission([_obj("f", "fight", {"actors": ["a"]})])
	story.erase("drill")
	t.ok(Schema.check(story).any(func(e: Dictionary) -> bool: return e.rule == "drive"), "a story mission still needs a drive")
	var odd := _mission([_obj("f", "fight", {"actors": ["a"]})])
	odd.actors[0].fighter = "ninja"
	t.ok(Schema.check(odd).any(func(e: Dictionary) -> bool: return e.rule == "actors"), "a fighter kind outside thug, officer, suspect")
