## A scripted player for the melee checks (P2-1163, debug hook combat('pilot'), scenario melee_three_thugs). It plays
## with the keys only, the way a player does: each sim tick it reads what a player sees (where the fighters stand,
## who winds up a swing at the player and how soon it lands) and presses the InputMap actions through
## Input.action_press (attack, block, dodge, interact, move_forward, sprint, look_left and look_right for the camera).
## It never moves a body. Styles:
##   full     turns the camera to the nearest fighter still in the fight, walks in, throws the fist combo, takes a
##            staggered fighter down with E; a swing coming at it is blocked (Q held) until DODGE_AT ticks or
##            less before its contact, then dodged (V); it starts no combo while a fighter in its
##            attack turn stands at rest within reach (the guard goes up and it counters after the swing)
##   noblock  the same without the block and the dodge
##   chase    sprints after one fighter (the suspect) and never swings
## ids (P2-1169): when set, only those fighters count (a mission's thugs; its officer standing by is left alone).
## result: "" while it plays, won (every fighter out, surrendered or fled), lost (the player out) or timeout.
## Steps on SimClock.sim_tick after the combat host (it is connected later), so its presses reach the next step.
extends Node

const KEYS := ["attack", "block", "dodge", "interact", "move_forward", "sprint", "look_left", "look_right"]
## A swing landing this many ticks away or fewer is defended.
const DEFEND_AT := 22
## A dodge goes in when the contact is this many ticks away or fewer (the dodge's iframes are 15).
const DODGE_AT := 11
const DODGE_MIN := 3
## The pilot walks in beyond this distance (m) and swings within SWING_M, its target within SWING_RAD of the camera's
## way.
const WALK_IN_M := 2.0
const SWING_M := 2.6
const SWING_RAD := 0.45

var host: Node
var pool: Node
var pm: Node
var style := "full"
var chase_id := ""
var result := ""
var start_tick := 0
var end_tick := -1
var limit_ticks := 3600
var target := ""
var only_ids: Array = []
var stats := {"presses": 0, "blocks": 0, "dodges": 0, "takedowns": 0}
var _taps := {}
## action -> the tick it was let go (a tap goes down again only after a tick up, so each one is a fresh press).
var _up := {}
var _blocking := false
var _connected := false


func setup(h: Node, p: Node, mode_node: Node, how: String, limit_s: float, chase: String = "", ids: Array = []) -> void:
	only_ids = ids.duplicate()
	host = h
	pool = p
	pm = mode_node
	style = how
	chase_id = chase
	name = "FightPilot"
	limit_ticks = roundi(limit_s * 60.0)
	start_tick = host.core.tick_now
	p.add_child(self)


func _ready() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and not _connected:
		clock.sim_tick.connect(step)
		_connected = true


func stop() -> void:
	for k: String in KEYS:
		Input.action_release(k)
	_taps.clear()
	_blocking = false
	if _connected:
		get_node("/root/SimClock").sim_tick.disconnect(step)
		_connected = false
	queue_free()


func _finish(why: String) -> void:
	result = why
	end_tick = host.core.tick_now
	for k: String in KEYS:
		Input.action_release(k)


func step(_dt: float) -> void:
	if result != "":
		return
	var now: int = host.core.tick_now
	for k: String in _taps.keys():
		if now >= int(_taps[k]):
			Input.action_release(k)
			_taps.erase(k)
			_up[k] = now
	var pf: Object = host.core.fighter("player")
	var me: Node3D = host.body("player")
	if pf == null or me == null:
		return
	if pf.phase == "out":
		_finish("lost")
		return
	if now - start_tick > limit_ticks:
		_finish("timeout")
		return
	var left := []
	for id: String in pool.actors:
		if not only_ids.is_empty() and not (id in only_ids):
			continue
		if not pool.actors[id].beaten():
			left.append(id)
	if left.is_empty() and style != "chase":
		_finish("won")
		return
	if style == "chase":
		_chase(me)
		return
	target = _pick(me, left)
	_turn_to(me, target)
	var soon := _incoming(me, left)
	# a fighter holding its turn right beside the player swings any moment: no new combo into it, the guard up
	if style == "full" and soon > DEFEND_AT and pf.phase == "idle" and _about_to_swing(me, left):
		Input.action_release("move_forward")
		_set_block(true)
		return
	if style == "full" and soon <= DEFEND_AT:
		Input.action_release("move_forward")
		if soon <= DODGE_AT and soon >= DODGE_MIN and (pf.phase == "recovery" or pf.phase == "idle"):
			_set_block(false)
			if _tap("dodge"):
				stats.dodges += 1
		elif pf.phase == "idle":
			_set_block(true)
		return
	_set_block(false)
	if target == "":
		Input.action_release("move_forward")
		return
	var tb: Node3D = host.body(target)
	var to := tb.global_position - me.global_position
	var d := Vector2(to.x, to.z).length()
	var tf: Object = host.core.fighter(target)
	if tf.phase == "stagger" and d <= 2.0 and pf.phase == "idle":
		Input.action_release("move_forward")
		if _tap("interact"):
			stats.takedowns += 1
		return
	if d > WALK_IN_M and pf.phase == "idle":
		Input.action_press("move_forward", 1.0)
	else:
		Input.action_release("move_forward")
	var err := absf(wrapf(atan2(to.x, -to.z) - _cam_yaw(), -PI, PI))
	if d <= SWING_M and err <= SWING_RAD and (pf.phase == "idle" or pf.phase == "recovery") and tf.phase != "down":
		if _tap("attack"):
			stats.presses += 1


