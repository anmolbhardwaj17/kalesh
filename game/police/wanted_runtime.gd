## Wanted in play (P2-1166, GAME.md "Police and wanted"): the wanted rules core (police/wanted_core.gd, wanted.json) on
## the sim clock, fed by what the city sees. One per scene, in the group "wanted_runtime"; of(tree, parent) finds or makes
## it (the player's fighter makes it, combat/player_fighter.gd setup).
## Each sim tick: every police unit looks for the player, the core ticks with {player (its place every tick: knowledge
## P2-1147), seen_by (the units that see the player), in_vehicle}, and the wanted corner gets the live level through
## Hud.set_wanted when it changes.
## Police units: the fighters of kind officer (combat/fighter_pool.gd, not down or out; eye 1.6 m over the feet, facing
## the body's heading) and every node in the group "police_unit" (the police marks of a mission car,
## missions/actors/police_marks.gd; eye 1.4 m over the car's ground, facing its -Z).
## Sight (sees()): within SIGHT_M (40 m), inside a CONE_DEG (120 degree) view cone round the unit's facing (flat), and a
## ray from the unit's eye to the player's head (1.6 m over the feet) or, driving, the vehicle's roof (1.5 m) that meets
## no world or vehicle body (layers 1 and 2; people never block it; the unit's own car and the player's are left out).
## Crimes (each a report_crime event of wanted_core.gd, from the combat host's events, combat_host.gd listeners):
##   assault       the player's landed melee hit on a fighter that did not attack first (no swing and no hit on the
##                 player from it yet), or any fight of the player's while a police unit sees the player; one per
##                 incident whoever the victims (P2-1169; a new one after ASSAULT_REPEAT_S without an assault hit)
##   police_hurt   the player's landed hit on an officer (the officer saw it: at least 3), one per incident too
##   civilian_hurt and civilian_killed   the core's own crime:report (combat_protect.gd), with seen_by_police from the
##                 core's witness callable (this runtime's sight)
##   shot_public   the player's shot (combat:shot): heard at once (wanted_core.gd `heard`: raises without a SEEN state
##                 unless a unit sees the player), near_police when any unit stands within SIGHT_M (+2, else +1)
## Witness calls come with the witness task (P2-1182): no event here names witnesses yet. P2-1170: the core gets the
## player's fighter health (0: wasted); the outcome is played by `wake` (police/wanted_wake.gd, a child stepped after
## the core): the card, the fade, the wake pin, the money and the autosave, or the mission's fail inside a mission.
## P2-1168: busted. Each tick the core gets officer_m (the nearest officer unit's flat distance; none while the player
## stands in a no-combat zone), stopped (the player on foot under busted.stoppedMS) and down (the player's fighter
## down); bust_info() keeps the count's start, the busted tick and the seconds held. The foot police (foot_police.gd, a
## child) are stepped after the core's tick; last_seen is the player's place when a unit last saw him or a crime of his
## was reported (where the officers go when nobody sees him).
## HUD (hud_state()): level, searching (state SEARCHING: the stars blink) and the known chips: face and clothes once a
## unit has seen the player during this level, vehicle when seen driving.
## Respect rule: police are people doing a job; the force is invented (wanted.json names).
extends Node

const Core := preload("res://police/wanted_core.gd")
const Foot := preload("res://police/foot_police.gd")
const Wake := preload("res://police/wanted_wake.gd")
const SIGHT_M := 40.0
const CONE_DEG := 120.0
const EYE_M := 1.6
const CAR_EYE_M := 1.4
const HEAD_M := 1.6
const ROOF_M := 1.5
const RAY_MASK := 1 | 2
const ASSAULT_REPEAT_S := 10.0
const PLAYER := "player"

var core: Core
var host: Node = null
## The last units seen this tick: [{id, kind, eye, fwd, d}] and the ids that see the player.
var units: Array[Dictionary] = []
var seen_by: Array = []
## Fighter ids that swung at or hit the player (they attacked first).
var attackers := {}
## "<kind>|<victim>" -> sim seconds of the last counted hit (one crime per incident).
var _incident := {}
var known := {}
var crimes: Array[Dictionary] = []
var tick_us := 0
var _t := 0.0
var _hud_last := {}
var _connected := false
var foot: Node = null
var wake: Node = null
## The player's feet when a unit last saw him or a crime was reported (world metres).
var last_seen := Vector3.INF
## The busted count: {startT (the sim time it began, -1 none), heldS, bustedT, bustedHeldS, bustedTicks, last (the last
## count that ended without a bust: {startT, endT, heldS}), events (wanted:busted sent on GameEvents)}.
var bust := {"startT": -1.0, "heldS": 0.0, "bustedT": -1.0, "bustedHeldS": 0.0, "bustedTicks": 0, "last": {}}
var _hold_ticks := 0


