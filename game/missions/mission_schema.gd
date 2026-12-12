## The mission data schema (P2-1065, GAMEPLAY_TRACK.md GP-2; GAME.md "Mission system" and "Level design rules"). Pure:
## no scene, node or autoload access. check(data) returns the refusals, each {rule, msg}; an empty list is a mission
## the core (mission_core.gd) may run. Mission data lives in game/data/missions/<ID>.json, ids as in
## harness/data/milestones.json; places are a block id plus metres ({block, x, z}, block "" is plain world metres).
##
## A mission:
##   {id, lead: driver | cop | fixer, name (text key),
##    giver: {kind: talk | phone, who, place (talk only), heading (talk, compass degrees), lines: {set, ids} (talk),
##           texts: {set, ids} (phone), after (a mission id passed first; P2-1073 givers.gd)},
##    start: {pin, vehicle, hour},
##    objectives: [{id, kind, goal (text key), marker: {block, x, z, r}, route (advice only), timer (s), expected_s,
##                  mode (foot | vehicle, optional), wait_s (wait only), sets: {flag: value},
##                  fails: [{when, reason (text key)}], say: {set, ids} (optional: lines played when it starts, P2-1071),
##                  checkpoint_every_s (optional, P2-1076: a rolling checkpoint every that many seconds of play in it),
##                  routes (optional, P2-1076: [{key (text key), via: {block, x, z}}], route hints the minimap marks)}],
##    checkpoints: [{id, at: <objective id>}],
##    fails: [{when, reason}] (every objective),
##    area: {block, x, z, r} (optional: the mission area; the fail left_area holds outside it, P2-1066),
##    actors: [{id, kind: vehicle, vehicle: car | auto | scooter | patrol_car, at: {block, x, z, h (compass degrees)}}]
##            (optional: mission vehicles the runner spawns at the start and puts back on a retry, P2-1066),
##            or {id, kind: passengers, group (game/data/passengers.json), at: {block, x, z, h (the way they face)},
##            drop: {block, x, z}} (P2-1074: people who hail, board, ride and get off; objectives board and drop_off
##            name them in `actor`; the fail passenger_thrown holds once they were thrown out),
##            or {id, kind: chaser, vehicle, at, mode: hunt | cameo, cameo_s, top_kmh} (P2-1075: a car that hunts the
##            player; objectives lose and escape are done once it is lost or, a cameo, turned off; the fail
##            chaser_caught holds once it caught the player; P2-1077: pin_s on a cameo, the fail police_pin holds once
##            the player stood within its PIN_M for that long, M02's 'The police stopped you'; P2-1143: mode flee with
##            to: {block, x, z}, a car that runs to that place away from the player; the objective tail is done once it
##            is there with the player up with it, the fail chaser_away holds once the player was over 300 m behind it
##            for 10 s, M03's 'He got away'),
##            P2-1077, any actor: at may be {rel: "player", back, side, h} (metres behind and to the right of the
##            player and a heading relative to theirs, at the moment it spawns: M02's dark car starts behind the auto
##            wherever the player took the mission), and from: <objective id> spawns it when that objective begins
##            (the jeep joins from a side road), not at the start; P2-1152: entry {kind: side_arm, ahead_m: [min, max],
##            hold_m} on a cameo (it waits up a side arm of a junction ahead and meets the player there; `at` is where it
##            starts when no junction ahead has one) and riders [{seat: driver | front, look}] on a car (the people in it),
##            P2-1169: {id, kind: fighter, fighter: thug | officer | suspect, at: {block, x, z, h}} (a fighter of the
##            scene's fighter pool, combat/fighter_pool.gd, after the player; objectives fight, catch and arrest and the
##            fail actor_away_on_foot name them; missions/fight_kinds.gd has the rules),
##    seed (optional, P2-1169): the fighter brain's seed at the start and each retry (a drill's fight plays the same),
##    drill (optional, P2-1169): true for a drill, not a story milestone; a drill needs no drive (FGT0 is on foot),
##    rewards: {money: {<lead>: rupees}, flag, place (district code)},
##    score: {kind: time, medals: {gold, silver, bronze} (seconds, gold the fastest)}}
##
## The rules (the rule id is in each refusal):
##   first_goal      the first objective has a goal text key (the goal is on screen within 5 s of the start)
##   goal            every objective has a goal text key
##   drive           at least one drive objective (ride_to, escape, lose, or mode vehicle): every mission has a drive
##                   (a drill excepted, P2-1169)
##   fights          fight, catch and arrest name fighter actors (fight: `actors` or `actor`, n from 1 to their count);
##                   an actor_away_on_foot fail names a fighter actor, with m and s above 0 when given
##   checkpoint_gap  at most MAX_GAP_S of expected play between two checkpoints (the start is one)
##   fail_reason     every fail has a reason key (a fail always says why in words)
##   route_is_advice no fail for leaving a suggested route (objectives are goals, not paths)
##   timer_fail      an objective with a timer has a timer fail
##   area            a left_area fail needs the mission's area {block, x, z, r > 0}
##   actors          each actor has a unique id, a known kind and vehicle, and a place {block, x, z}
##   kind, marker, expected, ids, checkpoint, lead, giver, start, rewards, score: the shape of each part
extends RefCounted

