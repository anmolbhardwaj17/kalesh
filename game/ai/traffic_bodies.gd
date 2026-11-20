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
const Pool := preload("res://vehicles/headlight_pool.gd")
const DATA := "res://data/traffic/kinds.json"
## The kinds ring mode draws for each access mode (the traffic hook's start with count and radius).
const RING_KIND := {"car": "car_any", "auto": "auto", "two_wheeler": "two_wheeler"}

static var _kinds := {}
static var _meshes := {}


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
		# a moving vehicle throws its headlamps' pool on the road at night (P2-292)
		return Pool.with_pool(VehicleSet.mesh(pk, "traffic"), float(a.hl), float(a.hw) < 0.5)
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
