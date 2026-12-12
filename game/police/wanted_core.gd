## The wanted rules core, Lal Batti (P2-1147, GAME.md "Police and wanted"). Pure logic: no scene, node or autoload
## access. Numbers come from game/data/wanted.json (validate() names a bad row). The in-play task (P3-031, wanted in
## the city; melee P3-029 and pistol P3-030 send crimes) steps it once per sim tick with what the world sees.
##
## Crimes arrive as events, the format the combat core sends (game/combat/combat_protect.gd): report_crime({kind,
## place {block, x, z}, seen_by_police, witnesses (ids), near_police (shots only), heard, by, victim}). P2-1166: heard
## (a shot in public) raises at once like a seen crime but leaves the state SEARCHING unless a unit sees the player. Kinds and what they do
## are wanted.json `crimes`: assault +1, civilian_hurt +1, civilian_killed at least 2, shot_public +1 (+2 with
## near_police, read as shot_near_police), police_hurt at least 3, red_light and wrong_side +1 only when a police unit
## saw it. The level stops at maxLevel (3 in the slice; rows 4 and 5 wait for RELEASE).
## A crime police saw raises at once and centres the search circle on its place. An unseen crime with witnesses is a
## call: after witness.callS (5 s) it raises the same way, unless every witness is farther than witness.rangeM (60 m)
## from the player before the call ends (the witness lost sight of who did it). pending_calls() gives the caller and
## the seconds left for the HUD.
##
## tick(dt, sightings): one sim step. sightings (every key optional): {player {block, x, z}, seen_by [police unit ids
## with line of sight to the player], witnesses {id: {block, x, z}} (a witness missing here keeps calling), in_vehicle,
## stopped, down, boxed (the player's vehicle is boxed in by police), officer_m (the nearest officer's distance),
## health}.
## States: CLEAR (level 0), SEEN (a police unit sees the player: the circle follows the player and the count is 0),
## SEARCHING (nobody sees the player). Escape: the level clears after levels[n].clearS (15, 30, 45 s) unseen and
## outside the circle of levels[n].radiusM (150, 250, 400 m) round the last seen place; inside the circle the count
## holds; a new sighting or a new crime recentres the circle and restarts the count.
## Busted (level 1 and up): held busted.holdS (3 s) on foot (an officer within busted.rangeM, 2 m, while the player is
## stopped or down) or boxed in a stopped vehicle for 3 s. Wasted: health 0 at any level. Either ends with outcome()
## (the nearest station or hospital of the data list); settle(save, lead) then takes outcome.moneyShare (10 percent)
## through the save ledger (game/core/save.gd ledger()) and, when busted, the guns, and clears the level. The wake
## place itself is the in-play task's to stand the player on (lane snap). Inside a mission either is a mission fail
## (the mission runner's call). Places are compared in one frame: plain x and z, or world metres when `frame` (a
## game/geo/world_frame.gd) is set and the places carry a block.
## Events (kept in `events`, and to `sink`, a Callable(type, data)): wanted:raised, wanted:call_started,
## wanted:call_dropped, wanted:seen, wanted:lost, wanted:cleared, wanted:busted, wanted:wasted, wanted:settled.
extends RefCounted

const Geo := preload("res://geo/projection.gd")
const Save := preload("res://core/save.gd")
const Frame := preload("res://geo/world_frame.gd")
const PATH := "res://data/wanted.json"
const CLEAR := "CLEAR"
const SEEN := "SEEN"
const SEARCHING := "SEARCHING"
## Float slack for second counts summed from ticks.
const EPS := 1e-6

var data: Dictionary = {}
var errors: Array[String] = []
var max_level := 3
## Optional game/geo/world_frame.gd: places of different blocks are compared in world metres.
var frame: Frame = null
var events: Array[Dictionary] = []
## Callable(type: String, data: Dictionary); unset in tests that read `events`.
var sink := Callable()
## [{id, name, kind, block, x, z, y, h}] of the stations and the hospitals (centre block metres; y the lane's world height
## and h its compass heading in radians when the row was snapped, NAN otherwise).
var wakes: Array[Dictionary] = []

