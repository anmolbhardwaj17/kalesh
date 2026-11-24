## Driver inputs to wheel commands for every V2 vehicle (from the physics bench's drive_logic.gd, P0-017): gears by
## speed with a shift pause, engine force per gear that fades over the last 15 percent of a gear, a steering wheel with
## a rate limit (slower out than back) and less lock at speed, brakes that work against the direction of travel,
## reverse on the brake pedal at a standstill, and a parking hold with no pedal near a standstill. Pure logic, unit
## tested (game/tests/test_vehicle.gd). `read()` takes the pedals from the InputMap actions, the way a player's keys do.
## A tune with a `drivetrain` block (a platform car, P2-327) drives through game/vehicles/platform/drivetrain.gd instead
## of the gear table: rpm from the driven wheels, clutch slip, the torque curve, shifts by rpm, engine braking, the
## drive layout's share per axle, and real drag (`drag_impulse`). Steering, brakes and the parking hold are the same.
extends RefCounted

const Tune := preload("res://vehicles/vehicle_tune.gd")
const Drivetrain := preload("res://vehicles/platform/drivetrain.gd")

var gear := 1
var shift_timer := 0.0
## Steer angle of the front wheels in radians, positive to the right.
var steer := 0.0
## Newtons per driven wheel, negative in reverse (a driven front wheel takes engine_front: the same for a hand
## written tune, the layout's front share for a drivetrain).
var engine := 0.0
var engine_front := 0.0
## The platform drivetrain of the tune (P2-327), null for a hand written tune.
var train: Drivetrain = null
var _train_of: Tune = null
var _driven_front := 0
var _driven_rear := 0
## Impulse cap per wheel and step.
var brake := 0.0
var handbrake := false

## Pedals of this tick, 0..1, steer -1 (left) .. 1 (right).
var throttle_in := 0.0
var brake_in := 0.0
var steer_in := 0.0
var handbrake_in := false


## Reads the InputMap actions (throttle, brake, steer_left, steer_right, handbrake).
func read() -> void:
	throttle_in = Input.get_action_strength("throttle")
	brake_in = Input.get_action_strength("brake")
	steer_in = Input.get_axis("steer_left", "steer_right")
	handbrake_in = InputMap.has_action("handbrake") and Input.is_action_pressed("handbrake")


func reset() -> void:
	if train != null:
		train.reset()
	engine_front = 0.0
	gear = 1
	shift_timer = 0.0
	steer = 0.0
	engine = 0.0
	brake = 0.0
	handbrake = false
	throttle_in = 0.0
	brake_in = 0.0
	steer_in = 0.0
	handbrake_in = false


## One tick: kmh is the speed along the vehicle's forward axis (negative when rolling back); wheel_ms the driven
## wheels' tread speed (m/s, driven_ms), NAN takes kmh.
func update(tune: Tune, kmh: float, dt: float, wheel_ms: float = NAN) -> void:
	var throttle := clampf(throttle_in, 0.0, 1.0)
	var brake_p := clampf(brake_in, 0.0, 1.0)
	var abs_kmh := absf(kmh)
	if not tune.drivetrain.is_empty():
		_steer_brake(tune, abs_kmh, dt)
		_train_update(tune, kmh, throttle, brake_p, kmh / 3.6 if is_nan(wheel_ms) else wheel_ms, dt)
		_brakes(tune, kmh, throttle, brake_p)
		return
	var gears: Array = tune.gears
	shift_timer = maxf(0.0, shift_timer - dt)
	var top: float = gears[gear - 1]
	if shift_timer <= 0.0 and kmh > -0.5:
		var prev_top: float = gears[gear - 2] if gear > 1 else 0.0
		if abs_kmh >= top * tune.shift_at and gear < gears.size() and throttle > 0.0:
			gear += 1
			shift_timer = tune.shift_pause
		elif gear > 1 and abs_kmh < prev_top * 0.7 and abs_kmh > 3.0:
			gear -= 1
			shift_timer = tune.shift_pause
	if abs_kmh < 2.0 and throttle == 0.0:
		gear = 1
	top = gears[gear - 1]

	_steer_brake(tune, abs_kmh, dt)

	var fade := 1.0
	var fade_from := top * (1.0 - tune.fade_share)
	if abs_kmh > fade_from:
		fade = maxf(0.0, 1.0 - (abs_kmh - fade_from) / (top * tune.fade_share))
	engine = 0.0
	if brake_p > 0.05 and kmh > 1.0:
		engine = 0.0
	elif throttle > 0.02:
		# in the shift pause the clutch is out
		var share := tune.force_share(gear) if shift_timer <= 0.0 or gear == 1 else 0.0
		engine = throttle * tune.engine * share * fade * (0.25 if kmh < -1.0 else 1.0)
	elif brake_p > 0.05:
		var rev_fade := clampf((tune.reverse_kmh + kmh) / (tune.reverse_kmh * 0.15), 0.0, 1.0)
		engine = -brake_p * tune.engine * tune.reverse_share * rev_fade
	engine_front = engine
	_brakes(tune, kmh, throttle, brake_p)


