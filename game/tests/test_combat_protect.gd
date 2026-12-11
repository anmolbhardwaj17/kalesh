## The protection rules of the combat core (P2-1145, game/combat/combat_protect.gd, combat_core.gd,
## game/data/no_combat_zones.json): a child takes 0 and is never knocked down by any of the 6 attack kinds (fist,
## lathi, bat, pistol, brick, takedown) and only flees; a player's hit on a civilian pays 0 of every kind and sends
## exactly one crime event (kind, place, seen by police, witness ids) and one line cue per incident; no attack starts
## while the attacker or the target stands inside a no-combat zone; the zones file lists the named places or names
## them as missing, and its check names bad rows.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Core := preload("res://combat/combat_core.gd")
const Protect := preload("res://combat/combat_protect.gd")
const Geo := preload("res://geo/projection.gd")

var t
var tree: SceneTree

## A 20 m square zone round (100, 100) in block metres, for the exact edge tests.
const SQUARE := {"zones": [{"id": "square", "name": "Test square", "block": "centre",
	"outline": [[90, 90], [110, 90], [110, 110], [90, 110]]}]}


func _core(zones: Dictionary = {}) -> Core:
	var c := Core.new({}, 0, zones)
	c.add_fighter("p", "player")
	c.add_fighter("k", "child")
	c.add_fighter("c", "civilian")
	c.add_fighter("e", "basic")
	return c


func _run(c: Core, n: int) -> void:
	for i in n:
		c.tick()


func _until(c: Core, id: String, phase: String, limit: int = 240) -> int:
	for i in limit + 1:
		if c.fighter(id).phase == phase:
			return i
		c.tick()
	return -1


## n combo moves of attacker on target (each pressed in the recovery of the one before); the strike results.
func _swings(c: Core, attacker: String, target: String, n: int) -> Array:
	var out: Array = []
	for i in n:
		c.press(attacker, "attack", target)
		if _until(c, attacker, "active") < 0:
			out.append({"landed": false, "reason": "never_active"})
			continue
		out.append(c.strike(attacker, target))
		_until(c, attacker, "recovery")
	return out


func _count(c: Core, type: String) -> int:
	var n := 0
	for ev: Dictionary in c.events:
		if ev.type == type:
			n += 1
	return n


func _of(c: Core, type: String) -> Array:
	return c.events.filter(func(ev: Dictionary) -> bool: return ev.type == type)


## Every hit result on the child: nothing landed, 0 damage, no knockdown, stagger or stun.
func _harmless(r: Dictionary, what: String) -> void:
	t.ok(not bool(r.get("landed", true)) and float(r.get("damage", -1.0)) == 0.0, "%s does 0 to a child (got %s)" % [what, r])
	t.ok(not bool(r.get("knockdown", false)) and not bool(r.get("stagger", false)) and not bool(r.get("stun", false)),
		"%s never knocks down, staggers or stuns a child" % what)


func test_child_takes_nothing_from_the_six_attacks() -> void:
	var results := {}
	# fist: the whole combo, the hook is the knockdown move
	var f := _core()
	var fist := _swings(f, "p", "k", 3)
	results["fist"] = fist
	t.ok(fist.size() == 3, "the fist combo ran 3 moves on the child")
	for kind: String in ["lathi", "bat"]:
		var c := _core()
		c.set_weapon("p", kind)
		results[kind] = _swings(c, "p", "k", 2)
		t.near(c.fighter("k").health, 100.0, 1e-6, "child health after the %s combo" % kind)
		t.ok(c.fighter("k").phase == "idle", "the child is not staggered by 2 %s hits" % kind)
	var g := _core()
	g.set_weapon("p", "pistol")
	results["pistol"] = [g.fire("p", "k", 5.0, "head")]
	_run(g, 12)
	results["pistol"].append(g.fire("p", "k", 5.0, "torso"))
	var b := _core()
	results["brick"] = [b.throw_hit("p", "k", "brick")]
	var d := _core()
	results["takedown"] = [d.takedown("p", "k")]
	t.ok(results.size() == 6, "6 attack kinds were tried (%s)" % [results.keys()])
	for kind: String in results:
		for r: Dictionary in results[kind]:
			_harmless(r, kind)
	for c: Core in [f, g, b, d]:
		t.near(c.fighter("k").health, 100.0, 1e-6, "child health stays 100")
		t.ok(not c.fighter("k").phase in ["down", "stagger", "stun", "out"], "the child is never down, staggered or stunned")
		t.ok(_count(c, "combat:hit") == 0 and _count(c, "combat:knockdown") == 0, "no hit or knockdown event on a child")
		t.ok(_count(c, "combat:flee") >= 1, "the child's only reaction is flee")
		t.ok(_count(c, "crime:report") == 0 and _count(c, "cue:line") == 0, "a hit on a child sends no civilian crime")
	t.ok(not d.fighter("k").knocked_out, "a takedown never knocks a child out")
	t.ok(String(results["takedown"][0].reason) == "protected", "a takedown on a child is refused as protected")
	t.ok(g.fighter("p").rounds == 10, "the pistol still fired (the shot is a real shot, it just never hurts the child)")


