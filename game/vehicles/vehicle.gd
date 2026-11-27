## The V2 vehicle (TECH.md "Vehicles (V2)", from the physics bench's vehicle_v2.gd, P0-017): our own raycast vehicle on
## a Jolt RigidBody3D for any wheel count. Each sim tick (SimClock.sim_tick, never its own _physics_process): one ray
## per wheel along the body's down axis, a spring and damper along the contact normal, then the tyre impulses of
## tyre_model.gd (grip per axle, a grip circle), steer lock by speed and gears from drive_input.gd, quadratic yaw
## damping against a spin, a handbrake on the rear wheels. All impulses are summed and sent to the server in two calls.
## A node faces -Z at rotation 0: heading h has rotation.y = -h (north is -Z, east +X; no negative scale).
## Staging: place() stands the vehicle on the ground under it and stops it; carry() moves it along a scripted path with
## the body frozen (perf and stream probes only).
## Two wheels (the scooter, P1-021): a hidden stabiliser (a roll spring and damper while a wheel touches) keeps the body
## upright, and the drawn body and wheels lean into a turn on the node `Lean` (the physics body never leans). Every
## body and wheel mesh hangs under `Lean`, whose origin is the ground point under the centre of mass.
## P2-357: the body, setup, staging and read-outs are in vehicle_core.gd; this file is the sim step, kept cheap: a
## RayCast3D per wheel (no Dictionary a ray), the tune's numbers read once a tick, each wheel's Ackermann angle worked
## out once, the small tyre_model.gd and suspension.gd formulas written out in the loops with the same operations in
## the same order (game/tests/test_vehicle_replay.gd holds every tune to its fixture exactly).
extends "res://vehicles/vehicle_core.gd"


func _ready() -> void:
	if not _built:
		# a .tres tune, or a platform car's build sheet fitted into one (P2-324)
		setup(PlatformCars.tune_at(tune_path) as Tune)
	if is_player:
		add_to_group("player")
		extras = PlayerExtras.attach(self)
		damage = CarDamage.attach(self)
	# every vehicle, driven or not: PlayerMode looks here for a door to get in by (P1-022)
	add_to_group("vehicles")
	_query.exclude = [get_rid()]
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and not _connected:
		clock.sim_tick.connect(sim_step)
		_connected = true
	place(position.x, position.z, -rotation.y, position.y)


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(sim_step)
		_connected = false


func _enter_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and is_node_ready() and not _connected:
		clock.sim_tick.connect(sim_step)
		_connected = true


func sim_step(dt: float) -> void:
	if _carried:
		return
	if _settling:
		_settle()
		return
	# No forces in the first tick after the body was made or unfrozen: the engine has not stepped it yet (the inverse
	# inertia tensor reads as identity until the first state sync).
	if not _stepped:
		_stepped = true
		return
	var t0 := Time.get_ticks_usec()
	if is_player:
		input.read()
	if damage != null: damage.before(dt)
	_step(dt)
	if damage != null: damage.after()
	cpu_us += Time.get_ticks_usec() - t0
	cpu_ticks += 1
	_update_wheels(dt)
	if extras != null: extras.step(dt)


func _settle() -> void:
	var xf := _staged
	_query.from = xf.origin + Vector3.UP * SETTLE_UP
	_query.to = xf.origin - Vector3.UP * SETTLE_REACH
	var hit := get_world_3d().direct_space_state.intersect_ray(_query)
	if hit.is_empty():
		return
	var pos: Vector3 = hit.position
	ground_y = pos.y
	_put(Transform3D(xf.basis, Vector3(xf.origin.x, pos.y + tune.ride_height(), xf.origin.z)))
	freeze = false
	_settling = false
	_stepped = false
	for i in _n:
		susp_len[i] = tune.rest
	_steer_angles()
	_update_wheels(0.0)


