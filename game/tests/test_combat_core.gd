## The combat rules core (P2-1144, game/combat/combat_core.gd, combat_lock.gd, game/data/combat.json): the damage table
## (fist combo 10, 10, 20 with a knockdown, lathi 25, block 30 percent, dodge 0, pistol 34 and 68 with nothing beyond
## 40 m, brick 15 and a 1.5 s stun), stagger and takedown, regen to 50 after 8 s, the input buffer (0.2 s early chains,
## 0.3 s does not), windows read from the data (round each fist move's contact tick, P2-1160), dodge cancelling a recovery and block not, the soft lock (nearest threat
## in view within 25 m, held 0.5 s), the data check, and the same result from the same seed and inputs.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Core := preload("res://combat/combat_core.gd")

var t
var tree: SceneTree


func _core(rules: Dictionary = {}) -> Core:
	var c := Core.new(rules)
	c.add_fighter("p", "player")
	c.add_fighter("e", "basic")
	return c


func _run(c: Core, n: int) -> void:
	for i in n:
		c.tick()


## Ticks until fighter id is in phase (at most limit ticks); the ticks taken, -1 when it never got there.
func _until(c: Core, id: String, phase: String, limit: int = 240) -> int:
	for i in limit + 1:
		if c.fighter(id).phase == phase:
			return i
		c.tick()
	return -1


func test_rules_file_is_valid() -> void:
	var rules := Core.load_rules()
	var errs := Core.validate(rules)
	t.ok(errs.is_empty(), "combat.json breaks no rule: %s" % [errs])
	t.ok(int(rules.tickHz) == 60, "combat.json counts 60 ticks a second")


func test_validate_names_bad_rows() -> void:
	var rules := Core.load_rules().duplicate(true)
	rules.melee.fists.combo[0].windup = 3.5
	rules.melee.fists.combo[1].erase("recovery")
	rules.pistol.zones.erase("head")
	rules.block.meleeTakenShare = 1.4
	rules.pistol.lock.rangeM = 60.0
	var errs := " | ".join(PackedStringArray(Core.validate(rules)))
	for want: String in ["melee.fists.combo[0].windup: not a whole", "melee.fists.combo[1].recovery: missing",
			"pistol.zones.head: missing", "block.meleeTakenShare", "pistol.lock.rangeM: beyond"]:
		t.ok(errs.contains(want), "validate names '%s' (got %s)" % [want, errs])


func test_fist_combo_damage_and_knockdown() -> void:
	var c := _core()
	var got: Array[float] = []
	var down: Array[bool] = []
	for i in 3:
		if i > 0:
			t.ok(_until(c, "p", "recovery") >= 0, "move %d reaches its recovery" % (i - 1))
		t.ok(c.press("p", "attack") and c.fighter("p").move == i, "press %d starts move %d" % [i, i])
		t.ok(_until(c, "p", "active") >= 0, "move %d reaches its active window" % i)
		var r := c.strike("p", "e")
		got.append(float(r.damage))
		down.append(bool(r.knockdown))
		t.ok(not bool(c.strike("p", "e").landed), "move %d lands once per target" % i)
	t.ok(got == [10.0, 10.0, 20.0], "fist combo does 10, 10, 20 (got %s)" % [got])
	t.ok(down == [false, false, true], "the third hit knocks the basic enemy down (got %s)" % [down])
	t.near(c.fighter("e").health, 60.0, 1e-6, "enemy health after the combo")
	t.ok(c.fighter("e").phase == "down", "enemy is down after the hook")


func test_lathi_blocked_and_dodged() -> void:
	var c := _core()
	c.set_weapon("p", "lathi")
	c.press("p", "attack")
	_until(c, "p", "active")
	t.near(float(c.strike("p", "e").damage), 25.0, 1e-6, "a lathi hit does 25")
	# A blocked fist does 30 percent.
	var b := _core()
	b.set_block("e", true)
	t.ok(b.is_blocking(b.fighter("e")), "a held block while idle is a block")
	b.press("p", "attack")
	_until(b, "p", "active")
	var r := b.strike("p", "e")
	t.near(float(r.damage), 3.0, 1e-6, "a blocked 10 does 3 (30 percent)")
	t.ok(bool(r.blocked) and not bool(r.stagger) and not bool(r.knockdown), "a blocked hit never staggers")
	# Dodge: 0.25 s (15 ticks) of no damage, then hits land again.
	var d := _core()
	d.set_weapon("p", "lathi")
	d.press("p", "attack")
	_until(d, "p", "active")
	t.ok(d.press("e", "dodge"), "the enemy dodges from idle as the swing comes")
	var dodged := d.strike("p", "e")
	t.ok(not bool(dodged.landed) and float(dodged.damage) == 0.0 and dodged.reason == "dodged",
		"a lathi hit inside the 0.25 s dodge does 0 (got %s)" % [dodged])
	_run(d, 14)
	t.ok(d.fighter("e").phase == "dodge", "still dodging 14 ticks in")
	t.ok(float(d.throw_hit("p", "e", "brick").damage) == 0.0, "a brick 14 ticks into the dodge does 0")
	d.tick()
	t.ok(d.fighter("e").phase == "dodge_recovery", "the dodge's no damage ends at 15 ticks (0.25 s)")
	t.near(float(d.throw_hit("p", "e", "brick").damage), 15.0, 1e-6, "a hit after the dodge window lands in full")


