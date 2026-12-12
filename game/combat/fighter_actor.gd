## The body of one enemy fighter in play (P2-1163, GAME.md "Combat and on foot", pillar "Filmi, never cheap"). Made by
## the pool (combat/fighter_pool.gd), which thinks for it with the fighter brain and hands it a steer each tick.
## Body: an on_foot.gd character that is not the player (a CharacterBody3D capsule with ground follow and the kerb
## step-up, colliding with the world, vehicles and the other characters: the player and the other fighters), drawn as
## a lead body with the full body action slot (P2-1160) under a tint of its role. A stand-in: the thug and officer looks
## are refine work (DEFERRED.md "Thug and officer looks").
## Each tick drive() turns the brain's steer (m/s on the ground) and facing into the body's fight_hold (its foot motor
## moves it); it stands still through its own swing, a stagger, a knockdown and a surrender. Its stance follows the
## brain's state: the locomotion while it runs in, flees or idles; the guard while it circles or attacks; the block
## held as the surrender's hands up (a stand-in). The core's events play the moves: the fist combo (a lathi swing shows
## the hook, its backswing the cross, until the lathi set lands), the front hit, the side hit on a stagger, the
## knockdown and get up, and a knockdown when out. It carries the Takedown prompt (takedown_prompt.gd).
extends Node

const Moves := preload("res://combat/combat_moves.gd")
const OnFoot := preload("res://characters/on_foot.gd")
const Prompt := preload("res://combat/takedown_prompt.gd")
## Moves of a weapon with no clip of their own -> the fist clip that stands in.
const STAND_IN := {"swing": "hook", "backswing": "cross"}
## Core phases the body stands in.
const STILL := ["windup", "active", "recovery", "stagger", "stun", "down", "out", "dodge", "dodge_recovery"]
const GUARD_STATES := ["alert", "circle", "attack"]
## One tinted material per source material and tint, shared by every fighter that wears it.
static var _tinted := {}

var pool: Node
var host: Node
var id := ""
## thug, officer or suspect.
var kind := ""
var body: CharacterBody3D
## The combat host strikes only this fighter's own target (never an ally in its arc).
var only_target := true
var _phase_was := "idle"
var _state_was := ""
var _taken := false


func setup(p: Node, fighter_id: String, kind_name: String, world: Node3D, x: float, z: float, heading: float,
		look: String, tint: Color) -> void:
	pool = p
	host = p.host
	id = fighter_id
	kind = kind_name
	name = "Fighter_" + id
	body = OnFoot.new()
	body.name = "Body_" + id
	body.is_player = false
	body.look = look
	body.foot_ik = 0
	world.add_child(body)
	body.collision_mask = OnFoot.MASK | OnFoot.LAYER
	body.place(x, z, heading)
	world.add_child(self)
	_tint(tint)
	var pr := Prompt.new()
	pr.setup(host, id)
	body.add_child(pr)
	host.attach(id, body, self)


func remove() -> void:
	host.leave(id)
	if is_instance_valid(body):
		body.queue_free()
	queue_free()


## The role's tint over the lead body's own colours (each mesh level's material, multiplied).
func _tint(c: Color) -> void:
	var h: Node = body.humanoid
	if h == null:
		return
	for mi: Node in h.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		if m.mesh == null or m.mesh.get_surface_count() == 0:
			continue
		var src := m.get_active_material(0) as BaseMaterial3D
		if src == null:
			continue
		var key := "%d|%s" % [src.get_instance_id(), c.to_html()]
		if not _tinted.has(key):
			var dup := src.duplicate() as BaseMaterial3D
			dup.albedo_color = Color(src.albedo_color.r * c.r, src.albedo_color.g * c.g, src.albedo_color.b * c.b)
			_tinted[key] = dup
		m.material_override = _tinted[key]


func core() -> Object:
	return host.core


