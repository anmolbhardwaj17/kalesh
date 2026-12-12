## The fighter brain (P2-1146, GAME.md "Combat and on foot", "Police and wanted", "Civilians and violence"). Pure logic:
## no scene, node or autoload access. It thinks for the enemies and bystanders of a fight and drives their fighters in
## the combat core (game/combat/combat_core.gd) with press, strike, fire and reload, as a player would. Numbers come
## from game/data/combat.json "brain" (validate() names a bad row). Drivers in play: the melee task P3-029, the pistol
## task P3-030 and wanted in the city P3-031.
##
## Each sim tick the caller: place()s every body it knows (the brain's own and their targets, x and z in metres, east
## +X, north -Z), steps the core (core.tick()), then tick()s the brain, and moves each body by steer(id) (m/s on the
## ground plane; the navmesh agent follows it) facing face(id). The caller's line check (line_check, a
## Callable(shooter, target) -> true when a civilian stands in the line of fire) and sight test (sight, a
## Callable(id, target) -> bool; unset, a body within sightM is seen) are the world's answers; the brain asks, never
## looks itself.
##
## Kinds (brain.kinds): melee_thug, pistol_thug, foot_cop, police_driver (on foot), civilian. Roles: thug, cop, civilian.
## States: idle, alert (the reaction beat before it moves), approach, circle, attack, staggered and down (read from the
## core's phases), flee (a civilian's cower is flee standing still: cowering(id)), surrender.
## - The attack token pool: at most brain.tokens (2) fighters are in the attack state against one target at once; the
##   others circle. Two tokens on one target are granted at least attackGapS apart (P2-1163), so attacks overlap but
##   never start together. A free token goes to the asker that has waited longest since its last attack; an attack ends after
##   its presses or burst (or attackMaxS), then the fighter rests tokenRestS before it asks again, so turns rotate.
## - Melee: approach to the ring (ringM), circle it; with a token, close to attackRangeM, press 1 to 3 attacks and
##   strike while the move is active and the target within reachM.
## - Ranged (the pistol thug, a cop at wanted pistolAt or after being shot at): stay in keepM (8 to 20 m) while free,
##   steering for comfortM; with a token, fire one burst with a hit chance falling with distance and a rolled zone; never
##   fire while the line check reports a civilian in the way (strafe; the token goes back after blockedHoldS).
## - Cop: hostile at wanted 1 and up (set_wanted) or once hit. Lathi under pistolAt. A target that attacked nobody for
##   arrest.resistS is arrested instead of hit (brain:arrest while the cop holds it in reach; busted is the wanted
##   core's count).
## - Thug: at or under breakShare of its health it surrenders or flees, once (rolled).
## - Suspect (P2-1163, kinds.suspect flees): flees its target on sight at the kind's fleeGait, gives up beyond
##   suspect.loseM, and fights like a thug once cornered: its target within suspect.cornerM for suspect.cornerS, or the
##   caller's corner(id) (a path that ends). The caller may steer the flight along footpaths (combat/fighter_pool.gd).
## - Civilian: never attacks (the attack state is refused for the role). A hit on it, a hit within panicM or a shot
##   within hearM makes it flee or cower for a rolled time, then it calms down.
## - Quiet ground (P2-1165): while it or its target stands in a no-combat zone (quiet()) a fighter asks no token and an
##   attack under way ends: it only follows (a cop does not arrest there either).
## Same seed, same places, same result: every roll comes from `rng`, seeded at _init, in fighter order.
## The reactions to the core's events are in game/combat/fighter_events.gd (split for size, R-246). In play the combat
## host strikes at each move's contact tick (strikes false); the tests leave the brain to strike itself.
## Events (to `sink`, Callable(type, data), and kept in `events`): brain:state {id, state, from}, brain:token {id,
## target, take}, brain:arrest {id, target, hold}.
extends RefCounted

const Core := preload("res://combat/combat_core.gd")
const Rules := preload("res://combat/combat_rules.gd")
const Aim := preload("res://combat/fighter_aim.gd")
const Events := preload("res://combat/fighter_events.gd")
const STATES := ["idle", "alert", "approach", "circle", "attack", "staggered", "down", "flee", "surrender"]


