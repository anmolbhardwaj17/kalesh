## The people seated in physics cars (P2-1150, refine row R-200): the one call that puts a body by look id in the
## driver seat or the front passenger seat of any physics car (game/vehicles/vehicle.gd: the patrol car, the chaser's
## car, a platform car). Missions call it for their actors (the gameplay lane seats SI Meera Rana in the police jeep and
## the two men in the dark car); the player's own body stays hidden while seated (on_foot.gd seat()).
##   CarRiders.seat(vehicle, "driver" | "front", look) -> {ok, kind, clip, error}
##   CarRiders.unseat(vehicle, seat = "")   (every seat of the vehicle with "")
## A look is a lead (meera, bittu, danny: game/characters/leads.gd) or a crowd row of game/data/people/bodies.json.
## A lead is its built model (rig/lead_<id>.scn) as a child of the vehicle's Lean node, playing its library's Driving
## clip (Sitting_Idle in the passenger seat, or when the library has no Driving: the sitting pose held), stepped on
## the sim tick. A crowd row is a person of a small crowd of its own (crowd_bodies.gd, one per row, as the traffic
## riders of traffic_riders.gd), playing the Mixamo drive clip the riders use (sit_a beside the driver), its transform
## written from the Lean node just before each frame is drawn (RenderingServer.frame_pre_draw), so it never lags its seat. The seat's hip point
## is game/vehicles/car_seats.gd (pack mounts, the measured model rows, an estimate). One node per scene (group
## car_riders), made on the first seat() under the current scene; it drops riders whose vehicle is gone.
extends Node3D

const Seats := preload("res://vehicles/car_seats.gd")
const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const Riders := preload("res://ai/traffic_riders.gd")
const Leads := preload("res://characters/leads.gd")
const Humanoid := preload("res://characters/humanoid_anim.gd")
const Spots := preload("res://ai/people_spots.gd")

const GROUP := "car_riders"
## People a crowd row can seat at once.
const CAPACITY := 8
## A crowd rider's height (m): the auto driver's range of traffic_riders.gd, under a car roof.
const CROWD_HEIGHT_M := 1.7
## The hips' underside (where the crowd clips rest, ground + seat) sits this far under the H-point (the hip joint).
const UNDER_HIP_M := 0.09
## A lead's Hips bone (the pelvis's middle) sits this far over the H-point.
const LEAD_HIPS_UP_M := 0.03

## "<vehicle id>:<seat>" -> {vehicle, lean, seat, look, kind, clip, hip (Lean frame), xf (the body's root in the Lean
## frame), id (crowd person) and row, or node (the lead's Node3D under Lean), player (its AnimationPlayer), hips (bone)}
var riders := {}
## Crowd row id -> its CrowdBodies.
var crowds := {}
var hidden := false
## Microseconds of the last drawn frame's writes and the last tick's step (the cost of the riders' script).
var frame_us := 0
var tick_us := 0
## The drawn-against-seat check (debug: measure(true)): the largest offset since it was switched on, frames looked at.
var measuring := false
var max_offset_m := 0.0
var max_offset_at := ""
var measured_frames := 0
## A lead's Hips bone in its seat frame: the range it moved through while measured (the clip's own sway, not drift).
var hips_lo := Vector3(INF, INF, INF)
var hips_hi := Vector3(-INF, -INF, -INF)
## How far a Lean node moved between the frame's process and its draw (why the write is in _place).
var process_lag_m := 0.0


## Seats `look` in `seat` of physics car `v` (a body already there is replaced). {ok, kind (lead | crowd), clip,
## error}.
static func seat(v: Node3D, seat_id: String, look: String) -> Dictionary:
	if v == null or not is_instance_valid(v) or not v.is_inside_tree():
		return {"ok": false, "error": "no vehicle in the tree"}
	var node := of(v.get_tree(), true)
	return node.call("put", v, seat_id, look)


## Takes the body out of `seat` of `v`, or out of every seat of `v` with "".
static func unseat(v: Node3D, seat_id := "") -> void:
	if v == null or not is_instance_valid(v) or not v.is_inside_tree():
		return
	var node := of(v.get_tree(), false)
	if node != null:
		node.call("take", v, seat_id)