## The steering wheel: a rate limit (slower out than back) and less lock at speed.
func _steer_brake(tune: Tune, abs_kmh: float, dt: float) -> void:
	var cut := 1.0 - minf(tune.steer_cut_max, abs_kmh / tune.steer_cut_kmh)
	var target := clampf(steer_in, -1.0, 1.0) * tune.max_steer * cut
	var returning := absf(target) < absf(steer)
	var max_delta := (tune.steer_return if returning else tune.steer_rate) * dt
	steer += clampf(target - steer, -max_delta, max_delta)


## Brakes against the direction of travel, the parking hold, the handbrake.
func _brakes(tune: Tune, kmh: float, throttle: float, brake_p: float) -> void:
	var abs_kmh := absf(kmh)
	var fwd_brake := brake_p if (brake_p > 0.05 and kmh > 1.0) else 0.0
	var rev_brake := throttle if (throttle > 0.05 and kmh < -1.0) else 0.0
	brake = maxf(fwd_brake, rev_brake) * tune.brake
	if throttle <= 0.02 and brake_p <= 0.05 and abs_kmh < tune.park_kmh:
		brake = tune.brake
	handbrake = handbrake_in


## The drivetrain's tick (P2-327): the brake pedal while rolling forward brakes (the engine only keeps its rpm and
## gear: a driven wheel with an engine force ignores its brake); the throttle drives (a quarter while still rolling
## back, as the gear table does); the brake pedal at a standstill backs the car in reverse; with no pedal the engine
## brakes. The force is shared by the layout: front_share over the driven front wheels, the rest over the rear.
func _train_update(tune: Tune, kmh: float, throttle: float, brake_p: float, wheel_ms: float, dt: float) -> void:
	if train == null or _train_of != tune:
		train = Drivetrain.from_block(tune.drivetrain) as Drivetrain
		_train_of = tune
		_driven_front = 0
		_driven_rear = 0
		for w: Array in tune.wheels:
			if w[4]:
				if float(w[2]) < 0.0:
					_driven_front += 1
				else:
					_driven_rear += 1
	var f := 0.0
	if brake_p > 0.05 and kmh > 1.0:
		train.step(0.0, false, wheel_ms, dt)
	elif throttle > 0.02:
		f = train.step(throttle, false, wheel_ms, dt) * (0.25 if kmh < -1.0 else 1.0)
	elif brake_p > 0.05:
		f = train.step(brake_p, true, wheel_ms, dt)
	else:
		f = train.step(0.0, false, wheel_ms, dt)
	gear = train.gear
	shift_timer = train.shift_timer
	var fs := train.front_share
	engine = f * (1.0 - fs) / maxf(1.0, _driven_rear) if _driven_rear > 0 else f / maxf(1.0, _driven_front)
	engine_front = f * fs / maxf(1.0, _driven_front) if _driven_rear > 0 else engine


## The engine readout for the probes and the sound (P2-327): {rpm, gear, load, torqueNm, forceN, slipping}; empty for a
## hand written tune.
func engine_info() -> Dictionary:
	if train == null:
		return {}
	return {"rpm": snappedf(train.rpm, 0.1), "gear": train.gear, "load": snappedf(train.engine_load, 0.001),
		"torqueNm": snappedf(train.torque, 0.01), "forceN": snappedf(train.force, 0.1), "slipping": train.slipping, "shifts": train.shifts}


## Air drag and rolling resistance of a drivetrain tune as one impulse (Vector3.ZERO for a hand written tune).
func drag_impulse(v: Vector3, fwd: Vector3, touching: bool, mass: float, dt: float) -> Vector3:
	return Vector3.ZERO if train == null else train.drag_impulse(v, fwd, touching, mass, dt)


## The mean tread speed of the driven wheels from their spin state (m/s); NAN when the vehicle has no spin state.
static func driven_ms(spin: PackedFloat32Array, drives: PackedByteArray, radius: float, has_spin: bool) -> float:
	if not has_spin:
		return NAN
	var s := 0.0
	var n := 0
	for i in drives.size():
		if drives[i] == 1:
			s += spin[i]
			n += 1
	return s / n * radius if n > 0 else NAN
