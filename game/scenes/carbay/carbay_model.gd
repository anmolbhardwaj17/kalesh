## A raw car model on the bay pad (P2-566): a GLB from the owner's downloads or the converter
## (tools/vehicles/convert.mjs) loaded at run time with its own materials and textures, where the car stands (the car
## hidden), turned so its length runs along the car's, on the pad. It is a look at the file before the body intake (no
## parts map, no platform shader): its parts, materials and textures as the file gives them. Driven by the debug hook
## car('model', {path}); an empty path takes it away and shows the car again.
extends RefCounted

const NAME := "RawModel"


## Shows the GLB at path (an absolute file path) or removes it (""). Answers {path, parts, surfaces, materials,
## textured, size: [x, y, z] metres as placed, tris, ms} or {error}.
static func show(bay: Node3D, car: Node3D, path: String) -> Dictionary:
	var old := bay.get_node_or_null(NAME)
	if old != null:
		bay.remove_child(old)
		old.free()
	car.visible = path == ""
	if path == "":
		return {"path": "", "shown": false}
	if not path.to_lower().ends_with(".glb") or not FileAccess.file_exists(path):
		car.visible = true
		return {"error": "no GLB at %s" % path}
	var t0 := Time.get_ticks_msec()
	var doc := GLTFDocument.new()
	var st := GLTFState.new()
	# the textures stay in memory: a run-time load never writes image files beside the model
	st.handle_binary_image = GLTFState.HANDLE_BINARY_EMBED_AS_UNCOMPRESSED
	var err := doc.append_from_file(path, st)
	if err != OK:
		car.visible = true
		return {"error": "GLTFDocument could not read %s (error %d)" % [path, err]}
	var model := doc.generate_scene(st) as Node3D
	if model == null:
		car.visible = true
		return {"error": "no scene in %s" % path}
	var holder := Node3D.new()
	holder.name = NAME
	holder.add_child(model)
	bay.add_child(holder)
	var box := _aabb(model)
	# length along the car's: a model whose long ground axis is x turns a quarter
	var turn := 0.0 if box.size.z >= box.size.x else PI * 0.5
	model.transform = Transform3D(Basis(Vector3.UP, turn), Vector3.ZERO) * model.transform
	box = _aabb(model)
	var c := box.get_center()
	model.position -= Vector3(c.x, box.position.y, c.z)
	var foot: Vector3 = car.call("foot_position")
	holder.transform = Transform3D(Basis(Vector3.UP, -float(car.get("heading"))), foot)
	var parts := 0
	var surfaces := 0
	var tris := 0
	var mats := {}
	var textured := {}
	for mi: MeshInstance3D in model.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		parts += 1
		for s in mi.mesh.get_surface_count():
			surfaces += 1
			var arr := mi.mesh.surface_get_arrays(s)
			var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX] if arr[Mesh.ARRAY_INDEX] != null else PackedInt32Array()
			tris += idx.size() / 3 if idx.size() > 0 else (arr[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() / 3
			var m := mi.get_active_material(s)
			if m == null:
				continue
			mats[m.get_instance_id()] = true
			if m is BaseMaterial3D and (m as BaseMaterial3D).albedo_texture != null:
				textured[m.get_instance_id()] = true
	var sz := _aabb(model).size
	return {"path": path, "parts": parts, "surfaces": surfaces, "materials": mats.size(), "textured": textured.size(),
		"tris": tris, "turned": turn != 0.0, "size": [snappedf(sz.x, 0.001), snappedf(sz.y, 0.001), snappedf(sz.z, 0.001)],
		"ms": Time.get_ticks_msec() - t0}


## The model's bounds in its parent's frame, from every mesh under it.
static func _aabb(model: Node3D) -> AABB:
	var out := AABB()
	var first := true
	var inv := model.get_parent_node_3d().global_transform.affine_inverse() if model.get_parent_node_3d() != null else Transform3D()
	for mi: MeshInstance3D in model.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		var b := (inv * mi.global_transform) * mi.get_aabb()
		out = b if first else out.merge(b)
		first = false
	return out