class Mind extends RefCounted:
	var id := ""
	var kind := ""
	var role := ""
	var melee := "fists"
	var ranged := false
	var state := "idle"
	var target := ""
	var hostile := false
	## Hit by someone, so hostile whatever the wanted level says (cop).
	var provoked := false
	var shot_at := false
	## The tick a timed state (alert, flee) ends.
	var until := 0
	var cower := false
	## Where it flees from.
	var threat := Vector2.ZERO
	## No token asked before this tick; `since` is the tick of its last attack end (the token queue order).
	var rest_until := 0
	var since := 0
	var presses_left := 0
	var shots_left := 0
	var attack_until := 0
	var blocked_since := -1
	var arresting := false
	## What the low health roll gave a thug (surrender or flee; "" before it): it goes back to it after a knockdown.
	var broke_to := ""
	## Its circling direction, +1 or -1.
	var orbit := 1.0
	var steer := Vector2.ZERO
	## A suspect still running (kinds.suspect flees), its flight gait, the ticks its target stood within cornerM, and
	## a corner the caller reported.
	var flees := false
	var flee_gait := "run"
	var corner_ticks := 0
	var cornered := false


var core: Core
var data: Dictionary = {}
var errors: Array[String] = []
var rng := RandomNumberGenerator.new()
var minds := {}
## id -> Vector2 (x, z) in metres, for every body the caller places.
var pos := {}
## target id -> the ids holding its attack tokens.
var tokens := {}
var wanted := 0
var wanted_target := "player"
var line_check := Callable()
var sight := Callable()
var events: Array[Dictionary] = []
var sink := Callable()
## The brain strikes with an active move itself (false: the caller strikes at the move's contact, combat_host.gd).
var strikes := true
## id -> the tick it last swung or fired (a cop arrests only a target that stopped fighting).
var _aggro := {}
var _seen := 0
var _asks: Array[Mind] = []
## target id -> the tick its last token was granted (P2-1163: attackGapS between two attack starts on one target).
var _granted := {}


func _init(combat: Core, seed_value: int = 0) -> void:
	core = combat
	data = core.data.get("brain", {})
	errors = validate(core.data)
	for e in errors:
		push_warning("combat.json brain: " + e)
	rng.seed = seed_value


# ---- set up ------------------------------------------------------------------------------------------------------

## A fighter thinking with this brain, added to the core too (its core kind and melee weapon from brain.kinds).
func add(id: String, kind: String, target: String = "", weapon: String = "") -> Mind:
	var row: Dictionary = (data.get("kinds", {}) as Dictionary).get(kind, {})
	var m := Mind.new()
	m.id = id
	m.kind = kind
	m.role = String(row.get("role", "civilian"))
	m.melee = weapon if weapon != "" else String(row.get("melee", "fists"))
	m.ranged = bool(row.get("ranged", false))
	m.target = target
	m.hostile = target != "" and m.role == "thug"
	m.orbit = 1.0 if rng.randf() < 0.5 else -1.0
	m.flees = bool(row.get("flees", false))
	m.flee_gait = String(row.get("fleeGait", "run"))
	minds[id] = m
	core.add_fighter(id, String(row.get("core", "civilian")), m.melee)
	return m


func mind(id: String) -> Mind:
	return minds.get(id) as Mind


func place(id: String, x: float, z: float) -> void:
	pos[id] = Vector2(x, z)


func set_target(id: String, target: String) -> void:
	var m := mind(id)
	if m != null and m.role != "civilian":
		m.target = target
		m.hostile = target != ""


## The wanted level against target (the wanted core's number, P2-1147): cops are hostile at 1 and up.
func set_wanted(level: int, target: String = "player") -> void:
	wanted = level
	wanted_target = target


# ---- the tick ----------------------------------------------------------------------------------------------------

func tick() -> void:
	Events.read_core(self)
	_asks.clear()
	for id: String in minds:
		_think(minds[id] as Mind)
	_grant()