func _step(dt: float) -> void:
	var xf := global_transform
	var b := xf.basis
	var up := b.y
	var right := b.x
	var com := xf.origin
	var v := linear_velocity
	var w := angular_velocity
	input.update(tune, v.dot(-b.z) * 3.6, dt, DriveInput.driven_ms(wheel_spin, _drives, tune.radius, _axle_mode))
	if _dmg_on:
		# a damaged engine (P2-338): its power share (0 when it has stopped: no drive, no engine braking, no reverse);
		# hands off (no steer input at all), the free wheel lets the bent wheel's aligning moment take back most of its
		# bias (_align: the share of each wheel's bias left)
		input.engine *= _power
		input.engine_front *= _power
		_align = 1.0 - _self_align if absf(input.steer_in) < 0.001 else 1.0
	var inv_i := get_inverse_inertia_tensor()
	var inv_mass := 1.0 / mass
	var rest := tune.rest
	var radius := tune.radius
	var sum_j := Vector3.ZERO
	var sum_t := Vector3.ZERO
	contacts = 0
	var braked := 0
	var hit_stop := false

	if _axle_mode:
		# the platform suspension (P2-325): preloaded springs, bump stops, dampers in N s/m, anti-roll bars
		hit_stop = _springs(xf, up, right, com, v, w, dt)
		sum_j = _sj
		sum_t = _st
		braked = _braked
	else:
		var lo := rest - tune.travel
		var hi := rest + tune.travel
		var stiff := tune.stiffness
		var c_bump := tune.compression
		var c_reb := tune.relaxation
		var max_f := tune.max_force
		# suspension: one ray per wheel, spring and damper along the contact normal
		for i in _n:
			var hard := xf * _hard[i]
			var ray := _rays[i]
			ray.force_raycast_update()
			var cp := _cp
			var nrm := _cn
			if ray.is_colliding():
				cp = ray.get_collision_point()
				nrm = ray.get_collision_normal()
			elif _retry(i, hard, up, right):
				cp = _cp
				nrm = _cn
			else:
				_hit[i] = 0
				susp_len[i] = minf(hi, susp_len[i] + 0.02)
				susp_force[i] = 0.0
				continue
			wheel_hits[i] = cp
			var dist := (hard - cp).dot(up)
			var length := clampf(dist - radius, lo, hi)
			if dist - radius < lo:
				hit_stop = true
			var r := cp - com
			var denom := nrm.dot(up)
			var inv := 10.0
			var rel_vel := 0.0
			if denom > 0.1:
				inv = 1.0 / denom
				rel_vel = nrm.dot(v + w.cross(r)) * inv
			var force := stiff * (rest - length) * inv - (c_bump if rel_vel < 0.0 else c_reb) * rel_vel
			force = clampf(force * mass, 0.0, max_f)
			_hit[i] = 1
			_r[i] = r
			_nrm[i] = nrm
			susp_len[i] = length
			susp_force[i] = force
			contacts += 1
			if _drives[i] == 0 or input.engine == 0.0:
				braked += 1
			var j := nrm * (force * dt)
			sum_j += j
			sum_t += r.cross(j)
	if hit_stop:
		bottomed += 1

	# tyres: velocities after the suspension impulses, as the old controller did. The formulas of tyre_model.gd
	# (inv_mass_along, side_impulse, forward_impulse, grip_scale) written out in place, the same operations in the same
	# order (P2-357: a call each cost more than its maths; the replay fixtures hold them exact)
	var v2 := v + sum_j * inv_mass
	var w2 := w + inv_i * sum_t
	var steer := input.steer
	var hb := input.handbrake
	var brk0 := input.brake
	var eng_r := input.engine
	var eng_f := input.engine_front
	var s_damp := tune.side_damp
	var s_front := tune.side_front
	var s_rear := tune.side_rear
	var g_front := tune.grip_front
	var g_rear := tune.grip_handbrake if hb else tune.grip_rear
	var hb_brake := tune.handbrake
	var pitch := tune.pitch_influence
	var roll := tune.roll_influence
	_steer_angles()
	for i in _n:
		if _hit[i] == 0:
			wheel_drive[i] = 0.0
			continue
		var nrm := _nrm[i]
		var r := _r[i]
		var axle := right
		if _dmg_on:
			# a bent wheel (P2-338): its toe (and camber thrust) on top of the steer
			var ang := _toe[i] * _align + (_wsteer[i] if _steers[i] == 1 else 0.0)
			if ang != 0.0:
				axle = right.rotated(up, -ang)
		elif _steers[i] == 1 and steer != 0.0:
			axle = right.rotated(up, -_wsteer[i])
		axle = (axle - nrm * axle.dot(nrm)).normalized()
		var f := nrm.cross(axle)
		var vel := v2 + w2.cross(r)
		var front := _front[i] == 1
		var side := -s_damp * (s_front if front else s_rear) * axle.dot(vel) / (inv_mass + axle.dot((inv_i * r.cross(axle)).cross(r)))
		var brk := brk0
		var locked := hb and not front
		if locked:
			brk = maxf(brk, hb_brake)
		var eng := (eng_f if front else eng_r) if _drives[i] == 1 else 0.0
		var v_roll := f.dot(vel)
		var fi := 0.0
		if eng != 0.0:
			fi = eng * dt
		elif brk > 0.0:
			fi = clampf(-v_roll / (inv_mass + f.dot((inv_i * r.cross(f)).cross(r))) / maxf(1.0, braked), -brk, brk)
		var cap := susp_force[i] * dt * (g_front if front else g_rear)
		if _dmg_on:
			cap *= _gripk[i]
		var sq := fi * fi * 0.25 + side * side
		var k := cap / sqrt(sq) if sq > cap * cap else 1.0
		var fk := fi * k
		if _axle_mode:
			# the wheel's spin state after its tyre impulses (P2-325): the impulse asked for less the one the grip let through
			var s := Susp.spin(wheel_spin[i], v_roll, radius, _iw, fi - fk, absf(fk) * 0.5 / cap if cap > 0.0 else 0.0, fk, locked, dt)
			wheel_spin[i] = s.x
			wheel_slip[i] = s.y
			wheel_locked[i] = 1 if locked or (s.x == 0.0 and absf(v_roll) > 0.1) else 0
		fi = fk
		wheel_drive[i] = fk / dt if eng != 0.0 else 0.0
		side *= k
		var jf := f * fi
		sum_j += jf
		if pitch == 1.0:
			sum_t += r.cross(jf)
		else:
			# anti-dive and anti-squat (P2-325): the forward impulse acts higher, so less of its pitch moment reaches the body
			sum_t += (r - up * (r.dot(up) * (1.0 - pitch))).cross(jf)
		# the side impulse acts lower on the body than the contact point (roll influence), so the car leans less
		var rr := r - up * (r.dot(up) * (1.0 - roll))
		var js := axle * side
		sum_j += js
		sum_t += rr.cross(js)
		if _dmg_on and _flatd[i] > 0.0:
			# a flat's extra rolling drag at its own corner (P2-338): it pulls the car toward the flat, more with speed
			var fr := _flatd[i] * _rolling() * susp_force[i] * (1.0 + v_roll * v_roll / (_flat_v0 * _flat_v0)) * dt
			var jr := -f * clampf(v_roll * 0.5 / inv_mass, -fr, fr)
			sum_j += jr
			sum_t += r.cross(jr)
	# anti-spin: quadratic yaw damping, off on the handbrake so a drift stays free
	if not hb:
		sum_t -= up * (w.dot(up) * absf(w.dot(up)) * tune.yaw_damp * dt)
	# the hidden stabiliser: a roll spring and damper about the forward axis while a wheel touches
	if tune.roll_stiffness > 0.0 and contacts > 0:
		var fa := -b.z
		var tilt := up.cross(Vector3.UP).dot(fa)
		var i_roll := 1.0 / maxf(1e-6, fa.dot(inv_i * fa))
		sum_t += fa * (i_roll * (tune.roll_stiffness * tilt - tune.roll_damping * w.dot(fa)) * dt)
	# a platform drivetrain's air drag and rolling resistance (P2-327; zero for a hand written tune)
	apply_central_impulse(sum_j + input.drag_impulse(v, -b.z, contacts > 0, mass, dt))
	apply_torque_impulse(sum_t)


