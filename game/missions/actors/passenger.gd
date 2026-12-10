## A passenger group in the street (P2-1074, GAMEPLAY_TRACK.md GP-11): 1 to 4 people (crowd bodies, crowd_bodies.gd,
## one small crowd of their own on the group's rows, read only) who wait at a hail point, board the player's auto when
## it stops within 6 m, ride on the seats of its rear bench (the drawn body's frame, the vehicle's Lean node, read
## only), react with a line (the autoload Lines) to a near miss or a crash, are thrown out by a crash over the
## threshold, and at the drop get off and walk 10 m away before they go. The logic is passenger_model.gd (pure); this
## node feeds it the auto on SimClock and draws the people each frame. Until the rows load, grey capsules stand in.
## Made by the mission's world adapter (world_adapter.gd, actor kind passengers) and in the group "mission_owned".
## Events on GameEvents: passenger:board, passenger:seated, passenger:all_seated, passenger:alight, passenger:off,
## passenger:all_off, passenger:done, passenger:near_miss {gapM, kmh, other}, passenger:crash {kmh, severity},
## passenger:thrown {kmh}, passenger:react {why, line} (each with the actor id). state().mission.passengers is info().
extends Node3D

const Model := preload("res://missions/actors/passenger_model.gd")
const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const LooksV2 := preload("res://characters/crowd/crowd_looks_v2.gd")
const OWNED := "mission_owned"
const IDLE := "idle_a"
const WAVE := "wave"
const WALK := "walk_b"
const SIT := "sit_a"
const THROWN_CLIP := "idle_b"
## The auto waves them over from this far (m): they hail it.
const WAVE_M := 35.0
## Bodies within this of the auto are looked at for a near miss (m).
const SCAN_M := 14.0
const LOAD_S := 25.0

var actor := ""
var group := ""
var data: Dictionary = {}
var model := Model.new()
var crowd: Node3D = null
## Person index -> crowd person id (-1 none yet).
var ids: Array[int] = []
var error := ""
var released := false
var last_react: Dictionary = {}
var near_misses := 0
var crashes := 0
var worst_crash_kmh := 0.0
var _standins: Array[MeshInstance3D] = []
var _load_t := 0.0
var _clip: Array[String] = []
var _react_i := {}
var _ticks := 0


## group_data: a group of game/data/passengers.json; hail, drop: world points; heading: compass radians they face.
func setup(actor_id: String, group_id: String, group_data: Dictionary, hail: Vector3, heading: float, drop: Vector3) -> void:
	actor = actor_id
	group = group_id
	data = group_data
	name = "Passengers_" + actor_id
	add_to_group(OWNED)
	add_to_group("mission_passengers")
	model.setup((data.get("people", []) as Array).size(), hail, heading, drop)
	for i in model.people.size():
		ids.append(-1)
		_clip.append("")


func _ready() -> void:
	top_level = true
	global_transform = Transform3D.IDENTITY
	for i in model.people.size():
		var cap := CapsuleMesh.new()
		cap.radius = 0.22
		cap.height = _height(i)
		var gm := StandardMaterial3D.new()
		gm.albedo_color = Color(0.55, 0.55, 0.53)
		cap.material = gm
		var mi := MeshInstance3D.new()
		mi.name = "StandIn%d" % i
		mi.mesh = cap
		add_child(mi)
		_standins.append(mi)
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and clock.sim_tick.is_connected(_tick):
		clock.sim_tick.disconnect(_tick)


## The mission ended: a group still walking away finishes and goes by itself, any other goes now.
func release() -> void:
	released = true
	if model.state != "alighting":
		queue_free()


func _height(i: int) -> float:
	var ps: Array = data.get("people", [])
	return float((ps[i] as Dictionary).get("height", 1.65)) if i < ps.size() else 1.65


# ---------------------------------------------------------------- the auto


