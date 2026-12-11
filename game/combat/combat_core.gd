## The combat rules core (P2-1144, GAME.md "Combat and on foot" and "Shooting and aiming"). Pure logic: no scene, node
## or autoload access. Numbers come from game/data/combat.json (validate() names a bad row); the melee task (P3-029), the
## pistol task (P3-030) and the fighter brain drive it with what they see (who a swing reaches, the distance, the zone).
## Step it once per sim tick (tick(), on SimClock.sim_tick); every time below is in ticks of 1/tickHz s.
##
## Fighters (add_fighter(id, kind)): health from their kind; the player regenerates after regen.delayS out of combat
## (no damage taken, no attack made) up to regen.to and never above it; damage restarts the wait.
## Phases: idle, windup, active, recovery (a melee move), dodge (no damage), dodge_recovery, stagger, stun, down
## (knocked down), out (health 0 or knocked out; nothing more lands).
##
## The combo is a state machine per weapon (melee.<weapon>.combo: moves with windup, active and recovery ticks, so the
## animation task can retime each move in the data). A move with a `contact` tick (P2-1160: the tick of its clip where
## the striking hand or foot is furthest forward, written by tools/characters/mixamo_build.mjs --combat) lays its active
## window round it: windup = contact - active / 2 (windup_of()), so the hit lands on the frame the blow is drawn.
##   press(id, "attack")  idle: move 0 starts. In windup or active: the press is buffered. In the recovery of a move that
##                        has a next one: the next starts at once. The chain point of a move is the start of its
##                        recovery (the end of it for the combo's last move, which then starts move 0); a buffered press
##                        made up to bufferS (0.2 s) before the chain point fires there, an earlier one is dropped.
##   press(id, "dodge")   idle or recovery (dodge cancels a recovery): dodge.iframeTicks of no damage, then
##                        dodge.recoveryTicks. Refused in windup and active.
##   set_block(id, held)  blocking is a held block while idle: block never cancels a recovery, it takes hold once the
##                        recovery ends. A blocked melee hit does block.meleeTakenShare (30 percent) of its damage and
##                        never staggers or knocks down.
##   strike(a, t)         a's move is active and has not hit t yet: the move's damage lands on t.
## Hits: stagger.hits counted hits (not blocked) within stagger.windowS open a stagger of stagger.staggerS on a kind that
## staggers; takedown(a, t) inside it knocks t out, outside it is refused. A move with knockdown (the third fist) knocks
## down a kind that can be knocked down. fire(a, t, distance, zone): pistol, rounds, shotTicks between shots,
## reloadTicks for reload(), zone multipliers (head 2x), nothing beyond rangeM. throw_hit(a, t, item): brick or bottle,
## damage and a stun. Lock targets: lock(id) (combat_lock.gd) updated with update_lock(id, candidates).
##
## Same seed, same inputs, same result: the rules roll nothing; `rng` (seeded at _init) is for the brain's rolls.
## Events (to `sink`, a Callable(type, data), and kept in `events`): combat:move, combat:active, combat:dodge,
## combat:hit, combat:dodged, combat:stagger, combat:knockdown, combat:stun, combat:takedown, combat:out, combat:shot,
## combat:reloaded, combat:flee, combat:refused, crime:report, cue:line. Never cruel: no gore here or downstream (GAME.md
## pillar "Filmi, never cheap").
## Protection (P2-1145, combat_protect.gd): a child takes nothing and flees; a civilian pays nothing and a player's hit
## on one sends one crime event and one line cue; no attack starts while the attacker or the target stands in a
## no-combat zone (set_place(id, x, z) in block metres; a fighter with no place is in no zone).
extends RefCounted

const Lock := preload("res://combat/combat_lock.gd")
const Protect := preload("res://combat/combat_protect.gd")
const Rules := preload("res://combat/combat_rules.gd")
const PATH := "res://data/combat.json"
const ZONES := ["head", "torso", "limbs"]
const BUSY := ["stagger", "stun", "down", "out"]


class Fighter extends RefCounted:
	var id := ""
	var kind := ""
	var health := 0.0
	var max_health := 0.0
	var weapon := "fists"
	var phase := "idle"
	## Ticks left in the phase (0 while idle or out).
	var phase_left := 0
	## The combo move running (or last run in this chain), -1 when none.
	var move := -1
	## The tick of a buffered attack press, -1 when none.
	var pressed_tick := -1
	## Target ids this move's active window has already hit.
	var struck := {}
	var block_held := false
	## Ticks of the counted hits inside the stagger window.
	var hits: Array[int] = []
	var last_combat_tick := -1000000
	var knocked_out := false
	var rounds := 0
	var next_shot_tick := 0
	var reload_until := 0
	## {block, x, z} in block metres, empty while unknown.
	var place := {}


