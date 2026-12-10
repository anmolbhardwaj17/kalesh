## The vehicle kinds of the traffic and their bodies (P2-161; game/data/traffic/kinds.json holds the kinds). A kind
## says how a vehicle drives (its access mode, speed, room, lane habits, what it does at a red signal) and what is
## drawn for it: a delivered model picked from the vehicle set for its mode and area kit, one model by id (the city
## bus), or a stand-in built in code (game/vehicles/vehicle_standins.gd and the stand-in kit) until a model arrives.
## Meshes are shared per body, paint and wear. Static; main thread (it builds meshes and materials).
extends RefCounted

const Kit := preload("res://scenes/standin/kit.gd")
const KitGeo := preload("res://scenes/standin/geo.gd")
const Standins := preload("res://vehicles/vehicle_standins.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")
const VehicleModels := preload("res://vehicles/vehicle_models.gd")
const Pool := preload("res://vehicles/headlight_pool.gd")
const ContactShadow := preload("res://vehicles/platform/contact_shadow.gd")
const DATA := "res://data/traffic/kinds.json"
## (P2-546) Under this many metres from the camera a delivered body draws its own wheels, so the front ones steer.
const NEAR_M := 40.0
## The kinds ring mode draws for each access mode (the traffic hook's start with count and radius).
const RING_KIND := {"car": "car_any", "auto": "auto", "two_wheeler": "two_wheeler"}

## (P2-775) The auto driver's clothes and skin: the v1 auto_driver look of game/data/people/looks.json (grey shirt,
## grey or near black trousers; test_traffic checks the two stay the same).
const DRIVER_TOP := [Color("#8e9296"), Color("#9a9c9e"), Color("#84888d")]
const DRIVER_BOTTOM := [Color("#6f7378"), Color("#62666b"), Color("#3b3a3c")]
const DRIVER_SKIN := [Color("#8d5a3b"), Color("#7a4e33"), Color("#9c6a48")]

static var _kinds := {}
static var _meshes := {}
static var _early := {}
static var _cam_at := Vector3(INF, INF, INF)
static var _cam_frame := -1


## Every kind by id (read once): the fields of kinds.json with `id` and `class` filled in.
static func kinds() -> Dictionary:
	if _kinds.is_empty():
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
		var raw: Dictionary = (j as Dictionary).get("kinds", {}) if j is Dictionary else {}
		for id: String in raw:
			var k: Dictionary = (raw[id] as Dictionary).duplicate(true)
			k["id"] = id
			k["class"] = str(k.get("class", id))
			_kinds[id] = k
	return _kinds


static func kind(id: String) -> Dictionary:
	return kinds().get(id, {})


## (P2-1104) The model of agent `a` (its kind in a.k), picked once when the agent is made (traffic.gd new_agent):
## a.model and its size a.hl, a.hw, a.hh (height, for its collider) from the model's meta.dims, so the spawn check,
## the scans, the solid box and the audit read one size from the start. `seed` and the agent id make the pick (its own
## rng, so the traffic's draws do not change); `kit` is the area kit of the tile it starts on. A kind with no
## delivered model keeps its kind's `half` (a stand-in). The pick waits in a.pk until mesh_for builds the body.
## (P2-1110) `draw` 0 or more (a number the live ring's spawn drew for this attempt) makes the pick instead of the id,
## so the model of a spawn attempt is part of the seeded stream whether earlier attempts were refused or not.
static func pick(a: Dictionary, seed: int, kit: String, draw := -1) -> void:
	var body: Dictionary = (a.k as Dictionary).get("body", {})
	var r := RandomNumberGenerator.new()
	r.seed = hash([seed, draw, "spawn"]) if draw >= 0 else hash([seed, int(a.id), "vehicle"])
	var pk := {}
	if body.has("model"):
		pk = VehicleSet.pick_model(str(body.model), r)
	elif body.has("set"):
		pk = VehicleSet.pick("traffic", str(body.set), kit, r, body.get("skip", []))
	fit(a, pk)


