## The data check of the combat rules (P2-1144, split out of game/combat/combat_core.gd by P2-1145 to keep the core under
## the 600 line limit): validate(rules) names every rule game/data/combat.json breaks by its path, validate_brain(rules)
## the rules of its "brain" section (P2-1146). Pure, static.
extends RefCounted

const Protect := preload("res://combat/combat_protect.gd")
const ZONES := ["head", "torso", "limbs"]
const ROLES := ["thug", "cop", "civilian"]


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
			if m.has("contact"):
				# P2-1160: the active window is laid round the contact tick, so it must leave a windup of a tick or more
				_whole(errs, m, "contact", int(m.get("active", 1)) / 2 + 1, at + ".contact")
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


## Every rule combat.json "brain" breaks (P2-1146, game/combat/fighter_brain.gd), named by its path.
static func validate_brain(rules: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var b: Dictionary = rules.get("brain", {})
	if b.is_empty():
		errs.append("brain: missing")
		return errs
	if int(b.get("tokens", 0)) < 1:
		errs.append("brain.tokens: under 1")
	for key: String in ["tokenRestS", "sightM", "hearM", "panicM", "spaceM", "breakShare", "surrenderChance"]:
		if not (b.get(key) is float or b.get(key) is int) or float(b.get(key)) < 0.0:
			errs.append("brain.%s: missing" % key)
	for key: String in ["breakShare", "surrenderChance"]:
		if float(b.get(key, 0.0)) > 1.0:
			errs.append("brain.%s: above 1" % key)
	var me: Dictionary = b.get("melee", {})
	var p: Dictionary = b.get("pistol", {})
	var c: Dictionary = b.get("civilian", {})
	var pairs_ok := true
	for pair: Array in [["brain.reactS", b.get("reactS")], ["brain.melee.presses", me.get("presses")],
			["brain.pistol.keepM", p.get("keepM")], ["brain.pistol.comfortM", p.get("comfortM")],
			["brain.pistol.burst", p.get("burst")], ["brain.civilian.fleeS", c.get("fleeS")],
			["brain.civilian.cowerS", c.get("cowerS")]]:
		var v: Variant = pair[1]
		if not (v is Array and (v as Array).size() == 2 and float(v[0]) >= 0.0 and float(v[0]) <= float(v[1])):
			errs.append(String(pair[0]) + ": not a [lo, hi] pair")
			pairs_ok = false
	if pairs_ok:
		var keep: Array = p.keepM
		var comfort: Array = p.comfortM
		if float(comfort[0]) < float(keep[0]) or float(comfort[1]) > float(keep[1]):
			errs.append("brain.pistol.comfortM: outside keepM")
		if float(keep[1]) > float((rules.get("pistol", {}) as Dictionary).get("rangeM", 0.0)):
			errs.append("brain.pistol.keepM: beyond pistol.rangeM")
		if float(me.get("reachM", 0.0)) < float(me.get("attackRangeM", 0.0)):
			errs.append("brain.melee.reachM: under attackRangeM")
	var h: Dictionary = p.get("hit", {})
	for key: String in ["near", "far"]:
		var v := float(h.get(key, -1.0))
		if v < 0.0 or v > 1.0:
			errs.append("brain.pistol.hit.%s: 0 to 1" % key)
	var kinds: Dictionary = b.get("kinds", {})
	for k: String in ["melee_thug", "pistol_thug", "foot_cop", "police_driver", "civilian"]:
		if not kinds.has(k):
			errs.append("brain.kinds: needs " + k)
	for k: String in kinds:
		var row: Dictionary = kinds[k]
		if not (rules.get("kinds", {}) as Dictionary).has(String(row.get("core", ""))):
			errs.append("brain.kinds.%s.core: not a combat kind" % k)
		if not String(row.get("role", "")) in ROLES:
			errs.append("brain.kinds.%s.role: not one of %s" % [k, ROLES])
		if row.has("melee") and not (rules.get("melee", {}) as Dictionary).has(String(row.melee)):
			errs.append("brain.kinds.%s.melee: not a melee weapon" % k)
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
