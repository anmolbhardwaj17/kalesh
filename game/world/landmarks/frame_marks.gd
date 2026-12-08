## Far landmark stand-ins of the frame stage (P2-476): the landmarks that stand inside the whole map but outside the
## pilot (game/data/frame_marks.json, written by node tools/bake/sources/framemarks.ts from
## harness/data/frame_marks.json through the layout warp), each a Blender model
## (game/world/landmarks/frame_models/<model>.glb, a .gdignore folder read with GLTFDocument) with a near level
## `<model>_LOD0` to NEAR_M and a far level `<model>_far` from there to FAR_M, cross-fading like the kit landmarks.
## Only in the composite city (the frame is streamed there); `--style-off=framemarks` leaves them out. A row with
## `replaces` takes that far silhouette of the pilot's far list out (landmarks.gd far_nodes): nothing draws twice.
## Rough bar (grey blockout era): no colliders, the paint is the model's vertex colour.
extends Node3D

const DATA := "res://data/frame_marks.json"
const MODELS := "res://world/landmarks/frame_models/"
const LandmarkModel := preload("res://world/landmarks/landmark_model.gd")
const NEAR_M := 1500.0
const FAR_M := 6000.0
const FADE := 0.1

## id -> {"row": the data row, "levels": [[near nodes], [far nodes]], "dropped": the replaced far silhouette's id}
var marks := {}


static func rows() -> Array:
	if not FileAccess.file_exists(DATA):
		return []
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	return (j.get("marks", []) as Array) if j is Dictionary else []


## Stands every mark (none when the city is not the composite or the look leaves them out).
func setup(composite_hash: String, off: PackedStringArray, landmarks: Node) -> void:
	name = "FrameMarks"
	if composite_hash == "" or "framemarks" in off:
		return
	for row: Dictionary in rows():
		_stand(row)
	if marks.is_empty():  # nothing stands: world_stream frees this node, so hook nothing to the landmarks
		return
	if landmarks.is_node_ready():
		drop_far(landmarks.get("far_nodes"))
	else:
		landmarks.ready.connect(func() -> void: drop_far(landmarks.get("far_nodes")), CONNECT_ONE_SHOT)


func _material(model: String) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.resource_name = "frame_mark_%s" % model
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.albedo_color = Color.WHITE
	# glass reads with a little sheen; stone stays matte
	m.roughness = 0.45 if model.contains("tower") else 0.9
	m.metallic = 0.15 if model.contains("tower") else 0.0
	return m


func _stand(row: Dictionary) -> void:
	var id := str(row.id)
	var model := str(row.get("model", id))
	var file := ProjectSettings.globalize_path(MODELS + model + ".glb")
	if not FileAccess.file_exists(file):
		push_warning("frame mark %s: no model file %s" % [id, file])
		return
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	if doc.append_from_file(file, state) != OK:
		push_warning("frame mark %s: %s did not load" % [id, file])
		return
	var scene := doc.generate_scene(state) as Node3D
	if scene == null:
		return
	scene.name = "FM_%s" % id
	var p: Array = row.pos
	scene.position = Vector3(float(p[0]), float(p[1]), float(p[2]))
	var mat := _material(model)
	var levels := [[], []]
	for g: Node in scene.find_children("*", "MeshInstance3D", true, false):
		var mi := g as MeshInstance3D
		var lv := LandmarkModel.level_of_name(String(mi.name))
		if lv < 0:
			continue
		var far := lv == 3
		for s in mi.mesh.get_surface_count():
			mi.set_surface_override_material(s, mat)
		LandmarkModel.set_range(mi, [[0.0, NEAR_M], [NEAR_M, FAR_M]], 1 if far else 0, FADE)
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if far else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		mi.set_meta("landmark", id)
		levels[1 if far else 0].append(mi)
	add_child(scene)
	marks[id] = {"row": row, "levels": levels, "node": scene, "dropped": ""}


## Takes the pilot far silhouettes the marks replace out of the far list (landmarks.gd far_nodes).
func drop_far(far_nodes: Array) -> void:
	for mi: Node3D in far_nodes.duplicate():
		var lid := str(mi.get_meta("landmark", ""))
		for id: String in marks:
			if str((marks[id].row as Dictionary).get("replaces", "")) == lid and lid != "":
				far_nodes.erase(mi)
				mi.queue_free()
				marks[id].dropped = lid


## The debug report (city('framemarks')): per mark its place, height, triangles per level, the levels drawn from
## `eye` (null: none given) and the far silhouette it took out.
func report(eye: Variant = null) -> Dictionary:
	var out := {}
	for id: String in marks:
		var e: Dictionary = marks[id]
		var tris := [0, 0]
		var top := 0.0
		var drawn := []
		for lv in 2:
			for mi: MeshInstance3D in e.levels[lv]:
				for s in mi.mesh.get_surface_count():
					tris[lv] += int(mi.mesh.surface_get_array_index_len(s) / 3) if mi.mesh.surface_get_array_index_len(s) > 0 else int(mi.mesh.surface_get_array_len(s) / 3)
				top = maxf(top, (mi.transform * mi.get_aabb()).end.y)
				if eye is Vector3:
					var d := (eye as Vector3).distance_to(mi.global_transform * mi.get_aabb().get_center())
					if d >= mi.visibility_range_begin and (mi.visibility_range_end <= 0.0 or d <= mi.visibility_range_end):
						drawn.append(lv)
		var node: Node3D = e.node
		out[id] = {"pos": [node.position.x, node.position.y, node.position.z], "heightM": float((e.row as Dictionary).get("heightM", 0.0)),
			"builtTopM": top, "trianglesNear": tris[0], "trianglesFar": tris[1], "drawnLevels": drawn, "dropped": e.dropped,
			"replaces": (e.row as Dictionary).get("replaces")}
	return out