## get_in and get_out (P2-1066): done when the player is in a vehicle, or on foot.
## tail (P2-1143): stay with a fleeing chaser (`actor`) until it reaches its place; done with the player up with it there.
const KINDS: Array[String] = ["go_to", "stop_at", "board", "ride_to", "drop_off", "escape", "lose", "talk", "wait",
	"get_in", "get_out", "tail", "fight", "catch", "arrest", "lose_wanted"]
## Kinds that are a place to reach: they need a marker.
const PLACE_KINDS: Array[String] = ["go_to", "stop_at", "ride_to", "drop_off"]
## Kinds that are a drive by nature; any objective with mode "vehicle" is one too.
const DRIVE_KINDS: Array[String] = ["ride_to", "escape", "lose", "tail"]
const LEADS: Array[String] = ["driver", "cop", "fixer"]
const GIVERS: Array[String] = ["talk", "phone"]
## Fail conditions that would punish leaving the suggested route: refused (GAMEPLAY_TRACK.md section 5.2).
const ROUTE_FAILS: Array[String] = ["off_route", "left_route", "route"]
const MAX_GAP_S := 90.0
## A rolling checkpoint (checkpoint_every_s) is at least this far apart (s): a checkpoint is a place to come back to.
const MIN_ROLL_S := 20.0
const KEY_RE := "^[a-z][a-z0-9_.]*$"
const MEDALS: Array[String] = ["gold", "silver", "bronze"]
const LEFT_AREA := "left_area"
const ACTOR_KINDS: Array[String] = ["vehicle", "passengers", "chaser", "fighter"]
## P2-1169: the kinds of a fighter actor (combat/fighter_pool.gd KINDS).
const FIGHTERS: Array[String] = ["thug", "officer", "suspect"]
const CHASE_MODES: Array[String] = ["hunt", "cameo", "flee"]
const ACTOR_VEHICLES: Array[String] = ["car", "auto", "scooter", "patrol_car"]

static var _key := RegEx.create_from_string(KEY_RE)
static var _set := RegEx.create_from_string("^[A-Za-z][A-Za-z0-9_]*$")


## The refusals of a mission, each {rule, msg}; empty when the mission is good.
static func check(m: Variant) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if not (m is Dictionary):
		out.append(_r("shape", "a mission is a JSON object"))
		return out
	var d: Dictionary = m
	if not _is_key(d.get("id")) and not (str(d.get("id", "")).length() > 0):
		out.append(_r("ids", "the mission has no id"))
	if not (str(d.get("lead", "")) in LEADS):
		out.append(_r("lead", "lead must be one of %s, got '%s'" % [LEADS, d.get("lead", "")]))
	_check_giver(d.get("giver"), out)
	_check_start(d.get("start"), out)
	var objs: Variant = d.get("objectives")
	if not (objs is Array) or (objs as Array).is_empty():
		out.append(_r("shape", "objectives must be a list of at least one objective"))
		return out
	var ids := {}
	var drive := false
	for i in (objs as Array).size():
		var o: Variant = objs[i]
		if not (o is Dictionary):
			out.append(_r("shape", "objective %d is not an object" % (i + 1)))
			continue
		_check_objective(o, i, ids, out)
		if is_drive(o):
			drive = true
	if not drive and d.get("drill") != true:
		out.append(_r("drive", "no drive objective: every mission has a drive that matters (a ride_to, escape or lose, or an objective with mode vehicle)"))
	_check_fails(d.get("fails", []), "the mission", out)
	_check_area(d, objs, out)
	_check_actors(d.get("actors", []), out)
	for x: Variant in (d.get("actors", []) if d.get("actors", []) is Array else []):
		if x is Dictionary and x.get("from") is String and str(x.from) != "" and not ids.has(str(x.from)):
			out.append(_r("actors", "actor %s: from '%s' is not an objective id" % [x.get("id", "?"), x.from]))
	_check_tails(objs, d.get("actors", []), out)
	_check_fights(d, objs, out)
	_check_checkpoints(d, ids, out)
	_check_rewards(d.get("rewards"), out)
	_check_score(d.get("score"), out)
	return out


