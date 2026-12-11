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
## P2-1143, the flee mode (M03's stolen car): the car drives to its place (`to`) on lane router routes asked every 4 s
## (toward the loaded lane point nearest it while the lanes do not reach it yet, gps_reach.gd), and at each junction it
## comes up to keeps the route's way out only while that grows its distance from the player (flee_model.gd), else it
## turns away. Events chaser:junction {piece, gain} (a way out kept), chaser:flee_turn {piece, route, gain, gains},
## chaser:arrived, chaser:away (the player over 300 m behind for 10 s: 'He got away').
## P2-1152, the cameo's way in (`entry: {kind: side_arm, ahead_m: [min, max], hold_m}`, chaser_way_in.gd over the pure
## cameo_entry.gd): the jeep stands out of the player's sight up a side arm of a junction ahead of them, is released as
## they near it, drives to the arm's stop line and meets them there nose on, then follows. Events chaser:entry {kind,
## junction, arm, aheadM, side, heldSeen}, chaser:release {mouthM}, chaser:meet, chaser:join, chaser:repick. The
## mission's riders (`riders: [{seat, look}]`) sit in its car through the world lane's seat call (CarRiders.seat: SI
## Meera Rana at the jeep's wheel, two men in the dark car).
extends Node3D

const Model := preload("res://missions/actors/chaser_model.gd")
const Flee := preload("res://missions/actors/flee_model.gd")
const Reach := preload("res://ui/gps_reach.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const WayIn := preload("res://missions/actors/chaser_way_in.gd")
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
## P2-1143, flee: the route's piece ids, the junction paths decided (id -> true), the junctions passed and the turns away.
var _ids := PackedStringArray()
var _decided := {}
var junctions := 0
var flee_turns: Array = []
## A reach walk (gps_reach.gd) toward the place at most this often (s): it walks the loaded lane graph.
const REACH_S := 4.0
## The place counts as reached by the loaded lanes when a reached lane point lies within this of it (m).
const REACHED_M := 30.0
var _reach_at := -INF
var _reach_to := Vector3.INF
## P2-1152: the way in from a side arm and the riders.
var way := WayIn.new()


## chaser_data: the mission's actor {vehicle, mode: hunt | cameo | flee, cameo_s, top_kmh, to}; at: world point; heading:
## compass radians; to: the flee mode's place in world metres (Vector3.INF for the other modes).
func setup(actor_id: String, chaser_data: Dictionary, at: Vector3, heading: float, to := Vector3.INF) -> void:
	actor = actor_id
	data = chaser_data
	name = "Chaser_" + actor_id
	add_to_group(OWNED)
	add_to_group("mission_chasers")
	mode = LaneRouter.mode_of_tune(str(data.get("vehicle", "car")))
	model.setup(str(data.get("mode", "hunt")), float(data.get("top_kmh", 70.0)), float(data.get("cameo_s", 20.0)),
		float(data.get("pin_s", 0.0)), to)
	_start = Transform3D(Basis(Vector3.UP, -heading), at)


func _ready() -> void:
	top_level = true
	global_transform = Transform3D.IDENTITY
	if not way.start(self):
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


## The chaser's car on the lane nearest its place that runs its way (the place is a mission's point, not a lane); a
## way in's hold is a lane point already (snap false).
func _spawn_vehicle(at: Vector3, heading: float, snap := true) -> void:
	var tune := str(SpawnPins.VEHICLES.get(str(data.get("vehicle", "car")), ""))
	if tune == "":
		error = "unknown chaser vehicle %s" % data.get("vehicle", "")
		return
	var lanes := _lanes()
	var x := at.x
	var z := at.z
	var h := heading
	if lanes != null and snap:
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
	way.seat(self, v)


# ---------------------------------------------------------------- the sim tick


func _player() -> Node3D:
	return get_tree().get_first_node_in_group("player") as Node3D


func _tick(dt: float) -> void:
	if not is_inside_tree():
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
	if not way.entry.is_empty():
		way.tick(self, dt, pp, pv)
	if vehicle == null or not is_instance_valid(vehicle):
		return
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
		elif e in ["release", "meet", "join"]:
			way.on_event(self, e, d)
		_emit(e, d)
		if e == "cameo_end":
			_leave(me)
	var left := INF
	if model.state == "flee" and model.path.size() >= 2:
		var s_car := float(Model.project(model.path, me.pos).s)
		left = Model.length_of(model.path) - s_car
		_flee_junction(pp, s_car)
	if model.wants_route(left):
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
	var to := model.target(pp)
	if model.state == "flee":
		to = _flee_target(lanes, me.pos, float(me.heading), to)
	var r: Dictionary = _router.route_to(me.pos, to, mode, float(me.heading), 40.0)
	route_ms = (Time.get_ticks_usec() - t0) / 1000.0
	route_ms_max = maxf(route_ms_max, route_ms)
	if not bool(r.ok) or (r.points as PackedVector3Array).size() < 2:
		route_fails += 1
		model.route_t = 0.0
		return
	_log_pieces(r.ids)
	model.set_route(r.points)
	_ids = r.ids


## The flee mode's route end: the place, or while the loaded lanes do not reach it the reached lane point nearest it
## (gps_reach.gd: a router search toward a place it cannot reach settles the whole loaded graph per candidate end).
## The walk runs at most every REACH_S of the car's time.
func _flee_target(lanes: RefCounted, from: Vector3, heading: float, to: Vector3) -> Vector3:
	if model.t - _reach_at >= REACH_S or _reach_to == Vector3.INF:
		_reach_at = model.t
		var reach := Reach.toward(lanes, from, to, mode, heading)
		var far: bool = reach.ok and reach.done and float(reach.bestM) > REACHED_M and reach.best != Vector3.INF
		_reach_to = reach.best if far else to
	return _reach_to


## The flee mode's junction choice (flee_model.gd): once per junction on the route within DECIDE_M ahead, the route's
## way out is kept while it grows the distance from the player, else the car turns away and the route is asked again
## from the end of the way it took.
func _flee_junction(pp: Vector3, s_car: float) -> void:
	var lanes := _lanes()
	if lanes == null or _ids.is_empty():
		return
	var jn := Flee.next_junction(lanes, _ids, model.path, s_car, _decided)
	if jn.is_empty():
		return
	_decided[jn.path] = true
	var usable := func(q: Dictionary) -> bool: return LaneRouter.usable(q, mode)
	var exits := Flee.exits_of(lanes, str(jn.lane), usable)
	if exits.size() < 2:
		return
	var pick := Flee.pick(exits, pp, str(jn.path))
	junctions += 1
	if not bool(pick.flee):
		_emit("junction", {"piece": pick.id, "gain": pick.gain})
		return
	var ex: Dictionary = {}
	for e: Dictionary in exits:
		if str(e.id) == str(pick.id):
			ex = e
	_decided[str(pick.id)] = true
	# the way to the mouth, the way out the car takes and the route from its end
	var pts := PackedVector3Array()
	var acc := 0.0
	for i in model.path.size():
		if i > 0:
			acc += Model.flat(model.path[i - 1], model.path[i])
		if acc >= float(jn.mouthS):
			break
		pts.append(model.path[i])
	var ids := PackedStringArray()
	for id in _ids:
		if id == str(jn.path):
			break
		ids.append(id)
	ids.append(str(pick.id))
	if str(ex.after) != "":
		ids.append(str(ex.after))
	for p: Vector3 in ex.pts:
		if pts.is_empty() or pts[pts.size() - 1].distance_to(p) > 0.05:
			pts.append(p)
	var ep: PackedVector3Array = ex.pts
	if _router == null:
		_router = LaneRouter.new(lanes)
	var end := ep[ep.size() - 1]
	var h := Model.compass(ep[ep.size() - 2], end)
	_reach_to = Vector3.INF
	var r: Dictionary = _router.route_to(end, _flee_target(lanes, end, h, model.dest), mode, h, 20.0)
	if bool(r.ok):
		for p: Vector3 in r.points:
			if pts[pts.size() - 1].distance_to(p) > 0.05:
				pts.append(p)
		for id in r.ids:
			if ids[ids.size() - 1] != id:
				ids.append(id)
	_log_pieces(ids)
	model.set_route(pts)
	# no new route until the car is through the turn it chose
	model.route_t = -Model.FLEE_ROUTE_S
	_ids = ids
	flee_turns.append({"piece": pick.id, "route": jn.path, "gain": pick.gain, "t": snappedf(model.t, 0.01)})
	_emit("flee_turn", {"piece": pick.id, "route": jn.path, "gain": pick.gain, "gains": pick.gains})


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
	var s := {"model": model.snapshot(), "way": way.snapshot()}
	if vehicle != null and is_instance_valid(vehicle):
		var at := vehicle.global_position
		s["car"] = {"x": at.x, "y": at.y, "z": at.z, "h": float(vehicle.get("heading"))}
	return s


func restore(s: Dictionary) -> void:
	model.restore(s.get("model", {}))
	_ids = PackedStringArray()
	_decided.clear()
	_reach_at = -INF
	_reach_to = Vector3.INF
	turn_piece = ""
	turned_at = -1.0
	through.clear()
	way.restore(self, s.get("way", {}))
	var c: Variant = s.get("car")
	if not (c is Dictionary):
		return
	if vehicle == null or not is_instance_valid(vehicle) or vehicle.is_queued_for_deletion():
		_spawn_vehicle(Vector3(float(c.x), float(c.y), float(c.z)), float(c.h))
	else:
		vehicle.place(float(c.x), float(c.z), float(c.h), float(c.y))
		var inp: Variant = vehicle.get("input")
		inp.reset()
		if way.seated.is_empty() and not (data.get("riders", []) as Array).is_empty():
			way.seat(self, vehicle)


func info() -> Dictionary:
	var v := vehicle != null and is_instance_valid(vehicle)
	var at := vehicle.global_position if v else Vector3.ZERO
	return {"actor": actor, "mode": model.mode, "access": mode, "vehicle": str(data.get("vehicle", "")), "topKmh": float(data.get("top_kmh", 70.0)), "state": model.state,
		"pos": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)] if v else null,
		"heading": snappedf(rad_to_deg(float(vehicle.get("heading"))), 0.1) if v else null,
		"speed": snappedf(float(vehicle.get("speed")), 0.01) if v else 0.0,
		"distM": snappedf(model.dist, 0.01) if is_finite(model.dist) else null, "los": model.los,
		"closeS": snappedf(model.close_t, 0.01), "pinS": snappedf(model.pin_t, 0.01), "lostS": snappedf(model.lost_t, 0.01), "t": snappedf(model.t, 0.01),
		"small": model.small, "routes": model.routes, "routeFails": route_fails, "routeMs": snappedf(route_ms, 0.01),
		"routeMsMax": snappedf(route_ms_max, 0.01), "pieces": pieces.size(), "badPieces": bad.size(), "bad": bad.slice(0, 10),
		"stops": model.stops, "stopS": snappedf(model.stop_t, 0.01), "maxStopS": snappedf(model.max_stop_s, 0.01),
		"unsticks": model.unsticks, "turnPiece": turn_piece, "turnDeg": turn_deg, "turnJunction": turn_junction, "through": through, "turnedAtS": snappedf(turned_at, 0.01),
		"pathM": snappedf(Model.length_of(model.path), 0.1), "error": error, "released": released,
		"dest": [snappedf(model.dest.x, 0.1), snappedf(model.dest.z, 0.1)] if model.dest != Vector3.INF else null,
		"destM": snappedf(Model.flat(at, model.dest), 0.1) if v and model.dest != Vector3.INF else null,
		"awayS": snappedf(model.away_t, 0.01), "standS": snappedf(model.stand_s, 0.01), "junctions": junctions,
		"fleeTurns": flee_turns.size(), "turns": flee_turns.slice(-5), "entry": way.info(), "riders": way.seated,
		"cameoS": snappedf(model.cameo_t, 0.01), "meetS": snappedf(model.meet_t, 0.01)}

