## The plot edge pass (P2-038, game/world/systems/plot_dress.gd and game/world/plots/): the parked vehicle parts are
## real meshes standing on the ground, a tile record turns into walls, vehicles, props and car park paint with the
## right materials, the vehicles keep their footprint (no part sticks out past its size), walls stand on the ground
## points they were given, and the ground cover materials read their image.
extends RefCounted

const Check := preload("res://tests/check.gd")
const PlotDress := preload("res://world/systems/plot_dress.gd")
const PlotKit := preload("res://world/plots/plot_kit.gd")
const Geo := preload("res://scenes/standin/geo.gd")

## Vehicle footprints of tools/plots/plan.ts SIZES (length, width): a part may not reach past them by more than 10 cm.
const SIZES := {"hatch": [4.4, 1.8], "sedan": [4.8, 1.8], "suv": [4.8, 1.85], "taxi": [4.8, 1.8], "van": [3.95, 1.55],
	"auto": [2.9, 1.4], "erick": [2.85, 1.15], "scooter": [1.9, 0.75], "moto": [2.1, 0.85], "scrap": [4.4, 1.8],
	"cycle_rick": [2.4, 1.1], "police_van": [4.5, 1.8]}

var t
var tree: SceneTree


func _sys() -> RefCounted:
	return PlotDress.new(Node3D.new(), "res://nowhere/", {"tiles": {}})


func test_vehicle_parts_are_meshes_on_the_ground() -> void:
	var sys := _sys()
	for kind: String in PlotKit.VEHICLES:
		var list: Array = sys.protos[kind]
		t.ok(list.size() == int(PlotKit.VEHICLES[kind]), "%s has its %d paint variants" % [kind, int(PlotKit.VEHICLES[kind])])
		var proto: Dictionary = list[0]
		var lo := INF
		var hi := -INF
		var box := AABB()
		var first := true
		var tris := 0
		for k: String in proto:
			var v: PackedVector3Array = proto[k][0]
			t.ok(v.size() % 3 == 0 and v.size() == (proto[k][1] as PackedVector3Array).size() and v.size() == (proto[k][2] as PackedColorArray).size(), "%s %s: whole triangles with a normal and a colour each" % [kind, k])
			tris += v.size() / 3
			for p in v:
				lo = minf(lo, p.y)
				hi = maxf(hi, p.y)
				if first:
					box = AABB(p, Vector3.ZERO)
					first = false
				else:
					box = box.expand(p)
		t.ok(tris > 60, "%s is a real shape (%d triangles)" % [kind, tris])
		t.less(tris, 2600.0, "%s stays light for a parked car (%d triangles)" % [kind, tris])
		t.near(lo, 0.0, 0.06, "%s stands on the ground (lowest point %.3f)" % [kind, lo])
		var size: Array = SIZES[kind]
		t.less(box.size.z, float(size[0]) + 0.1, "%s is no longer than its footprint (%.2f m)" % [kind, box.size.z])
		t.less(box.size.x, float(size[1]) + 0.1, "%s is no wider than its footprint (%.2f m)" % [kind, box.size.x])


