## The crown builds of the streamed trees into models for the asset intake (P2-436; tools/assets/intake.mjs judges them
## against the kinds veg_tree_neem and veg_tree_arjun of the asset library). Each build's three levels of detail (the
## index subsets the game draws, game/world/vegetation/crowns.gd) become meshes <kind>_LOD0..2 on one material slot
## named after the library material (foliage), with the trunk's capsule as a physics body and a `front` marker on -Z.
## The species' own size is the planting's (tools/vegetation/model.ts h); the build is the 12 m mesh at scale 1.
##   godot --headless --path game -s <this file> -- <out dir>
## Prints "EXPORT <kind> <file> <tris per level>" per build and "EXPORT_DONE <n>"; "EXPORT_FAIL <why>" on an error.
extends SceneTree

const Crowns := preload("res://world/vegetation/crowns.gd")
const KINDS := {"veg_tree_neem": 1, "veg_tree_arjun": 2}


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.is_empty():
		print("EXPORT_FAIL usage: -- <out dir>")
		quit(2)
		return
	DirAccess.make_dir_recursive_absolute(args[0])
	var n := 0
	for kind: String in KINDS:
		var err := export_build(kind, int(KINDS[kind]), args[0].path_join("%s.glb" % kind))
		if err != "":
			print("EXPORT_FAIL %s: %s" % [kind, err])
			quit(1)
			return
		n += 1
	print("EXPORT_DONE %d" % n)
	quit(0)


## The level `lod` of a build as a mesh of its own (the game keeps the levels as index subsets of one buffer), its one
## surface named after the library material.
static func level(build: int, lod: int, mat: Material) -> ArrayMesh:
	var m: ArrayMesh = Crowns.neem(mat, false, lod) if build == 1 else Crowns.arjun(mat, false, lod)
	var a := m.surface_get_arrays(0)
	a[Mesh.ARRAY_CUSTOM0] = null
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	out.surface_set_material(0, mat)
	out.surface_set_name(0, "foliage")
	return out


func export_build(kind: String, build: int, file: String) -> String:
	var mat := StandardMaterial3D.new()
	mat.resource_name = "foliage"
	var root := Node3D.new()
	root.name = kind
	var counts := []
	for lod in 3:
		var m := level(build, lod, mat)
		var mi := MeshInstance3D.new()
		mi.name = "%s_LOD%d" % [kind, lod]
		mi.mesh = m
		root.add_child(mi)
		mi.owner = root
		counts.append((m.surface_get_arrays(0)[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3)
	var body := StaticBody3D.new()
	body.name = "%s_body" % kind
	root.add_child(body)
	body.owner = root
	var cs := CollisionShape3D.new()
	cs.name = "%s_shape" % kind
	var cap := CapsuleShape3D.new()
	cap.radius = 0.35 if build == 1 else 0.45
	cap.height = 4.0
	cs.shape = cap
	cs.position = Vector3(0, 2.0, 0)
	body.add_child(cs)
	cs.owner = root
	var front := Marker3D.new()
	front.name = "front"
	front.position = Vector3(0, 6.0, -0.4)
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
	print("EXPORT %s %s %s" % [kind, file, JSON.stringify(counts)])
	return ""