static func of(tree: SceneTree, parent: Node) -> Node:
	var r: Node = tree.get_first_node_in_group("wanted_runtime") if tree != null else null
	if r != null:
		return r
	r = load("res://police/wanted_runtime.gd").new()
	r.name = "WantedRuntime"
	parent.add_child(r)
	return r


func _init() -> void:
	core = Core.new()
	core.sink = _on_wanted


func _ready() -> void:
	add_to_group("wanted_runtime")
	if foot == null:
		foot = Foot.new()
		foot.setup(self, core.data)
		add_child(foot)
	if wake == null:
		wake = Wake.new()
		wake.name = "Wake"
		wake.setup(self)
		add_child(wake)
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and not _connected:
		clock.sim_tick.connect(step)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(step)
		_connected = false
	remove_from_group("wanted_runtime")


## Joins the combat host: its events come here and the core asks this runtime who saw a crime.
func attach(h: Node) -> void:
	if h == null or host == h:
		return
	host = h
	if "listeners" in h:
		h.listeners.append(_on_combat)
	h.core.witness = _witness


func reset() -> void:
	core.reset()
	last_seen = Vector3.INF
	bust = {"startT": -1.0, "heldS": 0.0, "bustedT": -1.0, "bustedHeldS": 0.0, "bustedTicks": 0, "last": {}}
	_hold_ticks = 0
	if foot != null:
		foot.reset()
	if wake != null:
		wake.reset()
	attackers.clear()
	_incident.clear()
	known.clear()
	crimes.clear()
	_hud_last = {}
	_push_hud()


# ---- pure parts --------------------------------------------------------------------------------------------------

## A unit at eye facing fwd can see target (the cone and the distance; the ray is the caller's).
static func in_view(eye: Vector3, fwd: Vector3, target: Vector3, range_m: float = SIGHT_M, cone_deg: float = CONE_DEG) -> bool:
	var d := Vector2(target.x - eye.x, target.z - eye.z)
	if d.length() > range_m:
		return false
	var f := Vector2(fwd.x, fwd.z)
	if d.length() < 0.05 or f.length() < 0.001:
		return true
	return rad_to_deg(absf(f.angle_to(d))) <= cone_deg * 0.5 + 0.001


## The compass heading's facing (heading 0 north, -Z; east +X).
static func facing(heading: float) -> Vector3:
	return Vector3(sin(heading), 0.0, -cos(heading))


## The crime kind a player's landed hit on victim sends, or "": officer -> police_hurt; a fighter that attacked first ->
## nothing unless police see the fight; civilians and children are the core's own crime (combat_protect.gd).
## The key of a hit's incident (P2-1169): assault is one per incident whoever the victims (a brawl with three thugs in
## an officer's sight is assault +1, GAME.md "Police and wanted", not +3); police_hurt stays one per officer.
static func incident_key(crime: String, victim: String) -> String:
	return crime if crime == "assault" else crime + "|" + victim


static func hit_crime(victim_kind: String, attacked_first: bool, police_see: bool) -> String:
	if victim_kind in ["civilian", "child"]:
		return ""
	if victim_kind == "officer":
		return "police_hurt"
	if not attacked_first or police_see:
		return "assault"
	return ""


## The wanted corner's state (Hud.set_wanted) for a level, a core state and the known flags.
static func hud_state(level: int, state: String, flags: Dictionary) -> Dictionary:
	var k: Array = []
	if level > 0:
		for id: String in ["witnesses", "clothes", "face", "vehicle"]:
			if bool(flags.get(id, false)):
				k.append(id)
	return {"level": level, "searching": level > 0 and state == Core.SEARCHING, "known": k}


# ---- the tick ----------------------------------------------------------------------------------------------------

