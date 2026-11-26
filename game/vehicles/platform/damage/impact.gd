## The hit (P2-336, harness/design/VEHICLE_PLATFORM.md section 11 "The hit"): a platform vehicle reads its contacts
## each sim tick (the point, the normal, the other body) and the change of its own velocity across the physics step,
## and answers the hits others read (`read`: one function, the dents and the health of car_damage.gd today, hanging
## parts and wheels later). It never changes the crash response (P2-318 owns that): it only turns on contact
## reporting (max_contacts_reported) and reads the body's state.
## - An impact is one run of ticks touching the same other body (a gap of GAP_TICKS ends it). Its speed change is the
##   length of the summed velocity changes over the ticks the car closes on it (faster than CLOSE_MS at the contact
##   point): a car held against a wall by its own engine, or grinding along it with the throttle held, closes at
##   nothing and adds nothing (summing those ticks turned a 25 km/h grind into a 27 km/h hit). It is held to the larger of the car's speed before the impact and now, so the small rebound of a head-on
##   hit does not count twice (a 30 km/h wall hit is a 30 km/h speed change).
## - Nothing under MIN_KMH: a touch leaves no hit.
## - Ground contacts (a normal within GROUND_COS of up: the hulls on the road when the springs bottom out) are left out.
## A hit is answered on the impact's first tick past MIN_KMH, then only on ticks it grows or slides.
## - P2-465: a quiet tick reads no contact: one whose contact points closed at under CLOSE_MS at the step's start (the
##   car's speed and turn then, REACH from its centre of mass) and slide at under SLIDE_MS now can neither start nor grow
##   an impact nor scrape, so the live impacts are only kept alive (round 2: the speed test alone missed a car held on
##   the wall by its engine, whose velocity changes every tick, and read 8 contacts a tick there).
## A hit: {event, other (instance id), tick, first (the impact's first tick with a hit), contactTick (its first contact),
## point (world, the mean of its contact points), normal (world, unit, into the car: the way the other body pushes),
## spread (m, the contact points round their mean), kmh (the speed change so far), slideKmh (the contact point's
## speed along the other body), slideDir (world, unit)}.
## Call read(dt) at the start of the tick (before the car's own impulses) and after() once they are applied.
## No class_name: loaded by path.
extends RefCounted

const MIN_KMH := 4.0
const GAP_TICKS := 4
const CLOSE_MS := 0.25
const SLIDE_MS := 1.0
const GROUND_COS := 0.75
const MAX_CONTACTS := 8
## No contact point of a car is farther than this from its centre of mass (m; a long car's corner, P2-465 read's quiet
## test).
const REACH := 3.2
## The room the quiet test leaves for the turn a step's contacts could add (m/s at REACH).
const QUIET_TURN := 0.35
const _NONE := {}
## The last quiet tick (read): every live impact was still touching then.
var _touch := -100
var _grav := Vector3.ZERO
var _grav_dt := -1.0

const SimClockScript := preload("res://core/sim_clock.gd")

var vehicle: RigidBody3D
var _clock: SimClockScript
var _st: PhysicsDirectBodyState3D
var _v_end := Vector3.ZERO
var _w_end := Vector3.ZERO
var _tick_end := -100
var _events := {}
var _next_event := 1
var hits: Array[Dictionary] = []
## Script cost of read() and after(), summed (us) over ticks; the ticks with a contact apart.
var cpu_us := 0
var ticks := 0
var contact_ticks := 0
var contact_us := 0
## The contact read's scratch (P2-465): the groups (other body, summed point and normal, count) and each contact's point
## and group, MAX_CONTACTS long, sized once (setup).
var _g_other := PackedInt64Array()
var _g_p := PackedVector3Array()
var _g_n := PackedVector3Array()
var _g_k := PackedInt32Array()
var _c_p := PackedVector3Array()
var _c_g := PackedInt32Array()


func setup(v: RigidBody3D) -> void:
	vehicle = v
	v.max_contacts_reported = MAX_CONTACTS
	# (packed arrays are values: each sized by name)
	_g_other.resize(MAX_CONTACTS)
	_g_p.resize(MAX_CONTACTS)
	_g_n.resize(MAX_CONTACTS)
	_g_k.resize(MAX_CONTACTS)
	_c_p.resize(MAX_CONTACTS)
	_c_g.resize(MAX_CONTACTS)
	_clock = v.get_node_or_null("/root/SimClock") as SimClockScript


func _tick() -> int:
	return _clock.ticks if _clock != null else Engine.get_physics_frames()