## (P2-1104) Agent `a` takes the picked model `pk` ({} for a stand-in): its id and its size, the box of the mesh it is
## drawn with about its middle (a procedural model's meta.dims leave out its bumpers and mirrors: the bus is 12.0 x
## 2.94 there and drawn 12.6 x 3.02), else meta.dims (width, height, length); a stand-in its own mesh's box, else the
## kind's half. The height a.hh is the model's (meta.dims) for the solid box; a stand-in's comes from its kind.
static func fit(a: Dictionary, pk: Dictionary) -> void:
	a.pk = pk
	var half: Array = (a.k as Dictionary).get("half", [1.95, 0.87])
	a.model = str(pk.get("id", ""))
	a.hl = float(half[0])
	a.hw = float(half[1])
	a.erase("hh")
	if pk.is_empty():
		_size_of(a, _standin(a))
		return
	var m: Dictionary = pk.model
	var dims: Array = (m.get("meta", {}) as Dictionary).get("dims", [])
	if dims.size() >= 3:
		a.hw = float(dims[0]) * 0.5
		a.hl = float(dims[2]) * 0.5
		a.hh = float(dims[1])
	_size_of(a, m.get("traffic") as Mesh)


## a.hl and a.hw from a drawn mesh's box about the body's middle (the larger side, as the box the scans read is
## centred there); left as they are when there is no mesh.
static func _size_of(a: Dictionary, mesh: Mesh) -> void:
	if mesh == null:
		return
	var box := mesh.get_aabb()
	if box.size.x < 0.05 or box.size.z < 0.05:
		return
	a.hw = maxf(-box.position.x, box.end.x)
	a.hl = maxf(-box.position.z, box.end.z)


## The shelf key of a body (P2-1104): its model, so a body taken off the shelf is always the size its agent was
## given; a stand-in's kind (its size is the kind's half).
static func shelf_of(a: Dictionary) -> String:
	return str(a.model) if str(a.get("model", "")) != "" else "kind:" + str(a.kind)


## The body of agent `a`: the mesh of the model picked for it (pick(), made now when the agent has none: `seed` and
## `kit` as there); a.hl, a.hw and a.hh stay as the pick set them. `parked` draws a delivered body with its parked mesh.
static func mesh_for(a: Dictionary, seed: int, kit: String, parked: bool, used: Dictionary) -> Mesh:
	var k: Dictionary = a.k
	var body: Dictionary = k.get("body", {})
	var id := int(a.id)
	if not a.has("pk"):
		pick(a, seed, kit)
	var pk: Dictionary = a.pk
	a.erase("pk")
	if not pk.is_empty():
		used[pk.id] = int(used.get(pk.id, 0)) + 1
		# (P2-639) its contact shadow's box and hubs (dress() hangs it on the body)
		a.shadow = ContactShadow.fit(pk.model)
		if parked:
			return VehicleSet.mesh(pk, "parked")
		# (P2-540) the model's own mesh, shared by every body of the model, with the paint as surface overrides and the
		# headlamps' pool (P2-292) as a child: a painted copy of the mesh read its buffers back from the GPU (4 to 10 ms
		# a new paint, twice with the pool), which a zone filling at speed paid on every body
		var src: ArrayMesh = (pk.model as Dictionary).traffic
		var mats: Array[Material] = []
		for s in src.get_surface_count():
			mats.append(VehicleModels.glass_of(pk.model) if src.surface_get_name(s) == "veh_glass" else VehicleModels.material(pk.model, pk.paint, float(pk.wear), true))
		a.mats = mats
		a.pool = Pool.quad(float(a.hl), float(a.hw) < 0.5)
		# (P2-629) a delivered two-wheeler model has no rider of its own: one sits on it, a child of the body
		if bool(body.get("rider", false)):
			a.rider = rider_mesh(str(pk.id), id % 3, float(a.hl), float(a.get("hh", 1.1)))
			a.seat = seat_of(str(pk.id), float(a.hl), float(a.get("hh", 1.1)))
			a.lean = lean_of(str(pk.id))
		# (P2-546) near the camera the body without wheels and the model's own wheels, so the front ones steer
		var m: Dictionary = pk.model
		if (m.get("wheels", []) as Array).size() >= 2 and m.get("body") is ArrayMesh and m.body != src:
			var body_mats: Array[Material] = []
			for s in (m.body as ArrayMesh).get_surface_count():
				body_mats.append(VehicleModels.glass_of(m) if (m.body as ArrayMesh).surface_get_name(s) == "veh_glass" else VehicleModels.material(m, pk.paint, float(pk.wear), true))
			a.near = {"body": m.body, "mats": body_mats, "wheels": m.wheels, "wheel_mat": VehicleModels.material(m, pk.paint, float(pk.wear), true)}
		return src
	var shape := str(body.get("standin", body.get("set", "car")))
	var variant := id % 3
	# (P2-308) a stand-in's rider is a child of its own (as a delivered model's), so a crowd rider can take its seat
	if bool(body.get("rider", false)):
		var rk := "standin_rider|%s|%d" % [shape, variant]
		if not _meshes.has(rk):
			var rs := KitGeo.Sink.new()
			_rider(rs, shape, variant)
			_meshes[rk] = rs.to_mesh(Kit.materials())
		a.rider = _meshes[rk]
		a.seat = seat_of("standin_" + shape, 0.0, 0.0)
		a.lean = lean_of("standin_" + shape)
	return _standin(a)


