## Debug probes of the V2 vehicle for the harness: the hook vehicle(cmd, opts) of docs/GAME_HOOKS.md (P1-020). A child
## of the debug server, made on its first call. The feel probes drive the player's vehicle with the InputMap actions
## (Input.action_press, the way a player's keys do) and measure in sim ticks; they stage the vehicle with place() the
## way teleport does. Run in the course scene (scene id `course`, game/scenes/course/).
##   info                    the player vehicle: tune, speed, heading, gear, contacts, health, script cost, camera view;
##                           a drivetrain tune (P2-327) adds rpm, load and engine {rpm, gear, load, torqueNm, ...}
##   use {id}                the player drives another vehicle (game/data/vehicles/<id>.tres: car, auto, scooter,
##                           patrol_car; or a platform car, game/data/vehicles/platform/cars/<id>.json, P2-324), made
##                           where the old one stands; the chase camera takes it in its tune's view
##   run {test}              one feel probe, answers its numbers: straight (latency, 0 to opts.mark km/h (100), top
##                           speed, opts.brakeFrom (100) to 0; opts.until "<kmh>" stops the throttle 1 km/h over it),
##                           lock (full right lock radius at a held speed, opts.kmh, default 38), kerb (a one-sided
##                           0.15 m kerb at 40 km/h), flyover (the deck joints at 100 km/h), gali (the course gali's
##                           right angle corner with scripted inputs: wall clearance), stable (30 s full throttle on
##                           the straight, then a slalom at 40 km/h: roll, lean, wheels down); P2-325 (the suspension,
##                           game/debug/susp_routes.gd): bounce (a push at each axle at rest: ride and damped
##                           frequency, damping, cycles to settle), circle (opts.radius 30 m at opts.kmh 52: roll,
##                           lateral g, wheels down), dive (full brake from opts.kmh 100: pitch), spin (a hard launch,
##                           then the handbrake: tread slip, locked ticks); kerb and flyover also count bottomed ticks
##                           P2-327 (the drivetrain, game/debug/engine_routes.gd): engine (full throttle on the straight:
##                           0 to 100, the shifts, the rpm range, the top speed), coast (foot off from opts.kmh 100 for
##                           5 s), ramp (the north flyover ramp at opts.kmh 100 with full throttle over its grade)
##                           P2-342 (the drive feel, game/debug/feel_routes.gd): squat (launch pitch), walk_circle (the
##                           kerb to kerb turning circle at opts.kmh 5), lock_ladder (full lock at opts.speeds: roll,
##                           tipped), handbrake_turn (opts.runs handbrake turns at opts.kmh 50 aimed at 90 degrees)
##                           P2-549 (game/debug/ride_routes.gd): ride (the course ride lane at opts.kmh 40: up a 0.15 m
##                           kerb, off it, over a 1.2 m median: heave, pitch, wheel travel, airborne ticks, settle)
##   cost {n, id}            n more vehicles (not the player; opts.id the tune or platform car they are, default the
##                           player's car) drive on the straight: cost per vehicle per tick (the median physics
##                           iteration with them less without, over n; run it windowed at time scale 4); opts.rig
##                           fixes their rig pose level (full, wheels, none; default auto: from the camera, P2-349)
##   camrec {on}             records every drawn frame: camera height over the vehicle, camera inside geometry, a wall
##                           between the vehicle and the camera; {on: false} stops and answers the numbers; P2-342:
##                           opts.ahead (m) also counts the frames where the road point that far ahead is off screen
##                           (aheadOffFrames, aheadWorst)
##   bumps {on}              P2-769 (game/debug/bump_probe.gd): the player vehicle's touches with traffic and parked
##                           vehicles each sim tick; {on: false} stops and answers {ticks, contactTicks, touches, list}
extends Node