func _think(m: Mind) -> void:
	m.steer = Vector2.ZERO
	var f := core.fighter(m.id)
	if f == null:
		return
	if f.phase == "out" or f.phase == "down":
		_to(m, "down")
		return
	if f.phase == "stagger" or f.phase == "stun":
		_to(m, "staggered")
		return
	if m.state == "staggered" or m.state == "down":
		if m.role == "civilian":
			_panic(m, m.threat, true)
		elif m.broke_to != "":
			_to(m, m.broke_to)
		else:
			_alert(m)
	if m.role == "thug" and m.broke_to == "" and f.health <= float(data.get("breakShare", 0.3)) * f.max_health:
		m.broke_to = "surrender" if rng.randf() < float(data.get("surrenderChance", 0.5)) else "flee"
		_to(m, m.broke_to)
	if m.role == "civilian":
		_civilian(m)
	else:
		_fighter(m, f)
	_space(m)


func _civilian(m: Mind) -> void:
	var now := core.tick_now
	match m.state:
		"alert":
			if now >= m.until:
				var c: Dictionary = data.get("civilian", {})
				m.cower = rng.randf() < float(c.get("cowerChance", 0.35))
				m.until = now + _roll_ticks(c.get("cowerS" if m.cower else "fleeS", [6.0, 10.0]))
				_to(m, "flee")
		"flee":
			if now >= m.until:
				m.cower = false
				_to(m, "idle")
			elif not m.cower:
				m.steer = _away(m.id, m.threat) * _speed("run")
		_:
			_to(m, "idle")


func _fighter(m: Mind, f: Core.Fighter) -> void:
	if m.state == "surrender":
		return
	if m.flees:
		_suspect(m)
		if m.flees:
			return
	if m.state == "flee":
		m.steer = _away(m.id, _at(m.target)) * _speed(m.flee_gait)
		return
	if m.role == "cop":
		_cop_mode(m)
	var t := core.fighter(m.target) if m.target != "" else null
	if not m.hostile or t == null or t.phase == "out" or not pos.has(m.target) or not pos.has(m.id):
		_to(m, "idle")
		return
	var d := _dist(m.id, m.target)
	match m.state:
		"idle":
			if d <= float(data.get("sightM", 30.0)) and (not sight.is_valid() or bool(sight.call(m.id, m.target))):
				_alert(m)
		"alert":
			if core.tick_now >= m.until:
				_to(m, "approach")
		"attack":
			if quiet(m.id, m.target):
				_end_attack(m)
			elif m.ranged:
				_shoot(m, f, d)
			else:
				_swing(m, f, t, d)
		_:
			_keep(m, d)
			if core.tick_now >= m.rest_until and _may_attack(m, d) and not quiet(m.id, m.target):
				_asks.append(m)


## A suspect on the run: flee on sight, give up beyond loseM, turn and fight once cornered.
func _suspect(m: Mind) -> void:
	var s: Dictionary = data.get("suspect", {})
	if not m.hostile or core.fighter(m.target) == null or not pos.has(m.target) or not pos.has(m.id):
		_to(m, "idle")
		return
	var d := _dist(m.id, m.target)
	if m.state != "flee":
		if d > float(data.get("sightM", 30.0)):
			return
		m.corner_ticks = 0
		_to(m, "flee")
	if d > float(s.get("loseM", 80.0)):
		_to(m, "idle")
		return
	m.corner_ticks = m.corner_ticks + 1 if d <= float(s.get("cornerM", 1.8)) else 0
	if m.cornered or m.corner_ticks >= core.ticks(float(s.get("cornerS", 0.8))):
		m.flees = false
		m.cornered = false
		_alert(m)
		return
	m.steer = _away(m.id, _at(m.target)) * _speed(m.flee_gait)


## The caller's word that a fleeing suspect has nowhere left to run: it turns and fights.
func corner(id: String) -> void:
	var m := mind(id)
	if m != null and m.flees:
		m.cornered = true