var data: Dictionary = {}
var errors: Array[String] = []
var hz := 60
var tick_now := 0
var fighters := {}
var locks := {}
var events: Array[Dictionary] = []
## Callable(type: String, data: Dictionary); unset in tests that read `events`.
var sink := Callable()
var rng := RandomNumberGenerator.new()
var protect: Protect
## Callable(by, victim, place) -> {seen_by_police, witnesses}: who saw a crime (the caller's sight test).
var witness := Callable()


func _init(rules: Dictionary = {}, seed_value: int = 0, zones: Dictionary = {}) -> void:
	data = rules if not rules.is_empty() else load_rules()
	protect = Protect.new(zones)
	errors = validate(data)
	for e in errors:
		push_warning("combat.json: " + e)
	hz = int(data.get("tickHz", 60))
	rng.seed = seed_value


static func load_rules(path: String = PATH) -> Dictionary:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_warning("combat rules missing: " + path)
		return {}
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	return parsed if parsed is Dictionary else {}


## Seconds to whole ticks at the rules' rate.
func ticks(seconds: float) -> int:
	return roundi(seconds * float(hz))


# ---- fighters and input ----------------------------------------------------------------------------------------

func add_fighter(id: String, kind: String, weapon: String = "fists") -> Fighter:
	var f := Fighter.new()
	f.id = id
	f.kind = kind
	f.max_health = float(_kind(f).get("health", 100))
	f.health = f.max_health
	f.rounds = int(_pistol().get("rounds", 0))
	f.weapon = weapon
	fighters[id] = f
	return f


func fighter(id: String) -> Fighter:
	return fighters.get(id) as Fighter


func set_weapon(id: String, weapon: String) -> void:
	var f := fighter(id)
	if f != null:
		f.weapon = weapon


## Where a fighter stands, in block metres of block.
func set_place(id: String, x: float, z: float, block: String = "centre") -> void:
	var f := fighter(id)
	if f != null:
		f.place = {"block": block, "x": x, "z": z}


## The no-combat zone the attacker or the target stands in ("" when neither); a refusal sends combat:refused.
func _zone_refuses(attacker: String, target: String) -> String:
	for id: String in [attacker, target]:
		var f := fighter(id)
		var z := protect.zone_at(f.place) if f != null else ""
		if z != "":
			_emit("combat:refused", {"id": attacker, "target": target, "reason": "no_combat_zone", "zone": z})
			return z
	return ""


func set_block(id: String, held: bool) -> void:
	var f := fighter(id)
	if f != null:
		f.block_held = held


func is_blocking(f: Fighter) -> bool:
	return f.block_held and f.phase == "idle"


## An attack or dodge press now. False when the press is refused outright (a buffered press returns true even when it
## is dropped later for being too early; an attack inside a no-combat zone, by or at target, never starts).
func press(id: String, action: String, target: String = "") -> bool:
	var f := fighter(id)
	if f == null or f.phase in BUSY:
		return false
	if action == "dodge":
		if f.phase != "idle" and f.phase != "recovery":
			return false
		f.move = -1
		f.pressed_tick = -1
		f.struck = {}
		_enter(f, "dodge", int(_dodge().get("iframeTicks", 15)))
		_emit("combat:dodge", {"id": f.id})
		return true
	if action != "attack" or _combo(f).is_empty() or _zone_refuses(id, target) != "":
		return false
	match f.phase:
		"idle":
			_start_move(f, 0)
		"recovery":
			if f.move + 1 < _combo(f).size():
				_start_move(f, f.move + 1)
			else:
				f.pressed_tick = tick_now
		_:
			f.pressed_tick = tick_now
	return true


# ---- the tick ----------------------------------------------------------------------------------------------------

func tick() -> void:
	tick_now += 1
	for id: String in fighters:
		_step(fighters[id] as Fighter)


