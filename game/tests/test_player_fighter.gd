## The player's melee in play (P2-1162, game/combat/player_fighter.gd, combat_host.gd, training_dummy.gd,
## takedown_prompt.gd): with the attack, block, dodge and interact actions pressed as a player presses them, the fist
## combo lands 10, 10 and 20 on the dummy's 100 at each move's contact tick and the hook knocks it down; the windup
## lunges toward the locked dummy (at most 1.2 m, stopping player.standM off); a held block takes 30 percent of the dummy's
## swing, a dodge 12 ticks before its contact takes 0, no input the full 10; two hits open the stagger with the
## Takedown prompt and E then knocks the dummy out, E before does nothing; at 0 health the player goes down; the shake
## setting turns the camera kick off. The bodies are not stepped: the test moves the player by the velocity combat asks
## of the foot motor (on_foot.gd fight_hold).
extends RefCounted

const PlayerMode := preload("res://characters/player_mode.gd")
const Dummy := preload("res://combat/training_dummy.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree
var _world: Node3D
var _pm: Node
var _dummy: Node


func _setup(dist: float) -> void:
	_world = Node3D.new()
	tree.root.add_child(_world)
	_pm = PlayerMode.new()
	_world.add_child(_pm)
	_pm.lead = "bittu"
	_pm.setup(_world, null, null, _world)
	_pm.character.global_position = Vector3.ZERO
	_pm.character.motor.heading = 0.0
	_pm.character.view_yaw = 0.0
	_pm.foot_camera.snap_behind(0.0)
	_dummy = Dummy.new()
	_dummy.setup(_pm.fighter.host, _world, 0.0, -dist, PI, "meera")
	_tick(2)


func _teardown() -> void:
	for a in ["attack", "block", "dodge", "interact", "move_left"]:
		Input.action_release(a)
	tree.root.remove_child(_world)
	_world.free()


func _tick(n: int = 1) -> void:
	for i in n:
		var ch: CharacterBody3D = _pm.character
		_pm.fighter.steer(ch)
		var v: Vector3 = ch.fight_hold.get("v", Vector3.ZERO)
		ch.global_position += v * DT
		_pm.fighter.host.step(DT)


## A press of `action` held for `ticks` (an edge, as a key goes down and up).
func _press(action: String, ticks: int = 3) -> void:
	Input.action_press(action)
	_tick(ticks)
	Input.action_release(action)


func _hits(by: String) -> Array:
	return (_pm.fighter.host.hits as Array).filter(func(h: Dictionary) -> bool: return h.by == by and bool(h.landed))


func _until(cond: Callable, limit: int = 240) -> bool:
	for i in limit:
		if cond.call():
			return true
		_tick()
	return cond.call()


func test_the_combo_lands_at_contact_and_knocks_down() -> void:
	_setup(2.4)
	var core: Object = _pm.fighter.host.core
	t.ok(core.fighter("dummy").health == 100.0, "the dummy stands with 100")
	_press("attack")
	t.ok(_pm.fighter.target() == "dummy", "the soft lock is on the dummy in view (%s)" % _pm.fighter.target())
	_until(func() -> bool: return _hits("player").size() >= 1)
	_press("attack")
	_until(func() -> bool: return _hits("player").size() >= 2)
	_press("attack")
	_until(func() -> bool: return _hits("player").size() >= 3)
	var hits := _hits("player")
	t.ok(hits.size() == 3, "three presses land three hits (%d)" % hits.size())
	var dmg := hits.map(func(h: Dictionary) -> float: return float(h.damage))
	t.ok(dmg == [10.0, 10.0, 20.0], "they land 10, 10 and 20 (%s)" % [dmg])
	for h: Dictionary in hits:
		t.less(absf(int(h.hitTick) - int(h.contactTick)), 2.5, "the %s lands at tick %d, contact %d" % [h.move, h.hitTick, h.contactTick])
	t.ok(core.fighter("dummy").health == 60.0 and core.fighter("dummy").phase == "down", "the hook knocks it down at 60 (%s, %s)"
		% [core.fighter("dummy").health, core.fighter("dummy").phase])
	var stand := float(_pm.fighter.cfg.standM)
	var gap := Vector2(_pm.character.global_position.x, _pm.character.global_position.z + 2.4).length()
	t.near(gap, stand, 0.08, "the lunge stops %.2f m off the dummy (%.2f m)" % [stand, gap])
	t.less(2.4 - gap, 1.21, "the lunge moved at most 1.2 m")
	_teardown()


func test_block_and_dodge_against_the_swing() -> void:
	_setup(1.3)
	var core: Object = _pm.fighter.host.core
	var before := float(core.fighter("player").health)
	_dummy.swing()
	_until(func() -> bool: return _hits("dummy").size() >= 1)
	var full := before - float(core.fighter("player").health)
	t.ok(is_equal_approx(full, 10.0), "no input takes the swing in full (%.1f)" % full)
	_until(func() -> bool: return core.fighter("dummy").phase == "idle")
	Input.action_press("block")
	_tick(2)
	before = float(core.fighter("player").health)
	_dummy.swing()
	_until(func() -> bool: return _hits("dummy").size() >= 2)
	Input.action_release("block")
	var blocked := before - float(core.fighter("player").health)
	t.ok(is_equal_approx(blocked, 3.0), "a held block takes 30 percent (%.1f)" % blocked)
	_until(func() -> bool: return core.fighter("dummy").phase == "idle" and core.fighter("player").phase == "idle")
	before = float(core.fighter("player").health)
	_dummy.swing()
	_tick(1)
	var c := int(_dummy.swing_rec.contactTick)
	var press_at := int(_dummy.swing_rec.pressTick) + c - 12
	_until(func() -> bool: return core.tick_now >= press_at)
	_press("dodge", 2)
	_until(func() -> bool: return core.fighter("dummy").phase == "recovery")
	var lead := int(_dummy.swing_rec.pressTick) + c - int(_pm.fighter.dodge_tick)
	t.ok(is_equal_approx(before - float(core.fighter("player").health), 0.0), "a dodge %d ticks before contact takes 0" % lead)
	t.ok(lead > 0 and lead <= 15, "the dodge started inside 0.25 s of the contact (%d ticks)" % lead)
	_teardown()


func test_the_takedown_needs_the_stagger() -> void:
	_setup(1.3)
	var core: Object = _pm.fighter.host.core
	var prompt: Node = _dummy.body.get_node("TakedownPrompt")
	_press("interact")
	t.ok(str(_pm.fighter.last_takedown.result) == "not_staggered" and core.fighter("dummy").health == 100.0
		and not core.fighter("dummy").knocked_out, "E with no stagger does nothing (%s)" % _pm.fighter.last_takedown)
	_press("attack")
	_until(func() -> bool: return _hits("player").size() >= 1)
	_press("attack")
	_until(func() -> bool: return core.fighter("dummy").phase == "stagger")
	prompt._process(0.0)
	t.ok(prompt.is_in_group("usable") and str(prompt.usable().verbs[0].prompt) == "prompt_takedown", "the stagger shows the Takedown prompt")
	_until(func() -> bool: return core.fighter("player").phase == "recovery" or core.fighter("player").phase == "idle")
	_press("interact")
	t.ok(str(_pm.fighter.last_takedown.result) == "done" and core.fighter("dummy").knocked_out, "E in the stagger knocks it out (%s)"
		% _pm.fighter.last_takedown)
	_until(func() -> bool: return bool(_pm.fighter.last_takedown.get("started", false)), 40)
	t.ok(bool(_pm.fighter.last_takedown.get("started", false)), "the lead's takedown pair plays (%s)" % _pm.fighter.last_takedown)
	prompt._process(0.0)
	t.ok(not prompt.is_in_group("usable"), "out, the prompt goes")
	_teardown()


func test_down_at_zero_and_the_shake_setting() -> void:
	_setup(1.3)
	var core: Object = _pm.fighter.host.core
	var cam: Node = _pm.foot_camera
	_pm.fighter.shake_override = false
	_dummy.swing()
	_until(func() -> bool: return _hits("dummy").size() >= 1)
	t.ok(float(cam.trauma) == 0.0, "the shake setting off: no kick (%.2f)" % cam.trauma)
	_until(func() -> bool: return core.fighter("dummy").phase == "idle")
	_pm.fighter.shake_override = true
	core.fighter("player").health = 5.0
	_dummy.swing()
	_until(func() -> bool: return _hits("dummy").size() >= 2)
	t.ok(float(cam.trauma) > 0.0, "on, a hit kicks the camera (%.2f)" % cam.trauma)
	t.ok(_pm.fighter.down and core.fighter("player").phase == "out", "at 0 the player is down")
	t.ok(float(_pm.character.health) == 0.0, "the body's health (the HUD's) reads 0")
	_teardown()