## The stand-in mesh of agent `a`'s kind (built once per shape and variant, the agent id's).
static func _standin(a: Dictionary) -> Mesh:
	var body: Dictionary = (a.k as Dictionary).get("body", {})
	var shape := str(body.get("standin", body.get("set", "car")))
	var variant := int(a.id) % 3
	var key := "%s|%d" % [shape, variant]
	if _meshes.has(key):
		return _meshes[key]
	var sink := KitGeo.Sink.new()
	if not Standins.build(sink, shape, variant):
		match shape:
			"auto":
				Kit.auto_rickshaw(sink, true)
			"two_wheeler":
				Kit.scooter(sink, Kit.CAR_PAINT[(variant * 3) % Kit.CAR_PAINT.size()], true)
			_:
				Kit.car(sink, [Color("#eeeeec"), Color("#8a1f1f"), Color("#1f3d6b")][variant], "hatch", true)
	_meshes[key] = sink.to_mesh(Kit.materials())
	return _meshes[key]


## (P2-540) Dresses a new body node with what mesh_for left on `a`: the paint per surface and the headlamps' pool as
## a child instance (no shadow, drawn as far as the body).
static func dress(m: MeshInstance3D, a: Dictionary) -> void:
	m.visible = false
	m.visibility_range_end = 420.0
	var mats: Array = a.get("mats", [])
	for s in mats.size():
		m.set_surface_override_material(s, mats[s])
	if a.get("pool") is Mesh:
		var p := MeshInstance3D.new()
		p.name = "pool"
		p.mesh = a.pool
		p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		p.visibility_range_end = m.visibility_range_end
		m.add_child(p)
	if a.get("near") is Dictionary:
		_near(m, a.near)
	# (P2-639) the contact shadow under a delivered body: it sits on the road, day and night
	var cs := ContactShadow.body_shadow(a.get("shadow", []))
	if cs != null:
		m.add_child(cs)
	# (P2-629) who rides it: the rider of a delivered model as a child, a stand-in's in its own mesh
	if a.get("rider") is Mesh:
		var r := MeshInstance3D.new()
		r.name = "rider"
		r.mesh = a.rider
		r.visibility_range_end = m.visibility_range_end
		m.add_child(r)
	m.set_meta("rider", a.get("rider") is Mesh or bool(((a.k as Dictionary).get("body", {}) as Dictionary).get("rider", false)))
	# (P2-308) where a crowd rider sits (traffic_riders.gd): the cushion top and the hips along the body
	if a.get("seat") is Vector3:
		m.set_meta("seat", a.seat)
		m.set_meta("seat_lean", float(a.get("lean", 0.0)))
	a.erase("rider")
	a.erase("seat")
	a.erase("lean")
	a.erase("mats")
	a.erase("pool")
	a.erase("near")
	a.erase("shadow")