const Course := preload("res://bench/physics/course.gd")
const Routes := preload("res://debug/vehicle_routes.gd")
const SuspRoutes := preload("res://debug/susp_routes.gd")
const EngineRoutes := preload("res://debug/engine_routes.gd")
const FeelRoutes := preload("res://debug/feel_routes.gd")
const RideRoutes := preload("res://debug/ride_routes.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const BumpProbe := preload("res://debug/bump_probe.gd")
const ACTIONS := ["throttle", "brake", "steer_left", "steer_right", "handbrake"]

var _rec := false
var _rec_out := {}
var _rec_ahead := 0.0
var _down := PhysicsRayQueryParameters3D.new()
var _sphere := PhysicsShapeQueryParameters3D.new()
var _ray := PhysicsRayQueryParameters3D.new()


func _ready() -> void:
	var s := SphereShape3D.new()
	s.radius = 0.1
	_sphere.shape = s
	_sphere.collision_mask = 1
	_ray.collision_mask = 1
	_down.collision_mask = 1


func hook(a: Array) -> Dictionary:
	var cmd: String = a[0] if a.size() > 0 and a[0] is String else "info"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	var v := _vehicle()
	if v == null:
		return {"ok": false, "error": "vehicle(%s): no V2 vehicle in the group player" % cmd}
	match cmd:
		"info":
			return {"ok": true, "result": info(v)}
		"use":
			var id := str(o.get("id", "car"))
			var path := "res://data/vehicles/%s.tres" % id
			if id.is_valid_filename() and not ResourceLoader.exists(path):
				# a platform car (P2-324): its build sheet, fitted when the vehicle loads it
				path = PlatformCars.path_of(id)
			if not id.is_valid_filename() or path == "":
				return {"ok": false, "error": "vehicle(use): no tune res://data/vehicles/%s.tres and no platform car %s" % [id, id]}
			return {"ok": true, "result": await _use(v, path)}
		"run":
			if get_tree().current_scene == null or not get_tree().current_scene.has_method("ground_y"):
				return {"ok": false, "error": "vehicle(run): the feel probes run in the course scene (load('course'))"}
			var res: Dictionary = await _run(v, str(o.get("test", "")), o)
			_release()
			if res.has("error"):
				return {"ok": false, "error": "vehicle(run): %s" % res.error}
			return {"ok": true, "result": res}
		"cost":
			var cid := str(o.get("id", ""))
			var cpath := "" if cid == "" else ("res://data/vehicles/%s.tres" % cid if ResourceLoader.exists("res://data/vehicles/%s.tres" % cid) else PlatformCars.path_of(cid))
			if cid != "" and (not cid.is_valid_filename() or cpath == ""):
				return {"ok": false, "error": "vehicle(cost): no tune or platform car %s" % cid}
			var lv := ["full", "wheels", "none", "auto"].find(str(o.get("rig", "auto")))
			if lv < 0:
				return {"ok": false, "error": "vehicle(cost): rig is auto, full, wheels or none"}
			return {"ok": true, "result": await _cost(v, int(o.get("n", 16)), cpath, lv if lv < 3 else -1)}
		"camrec":
			if bool(o.get("on", false)):
				_rec = true
				_rec_out = {"frames": 0, "minAboveM": 1e9, "insideFrames": 0, "blockedFrames": 0, "worst": [], "minDistM": 1e9}
				# P2-342: opts.ahead (m) also checks a road point that far ahead of the vehicle is on screen each frame
				_rec_ahead = float(o.get("ahead", 0.0))
				if _rec_ahead > 0.0:
					_rec_out["aheadM"] = _rec_ahead
					_rec_out["aheadOffFrames"] = 0
					_rec_out["aheadWorst"] = []
				return {"ok": true, "result": {"recording": true}}
			_rec = false
			return {"ok": true, "result": _rec_out}
		"bumps":
			var bp := get_node_or_null("Bumps") as BumpProbe
			if bp == null:
				bp = BumpProbe.new()
				bp.name = "Bumps"
				add_child(bp)
			if bool(o.get("on", false)):
				return {"ok": true, "result": bp.start(v as RigidBody3D)}
			return {"ok": true, "result": bp.stop()}
	return {"ok": false, "error": "vehicle(cmd): unknown cmd %s (info, use, run, cost, camrec, bumps)" % cmd}


func info(v: Node) -> Dictionary:
	var cam := get_viewport().get_camera_3d()
	var eng: Dictionary = v.input.engine_info()
	return {
		"tune": v.tune.to_dict(), "kmh": snappedf(v.kmh(), 0.01), "heading": v.heading, "gear": v.input.gear,
		"contacts": v.contact_count(), "health": v.health, "settled": v.is_settled(), "edgeRetries": v.edge_retries,
		"scriptUsPerTick": snappedf(float(v.cpu_us) / maxf(1.0, v.cpu_ticks), 0.01),
		"camera": {"view": cam.view, "lookingBack": cam.looking_back, "fov": cam.fov} if cam != null and "view" in cam else null,
		# the drivetrain (P2-327): null for a tune that drives the gear table
		"rpm": eng.get("rpm"), "load": eng.get("load"), "engine": eng if not eng.is_empty() else null,
		# P2-447: the drive force each tyre put on the road on the last tick (N; front left, front right, then the rear)
		"wheelDriveN": Array(v.wheel_drive).map(func(f: float) -> float: return roundf(f)) if "wheel_drive" in v else null,
	}


## Swaps the player's vehicle for one with another tune, standing where the old one stood (same node name, so the
## chase camera's target path finds it; the camera snaps to it in its tune's view).
func _use(v: Node, path: String) -> Dictionary:
	if v.tune_path == path:
		return info(v)
	_release()
	var old := v as Node3D
	var parent := old.get_parent()
	var nm := old.name
	var foot: Vector3 = v.foot_position()
	var h: float = v.heading
	var idx := old.get_index()
	parent.remove_child(old)
	old.queue_free()
	var nv: RigidBody3D = Vehicle.new()
	nv.tune_path = path
	nv.name = nm
	nv.position = foot
	nv.rotation.y = -h
	parent.add_child(nv)
	parent.move_child(nv, idx)
	for i in 240:
		await _tick()
		if nv.is_settled() and i > 10:
			break
	return info(nv)


func _vehicle() -> Node:
	for p in get_tree().get_nodes_in_group("player"):
		if p.has_method("foot_position"):
			return p
	return null


func _clock() -> Node:
	return get_node("/root/SimClock")


func _tick() -> void:
	await _clock().sim_tick


func _ticks(n: int) -> void:
	for i in n:
		await _clock().sim_tick


## Pedals and steer through the InputMap actions, the way a player's keys do.
func _drive(th: float, br: float, st: float, hb := false) -> void:
	_press("throttle", th)
	_press("brake", br)
	_press("steer_left", maxf(0.0, -st))
	_press("steer_right", maxf(0.0, st))
	_press("handbrake", 1.0 if hb else 0.0)


func _press(action: String, s: float) -> void:
	if s > 0.0:
		Input.action_press(action, clampf(s, 0.0, 1.0))
	else:
		Input.action_release(action)


func _release() -> void:
	for a: String in ACTIONS:
		Input.action_release(a)


## Throttle and brake that hold a speed (a driver's foot).
static func _hold(v: Node, target: float) -> Vector2:
	var e: float = target - v.kmh()
	if e < -6.0:
		return Vector2(0.0, clampf(-e * 0.05, 0.0, 1.0))
	return Vector2(clampf(e * 1.0, 0.0, 1.0), 0.0)


## Steer toward a world point with a light hand.
static func _steer_to(v: Node, aim: Vector3, gain: float) -> float:
	var f: Vector3 = v.fwd()
	var to: Vector3 = aim - (v as Node3D).global_position
	to.y = 0.0
	f.y = 0.0
	if to.length_squared() < 0.0001 or f.length_squared() < 0.0001:
		return 0.0
	return clampf(-f.normalized().cross(to.normalized()).y * gain, -1.0, 1.0)


func _stage(v: Node, x: float, z: float, h := 0.0) -> void:
	_release()
	var y: float = get_tree().current_scene.ground_y(x, z)
	v.place(x, z, h, 0.0 if is_nan(y) else y)
	for i in 240:
		await _tick()
		if v.is_settled() and i > 60:
			break


func _roll_deg(v: Node3D) -> float:
	return rad_to_deg(asin(clampf(v.global_transform.basis.x.y, -1.0, 1.0)))


func _run(v: Node, test: String, o: Dictionary) -> Dictionary:
	match test:
		"straight":
			return await _straight(v, str(o.get("until", "top")), float(o.get("mark", 100.0)), float(o.get("brakeFrom", 100.0)), float(o.get("x", 0.0)))
		"lock":
			return await _lock(v, float(o.get("kmh", 38.0)))
		"gali":
			return await Routes.gali(self, v, o)
		"stable":
			return await Routes.stable(self, v, o)
		"bounce":
			return await SuspRoutes.bounce(self, v, o)
		"circle":
			return await SuspRoutes.circle(self, v, o)
		"dive":
			return await SuspRoutes.dive(self, v, o)
		"spin":
			return await SuspRoutes.spin(self, v, o)
		"engine":
			return await EngineRoutes.engine(self, v, o)
		"coast":
			return await EngineRoutes.coast(self, v, o)
		"ramp":
			return await EngineRoutes.ramp(self, v, o)
		"squat":
			return await FeelRoutes.squat(self, v, o)
		"walk_circle":
			return await FeelRoutes.walk_circle(self, v, o)
		"lock_ladder":
			return await FeelRoutes.lock_ladder(self, v, o)
		"handbrake_turn":
			return await FeelRoutes.handbrake_turn(self, v, o)
		"ride":
			return await RideRoutes.ride(self, v, o)
		"kerb":
			var x: float = Course.SLAB_SIDE[0] - v.tune.half_track() + 0.25
			var r: Dictionary = await _lane(v, "kerb", x, 30.0, -30.0, -105.0, 40.0)
			return r
		"flyover":
			# the deck joints are every 20 m from 20 m into the deck; the window runs from 10 m before the first to 10 m
			# after the last. Wheels off the ground before the window (the ramp's crest curve, P1-044: near 0 at 100 km/h)
			# are counted apart (lossTicksBefore), they are not a joint.
			var deck_z0: float = Course.RAMP_START - Course.RAMP_LEN
			var first: float = deck_z0 - Course.DECK_SEG + 10.0
			var last: float = deck_z0 - Course.DECK_SEG * (Course.DECK_SEGS - 1) - 10.0
			return await _lane(v, "flyover", Course.FLYOVER_X, 140.0, first, last, 100.0)
	return {"error": "unknown test '%s' (straight, lock, kerb, flyover, gali, stable, bounce, circle, dive, spin, engine, coast, ramp, squat, walk_circle, lock_ladder, handbrake_turn, ride)" % test}


## Full throttle from rest on the straight, then full brake. `until`: "top" (until the speed stops growing) or a speed
## ("100": the throttle stops at 101 km/h). `mark` is the speed of the 0 to mark time, `brake_from` the speed the
## brake distance counts from (the zeroTo100 and brakeFrom100 keys answer these too). `x` moves the start across the
## straight (0: on the course mesh's seam at x 0).
func _straight(v: Node, until: String, mark: float = 100.0, brake_from: float = 100.0, x: float = 0.0) -> Dictionary:
	await _stage(v, x, 100.0)
	var n := v as Node3D
	var p0 := n.global_position
	var f0: Vector3 = v.fwd()
	# rest noise (a three wheeler still rocks a little after staging): latency counts from the speed at the press
	var v_rest: float = v.linear_velocity.dot(f0)
	_drive(1.0, 0.0, 0.0)
	var t := 0
	var lat_v := -1
	var first := []
	var t100 := -1
	var d100 := NAN
	var last := 0.0
	var top := 0.0
	while t < 60 * 120:
		await _tick()
		t += 1
		var kmh: float = v.kmh()
		if lat_v < 0 and v.linear_velocity.dot(f0) - v_rest > 0.02:
			lat_v = t - 1
		if t <= 6:
			first.append(snappedf(v.linear_velocity.dot(f0), 0.0001))
		if t100 < 0 and kmh >= mark:
			t100 = t
			d100 = (n.global_position - p0).dot(f0)
		top = maxf(top, kmh)
		if until != "top" and kmh >= float(until) + 1.0:
			break
		if t % 180 == 0:
			if t > 900 and kmh - last < 0.1:
				break
			last = kmh
	var steady: float = v.kmh()
	var top_s := t / 60.0
	var top_dist := (n.global_position - p0).dot(f0)
	_drive(0.0, 1.0, 0.0)
	var p_from := Vector3.ZERO
	var t_from := -1
	var bt := 0
	while bt < 60 * 30:
		await _tick()
		bt += 1
		if t_from < 0 and v.kmh() <= brake_from:
			t_from = bt
			p_from = n.global_position
		if v.kmh() < 0.5:
			break
	_drive(0.0, 0.0, 0.0)
	var stop := n.global_position
	return {
		"latencyTicks": lat_v, "zeroTo100S": snappedf(t100 / 60.0, 0.01) if t100 > 0 else null,
		"zeroTo100DistanceM": snappedf(d100, 0.1) if t100 > 0 else null,
		"topSpeedKmh": snappedf(steady, 0.1), "peakSpeedKmh": snappedf(top, 0.1), "topReachedAfterS": snappedf(top_s, 0.1),
		"topDistanceM": roundf(top_dist), "brakeFrom100M": snappedf((stop - p_from).length(), 0.01) if t_from > 0 else null,
		"brakeTimeS": snappedf((bt - t_from) / 60.0, 0.01) if t_from > 0 else null,
		"lateralDriftM": snappedf(absf(stop.x - p0.x), 0.001), "gear": v.input.gear,
		"markKmh": mark, "zeroToMarkS": snappedf(t100 / 60.0, 0.01) if t100 > 0 else null,
		"brakeFromKmh": brake_from, "brakeFromM": snappedf((stop - p_from).length(), 0.01) if t_from > 0 else null,
		"enteredBrakeKmh": snappedf(top, 0.1), "firstTicksMs": first, "restMs": snappedf(v_rest, 0.0001), "edgeRetries": v.edge_retries,
	}


## Full right lock while holding a speed: the steady turn radius (speed over yaw rate).
func _lock(v: Node, target: float) -> Dictionary:
	await _stage(v, 350.0, -700.0)
	var t := 0
	while t < 60 * 25 and v.kmh() < target - 0.5:
		var c := _hold(v, target)
		_drive(c.x, c.y, 0.0)
		await _tick()
		t += 1
	var max_roll := 0.0
	var min_up := 1.0
	var min_contacts: int = v.wheel_count()
	for i in 360:
		var c := _hold(v, target)
		_drive(c.x, c.y, 1.0)
		await _tick()
		max_roll = maxf(max_roll, absf(_roll_deg(v)))
		min_up = minf(min_up, (v as Node3D).global_transform.basis.y.y)
		min_contacts = mini(min_contacts, v.contact_count())
	var speed := 0.0
	var yaw := 0.0
	var kmh := 0.0
	var k := 300
	for i in k:
		var c := _hold(v, target)
		_drive(c.x, c.y, 1.0)
		await _tick()
		var vel: Vector3 = v.linear_velocity
		speed += Vector2(vel.x, vel.z).length()
		yaw += (v.angular_velocity as Vector3).y
		kmh += v.kmh()
		max_roll = maxf(max_roll, absf(_roll_deg(v)))
		min_up = minf(min_up, (v as Node3D).global_transform.basis.y.y)
		min_contacts = mini(min_contacts, v.contact_count())
	_drive(0.0, 0.0, 0.0)
	speed /= k
	yaw /= k
	return {"targetKmh": target, "heldKmh": snappedf(kmh / k, 0.1), "radiusM": snappedf(speed / maxf(0.0001, absf(yaw)), 0.01),
		"turnsRight": yaw < 0.0, "lateralG": snappedf(speed * absf(yaw) / 9.8, 0.01), "maxRollDeg": snappedf(max_roll, 0.01),
		"flipped": min_up < 0.5, "minWheelsInContact": min_contacts}


## Drives north along a lane at a held speed, keeping the lane with a light hand; numbers inside z0..z1 (z0 > z1).
func _lane(v: Node, name: String, x: float, z_start: float, z0: float, z1: float, target: float) -> Dictionary:
	await _stage(v, x, z_start)
	var n := v as Node3D
	var t := 0
	var max_roll := 0.0
	var min_kmh := 1e9
	var ticks := 0
	var all_in := 0
	var min_contacts: int = v.wheel_count()
	var entry_kmh := NAN
	var max_lat := 0.0
	var finished := false
	var loss := []
	var air_before := 0
	var trace := []
	var b0: int = v.bottomed
	var b_win := -1
	while t < 60 * 90:
		var c := _hold(v, target)
		var p := n.global_position
		_drive(c.x, c.y, _steer_to(v, Vector3(x, 0.0, p.z - 12.0), 1.0))
		await _tick()
		t += 1
		p = n.global_position
		if t % 30 == 0 and trace.size() < 40:
			trace.append([snappedf(p.z, 0.1), snappedf(v.kmh(), 0.1), v.input.gear, snappedf(v.input.engine, 1.0)])
		if p.z > z0:
			if v.contact_count() < v.wheel_count() and p.z < z_start - 60.0:
				air_before += 1
			continue
		if is_nan(entry_kmh):
			entry_kmh = v.kmh()
			b_win = v.bottomed
		ticks += 1
		max_roll = maxf(max_roll, absf(_roll_deg(n)))
		min_kmh = minf(min_kmh, v.kmh())
		var cc: int = v.contact_count()
		min_contacts = mini(min_contacts, cc)
		if cc == v.wheel_count():
			all_in += 1
		elif loss.size() < 24:
			loss.append([snappedf(p.z, 0.01), cc, snappedf(p.y, 0.001)])
		max_lat = maxf(max_lat, absf(p.x - x))
		if p.z <= z1:
			finished = true
			break
	_drive(0.0, 0.0, 0.0)
	return {
		"name": name, "targetKmh": target, "entryKmh": snappedf(entry_kmh, 0.1), "finished": finished, "ticks": ticks,
		"maxRollDeg": snappedf(max_roll, 0.01), "flipped": max_roll > 60.0, "minKmh": snappedf(min_kmh, 0.1),
		"speedLossPct": snappedf(100.0 * (1.0 - min_kmh / target), 0.1), "allWheelsTicksPct": snappedf(100.0 * all_in / maxf(1.0, ticks), 0.1),
		"minWheelsInContact": min_contacts, "maxLaneErrorM": snappedf(max_lat, 0.01),
		"contactLoss": loss, "windowZ": [z0, z1], "lossTicksBefore": air_before, "trace": trace,
		"bottomedTicks": int(v.bottomed) - (b_win if b_win >= 0 else b0), "bottomedBefore": maxi(0, b_win - b0),
	}


## n more vehicles drive on the straight beside each other: the script time per vehicle and the physics iteration time
## per vehicle (the whole iteration with them, less the iteration with the player alone, over n).
func _cost(v: Node, count: int, path: String = "", rig_level := -1) -> Dictionary:
	await _stage(v, -250.0, 100.0)
	var base := await _physics_ms(240)
	var world := (v as Node3D).get_parent()
	var cars: Array[Node] = []
	for i in count:
		var c: RigidBody3D = Vehicle.new()
		c.is_player = false
		if path != "":
			c.tune_path = path
		c.name = "CostCar%d" % i
		c.position = Vector3(-200.0 + 12.0 * (i % 16), 0.0, 100.0 - 15.0 * int(i / 16))
		world.add_child(c)
		cars.append(c)
		if c.rig != null:
			c.rig.force_level = rig_level
	await _ticks(90)
	for c in cars:
		c.controls(0.7, 0.0, 0.0)
		c.cpu_us = 0
		c.cpu_ticks = 0
	await _ticks(60)
	var with := await _physics_ms(240)
	var us := 0.0
	var levels := [0, 0, 0]
	for c in cars:
		us += float(c.cpu_us) / maxf(1.0, c.cpu_ticks)
		if c.rig != null:
			levels[c.rig.last_level] += 1
		c.queue_free()
	await _tick()
	var per_frame := (with - base) / maxf(1, count)
	var script := us / maxf(1, count) / 1000.0
	print("vehicle cost: %d cars, %.4f ms per car per tick (physics frame %.3f ms with them, %.3f ms without), script %.4f ms" % [count, per_frame, with, base, script])
	return {"cars": count, "tune": path if path != "" else "res://data/vehicles/car.tres", "msPerCar": snappedf(per_frame, 0.0001), "scriptMsPerCar": snappedf(script, 0.0001),
		"physicsFrameMs": snappedf(with, 0.001), "physicsFrameBaseMs": snappedf(base, 0.001),
		"rig": ["full", "wheels", "none"][rig_level] if rig_level >= 0 else "auto", "rigLevels": {"full": levels[0], "wheels": levels[1], "none": levels[2]}}


## Median time of one whole physics iteration (the scripts on the tick, the server step and the state sync): the gap
## between two physics frame starts inside the same drawn frame (needs 2 or more ticks a frame: time scale 4 in a window).
func _physics_ms(n: int) -> float:
	var gaps := PackedFloat64Array()
	var last_us := 0
	var last_frame := -1
	var guard := 0
	while gaps.size() < n and guard < n * 20:
		await get_tree().physics_frame
		guard += 1
		var now := Time.get_ticks_usec()
		var f := Engine.get_process_frames()
		if f == last_frame:
			gaps.append((now - last_us) / 1000.0)
		last_us = now
		last_frame = f
	if gaps.is_empty():
		return NAN
	gaps.sort()
	return gaps[gaps.size() / 2]


func _process(_delta: float) -> void:
	if not _rec:
		return
	var v := _vehicle() as Node3D
	var cam := get_viewport().get_camera_3d()
	if v == null or cam == null:
		return
	var space := cam.get_world_3d().direct_space_state
	var cp := cam.global_position
	var vp := v.global_position
	var above := cp.y - vp.y
	_rec_out.frames += 1
	_rec_out.minAboveM = minf(_rec_out.minAboveM, above)
	_rec_out.minDistM = minf(_rec_out.minDistM, cp.distance_to(vp))
	_sphere.transform = Transform3D(Basis.IDENTITY, cp)
	var inside := not space.intersect_shape(_sphere, 1).is_empty()
	_ray.from = vp + Vector3.UP * 1.4
	_ray.to = cp
	var blocked := not space.intersect_ray(_ray).is_empty()
	if inside:
		_rec_out.insideFrames += 1
	if blocked:
		_rec_out.blockedFrames += 1
	if _rec_ahead > 0.0:
		_ahead_frame(v, cam, space)
	if (inside or blocked or above < 0.5) and (_rec_out.worst as Array).size() < 20:
		(_rec_out.worst as Array).append({"t": snappedf(_clock().t, 0.01), "above": snappedf(above, 0.01), "inside": inside, "blocked": blocked,
			"cam": [snappedf(cp.x, 0.01), snappedf(cp.y, 0.01), snappedf(cp.z, 0.01)], "car": [snappedf(vp.x, 0.01), snappedf(vp.y, 0.01), snappedf(vp.z, 0.01)]})


## P2-342: the road point opts.ahead metres ahead of the vehicle (the ground under it, found by a ray down) must be in
## front of the camera and inside the drawn frame.
func _ahead_frame(v: Node, cam: Camera3D, space: PhysicsDirectSpaceState3D) -> void:
	var f := -(v as Node3D).global_transform.basis.z
	f.y = 0.0
	if f.length_squared() < 1e-6:
		return
	var foot: Vector3 = v.foot_position()
	var pt := foot + f.normalized() * _rec_ahead
	_down.from = pt + Vector3.UP * 20.0
	_down.to = pt + Vector3.DOWN * 40.0
	_down.exclude = [(v as CollisionObject3D).get_rid()]
	var hit := space.intersect_ray(_down)
	if not hit.is_empty():
		pt = hit.position
	var rect := get_viewport().get_visible_rect()
	var on := not cam.is_position_behind(pt) and rect.has_point(cam.unproject_position(pt))
	if not on:
		_rec_out.aheadOffFrames += 1
		if (_rec_out.aheadWorst as Array).size() < 10:
			(_rec_out.aheadWorst as Array).append({"t": snappedf(_clock().t, 0.01), "pt": [snappedf(pt.x, 0.01), snappedf(pt.y, 0.01), snappedf(pt.z, 0.01)],
				"screen": [roundf(cam.unproject_position(pt).x), roundf(cam.unproject_position(pt).y)], "behind": cam.is_position_behind(pt)})
