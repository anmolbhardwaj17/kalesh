## The protection rules of the combat core (P2-1145, GAME.md "Respect rule" and "Civilians and violence"). Pure logic:
## no scene, node or autoload access; game/combat/combat_core.gd holds one and asks it before every attack and hit.
##
## - A child (kind "child") is never damageable: every hit does 0, never staggers, stuns or knocks down, a takedown is
##   refused, the lock never takes a child, and the only reaction is flee (the core sends combat:flee).
## - Hurting a civilian (kind "civilian") pays nothing of any kind: pays() is 0 for every key whatever the data says, and
##   validate_kinds() names a civilian or child row that carries pay. When the player hurts one, the core sends exactly
##   one crime event and one line cue per incident (a new incident after civilianRepeatS without a hit from that player
##   on that civilian); a hit that kills sends one more crime event, civilian_killed, and no second cue.
##   Crime event (crime:report, the format the wanted core reads, P2-1147): {kind, place {block, x, z}, seen_by_police,
##   witnesses (ids), by, victim}. Who saw it comes from the caller's witness Callable(by, victim, place) ->
##   {seen_by_police, witnesses}; unset, nobody saw it.
##   Line cue (cue:line): {id (the lead), cue "lead:wrong:civilian_hurt", tone "wrong"}: the lead's line that treats it
##   as wrong (the line rows are content work; the cue is the contract).
## - No attack starts while the attacker or the target stands inside a no-combat zone (game/data/no_combat_zones.json:
##   places of worship and memorials, outlines in block metres). zone_at(place) gives the zone id or "".
extends RefCounted

const ZONES_PATH := "res://data/no_combat_zones.json"
const CHILD := "child"
const CIVILIAN := "civilian"
const PAY_KEYS := ["money", "respect"]
const CUE_HURT := "lead:wrong:civilian_hurt"

## [{id, name, block, outline: PackedVector2Array, box: Rect2}]
var zones: Array[Dictionary] = []
var errors: Array[String] = []
## "<by>|<victim>" -> the tick of the player's last landed hit on that civilian.
var _last_hit := {}


func _init(zone_data: Dictionary = {}) -> void:
	var d := zone_data if not zone_data.is_empty() else load_zones()
	errors = validate_zones(d)
	for e in errors:
		push_warning("no_combat_zones.json: " + e)
	for z: Dictionary in d.get("zones", []):
		var pts := PackedVector2Array()
		for p: Variant in z.get("outline", []):
			if p is Array and (p as Array).size() == 2:
				pts.append(Vector2(float(p[0]), float(p[1])))
		if pts.size() < 3:
			continue
		var box := Rect2(pts[0], Vector2.ZERO)
		for p in pts:
			box = box.expand(p)
		zones.append({"id": String(z.get("id", "")), "name": String(z.get("name", "")),
			"block": String(z.get("block", "centre")), "outline": pts, "box": box})


static func load_zones(path: String = ZONES_PATH) -> Dictionary:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_warning("no-combat zones missing: " + path)
		return {}
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	return parsed if parsed is Dictionary else {}


# ---- zones -------------------------------------------------------------------------------------------------------

## The zone a place {block, x, z} (block metres) stands in, "" when none or no place is known.
func zone_at(place: Dictionary) -> String:
	if place.is_empty():
		return ""
	var b := String(place.get("block", "centre"))
	var p := Vector2(float(place.get("x", 0.0)), float(place.get("z", 0.0)))
	for z: Dictionary in zones:
		if z.block == b and (z.box as Rect2).grow(0.001).has_point(p) and Geometry2D.is_point_in_polygon(p, z.outline):
			return String(z.id)
	return ""


