## The data check of the combat rules (P2-1144, split out of game/combat/combat_core.gd by P2-1145 to keep the core under
## the 600 line limit): validate(rules) names every rule game/data/combat.json breaks by its path. Pure, static.
extends RefCounted

const Protect := preload("res://combat/combat_protect.gd")
const ZONES := ["head", "torso", "limbs"]


## Every rule the data breaks, named by its path; empty when the rules are sound.
static func validate(rules: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	if rules.is_empty():
		errs.append("no rules")
		return errs
	_whole(errs, rules, "tickHz", 1, "tickHz")
	_num(errs, rules, "bufferS", 0.0, "bufferS")
	_num(errs, rules, "knockdownS", 0.0, "knockdownS")
	var kinds: Dictionary = rules.get("kinds", {})
	if not kinds.has("player") or not kinds.has("basic"):
		errs.append("kinds: needs player and basic")
	Protect.validate_kinds(rules, errs)
	for k: String in kinds:
		_num(errs, kinds[k], "health", 1.0, "kinds.%s.health" % k)
		var regen: Dictionary = (kinds[k] as Dictionary).get("regen", {})
		if not regen.is_empty():
			for key: String in ["delayS", "to", "perS"]:
				_num(errs, regen, key, 0.0, "kinds.%s.regen.%s" % [k, key])
			if float(regen.get("to", 0)) > float((kinds[k] as Dictionary).get("health", 0)):
				errs.append("kinds.%s.regen.to: above health" % k)
	var share := float((rules.get("block", {}) as Dictionary).get("meleeTakenShare", -1))
	if share < 0.0 or share > 1.0:
		errs.append("block.meleeTakenShare: 0 to 1")
	_whole(errs, rules.get("dodge", {}), "iframeTicks", 1, "dodge.iframeTicks")
	_whole(errs, rules.get("dodge", {}), "recoveryTicks", 0, "dodge.recoveryTicks")
	var st: Dictionary = rules.get("stagger", {})
	_whole(errs, st, "hits", 2, "stagger.hits")
	_num(errs, st, "windowS", 0.01, "stagger.windowS")
	_num(errs, st, "staggerS", 0.01, "stagger.staggerS")
	var melee: Dictionary = rules.get("melee", {})
	if not melee.has("fists"):
		errs.append("melee: needs fists")
	for w: String in melee:
		var combo: Array = (melee[w] as Dictionary).get("combo", [])
		if combo.is_empty():
			errs.append("melee.%s.combo: empty" % w)
		for i in combo.size():
			var m: Dictionary = combo[i]
			var at := "melee.%s.combo[%d]" % [w, i]
			if String(m.get("id", "")) == "":
				errs.append(at + ".id: missing")
			_num(errs, m, "damage", 0.0, at + ".damage")
			for key: String in ["windup", "active", "recovery"]:
				_whole(errs, m, key, 1, "%s.%s" % [at, key])
	var p: Dictionary = rules.get("pistol", {})
	_whole(errs, p, "rounds", 1, "pistol.rounds")
	_num(errs, p, "damage", 0.0, "pistol.damage")
	_num(errs, p, "rangeM", 0.1, "pistol.rangeM")
	_whole(errs, p, "shotTicks", 0, "pistol.shotTicks")
	_whole(errs, p, "reloadTicks", 1, "pistol.reloadTicks")
	var zones: Dictionary = p.get("zones", {})
	for z: String in ZONES:
		_num(errs, zones, z, 0.0, "pistol.zones." + z)
	var lk: Dictionary = p.get("lock", {})
	_num(errs, lk, "rangeM", 0.1, "pistol.lock.rangeM")
	_num(errs, lk, "holdS", 0.0, "pistol.lock.holdS")
	if float(lk.get("rangeM", 0)) > float(p.get("rangeM", 0)):
		errs.append("pistol.lock.rangeM: beyond pistol.rangeM")
	var thrown: Dictionary = rules.get("thrown", {})
	for item: String in thrown:
		_num(errs, thrown[item], "damage", 0.0, "thrown.%s.damage" % item)
		_num(errs, thrown[item], "stunS", 0.0, "thrown.%s.stunS" % item)
	return errs


static func _num(errs: Array[String], d: Variant, key: String, lo: float, at: String) -> void:
	var v: Variant = (d as Dictionary).get(key) if d is Dictionary else null
	if not (v is float or v is int):
		errs.append(at + ": missing")
	elif float(v) < lo:
		errs.append("%s: under %s" % [at, lo])


static func _whole(errs: Array[String], d: Variant, key: String, lo: int, at: String) -> void:
	var v: Variant = (d as Dictionary).get(key) if d is Dictionary else null
	if not (v is float or v is int):
		errs.append(at + ": missing")
	elif not is_equal_approx(float(v), roundf(float(v))):
		errs.append(at + ": not a whole number of ticks")
	elif int(v) < lo:
		errs.append("%s: under %d" % [at, lo])
