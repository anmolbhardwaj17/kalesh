## P2-054: the owner's vehicles as game-ready models (game/vehicles/vehicle_models.gd, vehicle_set.gd). Budgets per
## delivered model (player LOD0 at most 25k triangles, traffic 12k, parked LOD1 3k), the set data (invented names, only
## known models), picks that fall back when nothing is delivered, and a driven vehicle with a model keeps its tune's
## collider and wheel hardpoints (visual only).
extends RefCounted

const VehicleModels := preload("res://vehicles/vehicle_models.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")
const PackModels := preload("res://vehicles/platform/pack_models.gd")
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
	var gone := VehicleSet.replaced()
	for kind: String in (VehicleSet.data().parked as Dictionary):
		for kit: String in (VehicleSet.data().parked[kind] as Dictionary):
			for id: String in (VehicleSet.data().parked[kind][kit] as Dictionary):
				if not id.begins_with("_") and not gone.has(id) and not VehicleModels.model(id).is_empty():
					want[id] = true
	t.ok(ids.size() == want.size(), "warm loaded %d of the %d delivered parked models" % [ids.size(), want.size()])
	for id: String in ids:
		var t0 := Time.get_ticks_usec()
		var m := VehicleModels.model(id)
		t.ok(not m.is_empty() and Time.get_ticks_usec() - t0 < 5000, "%s is cached after warm" % id)


## P2-345: the platform Bichhoo is in the set by default. vehicle_models answers its id with the pack dictionary
## (pack_models.gd), the traffic level 0 inside 15,000 triangles (decisions 2026-11-26), two surfaces; its materials
## and glass are the platform ones (vehicle_p); it replaces the delivered model_veh_scorpio_n (never picked or
## warmed), is picked by the car mixes and the parked suv mix with its own paint weights, and is warmed.
func test_platform_bichhoo_in_the_set() -> void:
	const ID := "suv_bichhoo"
	t.ok(VehicleModels.is_platform(ID), "suv_bichhoo is a platform car (on by default)")
	t.ok(not VehicleModels.is_platform("model_veh_alto800"), "a delivered id is not a platform car")
	var m := VehicleModels.model(ID)
	t.ok(not m.is_empty(), "vehicle_models answers suv_bichhoo")
	if m.is_empty():
		return
	t.ok(bool(m.meta.platform), "the dictionary is the platform pack's")
	var tris := VehicleModels.triangles(m.traffic)
	t.ok(tris > 3000 and tris <= 15000, "traffic level 0 %d triangles (15,000 or fewer)" % tris)
	t.ok((m.traffic as ArrayMesh).get_surface_count() == 2, "body and glass only")
	var dims: Array = m.meta.dims
	t.ok(float(dims[2]) > 4.2 and float(dims[2]) < 4.8 and float(dims[0]) > 1.7 and float(dims[0]) < 2.3, "the body's own size %s (w, h, l)" % [dims])
	var mat := VehicleModels.material(m, Color("#1d1f22"), 0.25)
	t.ok(mat.shader.resource_path.ends_with("vehicle_p.gdshader"), "the body material is the platform paint (%s)" % mat.shader.resource_path)
	t.ok(VehicleModels.glass_of(m).shader.resource_path.ends_with("vehicle_p_glass.gdshader"), "the glass is the platform glass")
	t.ok(VehicleModels.glass_of({}).shader.resource_path.ends_with("vehicle_glass.gdshader"), "a delivered model keeps the shared glass")
	var pm := VehicleModels.painted(m, "traffic", Color("#5d6166"), 0.25)
	t.ok(pm.get_surface_count() == 2 and pm.surface_get_material(0) is ShaderMaterial, "a painted traffic mesh")
	var bands := VehicleModels.parked_bands(m)
	t.ok(bands.has("close") and bands.has("far") and (bands.far as ArrayMesh).get_surface_count() == 1, "parked bands close to far, far one surface")
	# (round 2) the staged arrays come back from the baked store the same: a second cold model reads them
	var PM: GDScript = load("res://vehicles/platform/pack_models.gd")
	PM.clear()
	var m2: Dictionary = PM.model(ID)
	t.ok(str(m2.meta.levelTris) == str(m.meta.levelTris) and str(m2.meta.vertexBuffers) == str(m.meta.vertexBuffers) and VehicleModels.triangles(m2.traffic) == tris and (m2.wheels as Array).size() == (m.wheels as Array).size(), "the Bichhoo from the baked store matches its build (%s)" % [m2.meta.levelTris])
	t.ok(VehicleSet.display_name(ID) == "Mahabali Bichhoo", "named %s" % VehicleSet.display_name(ID))
	var gone := VehicleSet.replaced()
	t.ok(gone.get("model_veh_scorpio_n", "") == ID, "it replaces the delivered model_veh_scorpio_n")
	t.ok(ID in VehicleSet.warm("parked") and not ("model_veh_scorpio_n" in VehicleSet.warm("parked")), "warm loads the Bichhoo, not the replaced model")
	var r := RandomNumberGenerator.new()
	var seen := {}
	var paints := {}
	for i in 400:
		r.seed = i
		var pk := VehicleSet.pick("traffic", "car", "", r)
		seen[pk.id] = true
		if pk.id == ID:
			paints[(pk.paint as Color).to_html(false)] = int(paints.get((pk.paint as Color).to_html(false), 0)) + 1
		var pp := VehicleSet.parked_pick("suv", i)
		seen["parked:" + str(pp.id)] = true
	t.ok(seen.has(ID) and seen.has("parked:" + ID), "the car mix and the parked suv mix pick it")
	t.ok(not seen.has("model_veh_scorpio_n") and not seen.has("parked:model_veh_scorpio_n"), "the replaced model is never picked")
	var light := int(paints.get("eeeeec", 0)) + int(paints.get("e9e8e2", 0))
	var n := 0
	for k: String in paints:
		n += int(paints[k])
	print("  bichhoo: traffic level 0 %d triangles, %d of 400 car picks, near whites %d of %d" % [tris, n, light, n])
	t.ok(n > 10 and float(light) / n < 0.35, "near whites %d of %d Bichhoos (its paint weights)" % [light, n])