## Every rule the zones file breaks, named by its path; empty when it is sound.
static func validate_zones(d: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var list: Variant = d.get("zones")
	if not list is Array or (list as Array).is_empty():
		errs.append("zones: none")
		return errs
	var seen := {}
	for i in (list as Array).size():
		var z: Variant = list[i]
		var at := "zones[%d]" % i
		if not z is Dictionary:
			errs.append(at + ": not an object")
			continue
		var id := String((z as Dictionary).get("id", ""))
		if id == "":
			errs.append(at + ".id: missing")
		elif seen.has(id):
			errs.append(at + ".id: %s twice" % id)
		seen[id] = true
		if String((z as Dictionary).get("name", "")) == "":
			errs.append(at + ".name: missing")
		var outline: Variant = (z as Dictionary).get("outline")
		if not outline is Array or (outline as Array).size() < 3:
			errs.append(at + ".outline: under 3 points")
			continue
		var pts := PackedVector2Array()
		for p: Variant in outline:
			if not (p is Array and (p as Array).size() == 2 and (p[0] is float or p[0] is int) and (p[1] is float or p[1] is int)):
				errs.append(at + ".outline: a point is not [x, z]")
				break
			pts.append(Vector2(float(p[0]), float(p[1])))
		if pts.size() >= 3 and absf(_area(pts)) < 1.0:
			errs.append(at + ".outline: no area")
	for m: Variant in d.get("missing", []):
		if not (m is Dictionary and String((m as Dictionary).get("id", "")) != "" and String((m as Dictionary).get("why", "")) != ""):
			errs.append("missing: a row without id or why")
	return errs


static func _area(pts: PackedVector2Array) -> float:
	var s := 0.0
	for i in pts.size():
		var a := pts[i - 1]
		var b := pts[i]
		s += a.x * b.y - b.x * a.y
	return s * 0.5


# ---- kinds and pay -----------------------------------------------------------------------------------------------

static func is_child(kind: String) -> bool:
	return kind == CHILD


## What taking out a fighter of this kind pays its attacker ({money, respect}); 0 for every key on a civilian or child,
## whatever the data says.
static func pays(rules: Dictionary, kind: String) -> Dictionary:
	var out := {}
	var row: Dictionary = ((rules.get("kinds", {}) as Dictionary).get(kind, {}) as Dictionary).get("pays", {})
	for k: String in PAY_KEYS:
		out[k] = 0.0 if kind == CHILD or kind == CIVILIAN else maxf(0.0, float(row.get(k, 0.0)))
	return out


## The kinds rows the protection rules need: child and civilian exist, neither pays, pay is never negative.
static func validate_kinds(rules: Dictionary, errs: Array[String]) -> void:
	var kinds: Dictionary = rules.get("kinds", {})
	for k: String in [CHILD, CIVILIAN]:
		if not kinds.has(k):
			errs.append("kinds: needs " + k)
	for k: String in kinds:
		var row: Dictionary = (kinds[k] as Dictionary).get("pays", {})
		for key: String in row:
			if not key in PAY_KEYS:
				errs.append("kinds.%s.pays.%s: unknown" % [k, key])
			elif float(row[key]) < 0.0:
				errs.append("kinds.%s.pays.%s: under 0" % [k, key])
			elif (k == CHILD or k == CIVILIAN) and float(row[key]) != 0.0:
				errs.append("kinds.%s.pays.%s: a %s never pays" % [k, key, k])
	var rep: Variant = rules.get("civilianRepeatS")
	if not (rep is float or rep is int) or float(rep) < 0.0:
		errs.append("civilianRepeatS: missing")


# ---- crime and line ----------------------------------------------------------------------------------------------

## The events a player's landed hit on a civilian sends: [[type, data], ...]. repeat_ticks: civilianRepeatS in ticks.
func civilian_hit(by: String, victim: String, place: Dictionary, killed: bool, now: int, repeat_ticks: int,
		witness: Callable) -> Array:
	var key := by + "|" + victim
	var fresh := not _last_hit.has(key) or now - int(_last_hit[key]) > repeat_ticks
	_last_hit[key] = now
	var out: Array = []
	if fresh:
		out.append(["crime:report", _crime("civilian_killed" if killed else "civilian_hurt", by, victim, place, witness)])
		out.append(["cue:line", {"id": by, "cue": CUE_HURT, "tone": "wrong", "victim": victim}])
	elif killed:
		out.append(["crime:report", _crime("civilian_killed", by, victim, place, witness)])
	return out


func _crime(kind: String, by: String, victim: String, place: Dictionary, witness: Callable) -> Dictionary:
	var seen := {}
	if witness.is_valid():
		var w: Variant = witness.call(by, victim, place)
		seen = w if w is Dictionary else {}
	var ids: Array = []
	for id: Variant in seen.get("witnesses", []):
		ids.append(String(id))
	return {"kind": kind, "place": place.duplicate(), "seen_by_police": bool(seen.get("seen_by_police", false)),
		"witnesses": ids, "by": by, "victim": victim}
