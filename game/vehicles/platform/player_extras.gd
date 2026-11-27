## The player's platform car's extras (P2-328): the exhaust picture at the tip of the drawn exhaust (exhaust_fx.gd),
## the engine note of its engine's loop bank (engine_audio.gd) and the contact shadow under the car (contact_shadow.gd,
## P2-630). vehicle.gd attaches them to the player's car only (a
## traffic car or a hand written tune gets none, so nothing is added to their tick: `extras` stays null) and steps them
## after its wheels: the note every tick, the picture only while the car is drawn (the rig's pose level, P2-349), and
## the body's lamp states (P2-329, assembler.gd drive).
## No class_name: loaded by path.
extends RefCounted

const ExhaustFx := preload("res://vehicles/platform/exhaust_fx.gd")
const EngineAudio := preload("res://vehicles/platform/engine_audio.gd")
const RigExhaust := preload("res://vehicles/platform/rig/rig_exhaust.gd")
const Rig := preload("res://vehicles/platform/rig/rig.gd")
const ContactShadow := preload("res://vehicles/platform/contact_shadow.gd")
const IndicatorTick := preload("res://vehicles/platform/indicator_tick.gd")
## (P2-634) The indicator stalk's actions (project.godot: Q left, E right, X hazards; the pad's d-pad left, right, up).
const IND_KEYS := ["indicator_left", "indicator_right", "hazard"]

var vehicle: Node
var fx: Node3D = null
var audio: Node = null
var shadow: Decal = null
var tick: Node = null


## The extras of a vehicle, or null when it is not a platform car with a drivetrain.
static func attach(v: Node) -> RefCounted:
	var tune: Resource = v.tune
	if v.rig == null or tune.drivetrain.is_empty():
		return null
	var e: RefCounted = (load("res://vehicles/platform/player_extras.gd") as GDScript).new()
	e.vehicle = v
	var rep: Dictionary = tune.get_meta("platform_fit", {})
	var R := RigExhaust.route(v.rig.L)
	if not R.is_empty():
		var f: Node3D = ExhaustFx.new()
		f.name = "ExhaustFx"
		(v.get_node("Lean") as Node3D).add_child(f)
		f.position = R.exit
		f.build(str(v.rig.L.exhaust.get("fuel", "petrol")), float(tune.drivetrain.idle_rpm), float(R.tip[2]))
		e.fx = f
	# P2-630: a soft contact shadow on the road under the car (the tyres read as floating at a 0.6 m eye without it)
	e.shadow = ContactShadow.attach(v)
	var au: Node = EngineAudio.new()
	au.name = "EngineAudio"
	au.setup(v, str(rep.get("engine", "")))
	v.add_child(au)
	e.audio = au
	# P2-634: the indicator relay's tick
	var tk: Node = IndicatorTick.new()
	tk.name = "IndicatorTick"
	v.add_child(tk)
	e.tick = tk
	return e


func step(dt: float) -> void:
	# a stopped engine (P2-338, damage/wheel_damage.gd) makes no note and no exhaust
	var dead := bool(vehicle.get("engine_dead"))
	if dead:
		audio.silence()
	else:
		audio.step(dt)
	# the lamp states of the assembled body (P2-329): only the player's car steps them
	if vehicle.body_kit != null:
		# P2-634: the stalk (the player's keys, edges only) and the relay's tick as the lamps change
		var ind: RefCounted = vehicle.body_kit.ind
		if bool(vehicle.get("is_player")):
			ind.keys(_held(IND_KEYS[0]), _held(IND_KEYS[1]), _held(IND_KEYS[2]))
		var was := bool(ind.lit_l) or bool(ind.lit_r)
		vehicle.body_kit.drive(vehicle.input, vehicle.kmh())
		var now := bool(ind.lit_l) or bool(ind.lit_r)
		if now != was and tick != null:
			tick.relay(now)
	if fx != null and dead:
		fx.step(0.0, 0.0, dt)
		fx.haze.emitting = false
	elif fx != null and int(vehicle.rig.last_level) != Rig.NONE:
		var train: RefCounted = vehicle.input.train
		fx.step(float(train.rpm) if train != null else float(vehicle.tune.drivetrain.idle_rpm), float(train.engine_load) if train != null else 0.0, dt)


static func _held(action: String) -> bool:
	return InputMap.has_action(action) and Input.is_action_pressed(action)