func test_a_tile_record_builds_walls_vehicles_props_and_paint() -> void:
	var dir := Check.tmp_dir("plots_test")
	DirAccess.make_dir_recursive_absolute(dir + "plots")
	var rec := {
		"p": [["sedan", 10.0, 0.0, 20.0, 0.0, 0.3], ["scooter", 14.0, 0.0, 20.0, 1.5, 0.6], ["gate", 30.0, 0.0, 5.0, 0.0, 0.5],
			["barricade", 40.0, 0.0, 40.0, 0.0, 0.2], ["fuel_canopy", 60.0, 0.0, 60.0, 0.4, 0.1]],
		"w": [["compound", [0.0, 0.0, 5.0, 27.4, 0.0, 5.0]], ["railing", [0.0, 0.0, 9.0, 20.0, 0.0, 9.0]], ["hedge", [0.0, 0.0, 12.0, 8.0, 0.0, 12.0]],
			["site_mesh", [0.0, 0.0, 70.0, 10.0, 0.0, 70.0, 10.0, 0.0, 80.0]], ["chain", [0.0, 0.0, 90.0, 9.0, 0.0, 90.0]],
			["strip", [100.0, 0.0, 0.0, 120.0, 0.0, 0.0]], ["band_kerb", [100.0, 0.0, 20.0, 115.0, 0.0, 20.0]],
			["fort_fence", [130.0, 0.0, 0.0, 145.0, 0.0, 0.0]], ["temple_railing", [130.0, 0.0, 10.0, 145.0, 0.0, 10.0]]],
		"l": [[8.75, 0.0, 17.6, 8.75, 0.0, 22.4, 0]],
	}
	var f := FileAccess.open(dir + "plots/0_0.json", FileAccess.WRITE)
	f.store_string(JSON.stringify(rec))
	f.close()
	var root := Node3D.new()
	var sys = PlotDress.new(root, dir, {"tiles": {"0_0": 13}})
	# the stand-in parts here (the delivered model path has its own test below)
	sys.models_on = false
	var tile := {"key": Vector2i(0, 0), "origin": Vector3(0, 100, 0)}
	var part: Dictionary = sys.prepare(tile)
	var levels := {}
	for m: Dictionary in part.meshes:
		levels[m.level] = m
	t.ok(levels.has("static") and levels.has("small") and levels.has("vehicles") and levels.has("paint"), "walls and big props, small props, vehicles and paint each get a mesh (%s)" % [levels.keys()])
	t.ok(int(part.vehicles) == 2 and int(part.walls) == 9, "two vehicles and nine wall runs (%d, %d)" % [part.vehicles, part.walls])
	var mats := {}
	var st: ArrayMesh = levels.static.mesh
	for i in st.get_surface_count():
		mats[st.surface_get_material(i)] = true
	t.ok(mats.has(sys.materials["fence_bars"]) and mats.has(sys.materials["fence_net"]) and mats.has(sys.materials["matte"]), "the walls carry the masonry, the grille and the shade net materials")
	# the raised strip: its paved top 15 cm up, facing up, on the ground side (left of its line: +z here)
	var slab := -1
	for i in st.get_surface_count():
		if st.surface_get_material(i) == sys.materials["slab_top"]:
			slab = i
	t.ok(slab >= 0, "the strip's top is paved with the footway material")
	if slab >= 0:
		var sa := st.surface_get_arrays(slab)
		var sv: PackedVector3Array = sa[Mesh.ARRAY_VERTEX]
		var si: PackedInt32Array = sa[Mesh.ARRAY_INDEX]
		var up_ok := true
		for k in range(0, si.size(), 3):
			if (sv[si[k + 1]] - sv[si[k]]).cross(sv[si[k + 2]] - sv[si[k]]).y >= 0.0:
				up_ok = false
		t.ok(up_ok, "every slab and ramp triangle faces up (Godot's clockwise front face seen from above)")
		var top := -INF
		var zmax := -INF
		for v in sv:
			top = maxf(top, v.y)
			zmax = maxf(zmax, v.z)
		t.near(top, 0.15, 0.001, "the strip stands 15 cm up")
		t.near(zmax, 2.6, 0.05, "the strip is 2.6 m wide on the ground side")
	var vm: ArrayMesh = levels.vehicles.mesh
	var vb := vm.get_aabb()
	t.ok(vb.position.y > -0.05 and vb.position.y < 0.05, "the vehicles stand on their ground points (lowest %.3f)" % vb.position.y)
	t.ok(vb.position.x > 7.5 and vb.end.x < 15.5, "the vehicles stand where the record puts them (x %.2f to %.2f)" % [vb.position.x, vb.end.x])
	t.ok(levels.paint.mesh.get_aabb().position.y > 0.0, "the paint lies just over the ground")
	var pa: Array = (levels.paint.mesh as ArrayMesh).surface_get_arrays(0)
	var pv: PackedVector3Array = pa[Mesh.ARRAY_VERTEX]
	var pi: PackedInt32Array = pa[Mesh.ARRAY_INDEX]
	# Godot's front faces are clockwise seen from the front: (b - a) x (c - a) points away from the viewer
	var face := (pv[pi[1]] - pv[pi[0]]).cross(pv[pi[2]] - pv[pi[0]])
	t.ok(face.y < 0.0 and (pa[Mesh.ARRAY_NORMAL] as PackedVector3Array)[0].y > 0.99, "the paint faces up (seen from above, not culled)")
	t.ok(float(levels.paint.range) < float(levels.static.range), "the paint fades in nearer than the walls")
	var steps := 1
	while not sys.attach(tile, part):
		steps += 1
	t.ok(steps == part.meshes.size(), "one node a step (%d steps for %d meshes)" % [steps, part.meshes.size()])
	t.ok(root.get_child_count() == part.meshes.size(), "one node per mesh")
	# a vehicle and its shadow come and go together: the vehicles cast their own shadow from the node that draws them
	# (no shadow-only node but the walls' casters) and switch whole at their range (no dithered fade)
	for n: Node in root.get_children():
		var gi := n as GeometryInstance3D
		if String(n.name).begins_with("Plots_casters_"):
			continue
		t.ok(gi.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY, "%s draws what it shadows" % n.name)
		if String(n.name).begins_with("Plots_vehicles_"):
			t.ok(gi.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_ON and gi.visibility_range_fade_mode == GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED, "the vehicles cast their shadow and switch whole")
	# (P2-1190) the walls and props cast through one shadow-only mesh to the walls' range: the opaque surfaces merged,
	# the grille and the shade net apart with their own cut materials; the drawn walls cast none
	var sn := root.get_node_or_null("Plots_static_0_0") as GeometryInstance3D
	var cn := root.get_node_or_null("Plots_casters_0_0") as MeshInstance3D
	t.ok(sn != null and sn.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, "the drawn walls cast no shadow")
	t.ok(cn != null and cn.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY and is_equal_approx(cn.visibility_range_end, sn.visibility_range_end), "the walls' casters are shadow only, to the walls' range")
	var cm: ArrayMesh = cn.mesh if cn != null else null
	var cut := {}
	for i in (cm.get_surface_count() if cm != null else 0):
		cut[cm.surface_get_material(i)] = true
	t.ok(cm != null and cm.surface_get_material(0) == null and cut.has(sys.materials["fence_bars"]) and cut.has(sys.materials["fence_net"]) and cm.get_surface_count() < st.get_surface_count(), "one merged opaque surface plus the cut fence surfaces (%d against %d drawn)" % [cm.get_surface_count() if cm != null else -1, st.get_surface_count()])
	t.ok(sys.info().vehicles == 2 and sys.info().tiles == 1, "info counts the live tile and its vehicles")
	sys.dispose(tile, part)
	t.ok(sys.info().tiles == 0 and sys.info().vehicles == 0, "dispose takes them back")
	root.free()