func test_pistol_zones_range_and_brick() -> void:
	var c := _core()
	c.add_fighter("e2", "basic")
	c.set_weapon("p", "pistol")
	t.near(float(c.fire("p", "e", 10.0, "torso").damage), 34.0, 1e-6, "a pistol torso shot does 34")
	t.ok(c.fire("p", "e", 10.0, "torso").reason == "cooldown", "shots are spaced by shotTicks")
	_run(c, 12)
	t.near(float(c.fire("p", "e2", 39.9, "head").damage), 68.0, 1e-6, "a head shot does 2x (68)")
	_run(c, 12)
	var far := c.fire("p", "e2", 40.5, "head")
	t.ok(bool(far.fired) and float(far.damage) == 0.0 and far.reason == "range", "nothing lands beyond 40 m")
	t.ok(int(far.rounds) == 9, "every shot spends a round (12 to 9)")
	var b := _core()
	var r := b.throw_hit("p", "e", "brick")
	t.near(float(r.damage), 15.0, 1e-6, "a brick does 15")
	t.ok(bool(r.stun) and b.fighter("e").phase == "stun", "a brick stuns")
	t.ok(not b.press("e", "attack"), "a stunned enemy cannot attack")
	_run(b, 89)
	t.ok(b.fighter("e").phase == "stun", "still stunned at 89 ticks")
	b.tick()
	t.ok(b.fighter("e").phase == "idle", "the stun lasts 1.5 s (90 ticks)")
	t.near(float(b.throw_hit("p", "e", "bottle").damage), 15.0, 1e-6, "a bottle does 15")


func test_clip_and_reload() -> void:
	var c := _core()
	c.set_weapon("p", "pistol")
	for i in 12:
		t.ok(bool(c.fire("p", "", 0.0).fired), "round %d fires" % (i + 1))
		_run(c, 12)
	t.ok(c.fire("p", "e", 5.0).reason == "empty", "the clip holds 12 rounds")
	t.ok(c.reload("p"), "reload starts")
	t.ok(c.fire("p", "e", 5.0).reason == "reloading", "no shot while reloading")
	_run(c, 90)
	t.ok(c.fighter("p").rounds == 12, "reload refills 12")


func test_stagger_and_takedown() -> void:
	var c := _core()
	var fresh := c.takedown("p", "e")
	t.ok(not bool(fresh.get("done", false)) and fresh.reason == "not_staggered", "a takedown outside a stagger is refused")
	# Two hits 1.6 s apart: no stagger.
	var s := _core()
	s.set_weapon("p", "pistol")
	s.fire("p", "e", 5.0, "limbs")
	_run(s, 96)
	t.ok(not bool(s.fire("p", "e", 5.0, "limbs").stagger), "two hits 1.6 s apart do not stagger")
	# Two hits within 1.5 s: a 1.0 s stagger, takedown inside it knocks out.
	var k := _core()
	k.set_weapon("p", "pistol")
	k.fire("p", "e", 5.0, "limbs")
	_run(k, 89)
	var r := k.fire("p", "e", 5.0, "limbs")
	t.ok(bool(r.stagger) and k.fighter("e").phase == "stagger", "2 hits within 1.5 s open a stagger")
	_run(k, 59)
	t.ok(k.fighter("e").phase == "stagger", "the stagger still holds at 59 ticks")
	var td := k.takedown("p", "e")
	t.ok(bool(td.get("done", false)) and k.fighter("e").knocked_out and k.fighter("e").phase == "out",
		"a takedown inside the stagger knocks out")
	_run(k, 12)
	t.ok(k.fire("p", "e", 5.0).reason == "out", "nothing lands on a knocked out enemy")
	# The stagger lasts exactly 1.0 s, after it a takedown is refused.
	var m := _core()
	m.set_weapon("p", "pistol")
	m.fire("p", "e", 5.0, "limbs")
	_run(m, 12)
	m.fire("p", "e", 5.0, "limbs")
	_run(m, 60)
	t.ok(m.fighter("e").phase == "idle", "the stagger ends at 60 ticks (1.0 s)")
	t.ok(m.takedown("p", "e").reason == "not_staggered", "a takedown after the stagger is refused")