## The scene's riders node (made under the current scene when `make`), or null.
static func of(tree: SceneTree, make: bool) -> Node:
	var n := tree.get_first_node_in_group(GROUP)
	if n != null or not make:
		return n
	var host: Node = tree.current_scene if tree.current_scene != null else tree.root
	var me: Node3D = load("res://ai/car_riders.gd").new()
	me.name = "CarRiders"
	host.add_child(me)
	return me


func _init() -> void:
	add_to_group(GROUP)


func _ready() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_sim)
		clock.ticked.connect(_held)


func _enter_tree() -> void:
	if not RenderingServer.frame_pre_draw.is_connected(_place):
		RenderingServer.frame_pre_draw.connect(_place)


func _exit_tree() -> void:
	if RenderingServer.frame_pre_draw.is_connected(_place):
		RenderingServer.frame_pre_draw.disconnect(_place)
	if RenderingServer.frame_post_draw.is_connected(_check):
		RenderingServer.frame_post_draw.disconnect(_check)


static func _key(v: Node, seat_id: String) -> String:
	return "%d:%s" % [v.get_instance_id(), seat_id]


static func _lean(v: Node) -> Node3D:
	var l := v.get_node_or_null("Lean") as Node3D
	return l if l != null else v as Node3D


func put(v: Node3D, seat_id: String, look: String) -> Dictionary:
	if not Seats.SEATS.has(seat_id):
		return {"ok": false, "error": "seat %s is not one of %s" % [seat_id, Seats.SEATS]}
	var hip := Seats.seat_of(v, seat_id)
	var kind := Seats.look_kind(look, Leads.LOOKS, _bodies_data())
	if kind == "":
		return {"ok": false, "error": "look %s is neither a lead (%s) nor a row of bodies.json" % [look, Leads.LOOKS.keys()]}
	take(v, seat_id)
	var r := {"vehicle": v, "lean": _lean(v), "seat": seat_id, "look": look, "kind": kind, "hip": hip}
	var made := _lead(r) if kind == "lead" else _crowd(r)
	if made != "":
		return {"ok": false, "error": made}
	riders[_key(v, seat_id)] = r
	_write(r)
	return {"ok": true, "kind": kind, "clip": r.clip}


func take(v: Node, seat_id: String) -> void:
	for key: String in riders.keys():
		var r: Dictionary = riders[key]
		if r.vehicle == v and (seat_id == "" or r.seat == seat_id):
			_drop(key)


func _drop(key: String) -> void:
	var r: Dictionary = riders[key]
	riders.erase(key)
	if r.kind == "crowd":
		(crowds[r.row] as CrowdBodies).remove(int(r.id))
	elif is_instance_valid(r.get("node")):
		(r.node as Node).queue_free()


static var _bodies: Dictionary = {}


static func _bodies_data() -> Dictionary:
	if _bodies.is_empty():
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(CrowdBodies.DATA)) if FileAccess.file_exists(CrowdBodies.DATA) else null
		_bodies = d if d is Dictionary else {}
	return _bodies