func test_ground_cover_materials_read_the_image() -> void:
	var dir := Check.tmp_dir("plots_cover")
	var w := 4
	var h := 3
	var bytes := PackedByteArray()
	bytes.resize(w * h * 4)
	var f := FileAccess.open(dir + "plots_cover.bin", FileAccess.WRITE)
	f.store_buffer(bytes)
	f.close()
	var data := {"cover": {"file": "plots_cover.bin", "x0": -10.0, "z0": -20.0, "res": 2.0, "w": w, "h": h, "wear": {"3": 0.9}}}
	var mats := PlotDress.ground_materials(dir, data)
	t.ok(mats.has("ground") and mats.has("forecourt") and mats.has("walkway") and mats.has("pad"), "the four open ground materials")
	var g: ShaderMaterial = mats.ground
	t.ok(g.get_shader_parameter("cover_rect") == Vector4(-10, -20, 8, 6), "the image's frame in metres")
	t.near((g.get_shader_parameter("wear_by_code") as PackedFloat32Array)[3], 0.9, 1e-6, "the old city's wear")
	t.ok(int((mats.walkway as ShaderMaterial).get_shader_parameter("surface")) == 2, "a footway is always paved")
	t.ok(mats.has("chowk") and int((mats.chowk as ShaderMaterial).get_shader_parameter("surface")) == 3, "a street paved from wall to wall draws its own stone (P2-159)")
	data.cover.w = 5
	t.ok(PlotDress.ground_materials(dir, data).is_empty(), "an image of the wrong size keeps the stand-in ground")