## Each steered wheel's angle this tick: the single track angle, or its own Ackermann angle (P2-357: worked out once
## for the tyres and the drawn wheels).
func _steer_angles() -> void:
	var steer := input.steer
	var share := tune.ackermann
	for i in _n:
		if _steers[i] == 1:
			_wsteer[i] = steer if share == 0.0 or steer == 0.0 else Susp.ackermann(steer, _hard[i].x, _ack[i], share)


## The platform suspension (P2-325): one ray per wheel for its compression from the ride position, then per wheel
## the preloaded spring and its bump stop, the anti-roll bar from the partner's compression and the damper, along the
## contact normal. Sums the impulses in _sj and _st; true when a wheel went past full bump.
func _springs(xf: Transform3D, up: Vector3, right: Vector3, com: Vector3, v: Vector3, w: Vector3, dt: float) -> bool:
	var rest := tune.rest
	var radius := tune.radius
	var last := tune.stop_last
	var rate_x := tune.stop_rate_x
	var engine_off := input.engine == 0.0
	var stop := false
	if _env:
		_env_step = absf(v.dot(xf.basis.z)) * dt
	_sj = Vector3.ZERO
	_st = Vector3.ZERO
	_braked = 0
	contacts = 0
	for i in _n:
		var hard := xf * _hard[i]
		var ray := _rays[i]
		ray.force_raycast_update()
		var cp := _cp
		if ray.is_colliding():
			cp = ray.get_collision_point()
			_nrm[i] = ray.get_collision_normal()
		elif _retry(i, hard, up, right):
			cp = _cp
			_nrm[i] = _cn
		else:
			_hit[i] = 0
			susp_x[i] = -_down[i]
			susp_len[i] = minf(rest + _down[i], susp_len[i] + 0.02)
			susp_force[i] = 0.0
			if _env:
				_gy[i] = NAN
				_env_e[i] = 0.0
			continue
		var x := rest - ((hard - cp).dot(up) - radius)
		if _env:
			var raw := x
			x += _envelope(i, cp.y, radius)
			# P2-563: the longer ray found ground past full droop and no edge holds the tyre: the wheel hangs
			if raw < -_down[i] and x < -_down[i]:
				_hit[i] = 0
				susp_x[i] = -_down[i]
				susp_len[i] = minf(rest + _down[i], susp_len[i] + 0.02)
				susp_force[i] = 0.0
				continue
		if _dmg_on:
			# a flat tyre (P2-338): its radius less, so the spring holds the corner lower
			x -= _flatm[i]
		_hit[i] = 1
		wheel_hits[i] = cp
		_r[i] = cp - com
		susp_x[i] = x
		# the drawn wheel never goes past full bump
		susp_len[i] = rest - minf(x, _up[i])
		if x > _up[i]:
			stop = true
	for i in _n:
		if _hit[i] == 0:
			continue
		# Susp.spring written out (the same operations): the preloaded spring and the progressive bump stop
		var x := susp_x[i]
		var rate := _k[i]
		var bump := _up[i]
		var f := _pre[i] + rate * x
		if x > bump - last and last > 0.0:
			var d := minf(x, bump) - (bump - last)
			f += rate_x * rate * d * d / (2.0 * last)
			if x > bump:
				f += _solid[i] * (x - bump)
		if _arb_of[i] >= 0:
			f += _arb_k[i] * (x - susp_x[_arb_of[i]])
		var nrm := _nrm[i]
		var r := _r[i]
		var denom := nrm.dot(up)
		var inv := 10.0
		var rel_vel := 0.0
		if denom > 0.1:
			inv = 1.0 / denom
			rel_vel = nrm.dot(v + w.cross(r)) * inv
		var force := maxf(0.0, f * inv - (_cb[i] if rel_vel < 0.0 else _cr[i]) * rel_vel)
		susp_force[i] = force
		contacts += 1
		if _drives[i] == 0 or engine_off:
			_braked += 1
		var j := nrm * (force * dt)
		_sj += j
		_st += r.cross(j)
	return stop


