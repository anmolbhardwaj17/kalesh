## P2-054: the owner's vehicles as game-ready models (game/vehicles/vehicle_models.gd, vehicle_set.gd). Budgets per
## delivered model (player LOD0 at most 25k triangles, traffic 12k, parked LOD1 3k), the set data (invented names, only
## known models), picks that fall back when nothing is delivered, and a driven vehicle with a model keeps its tune's
## collider and wheel hardpoints (visual only).
extends RefCounted

const VehicleModels := preload("res://vehicles/vehicle_models.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")
const Tune := preload("res://vehicles/vehicle_tune.gd")

const TUNES := ["auto", "scooter", "car", "patrol_car"]

var t
var tree: SceneTree


func _player_models() -> Array:
	var out := []
	for id in TUNES:
		var tu := load("res://data/vehicles/%s.tres" % id) as Tune
		if tu.model != "":
			out.append(tu.model)
	return out


func test_every_delivered_model_is_inside_its_triangle_budget() -> void:
	var players := _player_models()
	var n := 0
	for id: String in (VehicleSet.data().models as Dictionary):
		var file := VehicleModels.find(id)
		if file == "":
			continue
		n += 1
		var m := VehicleModels.load_file(file, true)
		t.ok(not m.is_empty(), "%s loads" % id)
		if m.is_empty():
			continue
		var lod0 := VehicleModels.triangles(m.levels.lod0)
		var lod1 := VehicleModels.triangles(m.levels.lod1)
		var cap := 25000 if id in players else 12000
		t.ok(lod0 <= cap, "%s LOD0 %d triangles <= %d" % [id, lod0, cap])
		t.ok(lod1 <= 3000, "%s parked LOD1 %d triangles <= 3000" % [id, lod1])
		t.ok(VehicleModels.triangles(m.levels.far) <= 300, "%s far proxy %d triangles" % [id, VehicleModels.triangles(m.levels.far)])
		t.ok(VehicleModels.triangles(m.parked) == lod1, "the parked mesh draws LOD1 at its base")
		t.ok((m.traffic as ArrayMesh).get_surface_count() <= 2, "%s draws with at most two materials" % id)
	print("  vehicle models delivered: %d" % n)


func test_set_names_are_invented_and_picks_fall_back() -> void:
	var d := VehicleSet.data()
	for id: String in (d.models as Dictionary):
		var name := VehicleSet.display_name(id)
		t.ok(name.length() > 3, "%s has a display name (%s)" % [id, name])
		for real in ["Maruti", "Suzuki", "Toyota", "Honda", "Mahindra", "Tata", "Bajaj", "Enfield", "Ola ", "Leyland", "Ford", "Hindustan"]:
			t.ok(not name.contains(real), "%s: no real brand in '%s'" % [id, name])
	var r := RandomNumberGenerator.new()
	r.seed = 3
	t.ok(VehicleSet.pick("traffic", "hovercraft", "", r).is_empty(), "an unknown mode picks nothing (the stand-in stays)")
	var pk := VehicleSet.pick("traffic", "car", "lutyens", r)
	if not pk.is_empty():
		t.ok(pk.id in (d.traffic.car.lutyens as Dictionary), "a Lutyens car comes from the Lutyens mix (%s)" % pk.id)
		t.ok(VehicleSet.mesh(pk) is ArrayMesh, "the pick has a painted mesh")


func test_a_model_body_keeps_the_tune_collider_and_hardpoints() -> void:
	for id in TUNES:
		var tu := load("res://data/vehicles/%s.tres" % id) as Tune
		var v := Vehicle.new()
		v.tune_path = "res://data/vehicles/%s.tres" % id
		v.is_player = false
		tree.root.add_child(v)
		var box := (v.get_node("Box") as CollisionShape3D)
		t.ok((box.shape as BoxShape3D).size.is_equal_approx(tu.box_half * 2.0), "%s collider is the tune's box" % id)
		t.near(box.position.y, tu.box_y, 1e-5, "%s collider height" % id)
		t.ok(v.wheel_count() == tu.wheels.size(), "%s keeps %d wheels" % [id, tu.wheels.size()])
		var lean := v.get_node("Lean")
		t.ok(lean.get_node_or_null("Body") != null, "%s draws a body" % id)
		if tu.model != "" and VehicleModels.find(tu.model) != "":
			t.ok(v.model_id == tu.model, "%s draws the delivered model %s" % [id, tu.model])
		v.free()