## True when the objective is a drive.
static func is_drive(o: Dictionary) -> bool:
	return str(o.get("kind", "")) in DRIVE_KINDS or str(o.get("mode", "")) == "vehicle"


## The checkpoint segments: [{from: checkpoint id, objectives: [index...], expected_s}], the start first.
static func segments(d: Dictionary) -> Array[Dictionary]:
	var objs: Array = d.get("objectives", [])
	var at := {} # objective index -> checkpoint id
	at[0] = "start"
	for c: Variant in d.get("checkpoints", []):
		if c is Dictionary:
			var idx := index_of(objs, str(c.get("at", "")))
			if idx > 0:
				at[idx] = str(c.get("id", ""))
	var out: Array[Dictionary] = []
	for i in objs.size():
		if at.has(i):
			out.append({"from": at[i], "objectives": [], "expected_s": 0.0})
		var o: Variant = objs[i]
		out.back().objectives.append(i)
		if not (o is Dictionary and _num(o.get("expected_s"))):
			continue
		var e := float(o.expected_s)
		var every := float(o.get("checkpoint_every_s", 0.0)) if _num(o.get("checkpoint_every_s")) else 0.0
		if every <= 0.0 or e <= every:
			out.back().expected_s += e
			continue
		# P2-1076: rolling checkpoints split a long objective; the segment after the last one holds the rest
		out.back().expected_s += every
		var n := int(e / every)
		var rest := e - every * n
		out.append({"from": "%s_%d" % [str(o.get("id", i)), n], "objectives": [i], "expected_s": rest})
	return out


static func index_of(objs: Array, id: String) -> int:
	for i in objs.size():
		if objs[i] is Dictionary and str(objs[i].get("id", "")) == id:
			return i
	return -1


## Reads game/data/missions/<id>.json (or a path); null when missing or not a JSON object.
static func read(id_or_path: String) -> Variant:
	var path := id_or_path if id_or_path.contains("/") else "res://data/missions/%s.json" % id_or_path
	if not FileAccess.file_exists(path):
		return null
	var j := JSON.new()
	if j.parse(FileAccess.get_file_as_string(path)) != OK or not (j.data is Dictionary):
		return null
	return j.data


# ---------------------------------------------------------------- parts


