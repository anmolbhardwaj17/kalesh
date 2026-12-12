## The mission core (P2-1065, GAMEPLAY_TRACK.md GP-2; GAME.md "Mission system"). Pure logic: no scene, node or
## autoload access. The world is reached only through an adapter, and money and progress only through a save
## (game/core/save.gd), so tests pass fakes of both. The runner (mission_runner.gd) ticks it on the sim clock.
##
## States: idle, starting, running, failed, retrying, completed.
##   start()    starting; the first tick() runs objective 1 and sets the goal.
##   tick(dt)   counts the objective's timer down, checks its fails, then whether it is done; a done objective starts
##              the next (a checkpoint when one is declared at it); after the last one the mission is completed.
##   fail(why)  fails the running mission with a reason key (the runner's own events: passenger thrown, caught).
##   retry()    restores the snapshot of the last checkpoint at once (objective, its timer and time, the mission flags,
##              the adapter's world: player place, vehicle health, actors); the next tick shows the goal again and runs.
##   restart()  the same from objective 1 (the start snapshot); the fail counts clear.
##   skip()     after SKIP_AFTER fails at one checkpoint: on to the next checkpoint (or the last objective). A skipped
##              run is passed with no medal and no best time.
##   quit()     back to idle, nothing paid, nothing recorded.
## Objectives are goals, not paths: a marker's route is advice for the GPS only; nothing here fails for leaving it.
## Triggers (P2-1066): a place kind is done inside its marker (stop_at under STOP_SPEED), get_in and get_out when the
## player's mode is vehicle or foot, wait after wait_s; fails: the timer at 0, the vehicle wrecked, left_area outside
## the mission's area.
## Rolling checkpoints (P2-1076): an objective with checkpoint_every_s takes a checkpoint of its own every that many
## seconds of play inside it ("<objective id>_<n>"), at the first tick the adapter calls a safe moment (safe_checkpoint(),
## optional: the player in the vehicle, on its wheels); a long timed drive (M01's 5 minutes to the station on either
## route) then retries from where the player was, with the timer left there. None is taken once a timer has less than
## two periods left (ROLL_FLOOR), so a retry always has time to win. Only declared checkpoints go to the save.
##
## Completion: the time from start() to the pass (retries included: the time to beat), the medal from the score rule,
## the best time and medal kept in the save (record_mission), the reward paid once ever through the ledger (the flag
## mission_paid_<id> guards a replay), the reward flag and place, the mission flags its objectives set (P2-1077: M01's
## m01_bag, which M02 reads back), then one autosave "mission_<id>".
##
## The adapter (duck typed; world_adapter.gd in play, a fake in tests):
##   distance_to(place: Dictionary) -> float    metres from the player to {block, x, z}
##   speed() -> float                            m/s of the player or the vehicle driven
##   mode() -> String                            "foot" or "vehicle"
##   vehicle_health() -> float                   the mission vehicle's health (below 0: none)
##   check(kind, objective) -> bool              board, drop_off, escape, lose and talk: done yet?
##   failing(when, objective) -> bool            a fail condition beyond timer, vehicle_wrecked and left_area (the
##                                               core checks left_area itself when the mission has an area)
##   snapshot() -> Dictionary, restore(snap)     the world part of a checkpoint
##   place_at(objective) (optional)              puts the player at an objective's start for a skip
##   safe_checkpoint() -> bool (optional)        true when a rolling checkpoint may be taken now
##   begin_objective(objective) (optional)       P2-1077: an objective begins (before its checkpoint snapshot): the
##                                               actors that join at it (actor `from`) spawn
##   step_fails(dt, objective, fails) (optional) P2-1169: each running tick before the fails are checked (the fight
##                                               facts and the timed fails of fight_kinds.gd); check() then answers
##                                               fight, catch, arrest and lose_wanted, failing() player_down, busted,
##                                               civilian_killed and actor_away_on_foot
##
## Events (to `sink`, a Callable(type, data), and kept in `events`): mission:start, mission:objective,
## mission:checkpoint, mission:fail, mission:retry, mission:skip, mission:done, mission:quit.
extends RefCounted

const Schema := preload("res://missions/mission_schema.gd")

const STOP_SPEED := 1.0
const SKIP_AFTER := 3
const WRECKED := "vehicle_wrecked"