## The nearest fighter still in the fight (a staggered one within reach first, for the takedown).
func _pick(me: Node3D, ids: Array) -> String:
	var best := ""
	var best_d := INF
	for id: String in ids:
		var b: Node3D = host.body(id)
		var d := Vector2(b.global_position.x - me.global_position.x, b.global_position.z - me.global_position.z).length()
		if host.core.fighter(id).phase == "stagger" and d <= 2.0:
			d -= 100.0
		if target == id:
			d -= 0.75
		if d < best_d:
			best_d = d
			best = id
	return best


## Ticks until the soonest swing at the player lands (a fighter within 2.8 m in its windup, or active and not yet
## struck); 999 when none.
func _incoming(me: Node3D, ids: Array) -> int:
	var soon := 999
	for id: String in ids:
		var f: Object = host.core.fighter(id)
		if f.phase != "windup" and not (f.phase == "active" and f.struck.is_empty()):
			continue
		var b: Node3D = host.body(id)
		if Vector2(b.global_position.x - me.global_position.x, b.global_position.z - me.global_position.z).length() > 2.8:
			continue
		var m: Dictionary = host.core._move(f)
		var c: int = host.contact_of(m) - (host.core.tick_now - int(host.move_start.get(id, host.core.tick_now)))
		soon = mini(soon, maxi(c, 0))
	return soon


## A fighter in its attack turn, at rest within reach of the player (its next press starts a swing).
func _about_to_swing(me: Node3D, ids: Array) -> bool:
	for id: String in ids:
		var m: Object = pool.brain.mind(id)
		var f: Object = host.core.fighter(id)
		if m != null and m.state == "attack" and m.target == "player" and f.phase == "idle":
			var b: Node3D = host.body(id)
			if Vector2(b.global_position.x - me.global_position.x, b.global_position.z - me.global_position.z).length() <= 2.4:
				return true
	return false


func _chase(me: Node3D) -> void:
	var tb: Node3D = host.body(chase_id)
	if tb == null:
		_finish("lost")
		return
	_turn_to(me, chase_id)
	Input.action_press("move_forward", 1.0)
	Input.action_press("sprint")


## The look stick toward a fighter: the camera's yaw turns to it at the stick's rate.
func _turn_to(me: Node3D, id: String) -> void:
	var b: Node3D = host.body(id) if id != "" else null
	if b == null:
		Input.action_release("look_left")
		Input.action_release("look_right")
		return
	var to := b.global_position - me.global_position
	var err := wrapf(atan2(to.x, -to.z) - _cam_yaw(), -PI, PI)
	var k := clampf(absf(err) * 2.5, 0.0, 1.0)
	if k < 0.03:
		Input.action_release("look_left")
		Input.action_release("look_right")
	elif err > 0.0:
		Input.action_release("look_left")
		Input.action_press("look_right", k)
	else:
		Input.action_release("look_right")
		Input.action_press("look_left", k)


func _cam_yaw() -> float:
	var cam: Variant = pm.get("foot_camera") if pm != null else null
	return float(cam.yaw) if cam != null else 0.0


func _set_block(on: bool) -> void:
	if on and not _blocking:
		Input.action_press("block")
		stats.blocks += 1
	elif not on and _blocking:
		Input.action_release("block")
	_blocking = on


func _tap(action: String) -> bool:
	if _taps.has(action) or host.core.tick_now <= int(_up.get(action, -10)) + 1:
		return false
	Input.action_press(action)
	_taps[action] = host.core.tick_now + 3
	return true


func info() -> Dictionary:
	return {"style": style, "result": result, "target": target, "ticks": (end_tick if end_tick >= 0 else host.core.tick_now) - start_tick,
		"stats": stats.duplicate()}