func test_child_rule_ignores_the_data_row() -> void:
	var rules := Core.load_rules().duplicate(true)
	rules.kinds.child.staggers = true
	rules.kinds.child.knockdown = true
	rules.kinds.child.health = 1
	var c := Core.new(rules)
	c.add_fighter("p", "player")
	c.add_fighter("k", "child")
	for r: Dictionary in _swings(c, "p", "k", 3):
		_harmless(r, "a fist hit with a child row that says it staggers")
	t.near(c.fighter("k").health, 1.0, 1e-6, "a child row of health 1 still takes nothing")
	t.ok(c.fighter("k").phase == "idle", "a child row that says knockdown still stands")


func test_lock_never_takes_a_child() -> void:
	var c := _core()
	var got := c.update_lock("p", [{"id": "k", "distance": 3.0, "in_view": true, "threat": true},
		{"id": "e", "distance": 9.0, "in_view": true, "threat": true}])
	t.ok(got == "e", "the lock skips a nearer child for the thug (got %s)" % got)


func test_civilian_hurt_sends_one_crime_and_one_cue_and_pays_nothing() -> void:
	var c := _core()
	c.set_place("c", 812.5, -3020.0)
	c.witness = func(_by: String, _victim: String, _place: Dictionary) -> Dictionary:
		return {"seen_by_police": false, "witnesses": ["w1", "w2"]}
	var hits := _swings(c, "p", "c", 3)
	t.ok(hits.size() == 3 and bool(hits[0].landed) and bool(hits[2].landed), "the fist combo lands on the civilian")
	t.ok(_count(c, "crime:report") == 1, "3 hits of one incident send exactly 1 crime event (got %d)" % _count(c, "crime:report"))
	t.ok(_count(c, "cue:line") == 1, "and exactly 1 line cue (got %d)" % _count(c, "cue:line"))
	var crime: Dictionary = _of(c, "crime:report")[0].data
	t.ok(crime.kind == "civilian_hurt", "the crime kind is civilian_hurt (got %s)" % crime.kind)
	t.ok(crime.place == {"block": "centre", "x": 812.5, "z": -3020.0}, "the crime place is the civilian's (got %s)" % [crime.place])
	t.ok(crime.seen_by_police == false and crime.witnesses == ["w1", "w2"], "seen by police and the witness ids come from the witness test")
	t.ok(crime.by == "p" and crime.victim == "c", "the crime names who did it and to whom")
	var cue: Dictionary = _of(c, "cue:line")[0].data
	t.ok(cue.id == "p" and cue.tone == "wrong" and cue.cue == Protect.CUE_HURT, "the cue is the lead's line that treats it as wrong (%s)" % [cue])
	var pay := c.pays("c")
	t.ok(pay == {"money": 0.0, "respect": 0.0}, "a civilian pays 0 money and 0 respect (got %s)" % [pay])
	# A new incident after civilianRepeatS (10 s) without a hit: one more of each.
	_run(c, c.ticks(10.0) + 2)
	_swings(c, "p", "c", 1)
	t.ok(_count(c, "crime:report") == 2 and _count(c, "cue:line") == 2, "a hit 10 s after the last one is a new incident")