var data: Dictionary = {}
var id := ""
var adapter: Object = null
var save: Object = null
## Callable(type: String, data: Dictionary); unset in tests that read `events`.
var sink := Callable()
## Callable(reason: String) for the autosave after a pass; unset: save.autosave(reason). In play the runner sets the
## SaveGame autoload's autosave, which also writes the player's place and shows the Saved note.
var autosave_fn := Callable()
## Every event so far: {type, data}.
var events: Array[Dictionary] = []
## The schema refusals; a mission with any never starts.
var errors: Array[Dictionary] = []

var state := "idle"
var index := -1
var goal := ""
var timer_left := -1.0
var obj_t := 0.0
var run_t := 0.0
var flags: Dictionary = {}
var checkpoint := ""
## checkpoint id -> fails there.
var fails: Dictionary = {}
var reason := ""
var skipped := false
var result: Dictionary = {}

var _snaps: Dictionary = {} # checkpoint id -> snapshot
var _objs: Array = []
## No rolling checkpoint while a timer has less than this many periods left.
const ROLL_FLOOR := 2.0
## The rolling checkpoints taken in the current objective (checkpoint_every_s).
var _roll := 0


func _init(mission: Dictionary, world: Object, progress: Object) -> void:
	data = mission
	id = str(mission.get("id", ""))
	adapter = world
	save = progress
	errors = Schema.check(mission)
	_objs = mission.get("objectives", []) if mission.get("objectives") is Array else []


func ok() -> bool:
	return errors.is_empty()


func start() -> bool:
	if not ok() or state in ["starting", "running", "failed", "retrying"]:
		return false
	_reset_run()
	state = "starting"
	_emit("mission:start", {"id": id, "lead": str(data.get("lead", "")), "name": str(data.get("name", ""))})
	return true


func tick(dt: float) -> void:
	match state:
		"starting":
			state = "running"
			_begin(0)
		"retrying":
			state = "running"
			_emit_objective()
		"running":
			_run(dt)


func fail(why: String) -> void:
	if state != "running":
		return
	state = "failed"
	reason = why
	fails[checkpoint] = int(fails.get(checkpoint, 0)) + 1
	_emit("mission:fail", {"id": id, "reason": why, "checkpoint": checkpoint, "fails": fails[checkpoint],
		"objective": index, "skip": skip_offered()})


func retry() -> bool:
	if not (state in ["failed", "running"]):
		return false
	_restore(checkpoint)
	state = "retrying"
	_emit("mission:retry", {"id": id, "checkpoint": checkpoint, "objective": index, "fails": int(fails.get(checkpoint, 0))})
	return true


func restart() -> bool:
	if not (state in ["failed", "running"]):
		return false
	_restore("start")
	fails.clear()
	skipped = false
	run_t = 0.0
	state = "retrying"
	_emit("mission:retry", {"id": id, "checkpoint": "start", "objective": 0, "restart": true, "fails": 0})
	return true


## True after SKIP_AFTER fails at the current checkpoint when there is somewhere to skip to.
func skip_offered() -> bool:
	return state == "failed" and int(fails.get(checkpoint, 0)) >= SKIP_AFTER and _skip_target() > index


func skip() -> bool:
	if not skip_offered():
		return false
	var from := checkpoint
	var to := _skip_target()
	_restore(checkpoint)
	skipped = true
	state = "running"
	_emit("mission:skip", {"id": id, "from": from, "objective": to, "fails": int(fails.get(from, 0))})
	var o: Dictionary = _objs[to]
	if adapter.has_method("place_at"):
		adapter.place_at(o)
	_begin(to)
	return true


func quit() -> void:
	if state == "idle":
		return
	var was := state
	state = "idle"
	goal = ""
	_emit("mission:quit", {"id": id, "from": was, "paid": 0})


## What state().mission reports (docs/GAME_HOOKS.md "Mission"): {id, state, goal, objective, objectiveId, kind,
## objectives, timer, checkpoint, fails, skip, done, reason, elapsedS, medal, skipped}.
func info() -> Dictionary:
	var o: Dictionary = _objs[index] if index >= 0 and index < _objs.size() else {}
	return {
		"id": id, "state": state, "goal": goal, "objective": index, "objectiveId": str(o.get("id", "")),
		"kind": str(o.get("kind", "")), "objectives": _objs.size(),
		"timer": snappedf(timer_left, 0.01) if timer_left >= 0.0 else null, "checkpoint": checkpoint,
		"fails": int(fails.get(checkpoint, 0)), "skip": skip_offered(), "done": state == "completed",
		"reason": reason, "elapsedS": snappedf(run_t, 0.01), "medal": str(result.get("medal", "")),
		"skipped": skipped, "flags": flags.duplicate(),
	}


