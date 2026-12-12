## The combat world in play (P2-1162): one combat rules core (combat_core.gd) for the scene, the bodies of its fighters
## and the controllers that drive them (the player's player_fighter.gd; the training dummy; the enemy fighters of the
## next task). Steps on SimClock.sim_tick (step(dt) from tests): every controller's before(dt) (input, presses, the
## lunge), every fighter's place in block metres (core.set_place, so the no-combat zones work; WorldFrame.world_to_block
## of the streamed city, plain world metres in block "" where there is no frame, so no zone matches), the core's tick,
## then the strikes and every controller's after(dt).
## A strike: a fighter whose melee move is active strikes on the move's contact tick (the tick of its clip where the
## striking hand is furthest forward, combat.json; the first active tick at or after it), at its controller's target
## when that stands within reach (player.reachM) and the arc (player.arcDeg) in front, else at the nearest fighter
## there. The hit goes to both controllers (on_hit) with the hit tick and the contact tick, and is kept in `hits`.
## Events of the core go to GameEvents (combat:*) and to every controller (on_event).
## P2-1163: thinkers (the enemy fighters' pool, combat/fighter_pool.gd: think(dt)) run after the core's tick and before
## the strikes; a controller with only_target true strikes its own target or nothing (an enemy never hits an ally that
## stands in its arc); attach() joins a body whose core fighter exists already (the brain added it).
## P2-1166: listeners get every core event after the controllers (the wanted runtime's crimes).
## In the group "combat_host"; of(tree, parent) finds it or makes it under parent.
extends Node

const Core := preload("res://combat/combat_core.gd")

## The fewest hits kept for the hook (the newest last).
const KEEP_HITS := 32

var core: Core
var rules: Dictionary = {}
## Fighter id -> its body (an on_foot.gd character) and its controller (a Node with before, after, on_hit, on_event
## and target()).
var bodies := {}
var actors := {}
## Fighter id -> the core tick its current melee move started.
var move_start := {}
## The hits landed or refused at a contact: {by, target, move, damage, blocked, landed, reason, hitTick, contactTick,
## animTick (the striker's action slot tick then), health, t}.
var hits: Array[Dictionary] = []
## The world frame of the streamed city (null on the course).
var frame: RefCounted = null
## Nodes with think(dt), run each step after the core's tick (P2-1163).
var thinkers: Array[Node] = []
var step_us := 0
## Callables(type, data) that get every core event too (P2-1166: the wanted runtime, police/wanted_runtime.gd).
var listeners: Array[Callable] = []
var _connected := false


static func of(tree: SceneTree, parent: Node) -> Node:
	var h: Node = tree.get_first_node_in_group("combat_host") if tree != null else null
	if h != null:
		return h
	h = load("res://combat/combat_host.gd").new()
	h.name = "CombatHost"
	parent.add_child(h)
	return h


func _init() -> void:
	rules = Core.load_rules()
	core = Core.new(rules)
	core.sink = _on_core_event


func _ready() -> void:
	add_to_group("combat_host")
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and not _connected:
		clock.sim_tick.connect(step)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(step)
		_connected = false
	remove_from_group("combat_host")


## A section of combat.json ({} when missing).
func section(key: String) -> Dictionary:
	return rules.get(key, {})


func join(id: String, kind: String, body: Node3D, actor: Node, weapon: String = "fists") -> void:
	core.add_fighter(id, kind, weapon)
	bodies[id] = body
	actors[id] = actor


## A body and its controller for a fighter the core has already (the fighter brain adds its own).
func attach(id: String, body: Node3D, actor: Node) -> void:
	bodies[id] = body
	actors[id] = actor


func leave(id: String) -> void:
	bodies.erase(id)
	actors.erase(id)
	move_start.erase(id)
	core.fighters.erase(id)
	core.locks.erase(id)


func body(id: String) -> Node3D:
	var b: Variant = bodies.get(id)
	return b as Node3D if b != null and is_instance_valid(b) else null


func step(_dt: float) -> void:
	var t0 := Time.get_ticks_usec()
	for id: String in actors.keys():
		var a: Node = actors[id]
		if is_instance_valid(a):
			a.before(_dt)
	_places()
	core.tick()
	for th: Node in thinkers:
		if is_instance_valid(th):
			th.think(_dt)
	for id: String in actors.keys():
		_strike(id)
	for id: String in actors.keys():
		var a: Node = actors[id]
		if is_instance_valid(a):
			a.after(_dt)
	step_us = Time.get_ticks_usec() - t0


