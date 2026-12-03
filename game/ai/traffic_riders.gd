## (P2-308 batch 1, judge review 2 of PD-01) The people who ride the traffic: near the camera, a dressed MakeHuman crowd
## row (game/data/people/bodies.json) sits on the seat of each auto, e-rickshaw, cycle rickshaw and two-wheeler and
## plays the Mixamo `drive` clip (mx:driving, the one motion library), in place of the stand-in kit rider (a grey tube
## mannequin with a dome head, Kit.seated_rider). The kit rider stays the far proxy: its child mesh draws from FAR_M on
## while a crowd rider sits (traffic_bodies.gd dress). One small crowd of its own (crowd_bodies.gd, `only` the rows of
## ROWS, a handful of draw calls for every rider), stepped by the traffic's tick after the agents moved (sync), so a
## rider never lags its seat. On only where the street has people (people.gd wanted: the game, and harness runs with
## --people=on); other runs keep the kit riders and their frames.
extends Node3D

const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const LooksV2 := preload("res://characters/crowd/crowd_looks_v2.gd")
const Spots := preload("res://ai/people_spots.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
## The dressed rows a rider may be (the two male bodies that carry the drive clip; outfits: shirt and trousers o3m,
## the auto drivers' uniform cut; polo o5m; kurta pyjama o8m).
const ROWS := ["mh_male_thin_o3m", "mh_male_middle_o3m", "mh_male_middle_o5m", "mh_male_thin_o8m"]
const CLIP := "drive"
## A parked auto's driver waits sitting idle.
const CLIP_PARKED := "sit_a"
const PARKED_EVERY := 15
const CAPACITY := 48
## A crowd rider sits on a body within NEAR_M of the camera and leaves past FAR_M (the crowd's far level ends at
## 135 m); the kit rider draws from FAR_M on.
const NEAR_M := 125.0
const FAR_M := 130.0

var crowd: Node3D = null
var error := ""
## Node instance id -> {node, id (crowd person), seat: Transform3D (the model's origin in the body's frame)}.
var riders := {}
## The parked autos' drivers: "x_z" (decimetres) -> {id, seat, row}.
var parked := {}
## The streamed city (its plots list the parked vehicles).
var city: Node = null
var _ready_rows := false
var _ticks := 0
## (P2-819) the syncs that found no rider due yet (the parked autos are looked at every PARKED_EVERY of them)
var _idle_calls := 0
## The traffic's agents of the last sync (a held frame seats from them).
var _agents: Array = []


static func wanted(args: PackedStringArray) -> bool:
	return "--people=on" in args or (not "--people=off" in args and not "--verify" in args and not "--grey" in args)


func _init() -> void:
	name = "Riders"


func _ready() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.ticked.connect(_held)


## While the sim is held no tick steps the riders: a camera cut (a shot) still seats the bodies it comes near and sets
## each rider's detail level (the bodies stand still).
func _held(steps: int) -> void:
	if steps == 0 and _ready_rows:
		var cam := get_viewport().get_camera_3d()
		if cam != null:
			sync(_agents, 0.0, cam)


## The crowd's rows load one a tick (each body's pipelines are made as it enters the tree).
func _load_step() -> bool:
	if crowd == null:
		crowd = CrowdBodies.new()
		crowd.name = "RiderBodies"
		crowd.only = ROWS
		crowd.own_files = true
		add_child(crowd)
		if not crowd.setup_begin(CAPACITY, AABB(Vector3(-60000, -500, -60000), Vector3(120000, 1500, 120000))):
			error = crowd.error
			return false
	if crowd.pending() > 0:
		if crowd.next_ready() and not crowd.add_next():
			error = crowd.error
		return false
	return (crowd.bodies as Dictionary).size() > 0


## After the traffic's agents moved: every rider body near the camera gets its person on the seat, the others lose it.
func sync(agents: Array, dt: float, camera: Camera3D) -> void:
	if error != "":
		return
	if not _ready_rows:
		# (P2-819) the rows start loading only once a rider is due: a seated agent or a parked auto's driver near the
		# camera. Traffic that is off still syncs every tick, and an idle city kept four loaded rows past its dispose.
		if crowd == null and not _rider_due(agents, camera):
			return
		_ready_rows = _load_step()
		if not _ready_rows:
			return
	_agents = agents
	var cam := camera.global_position if camera != null else Vector3(INF, INF, INF)
	var seen := {}
	for a: Dictionary in agents:
		var node: Variant = a.get("node")
		if not is_instance_valid(node) or not (node as Node3D).visible or not (node as Node).has_meta("seat"):
			continue
		var n := node as Node3D
		var key := n.get_instance_id()
		var d2 := n.global_position.distance_squared_to(cam)
		var r: Dictionary = riders.get(key, {})
		if r.is_empty():
			if d2 > NEAR_M * NEAR_M:
				continue
			r = _sit(n, a)
			if r.is_empty():
				continue
		elif d2 > FAR_M * FAR_M:
			continue
		seen[key] = true
		var xf: Transform3D = n.global_transform * (r.seat as Transform3D)
		crowd.move(int(r.id), xf.origin, xf.basis)
	for key: int in riders.keys():
		if not seen.has(key):
			_stand(key)
	if dt > 0.0 and _ticks % PARKED_EVERY == 0:
		_parked_step(cam)
	_ticks += 1 if dt > 0.0 else 0
	if _ticks % 45 == 1:
		crowd.set_night(float(Spots.light_weights(DayClock.hour).night))
	crowd.tick(dt, cam, camera)


## (P2-819) True when a rider would sit now: an agent with a seat in view, or (every PARKED_EVERY calls) a parked auto
## with a driver within NEAR_M of the camera.
func _rider_due(agents: Array, camera: Camera3D) -> bool:
	for a: Dictionary in agents:
		var node: Variant = a.get("node")
		if is_instance_valid(node) and (node as Node3D).visible and (node as Node).has_meta("seat"):
			return true
	_idle_calls += 1
	if camera == null or _idle_calls % PARKED_EVERY != 1:
		return false
	var plots: Variant = city.get("plots") if is_instance_valid(city) else null
	if plots == null or not (plots as Object).has_method("parked_near"):
		return false
	var cam := camera.global_position
	for p: Array in plots.parked_near(cam.x, cam.z, NEAR_M):
		if p.size() >= 7 and str(p[0]) == "auto" and bool(p[3]):
			return true
	return false


## A person on the seat of body node `n` (agent `a`): its row and look drawn from the agent's id, so a body keeps its
## rider while it is near; the kit rider hides inside FAR_M.
func _sit(n: Node3D, a: Dictionary) -> Dictionary:
	var cls := str((a.get("k", {}) as Dictionary).get("class", ""))
	var out := _seat_person(cls, hash([int(a.get("id", 0)), "rider"]), n.get_meta("seat"), float(n.get_meta("seat_lean", 0.0)), CLIP)
	if out.is_empty():
		return {}
	var kit := n.get_node_or_null("rider") as GeometryInstance3D
	if kit != null:
		kit.visibility_range_begin = FAR_M
	out["node"] = n
	riders[n.get_instance_id()] = out
	return out


## A person of class `cls` (drawn from `seed`) seated on `seat` (Vector3(0, cushion top, hips along the body) in the
## body's frame, which faces -Z), leaning `lean` forward and playing `clip`: {id, seat: the person's transform in the
## body's frame, row}, or {} when the crowd is full.
func _seat_person(cls: String, seed: int, seat: Vector3, lean: float, clip: String) -> Dictionary:
	var r := RandomNumberGenerator.new()
	r.seed = seed
	var p := person(cls, r)
	var row := str(p.get("row", ""))
	if not (crowd.bodies as Dictionary).has(row):
		return {}
	var c: Dictionary = crowd.clip(row, clip)
	if c.is_empty():
		return {}
	var id: int = crowd.add(row, p.texels)
	if id < 0:
		return {}
	# an auto's roof is low (its underside 1.64 m over the road, the cushion 0.75 m): its drivers are the shorter men
	var height := clampf(float(p.get("height", 1.68)), 1.58, 1.66) if cls == "auto" else clampf(float(p.get("height", 1.68)), 1.6, 1.76)
	var s := height / float(crowd.bodies[row].rest_height)
	# the models face +Z and the bodies -Z: half a turn; the hip underside of the clip (ground + seat over the model's
	# origin) on the cushion top, the hips over the seat's middle
	var basis := Basis(Vector3.UP, PI).scaled_local(Vector3(s, s, s))
	var origin := Vector3(0.0, seat.y - (float(c.ground) + float(c.seat)) * s, seat.z)
	# a lean forward about the hips on the cushion (the top toward -Z, the thighs and feet down)
	var pivot := Vector3(0.0, seat.y, seat.z)
	var pitch := Transform3D(Basis.IDENTITY, pivot) * Transform3D(Basis(Vector3.RIGHT, -lean), Vector3.ZERO) * Transform3D(Basis.IDENTITY, -pivot)
	crowd.place(id, Vector3.ZERO, 0.0, height, 1.0, clip)
	crowd.play(id, clip, r.randf_range(0.9, 1.05))
	return {"id": id, "seat": pitch * Transform3D(basis, origin), "row": row}


## The drivers who wait in the parked autos of a stand (plot_dress.gd parked_near: [kind, x, z, has a driver, model,
## yaw, y]): seated once, sitting idle (sit_a), every PARKED_EVERY ticks or held frame; gone past FAR_M.
func _parked_step(cam: Vector3) -> void:
	var plots: Variant = city.get("plots") if is_instance_valid(city) else null
	if plots == null or not (plots as Object).has_method("parked_near"):
		return
	var seen := {}
	for p: Array in plots.parked_near(cam.x, cam.z, FAR_M):
		if p.size() < 7 or str(p[0]) != "auto" or not bool(p[3]):
			continue
		var key := "%d_%d" % [roundi(float(p[1]) * 10.0), roundi(float(p[2]) * 10.0)]
		var at := Vector3(float(p[1]), float(p[6]), float(p[2]))
		if not parked.has(key):
			if at.distance_squared_to(cam) > NEAR_M * NEAR_M:
				continue
			var model := str(p[4]) if str(p[4]) != "" else "standin_auto"
			var r := _seat_person("auto", hash([key, "parked"]), Bodies.seat_of(model, 0.0, 0.0), 0.0, CLIP_PARKED)
			if r.is_empty():
				continue
			var xf: Transform3D = Transform3D(Basis(Vector3.UP, float(p[5])), at) * (r.seat as Transform3D)
			crowd.move(int(r.id), xf.origin, xf.basis)
			r["row"] = str(r.row)
			parked[key] = r
		seen[key] = true
	for key: String in parked.keys():
		if not seen.has(key):
			crowd.remove(int(parked[key].id))
			parked.erase(key)


func _stand(key: int) -> void:
	var r: Dictionary = riders[key]
	riders.erase(key)
	crowd.remove(int(r.id))
	if is_instance_valid(r.node):
		var kit := (r.node as Node).get_node_or_null("rider") as GeometryInstance3D
		if kit != null:
			kit.visibility_range_begin = 0.0


func clear() -> void:
	_agents = []
	for key: int in riders.keys():
		_stand(key)
	for key: String in parked.keys():
		crowd.remove(int(parked[key].id))
	parked.clear()


## The rider of a vehicle class (auto: the v1 auto driver look in its uniform cut; cycle rickshaw: a porter's look;
## others: a driver's look), on the row of ROWS that wears the look's outfit: {row, texels, height, look}.
static func person(cls: String, r: RandomNumberGenerator) -> Dictionary:
	var d := Looks.data()
	var look := LooksV2.look(d, "auto_driver") if cls == "auto" else {}
	if look.is_empty():
		var list := Looks.choices(d, "m", ["porter"] if cls == "cycle_rick" else ["driver"])
		look = Looks.weighted(list, r.randf()) if not list.is_empty() else LooksV2.look(d, "auto_driver")
	var r16 := PackedFloat32Array()
	for k in 16:
		r16.append(r.randf())
	var p := LooksV2.dress_v1(d, LooksV2.wardrobe(), Looks.draw(d, look, r16), "adult", r16[5])
	var outfit := str(p.get("outfit", "o3m"))
	var first := "mh_male_thin_" if r.randf() < 0.55 else "mh_male_middle_"
	var row := first + outfit
	if not ROWS.has(row):
		row = ("mh_male_middle_" if first == "mh_male_thin_" else "mh_male_thin_") + outfit
	if not ROWS.has(row):
		# a puller in a plain cut wears the kurta pyjama row; anyone else the shirt and trousers
		row = "mh_male_thin_o8m" if cls == "cycle_rick" else first + "o3m"
	p["row"] = row
	return p


## {rows, riders, crowd: the crowd's own numbers} for the harness.
func info() -> Dictionary:
	var by_row := {}
	var list := []
	for key: int in riders:
		var r: Dictionary = riders[key]
		by_row[str(r.row)] = int(by_row.get(str(r.row), 0)) + 1
		var at: Vector3 = (crowd.transform_of(int(r.id)) as Transform3D).origin
		list.append({"row": r.row, "pos": [at.x, at.y, at.z], "level": crowd.level_of(int(r.id))})
	return {"ready": _ready_rows, "error": error, "riders": riders.size(), "parked": parked.size(), "rows": by_row, "list": list,
		"loadMsMax": snappedf(float(crowd.add_ms_max), 0.1) if crowd != null else 0.0,
		"crowd": crowd.info() if crowd != null and _ready_rows else {}}
