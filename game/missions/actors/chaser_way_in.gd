## The chaser's way in and its riders (P2-1152, refine rows R-202 and R-200), the node side of cameo_entry.gd for
## chaser.gd. A cameo with `entry: {kind: side_arm, ahead_m: [min, max], hold_m}` waits for the player out of their
## sight up a side arm of a junction ahead of them: start() picks the first candidate whose hold the player cannot see
## (cameo_entry.gd find) and puts the car there, held (chaser_model.gd set_entry). With no side arm ahead yet the car is
## not made: the way in is looked for again every REPICK_S as the player drives on, and after WAIT_MAX_S the car starts
## behind them at the actor's `at` as before. While held, a player who turned away from the junction gets a new way in
## (the car put on the new arm, out of sight); held over HELD_MAX_S, the car comes out and follows from where it stands.
## The riders (`riders: [{seat, look}]`) sit in the car through the world lane's seat call (CarRiders.seat); with
## `cab_light: true` a small warm dome light shows the driver at night. `marks: police` and a rider's `dress: police`
## put the police read on the car and the seated lead (police_marks.gd).
extends RefCounted

const Entry := preload("res://missions/actors/cameo_entry.gd")
const Model := preload("res://missions/actors/chaser_model.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const CarRiders := preload("res://ai/car_riders.gd")
const Seats := preload("res://vehicles/car_seats.gd")
const Police := preload("res://missions/actors/police_marks.gd")
## The cab light (`cab_light: true`, the jeep's dome light on: Meera noting the auto's number at night): this far over
## the driver's hip point, toward the car's middle and ahead of it (m, the Lean frame: in front of her face, so her
## face, shoulders and hands at the wheel take it), its energy and reach.
const CAB_LIGHT_UP := 0.66
const CAB_LIGHT_IN := 0.2
const CAB_LIGHT_AHEAD := 0.42
const CAB_LIGHT_ENERGY := 1.5
const CAB_LIGHT_RANGE := 1.5

const REPICK_S := 1.0
const HELD_MAX_S := 150.0
const WAIT_MAX_S := 90.0
## The player turned away from the held car's junction: it is behind them (along their way) by over this (m), or they
## are this much farther from it than the nearest they came.
const AWAY_BEHIND_M := 10.0
const AWAY_GROW_M := 30.0

## The way in taken: the cameo_entry.gd candidate plus kind (side_arm | waiting | behind), heldSeen, fwdM (the hold
## ahead of the player along their heading when placed), spawnM, candidates, waitS, releaseM, meetAtS, joinAtS, meetS;
## {} for a chaser without one.
var entry: Dictionary = {}
var repicks := 0
## True while no side arm was found yet (no car).
var waiting := false
var wait_s := 0.0
var held_t := 0.0
## Where the police marks went on the car (police_marks.gd car()), {} without `marks`.
var marks: Dictionary = {}
var _repick_t := 0.0
## The riders seated: [{seat, look, ok, kind, error}].
var seated: Array = []


## In the chaser's _ready: true when the way in placed the car or waits for one (the chaser makes no car at `at`).
func start(ch: Node3D) -> bool:
	var e: Variant = ch.data.get("entry")
	if not (e is Dictionary) or str((e as Dictionary).get("kind", "")) != "side_arm" or ch.model.mode != "cameo":
		return false
	if pick(ch):
		return true
	waiting = true
	wait_s = 0.0
	ch.model.state = "held"
	entry = {"kind": "waiting", "why": "no side arm ahead within %s m" % [ahead_of(e)]}
	ch._emit("entry", {"kind": "waiting", "why": entry.why})
	return true


static func ahead_of(e: Dictionary) -> Array:
	var a: Variant = e.get("ahead_m")
	if a is Array and (a as Array).size() == 2:
		return [float(a[0]), float(a[1])]
	return [Entry.AHEAD_MIN_M, Entry.AHEAD_MAX_M]


## The first candidate whose hold the player cannot see (else the first): the car made there or put there, the model
## held. False when no junction ahead has a side arm.
func pick(ch: Node3D) -> bool:
	var e: Dictionary = ch.data.get("entry", {})
	var lanes: RefCounted = ch._lanes()
	var p: Node3D = ch._player()
	if lanes == null or p == null:
		return false
	var pp: Vector3 = p.foot_position() if p.has_method("foot_position") else p.global_position
	var ph := float(p.get("heading")) if "heading" in p else -p.global_rotation.y
	var mode := str(ch.mode)
	var usable := func(q: Dictionary) -> bool: return LaneRouter.usable(q, mode)
	var am := ahead_of(e)
	var list := Entry.find(lanes, pp, ph, usable, float(am[0]), float(am[1]), float(e.get("hold_m", Entry.HOLD_M)))
	if list.is_empty():
		return false
	var c: Dictionary = {}
	var seen_all := true
	for x: Dictionary in list:
		if not ch._sight(x.hold, pp, p):
			c = x
			seen_all = false
			break
	if c.is_empty():
		c = list[0]
	var hold: Vector3 = c.hold
	var fwd := Vector2(sin(ph), -cos(ph))
	c["kind"] = "side_arm"
	c["heldSeen"] = seen_all
	c["fwdM"] = snappedf(Vector2(hold.x - pp.x, hold.z - pp.z).dot(fwd), 0.1)
	c["spawnM"] = snappedf(Model.flat(hold, pp), 0.1)
	c["candidates"] = list.size()
	if waiting or wait_s > 0.0:
		c["waitS"] = snappedf(wait_s, 0.01)
	var h := float(c.holdHeading)
	var v: Node3D = ch.vehicle
	if v != null and is_instance_valid(v):
		v.place(hold.x, hold.z, h, hold.y)
	else:
		ch._spawn_vehicle(hold, h, false)
	ch.model.set_entry(c.mouth, c.points)
	held_t = 0.0
	_repick_t = 0.0
	entry = c
	ch._emit("entry", {"kind": "side_arm", "junction": c.junction, "arm": c.arm, "aheadM": c.aheadM, "side": c.side,
		"turnDeg": c.turnDeg, "holdM": c.holdM, "fwdM": c.fwdM, "heldSeen": seen_all})
	return true


## Each chaser tick (before its car is looked at): the wait for a side arm, and while held a new way in when the player
## turned away from the junction.
func tick(ch: Node3D, dt: float, pp: Vector3, pv: Vector3) -> void:
	if waiting:
		wait_s += dt
		_repick_t += dt
		if _repick_t >= REPICK_S:
			_repick_t = 0.0
			if pick(ch):
				waiting = false
				return
		if wait_s >= WAIT_MAX_S:
			waiting = false
			_behind(ch)
		return
	if ch.model.state != "held" or entry.get("kind", "") != "side_arm":
		return
	held_t += dt
	_repick_t += dt
	if held_t >= HELD_MAX_S:
		ch.model.state = "enter"
		ch.model.mouth = Vector3.INF
		ch._emit("release", {"mouthM": null, "why": "held %.0f s" % HELD_MAX_S})
		return
	if _repick_t < REPICK_S:
		return
	_repick_t = 0.0
	var m: Vector3 = ch.model.mouth
	var dir := Vector2(pv.x, pv.z)
	var behind := dir.length() > 1.0 and Vector2(m.x - pp.x, m.z - pp.z).dot(dir.normalized()) < -AWAY_BEHIND_M
	if not behind and Model.flat(pp, m) < float(ch.model.held_min_m) + AWAY_GROW_M:
		return
	var was := str(entry.get("junction", ""))
	var keep := entry
	if pick(ch):
		repicks += 1
		ch._emit("repick", {"from": was, "junction": entry.junction, "arm": entry.arm, "aheadM": entry.aheadM})
	else:
		entry = keep


## No side arm came within WAIT_MAX_S: the car starts behind the player at the actor's `at` (back, side, h), following.
func _behind(ch: Node3D) -> void:
	var at: Dictionary = ch.data.get("at", {})
	var p: Node3D = ch._player()
	if p == null:
		return
	var pp: Vector3 = p.foot_position() if p.has_method("foot_position") else p.global_position
	var ph := float(p.get("heading")) if "heading" in p else -p.global_rotation.y
	var fwd := Vector2(sin(ph), -cos(ph))
	var right := Vector2(cos(ph), sin(ph))
	var w := Vector2(pp.x, pp.z) - fwd * float(at.get("back", 45.0)) + right * float(at.get("side", 0.0))
	ch._spawn_vehicle(Vector3(w.x, pp.y, w.y), wrapf(ph + deg_to_rad(float(at.get("h", 0.0))), -PI, PI))
	ch.model.state = "cameo"
	ch.model.mouth = Vector3.INF
	ch.model.cameo_t = 0.0
	entry = {"kind": "behind", "why": "no side arm ahead in %.0f s" % WAIT_MAX_S, "waitS": snappedf(wait_s, 0.01)}
	ch._emit("entry", {"kind": "behind", "why": entry.why})


## The model's events of the way in, noted for info(): release, meet, join.
func on_event(ch: Node3D, e: String, d: Dictionary) -> void:
	if e == "release":
		d["mouthM"] = snappedf(ch.model.release_m, 0.1)
		entry["releaseM"] = d.mouthM
	elif e == "meet":
		entry["meetAtS"] = snappedf(ch.model.t, 0.01)
	elif e == "join":
		entry["joinAtS"] = snappedf(ch.model.t, 0.01)
		entry["meetS"] = snappedf(ch.model.meet_t, 0.01)


## The chaser's riders in its car (`riders: [{seat, look}]`), through the world lane's seat call.
func seat(ch: Node3D, v: Node3D) -> void:
	seated.clear()
	for r: Variant in ch.data.get("riders", []):
		if not (r is Dictionary) or v == null:
			continue
		var res: Dictionary = CarRiders.seat(v, str(r.get("seat", "driver")), str(r.get("look", "")))
		var row := {"seat": str(r.get("seat", "driver")), "look": str(r.get("look", "")), "ok": bool(res.get("ok", false)),
			"kind": str(res.get("kind", "")), "error": str(res.get("error", ""))}
		if not bool(res.get("ok", false)):
			push_warning("chaser %s: rider %s did not sit: %s" % [ch.actor, r, res.get("error", "")])
		elif str(r.get("dress", "")) == "police":
			var lean := v.get_node_or_null("Lean") as Node3D
			lean = lean if lean != null else v
			row["dress"] = Police.rider(lean.get_node_or_null("Seated_%s_%s" % [row.seat, row.look]) as Node3D, lean)
		seated.append(row)
	if str(ch.data.get("marks", "")) == "police" and v != null:
		marks = Police.car(v)
	if bool(ch.data.get("cab_light", false)) and v != null and v.get_node_or_null("CabLight") == null:
		var lean := v.get_node_or_null("Lean") as Node3D
		var hip := Seats.seat_of(v, "driver")
		var l := OmniLight3D.new()
		l.name = "CabLight"
		l.light_color = Color(1.0, 0.86, 0.66)
		l.light_energy = CAB_LIGHT_ENERGY
		l.omni_range = CAB_LIGHT_RANGE
		l.shadow_enabled = false
		l.position = hip + Vector3(-signf(hip.x) * CAB_LIGHT_IN, CAB_LIGHT_UP, -CAB_LIGHT_AHEAD)
		(lean if lean != null else v).add_child(l)


func snapshot() -> Dictionary:
	return {"entry": entry.duplicate(), "repicks": repicks, "waiting": waiting, "waitS": wait_s}


## Back to a checkpoint: on the side arm (held, entering, at the stop line) the drive down it comes back; waiting (no
## car at the checkpoint), the car goes until a side arm is found again.
func restore(ch: Node3D, s: Dictionary) -> void:
	entry = (s.get("entry", {}) as Dictionary).duplicate()
	repicks = int(s.get("repicks", 0))
	waiting = bool(s.get("waiting", false))
	wait_s = float(s.get("waitS", 0.0))
	held_t = 0.0
	_repick_t = 0.0
	if waiting:
		var v: Node3D = ch.vehicle
		if v != null and is_instance_valid(v):
			v.queue_free()
		ch.vehicle = null
		ch.model.state = "held"
	elif ch.model.state in ["held", "enter", "meet"] and entry.has("points"):
		var st: String = ch.model.state
		ch.model.set_entry(entry.mouth, entry.points)
		ch.model.state = st


## For state().mission.chasers: the way in without its drive points.
func info() -> Dictionary:
	var out := {}
	for k: String in entry:
		var v: Variant = entry[k]
		if k in ["points", "score"]:
			continue
		if v is Vector3:
			out[k] = [snappedf(v.x, 0.1), snappedf(v.y, 0.1), snappedf(v.z, 0.1)]
		elif v is PackedStringArray:
			out[k] = Array(v)
		else:
			out[k] = v
	if not marks.is_empty():
		out["marks"] = marks
	if not entry.is_empty():
		out["repicks"] = repicks
		out["waiting"] = waiting
	return out