var _level := 0
var _state := CLEAR
var _centre := {}
var _unseen := 0.0
var _calls: Array[Dictionary] = []
var _call_n := 0
var _hold := 0.0
var _box := 0.0
var _outcome := {}
var _time := 0.0


func _init(rules: Dictionary = {}) -> void:
	data = rules if not rules.is_empty() else load_rules()
	errors = validate(data)
	for e in errors:
		push_warning("wanted.json: " + e)
	max_level = clampi(int(data.get("maxLevel", 3)), 1, maxi((data.get("levels", []) as Array).size(), 1))
	for kind: String in ["stations", "hospitals"]:
		for r: Dictionary in data.get(kind, []):
			var p := Geo.geo_to_world(float(r.get("lat", 0.0)), float(r.get("lon", 0.0)))
			# P2-1170 (R-249): a row snapped onto a lane of the bake (tools/police/wake_pins.mjs) carries x, z, y and h
			if _num(r.get("x")) and _num(r.get("z")):
				p = {"x": float(r.x), "z": float(r.get("z", 0.0))}
			wakes.append({"id": String(r.get("id", "")), "name": String(r.get("name", "")),
				"kind": "station" if kind == "stations" else "hospital", "block": "centre", "x": p.x, "z": p.z,
				"y": float(r.get("y", NAN)), "h": float(r.get("h", NAN))})


static func load_rules(path: String = PATH) -> Dictionary:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_warning("wanted rules missing: " + path)
		return {}
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	return parsed if parsed is Dictionary else {}


# ---- reads -------------------------------------------------------------------------------------------------------

func level() -> int:
	return _level


func state() -> String:
	return _state


## {centre {block, x, z}, radius, unseen (seconds counted), clear_left (seconds to go)}; empty at level 0.
func circle() -> Dictionary:
	if _level == 0:
		return {}
	var row := _row(_level)
	return {"centre": _centre.duplicate(), "radius": float(row.radiusM), "unseen": _unseen,
		"clear_left": maxf(float(row.clearS) - _unseen, 0.0)}


## [{witness, left, kind, place}]: the calls on the way, the witness who is calling and the seconds left.
func pending_calls() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for c in _calls:
		out.append({"witness": c.caller, "left": maxf(float(c.left), 0.0), "kind": c.kind, "place": c.place.duplicate()})
	return out


## The response the pursuit task sends at this level ({foot, cars, carsMax, barricade, armed, ...}); empty at 0.
func response() -> Dictionary:
	return (_row(_level).get("response", {}) as Dictionary).duplicate() if _level > 0 else {}


## The seconds the busted count holds now (P2-1168: the foot police's report).
func hold() -> float:
	return _hold


## A place {block, x, z} (or plain x, z) as world metres Vector2(x, z) (P2-1168: the posts of the foot police).
func world_of(p: Dictionary) -> Vector2:
	var f := _flat(p)
	return Vector2(float(f[0]), float(f[1]))


## The pending end: {kind busted or wasted, place, wake {id, name, kind, block, x, z, distance}}; empty while none.
func outcome() -> Dictionary:
	return _outcome.duplicate(true)


# ---- input -------------------------------------------------------------------------------------------------------