static func _check_objective(o: Dictionary, i: int, ids: Dictionary, out: Array[Dictionary]) -> void:
	var name := "objective %d (%s)" % [i + 1, o.get("id", "?")]
	var id := str(o.get("id", ""))
	if id == "" or ids.has(id):
		out.append(_r("ids", "%s needs a unique id" % name))
	ids[id] = i
	var kind := str(o.get("kind", ""))
	if not (kind in KINDS):
		out.append(_r("kind", "%s: kind '%s' is not one of %s" % [name, kind, KINDS]))
	if not _is_key(o.get("goal")):
		if i == 0:
			out.append(_r("first_goal", "the first objective has no goal text key: the goal must be on screen within 5 s of the start"))
		else:
			out.append(_r("goal", "%s has no goal text key" % name))
	if kind in PLACE_KINDS:
		var mk: Variant = o.get("marker")
		if not (mk is Dictionary) or not _num(mk.get("x")) or not _num(mk.get("z")) or not _num(mk.get("r")) \
				or float(mk.get("r", 0)) <= 0.0 or not (mk.get("block") is String):
			out.append(_r("marker", "%s needs a marker {block, x, z, r > 0} (block id plus metres)" % name))
	if kind == "wait" and (not _num(o.get("wait_s")) or float(o.get("wait_s", 0)) <= 0.0):
		out.append(_r("kind", "%s: a wait needs wait_s above 0" % name))
	if not _num(o.get("expected_s")) or float(o.get("expected_s", 0)) <= 0.0:
		out.append(_r("expected", "%s needs expected_s (seconds of play) above 0" % name))
	if o.has("checkpoint_every_s") and (not _num(o.checkpoint_every_s) or float(o.checkpoint_every_s) < MIN_ROLL_S
			or float(o.checkpoint_every_s) > MAX_GAP_S):
		out.append(_r("checkpoint", "%s: checkpoint_every_s must be seconds from %.0f to %.0f" % [name, MIN_ROLL_S, MAX_GAP_S]))
	if o.has("routes") and (not (o.routes is Array) or (o.routes as Array).any(func(r: Variant) -> bool:
			return not (r is Dictionary) or not _is_key(r.get("key")) or not is_place(r.get("via"), false))):
		out.append(_r("routes", "%s: routes must be [{key (text key), via: {block, x, z}}]" % name))
	if o.has("timer") and (not _num(o.timer) or float(o.timer) <= 0.0):
		out.append(_r("timer_fail", "%s: timer must be seconds above 0" % name))
	if o.has("say"):
		var say: Variant = o.say
		if not (say is Dictionary) or not _is_set(say.get("set")) or not (say.get("ids") is Array) or (say.ids as Array).is_empty() \
				or (say.ids as Array).any(func(x: Variant) -> bool: return not _is_key(x)):
			out.append(_r("say", "%s: say must be {set, ids: [line ids]} (game/data/lines/<set>.json)" % name))
		elif (say as Dictionary).has("on") and not (say.on is String and str(say.on).contains(":")):
			out.append(_r("say", "%s: say.on is the event type its lines wait for (P2-1152, e.g. chaser:release)" % name))
	var fails: Variant = o.get("fails", [])
	_check_fails(fails, name, out)
	if o.has("timer") and fails is Array:
		var has_timer := false
		for f: Variant in fails:
			if f is Dictionary and str(f.get("when", "")) == "timer":
				has_timer = true
		if not has_timer:
			out.append(_r("timer_fail", "%s has a timer but no timer fail with a reason" % name))


static func _check_fails(fails: Variant, owner: String, out: Array[Dictionary]) -> void:
	if not (fails is Array):
		out.append(_r("fail_reason", "%s: fails must be a list" % owner))
		return
	for k in (fails as Array).size():
		var f: Variant = fails[k]
		if not (f is Dictionary) or str(f.get("when", "")) == "":
			out.append(_r("fail_reason", "%s fail %d needs a when" % [owner, k + 1]))
			continue
		if not _is_key(f.get("reason")):
			out.append(_r("fail_reason", "%s fail %d (%s) has no reason key: a fail always says why" % [owner, k + 1, f.when]))
		if str(f.when) in ROUTE_FAILS:
			out.append(_r("route_is_advice", "%s fail %d fails for leaving the route: the route is advice, never a fail" % [owner, k + 1]))


static func _check_checkpoints(d: Dictionary, ids: Dictionary, out: Array[Dictionary]) -> void:
	var cps: Variant = d.get("checkpoints", [])
	if not (cps is Array):
		out.append(_r("checkpoint", "checkpoints must be a list"))
		return
	var seen := {"start": true}
	for c: Variant in cps:
		if not (c is Dictionary) or str(c.get("id", "")) == "" or seen.has(str(c.get("id", ""))):
			out.append(_r("checkpoint", "a checkpoint needs a unique id (not 'start')"))
			continue
		seen[str(c.id)] = true
		var at := str(c.get("at", ""))
		if not ids.has(at) or int(ids[at]) == 0:
			out.append(_r("checkpoint", "checkpoint %s: at must name an objective after the first (got '%s')" % [c.id, at]))
	for s: Dictionary in segments(d):
		if float(s.expected_s) > MAX_GAP_S:
			out.append(_r("checkpoint_gap", "%.0f s of expected play from checkpoint %s (objectives %s): at most %.0f s between checkpoints" % [
				float(s.expected_s), s.from, (s.objectives as Array).map(func(i: int) -> int: return i + 1), MAX_GAP_S]))


