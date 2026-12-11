## The training dummy of the course scene (P2-1162, debug hook combat('spawn', {kind: 'dummy'})): a lead body (an
## on_foot.gd character that is not the player; a stand-in until the thug looks land) joined to the combat world as a
## kind "basic" fighter with 100 health. It stands in its guard facing the player, takes the hit (hit_front), staggers
## (hit_side) after two counted hits, falls on a knockdown and gets up when it ends, lies down when out, and carries the
## Takedown prompt (takedown_prompt.gd). swing() is its one scripted attack: the first fist move at the player, for the
## block and dodge checks. It never moves on its own.
extends Node

const Moves := preload("res://combat/combat_moves.gd")
const OnFoot := preload("res://characters/on_foot.gd")
const Prompt := preload("res://combat/takedown_prompt.gd")

var host: Node
var id := "dummy"
var body: CharacterBody3D
## The last scripted swing: {pressTick, startT, contactTick, move}; {} before the first.
var swing_rec := {}
var _swing_asked := false
var _phase_was := "idle"
var _taken := false


## Makes the dummy's body at x, z (facing heading h, compass radians) dressed as `look` under `world`.
func setup(h: Node, world: Node3D, x: float, z: float, heading: float, look: String, fighter_id: String = "dummy") -> void:
	host = h
	id = fighter_id
	name = "Dummy_" + id
	body = OnFoot.new()
	body.name = "Body_" + id
	body.is_player = false
	body.look = look
	world.add_child(body)
	body.place(x, z, heading)
	world.add_child(self)
	var p := Prompt.new()
	p.setup(h, id)
	body.add_child(p)
	host.join(id, "basic", body, self)
	Moves.act(body, "guard")


func remove() -> void:
	host.leave(id)
	if is_instance_valid(body):
		body.queue_free()
	queue_free()


func threat() -> bool:
	return true


func target() -> String:
	return "player"


## Asks the scripted swing: the press goes in at the next combat tick (swing_rec then holds when).
func swing() -> void:
	_swing_asked = true
	swing_rec = {}


func before(_dt: float) -> void:
	var pb: Node3D = host.body("player")
	var face := float(body.motor.heading)
	if pb != null:
		var to := pb.global_position - body.global_position
		if Vector2(to.x, to.z).length() > 0.05:
			face = atan2(to.x, -to.z)
	body.fight_hold = {"v": Vector3.ZERO, "face": face}
	if _swing_asked:
		_swing_asked = false
		if host.core.press(id, "attack", "player"):
			var clock := get_node_or_null("/root/SimClock")
			var m: Dictionary = host.core._move(host.core.fighter(id))
			swing_rec = {"pressTick": host.core.tick_now, "startT": float(clock.t) if clock != null else 0.0,
				"contactTick": host.contact_of(m), "move": str(m.get("id", ""))}
		else:
			swing_rec = {"refused": true, "phase": str(host.core.fighter(id).phase)}


func after(_dt: float) -> void:
	var f: Object = host.core.fighter(id)
	if f == null:
		return
	body.health = f.health
	body.health_max = f.max_health
	if _phase_was == "down" and f.phase == "idle":
		Moves.act(body, "getup")
	elif _phase_was == "stagger" and f.phase == "idle":
		Moves.act(body, "guard")
	_phase_was = str(f.phase)


func on_hit(_rec: Dictionary) -> void:
	pass


func on_event(type: String, d: Dictionary) -> void:
	if str(d.get("id", "")) != id:
		return
	match type:
		"combat:move":
			Moves.act(body, str(d.get("move", "")))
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
	var h: Variant = body.get("humanoid")
	st["anim"] = h.layers.actions.info() if h != null and h.get("layers") != null and h.layers.actions != null else {}
	st["pos"] = [body.global_position.x, body.global_position.z]
	st["swing"] = swing_rec
	st["prompt"] = body.get_node_or_null("TakedownPrompt") != null and body.get_node("TakedownPrompt").is_in_group("usable")
	return st