## One crime event; returns the levels it raised now (0 when unseen, police-only or capped).
func report_crime(ev: Dictionary) -> int:
	var kind := String(ev.get("kind", ""))
	if kind == "shot_public" and bool(ev.get("near_police", false)):
		kind = "shot_near_police"
	var crimes: Dictionary = data.get("crimes", {})
	if not crimes.has(kind):
		push_warning("wanted: unknown crime kind '%s'" % kind)
		return 0
	var row: Dictionary = crimes[kind]
	var place: Dictionary = ev.get("place", {}) if ev.get("place") is Dictionary else {}
	if bool(ev.get("seen_by_police", false)):
		return _raise(kind, row, place, "police")
	if bool(row.get("policeOnly", false)):
		return 0
	if bool(ev.get("heard", false)):
		return _raise(kind, row, place, "heard")
	var ids: Array = []
	for w: Variant in ev.get("witnesses", []):
		ids.append(String(w))
	if ids.is_empty():
		return 0
	_call_n += 1
	var w: Dictionary = data.get("witness", {})
	var call := {"id": _call_n, "kind": kind, "place": place.duplicate(), "witnesses": ids, "caller": ids[0],
		"left": float(w.get("callS", 5.0))}
	_calls.append(call)
	_emit("wanted:call_started", {"call": _call_n, "kind": kind, "witness": ids[0], "left": call.left})
	return 0


## Sets a saved level (a load): SEARCHING round place with the count at 0.
func restore(lv: int, place: Dictionary) -> void:
	reset()
	_level = clampi(lv, 0, max_level)
	if _level > 0:
		_state = SEARCHING
		_centre = place.duplicate()


## Back to level 0 with no calls and no outcome.
func reset() -> void:
	_level = 0
	_state = CLEAR
	_centre = {}
	_unseen = 0.0
	_calls.clear()
	_hold = 0.0
	_box = 0.0
	_outcome = {}


func tick(dt: float, sightings: Dictionary = {}) -> void:
	_time += dt
	if not _outcome.is_empty():
		return
	var player: Dictionary = sightings.get("player", {}) if sightings.get("player") is Dictionary else {}
	_tick_calls(dt, sightings, player)
	if _level > 0:
		_tick_search(dt, sightings, player)
	_tick_end(dt, sightings, player)


## Applies the pending outcome to the save: money lost through ledger(), the guns when busted, wanted 0. Returns
## {kind, wake, lost, guns} (empty when no outcome is pending).
func settle(save: Save, lead: String) -> Dictionary:
	if _outcome.is_empty():
		return {}
	var o := _outcome.duplicate(true)
	var share := float((data.get("outcome", {}) as Dictionary).get("moneyShare", 0.1))
	var lost := floori(float(save.money(lead)) * share)
	if lost > 0 and not save.ledger(lead, -lost, String(o.kind)):
		push_warning("wanted: ledger refused the %s loss: %s" % [o.kind, save.last_error])
		lost = 0
	var taken: Array = []
	var fields := {"wanted": 0}
	if o.kind == "busted":
		var guns: Array = (data.get("outcome", {}) as Dictionary).get("guns", [])
		var kept: Array = []
		for w: Variant in save.state_of(lead).get("weapons", []):
			var id := String((w as Dictionary).get("id", "")) if w is Dictionary else String(w)
			if id in guns:
				taken.append(id)
			else:
				kept.append(w)
		fields["weapons"] = kept
	save.apply_lead(lead, fields)
	var out := {"kind": o.kind, "wake": o.wake, "lost": lost, "guns": taken}
	_emit("wanted:settled", out)
	reset()
	return out


## The nearest wake place of a kind ("station" or "hospital") to place: {id, name, kind, block, x, z, distance}.
func nearest(kind: String, place: Dictionary) -> Dictionary:
	var best := {}
	var best_d := INF
	for w in wakes:
		if w.kind != kind:
			continue
		var d := _dist(place, w)
		if d < best_d:
			best_d = d
			best = w.duplicate()
	if not best.is_empty():
		best["distance"] = best_d
	return best


# ---- steps -------------------------------------------------------------------------------------------------------

