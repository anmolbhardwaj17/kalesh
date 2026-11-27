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
const DATA := "res://data/traffic/kinds.json"
## The kinds ring mode draws for each access mode (the traffic hook's start with count and radius).
const RING_KIND := {"car": "car_any", "auto": "auto", "two_wheeler": "two_wheeler"}

static var _kinds := {}
static var _meshes := {}
static var _early := {}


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


## The body of agent `a` (its kind in a.k): the mesh, and a.hl, a.hw, a.hh (height, for its collider) and a.model
## set from a delivered model's own size. `seed` and the agent id make the pick (its own rng, so the traffic's draws do
## not change); `kit` is the area kit of the tile it starts on; `parked` draws a delivered body with its parked mesh.
static func mesh_for(a: Dictionary, seed: int, kit: String, parked: bool, used: Dictionary) -> Mesh:
	var k: Dictionary = a.k
	var body: Dictionary = k.get("body", {})
	var id := int(a.id)
	var r := RandomNumberGenerator.new()
	r.seed = hash([seed, id, "vehicle"])
	var pk := {}
	if body.has("model"):
		pk = VehicleSet.pick_model(str(body.model), r)
	elif body.has("set"):
		pk = VehicleSet.pick("traffic", str(body.set), kit, r, body.get("skip", []))
	if not pk.is_empty():
		used[pk.id] = int(used.get(pk.id, 0)) + 1
		a.model = pk.id
		# the body's own size (meta.dims: width, height, length)
		var dims: Array = ((pk.model as Dictionary).get("meta", {}) as Dictionary).get("dims", [])
		if dims.size() >= 3:
			a.hw = float(dims[0]) * 0.5
			a.hl = float(dims[2]) * 0.5
			a.hh = float(dims[1])
		if parked:
			return VehicleSet.mesh(pk, "parked")
		# (P2-540) the model's own mesh, shared by every body of the model, with the paint as surface overrides and the
		# headlamps' pool (P2-292) as a child: a painted copy of the mesh read its buffers back from the GPU (4 to 10 ms
		# a new paint, twice with the pool), which a zone filling at speed paid on every body
		var src: ArrayMesh = (pk.model as Dictionary).traffic
		var mats: Array[Material] = []
		for s in src.get_surface_count():
			mats.append(VehicleModels.glass() if src.surface_get_name(s) == "veh_glass" else VehicleModels.material(pk.model, pk.paint, float(pk.wear), true))
		a.mats = mats
		a.pool = Pool.quad(float(a.hl), float(a.hw) < 0.5)
		return src
	var shape := str(body.get("standin", body.get("set", "car")))
	var variant := id % 3
	var key := "%s|%d|%s" % [shape, variant, str(body.get("rider", false))]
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
	if bool(body.get("rider", false)):
		_rider(sink, shape, variant)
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
	a.erase("mats")
	a.erase("pool")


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


## The rider of a stand-in body: the puller on a cycle rickshaw's saddle, or the driver on an e-rickshaw's front seat.
static func _rider(s: KitGeo.Sink, shape: String, variant: int) -> void:
	var top: Color = [Color("#b9b4a6"), Color("#6f7f8c"), Color("#8c7a5e")][variant % 3]
	if shape == "cycle_rick":
		Kit.seated_rider(s, {"hips": Vector3(0, 0.98, 0.02), "lean": 0.3, "hands": Vector3(0.24, 1.07, -0.6),
			"knee": Vector3(0.12, 0.78, -0.3), "foot": Vector3(0.12, 0.3, -0.2), "top": top,
			"bottom": Color("#4a4640"), "skin": Color("#7a4e33"), "head": Color("#1b1714")})
	else:
		Kit.seated_rider(s, {"hips": Vector3(0, 1.0, -0.02), "lean": 0.08, "hands": Vector3(0.25, 1.16, -0.72),
			"knee": Vector3(0.14, 1.0, -0.42), "foot": Vector3(0.12, 0.62, -0.6), "top": top,
			"bottom": Color("#3b3a36"), "skin": Color("#8d5a3b"), "head": Color("#1b1714")})
