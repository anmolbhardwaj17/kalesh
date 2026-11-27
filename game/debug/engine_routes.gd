## The engine and gearbox probes of the vehicle hook (P2-327, harness/design/VEHICLE_PLATFORM.md section 5): a full
## throttle run on the course straight (0 to 100 km/h, the shifts, the rpm range, the top speed), a coast with the
## foot off from 100 km/h, and the course's 6 percent ramp entered at 100 km/h with full throttle. Each takes the probe
## node (vehicle_probe.gd) for its helpers: the InputMap actions the way a player's keys do, sim ticks, place() as
## teleport does. The engine numbers come from the vehicle's drivetrain (drive_input.gd engine_info). Course scene only.
extends RefCounted

const Course := preload("res://bench/physics/course.gd")
## The straight runs north from z 100 to the pad's end at z -2400: the throttle comes off at LIFT_Z, the brake stops
## the car long before the end.
const LIFT_Z := -2150.0
## Speed samples for the top speed fit, every this many ticks.
const SAMPLE_TICKS := 15


## Full throttle from rest on the straight to LIFT_Z, then the full brake to a stop. Answers the 0 to 100 time, every
## shift (rpm on the tick before, on the shift tick and when the clutch is back in), the lowest and highest rpm while
## moving (over 1 km/h, the brake run included), the speed reached at the lift and the top speed: where the measured
## acceleration in the last gear (a straight line through the samples within 15 km/h of the speed reached) meets zero.
## The fit report's computed balance speed rides along for comparison. opts.x moves the start across the straight.
static func engine(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var x := float(o.get("x", 0.5))
	await probe._stage(v, x, 100.0)
	if v.input.train == null:
		return {"error": "engine: the vehicle has no drivetrain (a tune without a drivetrain block)"}
	var n := v as Node3D
	var t := 0
	var t100 := -1
	var lo := 1e9
	var hi := 0.0
	var shifts := []
	var trace := []
	var samples := []
	var last_gear: int = v.input.train.gear
	var prev_rpm: float = v.input.train.rpm
	var open := -1
	var slip_rpm := []
	# P2-447: the drive force per wheel (N), summed over the 0 to 100 run and over its first second (the launch)
	var nw: int = v.wheel_drive.size()
	var drive_sum := PackedFloat64Array()
	var launch_sum := PackedFloat64Array()
	drive_sum.resize(nw)
	launch_sum.resize(nw)
	while t < 60 * 150:
		var p := n.global_position
		probe._drive(1.0, 0.0, probe._steer_to(v, Vector3(x, 0.0, p.z - 40.0), 1.0))
		await probe._tick()
		t += 1
		var tr: RefCounted = v.input.train
		var kmh: float = v.kmh()
		var rpm: float = tr.rpm
		if kmh > 1.0:
			lo = minf(lo, rpm)
			hi = maxf(hi, rpm)
		if tr.slipping and slip_rpm.size() < 1:
			slip_rpm.append(snappedf(rpm, 0.1))
		if tr.gear != last_gear:
			shifts.append({"from": last_gear, "to": tr.gear, "atKmh": snappedf(kmh, 0.1), "rpmBefore": roundf(prev_rpm),
				"rpmAtShift": roundf(rpm), "rpmEngaged": null, "t": snappedf(t / 60.0, 0.01)})
			open = shifts.size() - 1
		elif open >= 0 and tr.shift_timer <= 0.0:
			shifts[open].rpmEngaged = roundf(rpm)
			open = -1
		last_gear = tr.gear
		prev_rpm = rpm
		if t100 < 0:
			for i in nw:
				drive_sum[i] += v.wheel_drive[i]
				if t <= 60:
					launch_sum[i] += v.wheel_drive[i]
		if t100 < 0 and kmh >= 100.0:
			t100 = t
		if t % SAMPLE_TICKS == 0:
			samples.append([t, v.linear_velocity.dot(v.fwd()), tr.gear, tr.shift_timer > 0.0])
		if t % 60 == 0 and trace.size() < 160:
			trace.append([snappedf(t / 60.0, 0.1), snappedf(kmh, 0.1), tr.gear, roundf(rpm), snappedf(tr.engine_load, 0.01)])
		if n.global_position.z < float(o.get("liftZ", LIFT_Z)):
			break
	var reached: float = v.kmh()
	var top := _top_fit(samples, reached / 3.6, v.input.train.gear)
	var run_s := t / 60.0
	var dist := 100.0 - n.global_position.z
	probe._drive(0.0, 1.0, 0.0)
	var bt := 0
	while bt < 60 * 30 and v.kmh() > 0.5:
		await probe._tick()
		bt += 1
		if v.kmh() > 1.0:
			lo = minf(lo, v.input.train.rpm)
			hi = maxf(hi, v.input.train.rpm)
	probe._drive(0.0, 0.0, 0.0)
	var rep: Dictionary = v.tune.get_meta("platform_fit", {})
	return {
		"zeroTo100S": snappedf(t100 / 60.0, 0.01) if t100 > 0 else null, "reachedKmh": snappedf(reached, 0.1),
		"runS": snappedf(run_s, 0.1), "runM": roundf(dist), "topSpeedKmh": top.kmh, "topFit": top,
		"computedTopKmh": (rep.get("drivetrain", {}) as Dictionary).get("topSpeedKmh"),
		"shifts": shifts, "minRpmMoving": snappedf(lo, 0.1), "maxRpmMoving": snappedf(hi, 0.1), "launchRpm": slip_rpm[0] if not slip_rpm.is_empty() else null,
		"stopS": snappedf(bt / 60.0, 0.01), "trace": trace,
		"wheelDriveN": Array(drive_sum).map(func(f: float) -> float: return roundf(f / maxf(1.0, t100 if t100 > 0 else t))),
		"launchWheelDriveN": Array(launch_sum).map(func(f: float) -> float: return roundf(f / 60.0)),
	}


## The top speed from the speed samples [tick, m/s, gear, shifting]: the acceleration (a central difference over 1 s)
## of the samples in the final gear within 15 km/h of the speed reached, a least squares line a = c0 + c1 v, and its
## zero. Null when the samples do not make a falling line.
static func _top_fit(samples: Array, reached_ms: float, gear: int) -> Dictionary:
	var half := 60 / SAMPLE_TICKS
	var xs := PackedFloat64Array()
	var ys := PackedFloat64Array()
	for i in range(half, samples.size() - half):
		var s: Array = samples[i]
		var a: Array = samples[i - half]
		var b: Array = samples[i + half]
		if int(s[2]) != gear or int(a[2]) != gear or int(b[2]) != gear or bool(a[3]) or bool(b[3]):
			continue
		if float(s[1]) < reached_ms - 15.0 / 3.6:
			continue
		xs.append(float(s[1]))
		ys.append((float(b[1]) - float(a[1])) / ((int(b[0]) - int(a[0])) / 60.0))
	var nn := xs.size()
	if nn < 8:
		return {"kmh": null, "samples": nn}
	var mx := 0.0
	var my := 0.0
	for i in nn:
		mx += xs[i]
		my += ys[i]
	mx /= nn
	my /= nn
	var sxy := 0.0
	var sxx := 0.0
	for i in nn:
		sxy += (xs[i] - mx) * (ys[i] - my)
		sxx += (xs[i] - mx) * (xs[i] - mx)
	var c1 := sxy / maxf(sxx, 1e-9)
	var c0 := my - c1 * mx
	if c1 >= 0.0:
		return {"kmh": null, "samples": nn, "slope": c1}
	return {"kmh": snappedf(-c0 / c1 * 3.6, 0.1), "samples": nn, "fromKmh": snappedf(xs[0] * 3.6, 0.1), "toKmh": snappedf(xs[nn - 1] * 3.6, 0.1),
		"accelAtReachedMs2": snappedf(c0 + c1 * reached_ms, 0.0001), "gear": gear}


## Foot off at a speed on the flat: full throttle from rest to opts.kmh (100), then no pedal for opts.coastS (5 s).
## Answers the speed at the lift and after, the gear, the engine braking force and the rpm range while coasting.
static func coast(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var x := float(o.get("x", 0.5))
	var target := float(o.get("kmh", 100.0))
	await probe._stage(v, x, 100.0)
	var n := v as Node3D
	var t := 0
	while t < 60 * 40 and v.kmh() < target:
		probe._drive(1.0, 0.0, probe._steer_to(v, Vector3(x, 0.0, n.global_position.z - 40.0), 1.0))
		await probe._tick()
		t += 1
	var at := v.kmh() as float
	var gear: int = v.input.gear
	var lo := 1e9
	var hi := 0.0
	var force := 0.0
	var ticks := int(float(o.get("coastS", 5.0)) * 60.0)
	for i in ticks:
		probe._drive(0.0, 0.0, probe._steer_to(v, Vector3(x, 0.0, n.global_position.z - 40.0), 1.0))
		await probe._tick()
		var tr: RefCounted = v.input.train
		if tr != null:
			lo = minf(lo, tr.rpm)
			hi = maxf(hi, tr.rpm)
			force += tr.force
	var after: float = v.kmh()
	var gear_after: int = v.input.gear
	probe._drive(0.0, 1.0, 0.0)
	var bt := 0
	while bt < 60 * 20 and v.kmh() > 0.5:
		await probe._tick()
		bt += 1
	probe._drive(0.0, 0.0, 0.0)
	return {"liftKmh": snappedf(at, 0.1), "afterKmh": snappedf(after, 0.1), "coastS": ticks / 60.0, "lostKmh": snappedf(at - after, 0.1),
		"gear": gear, "gearAfter": gear_after, "minRpm": snappedf(lo, 0.1), "maxRpm": snappedf(hi, 0.1),
		"meanEngineBrakeN": snappedf(force / maxf(1, ticks), 0.1)}


## The course's north ramp, driven south: up to opts.kmh (100) on the approach with a held speed, then full throttle
## from the ramp's foot over its 6 percent grade (100 m, before the crest curve). Answers the speed at the foot, the
## lowest and the speed at the end of the grade, the loss, the gear and rpm, and the wheels down.
static func ramp(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var target := float(o.get("kmh", 100.0))
	var x: float = Course.FLYOVER_X
	# the north ramp rises southward from its foot (the far end of the deck plus one ramp length)
	var deck_end: float = Course.RAMP_START - Course.RAMP_LEN - Course.DECK_SEG * Course.DECK_SEGS
	var foot := deck_end - Course.RAMP_LEN
	var grade_end := foot + (Course.RAMP_LEN - Course.RAMP_CURVE)
	await probe._stage(v, x, foot - float(o.get("approachM", 520.0)), PI)
	var n := v as Node3D
	var t := 0
	var entry := NAN
	var lo := 1e9
	var exit_kmh := NAN
	var rpm_lo := 1e9
	var rpm_hi := 0.0
	var min_contacts: int = v.wheel_count()
	var gears := []
	var trace := []
	while t < 60 * 60:
		var p := n.global_position
		var on_grade := p.z >= foot
		var c: Vector2 = Vector2(1.0, 0.0) if on_grade else probe._hold(v, target)
		probe._drive(c.x, c.y, probe._steer_to(v, Vector3(x, 0.0, p.z + 30.0), 1.0))
		await probe._tick()
		t += 1
		p = n.global_position
		if p.z < foot:
			continue
		var kmh: float = v.kmh()
		if is_nan(entry):
			entry = kmh
		var tr: RefCounted = v.input.train
		lo = minf(lo, kmh)
		if tr != null:
			rpm_lo = minf(rpm_lo, tr.rpm)
			rpm_hi = maxf(rpm_hi, tr.rpm)
			if gears.is_empty() or gears[-1] != tr.gear:
				gears.append(tr.gear)
		min_contacts = mini(min_contacts, v.contact_count())
		if t % 15 == 0 and trace.size() < 40:
			trace.append([snappedf(p.z, 0.1), snappedf(p.y, 0.01), snappedf(kmh, 0.1), v.input.gear, roundf(tr.rpm) if tr != null else null])
		if p.z >= grade_end:
			exit_kmh = kmh
			break
	probe._drive(0.0, 1.0, 0.0)
	var bt := 0
	while bt < 60 * 20 and v.kmh() > 0.5:
		await probe._tick()
		bt += 1
	probe._drive(0.0, 0.0, 0.0)
	return {"footZ": foot, "gradeEndZ": grade_end, "grade": Course.RAMP_GRADE, "entryKmh": snappedf(entry, 0.1),
		"minKmh": snappedf(lo, 0.1), "exitKmh": snappedf(exit_kmh, 0.1), "lostKmh": snappedf(entry - lo, 0.1),
		"finished": not is_nan(exit_kmh), "gears": gears, "minRpm": snappedf(rpm_lo, 0.1), "maxRpm": snappedf(rpm_hi, 0.1),
		"minWheelsInContact": min_contacts, "trace": trace}
