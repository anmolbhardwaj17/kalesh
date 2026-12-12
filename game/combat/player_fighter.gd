## The player's melee on foot (P2-1162, GAME.md "Combat and on foot", pillar "Filmi, never cheap"): the keys go to the
## combat core (combat_core.gd through combat_host.gd) and the moves play on the lead's action slot (combat_moves.gd).
##   attack (left mouse button)   the fist combo jab, cross, hook (combat.json melee.fists; a press in a move's
##                                recovery chains the next, an earlier one is buffered 0.2 s); the target is the soft
##                                melee lock (combat_lock.gd: the nearest threat in view within player.lockRangeM, held
##                                player.lockHoldS)
##   block (hold Q)               a held block while idle: a melee hit does block.meleeTakenShare of its damage
##   dodge (V)                    dodge.iframeTicks of no damage (dodge_l with the left key held, else dodge_r)
##   interact (E)                 the takedown of a staggered fighter within player.takedownReachM (the Takedown
##                                prompt shows on it, combat/takedown_prompt.gd); outside the stagger it does nothing
## During a move's windup the body lunges through the foot motor (on_foot.gd fight_hold, no root motion) toward the
## locked target, up to player.lungeM, to stand player.standM from it; through the active window and the recovery it
## stands, turned to the target. A landed hit stops both bodies' poses for player.hitStopTicks and kicks the on-foot
## camera (player.shakeTrauma; the camera shake setting, settings part "camera" key "shake", turns it off) and shows a
## small blood hit (never more: GAME.md "Respect rule"). Health and the regen are the core's (kinds.player); at 0 the
## body goes down and the event player:down is sent (the wasted outcome is a later task). The weapon card gets
## "fists" (Hud.set_weapon) at the first fight move on foot and is put away in a vehicle.
## P2-1165, quiet ground (combat/zone_quiet.gd): in a no-combat zone the core refuses the attack; the first refused
## press of an entry plays the caption line 'Not here' and the weapon card shows the weapon lowered while inside.
## P2-1166: setup() also makes the scene's wanted runtime (police/wanted_runtime.gd) and joins it to the host. With the
## weapon pistol (staged by combat('player', {weapon})) an attack press fires one shot with no target (core fire(), a
## miss: the shot the wanted runtime hears); aim, lock and the live card are the pistol task's (P2-1171).
## Made by player_mode.gd setup(); active only while the player is on foot.
extends Node

