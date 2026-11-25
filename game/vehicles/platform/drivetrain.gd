## The engine and gearbox of a platform car (harness/design/VEHICLE_PLATFORM.md sections 2, 5 and 13, P2-327). A tune
## with a `drivetrain` block (chassis_fit.gd writes it from the chassis spec and the body's drag area) drives through
## this in place of the old gear table: the engine speed comes from the driven wheels through the gear and the final
## drive; below the launch speed the clutch slips and the engine holds the launch rpm; the wheel force is the torque at
## that rpm times gear, final drive and efficiency over the tyre radius; shifts go by rpm with a clutch-out pause;
## with the foot off the engine brakes (its braking torque grows with rpm to `engine_brake_nm` at the redline); the
## drive layout shares the force between the axles. Air drag (the body's drag area) and rolling resistance are real
## forces (`drag_impulse`), so these tunes have no linear damping.
## Units: rpm, N m, N, m/s, kg. `step` answers the total wheel force (N, positive forward, negative in reverse).
## Pure logic, unit tested (game/tests/test_drivetrain.gd). No class_name: loaded by path.
extends RefCounted

const AIR_DENSITY := 1.225
const G := 9.8
const RPM_PER_RAD_S := 60.0 / TAU
## The default launch rpm when the gearbox gives none (VEHICLE_PLATFORM.md section 5: "about 1,400 rpm").
const LAUNCH_RPM := 1400.0
## The rev limiter cuts the torque over this many rpm under the redline.
const LIMIT_BAND := 100.0
## Rolling resistance fades in over this speed (m/s), so a car at rest is not pushed.
const ROLL_V0 := 0.5
## A pedal under this counts as off.
const PEDAL_OFF := 0.02
## A downshift waits until the lower gear's rpm is under this share of the upshift rpm (no hunting between gears).
const DOWN_GUARD := 0.92

# the block, read once
var curve_rpm := PackedFloat64Array()
var curve_nm := PackedFloat64Array()
var idle := 800.0
var redline := 4500.0
var launch := LAUNCH_RPM
var engine_brake := 0.0
var ratios := PackedFloat64Array()
var reverse := 3.9
var final_drive := 3.73
var efficiency := 0.88
var shift_up := 3900.0
var shift_down := 1500.0
var shift_time := 0.3
## Share of the force on the front axle (0 rear drive, 1 front drive, between for all wheel drive).
var front_share := 0.0
var radius := 0.35
var drag_area := 0.0
var rolling := 0.0

# state
## 1..n forward, -1 reverse.
var gear := 1
var rpm := 800.0
var shift_timer := 0.0
## Share of the engine's torque at this rpm that it gives (0 off load, shifting, clutch open or braking).
var engine_load := 0.0
## Engine torque this tick (N m, negative when it brakes).
var torque := 0.0
## Total wheel force this tick (N).
var force := 0.0
## The clutch slips (below the launch speed with a pedal down).
var slipping := false
var shifts := 0


## A drivetrain from a tune's `drivetrain` block; null when the block is empty.
static func from_block(b: Dictionary) -> RefCounted:
	if b.is_empty():
		return null
	var d: RefCounted = (load("res://vehicles/platform/drivetrain.gd") as GDScript).new()
	d.configure(b)
	return d


## The block a tune carries: the chassis engine and gearbox, its drive layout, the tyre radius and the body's drag area.
static func block(engine: Dictionary, gearbox: Dictionary, drive: Dictionary, radius_m: float, drag_area_m2: float, rolling_c: float) -> Dictionary:
	var layout := str(drive.get("layout", "rear"))
	var fs := 1.0 if layout == "front" else (0.0 if layout == "rear" else clampf(float(drive.get("front_share", 0.5)), 0.0, 1.0))
	return {
		"idle_rpm": float(engine.idle_rpm), "redline_rpm": float(engine.redline_rpm), "torque_nm": (engine.torque_nm as Array).duplicate(true),
		"engine_brake_nm": float(engine.get("engine_brake_nm", 0.0)), "launch_rpm": float(gearbox.get("launch_rpm", LAUNCH_RPM)),
		"ratios": (gearbox.ratios as Array).duplicate(), "reverse": float(gearbox.reverse), "final_drive": float(gearbox.final_drive),
		"efficiency": float(gearbox.efficiency), "shift_up_rpm": float(gearbox.shift_up_rpm), "shift_down_rpm": float(gearbox.shift_down_rpm),
		"shift_time_s": float(gearbox.shift_time_s), "layout": layout, "front_share": fs, "radius_m": radius_m,
		"drag_area_m2": drag_area_m2, "rolling": rolling_c,
	}


func configure(b: Dictionary) -> void:
	curve_rpm.clear()
	curve_nm.clear()
	for p: Array in b.torque_nm:
		curve_rpm.append(float(p[0]))
		curve_nm.append(float(p[1]))
	idle = float(b.idle_rpm)
	redline = float(b.redline_rpm)
	launch = float(b.get("launch_rpm", LAUNCH_RPM))
	engine_brake = float(b.get("engine_brake_nm", 0.0))
	ratios = PackedFloat64Array(b.ratios)
	reverse = float(b.reverse)
	final_drive = float(b.final_drive)
	efficiency = float(b.efficiency)
	shift_up = float(b.shift_up_rpm)
	shift_down = float(b.shift_down_rpm)
	shift_time = float(b.shift_time_s)
	front_share = float(b.get("front_share", 0.0))
	radius = float(b.radius_m)
	drag_area = float(b.get("drag_area_m2", 0.0))
	rolling = float(b.get("rolling", 0.0))
	reset()


