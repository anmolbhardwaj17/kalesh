## Debug probes of the vehicle platform for the harness (P2-324, harness/design/VEHICLE_PLATFORM.md): the hook
## car(cmd, opts) of docs/GAME_HOOKS.md. A child of the debug server, made on its first call. Read only apart from
## staging: it never presses a key and never moves a vehicle except `fit {at}`, which stands it with place() the way
## teleport does.
##   fit {at: [x, z], settleS}   the player's vehicle at rest: its fit report (platform cars; null for a .tres tune),
##                               the wheels that touch, the sill clearance (rays from the box bottom at mid wheelbase,
##                               left and right, down to the ground), each wheel's static sag and the travel left (with
##                               the preloaded springs of P2-325: its compression from the ride position), the
##                               body's pitch and roll. With `at` it is staged there first (the course scene's ground).
##   cars                        the platform car ids and whether each one fits ({id: {ok, error}})
extends Node

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Tune := preload("res://vehicles/vehicle_tune.gd")

var _ray := PhysicsRayQueryParameters3D.new()


func _ready() -> void:
	# the world only (layer 1): the vehicle's own body is layer 2
	_ray.collision_mask = 1


func hook(_method: String, a: Array) -> Dictionary:
	var cmd: String = a[0] if a.size() > 0 and a[0] is String else "fit"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	match cmd:
		"cars":
			var out := {}
			for id in PlatformCars.ids():
				var r := PlatformCars.build(id)
				out[id] = {"ok": r.ok, "error": r.error}
			return {"ok": true, "result": out}
		"fit":
			var v := _vehicle()
			if v == null:
				return {"ok": false, "error": "car(fit): no V2 vehicle in the group player"}
			return {"ok": true, "result": await _fit(v, o)}
	return {"ok": false, "error": "car(cmd): unknown cmd %s (fit, cars)" % cmd}


func _fit(v: Node, o: Dictionary) -> Dictionary:
	var at: Variant = o.get("at")
	if at is Array and (at as Array).size() >= 2:
		var scene := get_tree().current_scene
		var y := 0.0
		if scene != null and scene.has_method("ground_y"):
			var gy: float = scene.ground_y(float(at[0]), float(at[1]))
			y = 0.0 if is_nan(gy) else gy
		v.place(float(at[0]), float(at[1]), float(o.get("heading", 0.0)), y)
	for i in 600:
		await _tick()
		if v.is_settled():
			break
	# at rest: still for half a second (the springs ring for about 1 s after staging), at most settleS of sim
	var still := 0
	for i in int(float(o.get("settleS", 6.0)) * 60.0):
		await _tick()
		var rb := v as RigidBody3D
		still = still + 1 if rb.linear_velocity.length() < 0.002 and rb.angular_velocity.length() < 0.002 else 0
		if still >= 30:
			break
	var tune: Tune = v.tune
	var xf := (v as Node3D).global_transform
	var space := (v as Node3D).get_world_3d().direct_space_state
	var w: Array = tune.wheels
	var mid_z := (float(w[0][2]) + float(w[-1][2])) * 0.5
	var bottom := tune.box_y - tune.box_half.y
	var sills := []
	for side: float in [-1.0, 1.0]:
		var p := xf * Vector3(side * tune.box_half.x, bottom, mid_z)
		_ray.from = p
		_ray.to = p - Vector3.UP * 3.0
		var hit := space.intersect_ray(_ray)
		sills.append(snappedf(p.y - (hit.position as Vector3).y, 0.0001) if not hit.is_empty() else null)
	var wheels := []
	for i in v.wheel_count():
		if tune.axle_springs():
			# preloaded springs (P2-325): at rest a wheel sits near its ride position, between full droop and full bump
			var x: float = v.susp_x[i]
			var up := float(tune.travel_up[i])
			var down := float(tune.travel_down[i])
			wheels.append({"touches": v._hit[i] == 1, "sagM": snappedf(x, 0.0001), "bumpLeftM": snappedf(up - x, 0.0001),
				"droopLeftM": snappedf(down + x, 0.0001), "inTravel": x > -down and x < up, "forceN": roundf(v.susp_force[i])})
			continue
		var length: float = v.susp_len[i]
		var sag: float = tune.rest - length
		var left: float = length - (tune.rest - tune.travel)
		wheels.append({"touches": v._hit[i] == 1, "sagM": snappedf(sag, 0.0001), "bumpLeftM": snappedf(left, 0.0001),
			"inTravel": sag > 0.0 and left > 0.0, "forceN": roundf(v.susp_force[i])})
	var mean := 0.0
	var n := 0
	for s: Variant in sills:
		if s != null:
			mean += float(s)
			n += 1
	var fwd := -xf.basis.z
	return {
		"car": str(tune.id), "platform": tune.has_meta("platform_fit"), "fit": tune.get_meta("platform_fit", null),
		"stillTicks": still, "wheelsTouching": v.wheel_contacts().size(), "contacts": v.contact_count(),
		"sillClearanceM": snappedf(mean / n, 0.0001) if n > 0 else null, "sillLeftRightM": sills, "wheels": wheels,
		"travelM": snappedf(tune.travel, 0.0001), "restM": snappedf(tune.rest, 0.0001),
		"pitchDeg": snappedf(rad_to_deg(asin(clampf(fwd.y, -1.0, 1.0))), 0.01), "rollDeg": snappedf(v.roll_deg(), 0.01),
		"massKg": snappedf((v as RigidBody3D).mass, 0.01),
	}


func _vehicle() -> Node:
	for p in get_tree().get_nodes_in_group("player"):
		if p.has_method("foot_position"):
			return p
	return null


func _tick() -> void:
	await get_node("/root/SimClock").sim_tick