func test_back_face_ring() -> void:
	const Buildings := preload("res://world/systems/buildings.gd")
	var ring := [{"x": -341.2, "z": -1739.0, "r0": 196.0, "r1": 260.0}]
	t.ok(Buildings.on_back_face(-341.2 + 228.0, -1739.0, ring), "a Middle Circle face is a back face")
	t.ok(not Buildings.on_back_face(-341.2 + 150.0, -1739.0, ring), "an Inner Circle face keeps its colonnade")
	t.ok(not Buildings.on_back_face(-341.2, -1739.0 - 320.0, ring), "an Outer Circle face keeps its colonnade")
	t.ok(not Buildings.on_back_face(0.0, 0.0, []), "no rings: no back faces")
	t.ok(Buildings.BACK_PARTS.size() == 3 and not "gf_colonnade" in Buildings.BACK_PARTS, "a back face takes plain walls, doors and back shops")


## P2-096: a parked kind with a delivered model becomes a MultiMesh row of that model (four distance bands, all far
## until the first tick), a kind without one keeps the stand-in parts; dispose takes the nodes back.
func test_parked_kinds_draw_delivered_models_as_banded_multimeshes() -> void:
	const VehicleSet := preload("res://vehicles/vehicle_set.gd")
	var r := RandomNumberGenerator.new()
	if VehicleSet.pick("parked", "sedan", "", r).is_empty():
		print("  no delivered sedan model: skipped")
		return
	var dir := Check.tmp_dir("plots_test2")
	DirAccess.make_dir_recursive_absolute(dir + "plots")
	var rec := {"p": [["sedan", 10.0, 0.0, 20.0, 0.0, 0.3], ["sedan", 16.0, 0.0, 20.0, 0.0, 0.7], ["cycle_rick", 22.0, 0.0, 20.0, 0.0, 0.5]], "w": [], "l": []}
	var f := FileAccess.open(dir + "plots/0_0.json", FileAccess.WRITE)
	f.store_string(JSON.stringify(rec))
	f.close()
	var root := Node3D.new()
	var sys = PlotDress.new(root, dir, {"tiles": {"0_0": 3}})
	var tile := {"key": Vector2i(0, 0), "origin": Vector3(0, 100, 0)}
	var part: Dictionary = sys.prepare(tile)
	t.ok(int(part.vehicles) == 3 and int(part.models) == 2, "two sedans from models, the cycle rickshaw a stand-in (P2-653: the e-rickshaw is a model now) (%d, %d)" % [part.vehicles, part.models])
	var rows := 0
	for id: String in part.groups:
		rows += (part.groups[id].pos as PackedVector3Array).size()
		t.ok((part.groups[id].rows as PackedFloat32Array).size() == (part.groups[id].pos as PackedVector3Array).size() * 16, "%s: 16 floats a row" % id)
	t.ok(rows == 2, "two MultiMesh rows")
	while not sys.attach(tile, part):
		pass
	var mm := 0
	var shadows := []
	var contact: Array[MultiMeshInstance3D] = []
	for n: Node in root.get_children():
		if n is MultiMeshInstance3D:
			# (P2-639) one contact shadow MultiMesh a tile under the parked models, beside their band nodes
			if String(n.name).begins_with("CarShadow_parked_"):
				contact.append(n as MultiMeshInstance3D)
				continue
			mm += 1
			t.ok(String(n.name).begins_with("Plots_parked_"), "%s is a parked model node" % n.name)
			shadows.append((n as GeometryInstance3D).cast_shadow)
	t.ok(mm == (part.groups as Dictionary).size() * 7, "four band nodes and three shadow proxies per model (%d)" % mm)
	t.ok(contact.size() == 1 and contact[0].multimesh.instance_count == 2 and contact[0].cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, "one contact shadow node for the tile, a row per model vehicle, casting nothing (P2-639) (%d nodes)" % contact.size())
	t.ok(shadows.slice(0, 7) == [0, 0, 0, 0, 3, 3, 3], "the bands cast no shadow, their lower-level proxies only cast (%s)" % str(shadows.slice(0, 7)))
	# the proxy holds the close band's rows (a camera at the first sedan bands it close)
	var g0: Dictionary = part.groups[part.groups.keys()[0]]
	sys._band_group(g0, Vector3(g0.origin) + (g0.pos as PackedVector3Array)[0])
	t.ok((g0.mm[4] as MultiMesh).visible_instance_count == (g0.mm[0] as MultiMesh).visible_instance_count and (g0.mm[0] as MultiMesh).visible_instance_count >= 1, "the shadow proxy draws the close band's vehicles")
	t.ok(sys.info().modelVehicles == 2, "info counts the model vehicles")
	sys.dispose(tile, part)
	t.ok(sys.info().modelVehicles == 0, "dispose takes them back")
	root.free()
	# two bikes 0.3 m apart side by side: the second does not fit at its real size and its slot stays empty
	var rec2 := {"p": [["moto", 5.0, 0.0, 5.0, 0.0, 0.2], ["moto", 5.3, 0.0, 5.0, 0.0, 0.6]], "w": [], "l": []}
	var f2 := FileAccess.open(dir + "plots/0_1.json", FileAccess.WRITE)
	f2.store_string(JSON.stringify(rec2))
	f2.close()
	var sys2 = PlotDress.new(Node3D.new(), dir, {"tiles": {"0_1": 2}})
	var part2: Dictionary = sys2.prepare({"key": Vector2i(0, 1), "origin": Vector3.ZERO})
	if VehicleSet.has_parked("moto") and not VehicleSet.pick("parked", "moto", "", r).is_empty():
		t.ok(int(part2.models) == 1 and int(part2.skipped) == 1, "overlapping bikes: one drawn, one slot left empty (%d, %d)" % [part2.models, part2.skipped])
	(sys2.root as Node).free()


