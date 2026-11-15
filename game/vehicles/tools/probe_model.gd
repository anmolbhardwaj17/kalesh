## Prints what vehicle_models.gd builds from a vehicle .glb (P2-054 debugging): surfaces, vertices, LOD index counts,
## wheels and the first vertex colour.  godot --headless --path game -s res://vehicles/tools/probe_model.gd -- <glb>
extends SceneTree

const VehicleModels := preload("res://vehicles/vehicle_models.gd")


func _initialize() -> void:
	for f in OS.get_cmdline_user_args():
		var m := VehicleModels.load_file(f, true)
		if m.is_empty():
			print("probe: cannot load ", f)
			continue
		print("probe: ", f.get_file(), " meta ", (m.meta as Dictionary).get("parody"), " wheels ", (m.wheels as Array).size(), " atlas ", m.atlas != null)
		for k in ["traffic", "parked", "body"]:
			var mesh: ArrayMesh = m[k]
			for s in mesh.get_surface_count():
				var a := mesh.surface_get_arrays(s)
				var cols: PackedColorArray = a[Mesh.ARRAY_COLOR]
				var uv2: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2] if a[Mesh.ARRAY_TEX_UV2] != null else PackedVector2Array()
				print("  %s surface %d %s verts %d tris %d lods %d col0 %s uv2_0 %s" % [k, s, mesh.surface_get_name(s), (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size(), (a[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3, mesh.surface_get_lod_count(s) if mesh.has_method("surface_get_lod_count") else -1, cols[0] if cols.size() else "none", uv2[0] if uv2.size() else "none"])
	quit(0)