static func _check_area(d: Dictionary, objs: Array, out: Array[Dictionary]) -> void:
	if d.has("area") and not is_place(d.area, true):
		out.append(_r("area", "area must be {block, x, z, r > 0} (block id plus metres)"))
		return
	if d.has("area"):
		return
	var lists: Array = [d.get("fails", [])]
	for o: Variant in objs:
		if o is Dictionary:
			lists.append(o.get("fails", []))
	for l: Variant in lists:
		for f: Variant in (l if l is Array else []):
			if f is Dictionary and str(f.get("when", "")) == LEFT_AREA:
				out.append(_r("area", "a left_area fail needs the mission's area {block, x, z, r}"))
				return


static func _check_actors(a: Variant, out: Array[Dictionary]) -> void:
	if not (a is Array):
		out.append(_r("actors", "actors must be a list"))
		return
	var seen := {}
	for x: Variant in a:
		if not (x is Dictionary) or str(x.get("id", "")) == "" or seen.has(str(x.get("id", ""))):
			out.append(_r("actors", "an actor needs a unique id"))
			continue
		seen[str(x.id)] = true
		if not (str(x.get("kind", "")) in ACTOR_KINDS):
			out.append(_r("actors", "actor %s: kind must be one of %s" % [x.id, ACTOR_KINDS]))
		elif str(x.kind) == "passengers":
			if not (x.get("group") is String) or str(x.group) == "":
				out.append(_r("actors", "actor %s: passengers need a group of game/data/passengers.json" % x.id))
			if not is_place(x.get("drop"), false):
				out.append(_r("actors", "actor %s: passengers need a drop place {block, x, z}" % x.id))
		elif str(x.kind) == "fighter" and not (str(x.get("fighter", "")) in FIGHTERS):
			out.append(_r("actors", "actor %s: a fighter's fighter must be one of %s" % [x.id, FIGHTERS]))
		elif str(x.kind) == "chaser" and not (str(x.get("mode", "hunt")) in CHASE_MODES):
			out.append(_r("actors", "actor %s: a chaser's mode must be one of %s" % [x.id, CHASE_MODES]))
		elif str(x.kind) == "chaser" and str(x.get("mode", "")) == "cameo" and not (_num(x.get("cameo_s")) and float(x.get("cameo_s", 0)) > 0.0):
			out.append(_r("actors", "actor %s: a cameo chaser needs cameo_s above 0" % x.id))
		elif str(x.kind) == "chaser" and str(x.get("mode", "")) == "flee" and not is_place(x.get("to"), false):
			out.append(_r("actors", "actor %s: a fleeing chaser needs the place it runs to, to {block, x, z}" % x.id))
		if str(x.get("kind", "")) in ["vehicle", "chaser"] and not (str(x.get("vehicle", "")) in ACTOR_VEHICLES):
			out.append(_r("actors", "actor %s: vehicle must be one of %s" % [x.id, ACTOR_VEHICLES]))
		if not is_place(x.get("at"), false) and not is_rel(x.get("at")):
			out.append(_r("actors", "actor %s needs a place at {block, x, z, h} or {rel: player, back, side}" % x.id))
		if x.has("pin_s") and not (_num(x.pin_s) and float(x.pin_s) > 0.0 and str(x.get("mode", "")) == "cameo"):
			out.append(_r("actors", "actor %s: pin_s is seconds above 0 on a cameo chaser" % x.id))
		if x.has("from") and not (x.from is String and str(x.from) != ""):
			out.append(_r("actors", "actor %s: from names the objective it joins at" % x.id))
		# P2-1152: a cameo's way in from a side arm ahead, and the people in a car
		if x.has("entry") and not _is_entry(x.entry, str(x.get("mode", ""))):
			out.append(_r("actors", "actor %s: entry is {kind: side_arm, ahead_m: [min, max], hold_m} on a cameo chaser" % x.id))
		if x.has("cab_light") and not (x.cab_light is bool):
			out.append(_r("actors", "actor %s: cab_light is true or false" % x.id))
		if x.has("riders") and not _are_riders(x.riders):
			out.append(_r("actors", "actor %s: riders are [{seat: driver | front, look, dress?: police}] with each seat once" % x.id))
		if x.has("marks") and str(x.marks) != "police":
			out.append(_r("actors", "actor %s: marks is police" % x.id))


