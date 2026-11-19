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
extends SceneTree

const Kinds := preload("res://world/props/prop_kinds.gd")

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
	for lod in lv.size():
		var mesh: ArrayMesh = lv[lod].mesh()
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