func _tick_calls(dt: float, s: Dictionary, player: Dictionary) -> void:
	var range_m := float((data.get("witness", {}) as Dictionary).get("rangeM", 60.0))
	var where: Dictionary = s.get("witnesses", {}) if s.get("witnesses") is Dictionary else {}
	var done: Array[Dictionary] = []
	for c in _calls:
		var caller := ""
		for w: String in c.witnesses:
			var wp: Variant = where.get(w)
			if not wp is Dictionary or player.is_empty() or _dist(wp, player) <= range_m:
				caller = w
				break
		if caller == "":
			done.append(c)
			_emit("wanted:call_dropped", {"call": c.id, "kind": c.kind, "left": c.left})
			continue
		c.caller = caller
		c.left = float(c.left) - dt
		if float(c.left) <= EPS:
			done.append(c)
			_raise(c.kind, data.crimes[c.kind], c.place, "witness", caller)
	for c in done:
		_calls.erase(c)


func _tick_search(dt: float, s: Dictionary, player: Dictionary) -> void:
	var seen_by: Array = s.get("seen_by", []) if s.get("seen_by") is Array else []
	if not seen_by.is_empty():
		if _state != SEEN:
			_emit("wanted:seen", {"by": seen_by.duplicate(), "level": _level})
		_state = SEEN
		if not player.is_empty():
			_centre = player.duplicate()
		_unseen = 0.0
		return
	if _state == SEEN:
		_state = SEARCHING
		_emit("wanted:lost", {"level": _level, "centre": _centre.duplicate()})
	if player.is_empty() or _centre.is_empty():
		return
	var row := _row(_level)
	if _dist(player, _centre) <= float(row.radiusM):
		return
	_unseen += dt
	if _unseen + EPS >= float(row.clearS):
		var was := _level
		_level = 0
		_state = CLEAR
		_centre = {}
		_unseen = 0.0
		_emit("wanted:cleared", {"from": was, "unseen": float(row.clearS)})


func _tick_end(dt: float, s: Dictionary, player: Dictionary) -> void:
	if s.has("health") and float(s.health) <= 0.0:
		_end("wasted", player)
		return
	if _level == 0:
		_hold = 0.0
		_box = 0.0
		return
	var b: Dictionary = data.get("busted", {})
	var hold_s := float(b.get("holdS", 3.0))
	var stopped := bool(s.get("stopped", false))
	if bool(s.get("in_vehicle", false)):
		_hold = 0.0
		_box = _box + dt if (stopped and bool(s.get("boxed", false))) else 0.0
	else:
		_box = 0.0
		var near := float(s.get("officer_m", INF)) <= float(b.get("rangeM", 2.0))
		_hold = _hold + dt if (near and (stopped or bool(s.get("down", false)))) else 0.0
	if _hold + EPS >= hold_s or _box + EPS >= hold_s:
		_end("busted", player)


func _end(kind: String, player: Dictionary) -> void:
	var wake := nearest("station" if kind == "busted" else "hospital", player)
	_outcome = {"kind": kind, "place": player.duplicate(), "wake": wake, "level": _level}
	_calls.clear()
	_emit("wanted:" + kind, _outcome.duplicate(true))


func _raise(kind: String, row: Dictionary, place: Dictionary, how: String, witness: String = "") -> int:
	var before := _level
	var lv := _level + int(row.get("add", 0))
	lv = maxi(lv, int(row.get("atLeast", 0)))
	_level = clampi(lv, before, max_level)
	if _level > 0:
		if not place.is_empty():
			_centre = place.duplicate()
		_unseen = 0.0
		if how == "police":
			_state = SEEN
		elif _state == CLEAR:
			_state = SEARCHING
	_emit("wanted:raised", {"kind": kind, "from": before, "to": _level, "how": how, "witness": witness})
	return _level - before


func _row(lv: int) -> Dictionary:
	var rows: Array = data.get("levels", [])
	return rows[lv - 1] if lv >= 1 and lv <= rows.size() else {}