func reset() -> void:
	gear = 1
	rpm = idle
	shift_timer = 0.0
	engine_load = 0.0
	torque = 0.0
	force = 0.0
	slipping = false


## The engine torque at an rpm at full throttle (linear between the curve points, flat past its ends).
func torque_at(r: float) -> float:
	var n := curve_rpm.size()
	if r <= curve_rpm[0]:
		return curve_nm[0]
	for i in range(1, n):
		if r <= curve_rpm[i]:
			return lerpf(curve_nm[i - 1], curve_nm[i], (r - curve_rpm[i - 1]) / (curve_rpm[i] - curve_rpm[i - 1]))
	return curve_nm[n - 1]


## The ratio of a gear (-1 is reverse).
func ratio(g: int) -> float:
	return reverse if g < 0 else ratios[clampi(g, 1, ratios.size()) - 1]


## The engine speed a wheel speed (m/s at the tread) gives in a gear, clutch in.
func gear_rpm(g: int, wheel_ms: float) -> float:
	return absf(wheel_ms) / radius * ratio(g) * final_drive * RPM_PER_RAD_S


## The total wheel force of an engine torque in a gear: through the gearbox's efficiency when it drives, and against it
## when the wheels drive the engine (engine braking).
func wheel_force(t_nm: float, g: int) -> float:
	var f := t_nm * ratio(g) * final_drive / radius
	return f * efficiency if t_nm >= 0.0 else f / efficiency


## One tick. pedal: the throttle (forward) or, with `rev`, the brake pedal that backs the car at a standstill (0..1);
## wheel_ms: the driven wheels' tread speed (m/s, positive rolling forward). Answers the total wheel force (N).
func step(pedal: float, rev: bool, wheel_ms: float, dt: float) -> float:
	pedal = clampf(pedal, 0.0, 1.0)
	var on := pedal > PEDAL_OFF
	shift_timer = maxf(0.0, shift_timer - dt)
	if rev and on:
		gear = -1
	elif on and gear < 1:
		gear = 1
	if gear >= 1:
		_shift(on, wheel_ms)
	# gear_rpm and wheel_force written out with the gear's ratio taken once (P2-357; the same operations)
	var rt := reverse if gear < 0 else ratios[clampi(gear, 1, ratios.size()) - 1]
	var g_rpm := absf(wheel_ms) / radius * rt * final_drive * RPM_PER_RAD_S
	slipping = false
	torque = 0.0
	engine_load = 0.0
	if shift_timer > 0.0:
		# clutch out: the engine meets the new gear's speed
		rpm = maxf(idle, g_rpm)
	elif g_rpm < launch:
		if on:
			# the clutch slips: the engine holds the launch rpm and its torque there goes through
			slipping = true
			rpm = maxf(launch, g_rpm)
			torque = pedal * torque_at(rpm)
			engine_load = pedal
		else:
			# clutch open, the engine idles
			rpm = idle
	else:
		rpm = g_rpm
		if on:
			torque = pedal * torque_at(rpm) * clampf((redline - rpm) / LIMIT_BAND, 0.0, 1.0)
			engine_load = pedal if torque > 0.0 else 0.0
		else:
			torque = -engine_brake * rpm / redline
	var f := torque * rt * final_drive / radius
	force = (f * efficiency if torque >= 0.0 else f / efficiency) * (-1.0 if gear < 0 else 1.0)
	return force


## Shifts by rpm: up at the shift up rpm with a pedal down, down under the shift down rpm; each with the clutch out
## for the shift time. At a standstill with no pedal it drops to first.
func _shift(on: bool, wheel_ms: float) -> void:
	if not on and absf(wheel_ms) < ROLL_V0:
		gear = 1
		return
	if shift_timer > 0.0:
		return
	var r := gear_rpm(gear, wheel_ms)
	if on and r >= shift_up and gear < ratios.size():
		gear += 1
	elif gear > 1 and r < shift_down and gear_rpm(gear - 1, wheel_ms) < shift_up * DOWN_GUARD:
		gear -= 1
	else:
		return
	shift_timer = shift_time
	shifts += 1


## Air drag along the velocity plus rolling resistance along the car's forward axis (only while a wheel touches), as
## one impulse over dt; never more than stops the car.
func drag_impulse(v: Vector3, fwd: Vector3, touching: bool, mass: float, dt: float) -> Vector3:
	var sp := v.length()
	if sp < 1e-5:
		return Vector3.ZERO
	var j := v * (-0.5 * AIR_DENSITY * drag_area * sp * dt)
	if touching:
		var vf := v.dot(fwd)
		j -= fwd * (signf(vf) * rolling * mass * G * minf(1.0, absf(vf) / ROLL_V0) * dt)
	var cap := mass * sp
	return j if j.length() <= cap else j * (cap / j.length())


## The drag and rolling force at a speed on the flat (N).
func resistance(speed_ms: float, mass: float) -> float:
	return 0.5 * AIR_DENSITY * drag_area * speed_ms * speed_ms + rolling * mass * G * minf(1.0, speed_ms / ROLL_V0)


## The speed (km/h) where the best gear's full throttle force meets drag and rolling on the flat (a calculation for the
## fit report; the probe measures it).
func top_speed_kmh(mass: float) -> float:
	var best := 0.0
	for g in range(1, ratios.size() + 1):
		var v := 1.0
		while v < 120.0:
			var r := gear_rpm(g, v)
			if r > redline:
				break
			if r >= launch and wheel_force(torque_at(r), g) >= resistance(v, mass):
				best = maxf(best, v)
			v += 0.05
	return best * 3.6
