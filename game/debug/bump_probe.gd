## (P2-769) Counts the player vehicle's touches with traffic and parked vehicles: the hook vehicle('bumps', {on}) of
## docs/GAME_HOOKS.md (game/debug/vehicle_probe.gd hands the command here). Read only: each sim tick it reads the
## contacts of the player's body (PhysicsDirectBodyState3D) and counts those whose other body is on the vehicles layer
## (traffic_solid.gd LAYER: the moving traffic's kinematic boxes and the parked vehicles' static boxes). It turns on
## contact reporting (max_contacts_reported, at least MAX_CONTACTS) while it records and puts the old value back after;
## the crash response is not changed. A touch is one run of ticks against the same other body (a gap of GAP_TICKS ends
## it). Child of the vehicle probe.
##   {on: true}   starts (counters cleared)
##   {on: false}  stops and answers {ticks, contactTicks, touches, list: [{t, pos, kmh, other, layer, ticks}]}
extends Node

## The vehicles layer bit (traffic_solid.gd LAYER).
const VEHICLES := 2
const MAX_CONTACTS := 8
const GAP_TICKS := 4

var on := false
var _v: RigidBody3D = null
var _old_max := 0
var _out := {}
## other body RID id -> [index in list, last tick]
var _live := {}
var _tick := 0


func start(v: RigidBody3D) -> Dictionary:
	stop()
	_v = v
	_old_max = v.max_contacts_reported
	v.max_contacts_reported = maxi(_old_max, MAX_CONTACTS)
	_out = {"ticks": 0, "contactTicks": 0, "touches": 0, "list": []}
	_live.clear()
	_tick = 0
	on = true
	var clock := get_node("/root/SimClock")
	if not clock.sim_tick.is_connected(_step):
		clock.sim_tick.connect(_step)
	return {"recording": true}


func stop() -> Dictionary:
	if on and is_instance_valid(_v):
		_v.max_contacts_reported = _old_max
	on = false
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and clock.sim_tick.is_connected(_step):
		clock.sim_tick.disconnect(_step)
	return _out


func _step(_dt: float) -> void:
	if not on or not is_instance_valid(_v):
		return
	_tick += 1
	_out.ticks += 1
	var st := PhysicsServer3D.body_get_direct_state(_v.get_rid())
	if st == null:
		return
	var hit := false
	for i in mini(st.get_contact_count(), MAX_CONTACTS):
		var rid := st.get_contact_collider(i)
		if not rid.is_valid():
			continue
		var layer := PhysicsServer3D.body_get_collision_layer(rid)
		if (layer & VEHICLES) == 0:
			continue
		hit = true
		var key := rid.get_id()
		var live: Variant = _live.get(key)
		if live != null and _tick - int(live[1]) <= GAP_TICKS:
			live[1] = _tick
			if int(live[0]) >= 0:
				(_out.list[int(live[0])] as Dictionary).ticks += 1
			continue
		_out.touches += 1
		var p := st.get_contact_collider_position(i)
		var row := {"t": snappedf(get_node("/root/SimClock").t, 0.01), "pos": [snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)],
			"kmh": snappedf(st.linear_velocity.length() * 3.6, 0.1), "other": key, "layer": layer, "ticks": 1}
		# (P2-792) who the other is: a parked tile's static boxes, or the traffic agent whose kinematic box it is (kind,
		# speed, middle, yaw, lane change), and where the player's car stood
		row["by"] = _who(rid)
		var me := _v.global_transform
		row["car"] = {"pos": [snappedf(me.origin.x, 0.01), snappedf(me.origin.z, 0.01)], "yaw": snappedf(rad_to_deg(atan2(-me.basis.z.x, me.basis.z.z)), 0.1)}
		if (_out.list as Array).size() < 20:
			(_out.list as Array).append(row)
			_live[key] = [(_out.list as Array).size() - 1, _tick]
		else:
			_live[key] = [-1, _tick]
	if hit:
		_out.contactTicks += 1


## (P2-792) The other body of a touch: {what: parked} for a tile's static boxes, else the traffic agent whose kinematic
## box it is {what: moving, id, kind, speed (km/h), pos [x, z], yaw, lc (its lane change), held}, or {what: unknown}.
func _who(rid: RID) -> Dictionary:
	if PhysicsServer3D.body_get_mode(rid) == PhysicsServer3D.BODY_MODE_STATIC:
		return {"what": "parked"}
	var city := get_tree().get_first_node_in_group("world_stream")
	var traffic: Node = city.get("traffic") if city != null else null
	if traffic == null:
		return {"what": "unknown"}
	for a: Dictionary in traffic.agents:
		var n: Variant = a.get("node")
		if not is_instance_valid(n) or not (n as Node).has_meta("solid"):
			continue
		if ((n as Node).get_meta("solid") as Dictionary).body == rid:
			var p: Vector3 = a.p
			return {"what": "moving", "id": a.id, "kind": a.kind, "speed": snappedf(float(a.speed) * 3.6, 0.1), "pos": [snappedf(p.x, 0.01), snappedf(p.z, 0.01)],
				"yaw": snappedf(float(a.get("yaw", 0.0)), 0.1), "lc": snappedf(float(a.get("lc", 0.0)), 0.01), "held": bool(a.get("held", false)), "piece": str(a.piece)}
	return {"what": "unknown"}
