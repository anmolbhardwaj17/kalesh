## The reel camera rig (P2-107): the debug hook reel(cmd, opts) of docs/GAME_HOOKS.md (stage, play, status), driven by
## harness/cine/plates.mjs (CLI: reel.mjs plates), which renders each storyboard shot (harness/design/REELS.md "The shot file") with
## Movie Maker at a fixed 60 fps. A child of the debug server, made on first use; never loaded in a normal game.
## Staging hides the HUD and overlays, renders the root viewport at the shot size, raises the render quality, stands
## the (hidden) player at the stage point with seeded traffic, holds the sim and waits for the world round it. Play
## draws a magenta marker frame, the shot one frame per drawn frame, a second marker, then the event `reel:end`. Every
## shot frame checks the camera against the world colliders and the traffic bodies: the plate render fails on any.
## The camera itself is the cine core (P2-487, docs/ARCHITECTURE.md "Cine core"): the shot spec of game/cine/shot.gd
## played frame by frame by game/cine/cine_camera.gd, the render quality of game/cine/cine_look.gd. This rig keeps the
## staging, the marker frames and the collider checks; still shots are reel_still.gd, the holdout matte (P2-119, `matte`
## {keep: [node name prefixes]}) reel_matte.gd, the hand drawn frames reel_drawer.gd.
extends Node

