## Pure maths of the cine camera (P2-107, moved from game/debug/reel_path.gd to the cine core in P2-487): camera paths
## from key lists, easing, dolly zoom, handheld shake, speed ramps and the rack focus depth of field. No nodes, no
## engine state: tested by game/tests/test_cine_path.gd. Used by game/cine/cine_camera.gd and the reel stills.
##
## A key is {t, pos: [x, y, z], look: [x, y, z], fov, roll, focus_m, hour}; only t and pos are required (look falls
## back to the next key's look or a point 10 m ahead). Positions and look points follow a Catmull-Rom spline with the
## key times as knots (Barry and Goldman), so a path with unequal gaps keeps a smooth speed through every key. Scalars
## (fov, roll, focus, hour) use the same spline, clamped to the range of the two keys around t (no overshoot).
extends RefCounted


## Eased 0..1: "linear", "in", "out", "inout" (default, smootherstep) or "none" (same as linear).
static func ease_t(u: float, kind: String) -> float:
	var x := clampf(u, 0.0, 1.0)
	match kind:
		"linear", "none":
			return x
		"in":
			return x * x * x
		"out":
			var y := 1.0 - x
			return 1.0 - y * y * y
		_:
			return x * x * x * (x * (x * 6.0 - 15.0) + 10.0)


## The keys sorted by t, with Vector3 pos and look and every scalar filled (missing values carried from neighbours).
static func normalise(keys: Array) -> Array:
	var out: Array = []
	for k: Variant in keys:
		if not (k is Dictionary) or not (k.get("pos") is Array):
			continue
		var d: Dictionary = k
		out.append({"t": float(d.get("t", 0.0)), "pos": _v3(d.pos), "look": _v3(d.look) if d.get("look") is Array else null,
			"fov": d.get("fov"), "roll": d.get("roll"), "focus_m": d.get("focus_m"), "hour": d.get("hour")})
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.t < b.t)
	# look: carried from the nearest key that has one, else 10 m ahead along the path
	for i in out.size():
		if out[i].look == null:
			var j := _nearest_with(out, i, "look")
			if j >= 0:
				out[i].look = out[j].look
			else:
				var ahead: Vector3 = out[mini(i + 1, out.size() - 1)].pos - out[maxi(i - 1, 0)].pos
				out[i].look = out[i].pos + (ahead.normalized() * 10.0 if ahead.length() > 1e-4 else Vector3(0, 0, -10))
	var defaults := {"fov": 60.0, "roll": 0.0, "focus_m": -1.0, "hour": -1.0}
	for key: String in defaults:
		for i in out.size():
			if out[i][key] == null:
				var j := _nearest_with(out, i, key)
				out[i][key] = float(out[j][key]) if j >= 0 else float(defaults[key])
			else:
				out[i][key] = float(out[i][key])
	return out


## The pose at time t of normalised keys: {pos, look, fov, roll, focus_m, hour} (focus_m and hour -1 when unset).
static func sample(keys: Array, t: float) -> Dictionary:
	if keys.is_empty():
		return {"pos": Vector3.ZERO, "look": Vector3(0, 0, -10), "fov": 60.0, "roll": 0.0, "focus_m": -1.0, "hour": -1.0}
	if keys.size() == 1 or t <= keys[0].t:
		return _pose(keys[0])
	if t >= keys[keys.size() - 1].t:
		return _pose(keys[keys.size() - 1])
	var i := 0
	while i < keys.size() - 2 and t > keys[i + 1].t:
		i += 1
	var k1: Dictionary = keys[i]
	var k2: Dictionary = keys[i + 1]
	var k0: Dictionary = keys[i - 1] if i > 0 else _phantom(k1, k2)
	var k3: Dictionary = keys[i + 2] if i + 2 < keys.size() else _phantom(k2, k1)
	var out := {}
	for f: String in ["pos", "look"]:
		out[f] = cr_vec(k0[f], k1[f], k2[f], k3[f], k0.t, k1.t, k2.t, k3.t, t)
	for f: String in ["fov", "roll", "focus_m", "hour"]:
		var v := cr_scalar(k0[f], k1[f], k2[f], k3[f], k0.t, k1.t, k2.t, k3.t, t)
		out[f] = clampf(v, minf(k1[f], k2[f]), maxf(k1[f], k2[f]))
	return out


## Catmull-Rom through p1 (at t1) and p2 (at t2) with the key times as knots (Barry and Goldman pyramid).
static func cr_vec(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t0: float, t1: float, t2: float, t3: float, t: float) -> Vector3:
	var a1 := _lerp_knots(p0, p1, t0, t1, t)
	var a2 := _lerp_knots(p1, p2, t1, t2, t)
	var a3 := _lerp_knots(p2, p3, t2, t3, t)
	var b1 := _lerp_knots(a1, a2, t0, t2, t)
	var b2 := _lerp_knots(a2, a3, t1, t3, t)
	return _lerp_knots(b1, b2, t1, t2, t)


static func cr_scalar(p0: float, p1: float, p2: float, p3: float, t0: float, t1: float, t2: float, t3: float, t: float) -> float:
	return cr_vec(Vector3(p0, 0, 0), Vector3(p1, 0, 0), Vector3(p2, 0, 0), Vector3(p3, 0, 0), t0, t1, t2, t3, t).x


