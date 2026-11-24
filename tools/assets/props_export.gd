## The code kinds of the prop library into models for the intake (P2-155, tools/assets/props_build.mjs runs this):
## every kind script in game/world/props/kinds/ with a build(lod) is built at each of its levels and written as one
## binary glTF: the levels as meshes <kind>_LOD0.. (the intake counts them), one material slot per library id (the
## materials are shared across levels, so the slot names stay the ids), the collision of the kind's COLLISION as a
## physics body (OMI_physics_body and OMI_physics_shape: the intake and the game import read a capsule, box or convex
## shape back), and a `front` marker on -Z (the axes check). Not part of the game.
## A kind's IMAGES ({slot: file name}) are the pictures of its printed slots, read from the faces folder
## (tools/assets/prop_faces.mjs writes them) and embedded in the model as the slot's albedo image.
##   godot --headless --path game -s <this file> -- <out dir> [id,id,...] [faces dir]
## Prints "EXPORT <id> <file> <tris per level>" per kind and "EXPORT_DONE <n>"; "EXPORT_FAIL <why>" on an error.
## The mesh finish (P2-301, game/world/props/prop_finish.gd): a level with two faces within a layer step (4 mm) in one
## plane is refused ("FINISH <id> <level> <pairs> <first>" names it; kinds on its DEBT list are written and named).
extends SceneTree

const Kinds := preload("res://world/props/prop_kinds.gd")
const Finish := preload("res://world/props/prop_finish.gd")

var _faces := ""


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() < 1:
		print("EXPORT_FAIL usage: -- <out dir> [id,id,...]")
		quit(2)
		return
	var out: String = args[0]
	DirAccess.make_dir_recursive_absolute(out)
	var only := PackedStringArray()
	if args.size() > 1 and args[1] != "":
		only = args[1].split(",")
	_faces = args[2] if args.size() > 2 else ""
	var n := 0
	for id: String in Kinds.IDS:
		if not only.is_empty() and not id in only:
			continue
		var info := Kinds.info(id)
		if info.is_empty() or not bool(info.code):
			continue
		var err := export_kind(id, info, out.path_join("%s.glb" % id))
		if err != "":
			print("EXPORT_FAIL %s: %s" % [id, err])
			quit(1)
			return
		n += 1
	print("EXPORT_DONE %d" % n)
	quit(0)


## The scene of one kind (levels, body, front marker). Shared with test_props.gd through `levels`.
static func levels(id: String) -> Array:
	var s := Kinds.script_of(id)
	var lods: Array = Kinds.info(id).lod_m
	var out := []
	for lod in lods.size():
		out.append(s.call("build", lod))
	return out