func _dist(a: Dictionary, b: Dictionary) -> float:
	var pa := _flat(a)
	var pb := _flat(b)
	return Vector2(pa[0] - pb[0], pa[1] - pb[1]).length()


func _flat(p: Dictionary) -> Array:
	var x := float(p.get("x", 0.0))
	var z := float(p.get("z", 0.0))
	if frame != null and String(p.get("block", "")) != "":
		var w: Dictionary = frame.block_to_world(String(p.block), x, z)
		return [float(w.x), float(w.z)]
	return [x, z]


func _emit(type: String, d: Dictionary) -> void:
	var ev := {"type": type, "data": d, "t": _time}
	events.append(ev)
	if sink.is_valid():
		sink.call(type, d)


# ---- data check --------------------------------------------------------------------------------------------------

## Every bad row of a wanted.json, named.
static func validate(d: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var levels: Array = d.get("levels", []) if d.get("levels") is Array else []
	if levels.size() < 3 or levels.size() > 5:
		errs.append("levels: 3 to 5 rows, got %d" % levels.size())
	for i in levels.size():
		var r: Variant = levels[i]
		if not r is Dictionary or int((r as Dictionary).get("level", 0)) != i + 1:
			errs.append("levels[%d]: level must be %d" % [i, i + 1])
			continue
		for k: String in ["radiusM", "clearS"]:
			if not _pos(r.get(k)):
				errs.append("levels[%d].%s: a positive number" % [i, k])
		if not r.get("response") is Dictionary:
			errs.append("levels[%d].response: missing" % i)
		if i > 0 and _pos(r.get("radiusM")) and _pos(levels[i - 1].get("radiusM")) \
				and float(r.radiusM) < float(levels[i - 1].radiusM):
			errs.append("levels[%d].radiusM: smaller than the level below" % i)
	var ml: Variant = d.get("maxLevel")
	if not (ml is int or ml is float) or int(ml) < 1 or int(ml) > levels.size():
		errs.append("maxLevel: 1 to the number of level rows")
	var crimes: Variant = d.get("crimes")
	if not crimes is Dictionary or (crimes as Dictionary).is_empty():
		errs.append("crimes: missing")
	else:
		for k: String in crimes:
			var c: Variant = crimes[k]
			if not c is Dictionary or not ((c as Dictionary).has("add") or (c as Dictionary).has("atLeast")):
				errs.append("crimes.%s: needs add or atLeast" % k)
	for path: Array in [["witness", "callS"], ["witness", "rangeM"], ["busted", "holdS"], ["busted", "rangeM"],
			["outcome", "moneyShare"]]:
		var sec: Variant = d.get(path[0])
		if not sec is Dictionary or not _pos((sec as Dictionary).get(path[1])):
			errs.append("%s.%s: a positive number" % path)
	var share: Variant = (d.get("outcome", {}) as Dictionary).get("moneyShare") if d.get("outcome") is Dictionary else null
	if _pos(share) and float(share) > 1.0:
		errs.append("outcome.moneyShare: at most 1")
	for kind: String in ["stations", "hospitals"]:
		var rows: Variant = d.get(kind)
		if not rows is Array or (rows as Array).is_empty():
			errs.append("%s: at least one place" % kind)
			continue
		for i in (rows as Array).size():
			var r: Variant = rows[i]
			if not r is Dictionary or String((r as Dictionary).get("id", "")) == "" \
					or not (r.get("lat") is float and r.get("lon") is float):
				errs.append("%s[%d]: needs id, lat and lon" % [kind, i])
			elif (r as Dictionary).has("x") and not (_num(r.get("x")) and _num(r.get("z")) and _num(r.get("h"))):
				errs.append("%s[%d]: a snapped row needs x, z and h numbers (tools/police/wake_pins.mjs)" % [kind, i])
	return errs


static func _num(v: Variant) -> bool:
	return v is int or v is float


static func _pos(v: Variant) -> bool:
	return (v is int or v is float) and float(v) > 0.0
