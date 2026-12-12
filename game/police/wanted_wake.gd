## The busted and wasted outcomes in play (P2-1170, GAME.md "Police and wanted": "Busted: wake at the nearest police
## station, lose 10% of money and the guns. Wasted: wake at the nearest hospital, lose 10% of money. Inside a mission,
## either is a mission fail with a reason and an instant retry"). A child of the wanted runtime
## (police/wanted_runtime.gd), stepped after the core's tick. Pure parts are static (phase_of, black_at).
## Outside a mission, when the core has an outcome (wanted:busted, or wanted:wasted from the player's fighter at
## health 0, the event player:down):
##   fade  FADE_S of sim: the card (ui/hud/wake_card.gd: card_busted or card_wasted with its line) and the screen to
##         black
##   move  on the black: the core's settle() takes outcome.moneyShare (10 percent) through the save ledger and the guns
##         when busted (game/core/save.gd ledger(), apply_lead()), the gun in hand goes back to fists, the player's
##         fighter stands up with full health, a driver gets out, and world_stream.gd teleport() stands the player on
##         the wake pin (the outcome's wake: a lane point of the bake, tools/police/wake_pins.mjs, R-249) facing along
##         its lane; then the runtime resets (level 0, the foot police go) and the game autosaves (reason busted or
##         wasted); the event wanted:wake {kind, wake, lost, guns, pos}
##   rise  RISE_S: the black lifts on the wake place; control was never taken (the player only stood in the fade)
## Inside a mission (the Missions autoload's core starting, running, failed or retrying) nothing is lost: the
## mission's fail when busted or player_down fails it (missions/fight_kinds.gd) and its retry restores the wanted level
## of the checkpoint (missions/actors/fight_actors.gd restore() resets the core). A mission with no such fail is failed
## here after MISSION_WAIT_S with fail_busted or fail_wasted; an outcome still pending when the mission is quit is
## dropped (no money lost).
## info() (wanted('info').wake): {phase, kind, wake {id, name, kind, x, z (world)}, startT, blackT, wokeT, wokeAfterS
## (sim s from the black to the player standing on the pin), lost, guns, moneyBefore, moneyAfter, saved, pos, teleport,
## mission {id, state, reason}, count}.
extends Node

const Card := preload("res://ui/hud/wake_card.gd")
const FADE_S := 1.0
const RISE_S := 0.6
const MISSION_WAIT_S := 0.5
const MISSION_STATES: Array[String] = ["starting", "running", "failed", "retrying"]

var runtime: Node = null
var card: Card = null
var phase := ""
var _t := 0.0
var _rec := {}
var count := 0


func setup(r: Node) -> void:
	runtime = r


func _ready() -> void:
	card = Card.new()
	card.name = "WakeCard"
	add_child(card)


## The black over the screen in a phase, t seconds into it. Pure.
static func black_at(ph: String, t: float) -> float:
	match ph:
		"fade":
			return clampf(t / FADE_S, 0.0, 1.0)
		"move":
			return 1.0
		"rise":
			return clampf(1.0 - t / RISE_S, 0.0, 1.0)
	return 0.0


## What an outcome leads to: "" none, "mission" (the mission's fail), or "fade" (the wake). Pure.
static func phase_of(outcome_kind: String, mission_state: String) -> String:
	if outcome_kind == "":
		return ""
	return "mission" if mission_state in MISSION_STATES else "fade"


func step(dt: float, now: float) -> void:
	var core: RefCounted = runtime.core
	var o: Dictionary = core.outcome()
	var ok := str(o.get("kind", ""))
	match phase:
		"":
			var ph := phase_of(ok, _mission_state())
			if ph == "fade":
				_begin(o, now)
			elif ph == "mission":
				phase = "mission"
				_t = 0.0
				_rec = {"kind": ok, "startT": snappedf(now, 0.0001), "mission": _mission_info()}
		"mission":
			_t += dt
			var ms := _mission_state()
			_rec.mission = _mission_info()
			if ok == "":
				phase = ""
			elif not ms in MISSION_STATES:
				# quit with the outcome pending: dropped, nothing lost
				core.reset()
				phase = ""
			elif ms == "running" and _t >= MISSION_WAIT_S:
				var mc: Object = _mission_core()
				if mc != null:
					mc.fail("fail_" + ok)
				_t = 0.0
		"fade":
			_t += dt
			card.step(dt, black_at("fade", _t))
			if _t + 1e-6 >= FADE_S:
				phase = "move"
				_rec.blackT = snappedf(now, 0.0001)
				_move.call_deferred(now)
		"move":
			card.step(dt, 1.0)
		"rise":
			_t += dt
			card.rising = true
			card.step(dt, black_at("rise", _t))
			if _t + 1e-6 >= RISE_S:
				card.hide_card()
				phase = ""


## Back to no outcome (wanted('reset')): the card goes, a wake under way finishes its move but not its rise.
func reset() -> void:
	if phase == "move":
		return
	phase = ""
	if card != null:
		card.hide_card()