## The mission flags (a part of each checkpoint snapshot).
func set_flag(name: String, value: Variant = true) -> void:
	flags[name] = value


## The medal for a time: the best whose limit the time is within, "" when slower than bronze.
static func medal_for(score: Dictionary, seconds: float) -> String:
	var medals: Dictionary = score.get("medals", {})
	for m in Schema.MEDALS:
		if medals.has(m) and seconds <= float(medals[m]):
			return m
	return ""


# ---------------------------------------------------------------- running


func _run(dt: float) -> void:
	run_t += dt
	obj_t += dt
	var o: Dictionary = _objs[index]
	if timer_left >= 0.0:
		timer_left = maxf(0.0, timer_left - dt)
	var list := _fail_list(o)
	# P2-1169: the adapter's step before the fails (the fight facts and the timed actor_away_on_foot)
	if adapter.has_method("step_fails"):
		adapter.step_fails(dt, o, list)
	var why := _failing_in(o, list)
	if why != "":
		fail(why)
		return
	_roll_checkpoint(o)
	if _done(o):
		for k: Variant in o.get("sets", {}):
			flags[str(k)] = o.sets[k]
		if index + 1 >= _objs.size():
			_complete()
		else:
			_begin(index + 1)


## The reason key of the first fail that holds now, "" when none.
func _failing(o: Dictionary) -> String:
	return _failing_in(o, _fail_list(o))


## The running objective's fails, then the mission's.
func _fail_list(o: Dictionary) -> Array:
	var list: Array = []
	list.append_array(o.get("fails", []))
	list.append_array(data.get("fails", []))
	return list


func _failing_in(o: Dictionary, list: Array) -> String:
	for f: Dictionary in list:
		var when := str(f.when)
		var hit := false
		if when == "timer":
			hit = timer_left == 0.0
		elif when == WRECKED:
			var h := float(adapter.vehicle_health()) # below 0: no mission vehicle
			hit = h > -0.5 and h <= 0.0
		elif when == Schema.LEFT_AREA and data.get("area") is Dictionary:
			hit = float(adapter.distance_to(data.area)) > float(data.area.r)
		else:
			hit = bool(adapter.failing(when, o))
		if hit:
			return str(f.reason)
	return ""


func _done(o: Dictionary) -> bool:
	var kind := str(o.kind)
	if kind == "wait":
		return obj_t >= float(o.wait_s)
	var at := true
	if kind in Schema.PLACE_KINDS:
		at = float(adapter.distance_to(o.marker)) <= float(o.marker.r)
	match kind:
		"get_in":
			return adapter.mode() == "vehicle"
		"get_out":
			return adapter.mode() == "foot"
		"go_to":
			return at and (str(o.get("mode", "")) == "" or adapter.mode() == str(o.mode))
		"ride_to":
			return at and adapter.mode() == "vehicle"
		"stop_at":
			return at and float(adapter.speed()) < STOP_SPEED
		"drop_off":
			return at and float(adapter.speed()) < STOP_SPEED and bool(adapter.check(kind, o))
	return bool(adapter.check(kind, o))


func _begin(i: int) -> void:
	index = i
	var o: Dictionary = _objs[i]
	obj_t = 0.0
	_roll = 0
	timer_left = float(o.timer) if o.has("timer") else -1.0
	if adapter.has_method("begin_objective"):
		adapter.begin_objective(o)
	var cp := _checkpoint_at(i)
	if cp != "":
		checkpoint = cp
		_snaps[cp] = _snapshot()
		if cp != "start":
			if save != null and save.has_method("set_checkpoint"):
				save.set_checkpoint({"mission": id, "id": cp, "lead": str(data.get("lead", ""))})
			_emit("mission:checkpoint", {"id": id, "checkpoint": cp, "objective": i})
	_emit_objective()


func _emit_objective() -> void:
	var o: Dictionary = _objs[index]
	goal = str(o.get("goal", ""))
	_emit("mission:objective", {"id": id, "objective": index, "objectiveId": str(o.id), "kind": str(o.kind), "goal": goal,
		"timer": timer_left if timer_left >= 0.0 else null, "marker": o.get("marker")})