func step(dt: float) -> void:
	var t0 := Time.get_ticks_usec()
	_t += dt
	if host == null or not is_instance_valid(host):
		host = null
		attach(get_tree().get_first_node_in_group("combat_host"))
	if host != null and core.frame == null and host.get("frame") != null:
		core.frame = host.frame
	var me := _player()
	var s := {}
	if not me.is_empty():
		s["player"] = _place(me.feet)
		s["in_vehicle"] = me.driving
	_look(me)
	s["seen_by"] = seen_by.duplicate()
	if not me.is_empty():
		if not seen_by.is_empty():
			last_seen = me.feet
		_busted_inputs(me, s)
	if not seen_by.is_empty() and core.level() > 0:
		known["face"] = true
		known["clothes"] = true
		if bool(me.get("driving", false)):
			known["vehicle"] = true
	var had_outcome := not core.outcome().is_empty()
	core.tick(dt, s)
	if not had_outcome:
		_count_bust(dt)
	if core.level() == 0:
		known.clear()
	if foot != null:
		foot.step(dt, me, core)
	if wake != null:
		wake.step(dt, _t)
	_push_hud()
	tick_us = Time.get_ticks_usec() - t0


## {feet, head, driving, rids} of the player, empty when none.
func _player() -> Dictionary:
	var pm: Node = get_tree().get_first_node_in_group("player_mode")
	var rids: Array[RID] = []
	if pm != null and str(pm.get("mode")) != "foot" and pm.get("vehicle") is Node3D:
		var v: Node3D = pm.vehicle
		if v is CollisionObject3D:
			rids.append((v as CollisionObject3D).get_rid())
		var ch: Variant = pm.get("character")
		if ch is CollisionObject3D:
			rids.append((ch as CollisionObject3D).get_rid())
		return {"feet": v.global_position, "head": v.global_position + Vector3.UP * ROOF_M, "driving": true, "rids": rids,
			"speed": 0.0}
	var c: Node3D = pm.get("character") if pm != null and pm.get("character") is Node3D else null
	if c == null:
		c = get_tree().get_first_node_in_group("player") as Node3D
	if c == null:
		return {}
	if c is CollisionObject3D:
		rids.append((c as CollisionObject3D).get_rid())
	var sp := 0.0
	if c is CharacterBody3D:
		sp = Vector2((c as CharacterBody3D).velocity.x, (c as CharacterBody3D).velocity.z).length()
	return {"feet": c.global_position, "head": c.global_position + Vector3.UP * HEAD_M, "driving": false, "rids": rids,
		"speed": sp}


func _place(p: Vector3) -> Dictionary:
	var fr: RefCounted = core.frame
	if fr != null:
		var b: Dictionary = fr.world_to_block("centre", p.x, p.z)
		return {"block": "centre", "x": float(b.x), "z": float(b.z)}
	return {"block": "", "x": p.x, "z": p.z}


## Every police unit this tick and the ones that see the player.
func _look(me: Dictionary) -> void:
	units.clear()
	seen_by = []
	var pool: Node = get_tree().get_first_node_in_group("fighter_pool")
	if pool != null and host != null:
		for id: String in pool.actors:
			var a: Node = pool.actors[id]
			var b: Node3D = host.body(id)
			var f: Object = host.core.fighter(id)
			if a == null or not is_instance_valid(a) or str(a.get("kind")) != "officer" or b == null:
				continue
			if f != null and str(f.phase) in ["down", "out"]:
				continue
			var h: float = float(b.get("heading")) if "heading" in b else 0.0
			units.append({"id": id, "kind": "officer", "eye": b.global_position + Vector3.UP * EYE_M, "fwd": facing(h),
				"skip": []})
	for n: Node in get_tree().get_nodes_in_group("police_unit"):
		var m := n as Node3D
		if m == null or not m.is_visible_in_tree():
			continue
		var skip: Array[RID] = []
		var up: Node = m.get_parent()
		while up != null and not up is CollisionObject3D:
			up = up.get_parent()
		if up != null:
			skip.append((up as CollisionObject3D).get_rid())
		var fwd := -m.global_basis.z
		units.append({"id": "car:%d" % m.get_instance_id(), "kind": "car", "eye": m.global_position + m.global_basis.y.normalized() * CAR_EYE_M,
			"fwd": Vector3(fwd.x, 0.0, fwd.z), "skip": skip})
	if me.is_empty():
		return
	var space := get_viewport().world_3d.direct_space_state if is_inside_tree() else null
	for u: Dictionary in units:
		u["d"] = snappedf(Vector2(me.head.x - u.eye.x, me.head.z - u.eye.z).length(), 0.01)
		u["sees"] = false
		if not in_view(u.eye, u.fwd, me.head):
			continue
		if space != null:
			var q := PhysicsRayQueryParameters3D.create(u.eye, me.head, RAY_MASK)
			var ex: Array[RID] = []
			ex.append_array(me.rids)
			for r: RID in u.skip:
				ex.append(r)
			q.exclude = ex
			var hit := space.intersect_ray(q)
			if not hit.is_empty():
				u["blocked"] = str((hit.collider as Node).name) if hit.get("collider") is Node else "?"
				continue
		u["sees"] = true
		seen_by.append(u.id)