## This tick's hits (also kept in `hits`).
func read(dt: float) -> Array[Dictionary]:
	var t0 := Time.get_ticks_usec()
	if not hits.is_empty():
		hits.clear()
	var tick := _tick()
	var fresh := _tick_end == tick - 1
	# the body's state object lives as long as the body: fetched once
	if _st == null:
		_st = PhysicsServer3D.body_get_direct_state(vehicle.get_rid())
	var st := _st
	var n := st.get_contact_count() if st != null else 0
	var quiet := false
	if n > 0 and fresh:
		var v_now := st.linear_velocity
		# P2-465: a quiet tick (no contact point closed at CLOSE_MS at the step's start, none slides at SLIDE_MS now) can
		# neither start nor grow an impact nor scrape: the contacts are not read and the live impacts stay alive (_touch)
		# (the turn now is taken as the step's start's with QUIET_TURN of room: a getter less on the quiet ticks)
		var wr := _w_end.length() * REACH
		var vq := v_now.length()
		if _v_end.length() + wr < CLOSE_MS and vq + wr < SLIDE_MS - QUIET_TURN:
			quiet = true
			_touch = tick
		else:
			_read_contacts(st, mini(n, MAX_CONTACTS), tick, v_now, st.angular_velocity, v_now - _v_end - _gravity(st, dt) * dt)
	if not quiet and not _events.is_empty():
		var stale := false
		for k: int in _events:
			if tick - maxi(int(_events[k].last), _touch) > GAP_TICKS:
				stale = true
				break
		if stale:
			for k: int in _events.keys():
				if tick - maxi(int(_events[k].last), _touch) > GAP_TICKS:
					_events.erase(k)
	var us := Time.get_ticks_usec() - t0
	cpu_us += us
	ticks += 1
	if n > 0:
		contact_ticks += 1
		contact_us += us
	return hits


## Gravity does not change in a run: read once (a call less a tick).
func _gravity(st: PhysicsDirectBodyState3D, dt: float) -> Vector3:
	if _grav_dt != dt:
		_grav = st.total_gravity
		_grav_dt = dt
	return _grav


func _read_contacts(st: PhysicsDirectBodyState3D, n: int, tick: int, v_now: Vector3, w_now: Vector3, dv: Vector3) -> void:
	var com := vehicle.global_position
	# the contacts of each other body (P2-465: in arrays sized once, no dictionary or array made a contact): summed
	# points and normals (the normal turned to point into the car), and each kept contact's point and group (spread)
	var ng := 0
	var nc := 0
	for i in n:
		var nrm := st.get_contact_local_normal(i)
		if absf(nrm.y) > GROUND_COS:
			continue
		var p := st.get_contact_local_position(i)
		if nrm.dot(com - p) < 0.0:
			nrm = -nrm
		var other := st.get_contact_collider_id(i)
		var gi := -1
		for j in ng:
			if _g_other[j] == other:
				gi = j
				break
		if gi < 0:
			gi = ng
			ng += 1
			_g_other[gi] = other
			_g_p[gi] = p
			_g_n[gi] = nrm
			_g_k[gi] = 1
		else:
			_g_p[gi] += p
			_g_n[gi] += nrm
			_g_k[gi] += 1
		_c_p[nc] = p
		_c_g[nc] = gi
		nc += 1
	for gi in ng:
		var other := _g_other[gi]
		var p: Vector3 = _g_p[gi] / float(_g_k[gi])
		var nrm: Vector3 = _g_n[gi].normalized()
		var spread := 0.0
		for ci in nc:
			if _c_g[ci] == gi:
				spread = maxf(spread, _c_p[ci].distance_to(p))
		var vp_before := _v_end + _w_end.cross(p - com)
		var closing := maxf(0.0, -vp_before.dot(nrm))
		var vp_now := v_now + w_now.cross(p - com)
		var slide_v := vp_now - nrm * vp_now.dot(nrm)
		var slide := slide_v.length()
		var ev: Dictionary = _events.get(other, _NONE)
		if ev.is_empty():
			ev = {"id": _next_event, "sum": Vector3.ZERO, "contact": tick, "first": -1, "last": tick, "v0": _v_end.length(), "peak": 0.0}
			_next_event += 1
			_events[other] = ev
		ev.last = tick
		if closing > CLOSE_MS:
			ev.sum += dv
		var kmh := minf((ev.sum as Vector3).length(), maxf(float(ev.v0), v_now.length())) * 3.6
		var peak := float(ev.peak)
		var grew := kmh > peak + 0.01
		if grew:
			peak = kmh
			ev.peak = kmh
		if peak < MIN_KMH:
			continue
		var first := int(ev.first) < 0
		# a hit only when the impact grew, or the car slides along the other body (a scrape lays its marks)
		if not first and not grew and slide < SLIDE_MS:
			continue
		if first:
			ev.first = tick
		hits.append({"event": ev.id, "other": other, "tick": tick, "first": first, "contactTick": ev.contact, "point": p,
			"normal": nrm, "spread": spread, "kmh": peak, "slideKmh": slide * 3.6,
			"slideDir": slide_v / slide if slide > 1e-4 else Vector3.ZERO})


## After the car's own impulses: the velocity the physics step starts from.
func after() -> void:
	var t0 := Time.get_ticks_usec()
	if _st != null:
		_v_end = _st.linear_velocity
		_w_end = _st.angular_velocity
	else:
		_v_end = vehicle.linear_velocity
		_w_end = vehicle.angular_velocity
	_tick_end = _tick()
	cpu_us += Time.get_ticks_usec() - t0


## The impacts going on: {id, contactTick, firstHitTick, kmh}.
func live() -> Array:
	var out := []
	for k: int in _events:
		var e: Dictionary = _events[k]
		out.append({"id": e.id, "contactTick": e.contact, "firstHitTick": e.first, "kmh": snappedf(float(e.peak), 0.01)})
	return out