func export_kind(id: String, info: Dictionary, file: String) -> String:
	var root := Node3D.new()
	root.name = id
	var shared := {}
	var counts := []
	var lv := levels(id)
	var top_box := AABB()
	var images: Dictionary = Kinds.script_of(id).get_script_constant_map().get("IMAGES", {})
	var bake: Dictionary = info.get("bake", {})
	var high_file := ""
	var both := Finish.two_sided(info.opts)
	for lod in lv.size():
		var mesh: ArrayMesh = lv[lod].mesh()
		# (P2-301) the mesh finish: no two faces within a layer step in one plane (WORLD_LOGIC.md "Coplanar layers")
		var faults := Finish.faults(mesh, both)
		if not faults.is_empty():
			print("FINISH %s %d %d %s" % [id, lod, faults.size(), Finish.describe(faults[0])])
			if not Finish.DEBT.has(id):
				root.free()
				return "level %d: %d pairs of faces within %.0f mm in one plane (the mesh finish, prop_finish.gd), the first %s" % [lod, faults.size(), Finish.GAP * 1000.0, Finish.describe(faults[0])]
		if lod in (bake.get("lods", []) as Array):
			# (P2-264) a baked level: its atlas (UV2) and its mesh for the baker, the high build once
			var err := _unwrap(mesh, float(bake.get("texel", 0.01)))
			if err != "":
				root.free()
				return "%s level %d: %s" % [id, lod, err]
			if high_file == "":
				high_file = file.get_basename() + "_high.kpb"
				var hm: ArrayMesh = (Kinds.script_of(id).call("high") as RefCounted).mesh()
				dump(hm, high_file)
			var low_file := file.get_basename() + "_lod%d.kpb" % lod
			dump(mesh, low_file)
			var sc: Array = bake.get("scale", [4]) if bake.get("scale", [4]) is Array else [bake.scale]
			var mul: int = int(sc[mini(lod, sc.size() - 1)])
			print("BAKE %s %d %s %s %d %d %s" % [id, lod, low_file, high_file, mesh.lightmap_size_hint.x * mul, mesh.lightmap_size_hint.y * mul, JSON.stringify(bake)])
		for k in mesh.get_surface_count():
			var mid := mesh.surface_get_name(k)
			if not shared.has(mid):
				shared[mid] = mesh.surface_get_material(k)
				if images.has(mid):
					var img := Image.load_from_file(_faces.path_join(str(images[mid])))
					if img == null or img.is_empty():
						root.free()
						return "no picture %s for slot %s in %s (run tools/assets/prop_faces.mjs)" % [images[mid], mid, _faces]
					img.generate_mipmaps()
					(shared[mid] as StandardMaterial3D).albedo_texture = ImageTexture.create_from_image(img)
			mesh.surface_set_material(k, shared[mid])
		var mi := MeshInstance3D.new()
		mi.name = "%s_LOD%d" % [id, lod]
		mi.mesh = mesh
		root.add_child(mi)
		mi.owner = root
		counts.append(lv[lod].tris())
		if lod == 0:
			top_box = mesh.get_aabb()
	var col: Dictionary = info.collision
	if not col.is_empty():
		var body := StaticBody3D.new()
		body.name = "%s_body" % id
		root.add_child(body)
		body.owner = root
		var cs := CollisionShape3D.new()
		cs.name = "%s_shape" % id
		match str(col.get("shape", "")):
			"capsule":
				var cap := CapsuleShape3D.new()
				cap.radius = float(col.radius)
				cap.height = maxf(float(col.height), cap.radius * 2.0)
				cs.shape = cap
				cs.position = Vector3(0, cap.height * 0.5, 0)
			"box":
				var bx := BoxShape3D.new()
				var sz: Array = col.size
				bx.size = Vector3(float(sz[0]), float(sz[1]), float(sz[2]))
				cs.shape = bx
				var c: Array = col.get("centre", [0.0, bx.size.y * 0.5, 0.0])
				cs.position = Vector3(float(c[0]), float(c[1]), float(c[2]))
			_:
				# convex: the hull of the last level's points
				var last: ArrayMesh = (lv[lv.size() - 1] as RefCounted).mesh()
				var pts := PackedVector3Array()
				for k in last.get_surface_count():
					pts.append_array(last.surface_get_arrays(k)[Mesh.ARRAY_VERTEX])
				var cv := ConvexPolygonShape3D.new()
				cv.points = pts
				cs.shape = cv
		body.add_child(cs)
		cs.owner = root
	var front := Marker3D.new()
	front.name = "front"
	front.position = Vector3(0, top_box.size.y * 0.5, minf(top_box.position.z, 0.0) - 0.05)
	root.add_child(front)
	front.owner = root
	var cut: Dictionary = info.get("cut", {})
	if not cut.is_empty():
		print("CUT %s %s" % [id, JSON.stringify(cut)])
	var doc := GLTFDocument.new()
	var st := GLTFState.new()
	var err := doc.append_from_scene(root, st)
	if err == OK:
		err = doc.write_to_filesystem(st, file)
	root.free()
	if err != OK:
		return "could not write %s (error %d)" % [file, err]
	print("EXPORT %s %s %s" % [id, file, JSON.stringify(counts)])
	return ""


## Gives a baked level its atlas (Godot's light map unwrap: UV2, one chart per smooth patch), keeping each surface's
## name and material (the slots stay the library ids).
static func _unwrap(mesh: ArrayMesh, texel: float) -> String:
	var names := []
	var mats := []
	for k in mesh.get_surface_count():
		names.append(mesh.surface_get_name(k))
		mats.append(mesh.surface_get_material(k))
	var err := mesh.lightmap_unwrap(Transform3D.IDENTITY, texel)
	if err != OK:
		return "unwrap failed (error %d)" % err
	if mesh.get_surface_count() != names.size():
		return "unwrap changed the surfaces"
	for k in mesh.get_surface_count():
		mesh.surface_set_name(k, names[k])
		mesh.surface_set_material(k, mats[k])
	return ""


## Writes a mesh for the baker (tools/assets/prop_bake.mjs readMesh): every surface in one, positions, normals, UV2
## when it has them, triangles.
static func dump(mesh: ArrayMesh, path: String) -> void:
	var pos := PackedVector3Array()
	var nrm := PackedVector3Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	var has_uv2 := true
	for k in mesh.get_surface_count():
		var a := mesh.surface_get_arrays(k)
		var base := pos.size()
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		pos.append_array(v)
		nrm.append_array(a[Mesh.ARRAY_NORMAL])
		if a[Mesh.ARRAY_TEX_UV2] != null and (a[Mesh.ARRAY_TEX_UV2] as PackedVector2Array).size() == v.size():
			uv2.append_array(a[Mesh.ARRAY_TEX_UV2])
		else:
			has_uv2 = false
		var ii: PackedInt32Array = a[Mesh.ARRAY_INDEX] if a[Mesh.ARRAY_INDEX] != null else PackedInt32Array(range(v.size()))
		var at := idx.size()
		idx.resize(at + ii.size())
		for q in ii.size():
			idx[at + q] = ii[q] + base
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_buffer("KPB1".to_ascii_buffer())
	f.store_32(pos.size())
	f.store_32(idx.size() / 3)
	f.store_32(1 if has_uv2 else 0)
	f.store_buffer(pos.to_byte_array())
	f.store_buffer(nrm.to_byte_array())
	if has_uv2:
		f.store_buffer(uv2.to_byte_array())
	f.store_buffer(idx.to_byte_array())
	f.close()