## A crowd person of row r.look on the seat; "" or the error.
func _crowd(r: Dictionary) -> String:
	var row := str(r.look)
	if not crowds.has(row):
		var c := CrowdBodies.new()
		c.name = "Seated_" + row
		c.only = [row]
		# each crowd from a fresh copy of the row's file (traffic_riders.gd: a body with hair sets its materials on its
		# meshes, so a second crowd on the cached meshes drew the first's looks)
		c.own_files = true
		add_child(c)
		if not c.setup(CAPACITY, AABB(Vector3(-60000, -500, -60000), Vector3(120000, 1500, 120000))) or not (c.bodies as Dictionary).has(row):
			var e := "crowd row %s did not load: %s" % [row, c.error]
			c.queue_free()
			return e
		crowds[row] = c
	var crowd: CrowdBodies = crowds[row]
	var clips: Dictionary = (crowd.bodies[row] as Dictionary).clips
	var clip := Seats.clip_for(str(r.seat), false, clips.keys())
	if clip == "":
		return "crowd row %s has no sitting clip (%s)" % [row, Seats.CROWD_CLIPS[r.seat]]
	var rng := RandomNumberGenerator.new()
	rng.seed = hash([row, str(r.seat), riders.size()])
	var p := Riders.person("car", rng)
	var id: int = crowd.add(row, p.texels)
	if id < 0:
		return "crowd row %s is full (%d seated)" % [row, CAPACITY]
	var c: Dictionary = clips[clip]
	var s := CROWD_HEIGHT_M / float(crowd.bodies[row].rest_height)
	# the models face +Z and the car -Z: half a turn; the clip's hip underside (ground + seat over the model's origin)
	# under the H-point, the hips over it
	var hip: Vector3 = r.hip
	r["xf"] = Transform3D(Basis(Vector3.UP, PI).scaled_local(Vector3(s, s, s)),
		Vector3(hip.x, hip.y - UNDER_HIP_M - (float(c.ground) + float(c.seat)) * s, hip.z))
	crowd.place(id, Vector3.ZERO, 0.0, CROWD_HEIGHT_M, 1.0, clip)
	crowd.play(id, clip, rng.randf_range(0.92, 1.04))
	crowd.flush_looks()
	r["id"] = id
	r["row"] = row
	r["clip"] = clip
	return ""


## A lead's built model on the seat; "" or the error.
func _lead(r: Dictionary) -> String:
	var look := str(r.look)
	var path := Leads.model_path(look)
	if path == "":
		return "lead %s has no built model (rig/lead_%s.scn)" % [look, look]
	var model := (load(path) as PackedScene).instantiate() as Node3D
	var meta: Dictionary = model.get_meta("lead", {})
	var s := Leads.model_scale(look, meta)
	model.name = "Model"
	model.scale = Vector3.ONE * s
	model.rotation.y = PI
	var wrap := Node3D.new()
	wrap.name = "Seated_%s_%s" % [r.seat, look]
	wrap.position = r.hip
	wrap.add_child(model)
	(r.lean as Node3D).add_child(wrap)
	var lib := Humanoid.lead_clips(look)
	var clip := Seats.clip_for(str(r.seat), true, Array(lib.get_animation_list()).map(func(n: StringName) -> String: return str(n)))
	var skel := model.get_node_or_null("GeneralSkeleton") as Skeleton3D
	var hips := skel.find_bone("Hips") if skel != null else -1
	r["node"] = wrap
	r["clip"] = clip
	r["hips"] = hips
	r["xf"] = Transform3D(Basis.IDENTITY, r.hip)
	if clip != "":
		# its own looped copy (the library's clip is shared with the player's body, which plays it once)
		var a := (lib.get_animation(clip) as Animation).duplicate() as Animation
		a.loop_mode = Animation.LOOP_LINEAR
		var own := AnimationLibrary.new()
		own.add_animation(clip, a)
		var ap := AnimationPlayer.new()
		ap.name = "Anim"
		wrap.add_child(ap)
		ap.root_node = ap.get_path_to(model)
		ap.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
		ap.add_animation_library("", own)
		ap.play(clip)
		ap.advance(0.0)
		r["player"] = ap
	# the Hips bone over the H-point: the model moved so the pose's hips land LEAD_HIPS_UP_M over the seat's hip point
	if hips >= 0:
		var at := _hips_in_seat(r)
		model.position += Vector3(0.0, LEAD_HIPS_UP_M, 0.0) - at
	# at the wheel: a clip that holds the hands short of the rim leans the body in (car_seats.gd reach_shift)
	var lh := skel.find_bone("LeftHand") if skel != null else -1
	var rh := skel.find_bone("RightHand") if skel != null else -1
	if r.seat == "driver" and lh >= 0 and rh >= 0:
		var to_seat := wrap.global_transform.affine_inverse() * skel.global_transform
		var hz := ((to_seat * skel.get_bone_global_pose(lh).origin).z + (to_seat * skel.get_bone_global_pose(rh).origin).z) * 0.5
		var wheel := Seats.wheel_of(r.vehicle) - (r.hip as Vector3)
		var dz := Seats.reach_shift(hz, wheel.z)
		model.position.z += dz
		r["reach"] = dz
	return ""