const Moves := preload("res://combat/combat_moves.gd")
const Lock := preload("res://combat/combat_lock.gd")
const Host := preload("res://combat/combat_host.gd")
const Prompt := preload("res://combat/takedown_prompt.gd")
const Quiet := preload("res://combat/zone_quiet.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const LinesModel := preload("res://missions/lines_model.gd")
const ID := "player"
## Shots fired with the staged pistol (P2-1166).
var shots := 0
## Ticks of calm (no move, no lock, no block) before the guard is dropped back to the locomotion.
const GUARD_CALM := 150
## The fight camera (P2-1164): a fighter engaged on the player within this many metres makes a fight; the locked
## enemy's framed point stands this high over its feet.
const ENGAGED_M := 10.0
const LOCK_UP_M := 1.2

var pm: Node
var character: CharacterBody3D
var host: Node
var lock: Lock
var cfg: Dictionary = {}
## The shake setting as the hook overrides it (null: the profile's setting).
var shake_override: Variant = null
## The last takedown press: {t, result (done, none or the core's refusal), victim, gap, started}.
var last_takedown := {}
## The last dodge press: the core tick it started (-1 none).
var dodge_tick := -1
var down := false
var lunged := 0.0
var _was := {}
var _held := {}
var _td := {}
var _calm := 0
var _armed := false
var _mode_was := ""
var _blood: CPUParticles3D
## The player's no-combat zone state (P2-1165).
var quiet := Quiet.new()


## Joins the combat world under `parent` with the player's character.
func setup(mode_node: Node, ch: CharacterBody3D, parent: Node) -> void:
	pm = mode_node
	character = ch
	name = "PlayerFighter"
	parent.add_child(self)
	host = Host.of(get_tree(), parent) if is_inside_tree() else null
	if host == null:
		host = Host.new()
		parent.add_child(host)
	cfg = host.section("player")
	lock = Lock.new({"rangeM": float(cfg.get("lockRangeM", 4.0)), "holdS": float(cfg.get("lockHoldS", 0.5))},
		int(host.rules.get("tickHz", 60)))
	host.join(ID, "player", character, self)
	character.fight = self
	var wanted: Node = load("res://police/wanted_runtime.gd").of(get_tree(), parent) if is_inside_tree() else null
	if wanted != null:
		wanted.attach(host)
	_mirror_health()


func core() -> Object:
	return host.core


## On foot and in the world: the keys reach combat.
func active() -> bool:
	return character != null and is_instance_valid(character) and character.state != "seated" \
		and (pm == null or str(pm.get("mode")) == "foot")


func target() -> String:
	return lock.target


## What the on-foot camera frames (P2-1164, camera/on_foot_camera.gd): on in a fight (a locked melee target, a fighter
## engaged on the player within ENGAGED_M, or the player's own fight move under way), and the locked enemy's point
## (LOCK_UP_M over its feet) or null.
func camera_focus() -> Dictionary:
	if not active():
		return {"on": false, "lock": null}
	var tb: Node3D = host.body(lock.target) if lock.target != "" else null
	var on := tb != null
	var f: Object = host.core.fighter(ID)
	if not on and f != null and not (str(f.phase) in ["idle", "out"]):
		on = true
	if not on:
		var at := character.global_position
		for id: String in host.actors:
			var a: Node = host.actors[id]
			var b: Node3D = host.body(id)
			if id == ID or a == null or b == null or not a.has_method("engaged_on"):
				continue
			if bool(a.engaged_on(ID)) and Vector2(b.global_position.x - at.x, b.global_position.z - at.z).length() <= ENGAGED_M:
				on = true
				break
	return {"on": on, "lock": tb.global_position + Vector3.UP * LOCK_UP_M if tb != null else null}


# ---- the tick ------------------------------------------------------------------------------------------------------

func before(_dt: float) -> void:
	_mode_change()
	var f: Object = host.core.fighter(ID)
	if not active() or f == null:
		host.core.set_block(ID, false)
		_was.clear()
		return
	var attack := _edge("attack")
	var dodge := _edge("dodge")
	var take := _edge("interact")
	var block := _pressed("block")
	_quiet_step(f)
	_update_lock()
	if down or f.phase == "out":
		return
	if not _td.is_empty():
		_takedown_step()
		return
	host.core.set_block(ID, block)
	if dodge and host.core.press(ID, "dodge"):
		dodge_tick = host.core.tick_now
		_arm()
		Moves.act(character, "dodge_l" if _pressed("move_left") else "dodge_r")
	if attack and str(f.weapon) == "pistol":
		var shot: Dictionary = host.core.fire(ID, "", 0.0)
		if bool(shot.get("fired", false)):
			shots += 1
			_arm()
	elif attack and host.core.press(ID, "attack", lock.target):
		_arm()
	if take:
		_try_takedown()
	_stance(block)


func after(_dt: float) -> void:
	_mirror_health()


## Called by on_foot.gd each tick before the body moves: the lunge, standing in a swing, or free (empty hold).
func steer(body: CharacterBody3D) -> void:
	body.fight_hold = {}
	if not active():
		return
	var f: Object = host.core.fighter(ID)
	if f == null:
		return
	var tb: Node3D = host.body(lock.target) if lock.target != "" else null
	var face := float(body.motor.heading)
	var to := Vector3.ZERO
	if tb != null:
		to = tb.global_position - body.global_position
		to.y = 0.0
		if to.length() > 0.05:
			face = atan2(to.x, -to.z)
	if not _td.is_empty():
		body.fight_hold = _td.get("hold", {"v": Vector3.ZERO, "face": face})
		return
	if down or f.phase == "out":
		body.fight_hold = {"v": Vector3.ZERO, "face": float(body.motor.heading)}
		return
	match str(f.phase):
		"windup":
			var v := Vector3.ZERO
			if tb != null:
				var want := clampf(to.length() - float(cfg.get("standM", 1.25)), 0.0, float(cfg.get("lungeM", 1.2)) - lunged)
				var per := minf(float(cfg.get("lungeMS", 6.0)) / 60.0, want)
				if per > 0.001:
					v = to.normalized() * per * 60.0
					lunged += per
			body.fight_hold = {"v": v, "face": face}
		"active", "recovery", "dodge", "dodge_recovery", "stagger", "stun", "down":
			body.fight_hold = {"v": Vector3.ZERO, "face": face}
		_:
			if host.core.is_blocking(f):
				body.fight_hold = {"v": Vector3.ZERO, "face": face}


# ---- reactions -----------------------------------------------------------------------------------------------------

func on_event(type: String, d: Dictionary) -> void:
	var id := str(d.get("id", ""))
	match type:
		"combat:move":
			if id == ID:
				lunged = 0.0
				Moves.act(character, str(d.get("move", "")))
		"combat:refused":
			if id == ID and str(d.get("reason", "")) == "no_combat_zone":
				_not_here(str(d.get("zone", "")))
		"combat:out":
			if id == ID and not down:
				down = true
				Moves.act(character, "knockdown")
				var ev := get_node_or_null("/root/GameEvents")
				if ev != null:
					ev.emit_event("player:down", {"lead": str(character.look)})


func on_hit(rec: Dictionary) -> void:
	if not bool(rec.get("landed", false)):
		return
	var stop := int(cfg.get("hitStopTicks", 4))
	var victim: Node3D = host.body(str(rec.target))
	if str(rec.by) == ID:
		character.anim_freeze = stop
		if victim != null and "anim_freeze" in victim:
			victim.anim_freeze = stop
		_shake(float(cfg.get("shakeTrauma", 0.35)) * (0.6 if bool(rec.get("blocked", false)) else 1.0))
		if not bool(rec.get("blocked", false)) and victim != null:
			_bleed(victim, character)
	elif str(rec.target) == ID:
		_arm()
		_shake(float(cfg.get("shakeTrauma", 0.35)) * 0.7)
		var f: Object = host.core.fighter(ID)
		if not bool(rec.get("blocked", false)) and f != null and f.phase == "idle":
			Moves.act(character, "hit_front")


func shake_on() -> bool:
	if shake_override != null:
		return bool(shake_override)
	var sg := get_node_or_null("/root/SaveGame")
	var save: Variant = sg.get("save") if sg != null else null
	var part: Variant = (save.get("settings") as Dictionary).get("camera", {}) if save != null else {}
	return bool((part as Dictionary).get("shake", cfg.get("shake", true))) if part is Dictionary else true


func _shake(amount: float) -> void:
	var cam: Variant = pm.get("foot_camera") if pm != null else null
	if shake_on() and cam != null and is_instance_valid(cam) and cam.has_method("kick"):
		cam.kick(amount)


## A few small drops off the struck body's face and chest, away from the striker (GAME.md: small blood hits only).
func _bleed(victim: Node3D, by: Node3D) -> void:
	if _blood == null:
		_blood = CPUParticles3D.new()
		_blood.name = "BloodHit"
		_blood.one_shot = true
		_blood.emitting = false
		_blood.amount = 7
		_blood.lifetime = 0.45
		_blood.explosiveness = 0.95
		_blood.spread = 28.0
		_blood.initial_velocity_min = 1.0
		_blood.initial_velocity_max = 1.8
		_blood.gravity = Vector3(0, -9.8, 0)
		_blood.scale_amount_min = 0.6
		_blood.scale_amount_max = 1.0
		var m := SphereMesh.new()
		m.radius = 0.011
		m.height = 0.022
		m.radial_segments = 6
		m.rings = 3
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.32, 0.02, 0.02)
		mat.roughness = 0.35
		m.material = mat
		_blood.mesh = m
		victim.get_parent().add_child(_blood)
	var away := victim.global_position - by.global_position
	away.y = 0.0
	away = away.normalized() if away.length() > 0.01 else Vector3.FORWARD
	_blood.global_position = victim.global_position + Vector3.UP * 1.45 - away * 0.12
	_blood.direction = (away + Vector3.UP * 0.4).normalized()
	_blood.restart()