## P2-1143: a tail objective names a fleeing chaser of the mission in `actor`.
static func _check_tails(objs: Variant, actors: Variant, out: Array[Dictionary]) -> void:
	var flee := {}
	for x: Variant in (actors if actors is Array else []):
		if x is Dictionary and str(x.get("kind", "")) == "chaser" and str(x.get("mode", "")) == "flee":
			flee[str(x.get("id", ""))] = true
	for o: Variant in (objs if objs is Array else []):
		if o is Dictionary and str(o.get("kind", "")) == "tail" and not flee.has(str(o.get("actor", ""))):
			out.append(_r("actors", "objective %s: a tail names a fleeing chaser (mode flee) in actor" % o.get("id", "?")))


## P2-1169: the fight objectives and the actor_away_on_foot fail name fighter actors of the mission; seed and drill.
static func _check_fights(d: Dictionary, objs: Variant, out: Array[Dictionary]) -> void:
	var fighters := {}
	for x: Variant in (d.get("actors", []) if d.get("actors", []) is Array else []):
		if x is Dictionary and str(x.get("kind", "")) == "fighter":
			fighters[str(x.get("id", ""))] = true
	var lists: Array = [d.get("fails", [])]
	for o: Variant in (objs if objs is Array else []):
		if not (o is Dictionary):
			continue
		lists.append(o.get("fails", []))
		var kind := str(o.get("kind", ""))
		if not (kind in ["fight", "catch", "arrest"]):
			continue
		var ids: Array = [o.actor] if str(o.get("actor", "")) != "" else []
		if kind == "fight" and o.get("actors") is Array:
			ids = o.actors
		elif kind != "fight" and o.has("actors"):
			ids = [] # catch and arrest follow one fighter
		if ids.is_empty() or ids.any(func(i: Variant) -> bool: return not fighters.has(str(i))):
			out.append(_r("fights", "objective %s: a %s names %s fighter actor%s of the mission (%s)" % [o.get("id", "?"), kind,
				"its" if kind == "fight" else "one", "s in actors or one in actor" if kind == "fight" else " in actor", ids]))
		elif o.has("n") and (not (o.n is float or o.n is int) or int(o.n) < 1 or int(o.n) > ids.size()):
			out.append(_r("fights", "objective %s: n is from 1 to the %d fighters it names" % [o.get("id", "?"), ids.size()]))
		if kind == "catch" and o.has("within_m") and not (_num(o.within_m) and float(o.within_m) > 0.0):
			out.append(_r("fights", "objective %s: within_m is metres above 0" % o.get("id", "?")))
	for l: Variant in lists:
		for f: Variant in (l if l is Array else []):
			if not (f is Dictionary) or str(f.get("when", "")) != "actor_away_on_foot":
				continue
			var bad: bool = not fighters.has(str(f.get("actor", "")))
			for k in ["m", "s"]:
				if f.has(k) and not (_num(f[k]) and float(f[k]) > 0.0):
					bad = true
			if bad:
				out.append(_r("fights", "an actor_away_on_foot fail names a fighter actor in actor, with m and s above 0"))
	if d.has("seed") and not (_num(d.seed) and float(d.seed) >= 0.0 and float(d.seed) == floorf(float(d.seed))):
		out.append(_r("fights", "seed is a whole number from 0"))
	if d.has("drill") and not (d.drill is bool):
		out.append(_r("fights", "drill is true or false"))


## P2-1152: a cameo chaser's way in: {kind: "side_arm", ahead_m: [min, max] (0 <= min < max), hold_m (above 10)}.
static func _is_entry(e: Variant, chase_mode: String) -> bool:
	if not (e is Dictionary) or chase_mode != "cameo" or str((e as Dictionary).get("kind", "")) != "side_arm":
		return false
	var a: Variant = e.get("ahead_m", [60, 260])
	if not (a is Array) or (a as Array).size() != 2 or not _num(a[0]) or not _num(a[1]) or float(a[0]) < 0.0 or float(a[1]) <= float(a[0]):
		return false
	return _num(e.get("hold_m", 35)) and float(e.get("hold_m", 35)) > 10.0


## P2-1152: the riders of a mission car: [{seat: driver | front, look: a lead id or a crowd row}], each seat once.
static func _are_riders(r: Variant) -> bool:
	if not (r is Array) or (r as Array).is_empty():
		return false
	var seats := {}
	for x: Variant in r:
		if not (x is Dictionary) or not (str(x.get("seat", "")) in ["driver", "front"]) or str(x.get("look", "")) == "" or seats.has(str(x.seat)):
			return false
		if (x as Dictionary).has("dress") and str(x.dress) != "police":
			return false
		seats[str(x.seat)] = true
	return true