## The player's vehicle while the player drives it, else null.
func _vehicle() -> Node3D:
	var pm := get_tree().get_first_node_in_group("player_mode")
	if pm == null or str(pm.get("mode")) != "vehicle":
		return null
	var v: Variant = pm.get("vehicle")
	return v as Node3D if v is Node3D and is_instance_valid(v) else null


## {xf: the drawn body's frame (its Lean node: origin on the ground under its middle, facing -Z), speed, driven}.
static func car_of(v: Node3D) -> Dictionary:
	if v == null:
		return {}
	var lean := v.get_node_or_null("Lean") as Node3D
	var xf := lean.global_transform if lean != null else v.global_transform
	return {"xf": xf, "speed": float(v.get("speed")) if "speed" in v else 0.0, "driven": true}


# ---------------------------------------------------------------- the sim tick


func _tick(dt: float) -> void:
	if not is_inside_tree():
		return
	_ticks += 1
	var v := _vehicle()
	var car := car_of(v)
	var evs := model.step(dt, car)
	for e: String in evs:
		var parts := e.split(":")
		var d := {"actor": actor}
		if parts.size() > 1:
			d["person"] = int(parts[1])
		if parts[0] in ["all_off", "done"] and not car.is_empty():
			var c: Vector3 = (car.xf as Transform3D).origin
			d["awayM"] = model.people.map(func(p: Dictionary) -> float: return snappedf(Vector2(p.pos.x - c.x, p.pos.z - c.z).length(), 0.01))
		_emit("passenger:" + parts[0], d)
		if parts[0] == "done" and released:
			queue_free()
	if v != null and model.riding():
		_watch(v, car, dt)
	_ground(dt)


## Near misses and crashes while people sit in the auto.
func _watch(v: Node3D, car: Dictionary, dt: float) -> void:
	var vel: Vector3 = (v as RigidBody3D).linear_velocity if v is RigidBody3D else Vector3.ZERO
	var kmh := model.push_velocity(vel, dt)
	var sev := Model.severity(kmh)
	if sev != "none":
		crashes += 1
		worst_crash_kmh = maxf(worst_crash_kmh, kmh)
		_emit("passenger:crash", {"actor": actor, "kmh": snappedf(kmh, 0.1), "severity": sev})
		if sev == "thrown":
			if model.throw_out(car.xf, kmh):
				for i in model.people.size():
					(model.people[i] as Dictionary).pos = _on_ground(model.people[i].pos)
				_emit("passenger:thrown", {"actor": actor, "kmh": snappedf(kmh, 0.1)})
				_say("crash", "thrown")
		else:
			_say("crash", "bump")
		model.reset_motion()
		return
	var speed := absf(float(car.speed))
	if speed * 3.6 <= Model.NEAR_KMH:
		return
	var xf: Transform3D = car.xf
	var me := Vector2(xf.origin.x, xf.origin.z)
	var fwd3 := -xf.basis.z
	var fwd := Vector2(fwd3.x, fwd3.z)
	var half := _half_of(v)
	for o: Dictionary in _others(v, me):
		var gap := Model.rect_gap(me, fwd, half, o.at, o.fwd, o.half)
		if Model.is_near_miss(gap, speed) and model.near_miss(int(o.key)):
			near_misses += 1
			_emit("passenger:near_miss", {"actor": actor, "gapM": snappedf(gap, 0.01), "kmh": snappedf(speed * 3.6, 0.1),
				"other": str(o.name)})
			_say("near", "near_miss")
			return


