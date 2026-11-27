## The drive feel probes of the vehicle hook (P2-342, harness/design/VEHICLE_PLATFORM.md section 13): the launch squat,
## the turning circle at walking speed, full lock at a ladder of speeds (never tips) and the handbrake turn. Each takes
## the probe node (vehicle_probe.gd) for its input and staging helpers: the InputMap actions the way a player's keys
## do, sim ticks, place() as teleport does. Runs in the course scene, on the open pad (x -300 to 500, z -2400 to 150).
extends RefCounted

const PAD := Vector2(150.0, -900.0)


## Launch squat: full throttle from rest on the straight for opts.launchS (2 s). The squat is the nose up pitch against
## the pitch at rest: its peak, and the peak forward g.
static func squat(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	await probe._stage(v, 0.5, 100.0)
	var n := v as Node3D
	for i in 30:
		await probe._tick()
	var p0 := _pitch(n)
	probe._drive(1.0, 0.0, 0.0)
	var peak := 0.0
	var peak_g := 0.0
	var last: float = v.speed
	for i in int(float(o.get("launchS", 2.0)) * 60.0):
		await probe._tick()
		peak = maxf(peak, _pitch(n) - p0)
		var s: float = v.speed
		peak_g = maxf(peak_g, (s - last) * 60.0 / 9.8)
		last = s
	probe._drive(0.0, 1.0, 0.0)
	for i in 120:
		await probe._tick()
	probe._drive(0.0, 0.0, 0.0)
	return {"peakSquatDeg": snappedf(peak, 0.01), "pitchRestDeg": snappedf(p0, 0.01), "peakG": snappedf(peak_g, 0.01)}


## Turning circle at walking speed: full right lock at a held opts.kmh (5). Per tick the turn centre from the velocity
## and the yaw rate; the circle is kerb to kerb: twice the outer front tyre's centre distance from the turn centre
## plus a tyre width (the outer edge of the tyre).
static func walk_circle(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var target := float(o.get("kmh", 5.0))
	await probe._stage(v, PAD.x, PAD.y)
	var n := v as Node3D
	var t := 0
	while t < 60 * 10 and v.kmh() < target - 0.3:
		var c: Vector2 = probe._hold(v, target)
		probe._drive(c.x, c.y, 0.0)
		await probe._tick()
		t += 1
	var sum := 0.0
	var k := 0
	var yaw_sum := 0.0
	for i in 60 * 14:
		var c: Vector2 = probe._hold(v, target)
		probe._drive(c.x, c.y, 1.0)
		await probe._tick()
		if i < 60 * 5:
			continue
		var vel: Vector3 = (v as RigidBody3D).linear_velocity
		var w: float = (v as RigidBody3D).angular_velocity.y
		if absf(w) < 1e-3:
			continue
		# horizontal centre: p + (up x v) / w for a yaw rate w about +Y (the velocity turns about the centre)
		var p := n.global_position
		var to_c := Vector3.UP.cross(Vector3(vel.x, 0.0, vel.z)) / w
		var centre := Vector2(p.x + to_c.x, p.z + to_c.z)
		var far := 0.0
		for wi in v.wheel_count():
			if v._front[wi] != 1:
				continue
			var hp: Vector3 = n.global_transform * (v._hard[wi] as Vector3)
			far = maxf(far, Vector2(hp.x, hp.z).distance_to(centre))
		sum += far
		yaw_sum += w
		k += 1
	var angles := []
	for wi in v.wheel_count():
		if v._steers[wi] == 1:
			angles.append([snappedf(float(v._hard[wi].x), 0.001), snappedf(rad_to_deg(float(v._wsteer[wi])), 0.01)])
	var single: float = rad_to_deg(float(v.input.steer))
	probe._drive(0.0, 0.0, 0.0)
	var m := maxf(1.0, k)
	var r_outer := sum / m
	return {"kmhWant": target, "measuredTicks": k, "outerFrontRadiusM": snappedf(r_outer, 0.01), "steerDeg": snappedf(single, 0.01),
		"wheelSteerDeg": angles, "maxSteerDeg": snappedf(rad_to_deg(float(v.tune.max_steer)), 0.01),
		"turningCircleM": snappedf(2.0 * r_outer + float(v.tune.wheel_width), 0.01), "turnsRight": yaw_sum < 0.0}


## Full right lock held at each speed of opts.speeds ([20, 40, 60, 80] km/h) on the flat pad, 6 s a speed: the most
## roll, the fewest wheels down and whether the body tipped (up axis under 0.5) at each.
static func lock_ladder(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var rows := []
	var any_tip := false
	for s: Variant in o.get("speeds", [20, 40, 60, 80]):
		var target := float(s)
		await probe._stage(v, PAD.x - 200.0, PAD.y + 600.0)
		var n := v as Node3D
		var t := 0
		while t < 60 * 30 and v.kmh() < target - 0.5:
			var c: Vector2 = probe._hold(v, target)
			probe._drive(c.x, c.y, 0.0)
			await probe._tick()
			t += 1
		var max_roll := 0.0
		var min_up := 1.0
		var min_contacts: int = v.wheel_count()
		# the throttle stays at the hold (a driver keeping the speed through the lock), the wheel at full lock
		for i in 60 * 6:
			var c: Vector2 = probe._hold(v, target)
			probe._drive(c.x, c.y, 1.0)
			await probe._tick()
			max_roll = maxf(max_roll, absf(probe._roll_deg(n)))
			min_up = minf(min_up, n.global_transform.basis.y.y)
			min_contacts = mini(min_contacts, v.contact_count())
		probe._drive(0.0, 0.0, 0.0)
		var tipped := min_up < 0.5
		any_tip = any_tip or tipped
		rows.append({"kmh": target, "maxRollDeg": snappedf(max_roll, 0.01), "minWheelsInContact": min_contacts, "tipped": tipped})
	return {"rows": rows, "anyTipped": any_tip}


## Handbrake turn: up to opts.kmh (50) heading north on the pad, then full right lock with the handbrake (throttle off)
## until the heading has turned opts.releaseDeg (55), then the handbrake off, the wheel straight and the brake on to a
## stop. The aim is 90 degrees right of the start; the answer is the heading turned at rest and its error. opts.runs
## (5) runs, each from a new spot on the pad.
static func handbrake_turn(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var target := float(o.get("kmh", 50.0))
	var release := deg_to_rad(float(o.get("releaseDeg", 55.0)))
	var aim := deg_to_rad(float(o.get("aimDeg", 90.0)))
	var rows := []
	var worst := 0.0
	var within := 0
	var tol := float(o.get("toleranceDeg", 25.0))
	for run in int(o.get("runs", 5)):
		await probe._stage(v, PAD.x + 60.0 * run, PAD.y + 300.0)
		var n := v as Node3D
		var t := 0
		while t < 60 * 20 and v.kmh() < target:
			probe._drive(1.0, 0.0, 0.0)
			await probe._tick()
			t += 1
		var h0: float = v.heading
		var at_kmh: float = v.kmh()
		var turned := 0.0
		var hb_ticks := 0
		while hb_ticks < 60 * 4 and absf(turned) < release:
			probe._drive(0.0, 0.0, 1.0, true)
			await probe._tick()
			hb_ticks += 1
			turned = wrapf(v.heading - h0, -PI, PI)
		var stop_ticks := 0
		var max_roll := 0.0
		var min_up := 1.0
		while stop_ticks < 60 * 8 and (stop_ticks < 30 or v.kmh() > 0.5):
			probe._drive(0.0, 1.0, 0.0)
			await probe._tick()
			stop_ticks += 1
			max_roll = maxf(max_roll, absf(probe._roll_deg(n)))
			min_up = minf(min_up, n.global_transform.basis.y.y)
		probe._drive(0.0, 0.0, 0.0)
		turned = wrapf(v.heading - h0, -PI, PI)
		var err := rad_to_deg(absf(absf(turned) - aim))
		worst = maxf(worst, err)
		if err <= tol and min_up >= 0.5:
			within += 1
		rows.append({"atKmh": snappedf(at_kmh, 0.1), "turnedDeg": snappedf(rad_to_deg(turned), 0.1), "errorDeg": snappedf(err, 0.1),
			"handbrakeS": snappedf(hb_ticks / 60.0, 0.01), "stopS": snappedf(stop_ticks / 60.0, 0.01),
			"maxRollDeg": snappedf(max_roll, 0.01), "tipped": min_up < 0.5})
	return {"aimDeg": rad_to_deg(aim), "releaseDeg": rad_to_deg(release), "rows": rows, "within": within, "worstErrorDeg": snappedf(worst, 0.1)}


## Nose up pitch in degrees.
static func _pitch(n: Node3D) -> float:
	var f := -n.global_transform.basis.z
	return rad_to_deg(asin(clampf(f.y, -1.0, 1.0)))