func threat() -> bool:
	var f: Object = host.core.fighter(id)
	return f != null and f.phase != "out" and _state() != "surrender"


## Engaged on `who` (P2-1164, the fight camera): a threat whose brain is alert, circling or attacking it.
func engaged_on(who: String) -> bool:
	return threat() and target() == who and _state() in GUARD_STATES


func target() -> String:
	var m: Object = pool.brain.mind(id)
	return str(m.target) if m != null else ""


## Out of the fight: out, surrendered, or a broken thug that fled (the player won it).
func beaten() -> bool:
	var f: Object = host.core.fighter(id)
	var m: Object = pool.brain.mind(id)
	return f == null or f.phase == "out" or m == null or m.state == "surrender" \
		or (m.state == "flee" and not bool(m.flees) and str(m.broke_to) == "flee")


func _state() -> String:
	var m: Object = pool.brain.mind(id)
	return str(m.state) if m != null else ""


## The pool's call each tick: steer (m/s on the ground plane, x east and y south) and face (a direction, zero keeps the
## heading) from the brain, state its brain state.
func drive(steer: Vector2, face: Vector2, state: String) -> void:
	var f: Object = host.core.fighter(id)
	var h := float(body.motor.heading)
	if face.length() > 0.01:
		h = atan2(face.x, -face.y)
	var v := Vector3(steer.x, 0.0, steer.y)
	if f == null or str(f.phase) in STILL or state == "surrender" or _taken:
		v = Vector3.ZERO
	body.fight_hold = {"v": v, "face": h}
	if state != _state_was:
		_state_was = state
		_stance(f)


func _stance(f: Object) -> void:
	if f == null or f.phase != "idle":
		return
	if _state_was == "surrender":
		Moves.act(body, "block")
	elif _state_was in GUARD_STATES:
		var acts: Object = _acts()
		if acts != null and acts.stance != "guard":
			Moves.act(body, "guard")
	else:
		Moves.act(body, "")


func _acts() -> Object:
	var h: Variant = body.get("humanoid")
	return h.layers.actions if h != null and h.get("layers") != null and h.layers.actions != null else null


func before(_dt: float) -> void:
	pass


func after(_dt: float) -> void:
	var f: Object = host.core.fighter(id)
	if f == null:
		return
	body.health = f.health
	body.health_max = f.max_health
	if (_phase_was == "down" or _phase_was == "stagger") and f.phase == "idle" and not _taken:
		if _phase_was == "down":
			Moves.act(body, "getup")
		else:
			_stance(f)
	_phase_was = str(f.phase)


func on_hit(_rec: Dictionary) -> void:
	pass


func on_event(type: String, d: Dictionary) -> void:
	if str(d.get("id", "")) != id:
		return
	match type:
		"combat:move":
			var mv := str(d.get("move", ""))
			Moves.act(body, str(STAND_IN.get(mv, mv)))
		"combat:hit":
			if not bool(d.get("blocked", false)) and float(d.get("health", 0.0)) > 0.0:
				Moves.act(body, "hit_front")
		"combat:stagger":
			Moves.act(body, "hit_side")
		"combat:knockdown":
			Moves.act(body, "knockdown")
		"combat:takedown":
			_taken = true
		"combat:out":
			if not _taken:
				Moves.act(body, "knockdown")


func info() -> Dictionary:
	var st: Dictionary = host.core.state(id)
	st.merge(pool.brain.state(id), true)
	st.erase("steer")
	st["kind"] = kind
	st["pos"] = [snappedf(body.global_position.x, 0.001), snappedf(body.global_position.y, 0.001),
		snappedf(body.global_position.z, 0.001)]
	st["heading"] = snappedf(float(body.motor.heading), 0.001)
	st["speed"] = snappedf(float(body.motor.speed), 0.01)
	var acts: Object = _acts()
	st["anim"] = str(acts.move) if acts != null else ""
	st["beaten"] = beaten()
	return st