## The bodies near the auto: other vehicles (group "vehicles") and the traffic's agents, [{key, name, at, fwd, half}].
func _others(v: Node3D, me: Vector2) -> Array:
	var out := []
	for n in get_tree().get_nodes_in_group("vehicles"):
		if n == v or not (n is Node3D) or not (n as Node3D).is_visible_in_tree():
			continue
		var p := (n as Node3D).global_position
		if Vector2(p.x, p.z).distance_to(me) > SCAN_M:
			continue
		var f := -(n as Node3D).global_transform.basis.z
		out.append({"key": n.get_instance_id(), "name": str(n.name), "at": Vector2(p.x, p.z), "fwd": Vector2(f.x, f.z), "half": _half_of(n)})
	var world := get_tree().get_first_node_in_group("world_stream")
	var traffic: Variant = world.get("traffic") if world != null and "traffic" in world else null
	if traffic is Node and is_instance_valid(traffic):
		for a: Dictionary in traffic.get("agents"):
			var node: Variant = a.get("node")
			if not (node is Node3D) or not is_instance_valid(node) or not (node as Node3D).visible:
				continue
			var p := (node as Node3D).global_position
			if Vector2(p.x, p.z).distance_to(me) > SCAN_M:
				continue
			var f := -(node as Node3D).global_transform.basis.z
			out.append({"key": int(a.get("id", node.get_instance_id())), "name": "traffic_%s" % a.get("id", ""), "at": Vector2(p.x, p.z),
				"fwd": Vector2(f.x, f.z), "half": Vector2(float(a.get("hw", 0.9)), float(a.get("hl", 2.2)))})
	return out


## Half the footprint of a vehicle node (x across, y along) from its tune's box.
static func _half_of(n: Node) -> Vector2:
	var t: Variant = n.get("tune")
	if t is Resource and "box_half" in t:
		var b: Vector3 = t.box_half
		return Vector2(b.x, b.z)
	return Vector2(0.9, 2.2)


## One reaction line of the group's `kind` lines (near, crash), in turn, at talk priority; none while a mission line
## plays or within the model's reaction gap.
func _say(kind: String, why: String) -> void:
	var ls: Variant = (data.get("lines", {}) as Dictionary).get(kind)
	var lines := get_node_or_null("/root/Lines")
	if not (ls is Dictionary) or lines == null or not model.react():
		return
	var cur: Dictionary = lines.model.current
	if not cur.is_empty() and int(cur.get("prio", 0)) >= lines.Model.MISSION:
		return
	var list: Array = ls.get("ids", [])
	if list.is_empty():
		return
	var k := int(_react_i.get(kind, 0))
	var id := str(list[k % list.size()])
	_react_i[kind] = k + 1
	lines.say(str(ls.get("set", "")), [id], lines.Model.TALK)
	var clock := get_node_or_null("/root/SimClock")
	last_react = {"why": why, "line": id, "simT": float(clock.t) if clock != null else 0.0}
	_emit("passenger:react", {"actor": actor, "why": why, "line": id})


## Puts walking and waiting people on the city's ground (every third tick a person, the query is not free).
func _ground(_dt: float) -> void:
	if model.people.is_empty():
		return
	var i := _ticks % model.people.size()
	var p: Dictionary = model.people[i]
	if str(p.state) in ["wait", "walk_in", "walk_out", "thrown"] and _ticks % 3 == 0:
		p.pos = _on_ground(p.pos)


func _on_ground(at: Vector3) -> Vector3:
	var city := get_tree().get_first_node_in_group("world_stream")
	if city != null and city.has_method("ground_at"):
		var g: Dictionary = city.ground_at(at.x, at.z, NAN, false, true)
		if bool(g.get("hit", false)):
			return Vector3(at.x, float(g.y), at.z)
	return at


# ---------------------------------------------------------------- drawing


