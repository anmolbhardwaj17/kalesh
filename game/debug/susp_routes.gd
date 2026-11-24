## The suspension probes of the vehicle hook (P2-325, harness/design/VEHICLE_PLATFORM.md section 13): bounce, a steady
## circle, the brake dive and the wheel spin. Each takes the probe node (vehicle_probe.gd) for its input and staging
## helpers: the InputMap actions the way a player's keys do, sim ticks, place() as teleport does. The bounce probe is
## the one push that is not a key: a hand on the bumper (one impulse down at an axle, as a person bounces a car).
## Runs in the course scene.
extends RefCounted

## Where the circle runs: its centre on the open pad (x -300 to 500, z -2400 to 150).
const CIRCLE_C := Vector2(380.0, -800.0)
## After the push, how long the bounce is recorded (s).
const BOUNCE_S := 4.0


## Bounce: at rest on the flat straight, a downward push at the front axle line, then (settled again) at the rear. Per
## axle from that axle's mean compression after the push: the ride (natural) frequency, from a least squares fit of
## the swing to a spring and two dampers (x'' = -w^2 x - c_bump v or - c_rebound v: one damper each way, so the
## bump and rebound asymmetry does not bend it), the damping ratio each way, the damped frequency of its first full
## cycle and the cycles until it stays within 5 percent of its first swing. opts.pushMs: the speed the push gives
## the axle line (m/s, 0.2).
static func bounce(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var out := {}
	for axle: String in ["front", "rear"]:
		await probe._stage(v, 0.5, 100.0)
		await _still(probe, v)
		out[axle] = await _bounce_axle(probe, v, axle == "front", float(o.get("pushMs", 0.2)))
	return out


static func _still(probe: Node, v: Node) -> void:
	var still := 0
	for i in 600:
		await probe._tick()
		var rb := v as RigidBody3D
		still = still + 1 if rb.linear_velocity.length() < 0.002 and rb.angular_velocity.length() < 0.002 else 0
		if still >= 30:
			return


static func _axle_x(v: Node, front: bool) -> float:
	var s := 0.0
	var n := 0
	for i in v.wheel_count():
		if (v._front[i] == 1) == front:
			s += v.susp_x[i] if v._axle_mode else v.tune.rest - v.susp_len[i]
			n += 1
	return s / maxf(1.0, n)


static func _bounce_axle(probe: Node, v: Node, front: bool, push_ms: float) -> Dictionary:
	var rb := v as RigidBody3D
	var xf := rb.global_transform
	var z := 0.0
	var n := 0
	for i in v.wheel_count():
		if (v._front[i] == 1) == front:
			z += v._hard[i].z
			n += 1
	z /= maxf(1.0, n)
	var x0 := _axle_x(v, front)
	# the impulse that starts the axle line moving down at push_ms with the whole body free: J = dv / (1/m + z^2/I)
	var inv_i: float = 1.0 / rb.inertia.x
	var j := push_ms / (1.0 / rb.mass + z * z * inv_i)
	rb.apply_impulse(-xf.basis.y * j, xf.basis * Vector3(0.0, 0.0, z))
	var ys := PackedFloat64Array()
	var other := PackedFloat64Array()
	for k in int(BOUNCE_S * 60.0):
		await probe._tick()
		ys.append(_axle_x(v, front) - x0)
		other.append(_axle_x(v, not front) - x0)
	var a := analyse(ys, 1.0 / 60.0)
	a["pushNs"] = snappedf(j, 0.1)
	a["otherAxlePeakMm"] = snappedf(_peak(other) * 1000.0, 0.01)
	a["bottomed"] = v.bottomed
	return a


## Least squares fit of a swing to x'' = -k x - cb v (v > 0: x is the compression, so rising is bump) - cr v (v <= 0,
## rebound): central differences for v and a, the samples while the swing is above `floor`. Answers {ok, hz,
## zetaBump, zetaRebound, n}.
static func fit(ys: PackedFloat64Array, dt: float, floor: float) -> Dictionary:
	# normal equations for a = -k x - cb vb - cr vr, with vb = v where v > 0 (compressing) and vr = v where v <= 0
	var m := [[0.0, 0.0, 0.0], [0.0, 0.0, 0.0], [0.0, 0.0, 0.0]]
	var rhs := [0.0, 0.0, 0.0]
	var n := 0
	for i in range(1, ys.size() - 1):
		if absf(ys[i]) < floor and absf(ys[i + 1] - ys[i - 1]) < floor * dt * 10.0:
			continue
		var v := (ys[i + 1] - ys[i - 1]) / (2.0 * dt)
		var a := (ys[i + 1] - 2.0 * ys[i] + ys[i - 1]) / (dt * dt)
		var row := [-ys[i], -v if v > 0.0 else 0.0, -v if v <= 0.0 else 0.0]
		for r in 3:
			rhs[r] += row[r] * a
			for c in 3:
				m[r][c] += row[r] * row[c]
		n += 1
	var sol := _solve3(m, rhs)
	if sol.is_empty() or sol[0] <= 0.0:
		return {"ok": false, "hz": null, "zetaBump": null, "zetaRebound": null, "n": n}
	var w := sqrt(sol[0])
	return {"ok": true, "hz": snappedf(w / TAU, 0.001), "zetaBump": snappedf(sol[1] / (2.0 * w), 0.001),
		"zetaRebound": snappedf(sol[2] / (2.0 * w), 0.001), "n": n}


## Gaussian elimination of a 3 by 3 system ([] when it is singular).
static func _solve3(m: Array, b: Array) -> Array:
	var a := []
	for r in 3:
		a.append([m[r][0], m[r][1], m[r][2], b[r]])
	for c in 3:
		var p := c
		for r in range(c + 1, 3):
			if absf(a[r][c]) > absf(a[p][c]):
				p = r
		if absf(a[p][c]) < 1e-12:
			return []
		var tmp: Array = a[c]
		a[c] = a[p]
		a[p] = tmp
		for r in 3:
			if r != c:
				var f: float = a[r][c] / a[c][c]
				for k in range(c, 4):
					a[r][k] -= f * a[c][k]
	return [a[0][3] / a[0][0], a[1][3] / a[1][1], a[2][3] / a[2][2]]


static func _peak(a: PackedFloat64Array) -> float:
	var m := 0.0
	for y in a:
		m = maxf(m, absf(y))
	return m


## The numbers of a decaying swing that starts at 0 going positive (pure, unit tested): the ride frequency and the
## damping ratio each way from the oscillator fit (fit), zero crossings by linear interpolation, the first two
## extremes, the damped frequency of the first full cycle, the ratio a log decrement of the first half cycle gives
## (logDecZeta, rideHzLogDec: biased by the bump and rebound asymmetry, printed for comparison) and the cycles until
## the swing stays within 5 percent of the first extreme.
static func analyse(ys: PackedFloat64Array, dt: float) -> Dictionary:
	var cross: Array[float] = [0.0]
	for i in range(1, ys.size()):
		if (ys[i - 1] > 0.0) != (ys[i] > 0.0) and i > 1:
			cross.append(dt * (i - 1 + ys[i - 1] / (ys[i - 1] - ys[i])) + dt)
	var e1 := 0.0
	var e2 := 0.0
	for i in ys.size():
		var t := dt * (i + 1)
		if cross.size() > 1 and t < cross[1]:
			e1 = maxf(e1, ys[i])
		elif cross.size() > 2 and t >= cross[1] and t < cross[2]:
			e2 = minf(e2, ys[i])
	if cross.size() < 3 or e1 <= 0.0 or e2 >= 0.0:
		return {"ok": false, "crossings": cross.size(), "firstMm": snappedf(e1 * 1000.0, 0.01)}
	var td := cross[2] - cross[0]
	var fd := 1.0 / td
	var delta := log(e1 / -e2)
	var zeta := delta / sqrt(PI * PI + delta * delta)
	var fn := fd / sqrt(1.0 - zeta * zeta)
	var last := 0.0
	for i in ys.size():
		if absf(ys[i]) > 0.05 * e1:
			last = dt * (i + 1)
	var ft := fit(ys, dt, 0.02 * e1)
	return {
		"ok": ft.ok, "rideHz": ft.hz, "zetaBump": ft.zetaBump, "zetaRebound": ft.zetaRebound, "fitSamples": ft.n,
		"dampedHz": snappedf(fd, 0.001), "rideHzLogDec": snappedf(fn, 0.001), "logDecZeta": snappedf(zeta, 0.001),
		"firstMm": snappedf(e1 * 1000.0, 0.01), "secondMm": snappedf(e2 * 1000.0, 0.01), "settledS": snappedf(last, 0.001),
		"settledCycles": snappedf(last / td, 0.01), "crossings": cross.size(),
	}


## A steady circle (opts.radius 30 m, clockwise) at opts.kmh (52): the vehicle starts at the circle's west point facing
## north and follows the circle with a light hand (aiming opts.ahead, 8 m, along it) while holding the speed. Once at
## speed and 4 s later it measures for opts.measureS (4 s): the mean and largest roll, the lateral g (speed times yaw
## rate), the turn radius, and the fewest wheels down.
static func circle(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var r := float(o.get("radius", 30.0))
	var target := float(o.get("kmh", 52.0))
	var ahead := float(o.get("ahead", 8.0))
	var c := CIRCLE_C
	await probe._stage(v, c.x - r, c.y, 0.0)
	var n := v as Node3D
	var t := 0
	var at_speed := -1
	var measure := int(float(o.get("measureS", 4.0)) * 60.0)
	var rolls := 0.0
	var max_roll := 0.0
	var lat := 0.0
	var yaw := 0.0
	var spd := 0.0
	var min_contacts: int = v.wheel_count()
	var k := 0
	var max_err := 0.0
	while t < 60 * 60 and k < measure:
		var p := n.global_position
		var rel := Vector2(p.x - c.x, p.z - c.y)
		# clockwise seen from above (north -Z, east +X): the aim is ahead along the circle
		var ang := atan2(rel.y, rel.x) + ahead / r
		var aim := Vector3(c.x + cos(ang) * r, 0.0, c.y + sin(ang) * r)
		var h: Vector2 = probe._hold(v, target)
		probe._drive(h.x, h.y, probe._steer_to(v, aim, 2.0))
		await probe._tick()
		t += 1
		if at_speed < 0 and v.kmh() >= target - 1.0:
			at_speed = t
		if at_speed < 0 or t < at_speed + 240:
			continue
		k += 1
		var roll: float = probe._roll_deg(n)
		rolls += roll
		max_roll = maxf(max_roll, absf(roll))
		var vel: Vector3 = (v as RigidBody3D).linear_velocity
		var s := Vector2(vel.x, vel.z).length()
		var wy: float = (v as RigidBody3D).angular_velocity.y
		spd += s
		yaw += wy
		lat += s * absf(wy) / 9.8
		min_contacts = mini(min_contacts, v.contact_count())
		max_err = maxf(max_err, absf(Vector2(n.global_position.x - c.x, n.global_position.z - c.y).length() - r))
	probe._drive(0.0, 0.0, 0.0)
	var m := maxf(1.0, k)
	return {"radiusWantM": r, "kmhWant": target, "measuredTicks": k, "heldKmh": snappedf(spd / m * 3.6, 0.1),
		"turnRadiusM": snappedf((spd / m) / maxf(1e-4, absf(yaw / m)), 0.01), "lateralG": snappedf(lat / m, 0.001),
		"meanRollDeg": snappedf(absf(rolls / m), 0.01), "maxRollDeg": snappedf(max_roll, 0.01),
		"minWheelsInContact": min_contacts, "maxPathErrorM": snappedf(max_err, 0.01), "turnsRight": yaw < 0.0}


## Brake dive: full throttle on the straight to opts.kmh (100), then the full brake to a stop. The dive is the nose
## down pitch against the pitch at rest (the body level on its springs, measured after staging; the drive's squat at
## speed is printed apart): its peak, and its mean from 0.5 s into the stop until 20 km/h.
## Also the stop distance and the fewest wheels down.
static func dive(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var target := float(o.get("kmh", 100.0))
	await probe._stage(v, 0.5, 100.0)
	await _still(probe, v)
	var n := v as Node3D
	var p0 := _pitch(n)
	probe._drive(1.0, 0.0, 0.0)
	var t := 0
	while t < 60 * 60 and v.kmh() < target + 1.0:
		await probe._tick()
		t += 1
	var p_speed := _pitch(n)
	var from := n.global_position
	probe._drive(0.0, 1.0, 0.0)
	var peak := 0.0
	var sum := 0.0
	var k := 0
	var bt := 0
	var min_contacts: int = v.wheel_count()
	var b0: int = v.bottomed
	var p_from := Vector3.ZERO
	var from_set := false
	while bt < 60 * 20 and v.kmh() > 0.5:
		await probe._tick()
		bt += 1
		if not from_set and v.kmh() <= 100.0:
			p_from = n.global_position
			from_set = true
		var d := p0 - _pitch(n)
		peak = maxf(peak, d)
		min_contacts = mini(min_contacts, v.contact_count())
		if bt >= 30 and v.kmh() > 20.0:
			sum += d
			k += 1
	probe._drive(0.0, 0.0, 0.0)
	return {"fromKmh": target, "pitchRestDeg": snappedf(p0, 0.01), "pitchBeforeDeg": snappedf(p_speed, 0.01), "peakDiveDeg": snappedf(peak, 0.01),
		"meanDiveDeg": snappedf(sum / maxf(1.0, k), 0.01), "stopFrom100M": snappedf((n.global_position - p_from).length(), 0.01) if from_set else null,
		"stopS": snappedf(bt / 60.0, 0.01), "minWheelsInContact": min_contacts, "bottomedTicks": int(v.bottomed) - b0,
		"runUpM": snappedf((from - n.global_position).length(), 0.1)}


## Nose up pitch in degrees.
static func _pitch(n: Node3D) -> float:
	var f := -n.global_transform.basis.z
	return rad_to_deg(asin(clampf(f.y, -1.0, 1.0)))


## Wheel spin: a hard launch (full throttle from rest for opts.launchS, 2 s): the driven wheels' largest tread slip and
## spin against the ground; then off the throttle with the handbrake for 1 s: the ticks the rear wheels read locked
## while the car still rolls, and their spin.
static func spin(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	await probe._stage(v, 0.5, 100.0)
	probe._drive(1.0, 0.0, 0.0)
	var max_slip := 0.0
	var max_ratio := 0.0
	for i in int(float(o.get("launchS", 2.0)) * 60.0):
		await probe._tick()
		for w in v.wheel_count():
			if v._drives[w] == 1 and v._hit[w] == 1:
				max_slip = maxf(max_slip, v.wheel_slip[w])
				var ground: float = absf(v.speed) / v.tune.radius
				max_ratio = maxf(max_ratio, v.wheel_spin[w] / maxf(ground, 1.0))
	var launch_kmh: float = v.kmh()
	probe._drive(0.0, 0.0, 0.0, true)
	var locked := 0
	var rolling := 0
	var rear_spin := 0.0
	for i in 60:
		await probe._tick()
		if absf(v.kmh()) < 1.0:
			continue
		rolling += 1
		var all := true
		for w in v.wheel_count():
			if v._front[w] == 0:
				rear_spin = maxf(rear_spin, absf(v.wheel_spin[w]))
				all = all and v.wheel_locked[w] == 1
		if all:
			locked += 1
	probe._drive(0.0, 0.0, 0.0)
	return {"launchKmh": snappedf(launch_kmh, 0.1), "maxDrivenSlipMs": snappedf(max_slip, 0.001),
		"maxSpinOverGround": snappedf(max_ratio, 0.001), "handbrakeRollingTicks": rolling, "rearLockedTicks": locked,
		"rearMaxSpinRadS": snappedf(rear_spin, 0.001)}