## P2-454: the six imported family cars are in the set by default, each a platform pack (inside 15,000 triangles at
## traffic level 0) that replaces the delivered model it stands for (the Tribe is new); 100 spawns of each give 5 or
## more paints (random per car from the car list); the Ambassador, the ambulance and the Honda City are in no traffic
## or parked mix and never picked.
func test_imported_cars_in_the_set() -> void:
	const CARS := {"hatch_aalu": "model_veh_alto800", "hatch_balloono": "model_veh_baleno", "sedan_desire": "model_veh_dzire",
		"mpv_yatriga": "model_veh_ertiga", "van_ekko": "model_veh_eeco", "mpv_tribe": ""}
	const OUT := ["model_veh_ambassador", "model_veh_ambulance", "model_veh_honda_city"]
	var gone := VehicleSet.replaced()
	var warmed := VehicleSet.warm("parked")
	var r := RandomNumberGenerator.new()
	for id: String in CARS:
		t.ok(VehicleModels.is_platform(id), "%s is a platform car (on by default)" % id)
		var m := VehicleModels.model(id)
		t.ok(not m.is_empty() and bool((m.get("meta", {}) as Dictionary).get("platform", false)), "vehicle_models answers %s with its pack" % id)
		if m.is_empty():
			continue
		var tris := VehicleModels.triangles(m.traffic)
		t.ok(tris > 3000 and tris <= 15000, "%s traffic level 0 %d triangles (15,000 or fewer)" % [id, tris])
		var rep := str(CARS[id])
		if rep != "":
			t.ok(gone.get(rep, "") == id, "%s replaces %s" % [id, rep])
		t.ok(id in warmed and not (rep in warmed), "warm loads %s, not the replaced model" % id)
		var paints := {}
		for i in 100:
			r.seed = hash([id, i])
			var pk := VehicleSet.pick_model(id, r)
			paints[(pk.paint as Color).to_html(false)] = true
		print("  %s: %d paints in 100 spawns, %d triangles, named %s" % [id, paints.size(), tris, VehicleSet.display_name(id)])
		t.ok(paints.size() >= 5, "%s: %d paints in 100 spawns (5 or more)" % [id, paints.size()])
	# no Ambassador, ambulance or Honda City in any mix, and none picked
	var named := 0
	for table: String in ["traffic", "parked"]:
		for mode: String in (VehicleSet.data()[table] as Dictionary):
			for kit: String in (VehicleSet.data()[table][mode] as Dictionary):
				for id: String in (VehicleSet.data()[table][mode][kit] as Dictionary):
					if id in OUT:
						named += 1
	t.ok(named == 0 and not (VehicleSet.data().models as Dictionary).has("model_veh_ambassador") and not (VehicleSet.data().models as Dictionary).has("model_veh_ambulance"), "%d Ambassador, ambulance or Honda City entries in the traffic and parked sets" % named)
	var seen := {}
	var picked_out := 0
	for i in 400:
		r.seed = i
		for kit: String in ["", "colonnade", "lutyens", "bazaar", "gali"]:
			var pk := VehicleSet.pick("traffic", "car", kit, r)
			seen[str(pk.get("id", ""))] = true
			if str(pk.get("id", "")) in OUT:
				picked_out += 1
		for kind: String in ["hatch", "sedan", "suv", "taxi", "van"]:
			for kit: String in ["", "lutyens"]:
				var pp := VehicleSet.parked_pick(kind, i * 7 + kind.length(), kit)
				seen["parked:" + str(pp.get("id", ""))] = true
				if str(pp.get("id", "")) in OUT:
					picked_out += 1
	print("  imported cars: %d Ambassador, ambulance or Honda City picks in 2,000 traffic and 4,000 parked picks" % picked_out)
	t.ok(picked_out == 0, "%d Ambassador, ambulance or Honda City picks" % picked_out)
	for id: String in CARS:
		t.ok(seen.has(id) and seen.has("parked:" + id), "the car mixes and the parked mixes pick %s" % id)
		var rep := str(CARS[id])
		if rep != "":
			t.ok(not seen.has(rep) and not seen.has("parked:" + rep), "the replaced %s is never picked" % rep)