func test_regen() -> void:
	var c := _core()
	c.set_weapon("e", "pistol")
	c.fire("e", "p", 5.0, "torso")
	_run(c, 12)
	c.fire("e", "p", 5.0, "torso")
	t.near(c.fighter("p").health, 32.0, 1e-6, "player at 32 after two shots")
	_run(c, 479)
	t.near(c.fighter("p").health, 32.0, 1e-6, "no regen before 8 s out of combat")
	c.tick()
	t.ok(c.fighter("p").health > 32.0, "regen starts at 8 s")
	_run(c, 60)
	var mid := c.fighter("p").health
	c.set_weapon("e", "lathi")
	c.press("e", "attack")
	_until(c, "e", "active")
	mid = c.fighter("p").health
	c.strike("e", "p")
	var hit_at := c.fighter("p").health
	t.near(hit_at, mid - 25.0, 1e-6, "a hit takes 25 off mid regen")
	_run(c, 479)
	t.near(c.fighter("p").health, hit_at, 1e-6, "damage restarts the 8 s wait")
	_run(c, 60 * 30)
	t.near(c.fighter("p").health, 50.0, 1e-6, "regen stops at 50")
	# Above 50 nothing changes.
	var h := _core()
	h.throw_hit("e", "p", "brick")
	_run(h, 60 * 20)
	t.near(h.fighter("p").health, 85.0, 1e-6, "health above 50 neither rises nor falls")
	t.ok(h.fighter("e").kind == "basic" and h.fighter("e").health == 100.0, "a basic enemy has 100 health")


func test_buffer_chain() -> void:
	# The lathi's chain point is 21 ticks after its start (windup 16, active 5).
	var early := _core()
	early.set_weapon("p", "lathi")
	early.press("p", "attack")
	_run(early, 9)
	early.press("p", "attack")
	_run(early, 12)
	t.ok(early.fighter("p").phase == "windup" and early.fighter("p").move == 1,
		"a press 0.2 s (12 ticks) early chains at the window (got %s)" % [early.state("p")])
	var late := _core()
	late.set_weapon("p", "lathi")
	late.press("p", "attack")
	_run(late, 3)
	late.press("p", "attack")
	_run(late, 18)
	t.ok(late.fighter("p").phase == "recovery" and late.fighter("p").move == 0,
		"a press 0.3 s (18 ticks) early is dropped (got %s)" % [late.state("p")])
	_until(late, "p", "idle")
	t.ok(late.fighter("p").move == -1, "the combo resets once the recovery runs out")
	# A press in a recovery chains at once.
	var now := _core()
	now.press("p", "attack")
	_until(now, "p", "recovery")
	_run(now, 5)
	now.press("p", "attack")
	t.ok(now.fighter("p").phase == "windup" and now.fighter("p").move == 1, "a press in the recovery chains at once")


func test_windows_come_from_data() -> void:
	# P2-1160: a fist move's active window is laid round its contact tick (written by the combat build); a move with
	# no contact tick keeps its windup.
	var rules := Core.load_rules()
	var jab: Dictionary = rules.melee.fists.combo[0]
	t.ok(jab.has("contact"), "the shipped jab has a contact tick")
	var w := Core.windup_of(jab)
	t.ok(w == int(jab.contact) - int(jab.active) / 2, "the jab's window opens %d ticks in, round its contact tick %d" % [w, int(jab.contact)])
	var real := _core()
	real.press("p", "attack")
	_run(real, w - 1)
	t.ok(real.strike("p", "e").reason == "not_active", "the jab is not active a tick before its window")
	real.tick()
	t.ok(bool(real.strike("p", "e").landed), "the jab is active %d ticks in with the shipped windows" % w)
	var moved := rules.duplicate(true)
	moved.melee.fists.combo[0].contact = 30
	var slow := _core(moved)
	slow.press("p", "attack")
	_run(slow, w)
	t.ok(slow.strike("p", "e").reason == "not_active", "with a contact tick of 30 the jab is not active at %d ticks" % w)
	_run(slow, 28 - w)
	t.ok(bool(slow.strike("p", "e").landed), "it is active at 28 ticks: the contact tick moved the window")
	var plain := rules.duplicate(true)
	plain.melee.fists.combo[0].erase("contact")
	plain.melee.fists.combo[0].windup = 20
	var old := _core(plain)
	old.press("p", "attack")
	_run(old, 19)
	t.ok(old.strike("p", "e").reason == "not_active", "without a contact tick a 20 tick windup is not active at 19 ticks")
	old.tick()
	t.ok(bool(old.strike("p", "e").landed), "it is active at 20 ticks: the windup still moves the window")