## Dolly zoom (vertigo): the fov that keeps a subject of the width seen at distance d0 with fov0 the same size at d.
static func dolly_fov(fov0_deg: float, d0: float, d: float) -> float:
	var w := 2.0 * d0 * tan(deg_to_rad(fov0_deg) * 0.5)
	return clampf(rad_to_deg(2.0 * atan(w / (2.0 * maxf(d, 0.01)))), 2.0, 150.0)


## Light procedural handheld shake at time t: (pitch, yaw, roll) in degrees, three sines per axis with incommensurate
## frequencies and phases from the seed, so the same seed always shakes the same way. amp_deg is the rough peak.
static func shake(t: float, seed: int, amp_deg: float, freq_hz: float) -> Vector3:
	if amp_deg <= 0.0:
		return Vector3.ZERO
	var rng := RandomNumberGenerator.new()
	rng.seed = seed
	var out := Vector3.ZERO
	for axis in 3:
		var s := 0.0
		for h: float in [1.0, 2.13, 3.71]:
			var ph := rng.randf() * TAU
			s += sin(TAU * freq_hz * h * t + ph) / h
		out[axis] = s * amp_deg / 1.6 * (0.5 if axis == 2 else 1.0)
	return out


## The speed of the shot at output time u from speed keys [[u, speed], ...] (linear between keys, 1 with none).
static func speed_at(speed_keys: Array, u: float) -> float:
	if speed_keys.is_empty():
		return 1.0
	var prev: Array = speed_keys[0]
	if u <= float(prev[0]):
		return float(prev[1])
	for k: Variant in speed_keys:
		var cur: Array = k
		if u <= float(cur[0]):
			var span := float(cur[0]) - float(prev[0])
			var a := (u - float(prev[0])) / span if span > 1e-6 else 1.0
			return lerpf(float(prev[1]), float(cur[1]), a)
		prev = cur
	return float(prev[1])


## Footage time after `frames` output frames at `fps` under the speed keys (the sum of the speeds, frame by frame).
static func footage_time(speed_keys: Array, frames: int, fps: float) -> float:
	var tau := 0.0
	for f in frames:
		tau += speed_at(speed_keys, f / fps) / fps
	return tau


## The depth of field of a focus distance and an f-number: {near_m, near_trans_m, far_m, far_trans_m, amount}. A wide
## aperture (small f-number) gives a thin sharp zone and a strong blur.
static func dof(focus_m: float, aperture: float) -> Dictionary:
	var f := maxf(focus_m, 0.3)
	var n := clampf(aperture, 1.0, 22.0)
	var depth := f * n / 16.0 # half the sharp zone, metres
	return {
		"near_m": maxf(f - depth, 0.05), "near_trans_m": maxf((f - depth) * 0.8, 0.05),
		"far_m": f + depth, "far_trans_m": f * (1.0 + n / 4.0),
		"amount": clampf(0.28 * 2.8 / n, 0.03, 0.4),
	}


## The basis of a camera at pos looking at look with roll degrees (positive rolls the horizon clockwise).
static func look_basis(pos: Vector3, look: Vector3, roll_deg: float) -> Basis:
	var dir := look - pos
	if dir.length() < 1e-4:
		dir = Vector3(0, 0, -1)
	dir = dir.normalized()
	var up := Vector3.UP if absf(dir.dot(Vector3.UP)) < 0.999 else Vector3(0, 0, -1)
	var b := Basis.looking_at(dir, up)
	if absf(roll_deg) > 1e-5:
		b = b.rotated(dir, deg_to_rad(-roll_deg))
	return b


static func _pose(k: Dictionary) -> Dictionary:
	return {"pos": k.pos, "look": k.look, "fov": k.fov, "roll": k.roll, "focus_m": k.focus_m, "hour": k.hour}


## A key mirrored through k across `other` (end condition of the spline: a straight run in to the first key).
static func _phantom(k: Dictionary, other: Dictionary) -> Dictionary:
	var out := k.duplicate()
	out.t = 2.0 * k.t - other.t
	out.pos = 2.0 * (k.pos as Vector3) - (other.pos as Vector3)
	out.look = 2.0 * (k.look as Vector3) - (other.look as Vector3)
	for f: String in ["fov", "roll", "focus_m", "hour"]:
		out[f] = 2.0 * float(k[f]) - float(other[f])
	return out


static func _lerp_knots(a: Vector3, b: Vector3, ta: float, tb: float, t: float) -> Vector3:
	var span := tb - ta
	if absf(span) < 1e-9:
		return a
	return a.lerp(b, (t - ta) / span)


static func _nearest_with(keys: Array, i: int, field: String) -> int:
	for d in keys.size():
		for j: int in [i - d, i + d]:
			if j >= 0 and j < keys.size() and keys[j][field] != null:
				return j
	return -1


static func _v3(a: Variant) -> Vector3:
	var arr: Array = a
	return Vector3(float(arr[0]), float(arr[1]), float(arr[2]))