## Cop: hostility from the wanted level (or a hit on it), lathi under pistolAt, the pistol at it or once shot at.
func _cop_mode(m: Mind) -> void:
	if wanted >= 1 and not m.provoked:
		m.target = wanted_target
		m.hostile = true
	elif wanted < 1 and not m.provoked:
		m.hostile = false
	m.ranged = wanted >= int(data.get("pistolAt", 3)) or m.shot_at
	var w := "pistol" if m.ranged else m.melee
	if core.fighter(m.id).weapon != w:
		core.set_weapon(m.id, w)


func _alert(m: Mind) -> void:
	m.until = core.tick_now + _roll_ticks(data.get("reactS", [0.3, 0.6]))
	_to(m, "alert")


## Where a free fighter moves before its turn: melee to the ring and round it, ranged into the keep band (the steer
## only while it attacks).
func _keep(m: Mind, d: float) -> void:
	var to := _dir(m.id, m.target)
	var side := Vector2(-to.y, to.x) * m.orbit
	if m.ranged:
		var p: Dictionary = data.get("pistol", {})
		var keep: Array = p.get("keepM", [8.0, 20.0])
		var comfort: Array = p.get("comfortM", [11.0, 16.0])
		if d > float(comfort[1]):
			_go(m, "approach")
			m.steer = to * _speed("run" if d > float(keep[1]) else "walk")
		elif d < float(comfort[0]):
			_go(m, "circle")
			m.steer = -to * _speed("run" if d < float(keep[0]) + 1.0 else "walk")
		else:
			_go(m, "circle")
			m.steer = side * _speed("walk")
		return
	var ring := float((data.get("melee", {}) as Dictionary).get("ringM", 3.0))
	if d > ring + 1.5:
		_go(m, "approach")
		m.steer = to * _speed("run")
	else:
		_go(m, "circle")
		m.steer = (side + to * clampf(d - ring, -1.0, 1.0)).normalized() * _speed("walk")


## The move state of a free fighter; an attacking one keeps its state (and its token).
func _go(m: Mind, state: String) -> void:
	if m.state != "attack":
		_to(m, state)


func _may_attack(m: Mind, d: float) -> bool:
	if m.ranged:
		var keep: Array = (data.get("pistol", {}) as Dictionary).get("keepM", [8.0, 20.0])
		return d >= float(keep[0]) and d <= float(keep[1])
	return d <= float((data.get("melee", {}) as Dictionary).get("ringM", 3.0)) + 2.0


# ---- tokens ------------------------------------------------------------------------------------------------------

## Quiet ground (P2-1165): id or its target stands in a no-combat zone (the core's places, combat_protect.gd).
func quiet(id: String, target: String) -> bool:
	for who: String in [id, target]:
		var f := core.fighter(who)
		if f != null and core.protect.zone_at(f.place) != "":
			return true
	return false


## Grants the free tokens of each target to the askers that waited longest (then fighter order).
func _grant() -> void:
	if _asks.is_empty():
		return
	var order := {}
	var i := 0
	for id: String in minds:
		order[id] = i
		i += 1
	_asks.sort_custom(func(a: Mind, b: Mind) -> bool:
		return a.since < b.since or (a.since == b.since and int(order[a.id]) < int(order[b.id])))
	var gap := core.ticks(float(data.get("attackGapS", 0.0)))
	for m in _asks:
		var held: Array = tokens.get(m.target, [])
		if held.size() >= int(data.get("tokens", 2)) or m.state == "attack" \
				or core.tick_now - int(_granted.get(m.target, -1000000)) < gap:
			continue
		_granted[m.target] = core.tick_now
		held.append(m.id)
		tokens[m.target] = held
		_emit("brain:token", {"id": m.id, "target": m.target, "take": true})
		_begin_attack(m)