func _step(f: Fighter) -> void:
	if f.reload_until > 0 and tick_now >= f.reload_until:
		f.reload_until = 0
		f.rounds = int(_pistol().get("rounds", 0))
		_emit("combat:reloaded", {"id": f.id, "rounds": f.rounds})
	if f.phase != "idle" and f.phase != "out":
		f.phase_left -= 1
		if f.phase_left <= 0:
			_phase_end(f)
	_regen(f)


func _phase_end(f: Fighter) -> void:
	match f.phase:
		"windup":
			f.struck = {}
			_enter(f, "active", int(_move(f).active))
			_emit("combat:active", {"id": f.id, "move": String(_move(f).id)})
		"active":
			_enter(f, "recovery", int(_move(f).recovery))
			if f.move + 1 < _combo(f).size() and _take_buffer(f):
				_start_move(f, f.move + 1)
		"recovery", "dodge_recovery":
			_to_idle(f, true)
		"dodge":
			_enter(f, "dodge_recovery", int(_dodge().get("recoveryTicks", 0)))
			if f.phase_left <= 0:
				_to_idle(f, true)
		"stagger":
			f.hits.clear()
			_to_idle(f, false)
		_:
			_to_idle(f, false)


## Back to idle; after an action a buffered press may start a new combo.
func _to_idle(f: Fighter, may_chain: bool) -> void:
	var chain := may_chain and _take_buffer(f)
	f.move = -1
	f.pressed_tick = -1
	_enter(f, "idle", 0)
	if chain and not _combo(f).is_empty():
		_start_move(f, 0)


## True when a press is buffered within bufferS of now; the buffer is cleared either way.
func _take_buffer(f: Fighter) -> bool:
	var ok := f.pressed_tick >= 0 and tick_now - f.pressed_tick <= ticks(float(data.get("bufferS", 0.2)))
	f.pressed_tick = -1
	return ok


func _start_move(f: Fighter, i: int) -> void:
	f.move = i
	f.pressed_tick = -1
	f.struck = {}
	f.last_combat_tick = tick_now
	_enter(f, "windup", windup_of(_move(f)))
	_emit("combat:move", {"id": f.id, "weapon": f.weapon, "move": String(_move(f).id), "index": i})


func _enter(f: Fighter, phase: String, length: int) -> void:
	f.phase = phase
	f.phase_left = length


func _regen(f: Fighter) -> void:
	var regen: Dictionary = _kind(f).get("regen", {})
	if regen.is_empty() or f.phase == "out":
		return
	var cap := float(regen.get("to", 0))
	if f.health >= cap or tick_now - f.last_combat_tick < ticks(float(regen.get("delayS", 8.0))):
		return
	f.health = minf(cap, f.health + float(regen.get("perS", 10.0)) / float(hz))


# ---- hits ----------------------------------------------------------------------------------------------------------

## a's active move lands on t (the caller decides that the swing reaches t).
func strike(attacker: String, target: String) -> Dictionary:
	var a := fighter(attacker)
	if a == null or a.phase != "active":
		return _refused("not_active")
	if a.struck.has(target):
		return _refused("already_hit")
	if _zone_refuses(attacker, target) != "":
		return _refused("no_combat_zone")
	a.struck[target] = true
	var m := _move(a)
	return _damage(fighter(target), {"by": attacker, "kind": "melee", "source": a.weapon, "damage": float(m.damage),
		"knockdown": bool(m.get("knockdown", false))})


## One pistol shot from a at t ("" for a miss) at distance metres, hitting zone (head, torso, limbs).
func fire(attacker: String, target: String, distance: float, zone: String = "torso") -> Dictionary:
	var a := fighter(attacker)
	if a == null or a.phase in BUSY:
		return _refused("busy")
	if a.reload_until > 0:
		return _refused("reloading")
	if tick_now < a.next_shot_tick:
		return _refused("cooldown")
	if a.rounds <= 0:
		return _refused("empty")
	if _zone_refuses(attacker, target) != "":
		return _refused("no_combat_zone")
	var p := _pistol()
	a.rounds -= 1
	a.next_shot_tick = tick_now + int(p.get("shotTicks", 0))
	a.last_combat_tick = tick_now
	_emit("combat:shot", {"id": a.id, "rounds": a.rounds})
	var res: Dictionary
	if target == "":
		res = _refused("miss")
	elif distance > float(p.get("rangeM", 40.0)):
		res = _refused("range")
	else:
		var zones: Dictionary = p.get("zones", {})
		var mult := float(zones.get(zone, 1.0))
		res = _damage(fighter(target), {"by": attacker, "kind": "bullet", "source": "pistol", "zone": zone,
			"damage": float(p.get("damage", 0)) * mult})
	res["fired"] = true
	res["rounds"] = a.rounds
	return res


