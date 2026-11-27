## Suspension per axle of the V2 vehicle (P2-325, harness/design/VEHICLE_PLATFORM.md sections 2, 3 and 13): pure maths,
## unit tested (game/tests/test_suspension.gd). vehicle.gd steps it for a tune whose `spring_rate` has one entry per
## wheel; a tune without it steps the old spring per unit mass, unchanged.
## - Preloaded springs: travel is measured from the loaded ride position. x is the compression from there (m, positive
##   in bump); the spring pushes preload + rate x, so the static load sits at x 0 whatever the rate.
## - A progressive bump stop over the last `last` metres of bump: its rate climbs from 0 to rate_x times the spring
##   rate at full bump; past full bump the wheel is bottomed and the pressed stop adds SOLID_X times more.
## - Dampers in N s/m, one rate in bump and one in rebound.
## - An anti-roll bar per axle: a force rate times the left to right travel difference, up on the wheel that is pushed
##   further into bump, down on the other.
## - Ackermann: the inner front wheel turns more than the outer, a share of full Ackermann over parallel steer.
## - A spin state per wheel: rolling, spun up by drive the tyre cannot pass to the ground, locked by the handbrake or by
##   a brake past the grip.
## P2-357: vehicle.gd writes spring() out in its spring loop (the same operations); a change here is made there too.
## Units: metres, newtons, seconds, radians. No class_name: loaded by path.
extends RefCounted

## How fast a spun or slipping wheel comes back to rolling once the tyre grips again (1/s).
const SPIN_RELAX := 8.0
## The tyre's longitudinal slip at its peak grip (a road tyre): the slip at a share u of the grip is u times this.
const SLIP_PEAK := 0.1
## Below this ground speed the slip counts from it, so a launch from rest shows the wheel turning ahead of the car.
const SLIP_V0 := 2.0
## Past full bump the stop is fully pressed: this many times the spring rate more (a near solid stop), so a wheel that
## bottoms pushes its corner up within a tick or two.
const SOLID_X := 10.0
## The most a spun wheel's tread runs ahead of (or behind) the ground (m/s).
const SPIN_MAX_SLIP := 12.0


## The per wheel table vehicle.gd steps from a tune (packed arrays in wheel order): on (the tune has the platform
## suspension), rate, preload, bump, rebound, up and down travel, arb_of (the bar partner, -1 none) and arb_k, ack (a
## steered wheel's distance ahead of the mean rear axle, for Ackermann; set for every tune) and the spin inertia.
static func wheel_table(t: Resource, hard: PackedVector3Array, steers: PackedByteArray) -> Dictionary:
	var n := hard.size()
	var on: bool = t.axle_springs()
	var cols := {}
	for k: String in ["rate", "preload", "bump", "rebound", "up", "down", "arb_k", "ack", "solid"]:
		var a := PackedFloat64Array()
		a.resize(n)
		a.fill(0.0)
		cols[k] = a
	var arb_of := PackedInt32Array()
	arb_of.resize(n)
	arb_of.fill(-1)
	var rear_z := 0.0
	var rear_n := 0
	for i in n:
		if steers[i] == 0:
			rear_z += hard[i].z
			rear_n += 1
	for i in n:
		if steers[i] == 1 and rear_n > 0:
			cols.ack[i] = rear_z / rear_n - hard[i].z
		if on:
			cols.rate[i] = float(t.spring_rate[i])
			cols.preload[i] = _at(t.spring_preload, i, 0.0)
			cols.bump[i] = _at(t.damp_bump, i, 0.0)
			cols.rebound[i] = _at(t.damp_rebound, i, 0.0)
			cols.up[i] = _at(t.travel_up, i, t.travel)
			cols.down[i] = _at(t.travel_down, i, t.travel)
			cols.solid[i] = solid_rate(cols.rate[i], t.stop_rate_x, t.tyre_rate)
	if on:
		for bar: Array in t.anti_roll:
			var a := int(bar[0])
			var b := int(bar[1])
			if a >= 0 and a < n and b >= 0 and b < n and a != b:
				arb_of[a] = b
				arb_of[b] = a
				cols.arb_k[a] = float(bar[2])
				cols.arb_k[b] = float(bar[2])
	cols["on"] = on
	cols["arb_of"] = arb_of
	cols["inertia"] = t.wheel_inertia if t.wheel_inertia > 0.0 else 20.0 * t.radius * t.radius * 0.8
	return cols


static func _at(a: Array, i: int, fallback: float) -> float:
	return float(a[i]) if i < a.size() else fallback


## The rate added past full bump (N/m) to a wheel of spring rate `rate`: with a tyre rate (P2-549) the corner's whole
## rate there is the tyre's (the stop is solid, the spring's own rate is already counted); without one the near solid
## stop of P2-325, (rate_x + SOLID_X) times the spring rate.
static func solid_rate(rate: float, rate_x: float, tyre: float) -> float:
	return maxf(0.0, tyre - rate) if tyre > 0.0 else (rate_x + SOLID_X) * rate