# ---- parts ---------------------------------------------------------------------------------------------------------

func _mirror_health() -> void:
	var f: Object = host.core.fighter(ID) if host != null else null
	if f != null and character != null and is_instance_valid(character):
		character.health = f.health
		character.health_max = f.max_health


func _edge(action: String) -> bool:
	var now := _pressed(action)
	var was := bool(_was.get(action, false))
	_was[action] = now
	return now and not was


func _pressed(action: String) -> bool:
	return InputMap.has_action(action) and Input.is_action_pressed(action)


## The soft melee lock: the nearest threat in view within lockRangeM (the camera's frustum; without a camera the
## half circle in front of the view yaw).
func _update_lock() -> void:
	var cands := []
	var cam: Camera3D = get_viewport().get_camera_3d() if is_inside_tree() else null
	var at := character.global_position
	for id: String in host.bodies:
		if id == ID:
			continue
		var b: Node3D = host.body(id)
		var f: Object = host.core.fighter(id)
		if b == null or f == null:
			continue
		var p: Vector3 = b.global_position + Vector3.UP * 1.2
		var seen: bool = cam.is_position_in_frustum(p) if cam != null else \
			absf(wrapf(atan2(p.x - at.x, -(p.z - at.z)) - float(character.view_yaw), -PI, PI)) < PI * 0.5
		var a: Node = host.actors.get(id)
		cands.append({"id": id, "distance": Vector2(b.global_position.x - at.x, b.global_position.z - at.z).length(),
			"in_view": seen, "threat": _threat(a),
			"out": f.phase == "out" or f.knocked_out})
	lock.update(host.core.tick_now, cands)