## A lead's Hips bone in its seat frame (the wrap node: the H-point, the car's axes).
func _hips_in_seat(r: Dictionary) -> Vector3:
	var wrap := r.node as Node3D
	var skel := (wrap.get_node("Model") as Node3D).get_node("GeneralSkeleton") as Skeleton3D
	var p := skel.global_transform * skel.get_bone_global_pose(int(r.hips)).origin
	return wrap.global_transform.affine_inverse() * p


## A lead's Hips, Head and hands in the Lean frame now (where the clip has them: the hands against the wheel).
func _lead_bones(r: Dictionary) -> Dictionary:
	var out := {}
	var wrap := r.node as Node3D
	var skel := (wrap.get_node("Model") as Node3D).get_node_or_null("GeneralSkeleton") as Skeleton3D
	if skel == null:
		return out
	var to_lean := (r.lean as Node3D).global_transform.affine_inverse() * skel.global_transform
	for b in ["Hips", "Head", "LeftHand", "RightHand"]:
		var i := skel.find_bone(b)
		if i >= 0:
			var p := to_lean * skel.get_bone_global_pose(i).origin
			out[b] = [snappedf(p.x, 0.001), snappedf(p.y, 0.001), snappedf(p.z, 0.001)]
	return out


## A crowd rider's drawn transform from its Lean node now.
func _write(r: Dictionary) -> void:
	if r.kind != "crowd":
		return
	var xf: Transform3D = (r.lean as Node3D).global_transform * (r.xf as Transform3D)
	(crowds[r.row] as CrowdBodies).move(int(r.id), xf.origin, xf.basis)


func _alive(r: Dictionary) -> bool:
	return is_instance_valid(r.vehicle) and (r.vehicle as Node).is_inside_tree() and is_instance_valid(r.lean)


## Each frame's process: riders whose vehicle is gone leave, the others are written (a headless run draws no frame).
## The Lean node read here can still move before the frame is drawn (measured: one physics tick, 0.28 m at 60 km/h;
## measure() reports it as processLagM), so the write that counts is _place, just before the frame is drawn.
func _process(_delta: float) -> void:
	for key: String in riders.keys():
		var r: Dictionary = riders[key]
		if not _alive(r):
			_drop(key)
			continue
		_write(r)
		if measuring:
			r["at_process"] = (r.lean as Node3D).global_transform


## Just before each frame is drawn (RenderingServer.frame_pre_draw): every crowd rider onto its seat where the car
## will be drawn.
func _place() -> void:
	var t0 := Time.get_ticks_usec()
	for r: Dictionary in riders.values():
		if _alive(r):
			_write(r)
	frame_us = Time.get_ticks_usec() - t0


func _camera() -> Camera3D:
	return get_viewport().get_camera_3d() if is_inside_tree() else null


## The sim tick: the leads' clips and the crowds' clock and detail levels.
func _sim(dt: float) -> void:
	var t0 := Time.get_ticks_usec()
	for r: Dictionary in riders.values():
		var ap: Variant = r.get("player")
		if ap != null and is_instance_valid(ap):
			(ap as AnimationPlayer).advance(dt)
	var cam := _camera()
	var at := cam.global_position if cam != null else Vector3(INF, INF, INF)
	for row: String in crowds:
		var c: CrowdBodies = crowds[row]
		if Engine.get_physics_frames() % 45 == 0:
			c.set_night(float(Spots.light_weights(DayClock.hour).night))
		c.tick(dt, at, cam)
	tick_us = Time.get_ticks_usec() - t0


## While the sim is held no tick steps the crowds: a camera cut still sets each rider's detail level.
func _held(steps: int) -> void:
	if steps != 0:
		return
	var cam := _camera()
	if cam == null:
		return
	for row: String in crowds:
		(crowds[row] as CrowdBodies).tick(0.0, cam.global_position, cam)


## Shows or hides every seated body, or only the leads or the crowd rows with `kind` (a cost A/B).
func show_all(on: bool, kind := "") -> void:
	hidden = not on and kind == ""
	if kind != "lead":
		for c: Node3D in crowds.values():
			c.visible = on
	if kind != "crowd":
		for r: Dictionary in riders.values():
			if r.kind == "lead" and is_instance_valid(r.get("node")):
				(r.node as Node3D).visible = on