## The tyre over a step (P2-549): a ray finds a kerb's top the tick the wheel centre passes its edge, but a tyre of
## radius r meets the edge sqrt(2 r h - h^2) before it and climbs it on its circle. A rise of the hit (g, m) is taken
## as that climb: the effective ground starts the rise under the hit and comes up along the circle as the wheel rolls
## (_env_step a tick), so a kerb is a firm ramp over its climb, never one tick. A slope's rise in one tick is shorter
## than the wheel's roll, so it passes at once. A drop (P2-563) is the mirror: the tyre stays on the edge it rolls off
## while its centre runs s past it, the contact falling r - sqrt(r^2 - s^2), from half a tick's roll at the tick the
## ray sees the lower ground (the centre passed the edge somewhere in that tick) until the tyre meets the ground
## below. A slope's fall in one tick is less than that, so it passes at once too. Answers the compression to add (m).
func _envelope(i: int, g: float, r: float) -> float:
	var g0 := _gy[i]
	_gy[i] = g
	if is_nan(g0) or absf(g - g0) > r:
		_env_e[i] = 0.0
		_env_s[i] = 0.0
		return 0.0
	var e := _env_e[i] - (g - g0)
	if e < 0.0:
		var p := minf(-e, r)
		var d := sqrt(p * (2.0 * r - p)) - _env_step
		e = -(r - sqrt(r * r - d * d)) if d > 0.0 else 0.0
		_env_s[i] = 0.0
	elif e > 0.0:
		var s: float
		var h: float
		if _env_e[i] <= 0.0:
			# a new edge (the ground fell under the hit): the centre passed it somewhere in this tick
			h = e
			s = _env_step * 0.5
		else:
			# still on the edge: its height over the hit is what is left plus what the contact fell so far
			s = _env_s[i]
			h = e + (r - sqrt(r * r - s * s))
			s += _env_step
		e = maxf(0.0, h - (r - sqrt(r * r - s * s))) if s < r else 0.0
		_env_s[i] = s if e > 0.0 else 0.0
	else:
		_env_s[i] = 0.0
	_env_e[i] = e
	return e