## A fighter to lock on: a threat, and not one out of the fight (P2-1164: a broken thug that fled kept the lock and with
## it the fight camera; fighter_actor.gd beaten()).
static func _threat(a: Node) -> bool:
	if a == null or not a.has_method("threat"):
		return true
	return bool(a.threat()) and not (a.has_method("beaten") and bool(a.beaten()))


func _arm() -> void:
	_calm = 0
	if not _armed:
		_armed = true
		_card()


## Up again (P2-1170, the busted and wasted wake; missions/actors/fight_actors.gd's retry): the core's fighter on its
## feet with `health` (its full health when negative), out of any move, knockdown or knockout, the body's pose cleared;
## a weapon in hand that `drop` names (the guns a bust takes) goes back to fists.
func revive(drop: Array = [], health := -1.0) -> void:
	var f: Object = host.core.fighter(ID) if host != null else null
	if f == null:
		return
	f.health = float(f.max_health) if health < 0.0 else clampf(health, 1.0, float(f.max_health))
	f.phase = "idle"
	f.phase_left = 0
	f.move = -1
	f.knocked_out = false
	f.hits.clear()
	if str(f.weapon) in drop:
		f.weapon = "fists"
		f.rounds = 0
	down = false
	if character != null:
		Moves.act(character, "")
		character.health = f.health
		character.health_max = f.max_health
	_card()


## The weapon card: fists, lowered while the player stands in a no-combat zone (P2-1165).
func _card() -> void:
	var hud := get_node_or_null("/root/Hud")
	if hud != null and hud.has_method("set_weapon"):
		var f: Object = host.core.fighter(ID)
		hud.set_weapon({"id": str(f.weapon) if f != null else "fists", "lowered": quiet.lowered()})


## The zone the player stands in (the core's place of the last step): the card lowers and raises with it.
func _quiet_step(f: Object) -> void:
	if quiet.step(host.core.protect.zone_at(f.place)) != "" and _armed:
		_card()


## An attack refused for a no-combat zone: the card wakes lowered, and the first refusal of an entry plays 'Not here'
## on the caption row (missions/lines.gd, the line player the subtitle reads).
func _not_here(z: String) -> void:
	_armed = true
	_card()
	if not quiet.refuse(z):
		return
	var lines := get_node_or_null("/root/Lines")
	if lines != null and lines.get("model") != null:
		lines.model.play(Quiet.line(Words.word(Quiet.KEY)), LinesModel.TALK)


## The guard: taken while fighting, dropped back to the locomotion when the player moves off or after GUARD_CALM.
func _stance(block: bool) -> void:
	var h: Variant = character.get("humanoid")
	if h == null or h.get("layers") == null or h.layers.actions == null:
		return
	var acts: Object = h.layers.actions
	var f: Object = host.core.fighter(ID)
	if block and f.phase == "idle":
		_arm()
		if acts.move != "block":
			Moves.act(character, "block")
		return
	if acts.move == "block":
		Moves.act(character, "guard")
	var moving := Vector2(Input.get_axis("move_left", "move_right"), Input.get_axis("move_back", "move_forward")).length() > 0.1
	if f.phase != "idle" or lock.target != "":
		_calm = 0
	else:
		_calm += 1
	if f.phase == "idle" and acts.stance != "" and (moving or _calm > GUARD_CALM):
		Moves.act(character, "")
	elif f.phase != "idle" and acts.stance == "" and _armed:
		acts.stance = "guard"


