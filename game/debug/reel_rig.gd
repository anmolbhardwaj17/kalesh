## The reel camera rig (P2-107): the debug hook reel(cmd, opts) of docs/GAME_HOOKS.md. Driven by harness/bin/reel.mjs,
## which renders each storyboard shot (harness/design/CINEMATOGRAPHY.md "Storyboard format") with Movie Maker at a
## fixed 60 fps. A child of the debug server, made on first use; never loaded in a normal game.
##   reel stage {shot, size: [w, h], quality: {msaa, taa, shadow_m, lod}}  staging: hides the HUD and every debug overlay,
##       renders the root viewport at `size`, raises the render quality, teleports the player to the shot's stage point
##       (hidden by default), starts seeded traffic, pins the hour, holds the sim and waits until the ring round the
##       stage is attached, its queues are empty and its landmarks are built. Fails when a camera key lies outside the
##       live tiles or the world does not load in time. Still shots (`image`, kind `image` or `draw`) build a 2D layer
##       instead and draw no 3D.
##   reel play {}  plays the staged shot frame by frame, one output frame per drawn frame: a magenta marker frame, the
##       shot's frames, a magenta marker frame, then the event `reel:end` {frames, inside, ...}. Answers at once.
##   reel status  {phase, frame, frames, result}
## Every shot frame checks the camera against the world colliders (a 0.2 m sphere, underground, enclosed) and the
## traffic bodies (vehicle), and lists
## the frames where it is inside geometry: reel.mjs fails the render on any.
## Pure maths (splines, easing, dolly zoom, shake, speed ramps, depth of field) live in reel_path.gd, still shots in
## reel_still.gd.
## A shot with `matte` {keep: [node name prefixes]} renders the holdout matte of the same camera path (P2-119, the cutouts
## of the motion engine harness/bin/motion.mjs): the kept nodes and everything under them white, every other surface
## black (so what stands in front of a kept node still hides it), no sky, fog, glow or grade (depth of field as in the beauty pass); effects
## (particles, decals, fog volumes, halos, heat shimmer) are hidden.
extends Node

