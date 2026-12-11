## Debug probes of the seated bodies in physics cars (P2-1150, game/ai/car_riders.gd) for the hook car(cmd, opts) of
## docs/GAME_HOOKS.md (car_probe.gd hands these commands here). Staging only: seatcar stands a car nobody drives beside
## the player's vehicle (as a mission's actor is spawned); it never presses a key and never moves the player.
##   seatcar {tune ('car'), side (-6: m to the player's right, - left), ahead (0)}   a parked physics car beside the
##                               player's vehicle, the same heading; answers {name, tune, pos, heading}
##   seat {car ('player' | 'parked'), seat ('driver' | 'front'), look}   CarRiders.seat on that car
##   seats {measure, show, calls}   the riders' read-out (CarRiders.info); measure true switches the drawn-against-seat
##                               check on (reset) and false off; show false hides every seated body; calls true adds
##                               the frame's draw calls with the bodies shown and hidden (an A/B, 4 frames each), all,
##                               the leads alone and the crowd rows alone
## No class_name: loaded by path.
extends RefCounted

const CarRiders := preload("res://ai/car_riders.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")
const VEHICLE := "res://vehicles/vehicle.gd"
const PARKED := "SeatCar"


static func hook(cmd: String, o: Dictionary, tree: SceneTree) -> Dictionary:
	var player := _player(tree)
	match cmd:
		"seatcar":
			if player == null:
				return {"error": "no player vehicle"}
			var tune := str(SpawnPins.VEHICLES.get(str(o.get("tune", "car")), ""))
			if tune == "":
				return {"error": "unknown tune %s (%s)" % [o.get("tune"), SpawnPins.VEHICLES.keys()]}
			var old := _parked(tree)
			if old != null:
				CarRiders.unseat(old)
				old.get_parent().remove_child(old)
				old.queue_free()
			var b := player.global_basis
			var at := player.global_position + b.x * float(o.get("side", -6.0)) - b.z * float(o.get("ahead", 0.0))
			var v: RigidBody3D = load(VEHICLE).new()
			v.name = PARKED
			v.set("tune_path", tune)
			v.set("is_player", false)
			v.position = Vector3(at.x, player.global_position.y, at.z)
			v.rotation.y = player.global_rotation.y
			player.get_parent().add_child(v)
			return {"name": PARKED, "tune": tune, "pos": [snappedf(at.x, 0.01), snappedf(at.z, 0.01)], "heading": snappedf(float(v.get("heading")), 0.001)}
		"seat":
			var which := str(o.get("car", "player"))
			var v: Node3D = player if which == "player" else _parked(tree)
			if v == null:
				return {"error": "no %s car (seatcar first for parked)" % which}
			var r: Dictionary = CarRiders.seat(v, str(o.get("seat", "driver")), str(o.get("look", "")))
			if not bool(r.get("ok", false)):
				return {"error": str(r.get("error", "seat failed"))}
			return r
		"seats":
			var n := CarRiders.of(tree, false) as CarRiders
			if n == null:
				return {"riders": [], "count": 0}
			if o.has("measure"):
				n.measure(bool(o.measure))
			if o.has("show"):
				n.show_all(bool(o.show))
			var out: Dictionary = n.info()
			if bool(o.get("calls", false)):
				var was := not bool(n.hidden)
				var all_on := await _calls(tree, n, true, "")
				var all_off := await _calls(tree, n, false, "")
				n.show_all(true)
				var lead_off := await _calls(tree, n, false, "lead")
				n.show_all(true)
				var crowd_off := await _calls(tree, n, false, "crowd")
				n.show_all(was)
				await _frames(tree, 2)
				var count := maxi(1, int(out.count))
				var nl := n.count_of("lead")
				var nc := n.count_of("crowd")
				out["calls"] = {"with": all_on.x, "without": all_off.x, "bodies": all_on.x - all_off.x, "perBody": snappedf((all_on.x - all_off.x) / float(count), 0.01),
					"trisPerBody": int((all_on.y - all_off.y) / float(count)),
					"lead": {"n": nl, "calls": all_on.x - lead_off.x, "perBody": snappedf((all_on.x - lead_off.x) / float(maxi(1, nl)), 0.01), "tris": int(all_on.y - lead_off.y)},
					"crowd": {"n": nc, "calls": all_on.x - crowd_off.x, "perBody": snappedf((all_on.x - crowd_off.x) / float(maxi(1, nc)), 0.01), "tris": int(all_on.y - crowd_off.y)}}
			return out
	return {"error": "unknown command %s" % cmd}


## The frame's draw calls and triangles (x, y) after showing (on) or hiding the bodies of `kind`: 4 frames to settle,
## then the median of 9 frames (a frame's count moves with the shadow cascades' updates).
static func _calls(tree: SceneTree, n: CarRiders, on: bool, kind: String) -> Vector2:
	n.show_all(on, kind)
	await _frames(tree, 4)
	var calls: Array[float] = []
	var tris: Array[float] = []
	for i in 9:
		await _frames(tree, 1)
		calls.append(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
		tris.append(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
	calls.sort()
	tris.sort()
	return Vector2(calls[4], tris[4])


static func _frames(tree: SceneTree, n: int) -> void:
	for i in n:
		await tree.process_frame


static func _player(tree: SceneTree) -> RigidBody3D:
	for p in tree.get_nodes_in_group("player"):
		if p is RigidBody3D and p.has_method("foot_position"):
			return p
	return null


static func _parked(tree: SceneTree) -> RigidBody3D:
	for v in tree.get_nodes_in_group("vehicles"):
		if v is RigidBody3D and str((v as Node).name) == PARKED:
			return v
	return null