func _mode_change() -> void:
	var m := str(pm.get("mode")) if pm != null else "foot"
	if m == _mode_was:
		return
	_mode_was = m
	if m != "foot" and _armed:
		_armed = false
		var hud := get_node_or_null("/root/Hud")
		if hud != null and hud.has_method("set_weapon"):
			hud.set_weapon({"id": ""})


## E: the takedown of the lock target or the nearest fighter within takedownReachM; the core refuses it unless that
## fighter is staggered (nothing happens then).
func _try_takedown() -> void:
	var reach := float(cfg.get("takedownReachM", 2.2))
	var pick := Prompt.pick(host, ID, reach, lock.target)
	var clock := get_node_or_null("/root/SimClock")
	last_takedown = {"t": float(clock.t) if clock != null else 0.0, "tick": host.core.tick_now, "victim": pick,
		"result": "none", "started": false}
	if pick == "":
		return
	var res: Dictionary = host.core.takedown(ID, pick)
	last_takedown.result = "done" if bool(res.get("done", false)) else str(res.get("reason", "refused"))
	if bool(res.get("done", false)):
		_arm()
		_td = {"victim": pick, "ticks": 0, "started": false, "end": 0}


## The takedown under way: close in through the foot motor until the victim stands on the lead's mark (or
## takedownCloseTicks ran out), then both bodies play their side of the pair from the same tick.
func _takedown_step() -> void:
	var vb: Node3D = host.body(str(_td.victim))
	_td.ticks = int(_td.ticks) + 1
	if vb == null:
		_td = {}
		return
	var td := Moves.takedown(host.rules, str(character.look))
	var to: Vector3 = vb.global_position - character.global_position
	to.y = 0.0
	var face := atan2(to.x, -to.z)
	if not bool(_td.started):
		var mark_m := float(td.get("markM", 1.0))
		var at := Moves.mark(character.global_position, float(character.motor.heading), mark_m)
		var gap := Vector2(vb.global_position.x - at.x, vb.global_position.z - at.z).length()
		var facing := absf(wrapf(face - float(character.motor.heading), -PI, PI)) < deg_to_rad(8.0)
		if (gap <= 0.08 and facing) or int(_td.ticks) >= int(cfg.get("takedownCloseTicks", 18)):
			var r: Dictionary = Moves.start_takedown(character, vb, host.rules)
			last_takedown["gap"] = float(r.get("gap", gap))
			last_takedown["started"] = bool(r.get("ok", false))
			last_takedown["move"] = str(r.get("move", ""))
			if not bool(r.get("ok", false)):
				Moves.act(vb, "knockdown")
			_td.started = true
			_td.end = int(_td.ticks) + int(td.get("ticks", 60))
			_td.hold = {"v": Vector3.ZERO, "face": float(character.motor.heading)}
			return
		# step to where the victim stands on the mark, at most takedownCloseMS
		var want: float = to.length() - mark_m
		var per := clampf(want, -float(cfg.get("takedownCloseMS", 4.0)) / 60.0, float(cfg.get("takedownCloseMS", 4.0)) / 60.0)
		_td.hold = {"v": to.normalized() * per * 60.0 if to.length() > 0.01 else Vector3.ZERO, "face": face}
		return
	if int(_td.ticks) >= int(_td.end):
		_td = {}
		Moves.act(character, "guard")


func info() -> Dictionary:
	var f: Object = host.core.fighter(ID)
	var h: Variant = character.get("humanoid")
	var acts: Variant = h.layers.actions if h != null and h.get("layers") != null else null
	return {"state": host.core.state(ID), "lock": lock.target, "lunged": snappedf(lunged, 0.001), "down": down,
		"armed": _armed, "quiet": quiet.info(), "shake": shake_on(), "takedown": last_takedown, "takingDown": not _td.is_empty(),
		"dodgeTick": dodge_tick, "anim": acts.info() if acts != null else {}, "phase": str(f.phase) if f != null else "",
		"health": character.health, "pos": [character.global_position.x, character.global_position.z],
		"heading": float(character.motor.heading), "weapon": str(f.weapon) if f != null else "",
		"rounds": int(f.rounds) if f != null else 0, "shots": shots}