func _process(delta: float) -> void:
	_load_step(delta)
	var v := _vehicle()
	var car := car_of(v)
	var cam := get_viewport().get_camera_3d()
	var near_auto := v != null and Vector2(v.global_position.x - model.hail.x, v.global_position.z - model.hail.z).length() < WAVE_M
	for i in model.people.size():
		var p: Dictionary = model.people[i]
		var st := str(p.state)
		var seated := st in ["seated", "climb", "climb_out"] and not car.is_empty()
		if st == "gone":
			_hide(i)
			continue
		var clip := IDLE
		match st:
			"wait":
				clip = WAVE if near_auto and model.state == "waiting" else IDLE
			"walk_in", "walk_out":
				clip = WALK if float(p.t) >= 0.0 else IDLE
			"thrown":
				clip = THROWN_CLIP
			_:
				clip = SIT
		if ids[i] < 0:
			# the grey stand-in until the crowd row is in
			var si := _standins[i]
			si.visible = true
			if seated:
				si.global_transform = Transform3D(car.xf.basis, _seat_world(car.xf, i) + car.xf.basis.y * (_height(i) * 0.3))
			else:
				si.global_transform = Transform3D(Basis.IDENTITY, (p.pos as Vector3) + Vector3(0.0, _height(i) * 0.5, 0.0))
			continue
		_standins[i].visible = false
		var id := ids[i]
		if crowd.clip(_row(i), clip).is_empty():
			clip = IDLE
		if clip != _clip[i]:
			_clip[i] = clip
			crowd.play(id, clip, _rate(i, clip))
		if seated:
			var xf := _seated_xf(car.xf, i, clip)
			if st == "climb" or (st == "climb_out" and float(p.t) >= 0.0):
				# the step in or out: the body slides between the door (on the ground) and the seat
				var k := clampf(float(p.t) / Model.CLIMB_S, 0.0, 1.0)
				var door := Model.at_car(car.xf, model.door)
				var stand := Transform3D(xf.basis, door - car.xf.basis.y * (float(crowd.clip(_row(i), clip).get("ground", 0.0)) * _scale(i)))
				xf = stand.interpolate_with(xf, k if st == "climb" else 1.0 - k)
			crowd.move(id, xf.origin, xf.basis)
		else:
			crowd.place(id, p.pos, float(p.heading), _height(i), 1.0, clip)
	if crowd != null and ids.any(func(x: int) -> bool: return x >= 0):
		crowd.tick(delta, cam.global_position if cam != null else global_position, cam)


func _hide(i: int) -> void:
	_standins[i].visible = false
	if ids[i] >= 0 and crowd != null:
		crowd.remove(ids[i])
		ids[i] = -1
		_clip[i] = "gone"


func _row(i: int) -> String:
	return str(((data.get("people", []) as Array)[i] as Dictionary).get("row", ""))


func _scale(i: int) -> float:
	return _height(i) / float(crowd.bodies[_row(i)].rest_height)


## A walker's clip rate so the feet keep pace with WALK_MS.
func _rate(i: int, clip: String) -> float:
	if clip != WALK:
		return 1.0
	var sp := float(crowd.clip(_row(i), clip).get("speed", 1.3)) * _scale(i)
	return clampf(Model.WALK_MS / maxf(sp, 0.1), 0.6, 1.6)


func _seat_world(car_xf: Transform3D, i: int) -> Vector3:
	return Model.at_car(car_xf, model.seats[int(model.people[i].seat)])


## The crowd body's transform on seat i of the auto (as traffic_riders.gd seats a rider): the models face +Z and the
## auto -Z (half a turn), the hips' underside (the clip's ground plus seat over the model's origin) on the cushion.
func _seated_xf(car_xf: Transform3D, i: int, clip: String) -> Transform3D:
	var seat: Vector3 = model.seats[int(model.people[i].seat)]
	var s := _scale(i)
	var c: Dictionary = crowd.clip(_row(i), clip)
	var basis := Basis(Vector3.UP, PI).scaled_local(Vector3(s, s, s))
	var origin := Vector3(seat.x, seat.y - (float(c.get("ground", 0.0)) + float(c.get("seat", 0.0))) * s, seat.z)
	return car_xf * Transform3D(basis, origin)