## The busted inputs of the core (P2-1168): officer_m, stopped and down.
func _busted_inputs(me: Dictionary, s: Dictionary) -> void:
	var b: Dictionary = core.data.get("busted", {})
	s["stopped"] = not bool(me.driving) and float(me.get("speed", 0.0)) < float(b.get("stoppedMS", 0.5))
	var pf: Object = host.core.fighter(PLAYER) if host != null else null
	s["down"] = pf != null and str(pf.phase) == "down"
	if pf != null:
		s["health"] = float(pf.health)
	var quiet: bool = host != null and host.core.protect.zone_at(_place(me.feet)) != ""
	var best := INF
	for u: Dictionary in units:
		if str(u.kind) == "officer":
			best = minf(best, float(u.get("d", INF)))
	s["officer_m"] = INF if quiet else best
	s["quiet"] = quiet


## Keeps the busted count's start, its end without a bust and the bust itself (bust_info()).
func _count_bust(dt: float) -> void:
	var h: float = core.hold()
	var busted: bool = not core.outcome().is_empty() and str(core.outcome().get("kind", "")) == "busted"
	if h > 0.0 or busted:
		if float(bust.startT) < 0.0:
			bust.startT = snappedf(_t - dt, 0.0001)
			_hold_ticks = 0
		_hold_ticks += 1
		bust.heldS = snappedf(h, 0.0001)
	elif float(bust.startT) >= 0.0:
		bust.last = {"startT": bust.startT, "endT": snappedf(_t, 0.0001), "heldS": bust.heldS, "ticks": _hold_ticks}
		bust.startT = -1.0
		bust.heldS = 0.0
	if busted:
		bust.bustedT = snappedf(_t, 0.0001)
		bust.bustedHeldS = snappedf(h, 0.0001)
		bust.bustedTicks = _hold_ticks


## The player's place when last seen, world x and z (the player's own place when never seen).
func last_seen_xz() -> Vector2:
	if last_seen == Vector3.INF:
		var me := _player()
		return Vector2(me.feet.x, me.feet.z) if not me.is_empty() else Vector2.ZERO
	return Vector2(last_seen.x, last_seen.z)


## The nearest police unit's distance to the player (INF when none).
func nearest_unit_m() -> float:
	var best := INF
	for u: Dictionary in units:
		best = minf(best, float(u.get("d", INF)))
	return best


# ---- crimes ------------------------------------------------------------------------------------------------------

func _witness(_by: String, _victim: String, _place: Dictionary) -> Dictionary:
	return {"seen_by_police": not seen_by.is_empty(), "witnesses": []}


func _on_combat(type: String, d: Dictionary) -> void:
	match type:
		"combat:move":
			var id := str(d.get("id", ""))
			if id != PLAYER and _targets_player(id):
				attackers[id] = true
		"combat:hit":
			var by := str(d.get("by", ""))
			var victim := str(d.get("id", ""))
			if victim == PLAYER and by != "":
				attackers[by] = true
			elif by == PLAYER and victim != PLAYER:
				_player_hit(victim, d)
		"combat:shot":
			var sid := str(d.get("id", ""))
			if sid != PLAYER and foot != null and _is_officer(sid):
				foot.on_officer_shot(core.level())
			if sid == PLAYER:
				_report({"kind": "shot_public", "heard": true, "near_police": nearest_unit_m() <= SIGHT_M})
		"crime:report":
			if str(d.get("by", "")) == PLAYER:
				_report(d.duplicate(true))


func _is_officer(id: String) -> bool:
	var pool: Node = get_tree().get_first_node_in_group("fighter_pool") if is_inside_tree() else null
	var a: Node = pool.actors.get(id) if pool != null and id != PLAYER else null
	return a != null and is_instance_valid(a) and str(a.get("kind")) == "officer"