const ReelPath := preload("res://debug/reel_path.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const FPS := 60.0
## Marker frames bracket the shot in the movie file: reel.mjs finds them by colour and keeps the frames between.
const MARKER := Color(1.0, 0.0, 1.0)
const LOAD_LIMIT_S := 150.0
const STABLE_FRAMES := 20
const ReelStill := preload("res://debug/reel_still.gd")

var phase := "idle"
var shot: Dictionary = {}
var result: Dictionary = {}
var _keys: Array = []
var _frames := 0
var _i := 0
var _tau := 0.0
var _tau_total := 0.0
var _speed: Array = []
var _ease := "linear"
var _cam: Camera3D = null
var _attrs: CameraAttributesPractical = null
var _marker: CanvasLayer = null
var _marker_rect: ColorRect = null
var _still: RefCounted = null
var _inside: Array = []
var _min_clear := INF
var _fov0 := 60.0
var _d0 := 10.0
var _hour_keys := false
var _quality: Dictionary = {}
var _stage_pt := Vector3.ZERO


## True while a shot is staged or playing: the rig draws every frame itself, last in the frame (ReelDrawer), and the
## debug server's own forced draw stands down. The debug server forces a draw only after 3 frames with no real draw,
## so a frame after a real draw of the hidden window was recorded stale (a repeated movie frame, seen in the first
## sample: a marker on two frames).
var drawing := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	# before the game's other _process work; the picture is drawn by ReelDrawer after everything else
	process_priority = -200
	var drawer := ReelDrawer.new()
	drawer.name = "ReelDrawer"
	drawer.rig = self
	add_child(drawer)


## Draws the frame by hand after every other node's _process (a parked, hidden window draws nothing by itself), so
## Movie Maker records this frame's state, never the last one's.
class ReelDrawer extends Node:
	var rig: Node = null

	func _ready() -> void:
		process_mode = Node.PROCESS_MODE_ALWAYS
		process_priority = 1000000

	func _process(delta: float) -> void:
		if rig != null and rig.drawing and DisplayServer.get_name() != "headless":
			RenderingServer.force_draw(false, delta)


func hook(a: Array) -> Dictionary:
	var cmd := str(a[0]) if a.size() > 0 else "status"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	match cmd:
		"stage":
			return await stage(o)
		"play":
			return play()
		"status":
			return _ok({"phase": phase, "frame": _i, "frames": _frames, "result": result})
	return _fail("reel(cmd): unknown cmd %s (stage, play, status)" % cmd)


# ---------------------------------------------------------------- staging


func stage(o: Dictionary) -> Dictionary:
	if phase == "playing":
		return _fail("reel('stage'): a shot is playing")
	if not (o.get("shot") is Dictionary):
		return _fail("reel('stage', {shot}): shot must be an object")
	shot = o.shot
	drawing = true
	result = {}
	_inside = []
	_min_clear = INF
	_quality = o.get("quality", {}) if o.get("quality") is Dictionary else {}
	var size: Vector2i = Vector2i(1080, 1920)
	if o.get("size") is Array and (o.size as Array).size() == 2:
		size = Vector2i(int(o.size[0]), int(o.size[1]))
	_set_screen(size)
	_hide_overlays()
	_make_marker(size)
	_frames = maxi(1, int(round(float(shot.get("duration_s", 2.0)) * FPS)))
	_speed = shot.get("speed", []) if shot.get("speed") is Array else []
	if _speed.is_empty() and str(shot.get("cut_in", "")) == "ramp":
		_speed = [[0.0, 2.5], [0.45, 1.0]] # a speed ramp into the shot: fast, settling to real time
	_tau_total = ReelPath.footage_time(_speed, _frames, FPS)
	if _is_still():
		return await _stage_still(size)
	return await _stage_world()


func _stage_world() -> Dictionary:
	_keys = ReelPath.normalise(shot.get("keys", []))
	if _keys.is_empty():
		return _fail("reel('stage'): shot %s has no camera keys with pos" % shot.get("id", "?"))
	_ease = str(shot.get("ease", "inout" if _keys.size() == 2 else "linear"))
	var city := get_tree().get_first_node_in_group("world_stream")
	if city == null or not city.booted:
		return _fail("reel('stage'): no streamed city ready in this scene")
	var player := get_tree().get_first_node_in_group("player") as Node3D
	if str(shot.get("stage", "")) == "spawn" and player != null:
		# the player stays where the spawn pin stood it (a shot that films the player's vehicle)
		_stage_pt = player.global_position
	else:
		_stage_pt = _stage_point()
		var where := [_stage_pt.x, _stage_pt.y, _stage_pt.z]
		# stage_heading (compass degrees, 0 north, 90 east): the player's vehicle faces that way (a shot that films it)
		if shot.get("stage_heading") != null:
			where.append(deg_to_rad(float(shot.stage_heading)))
		if not await get_parent()._teleport(where):
			return _fail("reel('stage'): the teleport to the stage point %s did not finish" % _stage_pt)
	if player != null and bool(shot.get("hide_player", true)):
		player.visible = false
	var traffic: Variant = shot.get("traffic", {})
	if traffic is Dictionary:
		var t: Dictionary = (traffic as Dictionary).duplicate()
		t["seed"] = int(t.get("seed", shot.get("seed", 7)))
		t["count"] = int(t.get("count", 40))
		t["radius"] = float(t.get("radius", 260.0))
		if not t.has("at"):
			t["at"] = [_stage_pt.x, _stage_pt.z]
		city.traffic.start(t)
	_clock().hold({"at": _clock().t})
	_make_camera()
	_hour_keys = false
	for k: Dictionary in _keys:
		if float(k.hour) >= 0.0:
			_hour_keys = true
	_apply_quality()
	_apply_pose(0.0)
	# every key must lie on a live tile, or the camera films the void
	var missing := []
	var t0 := Time.get_ticks_msec()
	while true:
		missing = []
		for k: Dictionary in _keys:
			for p: Vector3 in [k.pos, k.look]:
				var key: Vector2i = WorldFrame.tile_of(p.x, p.z)
				if city.index.has(key) and not city.core.is_live(key):
					missing.append(WorldFrame.tile_id(key))
		if missing.is_empty() and _world_settled(city):
			break
		if Time.get_ticks_msec() - t0 > LOAD_LIMIT_S * 1000.0:
			var why := ("camera keys on tiles that are not live: %s" % ", ".join(missing)) if not missing.is_empty() \
				else "queues %s" % city.core.info().queue
			return _fail("reel('stage'): the world round shot %s did not load in %d s (%s)" % [shot.get("id", "?"), int(LOAD_LIMIT_S), why])
		await get_tree().process_frame
	# stable: nothing queued for STABLE_FRAMES frames in a row (late building and vegetation attaches settle)
	var stable := 0
	while stable < STABLE_FRAMES:
		stable = stable + 1 if _world_settled(city) else 0
		if Time.get_ticks_msec() - t0 > LOAD_LIMIT_S * 1000.0:
			return _fail("reel('stage'): the world round shot %s never settled (queues %s)" % [shot.get("id", "?"), city.core.info().queue])
		await get_tree().process_frame
	if shot.get("matte") is Dictionary:
		_start_matte(shot.matte)
	phase = "staged"
	return _ok({"stage": [_stage_pt.x, _stage_pt.y, _stage_pt.z], "frames": _frames, "footageS": _tau_total,
		"loadMs": Time.get_ticks_msec() - t0, "tiles": city.core.live_ids().size()})


var _matte_keep: Array = []
var _matte_white: StandardMaterial3D = null
var _matte_black: StandardMaterial3D = null
## Names of effect nodes the matte hides (street lamp halos, the heat shimmer quad).
const MATTE_HIDE := ["Halos", "HeatShimmer"]


func _start_matte(m: Dictionary) -> void:
	_matte_keep = m.get("keep", []) if m.get("keep") is Array else [str(m.get("keep", ""))]
	_matte_white = _flat(Color.WHITE)
	_matte_black = _flat(Color.BLACK)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	_cam.environment = env
	_attrs = CameraAttributesPractical.new() # exposure 1; _apply_dof writes to this one
	_cam.attributes = _attrs
	_matte_walk(get_tree().root)
	if not get_tree().node_added.is_connected(_matte_node):
		get_tree().node_added.connect(_matte_node)


static func _flat(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = c
	m.disable_fog = true
	return m


func _matte_walk(n: Node) -> void:
	_matte_node(n)
	for c in n.get_children():
		_matte_walk(c)


func _matte_node(n: Node) -> void:
	if n is GPUParticles3D or n is CPUParticles3D or n is Decal or n is FogVolume or str(n.name) in MATTE_HIDE:
		(n as Node3D).visible = false
	elif n is GeometryInstance3D:
		(n as GeometryInstance3D).material_override = _matte_white if _matte_kept(n) else _matte_black


func _matte_kept(n: Node) -> bool:
	var p := n
	while p != null:
		var nm := str(p.name)
		for k: Variant in _matte_keep:
			if str(k) != "" and nm.begins_with(str(k)):
				return true
		p = p.get_parent()
	return false


func _world_settled(city: Node) -> bool:
	if not city.core.ring_ready():
		return false
	var q: Dictionary = city.core.info().queue
	if int(q.reading) + int(q.waiting) + int(q.attach) > 0:
		return false
	if city.buildings != null and city.buildings.rooms_pending(true):
		return false
	return city.landmarks == null or not city.landmarks.has_method("ready_within") or city.landmarks.ready_within(_stage_pt, 1800.0)


## The shot's stage point: `stage` [x, z] or [x, y, z], else the middle of its camera and look points (on the ground).
func _stage_point() -> Vector3:
	var s: Variant = shot.get("stage")
	if s is Array and (s as Array).size() == 2:
		return Vector3(float(s[0]), 0.0, float(s[1]))
	if s is Array and (s as Array).size() == 3:
		return Vector3(float(s[0]), float(s[1]), float(s[2]))
	var acc := Vector3.ZERO
	for k: Dictionary in _keys:
		acc += (k.pos as Vector3) + (k.look as Vector3)
	acc /= float(_keys.size() * 2)
	return Vector3(acc.x, 0.0, acc.z)


func _make_camera() -> void:
	if _cam != null and is_instance_valid(_cam):
		_cam.queue_free()
	var scene := get_tree().current_scene
	var game_cam := get_viewport().get_camera_3d()
	_cam = Camera3D.new()
	_cam.name = "ReelCamera"
	_cam.near = float(shot.get("near", 0.05))
	_cam.far = float(shot.get("far", game_cam.far if game_cam != null else 8000.0))
	_attrs = CameraAttributesPractical.new()
	_cam.attributes = _attrs
	scene.add_child(_cam)
	_cam.make_current()
	_fov0 = float(_keys[0].fov)
	_d0 = (_keys[0].look as Vector3).distance_to(_keys[0].pos)


## Render quality above live play where it is cheap: MSAA (or TAA), soft shadow filter high, longer sun shadows with
## four splits, finer mesh LOD, high quality depth of field.
func _apply_quality() -> void:
	var vp := get_viewport()
	var msaa := int(_quality.get("msaa", 4))
	vp.msaa_3d = Viewport.MSAA_8X if msaa >= 8 else (Viewport.MSAA_4X if msaa >= 4 else (Viewport.MSAA_2X if msaa >= 2 else Viewport.MSAA_DISABLED))
	vp.use_taa = bool(_quality.get("taa", false))
	vp.mesh_lod_threshold = float(_quality.get("lod", 0.5))
	# through the look, which skips the call when the quality is already set (P2-267)
	load("res://render/styles/stylised_b.gd").set_shadow_quality(RenderingServer.SHADOW_QUALITY_SOFT_HIGH)
	RenderingServer.positional_soft_shadow_filter_set_quality(RenderingServer.SHADOW_QUALITY_SOFT_HIGH)
	RenderingServer.camera_attributes_set_dof_blur_quality(RenderingServer.DOF_BLUR_QUALITY_HIGH, true)
	RenderingServer.camera_attributes_set_dof_blur_bokeh_shape(RenderingServer.DOF_BOKEH_CIRCLE)
	load("res://render/styles/stylised_b.gd").set_shadow_atlas(8192)
	_apply_sun()
	_apply_haze()


## shot.haze scales the look's fog (distance and volumetric) for this shot: a high drone or top view looks through far
## more air than live play does (re-applied after a relight changes the fog).
var _haze_set := {}


func _apply_haze() -> void:
	var haze := float(shot.get("haze", 1.0))
	if is_equal_approx(haze, 1.0):
		return
	var env: Environment = get_viewport().world_3d.environment if get_viewport().world_3d != null else null
	if env == null:
		var we := get_tree().current_scene.find_children("*", "WorldEnvironment", true, false)
		env = (we[0] as WorldEnvironment).environment if not we.is_empty() else null
	if env == null:
		return
	for prop: String in ["fog_density", "volumetric_fog_density"]:
		var v := float(env.get(prop))
		if not is_equal_approx(v, float(_haze_set.get(prop, -1.0))):
			_haze_set[prop] = v * haze
			env.set(prop, v * haze)


## The sun's shadow reach: the live game keeps it short (80 m, the lean path); a reel sees further (re-applied every
## frame because a relight sets the sun up again).
func _apply_sun() -> void:
	var reach := float(_quality.get("shadow_m", 320.0))
	for n: Node in get_tree().current_scene.find_children("*", "DirectionalLight3D", true, false):
		var sun := n as DirectionalLight3D
		if not sun.shadow_enabled:
			continue
		if sun.directional_shadow_max_distance < reach:
			sun.directional_shadow_max_distance = reach
			sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
			sun.directional_shadow_blend_splits = true


# ---------------------------------------------------------------- playing


func play() -> Dictionary:
	if phase != "staged":
		return _fail("reel('play'): stage a shot first (phase %s)" % phase)
	_i = 0
	_tau = 0.0
	phase = "marker_in"
	return _ok({"frames": _frames})


func _process(_delta: float) -> void:
	match phase:
		"marker_in":
			_hide_overlays() # anything added to the hud group since staging
			_show_marker(true)
			if _clock().paused:
				_clock().hold({"release": true})
			_frame_pose()
			phase = "playing"
		"playing":
			_show_marker(false)
			_frame_pose()
			_i += 1
			_tau += ReelPath.speed_at(_speed, _i / FPS) / FPS
			if _i >= _frames:
				phase = "marker_out"
		"marker_out":
			_show_marker(true)
			phase = "finish"
		"finish":
			_show_marker(false)
			if not _speed.is_empty():
				_clock().set_scale(1.0)
			result = {"id": shot.get("id", ""), "frames": _frames, "inside": _inside, "insideCount": _inside.size(),
				"minClearM": _min_clear if _min_clear < INF else -1.0, "footageS": _tau_total,
				"processFrame": Engine.get_process_frames()}
			phase = "done"
			drawing = false
			if get_tree().node_added.is_connected(_matte_node):
				get_tree().node_added.disconnect(_matte_node)
			_events().emit_event("reel:end", result)


func _frame_pose() -> void:
	if not _speed.is_empty():
		_clock().set_scale(ReelPath.speed_at(_speed, _i / FPS))
	var u := _tau / maxf(_tau_total, 1e-6)
	if _is_still():
		_still.apply(clampf(u, 0.0, 1.0), _i / FPS)
		return
	_apply_pose(u)
	if phase == "playing":
		_check_geometry(_i)


## The camera at normalised shot time u (0..1 of the footage time): keys, easing, dolly zoom, shake, focus, hour.
func _apply_pose(u: float) -> void:
	var k0: float = _keys[0].t
	var k1: float = _keys[_keys.size() - 1].t
	var t := k0 + ReelPath.ease_t(u, _ease) * (k1 - k0)
	var p := ReelPath.sample(_keys, t)
	var pos: Vector3 = p.pos
	var look: Vector3 = p.look
	var b := ReelPath.look_basis(pos, look, p.roll)
	var sh: Variant = shot.get("shake")
	if sh is Dictionary:
		var s := ReelPath.shake(u * _tau_total, int(sh.get("seed", 3)), float(sh.get("amp_deg", 0.25)), float(sh.get("freq_hz", 0.7)))
		b = b * Basis.from_euler(Vector3(deg_to_rad(s.x), deg_to_rad(s.y), deg_to_rad(s.z)))
	_cam.global_transform = Transform3D(b, pos)
	var fov: float = p.fov
	if bool(shot.get("dolly_zoom", false)) or str(shot.get("motion", "")) == "dolly_zoom":
		fov = ReelPath.dolly_fov(_fov0, _d0, pos.distance_to(look))
	_cam.fov = clampf(fov, 2.0, 150.0)
	_apply_dof(float(p.focus_m))
	if _hour_keys and float(p.hour) >= 0.0:
		_day().set_time({"hour": float(p.hour), "pin": true})
		_apply_sun()
		_apply_haze()


func _apply_dof(focus_from_keys: float) -> void:
	var d: Dictionary = shot.get("dof", {}) if shot.get("dof") is Dictionary else {}
	var focus := focus_from_keys if focus_from_keys > 0.0 else float(d.get("focus_m", -1.0))
	var on := bool(d.get("on", focus_from_keys > 0.0)) and focus > 0.0
	_attrs.dof_blur_far_enabled = on
	_attrs.dof_blur_near_enabled = on
	if not on:
		return
	var z := ReelPath.dof(focus, float(d.get("aperture", 2.8)))
	_attrs.dof_blur_near_distance = z.near_m
	_attrs.dof_blur_near_transition = z.near_trans_m
	_attrs.dof_blur_far_distance = z.far_m
	_attrs.dof_blur_far_transition = z.far_trans_m
	_attrs.dof_blur_amount = z.amount


## Inside geometry: a 0.2 m sphere touching a world collider, a camera under the ground (a ray up hits, a ray down
## does not), or enclosed (rays up and in four directions all hit within 25 m: inside a building shell).
func _check_geometry(frame: int) -> void:
	var space := get_viewport().world_3d.direct_space_state
	if space == null:
		return
	var pos := _cam.global_position
	var why := ""
	var q := PhysicsShapeQueryParameters3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = 0.2
	q.shape = sphere
	q.transform = Transform3D(Basis(), pos)
	q.collision_mask = 1
	if not space.intersect_shape(q, 1).is_empty():
		why = "touching"
	var up := _ray(space, pos, pos + Vector3(0, 400, 0))
	var down := _ray(space, pos, pos + Vector3(0, -1500, 0))
	if not down.is_empty():
		_min_clear = minf(_min_clear, pos.y - (down.position as Vector3).y)
	if why == "" and not up.is_empty() and down.is_empty():
		why = "underground"
	if why == "" and not up.is_empty() and pos.distance_to(up.position) < 25.0:
		var closed := true
		for d: Vector3 in [Vector3.RIGHT, Vector3.LEFT, Vector3.FORWARD, Vector3.BACK]:
			if _ray(space, pos, pos + d * 25.0).is_empty():
				closed = false
				break
		if closed:
			why = "enclosed"
	if why == "":
		why = _inside_vehicle(pos)
	if why != "" and _inside.size() < 40:
		_inside.append({"frame": frame, "t": snappedf(frame / FPS, 0.001), "why": why, "pos": [pos.x, pos.y, pos.z]})


## Traffic bodies have no colliders: a camera that overtakes a scooter would film its insides. "vehicle" when the
## camera (with 0.15 m to spare) is inside a visible agent's box (half length and width from traffic.gd, 2.4 m tall,
## 3.6 m for anything over 8 m long).
func _inside_vehicle(pos: Vector3) -> String:
	var city := get_tree().get_first_node_in_group("world_stream")
	if city == null or city.get("traffic") == null:
		return ""
	for a: Dictionary in city.traffic.agents:
		var n: Variant = a.get("node")
		if not is_instance_valid(n) or not (n as Node3D).visible:
			continue
		var lp := (n as Node3D).global_transform.affine_inverse() * pos
		var tall := 3.6 if float(a.hl) > 4.0 else 2.4
		if absf(lp.x) <= float(a.hw) + 0.15 and absf(lp.z) <= float(a.hl) + 0.15 and lp.y >= -0.3 and lp.y <= tall:
			return "vehicle"
	return ""


func _ray(space: PhysicsDirectSpaceState3D, from: Vector3, to: Vector3) -> Dictionary:
	var rq := PhysicsRayQueryParameters3D.create(from, to, 1)
	rq.hit_back_faces = true
	return space.intersect_ray(rq)


# ---------------------------------------------------------------- still shots (image and drawing animator)


func _is_still() -> bool:
	var kind := str(shot.get("kind", ""))
	return kind == "image" or kind == "draw" or (shot.get("image") is String and str(shot.image) != "")


## A still image as a shot (reel_still.gd builds the 2D layer and moves it): no 3D drawn.
func _stage_still(size: Vector2i) -> Dictionary:
	var st: RefCounted = ReelStill.new()
	var err: String = st.build(shot, size, self)
	if err != "":
		return _fail("reel('stage'): %s" % err)
	get_viewport().disable_3d = true
	_still = st
	st.apply(0.0, 0.0)
	for k in 3:
		await get_tree().process_frame
	phase = "staged"
	return _ok({"stage": null, "frames": _frames, "footageS": _tau_total, "loadMs": 0, "image": st.image_size})


# ---------------------------------------------------------------- screen and overlays


## The root viewport renders at `size` whatever the window is (a 1080x1920 window does not fit this Mac's displays):
## content scale mode viewport with the aspect ignored, so Movie Maker records exactly `size`.
func _set_screen(size: Vector2i) -> void:
	var win := get_window()
	win.content_scale_mode = Window.CONTENT_SCALE_MODE_VIEWPORT
	win.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_IGNORE
	win.content_scale_size = size


func _hide_overlays() -> void:
	for g: String in ["hud", "debug_overlay"]:
		for node in get_tree().get_nodes_in_group(g):
			if "visible" in node:
				node.visible = false


## The marker layer: always visible, shown and hidden by its alpha. The parked window is drawn by hand inside the
## debug server's _process (forced draw), before the frame's deferred canvas redraws run, so a control that turns
## visible (or changes size) shows one frame late; a modulate change reaches the renderer at once. Sized by hand: a
## full-rect anchor is laid out only after the first frame.
func _make_marker(size: Vector2i) -> void:
	if _marker != null and is_instance_valid(_marker):
		_marker.queue_free()
	_marker = CanvasLayer.new()
	_marker.name = "ReelMarker"
	_marker.layer = 127
	var r := ColorRect.new()
	r.color = MARKER
	r.position = Vector2.ZERO
	r.size = Vector2(size) + Vector2(8, 8)
	r.modulate.a = 0.0
	_marker.add_child(r)
	add_child(_marker)
	_marker_rect = r


func _show_marker(on: bool) -> void:
	_marker_rect.modulate.a = 1.0 if on else 0.0


static func _ok(r: Variant) -> Dictionary:
	return {"ok": true, "result": r}


static func _fail(e: String) -> Dictionary:
	return {"ok": false, "error": e}


func _clock() -> Node:
	return get_node("/root/SimClock")


func _day() -> Node:
	return get_node("/root/DayClock")


func _events() -> Node:
	return get_node("/root/GameEvents")