func _begin_attack(m: Mind) -> void:
	var now := core.tick_now
	m.blocked_since = -1
	m.arresting = false
	if m.ranged:
		var p: Dictionary = data.get("pistol", {})
		var burst: Array = p.get("burst", [2, 4])
		m.shots_left = rng.randi_range(int(burst[0]), int(burst[1]))
		m.attack_until = now + core.ticks(float(p.get("attackMaxS", 4.0)))
	else:
		var me: Dictionary = data.get("melee", {})
		var presses: Array = me.get("presses", [1, 3])
		m.presses_left = rng.randi_range(int(presses[0]), int(presses[1]))
		m.attack_until = now + core.ticks(float(me.get("attackMaxS", 4.0)))
	_to(m, "attack")


func _end_attack(m: Mind) -> void:
	m.since = core.tick_now
	m.rest_until = core.tick_now + core.ticks(float(data.get("tokenRestS", 1.0)))
	_to(m, "circle")


func _release(m: Mind) -> void:
	for target: String in tokens:
		var held: Array = tokens[target]
		if held.has(m.id):
			held.erase(m.id)
			_emit("brain:token", {"id": m.id, "target": target, "take": false})
	if m.arresting:
		m.arresting = false
		_emit("brain:arrest", {"id": m.id, "target": m.target, "hold": false})


## Ends every open arrest (P2-1168, R-248: the wanted core's busted closes it): brain:arrest {hold false, ended true}.
func end_arrests() -> void:
	for id: String in minds:
		var m := minds[id] as Mind
		if m.arresting:
			m.arresting = false
			_emit("brain:arrest", {"id": m.id, "target": m.target, "hold": false, "ended": true})


## Who attacks target now (the token holders).
func attackers(target: String) -> Array:
	return (tokens.get(target, []) as Array).duplicate()


# ---- attacks -----------------------------------------------------------------------------------------------------

func _swing(m: Mind, f: Core.Fighter, t: Core.Fighter, d: float) -> void:
	var me: Dictionary = data.get("melee", {})
	var now := core.tick_now
	if m.role == "cop" and _may_arrest(m, t):
		if d > float(me.get("reachM", 1.6)):
			m.steer = _dir(m.id, m.target) * _speed("run")
		elif not m.arresting:
			m.arresting = true
			_emit("brain:arrest", {"id": m.id, "target": m.target, "hold": true})
		return
	if m.arresting:
		m.arresting = false
		_emit("brain:arrest", {"id": m.id, "target": m.target, "hold": false})
	if d > float(me.get("attackRangeM", 1.2)):
		m.steer = _dir(m.id, m.target) * _speed("run")
	if m.presses_left > 0 and d <= float(me.get("reachM", 1.6)) and (f.phase == "idle" or f.phase == "recovery"):
		if core.press(m.id, "attack", m.target):
			m.presses_left -= 1
			_aggro[m.id] = now
	if strikes and f.phase == "active" and d <= float(me.get("reachM", 1.6)):
		core.strike(m.id, m.target)
	if (m.presses_left <= 0 and f.phase == "idle") or now >= m.attack_until:
		_end_attack(m)


## A cop arrests a target that has not swung or fired for arrest.resistS; at wanted pistolAt or once shot at, never.
func _may_arrest(m: Mind, t: Core.Fighter) -> bool:
	if m.ranged or t.kind != "player":
		return false
	var resist := core.ticks(float((data.get("arrest", {}) as Dictionary).get("resistS", 3.0)))
	return core.tick_now - int(_aggro.get(m.target, -1000000)) > resist


func _shoot(m: Mind, f: Core.Fighter, d: float) -> void:
	var now := core.tick_now
	_keep(m, d)
	if line_check.is_valid() and bool(line_check.call(m.id, m.target)):
		if m.blocked_since < 0:
			m.blocked_since = now
		var to := _dir(m.id, m.target)
		m.steer = Vector2(-to.y, to.x) * m.orbit * _speed("walk")
		if now - m.blocked_since > core.ticks(float((data.get("pistol", {}) as Dictionary).get("blockedHoldS", 1.5))):
			_end_attack(m)
		return
	m.blocked_since = -1
	if f.rounds <= 0:
		core.reload(m.id)
	elif m.shots_left > 0 and f.reload_until == 0 and now >= f.next_shot_tick:
		var hit := rng.randf() < hit_chance(d)
		var zone := Aim.roll_zone(data, rng) if hit else "torso"
		var res := core.fire(m.id, m.target if hit else "", d, zone)
		if bool(res.get("fired", false)):
			m.shots_left -= 1
			_aggro[m.id] = now
	if (m.shots_left <= 0 and now >= f.next_shot_tick) or now >= m.attack_until:
		_end_attack(m)