func _places() -> void:
	if frame == null:
		var ws: Node = get_tree().get_first_node_in_group("world_stream") if is_inside_tree() else null
		if ws != null and "frame" in ws:
			frame = ws.get("frame")
	for id: String in bodies:
		var b := body(id)
		if b == null:
			continue
		var p := b.global_position
		if frame != null:
			var bm: Dictionary = frame.world_to_block("centre", p.x, p.z)
			core.set_place(id, float(bm.x), float(bm.z), "centre")
		else:
			core.set_place(id, p.x, p.z, "")


## The tick a move's blow lands, counted from its start: its contact, else the middle of its active window.
static func contact_of(m: Dictionary) -> int:
	if m.has("contact"):
		return int(m.contact)
	return Core.windup_of(m) + int(m.get("active", 1)) / 2


func _strike(id: String) -> void:
	var f := core.fighter(id)
	if f == null or f.phase != "active" or not move_start.has(id):
		return
	var m := core._move(f)
	var elapsed: int = core.tick_now - int(move_start[id])
	var c := contact_of(m)
	if elapsed < c or not f.struck.is_empty():
		return
	var a: Node = actors.get(id)
	var want := str(a.target()) if a != null and is_instance_valid(a) and a.has_method("target") else ""
	var to := reach_pick(id, want)
	if to != want and a != null and is_instance_valid(a) and a.get("only_target") == true:
		to = ""
	if to == "":
		# a swing at the air: the move goes on, nothing is struck (once per move)
		f.struck["-"] = true
		_keep({"by": id, "target": "", "move": String(m.get("id", "")), "landed": false, "reason": "air", "damage": 0.0,
			"hitTick": elapsed, "contactTick": c, "animTick": _anim_tick(id)})
		return
	var res := core.strike(id, to)
	var rec := {"by": id, "target": to, "move": String(m.get("id", "")), "landed": bool(res.get("landed", false)),
		"reason": str(res.get("reason", "")), "damage": float(res.get("damage", 0.0)), "blocked": bool(res.get("blocked", false)),
		"knockdown": bool(res.get("knockdown", false)), "stagger": bool(res.get("stagger", false)),
		"hitTick": elapsed, "contactTick": c, "animTick": _anim_tick(id), "health": core.fighter(to).health if core.fighter(to) != null else 0.0}
	_keep(rec)
	for who: String in [id, to]:
		var ac: Node = actors.get(who)
		if ac != null and is_instance_valid(ac):
			ac.on_hit(rec)


func _keep(rec: Dictionary) -> void:
	var clock: Node = get_node_or_null("/root/SimClock") if is_inside_tree() else null
	rec["t"] = snappedf(float(clock.t), 0.0001) if clock != null else 0.0
	rec["tick"] = core.tick_now
	hits.append(rec)
	while hits.size() > KEEP_HITS:
		hits.pop_front()


func _anim_tick(id: String) -> int:
	var b := body(id)
	var h: Variant = b.get("humanoid") if b != null else null
	if h == null or (h as Node).get("layers") == null or h.layers.actions == null:
		return -1
	return int(h.layers.actions.ticks)


## The fighter `id` strikes now: `want` when it stands within reach and the arc in front of id's body, else the nearest
## other fighter there that is not out ("" when none).
func reach_pick(id: String, want: String) -> String:
	var b := body(id)
	if b == null:
		return ""
	var pm: Dictionary = section("player")
	var reach := float(pm.get("reachM", 1.6))
	var arc := deg_to_rad(float(pm.get("arcDeg", 60.0)))
	var h: float = float(b.get("heading")) if "heading" in b else 0.0
	var best := ""
	var best_d := INF
	for other: String in bodies:
		if other == id:
			continue
		var ob := body(other)
		var of := core.fighter(other)
		if ob == null or of == null or of.phase == "out":
			continue
		var d := Vector2(ob.global_position.x - b.global_position.x, ob.global_position.z - b.global_position.z)
		if d.length() > reach or (d.length() > 0.05 and absf(wrapf(atan2(d.x, -d.y) - h, -PI, PI)) > arc):
			continue
		if other == want:
			return want
		if d.length() < best_d:
			best_d = d.length()
			best = other
	return best


func _on_core_event(type: String, d: Dictionary) -> void:
	if type == "combat:move":
		move_start[str(d.get("id", ""))] = core.tick_now
	var ev: Node = get_node_or_null("/root/GameEvents") if is_inside_tree() else null
	if ev != null:
		ev.emit_event(type, d.duplicate())
	for id: String in actors.keys():
		var a: Node = actors[id]
		if is_instance_valid(a):
			a.on_event(type, d)
	for l: Callable in listeners:
		if l.is_valid():
			l.call(type, d)


func info() -> Dictionary:
	var out := {"tick": core.tick_now, "stepUs": step_us, "fighters": {}, "hits": hits.duplicate(true)}
	for id: String in core.fighters:
		out.fighters[id] = core.state(id)
	return out