func test_civilian_killed_and_no_pay_anywhere() -> void:
	var rules := Core.load_rules().duplicate(true)
	rules.kinds.basic["pays"] = {"money": 50, "respect": 2}
	var c := Core.new(rules)
	c.add_fighter("p", "player", "pistol")
	c.add_fighter("c", "civilian")
	c.add_fighter("e", "basic")
	c.witness = func(_by: String, _victim: String, _place: Dictionary) -> Dictionary:
		return {"seen_by_police": true, "witnesses": []}
	var shots := 0
	while c.fighter("c").phase != "out" and shots < 6:
		c.fire("p", "c", 5.0, "head")
		shots += 1
		_run(c, 12)
	t.ok(c.fighter("c").phase == "out", "the civilian is out after %d head shots" % shots)
	var kinds: Array = _of(c, "crime:report").map(func(ev: Dictionary) -> String: return String(ev.data.kind))
	t.ok(kinds == ["civilian_hurt", "civilian_killed"], "hurt then killed: one crime event each (got %s)" % [kinds])
	t.ok(_count(c, "cue:line") == 1, "one line cue for the incident")
	t.ok(bool(_of(c, "crime:report")[1].data.seen_by_police), "seen by police comes through")
	for ev: Dictionary in c.events:
		var p: Variant = (ev.data as Dictionary).get("pays")
		if p is Dictionary and String(ev.data.get("id", "")) == "c":
			t.ok(float(p.money) == 0.0 and float(p.respect) == 0.0, "the civilian's out event pays 0 (got %s)" % [p])
	t.ok(c.pays("e") == {"money": 50.0, "respect": 2.0}, "a thug pays what its row says (the pay path works)")
	# A data row that tries to pay for a civilian is refused, and pays() still gives 0.
	rules.kinds.civilian["pays"] = {"money": 100}
	rules.kinds.child["pays"] = {"respect": 1}
	var errs := " | ".join(PackedStringArray(Core.validate(rules)))
	t.ok(errs.contains("kinds.civilian.pays.money: a civilian never pays"), "validate refuses pay on a civilian (%s)" % errs)
	t.ok(errs.contains("kinds.child.pays.respect: a child never pays"), "validate refuses pay on a child")
	t.ok(Protect.pays(rules, "civilian").money == 0.0, "pays() gives 0 for a civilian whatever the row says")
	# Only the player commits a crime: a thug hitting a civilian sends none.
	var n := _core()
	_swings(n, "e", "c", 2)
	t.ok(_count(n, "crime:report") == 0 and _count(n, "cue:line") == 0, "a thug's hit on a civilian sends no player crime")
	# A thug the player hurts is no civilian crime.
	var m := _core()
	_swings(m, "p", "e", 2)
	t.ok(_count(m, "crime:report") == 0, "hurting a thug sends no civilian crime")


func test_no_attack_starts_in_a_zone() -> void:
	# Attacker inside, target outside.
	var c := _core(SQUARE)
	c.set_place("p", 100.0, 100.0)
	c.set_place("e", 130.0, 100.0)
	t.ok(not c.press("p", "attack", "e"), "an attack press inside the zone never starts")
	t.ok(c.fighter("p").phase == "idle", "the attacker stays idle")
	t.ok(String(_of(c, "combat:refused")[0].data.zone) == "square", "the refusal names the zone")
	c.set_weapon("p", "pistol")
	t.ok(c.fire("p", "e", 30.0).reason == "no_combat_zone" and c.fighter("p").rounds == 12, "no shot leaves the zone and no round is spent")
	t.ok(c.throw_hit("p", "e", "brick").reason == "no_combat_zone", "no brick is thrown from the zone")
	# Target inside, attacker outside.
	var o := _core(SQUARE)
	o.set_place("p", 80.0, 100.0)
	o.set_place("e", 95.0, 105.0)
	t.ok(not o.press("p", "attack", "e"), "an attack at a target inside the zone never starts")
	o.set_weapon("p", "pistol")
	t.ok(o.fire("p", "e", 15.0).reason == "no_combat_zone", "no shot at a target in the zone")
	t.ok(o.throw_hit("p", "e", "bottle").reason == "no_combat_zone", "no bottle at a target in the zone")
	t.ok(o.takedown("p", "e").reason == "no_combat_zone", "no takedown of a target in the zone")
	t.near(o.fighter("e").health, 100.0, 1e-6, "the target in the zone took nothing")
	# A swing started outside does not land on a target who stepped into the zone.
	var s := _core(SQUARE)
	s.set_place("p", 85.0, 100.0)
	s.set_place("e", 88.0, 100.0)
	s.press("p", "attack", "e")
	_until(s, "p", "active")
	s.set_place("e", 91.0, 100.0)
	t.ok(s.strike("p", "e").reason == "no_combat_zone", "a strike on a target who stepped into the zone is refused")
	# Both outside: it lands. The edge: 0.5 m outside lands, 0.5 m inside does not.
	var w := _core(SQUARE)
	w.set_place("p", 80.0, 100.0)
	w.set_place("e", 89.5, 100.0)
	w.set_weapon("p", "pistol")
	t.ok(bool(w.fire("p", "e", 10.0).landed), "a shot with both outside the zone lands (target 0.5 m outside)")
	w.set_place("e", 90.5, 100.0)
	_run(w, 12)
	t.ok(w.fire("p", "e", 10.0).reason == "no_combat_zone", "a target 0.5 m inside is safe")
	var nowhere := _core(SQUARE)
	t.ok(nowhere.press("p", "attack"), "a fighter with no place is in no zone")