func test_dodge_cancels_recovery_block_does_not() -> void:
	var c := _core()
	c.press("p", "attack")
	t.ok(not c.press("p", "dodge"), "dodge is refused in the windup")
	_until(c, "p", "recovery")
	t.ok(c.press("p", "dodge") and c.fighter("p").phase == "dodge", "dodge cancels a recovery")
	var b := _core()
	# both throw the jab: e's recovery starts windup + active ticks after its press, so p pressing active + 1 ticks
	# after e opens its window a tick into that recovery, whatever the windows are (P2-1160 lays them round the clips'
	# contact ticks)
	var jab: Dictionary = Core.load_rules().melee.fists.combo[0]
	b.press("e", "attack")
	_run(b, int(jab.active) + 1)
	b.press("p", "attack")
	_until(b, "e", "recovery")
	b.set_block("e", true)
	t.ok(b.fighter("e").phase == "recovery" and not b.is_blocking(b.fighter("e")), "block does not cancel a recovery")
	_until(b, "p", "active")
	t.ok(b.fighter("e").phase == "recovery", "p's jab lands while e is still in its recovery")
	t.near(float(b.strike("p", "e").damage), 10.0, 1e-6, "a hit in the recovery is not blocked")
	_until(b, "e", "idle")
	t.ok(b.is_blocking(b.fighter("e")), "the held block takes hold once the recovery ends")


func test_lock_target() -> void:
	var c := _core()
	for id: String in ["a", "b", "x"]:
		c.add_fighter(id, "basic")
	var seen := [
		{"id": "a", "distance": 18.0, "in_view": true, "threat": true},
		{"id": "b", "distance": 12.0, "in_view": false, "threat": true},
		{"id": "x", "distance": 26.0, "in_view": true, "threat": true},
		{"id": "civ", "distance": 4.0, "in_view": true, "threat": false},
	]
	t.ok(c.update_lock("p", seen) == "a", "the lock is the nearest threat in view within 25 m (not b out of view, not x at 26 m, not a civilian)")
	seen[1].in_view = true
	_run(c, 12)
	t.ok(c.update_lock("p", seen) == "a", "a nearer threat does not take the lock at 0.2 s")
	_run(c, 18)
	t.ok(c.update_lock("p", seen) == "b", "it takes the lock at 0.5 s")
	seen[1].in_view = false
	_run(c, 1)
	t.ok(c.update_lock("p", seen) == "b", "a target that leaves view is held")
	_run(c, 29)
	t.ok(c.update_lock("p", seen) == "b", "held still at 29 ticks")
	_run(c, 1)
	t.ok(c.update_lock("p", seen) == "a", "after 0.5 s out of view the lock moves on")
	c.set_weapon("p", "pistol")
	c.fire("p", "a", 18.0, "head")
	_run(c, 12)
	c.fire("p", "a", 18.0, "head")
	t.ok(c.fighter("a").phase == "out", "two head shots put a out")
	t.ok(c.update_lock("p", seen) == "", "an out target drops at once and nothing else is valid")


func _script(seed_value: int) -> Array:
	var c := Core.new({}, seed_value)
	c.add_fighter("p", "player")
	c.add_fighter("e", "basic")
	var out: Array = []
	for i in 300:
		if i % 7 == 0:
			c.press("p", "attack")
		if i % 31 == 0:
			c.press("e", "dodge")
		if i == 150:
			c.set_block("e", true)
		if c.fighter("p").phase == "active":
			c.strike("p", "e")
		c.tick()
	out.append(c.events.duplicate(true))
	out.append(c.state("p"))
	out.append(c.state("e"))
	out.append(c.rng.randi())
	return out


func test_same_seed_same_result() -> void:
	var one := _script(7)
	var two := _script(7)
	t.ok(var_to_str(one) == var_to_str(two), "the same seed and inputs give the same events and states")
	t.ok((one[0] as Array).size() > 10, "the script made events (%d)" % (one[0] as Array).size())