func reload(id: String) -> bool:
	var f := fighter(id)
	if f == null or f.reload_until > 0 or f.rounds >= int(_pistol().get("rounds", 0)) or f.phase in BUSY:
		return false
	f.reload_until = tick_now + int(_pistol().get("reloadTicks", 0))
	return true


## A thrown brick or bottle from a lands on t.
func throw_hit(attacker: String, target: String, item: String) -> Dictionary:
	var thrown: Dictionary = data.get("thrown", {})
	if not thrown.has(item):
		return _refused("unknown_item")
	if _zone_refuses(attacker, target) != "":
		return _refused("no_combat_zone")
	var a := fighter(attacker)
	if a != null:
		a.last_combat_tick = tick_now
	var it: Dictionary = thrown[item]
	return _damage(fighter(target), {"by": attacker, "kind": "thrown", "source": item, "damage": float(it.damage),
		"stun": ticks(float(it.get("stunS", 0.0)))})


## A takedown by a on t: knocks t out when t is staggered, refused otherwise.
func takedown(attacker: String, target: String) -> Dictionary:
	var a := fighter(attacker)
	var t := fighter(target)
	if a == null or t == null:
		return _refused("no_target")
	if a.phase != "idle" and a.phase != "recovery":
		return _refused("busy")
	if Protect.is_child(t.kind):
		_emit("combat:flee", {"id": t.id, "by": attacker})
		return _protected()
	if _zone_refuses(attacker, target) != "":
		return _refused("no_combat_zone")
	if t.phase != "stagger":
		return _refused("not_staggered")
	a.last_combat_tick = tick_now
	t.knocked_out = true
	_halt(t, "out", 0)
	_emit("combat:takedown", {"by": attacker, "id": target})
	_report_civilian(t, attacker, false)
	_emit("combat:out", {"id": target, "knocked_out": true, "pays": pays(target)})
	return {"done": true, "landed": true, "reason": "", "out": true}


func _damage(t: Fighter, hit: Dictionary) -> Dictionary:
	if t == null:
		return _refused("no_target")
	if t.phase == "out":
		return _refused("out")
	if t.phase == "dodge":
		_emit("combat:dodged", {"id": t.id, "by": String(hit.get("by", ""))})
		return _refused("dodged")
	if Protect.is_child(t.kind):
		_emit("combat:flee", {"id": t.id, "by": String(hit.get("by", ""))})
		return _protected()
	var kind := _kind(t)
	var dmg := float(hit.damage)
	var blocked: bool = hit.kind == "melee" and is_blocking(t)
	if blocked:
		dmg *= float((data.get("block", {}) as Dictionary).get("meleeTakenShare", 0.3))
	t.health = maxf(0.0, t.health - dmg)
	t.last_combat_tick = tick_now
	var res := {"landed": true, "damage": dmg, "blocked": blocked, "reason": "", "knockdown": false,
		"stagger": false, "stun": false, "out": false}
	_emit("combat:hit", {"id": t.id, "by": String(hit.get("by", "")), "source": String(hit.source),
		"damage": dmg, "blocked": blocked, "zone": String(hit.get("zone", "")), "health": t.health})
	_report_civilian(t, String(hit.get("by", "")), t.health <= 0.0)
	if t.health <= 0.0:
		_halt(t, "out", 0)
		_emit("combat:out", {"id": t.id, "knocked_out": false, "pays": pays(t.id)})
		res.out = true
		return res
	if blocked:
		return res
	if int(hit.get("stun", 0)) > 0:
		t.hits.clear()
		_halt(t, "stun", int(hit.stun))
		_emit("combat:stun", {"id": t.id})
		res.stun = true
		return res
	if bool(hit.get("knockdown", false)) and bool(kind.get("knockdown", false)) and t.phase != "down":
		t.hits.clear()
		_halt(t, "down", ticks(float(data.get("knockdownS", 1.5))))
		_emit("combat:knockdown", {"id": t.id})
		res.knockdown = true
		return res
	if bool(kind.get("staggers", false)) and t.phase != "stagger" and t.phase != "down":
		var st: Dictionary = data.get("stagger", {})
		var window := ticks(float(st.get("windowS", 1.5)))
		t.hits.append(tick_now)
		while not t.hits.is_empty() and tick_now - t.hits[0] > window:
			t.hits.pop_front()
		if t.hits.size() >= int(st.get("hits", 2)):
			t.hits.clear()
			_halt(t, "stagger", ticks(float(st.get("staggerS", 1.0))))
			_emit("combat:stagger", {"id": t.id})
			res.stagger = true
	return res