func _complete() -> void:
	state = "completed"
	var secs := snappedf(run_t, 0.01)
	var medal := "" if skipped else medal_for(data.get("score", {}), secs)
	var paid := 0
	var best := false
	var lead := str(data.get("lead", ""))
	var rw: Dictionary = data.get("rewards", {})
	if save != null:
		var paid_flag := "mission_paid_%s" % id.to_lower()
		if save.flag(paid_flag, false) != true:
			var money: Dictionary = rw.get("money", {})
			for l: String in money:
				if save.ledger(l, int(money[l]), "mission_%s" % id.to_lower()):
					paid += int(money[l])
			save.set_flag(paid_flag, true)
		if not skipped:
			best = save.record_mission(id, secs, medal)
		if str(rw.get("flag", "")) != "":
			save.set_flag(str(rw.flag), true)
		# P2-1077: the flags the objectives set (M01's bag under the seat) are the story's state: the pass keeps them
		for k: Variant in flags:
			save.set_flag(str(k), flags[k])
		if str(rw.get("place", "")) != "":
			save.open_district(str(rw.place))
		save.set_checkpoint(null)
	result = {"id": id, "lead": lead, "timeS": secs, "medal": medal, "best": best, "paid": paid, "skipped": skipped}
	_emit("mission:done", result.duplicate())
	if autosave_fn.is_valid():
		autosave_fn.call("mission_%s" % id.to_lower())
	elif save != null:
		save.autosave("mission_%s" % id.to_lower())


# ---------------------------------------------------------------- checkpoints


## A rolling checkpoint every checkpoint_every_s of play in the objective, at a safe moment.
func _roll_checkpoint(o: Dictionary) -> void:
	var every := float(o.get("checkpoint_every_s", 0.0)) if Schema._num(o.get("checkpoint_every_s")) else 0.0
	if every <= 0.0 or int(obj_t / every) <= _roll:
		return
	if timer_left >= 0.0 and timer_left < every * ROLL_FLOOR:
		return
	if adapter.has_method("safe_checkpoint") and not bool(adapter.safe_checkpoint()):
		return
	_roll = int(obj_t / every)
	var cp := "%s_%d" % [str(o.get("id", index)), _roll]
	checkpoint = cp
	_snaps[cp] = _snapshot()
	_emit("mission:checkpoint", {"id": id, "checkpoint": cp, "objective": index, "rolling": true,
		"timer": snappedf(timer_left, 0.01) if timer_left >= 0.0 else null})


func _checkpoint_at(i: int) -> String:
	if i == 0:
		return "start"
	for c: Dictionary in data.get("checkpoints", []):
		if Schema.index_of(_objs, str(c.at)) == i:
			return str(c.id)
	return ""


## The objective a skip goes to: the next declared checkpoint after this one, else the last objective.
func _skip_target() -> int:
	var here := index
	var best := -1
	for c: Dictionary in data.get("checkpoints", []):
		var i := Schema.index_of(_objs, str(c.at))
		if i > here and (best < 0 or i < best):
			best = i
	return best if best >= 0 else _objs.size() - 1


func _snapshot() -> Dictionary:
	return {"objective": index, "timer": timer_left, "objT": obj_t, "flags": flags.duplicate(true),
		"world": adapter.snapshot()}


func _restore(cp: String) -> void:
	var s: Dictionary = _snaps.get(cp, _snaps.get("start", {}))
	if s.is_empty():
		return
	checkpoint = cp if _snaps.has(cp) else "start"
	index = int(s.objective)
	timer_left = float(s.timer)
	obj_t = float(s.objT)
	var o: Dictionary = _objs[index]
	var every := float(o.get("checkpoint_every_s", 0.0)) if Schema._num(o.get("checkpoint_every_s")) else 0.0
	_roll = int(obj_t / every) if every > 0.0 else 0
	flags = (s.flags as Dictionary).duplicate(true)
	reason = ""
	adapter.restore((s.world as Dictionary).duplicate(true))
	goal = str(_objs[index].get("goal", ""))


func _reset_run() -> void:
	index = -1
	goal = ""
	timer_left = -1.0
	obj_t = 0.0
	run_t = 0.0
	flags = {}
	checkpoint = "start"
	fails = {}
	reason = ""
	skipped = false
	result = {}
	_snaps = {}
	_roll = 0


func _emit(type: String, d: Dictionary) -> void:
	events.append({"type": type, "data": d})
	if sink.is_valid():
		sink.call(type, d)