## (P2-546) The near look of a body: the merged mesh (wheels in it) only from NEAR_M on, and under NEAR_M the body
## without wheels with each wheel on its own pivot at its axle; the front pivots (ahead of the middle) steer. The
## pivots are kept on the node's meta "wheels" as [pivot, front, radius].
static func _near(m: MeshInstance3D, n: Dictionary) -> void:
	m.visibility_range_begin = NEAR_M
	var b := MeshInstance3D.new()
	b.name = "near"
	b.mesh = n.body
	b.visibility_range_end = NEAR_M
	var mats: Array = n.mats
	for s in mats.size():
		b.set_surface_override_material(s, mats[s])
	m.add_child(b)
	var front_z := INF
	for w: Dictionary in n.wheels:
		front_z = minf(front_z, (w.pos as Vector3).z)
	var pivots := []
	for w: Dictionary in n.wheels:
		var pv := Node3D.new()
		pv.position = w.pos
		var wm := MeshInstance3D.new()
		wm.mesh = w.mesh
		wm.visibility_range_end = NEAR_M
		wm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for s in (w.mesh as Mesh).get_surface_count():
			wm.set_surface_override_material(s, n.wheel_mat)
		pv.add_child(wm)
		b.add_child(pv)
		pivots.append([pv, (w.pos as Vector3).z < front_z + 0.3 and (w.pos as Vector3).z < -0.2, maxf(0.1, float(w.r))])
	m.set_meta("wheels", pivots)


## (P2-546) Turns a body's own wheels: the front ones by its steer (a.steer, radians, left), every one rolled by the
## metres it moved, near the camera only. Bodies with their wheels in one mesh (stand-ins) have none.
static func turn_wheels(a: Dictionary, moved: float) -> void:
	var node: Variant = a.node
	if not is_instance_valid(node) or not (node as Node).has_meta("wheels"):
		return
	a.roll = fmod(float(a.get("roll", 0.0)) + moved, 1000.0)
	# only the bodies near the camera (where the wheels are drawn on their own) turn them: the camera is read once a frame
	var f := Engine.get_process_frames()
	if f != _cam_frame:
		_cam_frame = f
		var cam := (node as Node).get_viewport().get_camera_3d() if (node as Node).is_inside_tree() else null
		_cam_at = cam.global_position if cam != null else Vector3(INF, INF, INF)
	if (a.p as Vector3).distance_squared_to(_cam_at) > NEAR_M * NEAR_M * 1.3:
		return
	var steer := float(a.get("steer", 0.0))
	for w: Array in (node as Node).get_meta("wheels"):
		var spin := Basis(Vector3.RIGHT, -float(a.roll) / float(w[2]))
		(w[0] as Node3D).basis = Basis(Vector3.UP, steer) * spin if bool(w[1]) else spin


## (P2-540) True for a kind whose first body costs a frame: a stand-in shape (its node's pipelines made as it enters
## the tree, 22 to 30 ms) or a procedural model (its mesh built, 10 to 15 ms). A delivered model's body takes about 1 ms.
static func costly(id: String) -> bool:
	var body: Dictionary = kind(id).get("body", {})
	return body.has("standin") or str(body.get("model", "")).begins_with("proc_")


## (P2-540) Puts the first body of a costly kind on the traffic's shelf (once a game per kind; the agent id it drew is
## given back, so the traffic's picks stay as they were). True when it made one.
static func warm(traffic: Node, id: String) -> bool:
	if _early.has(id) or not costly(id):
		return false
	_early[id] = true
	var next_id: int = traffic._next_id
	traffic.spare(id)
	traffic._next_id = next_id
	return true