## Spring and bump stop force (N) at compression x from the ride position: pre is the preload, bump the travel up to
## full bump; solid the rate past full bump (solid_rate; NAN: the P2-325 stop).
static func spring(x: float, rate: float, pre: float, bump: float, last: float, rate_x: float, solid := NAN) -> float:
	var f := pre + rate * x
	var s0 := bump - last
	if x > s0 and last > 0.0:
		var d := minf(x, bump) - s0
		# the stop's rate climbs linearly over its last metres: force = rate_x k d^2 / (2 last)
		f += rate_x * rate * d * d / (2.0 * last)
		if x > bump:
			f += ((rate_x + SOLID_X) * rate if is_nan(solid) else solid) * (x - bump)
	return f


## Damper force (N) at a suspension velocity v (m/s, negative in bump): it opposes the motion.
static func damper(v: float, bump: float, rebound: float) -> float:
	return -(bump if v < 0.0 else rebound) * v


## Anti-roll bar force (N) on wheel a with its partner b: rate times the travel difference (positive pushes a's body
## corner up). The partner gets the same force with the other sign.
static func anti_roll(x_a: float, x_b: float, rate: float) -> float:
	return rate * (x_a - x_b)


## The steer angle of one wheel: `steer` is the single track angle (positive turns right), `side` the wheel's x
## (right +), `base` its distance ahead of the rear axle, `share` the share of full Ackermann (0 parallel).
static func ackermann(steer: float, side: float, base: float, share: float) -> float:
	if share == 0.0 or steer == 0.0 or base <= 0.0:
		return steer
	var s := signf(steer)
	# the turn centre on the rear axle line, R out from the centre line toward the turn
	var r := base / tan(absf(steer))
	var full := s * atan2(base, r - s * side)
	return steer + share * (full - steer)


## The single track angle for a wished outer wheel lock (the inverse of ackermann for the outer wheel), solved by
## bisection: the fit uses it so the outer wheel meets the turning circle.
static func steer_for_outer(lock_outer: float, half_track: float, base: float, share: float) -> float:
	var lo := 0.0
	var hi := 1.4
	for i in 40:
		var mid := (lo + hi) * 0.5
		if absf(ackermann(mid, -half_track, base, share)) < lock_outer:
			lo = mid
		else:
			hi = mid
	return (lo + hi) * 0.5


## The roll arm and the anti-roll bar rates that give a roll gradient (P2-325 roll share). com_h is the centre of mass
## height, axis_h the roll axis height under it, deg_per_g the wished gradient; k_* the wheel rates, t_* the tracks,
## arb_* the spec's bar rates (their ratio is the front share of the bars). The rolled body's own weight adds to the
## roll moment (M g arm phi), so the stiffness covers it. Answers {influence, front, rear, springs, needed, short}.
static func roll_share(mass: float, g: float, com_h: float, axis_h: float, deg_per_g: float,
		k_f: float, k_r: float, t_f: float, t_r: float, arb_f: float, arb_r: float) -> Dictionary:
	var arm := maxf(0.0, com_h - axis_h)
	var grad := deg_to_rad(deg_per_g)
	var needed := mass * g * arm * (1.0 / grad + 1.0) if grad > 0.0 else 0.0
	var springs := 0.5 * (k_f * t_f * t_f + k_r * t_r * t_r)
	var bars := maxf(0.0, needed - springs)
	var wf := arb_f * t_f * t_f
	var wr := arb_r * t_r * t_r
	var share_f := wf / (wf + wr) if wf + wr > 0.0 else 0.5
	return {
		"influence": arm / com_h if com_h > 0.0 else 0.0,
		"front": bars * share_f / (t_f * t_f), "rear": bars * (1.0 - share_f) / (t_r * t_r),
		"springs": springs, "needed": needed, "short": needed < springs, "frontShare": share_f,
	}


## One tick of a wheel's spin (rad/s, positive rolling forward). v_roll is the ground speed along the wheel (m/s),
## excess the forward impulse the tyre could not pass to the ground this tick (N s, signed: drive past the grip spins
## the wheel up, a brake past it slows it to a lock), use the share of the grip the forward impulse used (0..1) and
## push its sign, locked true under the handbrake, inertia the wheel's spin inertia (kg m2).
## Answers Vector2(spin, slip speed at the tread in m/s).
static func spin(omega: float, v_roll: float, radius: float, inertia: float, excess: float, use: float, push: float,
		locked: bool, dt: float) -> Vector2:
	if locked:
		return Vector2(0.0, -v_roll)
	var u := omega * radius - v_roll
	if excess != 0.0:
		# the impulse the tyre could not pass works on the wheel's own inertia
		u = clampf(u + excess * radius * radius / maxf(inertia, 1e-3), -SPIN_MAX_SLIP, SPIN_MAX_SLIP)
		# a brake past the grip stops the wheel; it never turns it backwards
		if (v_roll + u) * v_roll < 0.0:
			return Vector2(0.0, -v_roll)
	else:
		# a gripping tyre settles at the slip its force needs (its slip curve below the peak)
		var target := SLIP_PEAK * clampf(use, 0.0, 1.0) * maxf(absf(v_roll), SLIP_V0) * signf(push)
		u = target + (u - target) * exp(-SPIN_RELAX * dt)
	return Vector2((v_roll + u) / radius, u)