## Stops whatever t was doing and puts it in phase (stagger, stun, down, out).
func _halt(f: Fighter, phase: String, length: int) -> void:
	f.move = -1
	f.pressed_tick = -1
	f.struck = {}
	f.reload_until = 0
	_enter(f, phase, length)


func _refused(why: String) -> Dictionary:
	return {"landed": false, "damage": 0.0, "reason": why, "out": false}


## A hit on a child: nothing lands, nothing staggers, stuns or knocks down; the child flees.
func _protected() -> Dictionary:
	return {"landed": false, "damage": 0.0, "reason": "protected", "out": false, "flee": true, "knockdown": false,
		"stagger": false, "stun": false}


## The player's landed hit on a civilian: one crime event and one line cue per incident (combat_protect.gd).
func _report_civilian(t: Fighter, by: String, killed: bool) -> void:
	var a := fighter(by)
	if a == null or a.kind != "player" or t.kind != Protect.CIVILIAN:
		return
	var place := t.place if not t.place.is_empty() else a.place
	for ev: Array in protect.civilian_hit(by, t.id, place, killed, tick_now, ticks(float(data.get("civilianRepeatS", 10.0))),
			witness):
		_emit(String(ev[0]), ev[1])


## What taking out this fighter pays ({money, respect}); always 0 for a civilian or a child.
func pays(id: String) -> Dictionary:
	var f := fighter(id)
	return Protect.pays(data, f.kind if f != null else "")


# ---- lock --------------------------------------------------------------------------------------------------------

func lock(id: String) -> Object:
	if not locks.has(id):
		locks[id] = Lock.new(_pistol().get("lock", {}), hz)
	return locks[id]


## candidates: [{id, distance, in_view, threat}]; a fighter who is out, or a child, is never locked.
func update_lock(id: String, candidates: Array) -> String:
	var seen: Array = []
	for c: Dictionary in candidates:
		var d := c.duplicate()
		var f := fighter(String(c.id))
		if f != null and (f.phase == "out" or Protect.is_child(f.kind)):
			d["out"] = true
		seen.append(d)
	return lock(id).update(tick_now, seen)


# ---- read --------------------------------------------------------------------------------------------------------

## A plain snapshot of a fighter (the debug hook and replay tests read it).
func state(id: String) -> Dictionary:
	var f := fighter(id)
	if f == null:
		return {}
	return {"id": f.id, "kind": f.kind, "health": f.health, "phase": f.phase, "left": f.phase_left,
		"move": String(_move(f).get("id", "")) if f.move >= 0 else "", "weapon": f.weapon,
		"blocking": is_blocking(f), "rounds": f.rounds, "knocked_out": f.knocked_out}


func _kind(f: Fighter) -> Dictionary:
	return (data.get("kinds", {}) as Dictionary).get(f.kind, {})


func _combo(f: Fighter) -> Array:
	var w: Dictionary = (data.get("melee", {}) as Dictionary).get(f.weapon, {})
	return w.get("combo", [])


func _move(f: Fighter) -> Dictionary:
	var c := _combo(f)
	return c[f.move] if f.move >= 0 and f.move < c.size() else {}


## A move's windup in ticks: its contact tick less half its active window when it has one, else its `windup`.
static func windup_of(m: Dictionary) -> int:
	if m.has("contact"):
		return maxi(1, int(m.contact) - int(m.get("active", 1)) / 2)
	return int(m.get("windup", 1))


func _pistol() -> Dictionary:
	return data.get("pistol", {})


func _dodge() -> Dictionary:
	return data.get("dodge", {})


func _emit(type: String, d: Dictionary) -> void:
	d["tick"] = tick_now
	events.append({"type": type, "data": d})
	if sink.is_valid():
		sink.call(type, d)


# ---- data validation ----------------------------------------------------------------------------------------------

## Every rule the data breaks, named by its path; empty when the rules are sound (game/combat/combat_rules.gd).
static func validate(rules: Dictionary) -> Array[String]:
	return Rules.validate(rules)