## The crowd rows load one step a frame; each person is added once its row is in.
func _load_step(delta: float) -> void:
	if error != "" or not ids.has(-1):
		return
	_load_t += delta
	if _load_t > LOAD_S:
		error = "the passenger rows did not load in %d s" % int(LOAD_S)
		return
	if crowd == null:
		var rows := []
		for i in model.people.size():
			if not rows.has(_row(i)):
				rows.append(_row(i))
		crowd = CrowdBodies.new()
		crowd.name = "PassengerBodies"
		crowd.only = rows
		crowd.own_files = true
		crowd.top_level = true
		add_child(crowd)
		crowd.global_transform = Transform3D.IDENTITY
		if not crowd.setup_begin(model.people.size(), AABB(Vector3(-60000, -500, -60000), Vector3(120000, 1500, 120000))):
			error = str(crowd.error)
		return
	if crowd.pending() > 0:
		if crowd.next_ready() and not crowd.add_next():
			error = str(crowd.error)
		return
	var d := Looks.data()
	for i in model.people.size():
		if ids[i] >= 0 or str(model.people[i].state) == "gone" or _clip[i] == "gone":
			continue
		var row := _row(i)
		if not (crowd.bodies as Dictionary).has(row) or crowd.clip(row, IDLE).is_empty():
			error = "the crowd row %s or its clip %s is missing" % [row, IDLE]
			return
		var who: Dictionary = (data.get("people", []) as Array)[i]
		var r := RandomNumberGenerator.new()
		r.seed = hash(["passenger", group, i])
		var r16 := PackedFloat32Array()
		for k in 16:
			r16.append(r.randf())
		var band := str(who.get("band", "adult"))
		var p := LooksV2.dress_v1(d, LooksV2.wardrobe(), Looks.draw(d, LooksV2.look(d, str(who.look)), r16, band), band, r16[5])
		var id: int = crowd.add(row, p.get("texels", PackedColorArray()))
		if id < 0:
			error = "the passenger crowd is full"
			return
		ids[i] = id
		_clip[i] = ""


# ---------------------------------------------------------------- mission hooks


func snapshot() -> Dictionary:
	return model.snapshot()


func restore(s: Dictionary) -> void:
	model.restore(s)
	for i in model.people.size():
		if str(model.people[i].state) != "gone" and _clip.size() > i and _clip[i] == "gone":
			_clip[i] = ""
	if released:
		released = false


func _emit(type: String, d: Dictionary) -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event(type, d)


func info() -> Dictionary:
	var v := _vehicle()
	var car := car_of(v)
	var ps := []
	for i in model.people.size():
		var p: Dictionary = model.people[i]
		var at: Vector3 = p.pos
		var drawn := Vector3.INF
		if ids[i] >= 0 and crowd != null:
			drawn = (crowd.transform_of(ids[i]) as Transform3D).origin
		ps.append({"state": str(p.state), "pos": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)],
			"body": "crowd" if ids[i] >= 0 else "standin", "clip": _clip[i] if i < _clip.size() else "",
			"fromAutoM": snappedf(Vector2(at.x - car.xf.origin.x, at.z - car.xf.origin.z).length(), 0.01) if not car.is_empty() else null,
			"drawn": [snappedf(drawn.x, 0.01), snappedf(drawn.y, 0.01), snappedf(drawn.z, 0.01)] if drawn.is_finite() else null})
	return {"actor": actor, "group": group, "state": model.state, "people": ps, "hail": [snappedf(model.hail.x, 0.01), snappedf(model.hail.z, 0.01)],
		"atDrop": model.at_drop, "nearMisses": near_misses, "crashes": crashes, "worstCrashKmh": snappedf(worst_crash_kmh, 0.1),
		"thrownKmh": snappedf(model.thrown_kmh, 0.1), "lastReact": last_react, "error": error, "released": released,
		"subtree": _count(self) - 1, "crowdPeople": int(crowd.count) if crowd != null else 0}


## The nodes under n, n included (the group's own: stand-ins, the crowd and its levels).
static func _count(n: Node) -> int:
	var c := 1
	for k in n.get_children():
		c += _count(k)
	return c
