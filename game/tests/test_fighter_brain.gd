## The fighter brain (P2-1146, game/combat/fighter_brain.gd, combat.json "brain"): the attack token pool (4 melee thugs,
## never more than 2 attacking in a seeded 60 s fight, every thug gets a turn, the same seed gives the same events), the
## pistol thug's keep band (8 to 20 m while free) and its line check (0 shots while a civilian is in the way), the foot
## cop and the police driver (lathi and arrest at wanted 1 and 2, the pistol at 3 or once shot at), civilians that never
## attack in 100 seeded runs, and the data check. Each test steps a small open ground: the core, then the brain, then
## every body moves by its steer (the caller's part in play).
extends RefCounted

const Check := preload("res://tests/check.gd")
const Core := preload("res://combat/combat_core.gd")
const Brain := preload("res://combat/fighter_brain.gd")
const Aim := preload("res://combat/fighter_aim.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


## Rules with a tough player and tough thugs, so a fight runs its whole length.
func _rules(player_health: float = 3000.0, basic_health: float = 300.0) -> Dictionary:
	var r := Core.load_rules().duplicate(true)
	r.kinds.player.health = player_health
	r.kinds.basic.health = basic_health
	return r


func _world(seed_value: int, rules: Dictionary) -> Brain:
	var c := Core.new(rules, seed_value)
	c.add_fighter("player", "player")
	var b := Brain.new(c, seed_value)
	b.place("player", 0.0, 0.0)
	return b


## One sim tick: the core, the brain, then every brain body moves by its steer.
func _step(b: Brain) -> void:
	b.core.tick()
	b.tick()
	for id: String in b.minds:
		if b.pos.has(id):
			b.pos[id] = (b.pos[id] as Vector2) + b.steer(id) * DT


## The player's part: walk to the nearest standing body of ids, swing at it in reach (rolls from rng).
func _player_fights(b: Brain, ids: Array, rng: RandomNumberGenerator, speed: float = 1.6) -> void:
	var best := ""
	var best_d := INF
	for id: String in ids:
		var f := b.core.fighter(id)
		if f.phase == "out" or not b.pos.has(id):
			continue
		var d := (b.pos[id] as Vector2).distance_to(b.pos["player"])
		if d < best_d:
			best_d = d
			best = id
	if best == "":
		return
	var p := b.core.fighter("player")
	if best_d > 1.4:
		var to := ((b.pos[best] as Vector2) - (b.pos["player"] as Vector2)).normalized()
		b.pos["player"] = (b.pos["player"] as Vector2) + to * speed * DT
	elif p.phase == "idle" and rng.randf() < 0.06:
		b.core.press("player", "attack", best)
	elif p.phase == "idle" and rng.randf() < 0.004:
		b.core.press("player", "dodge")
	if p.phase == "active" and best_d <= 1.6:
		b.core.strike("player", best)


func _shots_by(b: Brain, id: String) -> int:
	var n := 0
	for ev: Dictionary in b.core.events:
		if ev.type == "combat:shot" and String(ev.data.id) == id:
			n += 1
	return n


## A 60 s fight of the player against 4 melee thugs: {max, attackers_seen, events (text), steps}.
func _thug_fight(seed_value: int) -> Dictionary:
	var b := _world(seed_value, _rules())
	var ids := ["t1", "t2", "t3", "t4"]
	var at := [Vector2(6, 6), Vector2(-6, 6), Vector2(6, -6), Vector2(-6, -6)]
	for i in ids.size():
		b.add(ids[i], "melee_thug", "player")
		b.place(ids[i], at[i].x, at[i].y)
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value * 7919 + 1
	var most := 0
	var over := 0
	var took := {}
	for i in 60 * 60:
		_player_fights(b, ids, rng)
		_step(b)
		var n := 0
		for id: String in ids:
			if b.mind(id).state == "attack":
				n += 1
				took[id] = true
		most = maxi(most, n)
		if n > 2 or b.attackers("player").size() > 2:
			over += 1
	var log := []
	for ev: Dictionary in b.core.events:
		log.append(ev)
	for ev: Dictionary in b.events:
		log.append(ev)
	return {"max": most, "over": over, "took": took.keys(), "events": JSON.stringify(log), "count": log.size(),
		"hits": b.core.events.filter(func(e: Dictionary) -> bool: return e.type == "combat:hit" and String(e.data.id) == "player").size()}


func test_token_pool_caps_attackers_at_two() -> void:
	for seed_value: int in [11, 42, 2026]:
		var r := _thug_fight(seed_value)
		t.ok(int(r.over) == 0, "seed %d: no tick with more than 2 thugs attacking (ticks over: %d)" % [seed_value, r.over])
		t.ok(int(r.max) == 2, "seed %d: the pool is used, 2 attack at once at some tick (max %d)" % [seed_value, r.max])
		t.ok((r.took as Array).size() == 4, "seed %d: every thug gets a turn (got %s)" % [seed_value, r.took])
		t.ok(int(r.hits) > 0, "seed %d: the thugs land hits on the player (%d)" % [seed_value, r.hits])


func test_same_seed_same_events() -> void:
	var a := _thug_fight(77)
	var b := _thug_fight(77)
	var c := _thug_fight(78)
	t.ok(int(a.count) > 100, "the fight logs events (%d)" % a.count)
	t.ok(String(a.events) == String(b.events), "seed 77 twice gives the same event list (%d and %d events)" % [a.count, b.count])
	t.ok(String(a.events) != String(c.events), "seed 78 gives another fight")


## The pistol thug from 30 m; the player stands 3 s, then walks and jogs at it. line: the caller's line check.
func _pistol_run(line: Callable, seconds: float = 30.0) -> Dictionary:
	var b := _world(5, _rules())
	b.add("g", "pistol_thug", "player")
	b.place("g", 0.0, -30.0)
	b.line_check = line
	var inside := false
	var lo := INF
	var hi := 0.0
	var free_ticks := 0
	for i in int(seconds * 60.0):
		if i > 180:
			var speed := 1.6 if i < 900 else 3.0
			var to := ((b.pos["g"] as Vector2) - (b.pos["player"] as Vector2)).normalized()
			b.pos["player"] = (b.pos["player"] as Vector2) + to * speed * DT
		_step(b)
		var d := (b.pos["g"] as Vector2).distance_to(b.pos["player"])
		var free := not b.mind("g").state in ["staggered", "down"]
		if d <= 20.0:
			inside = true
		if inside and free:
			free_ticks += 1
			lo = minf(lo, d)
			hi = maxf(hi, d)
	return {"brain": b, "lo": lo, "hi": hi, "free": free_ticks, "shots": _shots_by(b, "g")}


func test_pistol_thug_keeps_8_to_20_m() -> void:
	var r := _pistol_run(Callable())
	t.ok(int(r.free) > 1200, "the thug is free in the band for most of the run (%d ticks)" % r.free)
	t.ok(float(r.lo) >= 8.0 and float(r.hi) <= 20.0, "free, it stays 8 to 20 m away (%.2f to %.2f m)" % [r.lo, r.hi])
	t.ok(int(r.shots) > 0, "with a clear line it fires (%d shots)" % r.shots)


func test_pistol_thug_holds_fire_with_a_civilian_in_line() -> void:
	var blocked := _pistol_run(func(_a: String, _b: String) -> bool: return true)
	t.ok(int(blocked.shots) == 0, "a civilian always in the line: 0 shots in 30 s (got %d)" % blocked.shots)
	var b: Brain = blocked.brain
	var asked := 0
	for ev: Dictionary in b.events:
		if ev.type == "brain:token" and bool(ev.data.take):
			asked += 1
	t.ok(asked > 0, "it still takes its turns and hands them back (%d)" % asked)
	var clear_after := {"tick": 900}
	# A line that clears at tick 900: every shot after it.
	var w := _world(9, _rules())
	w.add("g", "pistol_thug", "player")
	w.place("g", 0.0, -14.0)
	var wc := w.core
	w.line_check = func(_a: String, _b: String) -> bool: return wc.tick_now < int(clear_after.tick)
	for i in 1800:
		_step(w)
	var first := -1
	for ev: Dictionary in w.core.events:
		if ev.type == "combat:shot" and String(ev.data.id) == "g":
			first = int(ev.data.tick)
			break
	t.ok(first >= 900, "no shot before the line clears at tick 900 (first at %d)" % first)


func test_hit_chance_falls_with_distance() -> void:
	var b := _world(1, _rules())
	t.near(b.hit_chance(8.0), 0.6, 1e-6, "hit chance at 8 m")
	t.near(b.hit_chance(20.0), 0.2, 1e-6, "hit chance at 20 m")
	t.ok(b.hit_chance(5.0) == b.hit_chance(8.0) and b.hit_chance(30.0) == b.hit_chance(20.0), "clamped outside 8 to 20 m")
	t.ok(b.hit_chance(10.0) > b.hit_chance(14.0) and b.hit_chance(14.0) > b.hit_chance(18.0), "falls with distance")
	var zones := {"head": 0, "torso": 0, "limbs": 0}
	var rng := RandomNumberGenerator.new()
	rng.seed = 4
	for i in 1000:
		zones[Aim.roll_zone(b.data, rng)] += 1
	t.ok(int(zones.torso) > int(zones.limbs) and int(zones.limbs) > int(zones.head) and int(zones.head) > 0,
		"a hit lands mostly on the torso, then limbs, then head (%s)" % [zones])


## A cop of kind at wanted level; the player stands still for calm_s, then fights back (fists) or fires once.
func _cop_run(kind: String, level: int, calm_s: float, fire_at: int = -1) -> Dictionary:
	var b := _world(3, _rules())
	b.add("c", kind)
	b.place("c", 8.0, 0.0)
	b.set_wanted(level)
	var rng := RandomNumberGenerator.new()
	rng.seed = 99
	var arrested := false
	var lathi_moves := 0
	var weapons := {}
	var shot_before := -1
	for i in 30 * 60:
		if i == fire_at:
			b.core.fire("player", "", 8.0)
			shot_before = _shots_by(b, "c")
		elif i > int(calm_s * 60.0) and fire_at < 0:
			_player_fights(b, ["c"], rng)
		_step(b)
		weapons[b.core.fighter("c").weapon] = true
		arrested = arrested or b.mind("c").arresting
	for ev: Dictionary in b.core.events:
		if ev.type == "combat:move" and String(ev.data.id) == "c" and String(ev.data.weapon) == "lathi":
			lathi_moves += 1
	return {"brain": b, "arrested": arrested, "lathi": lathi_moves, "shots": _shots_by(b, "c"), "weapons": weapons.keys(),
		"shots_before_fire": shot_before}


func test_cop_lathi_and_arrest_at_wanted_1_and_2() -> void:
	for kind: String in ["foot_cop", "police_driver"]:
		for level: int in [1, 2]:
			var r := _cop_run(kind, level, 6.0)
			var at := "%s at wanted %d" % [kind, level]
			t.ok(bool(r.arrested), at + ": arrests the player who stands still")
			t.ok(int(r.lathi) > 0, at + ": swings the lathi once the player fights back (%d moves)" % r.lathi)
			t.ok(int(r.shots) == 0 and not "pistol" in (r.weapons as Array), at + ": never draws the pistol (%d shots, %s)" % [r.shots, r.weapons])
	var calm := _cop_run("foot_cop", 0, 30.0)
	t.ok((calm.brain as Brain).mind("c").state == "idle" and int(calm.lathi) == 0, "at wanted 0 the cop stays idle")


func test_cop_pistol_at_wanted_3_or_when_shot_at() -> void:
	for kind: String in ["foot_cop", "police_driver"]:
		var r := _cop_run(kind, 3, 0.0)
		t.ok((r.weapons as Array) == ["pistol"] and int(r.shots) > 0, "%s at wanted 3: the pistol only (%s, %d shots)" % [kind, r.weapons, r.shots])
		t.ok(int(r.lathi) == 0 and not bool(r.arrested), "%s at wanted 3: no lathi, no arrest" % kind)
		var s := _cop_run(kind, 1, 30.0, 240)
		t.ok(int(s.shots_before_fire) == 0, "%s at wanted 1: no shot before the player fires" % kind)
		t.ok(int(s.shots) > 0 and (s.brain as Brain).core.fighter("c").weapon == "pistol",
			"%s at wanted 1, shot at: takes the pistol and fires (%d shots)" % [kind, s.shots])


func test_civilians_never_attack_in_100_runs() -> void:
	var attacks := 0
	var fled := 0
	var cowered := 0
	for seed_value in 100:
		var b := _world(1000 + seed_value, _rules())
		b.add("v1", "civilian")
		b.add("v2", "civilian")
		b.add("th", "melee_thug", "player")
		b.add("gn", "pistol_thug", "player")
		b.place("v1", 1.0, 0.5)
		b.place("v2", -6.0, 4.0)
		b.place("th", 5.0, -3.0)
		b.place("gn", 0.0, -12.0)
		var rng := RandomNumberGenerator.new()
		rng.seed = seed_value
		var saw := {}
		for i in 12 * 60:
			if i % 150 == 75:
				b.core.fire("player", "", 10.0)
			_player_fights(b, ["v1", "v2"], rng, 3.8)
			_step(b)
			for id: String in ["v1", "v2"]:
				var st := b.mind(id).state
				saw[st] = true
				if st == "attack":
					attacks += 1
				if b.cowering(id):
					saw["cower"] = true
		for ev: Dictionary in b.core.events:
			if ev.type in ["combat:move", "combat:shot"] and String(ev.data.id) in ["v1", "v2"]:
				attacks += 1
		for ev: Dictionary in b.events:
			if ev.type == "brain:token" and String(ev.data.id) in ["v1", "v2"]:
				attacks += 1
		fled += 1 if saw.has("flee") else 0
		cowered += 1 if saw.has("cower") else 0
	t.ok(attacks == 0, "no civilian attacks, swings, fires or takes a token in 100 runs (got %d)" % attacks)
	t.ok(fled == 100, "a civilian flees or cowers in every run (%d of 100)" % fled)
	t.ok(cowered > 0 and cowered < 100, "some runs cower, some run (%d cowered)" % cowered)


func test_thug_surrenders_or_flees_when_broken() -> void:
	var got := {}
	for seed_value in 20:
		var b := _world(seed_value, _rules(3000.0, 100.0))
		b.add("t1", "melee_thug", "player")
		b.place("t1", 3.0, 0.0)
		b.core.fighter("t1").health = 25.0
		_step(b)
		got[b.mind("t1").state] = true
	t.ok(got.has("surrender") and got.has("flee") and got.size() == 2, "a broken thug surrenders or flees (got %s)" % [got.keys()])


func test_brain_rules_valid_and_bad_rows_named() -> void:
	var rules := Core.load_rules()
	var errs := Brain.validate(rules)
	t.ok(errs.is_empty(), "combat.json brain breaks no rule: %s" % [errs])
	var bad := rules.duplicate(true)
	bad.brain.tokens = 0
	bad.brain.pistol.keepM = [8.0, 60.0]
	bad.brain.pistol.comfortM = [5.0, 16.0]
	bad.brain.kinds.foot_cop.melee = "sword"
	bad.brain.kinds.erase("civilian")
	bad.brain.pistol.hit.near = 1.5
	var text := " | ".join(PackedStringArray(Brain.validate(bad)))
	for want: String in ["brain.tokens: under 1", "brain.pistol.comfortM: outside keepM", "brain.pistol.keepM: beyond",
			"brain.kinds.foot_cop.melee", "brain.kinds: needs civilian", "brain.pistol.hit.near"]:
		t.ok(text.contains(want), "validate names '%s' (got %s)" % [want, text])