func _targets_player(id: String) -> bool:
	var a: Node = host.actors.get(id) if host != null else null
	if a == null or not is_instance_valid(a) or not a.has_method("target"):
		return true
	return str(a.target()) == PLAYER


func _player_hit(victim: String, _d: Dictionary) -> void:
	var f: Object = host.core.fighter(victim) if host != null else null
	var kind := str(f.kind) if f != null else ""
	var pool: Node = get_tree().get_first_node_in_group("fighter_pool")
	var a: Node = pool.actors.get(victim) if pool != null else null
	if a != null and is_instance_valid(a) and str(a.get("kind")) == "officer":
		kind = "officer"
	var crime := hit_crime(kind, attackers.has(victim), not seen_by.is_empty())
	if crime == "":
		return
	var key := incident_key(crime, victim)
	var fresh := not _incident.has(key) or _t - float(_incident[key]) > ASSAULT_REPEAT_S
	_incident[key] = _t
	if not fresh:
		return
	_report({"kind": crime, "seen_by_police": crime == "police_hurt" or not seen_by.is_empty(), "victim": victim})


func _report(ev: Dictionary) -> void:
	var me := _player()
	if not ev.has("place") and not me.is_empty():
		ev["place"] = _place(me.feet)
	if not me.is_empty():
		last_seen = me.feet
	ev["by"] = PLAYER
	if not ev.has("witnesses"):
		ev["witnesses"] = []
	if not ev.has("seen_by_police"):
		ev["seen_by_police"] = not seen_by.is_empty()
	var before := core.level()
	var up := core.report_crime(ev)
	if bool(ev.seen_by_police) and core.level() > 0:
		known["face"] = true
		known["clothes"] = true
	crimes.append({"kind": str(ev.kind), "t": snappedf(_t, 0.001), "seen": bool(ev.seen_by_police),
		"near": bool(ev.get("near_police", false)), "from": before, "to": core.level(), "up": up,
		"victim": str(ev.get("victim", ""))})
	while crimes.size() > 32:
		crimes.pop_front()
	_push_hud()


func _on_wanted(type: String, d: Dictionary) -> void:
	if type == "wanted:busted" and foot != null:
		foot.on_busted()
	var ev: Node = get_node_or_null("/root/GameEvents") if is_inside_tree() else null
	if ev != null:
		ev.emit_event(type, d.duplicate(true))
		if type == "wanted:busted":
			bust.events = int(bust.get("events", 0)) + 1


func _push_hud() -> void:
	var st := hud_state(core.level(), core.state(), known)
	if st == _hud_last:
		return
	_hud_last = st
	var hud: Node = get_node_or_null("/root/Hud") if is_inside_tree() else null
	if hud != null and hud.has_method("set_wanted"):
		hud.set_wanted(st)


## state().wanted and wanted('info'): {level, state, circle {centre, radius, unseen, clearLeft}, escapeLeft,
## pendingCalls, seenBy, units, crimes, hud, known, tickUs}.
func info() -> Dictionary:
	var c := core.circle()
	var circle = null
	if not c.is_empty():
		circle = {"centre": c.centre, "radius": c.radius, "unseen": snappedf(float(c.unseen), 0.001),
			"clearLeft": snappedf(float(c.clear_left), 0.001)}
	var us: Array = []
	for u: Dictionary in units:
		us.append({"id": u.id, "kind": u.kind, "d": u.get("d", null), "sees": u.get("sees", false),
			"blocked": u.get("blocked", ""), "eye": [snappedf(u.eye.x, 0.01), snappedf(u.eye.y, 0.01), snappedf(u.eye.z, 0.01)]})
	return {"level": core.level(), "state": core.state(), "circle": circle,
		"escapeLeft": circle.clearLeft if circle != null else null, "pendingCalls": core.pending_calls(),
		"seenBy": seen_by.duplicate(), "units": us, "crimes": crimes.duplicate(true), "hud": _hud_last.duplicate(true),
		"known": known.keys(), "t": snappedf(_t, 0.001), "tickUs": tick_us, "bust": bust.duplicate(true),
		"holdS": snappedf(core.hold(), 0.0001), "outcome": core.outcome(),
		"footUs": foot.tick_us if foot != null else 0, "wake": wake.info() if wake != null else {}}