## The Chowk's raised shop-front walk (P2-310): pairs of points (a step point, its back point under the front; the
## walk on the step line's left, +z here), its top 15 cm up, a tactile line on it, a collider box per piece under its
## top, and the sizes the plot pass reads (harness/data/street_surfaces.json).
func test_chowk_walk_is_raised_tactile_and_solid() -> void:
	var Walk = PlotKit.Walk
	var s := Geo.Sink.new()
	var q := {}
	var pts := PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, 3.6), Vector3(10, 0, 0), Vector3(10, 0, 3.6), Vector3(20, 0, 0), Vector3(20, 0, 3.6)])
	PlotKit.wall(s, q, "strip_chowk", pts, 0.0)
	t.ok(q.has("slab_chowk"), "the walk's top goes to the Chowk's slab quads")
	var top := -INF
	var zmin := INF
	var zmax := -INF
	for v: Vector3 in (q["slab_chowk"] as RefCounted).v:
		top = maxf(top, v.y)
		zmin = minf(zmin, v.z)
		zmax = maxf(zmax, v.z)
	t.near(top, Walk.WALK_H, 0.001, "the walk stands 15 cm up")
	t.near(zmax, 3.6, 0.01, "the walk reaches back to its back points on its left (+z)")
	t.ok(zmin > -0.01, "nothing of the walk lies on the street side of its step (%.3f)" % zmin)
	var hi := -INF
	for k: String in s.batches:
		for v: Vector3 in s.batches[k].verts:
			hi = maxf(hi, v.y)
	t.ok(hi > Walk.WALK_H + 0.008 and hi < Walk.WALK_H + 0.03, "the tactile setts stand about a centimetre over the top (%.3f)" % hi)
	var solids: Array = Walk.walk_solids(pts)
	t.ok(solids.size() == 2, "one collider box per piece (%d)" % solids.size())
	var xf: Transform3D = solids[0][0]
	var he: Vector3 = solids[0][1]
	t.ok(xf.basis.determinant() > 0.99, "the collider is never mirrored")
	t.near(xf.origin.y + he.y, Walk.WALK_H, 0.001, "the collider's top is the walk's top")
	t.near((xf * Vector3(0, 0, -he.z)).z, 0.0, 0.01, "the collider starts at the step")
	t.near((xf * Vector3(0, 0, he.z)).z, 3.6, 0.01, "and reaches back as deep as the walk")
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://../harness/data/street_surfaces.json"))
	var fw: Dictionary = {}
	for st: Dictionary in (data as Dictionary).streets:
		if st.id == "chandni_chowk":
			fw = st.get("front_walk", {})
	t.ok(not fw.is_empty() and is_equal_approx(float(fw.height), Walk.WALK_H) and float(fw.min_depth) >= Walk.STEP_D + Walk.TACTILE_IN, "street_surfaces.json front_walk is the walk the game draws: its height, deep enough for the step stone and the tactile line (%s)" % str(fw))