## Wheel i's ray (its RayCast3D, P2-357) missed: a ray exactly on a shared edge of a triangle mesh can miss both
## triangles (a wheel on the centre line on a seam of the ground mesh), so look once more 1 cm to the side with the
## query; the hit in _cp and _cn, kept on the wheel's own line. False on a miss.
func _retry(i: int, hard: Vector3, up: Vector3, right: Vector3) -> bool:
	_query.from = hard + right * 0.01
	_query.to = _query.from - up * _reach[i]
	var hit := get_world_3d().direct_space_state.intersect_ray(_query)
	if hit.is_empty():
		return false
	edge_retries += 1
	_cp = (hit.position as Vector3) - right * 0.01
	_cn = hit.normal
	return true


func _update_wheels(dt: float) -> void:
	var fwd_speed := linear_velocity.dot(-global_transform.basis.z)
	if tune.lean_max > 0.0 and dt > 0.0:
		# lean into the turn: toward atan(lateral acceleration / g); a right turn has a negative yaw rate
		var yaw_rate := angular_velocity.dot(global_transform.basis.y)
		var want := clampf(atan(fwd_speed * -yaw_rate / 9.8), -tune.lean_max, tune.lean_max)
		lean = lerpf(lean, want, 1.0 - exp(-tune.lean_rate * dt))
		_lean_node.basis = Basis(Vector3.FORWARD, lean)
	var rest := tune.rest
	var radius := tune.radius
	var hb := input.handbrake
	var lean_at := _lean_node.position
	for i in _n:
		if not _axle_mode:
			wheel_spin[i] = fwd_speed / radius
		elif _hit[i] == 0 and hb and _front[i] == 0:
			wheel_spin[i] = 0.0
		_spin[i] = wrapf(_spin[i] - wheel_spin[i] * dt, -PI, PI)
		# the rig places its hubs itself, only as far as the camera needs (P2-349)
		var ma := _model_axle[i]
		var at := ma + Vector3(0, rest - susp_len[i], 0) if not is_nan(ma.x) else _hard[i] - Vector3(0, susp_len[i], 0) - lean_at
		var yaw := -_wsteer[i] if _steers[i] == 1 else 0.0
		if _dmg_on:
			yaw -= _toe_vis[i]
		if rig == null:
			_wheel_nodes[i].transform = Transform3D(Basis(Vector3.UP, yaw) * Basis(Vector3.RIGHT, _spin[i]), at)
		else:
			rig.set_wheel(i, at, yaw, _spin[i], dt if i == _n - 1 else -1.0)


## The rolling drag coefficient of the drivetrain (P2-338: a flat's extra drag), 0.015 without one.
func _rolling() -> float:
	return float(input.train.rolling) if input.train != null else 0.015