## (P2-769) Every vehicle the traffic drives lights its head and tail lamps at night: its traffic mesh has head lamp
## (class 5) and tail lamp (class 6) vertices, and a pack car whose lamps glow only on their light pieces (lamp_mask)
## has a low beam (role 1) among the head lamp's and a tail and brake (role 3) among the tail lamp's (vehicle_p).
## The delivered files whose every vertex is one class (no lamp pieces to light): a Blender re-export with the lamps as
## their own materials, not code geometry (owner 2026-12-02, harness/design/BLENDER_TASKS.md).
const NO_LAMP_FILES := ["model_veh_auto_rickshaw", "model_veh_ola_scooter", "model_veh_royal_enfield_b"]


func test_every_traffic_model_has_head_and_tail_lamps() -> void:
	var ids := {}
	for mode: String in (VehicleSet.data().traffic as Dictionary):
		for kit: String in (VehicleSet.data().traffic[mode] as Dictionary):
			for id: String in (VehicleSet.data().traffic[mode][kit] as Dictionary):
				ids[id] = true
	ids["proc_veh_erickshaw"] = true
	var gone := VehicleSet.replaced()
	var n := 0
	for id: String in ids:
		if gone.has(id):
			continue
		var m := VehicleModels.model(id)
		if m.is_empty():
			continue
		n += 1
		var mask := bool((m.get("meta", {}) as Dictionary).get("lampMask", false))
		var mesh: ArrayMesh = m.traffic
		var head := 0
		var tail := 0
		for s in mesh.get_surface_count():
			var arr := mesh.surface_get_arrays(s)
			var uv2: PackedVector2Array = arr[Mesh.ARRAY_TEX_UV2] if arr[Mesh.ARRAY_TEX_UV2] != null else PackedVector2Array()
			var cu: Variant = arr[Mesh.ARRAY_CUSTOM0]
			var roles: PackedByteArray = cu if cu is PackedByteArray else PackedByteArray()
			for v in uv2.size():
				var c := int(round(fposmod(uv2[v].x, 16.0)))
				var role := int(roles[v * 4 + 3]) if roles.size() >= (v + 1) * 4 else 0
				# (vehicle_p: under the lamp mask a class 5 piece of role 3 glows as a tail lamp too)
				# (and a class 7 piece of role 1 lights as a head lamp)
				if (c == 5 and (not mask or role == 1)) or (c == 7 and mask and role == 1):
					head += 1
				elif (c == 6 and (not mask or role == 3)) or (c == 5 and mask and role == 3):
					tail += 1
		print("  %s: %d head lamp and %d tail lamp vertices%s" % [id, head, tail, " (lamp mask)" if mask else ""])
		if id in NO_LAMP_FILES:
			t.ok(head == 0 and tail == 0, "%s: still no lamp pieces in its file (re-export with lamp materials, BLENDER_TASKS.md; take it off NO_LAMP_FILES then)" % id)
			continue
		t.ok(head > 0 and tail > 0, "%s lights head lamps (%d vertices) and tail lamps (%d) at night" % [id, head, tail])
		if mask:
			# a file whose head lamp pieces are all too dark for the lamp mask gets the floor (pack_models head_floor)
			var fl := PackModels.head_floor(m)
			print("    %s head_floor %.2f" % [id, fl])
			if id == "sedan_desire":
				t.ok(fl > 0.0, "sedan_desire's flat grey head lamps get a head floor (%.2f)" % fl)
			if id == "hatch_aalu":
				t.ok(fl == 0.0, "hatch_aalu's role 1 projector pieces (amber class) light without the floor (%.2f)" % fl)
			if id == "hatch_balloono":
				t.ok(fl == 0.0, "hatch_balloono's lit projector pieces keep the mask alone (%.2f)" % fl)
	t.ok(n >= 8, "%d traffic models checked" % n)