## (P2-540) One costly kind warmed a call while no zone runs (traffic.gd _auto, once a second): done as the game
## starts, so no zone filling as a car comes in at speed pays for them.
static func early(traffic: Node) -> void:
	for id: String in kinds():
		if warm(traffic, id):
			return


## (P2-629) The rider of a delivered two-wheeler model (`model` its id, half length hl and height hh from the model's
## own size), shared per model and variant: upright on a scooter's seat with the feet on its floorboard, leaning a
## little on a motorcycle with the feet on its pegs. The model faces -Z with its middle at the origin on the ground.
static func rider_mesh(model: String, variant: int, hl: float, hh: float) -> Mesh:
	var key := "rider|%s|%d" % [model, variant]
	if _meshes.has(key):
		return _meshes[key]
	var s := KitGeo.Sink.new()
	var top: Color = [Color("#b9b4a6"), Color("#6f7f8c"), Color("#8c7a5e")][variant % 3]
	var o := {"top": top, "bottom": [Color("#3b3a36"), Color("#2c3340"), Color("#4a4640")][variant % 3], "skin": Color("#8d5a3b"), "head": Color("#1b1714")}
	var seat := clampf(hh * 0.7, 0.72, 0.86)
	if model.contains("auto_rickshaw"):
		auto_driver(s, variant, false)
		_meshes[key] = s.to_mesh(Kit.materials())
		return _meshes[key]
	if model.contains("erick"):
		# (P2-648) the e-rickshaw driver (vehicle_proc_erick.gd): on the front seat (cushion top 0.875 m, its middle
		# 0.55 m ahead of the body's), upright, hands on the grips, knees under the dash and feet on the floor
		o.merge({"hips": Vector3(0, 0.95, -0.52), "lean": 0.06, "hands": Vector3(0.27, 1.22, -0.97),
			"knee": Vector3(0.16, 0.95, -0.88), "foot": Vector3(0.15, 0.47, -0.88)})
		o.top = [Color("#c9c2ae"), Color("#5e6f7d"), Color("#7d5a48")][variant % 3]
	elif model.contains("scooter"):
		o.merge({"hips": Vector3(0, seat, hl * 0.18), "lean": 0.05, "hands": Vector3(0.3, seat + 0.24, -hl * 0.62),
			"knee": Vector3(0.17, seat + 0.02, -hl * 0.3), "foot": Vector3(0.14, 0.3, -hl * 0.28)})
	else:
		o.merge({"hips": Vector3(0, seat, hl * 0.12), "lean": 0.22, "hands": Vector3(0.34, seat + 0.2, -hl * 0.5),
			"knee": Vector3(0.18, seat - 0.08, -hl * 0.3), "foot": Vector3(0.16, 0.34, -hl * 0.05)})
	Kit.seated_rider(s, o)
	_meshes[key] = s.to_mesh(Kit.materials())
	return _meshes[key]


## (P2-308) The seat of a rider of model `model` (a delivered or procedural model id, or "standin_<shape>"; hl, hh the
## model's half length and height): Vector3(0, the cushion top, the hips along the body) in the body's frame (faces
## -Z, origin on the ground at its middle), from the kit riders' poses below (their hip joint about 7 cm over the
## cushion).
static func seat_of(model: String, hl: float, hh: float) -> Vector3:
	var seat := clampf(hh * 0.7, 0.72, 0.86)
	if model == "standin_auto":
		return Vector3(0, 0.83, -0.38)
	if model == "standin_cycle_rick":
		return Vector3(0, 0.91, 0.02)
	if model.begins_with("standin_"):
		return Vector3(0, 0.93, -0.02)
	if model.contains("auto_rickshaw"):
		return Vector3(0, 0.75, -0.2)
	if model.contains("erick"):
		return Vector3(0, 0.875, -0.52)
	if model.contains("scooter"):
		return Vector3(0, seat - 0.07, hl * 0.18)
	return Vector3(0, seat - 0.07, hl * 0.12)