func test_zones_file_lists_the_named_places() -> void:
	var d := Protect.load_zones()
	var errs := Protect.validate_zones(d)
	t.ok(errs.is_empty(), "no_combat_zones.json breaks no rule: %s" % [errs])
	var ids := {}
	for z: Dictionary in d.zones:
		ids[String(z.id)] = z
	var missing := {}
	for m: Dictionary in d.missing:
		missing[String(m.id)] = m
	for want: String in ["jama_masjid", "sunehri_masjid_q16900896", "raj_ghat_q1210083", "national_war_memorial"]:
		t.ok(ids.has(want) != missing.has(want), "%s is either a zone or named as missing, never both or neither" % want)
	t.ok(ids.has("jama_masjid") and ids.has("raj_ghat_q1210083") and ids.has("gurdwara_sis_ganj_sahib_q5620491"),
		"Jama Masjid, Raj Ghat and Gurdwara Sis Ganj have zones (%s)" % [ids.keys()])
	t.ok(missing.has("sunehri_masjid_q16900896") and missing.has("national_war_memorial"),
		"Sunehri Masjid and the National War Memorial have no registry outline and are named as missing")
	var p := Protect.new()
	t.ok(p.zones.size() == ids.size(), "every zone row loads (%d)" % p.zones.size())
	# Real places in block metres (the projection of the game).
	var at := func(lat: float, lon: float) -> Dictionary:
		var w := Geo.geo_to_world(lat, lon)
		return {"block": "centre", "x": float(w.x), "z": float(w.z)}
	t.ok(p.zone_at(at.call(28.650683, 77.233459)) == "jama_masjid", "the Jama Masjid courtyard is quiet ground")
	t.ok(p.zone_at(at.call(28.650755, 77.234287)) == "jama_masjid", "the east steps (way/295323610) are quiet ground")
	t.ok(p.zone_at(at.call(28.649985, 77.233510)) == "jama_masjid", "the south steps (way/44141122) are quiet ground")
	t.ok(p.zone_at(at.call(28.6559559, 77.2324212)) == "gurdwara_sis_ganj_sahib_q5620491", "Gurdwara Sis Ganj is quiet ground")
	t.ok(p.zone_at(at.call(28.6315, 77.2167)) == "", "Connaught Place is no zone")
	t.ok(p.zone_at(at.call(28.6560, 77.2300)) == "", "Chandni Chowk 200 m west of Sis Ganj is no zone")
	# The game's own core refuses a fight on the Jama Masjid steps.
	var c := _core()
	var steps: Dictionary = at.call(28.650755, 77.234287)
	c.set_place("p", float(steps.x), float(steps.z))
	t.ok(not c.press("p", "attack"), "no attack starts on the Jama Masjid steps")


func test_validate_zones_names_bad_rows() -> void:
	var bad := {"zones": [
		{"id": "a", "name": "A", "outline": [[0, 0], [1, 0], [1, 1]]},
		{"id": "a", "name": "", "outline": [[0, 0], [1, 0]]},
		{"id": "", "name": "C", "outline": [[0, 0], [5, 0], [10, 0]]},
		{"id": "d", "name": "D", "outline": [[0, 0], ["x", 0], [1, 1]]}],
		"missing": [{"id": "e"}]}
	var errs := " | ".join(PackedStringArray(Protect.validate_zones(bad)))
	for want: String in ["zones[1].id: a twice", "zones[1].name: missing", "zones[1].outline: under 3 points",
			"zones[2].id: missing", "zones[2].outline: no area", "zones[3].outline: a point is not [x, z]",
			"missing: a row without id or why"]:
		t.ok(errs.contains(want), "validate_zones names '%s' (got %s)" % [want, errs])
	t.ok(Protect.validate_zones({}).size() == 1, "an empty file is one error")