func _begin(o: Dictionary, now: float) -> void:
	phase = "fade"
	_t = 0.0
	count += 1
	var sg := get_node_or_null("/root/SaveGame")
	var lead := _lead()
	var w: Dictionary = o.get("wake", {})
	var ww := _world_of(w)
	_rec = {"kind": str(o.kind), "startT": snappedf(now, 0.0001), "blackT": -1.0, "wokeT": -1.0, "wokeAfterS": -1.0,
		"wake": {"id": str(w.get("id", "")), "name": str(w.get("name", "")), "kind": str(w.get("kind", "")),
			"x": snappedf(ww.x, 0.01), "z": snappedf(ww.y, 0.01)},
		"lead": lead, "moneyBefore": int(sg.save.money(lead)) if _has_save(sg) else -1, "moneyAfter": -1, "lost": 0,
		"guns": [], "saved": false, "pos": null, "teleport": null}
	card.show_card(str(o.kind))


func _move(_now: float) -> void:
	var core: RefCounted = runtime.core
	var o: Dictionary = core.outcome()
	if o.is_empty():
		# reset while fading
		phase = ""
		card.hide_card()
		return
	var sg := get_node_or_null("/root/SaveGame")
	var lead := str(_rec.get("lead", ""))
	var res: Dictionary = {}
	if _has_save(sg):
		res = core.settle(sg.save, lead)
	else:
		core.reset()
	_rec.lost = int(res.get("lost", 0))
	_rec.guns = res.get("guns", [])
	var pm: Node = get_tree().get_first_node_in_group("player_mode")
	var pf: Node = pm.get("fighter") if pm != null and "fighter" in pm else null
	if pf != null and pf.has_method("revive"):
		var guns: Array = (core.data.get("outcome", {}) as Dictionary).get("guns", []) if str(o.kind) == "busted" else []
		pf.revive(guns)
	var w: Dictionary = o.get("wake", {})
	var to := _world_of(w)
	var h := float(w.get("h", NAN))
	var y := float(w.get("y", NAN))
	if pm != null and str(pm.get("mode")) != "foot" and pm.has_method("put_on_foot"):
		var c: Node3D = pm.get("character")
		pm.put_on_foot(c.global_position.x, c.global_position.z, 0.0 if is_nan(h) else h)
	var player: Node3D = pm.get("character") if pm != null else get_tree().get_first_node_in_group("player") as Node3D
	var city: Node = get_tree().get_first_node_in_group("world_stream")
	var tok := false
	if city != null and player != null:
		tok = await city.teleport(player, Vector3(to.x, 0.0 if is_nan(y) else y, to.y), h)
	elif player != null and player.has_method("place"):
		player.place(to.x, to.y, h)
		tok = true
	if pm != null and pm.has_method("put_on_foot") and player != null and is_instance_valid(player):
		# facing along the lane, the camera behind (the stand height of the teleport kept: the walker is there now)
		pm.put_on_foot(player.global_position.x, player.global_position.z, 0.0 if is_nan(h) else h)
	var now := float(get_node("/root/SimClock").t) if has_node("/root/SimClock") else 0.0
	_rec.teleport = tok
	_rec.wokeT = snappedf(now, 0.0001)
	_rec.wokeAfterS = snappedf(now - float(_rec.blackT), 0.0001)
	if player != null and is_instance_valid(player):
		var p := player.global_position
		_rec.pos = [snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)]
	runtime.reset()
	if _has_save(sg):
		_rec.moneyAfter = int(sg.save.money(lead))
		_rec.saved = bool(sg.autosave(str(o.kind)))
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event("wanted:wake", {"kind": o.kind, "wake": _rec.wake.id, "lost": _rec.lost, "guns": _rec.guns,
			"pos": _rec.pos})
	phase = "rise"
	_t = 0.0


func _has_save(sg: Node) -> bool:
	return sg != null and sg.get("save") != null and bool(sg.get("started"))


## The playing lead: the character's look, else the save's lead.
func _lead() -> String:
	var pm: Node = get_tree().get_first_node_in_group("player_mode")
	var c: Variant = pm.get("character") if pm != null else null
	var Save: GDScript = preload("res://core/save.gd")
	var l := ""
	if c is Node and "look" in c:
		l = Save.lead_id(str(c.look))
	var sg := get_node_or_null("/root/SaveGame")
	if l == "" and _has_save(sg):
		l = str(sg.save.data.lead)
	return l


func _world_of(w: Dictionary) -> Vector2:
	var core: RefCounted = runtime.core
	if core.frame != null and str(w.get("block", "")) != "":
		var p: Dictionary = core.frame.block_to_world(str(w.block), float(w.get("x", 0.0)), float(w.get("z", 0.0)))
		return Vector2(float(p.x), float(p.z))
	return Vector2(float(w.get("x", 0.0)), float(w.get("z", 0.0)))


func _mission_core() -> Object:
	var m := get_node_or_null("/root/Missions")
	return m.get("core") if m != null else null


func _mission_state() -> String:
	var c: Object = _mission_core()
	return str(c.state) if c != null else ""


func _mission_info() -> Dictionary:
	var c: Object = _mission_core()
	if c == null:
		return {}
	return {"id": str(c.id), "state": str(c.state), "reason": str(c.reason)}


func info() -> Dictionary:
	var out := _rec.duplicate(true)
	out["phase"] = phase
	out["count"] = count
	out["card"] = card.info() if card != null else {}
	return out