## (P2-308) How far a rider of `model` leans forward from the hips (radians): a cycle rickshaw's puller over its bar,
## a motorcycle's rider to the grips; upright on a scooter, an auto and an e-rickshaw.
static func lean_of(model: String) -> float:
	if model == "standin_cycle_rick":
		return 0.3
	if model.begins_with("standin_") or model.contains("auto_rickshaw") or model.contains("erick") or model.contains("scooter"):
		return 0.0
	return 0.15


## (P2-775) The auto driver in the seat of an auto facing -Z, origin on the ground at its middle: the delivered model
## model_veh_auto_rickshaw (`standin` false: cushion top 0.75 m from z -0.40 to 0, roof underside 1.64 m, canopy side
## edge 1.44 m, handlebar grips at x +-0.3, y 1.06, z -0.86, floor 0.25 m; read from the GLB) or the stand-in kit's
## auto (Kit.auto_rickshaw, the player's driven_auto pose). He hunches to the bar (lean 0.3, spine 0.85), so the
## head clears the roof, hands on the grips, knees under the dash and feet on the floor. Clothes: the v1 auto_driver
## look (game/data/people/looks.json: grey shirt and trousers, decisions.md 2026-12-02 P2-708) until the uniforms
## (P2-718). Traffic autos and the parked autos of a stand (plot_dress.gd) both draw it.
static func auto_driver(s: KitGeo.Sink, variant: int, standin: bool) -> void:
	var o := {"top": DRIVER_TOP[variant % DRIVER_TOP.size()], "bottom": DRIVER_BOTTOM[variant % DRIVER_BOTTOM.size()],
		"skin": DRIVER_SKIN[variant % DRIVER_SKIN.size()], "head": Color("#1b1714")}
	if standin:
		o.merge({"hips": Vector3(0, 0.9, -0.38), "lean": 0.06, "hands": Vector3(0.27, 1.17, -0.86),
			"knee": Vector3(0.15, 0.98, -0.72), "foot": Vector3(0.13, 0.63, -0.86)})
	else:
		o.merge({"hips": Vector3(0, 0.83, -0.2), "lean": 0.3, "spine": 0.85, "hands": Vector3(0.29, 1.07, -0.85),
			"knee": Vector3(0.17, 0.86, -0.56), "foot": Vector3(0.15, 0.31, -0.63)})
	Kit.seated_rider(s, o)


## The rider of a stand-in body: the puller on a cycle rickshaw's saddle, the driver of an auto, or the driver on an
## e-rickshaw's front seat.
static func _rider(s: KitGeo.Sink, shape: String, variant: int) -> void:
	var top: Color = [Color("#b9b4a6"), Color("#6f7f8c"), Color("#8c7a5e")][variant % 3]
	if shape == "auto":
		auto_driver(s, variant, true)
	elif shape == "cycle_rick":
		Kit.seated_rider(s, {"hips": Vector3(0, 0.98, 0.02), "lean": 0.3, "hands": Vector3(0.24, 1.07, -0.6),
			"knee": Vector3(0.12, 0.78, -0.3), "foot": Vector3(0.12, 0.3, -0.2), "top": top,
			"bottom": Color("#4a4640"), "skin": Color("#7a4e33"), "head": Color("#1b1714")})
	else:
		Kit.seated_rider(s, {"hips": Vector3(0, 1.0, -0.02), "lean": 0.08, "hands": Vector3(0.25, 1.16, -0.72),
			"knee": Vector3(0.14, 1.0, -0.42), "foot": Vector3(0.12, 0.62, -0.6), "top": top,
			"bottom": Color("#3b3a36"), "skin": Color("#8d5a3b"), "head": Color("#1b1714")})