## How many riders of `kind` are seated.
func count_of(kind: String) -> int:
	var n := 0
	for r: Dictionary in riders.values():
		n += 1 if r.kind == kind else 0
	return n


## Switches the drawn-against-seat check on (resetting it) or off (keeping its numbers): right after each frame is
## drawn (RenderingServer.frame_post_draw), every rider's drawn transform against its seat's (the Lean node's as drawn
## times the rider's seat transform).
func measure(on: bool) -> void:
	measuring = on
	if on:
		max_offset_m = 0.0
		max_offset_at = ""
		measured_frames = 0
		hips_lo = Vector3(INF, INF, INF)
		hips_hi = Vector3(-INF, -INF, -INF)
		process_lag_m = 0.0
	if on and not RenderingServer.frame_post_draw.is_connected(_check):
		RenderingServer.frame_post_draw.connect(_check)
	elif not on and RenderingServer.frame_post_draw.is_connected(_check):
		RenderingServer.frame_post_draw.disconnect(_check)


func _drawn(r: Dictionary) -> Transform3D:
	if r.kind == "crowd":
		return (crowds[r.row] as CrowdBodies).transform_of(int(r.id))
	return (r.node as Node3D).global_transform


func _check() -> void:
	measured_frames += 1
	for key: String in riders:
		var r: Dictionary = riders[key]
		if not _alive(r):
			continue
		var lean_xf := (r.lean as Node3D).global_transform
		if r.get("at_process") is Transform3D:
			process_lag_m = maxf(process_lag_m, (r.at_process as Transform3D).origin.distance_to(lean_xf.origin))
		var want: Transform3D = lean_xf * (r.xf as Transform3D)
		var off := Seats.offset_m(_drawn(r), want)
		if off > max_offset_m:
			max_offset_m = off
			max_offset_at = "%s %s" % [r.look, r.seat]
		if r.kind == "lead" and int(r.hips) >= 0:
			var h := _hips_in_seat(r)
			hips_lo = hips_lo.min(h)
			hips_hi = hips_hi.max(h)


## The harness's read-out: every rider, the check, the script cost and the crowds' numbers.
func info() -> Dictionary:
	var list := []
	for key: String in riders:
		var r: Dictionary = riders[key]
		var ok := _alive(r)
		var row := {"look": r.look, "seat": r.seat, "kind": r.kind, "clip": r.clip, "alive": ok, "reachM": snappedf(float(r.get("reach", 0.0)), 0.001),
			"hip": [snappedf(r.hip.x, 0.001), snappedf(r.hip.y, 0.001), snappedf(r.hip.z, 0.001)],
			"vehicle": str((r.vehicle as Node).name) if ok else ""}
		if ok:
			var want: Transform3D = (r.lean as Node3D).global_transform * (r.xf as Transform3D)
			row["offsetM"] = snappedf(Seats.offset_m(_drawn(r), want), 0.0001)
			var at := want.origin
			row["pos"] = [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)]
			if r.kind == "crowd":
				row["level"] = (crowds[r.row] as CrowdBodies).level_of(int(r.id))
			else:
				row["bones"] = _lead_bones(r)
		list.append(row)
	var cr := {}
	for row: String in crowds:
		cr[row] = (crowds[row] as CrowdBodies).info()
	var sway := (hips_hi - hips_lo) if measured_frames > 0 and hips_lo.x < INF else Vector3.ZERO
	return {"riders": list, "count": riders.size(), "hidden": hidden, "frameUs": frame_us, "tickUs": tick_us,
		"measure": {"on": measuring, "frames": measured_frames, "maxOffsetM": snappedf(max_offset_m, 0.0001), "at": max_offset_at,
			"leadHipsSwayM": [snappedf(sway.x, 0.001), snappedf(sway.y, 0.001), snappedf(sway.z, 0.001)],
			"processLagM": snappedf(process_lag_m, 0.0001)},
		"crowds": cr}
