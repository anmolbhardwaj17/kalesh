## A mission chaser (P2-1075, GAMEPLAY_TRACK.md GP-12): a mission car that hunts the player on the lane graph, or in
## the cameo mode (the police jeep) follows for a set time and turns off at the next junction. It drives its own
## vehicle (vehicles/vehicle.gd, not the player's: is_player false) by its pedals only (vehicle_core.gd's DriveInput,
## read only), toward the player along routes of the lane router (game/ai/lane_router.gd, called, never edited)
## asked again every second; it ignores signals and meets traffic only by physics. The logic is chaser_model.gd (pure).
## Made by the mission's world adapter (actor kind chaser) and in the groups "mission_owned" and "mission_chasers".
## Events on GameEvents (each with actor, distM, simT): chaser:close, chaser:caught, chaser:lost, chaser:search,
## chaser:stop {s} (a stand over 5 s away from the player), chaser:unstick, chaser:cameo_end, chaser:through {piece}
## (a junction passed on the player's way, every way out of it being theirs), chaser:turn_off {piece, turnDeg,
## throughBefore}, chaser:off, chaser:gone. state().mission.chasers is info().
extends Node3D

const Model := preload("res://missions/actors/chaser_model.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const OWNED := "mission_owned"
## The line of sight is looked at this often (s), against the world's static bodies (layer 1).
const LOS_S := 0.2
const LOS_MAX_M := 400.0
## After the cameo turned off, the jeep goes once out of sight and this far from the player.
const GONE_M := 90.0
## The way off is worked out again this often until the jeep is in a junction: the player's turn is known only as
## they take it, and the jeep keeps off it.
const LEAVE_REPLAN_S := 0.5

var actor := ""
var data: Dictionary = {}
var model := Model.new()
var vehicle: Node3D = null
var mode := "car"
var error := ""
var released := false
var route_ms := 0.0
var route_ms_max := 0.0
var route_fails := 0
## Every lane piece of every route taken, id -> true; the ones its mode may not use.
var pieces: Dictionary = {}
var bad: Array = []
var turn_piece := ""
var turn_deg := 0.0
## Junctions passed on the player's way since the follow ended (chaser:through), and the one it turns off at.
var through: Array = []
var turn_junction := 0
var turned_at := -1.0
var _start := Transform3D.IDENTITY
var _los_t := INF
var _los := true
var _small_t := INF
var _router: RefCounted = null
var _unsticks := 0
var _leave_t := 0.0


## chaser_data: the mission's actor {vehicle, mode: hunt | cameo, cameo_s, top_kmh}; at: world point; heading: compass radians.
func setup(actor_id: String, chaser_data: Dictionary, at: Vector3, heading: float) -> void:
	actor = actor_id
	data = chaser_data
	name = "Chaser_" + actor_id
	add_to_group(OWNED)
	add_to_group("mission_chasers")
	mode = LaneRouter.mode_of_tune(str(data.get("vehicle", "car")))
	model.setup(str(data.get("mode", "hunt")), float(data.get("top_kmh", 70.0)), float(data.get("cameo_s", 20.0)),
		float(data.get("pin_s", 0.0)))
	_start = Transform3D(Basis(Vector3.UP, -heading), at)


func _ready() -> void:
	top_level = true
	global_transform = Transform3D.IDENTITY
	_spawn_vehicle(_start.origin, -_start.basis.get_euler().y)
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and clock.sim_tick.is_connected(_tick):
		clock.sim_tick.disconnect(_tick)


func release() -> void:
	released = true
	queue_free()


## The lanes system of the streamed city, or null.
func _lanes() -> RefCounted:
	var world := get_tree().get_first_node_in_group("world_stream")
	return world.get("lanes") if world != null and "lanes" in world else null


## The chaser's car on the lane nearest its place that runs its way (the place is a mission's point, not a lane).
func _spawn_vehicle(at: Vector3, heading: float) -> void:
	var tune := str(SpawnPins.VEHICLES.get(str(data.get("vehicle", "car")), ""))
	if tune == "":
		error = "unknown chaser vehicle %s" % data.get("vehicle", "")
		return
	var lanes := _lanes()
	var x := at.x
	var z := at.z
	var h := heading
	if lanes != null:
		var s: Dictionary = lanes.snap(at.x, at.z, heading, 30.0)
		if not s.is_empty():
			x = (s.pos as Vector3).x
			z = (s.pos as Vector3).z
			h = float(s.heading)
	var v := Vehicle.new()
	v.name = "ChaserCar"
	v.tune_path = tune
	v.is_player = false
	v.position = Vector3(x, at.y, z)
	v.rotation.y = -h
	add_child(v)
	vehicle = v


# ---------------------------------------------------------------- the sim tick


func _player() -> Node3D:
	return get_tree().get_first_node_in_group("player") as Node3D


func _tick(dt: float) -> void:
	if not is_inside_tree() or vehicle == null or not is_instance_valid(vehicle):
		return
	var p := _player()
	if p == null:
		return
	var pp: Vector3 = p.foot_position() if p.has_method("foot_position") else p.global_position
	var pv := Vector3.ZERO
	if p is RigidBody3D:
		pv = (p as RigidBody3D).linear_velocity
	elif p is CharacterBody3D:
		pv = (p as CharacterBody3D).velocity
	var me := {"pos": vehicle.global_position, "heading": float(vehicle.get("heading")), "speed": float(vehicle.get("speed"))}
	var pl := {"pos": pp, "vel": pv, "speed": Vector2(pv.x, pv.z).length()}
	_los_t += dt
	if _los_t >= LOS_S:
		_los_t = 0.0
		_los = _sight(vehicle.global_position, pp, p)
	_small_t += dt
	if _small_t >= 0.25:
		_small_t = 0.0
		_read_piece(me.pos)
	var evs := model.step(dt, me, pl, _los)
	for e: String in evs:
		var d := {}
		if e == "stop":
			d["s"] = (model.stops[model.stops.size() - 1] as Dictionary).s
		_emit(e, d)
		if e == "cameo_end":
			_leave(me)
	if model.wants_route():
		_route(me, pp)
	if model.state == "leave" and not model.turned:
		_leave_t += dt
		var jn := _junction_at(me.pos)
		# one junction is one node (its paths are <node>.<k>:<part>): a path chain through a big junction counts once
		var node := jn.get_slice(".", 0)
		if jn != "" and jn != turn_piece and not through.has(node) and node != turn_piece.get_slice(".", 0):
			through.append(node)
			_emit("through", {"piece": jn, "junction": node})
		if _leave_t >= LEAVE_REPLAN_S and jn == "":
			_leave_t = 0.0
			_leave(me)
	if model.state == "leave" and turn_piece != "" and not model.turned and _on_piece(me.pos, turn_piece):
		model.turned = true
		turned_at = model.t
		_emit("turn_off", {"piece": turn_piece, "turnDeg": turn_deg, "throughBefore": through.size()})
	if model.state == "leave" and (model.turned or turn_piece == "") and Model.length_of(model.path) - float(Model.project(model.path, me.pos).s) < 40.0:
		model.state = "off"
		_emit("off", {})
	var cmd := model.drive(dt, me, pl)
	if model.unsticks > _unsticks:
		_unsticks = model.unsticks
		_emit("unstick", {})
	var inp: Variant = vehicle.get("input")
	inp.throttle_in = float(cmd.throttle)
	inp.brake_in = float(cmd.brake)
	inp.steer_in = float(cmd.steer)
	inp.handbrake_in = false
	if model.state == "off" and not _los and model.dist > GONE_M:
		_emit("gone", {})
		vehicle.queue_free()
		vehicle = null


## True when nothing static (layer 1: buildings, walls, the ground) stands between the car and the player.
func _sight(from: Vector3, to: Vector3, p: Node3D) -> bool:
	if Model.flat(from, to) > LOS_MAX_M:
		return false
	var q := PhysicsRayQueryParameters3D.create(from + Vector3.UP * 1.4, to + Vector3.UP * 1.2, 1)
	var ex: Array[RID] = []
	if vehicle is CollisionObject3D:
		ex.append((vehicle as CollisionObject3D).get_rid())
	if p is CollisionObject3D:
		ex.append((p as CollisionObject3D).get_rid())
	q.exclude = ex
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


## The road class under the car: small roads cap its speed.
func _read_piece(at: Vector3) -> void:
	var lanes := _lanes()
	if lanes == null:
		return
	var c: Dictionary = lanes.closest(at.x, at.y, at.z, 8.0, func(q: Dictionary) -> bool: return str(q.kind) == "lane", 4.0)
	model.small = not c.is_empty() and str(lanes.piece(c.id).get("cls", "")) in Model.SMALL_CLS


## The junction path the car is on (the piece nearest it), "" off a junction.
func _junction_at(at: Vector3) -> String:
	var lanes := _lanes()
	if lanes == null:
		return ""
	var c: Dictionary = lanes.closest(at.x, at.y, at.z, 3.0, Callable(), 4.0)
	return str(c.id) if not c.is_empty() and str(lanes.piece(c.id).get("kind", "")) == "path" else ""


func _on_piece(at: Vector3, id: String) -> bool:
	var lanes := _lanes()
	if lanes == null:
		return false
	var c: Dictionary = lanes.closest_on(id, at.x, at.y, at.z, 4.0)
	return not c.is_empty() and float(c.d) < 3.0


func _route(me: Dictionary, pp: Vector3) -> void:
	var lanes := _lanes()
	if lanes == null:
		return
	if _router == null:
		_router = LaneRouter.new(lanes)
	var t0 := Time.get_ticks_usec()
	var r: Dictionary = _router.route_to(me.pos, model.target(pp), mode, float(me.heading), 40.0)
	route_ms = (Time.get_ticks_usec() - t0) / 1000.0
	route_ms_max = maxf(route_ms_max, route_ms)
	if not bool(r.ok) or (r.points as PackedVector3Array).size() < 2:
		route_fails += 1
		model.route_t = 0.0
		return
	_log_pieces(r.ids)
	model.set_route(r.points)


func _log_pieces(ids: PackedStringArray) -> void:
	var lanes := _lanes()
	for id in ids:
		if pieces.has(id):
			continue
		pieces[id] = true
		if not LaneRouter.usable(lanes.piece(id), mode):
			bad.append(id)


## The cameo's way off: on along the lane the jeep is on to the next junction with a turn, and through it.
func _leave(me: Dictionary) -> void:
	var lanes := _lanes()
	if lanes == null:
		return
	var at: Vector3 = me.pos
	var ok := func(q: Dictionary) -> bool: return str(q.kind) == "lane" and LaneRouter.usable(q, mode)
	var c: Dictionary = lanes.closest(at.x, at.y, at.z, 12.0, ok, 4.0)
	if c.is_empty() or absf(wrapf(float(c.heading) - float(me.heading), -PI, PI)) > PI / 3.0:
		var aligned := func(q: Dictionary) -> bool:
			if not ok.call(q):
				return false
			var cq: Dictionary = lanes.closest_on(q.id, at.x, at.y, at.z)
			return not cq.is_empty() and absf(wrapf(float(cq.heading) - float(me.heading), -PI, PI)) <= PI / 3.0
		c = lanes.closest(at.x, at.y, at.z, 15.0, aligned, 4.0)
	if c.is_empty():
		model.state = "off"
		_emit("off", {"why": "no lane under the jeep"})
		return
	var usable := func(q: Dictionary) -> bool: return LaneRouter.usable(q, mode)
	var p := _player()
	var avoid := PackedVector3Array()
	if p != null:
		var pv: Vector3 = (p as RigidBody3D).linear_velocity if p is RigidBody3D else Vector3.ZERO
		avoid.append(p.global_position)
		avoid.append((p.global_position as Vector3) + Vector3(pv.x, 0.0, pv.z) * Model.AVOID_S)
	# the junctions passed behind the player count toward the last one, where it turns off whatever the way
	var lp: Dictionary = Model.leave_path(lanes, str(c.id), int(c.i), c.pos, usable, 120.0, maxi(1, Model.MAX_JUNCTIONS - through.size()), avoid)
	_log_pieces(lp.ids)
	turn_piece = str(lp.turn)
	turn_deg = float(lp.turnDeg)
	turn_junction = int(lp.junctions)
	model.set_leave(lp.points)


func _emit(e: String, extra: Dictionary) -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev == null:
		return
	var clock := get_node_or_null("/root/SimClock")
	var d := {"actor": actor, "distM": snappedf(model.dist, 0.01) if is_finite(model.dist) else null,
		"simT": snappedf(float(clock.t), 0.01) if clock != null else 0.0, "state": model.state}
	d.merge(extra, true)
	ev.emit_event("chaser:" + e, d)


# ---------------------------------------------------------------- read out, checkpoints


func snapshot() -> Dictionary:
	var s := {"model": model.snapshot()}
	if vehicle != null and is_instance_valid(vehicle):
		var at := vehicle.global_position
		s["car"] = {"x": at.x, "y": at.y, "z": at.z, "h": float(vehicle.get("heading"))}
	return s


func restore(s: Dictionary) -> void:
	model.restore(s.get("model", {}))
	turn_piece = ""
	turned_at = -1.0
	through.clear()
	var c: Variant = s.get("car")
	if not (c is Dictionary):
		return
	if vehicle == null or not is_instance_valid(vehicle) or vehicle.is_queued_for_deletion():
		_spawn_vehicle(Vector3(float(c.x), float(c.y), float(c.z)), float(c.h))
	else:
		vehicle.place(float(c.x), float(c.z), float(c.h), float(c.y))
		var inp: Variant = vehicle.get("input")
		inp.reset()


func info() -> Dictionary:
	var v := vehicle != null and is_instance_valid(vehicle)
	var at := vehicle.global_position if v else Vector3.ZERO
	return {"actor": actor, "mode": model.mode, "access": mode, "vehicle": str(data.get("vehicle", "")), "state": model.state,
		"pos": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)] if v else null,
		"heading": snappedf(rad_to_deg(float(vehicle.get("heading"))), 0.1) if v else null,
		"speed": snappedf(float(vehicle.get("speed")), 0.01) if v else 0.0,
		"distM": snappedf(model.dist, 0.01) if is_finite(model.dist) else null, "los": model.los,
		"closeS": snappedf(model.close_t, 0.01), "pinS": snappedf(model.pin_t, 0.01), "lostS": snappedf(model.lost_t, 0.01), "t": snappedf(model.t, 0.01),
		"small": model.small, "routes": model.routes, "routeFails": route_fails, "routeMs": snappedf(route_ms, 0.01),
		"routeMsMax": snappedf(route_ms_max, 0.01), "pieces": pieces.size(), "badPieces": bad.size(), "bad": bad.slice(0, 10),
		"stops": model.stops, "stopS": snappedf(model.stop_t, 0.01), "maxStopS": snappedf(model.max_stop_s, 0.01),
		"unsticks": model.unsticks, "turnPiece": turn_piece, "turnDeg": turn_deg, "turnJunction": turn_junction, "through": through, "turnedAtS": snappedf(turned_at, 0.01),
		"pathM": snappedf(Model.length_of(model.path), 0.1), "error": error, "released": released}