const CamPath := preload("res://cine/cam_path.gd")
const Shot := preload("res://cine/shot.gd")
const CineCamera := preload("res://cine/cine_camera.gd")
const CineLook := preload("res://cine/cine_look.gd")
const ReelMatte := preload("res://debug/reel_matte.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
## The default render rate. A motion blur plate (P2-490, harness/cine/plates.mjs) stages with {fps: 240}: Movie Maker
## writes 240 frames a second and the sim steps once per frame (SimClock.set_rate), so moving cars and people blur too.
const FPS := 60.0
## Marker frames bracket the shot in the movie file: harness/cine/plates.mjs finds them by colour and keeps the frames between.
const MARKER := Color(1.0, 0.0, 1.0)
const LOAD_LIMIT_S := 150.0
const STABLE_FRAMES := 20
const ReelStill := preload("res://debug/reel_still.gd")
const ReelScout := preload("res://debug/reel_scout.gd")

var phase := "idle"
var shot: Dictionary = {}
var result: Dictionary = {}
var _spec: Dictionary = {}
var _keys: Array = []
var _frames := 0
var _i := 0
var _tau := 0.0
var _tau_total := 0.0
var _speed: Array = []
var _cine: Node = null
var _matte: RefCounted = null
var _marker: CanvasLayer = null
var _marker_rect: ColorRect = null
var _still: RefCounted = null
var _inside: Array = []
var _min_clear := INF
var _hour_keys := false
var _quality: Dictionary = {}
var _stage_pt := Vector3.ZERO
## The render rate of the staged shot (stage {fps}, default FPS).
var _fps := FPS


## True while a shot is staged or playing: the rig draws every frame itself, last in the frame (ReelDrawer), and the
## debug server's own forced draw stands down. The debug server forces a draw only after 3 frames with no real draw,
## so a frame after a real draw of the hidden window was recorded stale (a repeated movie frame, seen in the first
## sample: a marker on two frames).
var drawing := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	# before the game's other _process work; the picture is drawn by ReelDrawer after everything else
	process_priority = -200
	var drawer: Node = load("res://debug/reel_drawer.gd").new()
	drawer.name = "ReelDrawer"
	drawer.rig = self
	add_child(drawer)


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
		"scout":
			# P2-489: stills and framing numbers at the camera keys of the staged shot (reel_scout.gd)
			if phase != "staged" or ReelStill.is_still(shot):
				return _fail("reel('scout'): stage a game shot first (phase %s)" % phase)
			return await ReelScout.new().run(self, o)
	return _fail("reel(cmd): unknown cmd %s (stage, play, status, scout)" % cmd)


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
	_fps = clampf(float(o.get("fps", FPS)), 1.0, 960.0)
	# the game's sound as a stem (P2-490): a harness run mutes Master (--verify), but under Movie Maker the audio goes
	# only into the movie file (dummy driver), so the bus is opened for the recording and never reaches the speakers
	if bool(o.get("sound", false)) and OS.has_feature("movie"):
		AudioServer.set_bus_mute(0, false)
	_frames = maxi(1, int(round(float(shot.get("duration_s", 2.0)) * _fps)))
	_spec = Shot.spec(shot)
	_speed = _spec.speed # a cut_in "ramp" with no speed keys ramps into the shot: fast, settling to real time
	_tau_total = CamPath.footage_time(_speed, _frames, _fps)
	if ReelStill.is_still(shot):
		return await _stage_still(size)
	return await _stage_world()


func _stage_world() -> Dictionary:
	_keys = _spec.keys
	if _keys.is_empty():
		return _fail("reel('stage'): shot %s has no camera keys with pos" % shot.get("id", "?"))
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
	_cine.on_hour = _on_hour if _hour_keys else Callable()
	CineLook.apply_quality(get_viewport(), get_tree().current_scene, _quality, float(shot.get("haze", 1.0)), _haze_set)
	_cine.apply(0.0, 0.0)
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
	if bool(shot.get("ground_rel", false)):
		_ground_keys()
	if shot.get("matte") is Dictionary:
		_matte = ReelMatte.new()
		_matte.start(shot.matte, _cine, get_tree())
	phase = "staged"
	return _ok({"stage": [_stage_pt.x, _stage_pt.y, _stage_pt.z], "frames": _frames, "footageS": _tau_total,
		"loadMs": Time.get_ticks_msec() - t0, "tiles": city.core.live_ids().size()})


## A shot with `ground_rel` true (P2-489: a fixed board view, eye 1.7 m over the street) gives each key's pos and
## look heights over the ground under them: the loaded world's colliders lift them once the world is in.
func _ground_keys() -> void:
	var space := get_viewport().world_3d.direct_space_state
	for k: Dictionary in _keys:
		for f: String in ["pos", "look"]:
			var p: Vector3 = k[f]
			var hit := _ray(space, Vector3(p.x, 3000.0, p.z), Vector3(p.x, -500.0, p.z))
			if not hit.is_empty():
				k[f] = Vector3(p.x, (hit.position as Vector3).y + p.y, p.z)
	_make_camera()
	_cine.apply(0.0, 0.0)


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
	if _cine == null:
		_cine = CineCamera.new()
		_cine.name = "Cine"
		add_child(_cine)
	_cine.setup(_spec, get_tree().current_scene, get_viewport().get_camera_3d(), "ReelCamera")


var _haze_set := {}


## Hour keys pin the day clock; a relight sets the sun and the fog up again, so the shot's reach and haze go back on.
func _on_hour(h: float) -> void:
	get_node("/root/DayClock").set_time({"hour": h, "pin": true})
	CineLook.apply_sun(get_tree().current_scene, float(_quality.get("shadow_m", 320.0)))
	CineLook.apply_haze(get_viewport(), get_tree().current_scene, float(shot.get("haze", 1.0)), _haze_set)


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
			_clock().set_rate(_fps) # one sim tick per rendered frame (60 for a plain plate)
			if _clock().paused:
				_clock().hold({"release": true})
			_frame_pose()
			phase = "playing"
		"playing":
			_show_marker(false)
			_frame_pose()
			_i += 1
			_tau += CamPath.speed_at(_speed, _i / _fps) / _fps
			if _i >= _frames:
				phase = "marker_out"
		"marker_out":
			_show_marker(true)
			phase = "finish"
		"finish":
			_show_marker(false)
			if not _speed.is_empty():
				_clock().set_scale(1.0)
			_clock().set_rate(60.0)
			result = {"id": shot.get("id", ""), "frames": _frames, "inside": _inside, "insideCount": _inside.size(),
				"minClearM": _min_clear if _min_clear < INF else -1.0, "footageS": _tau_total, "fps": _fps,
				"processFrame": Engine.get_process_frames()}
			phase = "done"
			drawing = false
			if _matte != null:
				_matte.stop()
				_matte = null
			_events().emit_event("reel:end", result)


func _frame_pose() -> void:
	if not _speed.is_empty():
		_clock().set_scale(CamPath.speed_at(_speed, _i / _fps))
	var u := _tau / maxf(_tau_total, 1e-6)
	if ReelStill.is_still(shot):
		_still.apply(clampf(u, 0.0, 1.0), _i / _fps)
		return
	_cine.apply(u, u * _tau_total) # the camera at shot time u (0..1 of the footage time)
	if phase == "playing":
		_check_geometry(_i)


## Inside geometry: a 0.2 m sphere touching a world collider, a camera under the ground (a ray up hits, a ray down
## does not), or enclosed (rays up and in four directions all hit within 25 m: inside a building shell).
func _check_geometry(frame: int) -> void:
	var space := get_viewport().world_3d.direct_space_state
	if space == null:
		return
	var pos: Vector3 = _cine.camera.global_position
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
		_inside.append({"frame": frame, "t": snappedf(frame / _fps, 0.001), "why": why, "pos": [pos.x, pos.y, pos.z]})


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


func _events() -> Node:
	return get_node("/root/GameEvents")