## The chance one shot at distance d metres hits (game/combat/fighter_aim.gd).
func hit_chance(d: float) -> float:
	return Aim.hit_chance(data, d)


# ---- what happened (game/combat/fighter_events.gd) ---------------------------------------------------------

func _panic(m: Mind, from: Vector2, now_flee: bool) -> void:
	Events.panic(self, m, from, now_flee)


# ---- state -------------------------------------------------------------------------------------------------------

## Moves m to state; a civilian is never let into attack, and leaving attack gives the token back.
func _to(m: Mind, state: String) -> void:
	if state == m.state or (state == "attack" and m.role == "civilian"):
		return
	if m.state == "attack":
		_release(m)
	var from := m.state
	m.state = state
	_emit("brain:state", {"id": m.id, "state": state, "from": from})


## A plain snapshot for the debug hook and the tests.
func state(id: String) -> Dictionary:
	var m := mind(id)
	if m == null:
		return {}
	return {"id": id, "kind": m.kind, "state": m.state, "target": m.target, "hostile": m.hostile, "ranged": m.ranged,
		"weapon": core.fighter(id).weapon, "cower": m.cower, "arresting": m.arresting, "steer": m.steer, "flees": m.flees}


func steer(id: String) -> Vector2:
	var m := mind(id)
	return m.steer if m != null else Vector2.ZERO


## The way the body should face: its target while it fights, its way of travel otherwise.
func face(id: String) -> Vector2:
	var m := mind(id)
	if m == null:
		return Vector2.ZERO
	if m.role != "civilian" and m.hostile and m.state != "flee" and pos.has(m.target):
		return _dir(id, m.target)
	return m.steer.normalized()


func cowering(id: String) -> bool:
	var m := mind(id)
	return m != null and m.state == "flee" and m.cower


# ---- helpers -----------------------------------------------------------------------------------------------------

## Keeps fighters of a side spaceM apart (a push away from each near body, added to the steer).
func _space(m: Mind) -> void:
	if m.state == "flee" or m.state == "surrender" or not pos.has(m.id):
		return
	var space := float(data.get("spaceM", 1.1))
	var me: Vector2 = pos[m.id]
	for id: String in pos:
		if id == m.id:
			continue
		var off: Vector2 = me - (pos[id] as Vector2)
		var l := off.length()
		if l < space and l > 0.0001:
			m.steer += off / l * _speed("walk") * (space - l) / space


func _at(id: String) -> Vector2:
	return pos.get(id, Vector2.ZERO)


func _dist(a: String, b: String) -> float:
	return _at(a).distance_to(_at(b))


func _dir(a: String, b: String) -> Vector2:
	var v := _at(b) - _at(a)
	return v.normalized() if v.length() > 0.0001 else Vector2.ZERO


func _away(id: String, from: Vector2) -> Vector2:
	var v := _at(id) - from
	return v.normalized() if v.length() > 0.0001 else Vector2(1, 0)


func _speed(gait: String) -> float:
	return float((data.get("speeds", {}) as Dictionary).get(gait, 1.6))


func _roll_ticks(pair: Variant) -> int:
	var p: Array = pair if pair is Array else [0.5, 0.5]
	return core.ticks(rng.randf_range(float(p[0]), float(p[1])))


func _emit(type: String, d: Dictionary) -> void:
	d["tick"] = core.tick_now
	events.append({"type": type, "data": d})
	if sink.is_valid():
		sink.call(type, d)


# ---- data validation ----------------------------------------------------------------------------------------------

## Every rule combat.json "brain" breaks, named by its path; empty when it is sound (game/combat/combat_rules.gd).
static func validate(rules: Dictionary) -> Array[String]:
	return Rules.validate_brain(rules)
