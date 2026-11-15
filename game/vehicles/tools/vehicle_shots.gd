## Vehicle model shots (P2-054), run by tools/vehicles/sheet.mjs (a window parked off screen, never headless: it
## renders):
##   godot --path game --position 30000,30000 -s res://vehicles/tools/vehicle_shots.gd -- <jobs.json>
## jobs.json: {"out": <dir>, "jobs": [{"name", "file" (a .glb), "game" (true: build it with the game's vehicle
## material through vehicle_models.gd), "length" (m; a raw model is scaled to it, 0 keeps its size), "rot" ([x, y, z]
## degrees applied to a raw model first), "views": ["q_front", "side", "q_rear", "top", "front", "d2", "d15", "d60"],
## "paint" (optional hex for the game model's paint), "lod" (optional: force a mesh LOD 0..3 on the game model)}]}
## Views q_front, side, q_rear, top and front fit the model to the frame (orthographic); d2, d15 and d60 are the
## chase-like perspective views (70 degree FOV, 1.6 m eye) from 2, 15 and 60 m off the model's front quarter. Writes
## <out>/<name>_<view>.png at 640 x 400 (d views 960 x 600).
extends SceneTree

const VehicleModels := preload("res://vehicles/vehicle_models.gd")

var _jobs: Array = []
var _out := ""
var _frame := 0
var _cur: Node3D = null
var _cam: Camera3D
var _view_i := 0


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() < 1:
		printerr("vehicle_shots: <jobs.json>")
		quit(1)
		return
	var spec: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(args[0]))
	_out = str(spec.out)
	_jobs = spec.jobs
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.74, 0.77, 0.8)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.85, 0.85, 0.88)
	e.ambient_light_energy = 0.55
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.ssao_enabled = true
	env.environment = e
	root.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-42, 35, 0)
	sun.light_energy = 1.25
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 120.0
	root.add_child(sun)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-25, 210, 0)
	fill.light_energy = 0.35
	root.add_child(fill)
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(400, 400)
	var gmat := StandardMaterial3D.new()
	gmat.albedo_color = Color(0.42, 0.42, 0.41)
	gmat.roughness = 0.95
	pm.material = gmat
	ground.mesh = pm
	root.add_child(ground)
	_cam = Camera3D.new()
	_cam.far = 800.0
	_cam.near = 0.05
	root.add_child(_cam)
	_cam.current = true


func _raw(job: Dictionary) -> Node3D:
	var doc := GLTFDocument.new()
	var st := GLTFState.new()
	if doc.append_from_file(str(job.file), st) != OK:
		return null
	var sc := doc.generate_scene(st) as Node3D
	# a delivered file may carry its own cameras and lights: only ours count
	for n in sc.find_children("*", "Camera3D", true, false) + sc.find_children("*", "Light3D", true, false):
		n.free()
	var holder := Node3D.new()
	var inner := Node3D.new()
	var r: Array = job.get("rot", [0, 0, 0])
	inner.rotation_degrees = Vector3(float(r[0]), float(r[1]), float(r[2]))
	inner.add_child(sc)
	holder.add_child(inner)
	return holder


func _game(job: Dictionary) -> Node3D:
	var m: Dictionary = VehicleModels.load_file(str(job.file), job.has("lod"))
	if m.is_empty():
		return null
	var paint := Color(str(job.get("paint", ""))) if str(job.get("paint", "")) != "" else Color(0, 0, 0, 0)
	var level := ""
	if job.has("lod"):
		level = ["lod0", "lod1", "lod2", "far"][int(job.lod)]
	return VehicleModels.instance(m, paint, true, level)


func _aabb(n: Node3D) -> AABB:
	var box := AABB()
	var first := true
	for mi in n.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		if not m.is_visible_in_tree() or m.mesh == null:
			continue
		var b := m.global_transform * m.get_aabb()
		box = b if first else box.merge(b)
		first = false
	return box


func _place_camera(view: String, box: AABB) -> void:
	_cam.make_current()
	var c := box.get_center()
	var ext := box.size
	var span := maxf(ext.x, maxf(ext.y, ext.z))
	if view.begins_with("d"):
		root.size = Vector2i(960, 600)
		_cam.projection = Camera3D.PROJECTION_PERSPECTIVE
		_cam.fov = 70.0
		var d := float(view.substr(1))
		# off the front left quarter (the model faces -Z), eye at 1.6 m
		var dir := Vector3(-0.55, 0, -0.83).normalized()
		var eye := Vector3(c.x, 0, c.z) + dir * (d + ext.z * 0.5)
		eye.y = 1.6
		_cam.look_at_from_position(eye, Vector3(c.x, minf(1.0, c.y), c.z))
		return
	root.size = Vector2i(640, 400)
	_cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	var dirs := {"q_front": Vector3(-0.7, 0.45, -0.7), "side": Vector3(-1, 0.08, 0), "q_rear": Vector3(0.7, 0.45, 0.7),
		"top": Vector3(0, 1, 0.001), "front": Vector3(0, 0.12, -1)}
	var dv: Vector3 = dirs.get(view, Vector3(-1, 0.3, -1)).normalized()
	_cam.size = span * (0.8 if view == "top" else 0.72)
	_cam.look_at_from_position(c + dv * span * 3.0, c)


func _process(_d: float) -> bool:
	_frame += 1
	if _jobs.is_empty():
		quit(0)
		return true
	var job: Dictionary = _jobs[0]
	var views: Array = job.get("views", ["q_front", "side", "q_rear", "top"])
	if _cur == null:
		_cur = _game(job) if bool(job.get("game", false)) else _raw(job)
		if _cur == null:
			printerr("vehicle_shots: cannot load %s" % job.file)
			_jobs.pop_front()
			return false
		root.add_child(_cur)
		_frame = 0
		_view_i = 0
		return false
	if _frame == 2 and _view_i == 0:
		# fit: a raw model is scaled to `length` along its longest side and stood on the ground at the origin
		var box := _aabb(_cur)
		var f := 1.0
		var want := float(job.get("length", 0.0))
		if want > 0.0 and not bool(job.get("game", false)):
			f = want / maxf(maxf(box.size.x, box.size.z), 1e-4)
		_cur.scale = Vector3.ONE * f
		var c := box.get_center() * f
		_cur.position = -Vector3(c.x, box.position.y * f, c.z)
		return false
	if _frame == 3 + _view_i * 5:
		_place_camera(str(views[_view_i]), _aabb(_cur))
		return false
	if _frame == 7 + _view_i * 5:
		# a window macOS does not show (parked off screen or covered) may not draw: draw the frame by hand
		RenderingServer.force_draw(false, 0.0)
		RenderingServer.force_draw(false, 0.0)
		var img := root.get_texture().get_image()
		var file := _out.path_join("%s_%s.png" % [job.name, views[_view_i]])
		img.save_png(file)
		print("vehicle_shots: ", file)
		_view_i += 1
		if _view_i >= views.size():
			_cur.queue_free()
			_cur = null
			_jobs.pop_front()
	return false