## True for a place relative to the player at spawn (P2-1077): {rel: "player", back, side (m, optional), h (deg)}.
static func is_rel(p: Variant) -> bool:
	return p is Dictionary and str((p as Dictionary).get("rel", "")) == "player" and _num(p.get("back", 0.0)) \
		and _num(p.get("side", 0.0))


## True for a place {block, x, z} (with a radius r above 0 when `radius`).
static func is_place(p: Variant, radius: bool) -> bool:
	if not (p is Dictionary) or not (p.get("block") is String) or not _num(p.get("x")) or not _num(p.get("z")):
		return false
	return not radius or (_num(p.get("r")) and float(p.get("r", 0)) > 0.0)


static func _check_giver(g: Variant, out: Array[Dictionary]) -> void:
	if not (g is Dictionary) or not (str(g.get("kind", "")) in GIVERS):
		out.append(_r("giver", "giver must be {kind: talk or phone, who}"))
		return
	if str(g.get("who", "")) == "":
		out.append(_r("giver", "the giver names who gives the mission"))
	if g.kind == "talk" and not is_place(g.get("place"), false):
		out.append(_r("giver", "a talk giver needs a place {block, x, z}"))
	# P2-1073: the giver's talk lines and phone texts are {set, ids}; heading in compass degrees; after a mission id
	for k in ["lines", "texts"]:
		if g.has(k) and not _is_say(g[k]):
			out.append(_r("giver", "giver.%s must be {set, ids: [line ids]}" % k))
	if g.kind == "phone" and g.has("lines"):
		out.append(_r("giver", "a phone giver sends texts (giver.texts), not talk lines"))
	if g.kind == "talk" and g.has("texts"):
		out.append(_r("giver", "a talk giver speaks lines (giver.lines), not texts"))
	if g.has("heading") and (not _num(g.heading) or float(g.heading) < 0.0 or float(g.heading) >= 360.0):
		out.append(_r("giver", "giver.heading must be compass degrees 0 to 360"))
	if g.has("after") and str(g.after) == "":
		out.append(_r("giver", "giver.after names the mission that must be passed first"))


static func _is_say(v: Variant) -> bool:
	return v is Dictionary and str((v as Dictionary).get("set", "")) != "" and (v as Dictionary).get("ids") is Array


static func _check_start(s: Variant, out: Array[Dictionary]) -> void:
	if not (s is Dictionary) or not (s.get("pin") is String) or not (s.get("vehicle") is String):
		out.append(_r("start", "start must be {pin, vehicle, hour}"))
		return
	if s.has("hour") and (not _num(s.hour) or float(s.hour) < 0.0 or float(s.hour) >= 24.0):
		out.append(_r("start", "start.hour must be 0 to 24"))


static func _check_rewards(r: Variant, out: Array[Dictionary]) -> void:
	if not (r is Dictionary):
		out.append(_r("rewards", "rewards must be {money: {lead: rupees}, flag, place}"))
		return
	var money: Variant = r.get("money", {})
	if not (money is Dictionary):
		out.append(_r("rewards", "rewards.money must be {lead: rupees}"))
		return
	for l: Variant in money:
		if not (str(l) in LEADS) or not _num(money[l]) or float(money[l]) <= 0.0 or float(money[l]) != floorf(float(money[l])):
			out.append(_r("rewards", "rewards.money.%s must be whole rupees above 0 for a lead" % l))


static func _check_score(s: Variant, out: Array[Dictionary]) -> void:
	if not (s is Dictionary) or str(s.get("kind", "")) != "time" or not (s.get("medals") is Dictionary):
		out.append(_r("score", "score must be {kind: time, medals: {gold, silver, bronze}} (a reason to retry)"))
		return
	var last := 0.0
	for m in MEDALS:
		var v: Variant = s.medals.get(m)
		if not _num(v) or float(v) <= last:
			out.append(_r("score", "medal times must rise gold < silver < bronze, all above 0"))
			return
		last = float(v)


static func _r(rule: String, msg: String) -> Dictionary:
	return {"rule": rule, "msg": msg}


static func _num(v: Variant) -> bool:
	return v is float or v is int


## A line set id: a file name of game/data/lines (fixture, givers, M01).
static func _is_set(v: Variant) -> bool:
	return v is String and _set.search(v) != null


static func _is_key(v: Variant) -> bool:
	return v is String and _key.search(v) != null