## P2-096: the procedural bus, truck and loader answer the model dictionary, inside the traffic budget, two materials,
## a reduced mesh LOD, invented names, picked by the car traffic mix.
func test_procedural_heavy_vehicles() -> void:
	const VehicleProc := preload("res://vehicles/vehicle_proc.gd")
	for id: String in VehicleProc.IDS:
		var m := VehicleProc.model(id)
		t.ok(not m.is_empty(), "%s builds" % id)
		if m.is_empty():
			continue
		var mesh: ArrayMesh = m.traffic
		var tris := VehicleModels.triangles(mesh)
		t.ok(tris > 300 and tris <= 12000, "%s %d triangles (traffic budget 12k)" % [id, tris])
		t.ok(mesh.get_surface_count() <= 2 and mesh.surface_get_name(0) == "veh_body", "%s draws body and glass only" % id)
		var dims: Array = m.meta.dims
		t.ok(float(dims[2]) > float(dims[0]), "%s is longer than wide (faces -Z)" % id)
		t.ok(VehicleSet.display_name(id).length() > 3, "%s has an invented name" % id)
		t.ok((m.far1 as ArrayMesh).get_surface_count() == 1, "%s far mesh is one surface" % id)


## P2-096: traffic footprints: the overlap test the spacing and the overlap count use.
func test_traffic_footprint_overlap() -> void:
	const Traffic := preload("res://ai/traffic.gd")
	var f := Vector3(0, 0, -1)
	var l := Vector3(-1, 0, 0)
	var a := {"p": Vector3.ZERO, "f": f, "l": l, "hl": 2.0, "hw": 0.9}
	var behind := {"p": Vector3(0, 0, 4.5), "f": f, "l": l, "hl": 2.0, "hw": 0.9}
	var touching := {"p": Vector3(0, 0, 3.5), "f": f, "l": l, "hl": 2.0, "hw": 0.9}
	var beside := {"p": Vector3(2.0, 0, 0), "f": f, "l": l, "hl": 2.0, "hw": 0.9}
	var crossing := {"p": Vector3(1.5, 0, 0), "f": Vector3(1, 0, 0), "l": Vector3(0, 0, -1), "hl": 2.0, "hw": 0.9}
	t.ok(Traffic._box_overlap(a, behind, 0.0) == 0.0, "a car 0.5 m behind does not overlap")
	t.near(Traffic._box_overlap(a, touching, 0.0), 0.5, 1e-4, "a car 3.5 m behind overlaps by 0.5 m")
	t.ok(Traffic._box_overlap(a, beside, 0.0) == 0.0, "a car in the next lane does not overlap")
	t.ok(Traffic._box_overlap(a, crossing, 0.0) > 0.0, "a car across the nose overlaps")


## P2-216: the parked models load on the main thread before a tile worker can ask (a load on a worker hung the boot).
## warm() loads every delivered id of the parked table, and a pick afterwards is a cache hit (no load on the caller).
func test_warm_loads_every_parked_model_on_this_thread() -> void:
	var ids := VehicleSet.warm("parked")
	var want := {}
	for kind: String in (VehicleSet.data().parked as Dictionary):
		for kit: String in (VehicleSet.data().parked[kind] as Dictionary):
			for id: String in (VehicleSet.data().parked[kind][kit] as Dictionary):
				if not id.begins_with("_") and not VehicleModels.model(id).is_empty():
					want[id] = true
	t.ok(ids.size() == want.size(), "warm loaded %d of the %d delivered parked models" % [ids.size(), want.size()])
	for id: String in ids:
		var t0 := Time.get_ticks_usec()
		var m := VehicleModels.model(id)
		t.ok(not m.is_empty() and Time.get_ticks_usec() - t0 < 5000, "%s is cached after warm" % id)
