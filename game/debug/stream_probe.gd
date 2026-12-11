## Debug probes of the streamed city for the harness: the hook stream(cmd, opts) of docs/GAME_HOOKS.md. A child of the
## debug server, made on its first call, so a game without --debug (or a run that never asks) does not load it.
##   info                         the city's state (state().world) plus the path, the systems and the queue's worst steps,
##                                and `baked` (P2-553): the baked store's hits and builds per library since the start
##   path {points, speedKmh, loop}  moves the player along a polyline of world points [x, y, z] at a constant speed on
##                                the sim tick (a scripted drive for perf and memory scenarios: the V2 vehicle is frozen
##                                and carried along it, vehicle.gd carry()). {stop: true} ends it and stands it there
##   record {on, skipS}           starts a recording of every drawn frame (frame time, the core's work, attach steps);
##                                {on: false} stops it, answers the numbers and frees the buffers; {} answers them so far
##   layers {hide: [names], show: [names]}  P1-026: hides or shows the drawn meshes of a streaming system by its name
##                                (`ground_roads`, `buildings`) on every live tile, for GPU ablation runs; only for a
##                                player that stands still (a tile that streams in later is drawn). {} lists the counts
##   probe {x, z, y}              the collider under a point (a ray down) against the drawn surface there (the tile
##                                files' own triangles, paint, water and deck undersides left out)
##   mem                          engine object counts, static and process memory, tiles held
##   holes {on}                   P2-200: the hole watch (hole_watch.gd): every drawn frame a ray down at the followed
##                                point and the fly camera; {on: true} starts, {} answers so far, {on: false} stops
##   precision {x, z, distM, ...}  P2-200: 32 bit vertex error and jitter at a far place (precision_probe.gd)
##   lamps {lights, decals, halos, glow}  P2-075: the street lamp night rig A/B (street_lamps.gd set_ab): the real light
##                                cap (0 to 24) and the decals, halos and street glow on or off; {} answers the stats
##   busy {ms, tasks}             P2-696: `tasks` (32) low priority worker pool tasks that end `ms` from now (pool_hog.gd):
##                                the pool's low priority threads held, as a loaded machine held them (a test fault)
## It reads the game and moves the player the way a staging hook may; it changes nothing in the streaming code.
extends Node

const Stats := preload("res://debug/perf_stats.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const StreamLayers := preload("res://debug/stream_layers.gd")
const PoolHog := preload("res://debug/pool_hog.gd")
## Drawn meshes that are not a surface to stand on (the bake leaves them out of the colliders too).
const NOT_GROUND := ["marking", "water", "underside"]
## The heading of a scripted drive looks this far along the path.
const LOOK_M := 8.0
const MB := 1048576.0

var _pts := PackedVector3Array()
var _cum: Array[float] = []
var _length := 0.0
var _s := 0.0
var _seg := 0
var _speed := 0.0
var _loop := false
var _laps := 0
var _running := false
var _rec := false
var _rec_sim0 := 0.0
var _rec_skip := 2.0
var _last_usec := 0
var _frame: Array[float] = []
var _sim: Array[float] = []
var _core: Array[float] = []
var _attach: Array[float] = []
var _calls: Array[float] = []
## Per frame: the scripts' process time and the viewport's render CPU time, to say what a long frame was made of.
var _proc: Array[float] = []
var _render: Array[float] = []
## Per frame: Performance TIME_PHYSICS_PROCESS (the monitor refreshes about once a second, so read it as a mean).
var _phys: Array[float] = []
## P2-226, per frame from the frame probe pair (frame_probe.gd, true per frame), the interval from the last drawn frame
## to this one cut into: tail (the rest of the last frame's logic after its draw: a forced draw runs inside the logic),
## between (from the last logic end to this frame's first physics or process callback: deferred calls, the delete
## queue, Godot's idle sleep of a window that cannot draw, OS events), logic (to this frame's draw, or to its logic end
## for a real draw) and draw (to the draw end: the forced draw itself, or for a real draw the deferred calls, the delete
## queue and the render server's sync, draw and present); the physics steps and the tiles that left the set.
var _tail: Array[float] = []
var _between: Array[float] = []
var _logic: Array[float] = []
var _draw: Array[float] = []
var _steps: Array[int] = []
var _gone: Array[int] = []
## Per frame: process frames since the last drawn frame, frames drawn by hand by the debug server (a parked or covered
## window, debug_server.gd _keep_drawing) and real draws (Engine frames drawn).
var _procs: Array[int] = []
var _forced: Array[int] = []
var _real: Array[int] = []
var _procs_last := 0
## Per frame: the viewport's GPU time (always 0 on Metal in Godot 4.7: no timestamp queries) and the render pipelines
## compiled since the frame before (every kind), to tell a long draw from a first sight compile (P2-226, P2-228).
var _gpu: Array[float] = []
var _pipes: Array[int] = []
var _pipes_last := 0
var _pipes0 := 0
## P2-228: video memory (MB) at each frame over 20 ms and its change since the frame before, keyed by the frame's index,
## to tell an upload burst (textures, buffers) from a pipeline compile or another GPU user.
var _vmem_long := {}
var _vmem_last := 0.0
var _forced_last := 0
var _real_last := 0
var _step_n := 0
var _gone_last := 0
var _fprobe: Node = null
var _chunks_max := 0
var _chunk_frames := 0
var _mesh_frames := 0
var _mixed := 0
var _burst := 0
var _held_max := 0
## (P2-553) the most tile file bytes held in any recorded frame
var _held_bytes_max := 0
var _live_max := 0
var _totals0 := {}


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	get_node("/root/SimClock").sim_tick.connect(_tick)
	RenderingServer.frame_post_draw.connect(_after_draw)
	get_tree().physics_frame.connect(_on_physics_frame)


func _on_physics_frame() -> void:
	_step_n += 1


func _exit_tree() -> void:
	if RenderingServer.frame_post_draw.is_connected(_after_draw):
		RenderingServer.frame_post_draw.disconnect(_after_draw)
	if get_tree().physics_frame.is_connected(_on_physics_frame):
		get_tree().physics_frame.disconnect(_on_physics_frame)


## The hook: {ok, result} or {ok = false, error}.
func hook(a: Array) -> Dictionary:
	var city := get_tree().get_first_node_in_group("world_stream")
	var cmd := str(a[0]) if a.size() > 0 else "info"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	# P2-155: the layers A/B also works in a scene with no streamed city (the props test street): on the scene itself
	if city == null and cmd == "layers" and get_tree().current_scene != null:
		return {"ok": true, "result": StreamLayers.apply(get_tree().current_scene, o)}
	if city == null:
		return {"ok": false, "error": "stream: no streamed city in this scene (start the game with --tiles=test or --tiles=full)"}
	match cmd:
		"info":
			var out: Dictionary = city.info()
			out["path"] = _path_state()
			out["worstStepMs"] = city.core.queue.worst_ms
			out["stepMs"] = city.core.queue.cost_stats()  # (P2-1190) p50, p95 and max of the last 256 steps per system and op
			out["prepareUs"] = city.core.prepare_us  # (P2-1190) the worker threads' prepare time per system, summed over the tiles read
			out["tilesRead"] = int(city.core.totals.read)
			out["overBudget"] = city.core.queue.over
			out["focus"] = [city.core.focus.x, city.core.focus.y, city.core.focus.z]
			out["speed"] = city.core.speed
			# (P2-553) the baked store's reads and builds per library so far (baked_libs.gd info: hit, miss, built...)
			out["baked"] = load("res://world/baked/baked_libs.gd").info()
			return {"ok": true, "result": out}
		"path":
			return _path(o)
		"record":
			if o.has("on") and bool(o.on):
				_record_start(city, float(o.get("skipS", 2.0)))
				return {"ok": true, "result": {"recording": true}}
			var res := _record_stats(city)
			if o.has("on"):
				_rec = false
				# P2-228: free the per frame buffers once the numbers are out (19 arrays, about 0.8 KB a frame: a 200 s fly
				# pass held 19 MB until the next start, which a memory check right after read as the game's growth)
				_record_clear()
			return {"ok": true, "result": res}
		"probe":
			if not (o.get("x") is float or o.get("x") is int) or not (o.get("z") is float or o.get("z") is int):
				return {"ok": false, "error": "stream(probe, {x, z, y}): x and z must be numbers (world metres)"}
			return {"ok": true, "result": _probe(city, float(o.x), float(o.z), float(o.y) if o.get("y") is float or o.get("y") is int else NAN)}
		"mem":
			return {"ok": true, "result": _mem(city)}
		"holes":
			# P2-200: the hole watch (game/debug/hole_watch.gd)
			var hw := get_node_or_null("HoleWatch")
			if hw == null:
				hw = load("res://debug/hole_watch.gd").new()
				hw.name = "HoleWatch"
				add_child(hw)
			if o.has("on") and bool(o.on):
				var edge := PackedVector2Array()
				for q: Variant in o.get("inside", []):
					if q is Array and (q as Array).size() == 2:
						edge.append(Vector2(float(q[0]), float(q[1])))
				hw.start(edge)
			var res: Dictionary = hw.stats()
			if o.has("on") and not bool(o.on):
				hw.on = false
				res["on"] = false
			return {"ok": true, "result": res}
		"precision":
			if not (o.get("x") is float or o.get("x") is int) or not (o.get("z") is float or o.get("z") is int):
				return {"ok": false, "error": "stream(precision, {x, z}): x and z must be numbers (world metres)"}
			var pr: Dictionary = load("res://debug/precision_probe.gd").measure(city, float(o.x), float(o.z), o)
			if pr.has("error"):
				return {"ok": false, "error": pr.error}
			return {"ok": true, "result": pr}
		"layers":
			return {"ok": true, "result": StreamLayers.apply(city, o)}
		"shadow":
			# P2-265: the sun's shadow filter and atlas for an in-session cost A/B ({quality: RenderingServer
			# ShadowQuality, atlas: texels a side}; -1 or left out keeps it); through stylised_b's set-once guards
			var SB: GDScript = load("res://render/styles/stylised_b.gd")
			if o.has("quality") and int(o.quality) >= 0:
				SB.set_shadow_quality(int(o.quality))
			if o.has("atlas") and int(o.atlas) > 0:
				SB.set_shadow_atlas(int(o.atlas))
			# (P2-436 round 2) and the sun's shadow distance (m) and split shares ([3 numbers]) on the scene's suns
			var res_sh := {"quality": SB._shadow_q, "atlas": SB._shadow_atlas}
			if (o.has("distance") or o.has("splits")) and get_tree().current_scene != null:
				for n: Node in get_tree().current_scene.find_children("*", "DirectionalLight3D", true, false):
					var sun := n as DirectionalLight3D
					if o.has("distance") and float(o.distance) > 0.0:
						sun.directional_shadow_max_distance = float(o.distance)
					if o.has("splits") and typeof(o.splits) == TYPE_ARRAY and (o.splits as Array).size() == 3:
						sun.directional_shadow_split_1 = float(o.splits[0])
						sun.directional_shadow_split_2 = float(o.splits[1])
						sun.directional_shadow_split_3 = float(o.splits[2])
					res_sh["distance"] = sun.directional_shadow_max_distance
					res_sh["splits"] = [sun.directional_shadow_split_1, sun.directional_shadow_split_2, sun.directional_shadow_split_3]
			return {"ok": true, "result": res_sh}
		"dressing":
			# P2-301: the street props' shadow rule for the golden audit's before and after count ({shadowRule: near or
			# big}, dressing.gd set_shadow_rule); answers the near shadow count under it
			var dr: Variant = city.get("dressing")
			if dr == null:
				return {"ok": false, "error": "stream(dressing): this city has no street dressing"}
			# P2-772: {stalls: {at: [x, z], r}} lists the stalls there (kind drawn now, x, z, yaw) and whether they are shut
			# P2-780: {lights: true} lists the pool lights lit now ([x, y, z, energy, range], dressing.gd lit_heads)
			if o.has("lights"):
				return {"ok": true, "result": {"lit": dr.lit_heads()}}
			if o.has("stalls"):
				var st: Dictionary = o.stalls
				var at: Array = st.get("at", [0.0, 0.0])
				return {"ok": true, "result": {"shut": dr.stalls_shut(), "spots": dr.vendor_spots().size(), "stalls": dr.stalls_near(Vector2(float(at[0]), float(at[1])), float(st.get("r", 60.0)))}}
			return {"ok": true, "result": dr.set_shadow_rule(str(o.get("shadowRule", "near")))}
		"lamps":
			var lamps: Node = null
			if get_tree().current_scene != null:
				lamps = get_tree().current_scene.find_child("StreetLamps", true, false)
			if lamps == null or not lamps.has_method("set_ab"):
				return {"ok": false, "error": "stream(lamps): no street lamps in this scene (the stylised B look of the city makes them)"}
			return {"ok": true, "result": lamps.set_ab(o)}
		"busy":
			# P2-696: holds the pool's low priority threads for `ms` (pool_hog.gd), the repro of a loaded machine
			return {"ok": true, "result": PoolHog.hold(float(o.get("ms", 0.0)), int(o.get("tasks", 32)))}
	return {"ok": false, "error": "stream(cmd, opts): unknown cmd '%s' (info, path, record, probe, mem, holes, precision, layers, lamps, shadow, dressing, busy)" % cmd}


# ---------------------------------------------------------------- the scripted drive


func _path(o: Dictionary) -> Dictionary:
	if o.get("stop", false):
		var was := _running
		_running = false
		if was:
			_place()
		return {"ok": true, "result": _path_state()}
	var list: Variant = o.get("points")
	var kmh: Variant = o.get("speedKmh")
	if not (list is Array) or (list as Array).size() < 2 or not (kmh is float or kmh is int) or float(kmh) <= 0.0:
		return {"ok": false, "error": "stream(path, {points, speedKmh, loop}): needs at least 2 points [x, y, z] and a speed over 0"}
	_pts = PackedVector3Array()
	_cum = [0.0]
	for q: Variant in list:
		if not (q is Array) or (q as Array).size() != 3:
			return {"ok": false, "error": "stream(path): every point is [x, y, z] in world metres"}
		var at := Vector3(float(q[0]), float(q[1]), float(q[2]))
		if _pts.size() > 0:
			_cum.append(_cum[-1] + _pts[-1].distance_to(at))
		_pts.append(at)
	_length = _cum[-1]
	_speed = float(kmh) / 3.6
	_loop = bool(o.get("loop", false))
	_s = 0.0
	_seg = 0
	_laps = 0
	_running = true
	_place()
	return {"ok": true, "result": _path_state()}


func _path_state() -> Dictionary:
	return {"running": _running, "s": _s, "lengthM": _length, "laps": _laps, "speedKmh": _speed * 3.6, "loop": _loop}


func _tick(dt: float) -> void:
	if not _running:
		return
	_s += _speed * dt
	if _s >= _length:
		if _loop:
			_s -= _length
			_seg = 0
			_laps += 1
		else:
			_s = _length
			_running = false
			get_node("/root/GameEvents").emit_event("stream:path_done", {"lengthM": _length})
	_place()


## The point of the path at distance s (the cursor only walks forward between laps).
func _at(s: float) -> Vector3:
	var i := _seg
	while i < _cum.size() - 2 and _cum[i + 1] < s:
		i += 1
	var span := _cum[i + 1] - _cum[i]
	return _pts[i].lerp(_pts[i + 1], clampf((s - _cum[i]) / span, 0.0, 1.0) if span > 0.0 else 0.0)


func _place() -> void:
	var car := get_tree().get_first_node_in_group("player") as Node3D
	if car == null:
		return
	var pos := _at(_s)
	while _seg < _cum.size() - 2 and _cum[_seg + 1] < _s:
		_seg += 1
	var to := _s + LOOK_M
	var ahead := _at(minf(to, _length))
	if _loop and to >= _length:
		# the look point is on the next lap: read it from the start of the path
		var keep := _seg
		_seg = 0
		ahead = _at(to - _length)
		_seg = keep
	var d := ahead - pos
	if car.has_method("carry"):
		# the V2 vehicle: frozen and moved along the path (a scripted drive, not physics)
		var h: float = atan2(d.x, -d.z) if d.length() > 0.01 else float(car.heading)
		if _running:
			car.carry(pos, h, _speed)
		else:
			# the path ended or was stopped: the vehicle stands there and is a physics body again
			car.ground_y = pos.y
			car.place(pos.x, pos.z, h)
	else:
		car.global_position = pos


# ---------------------------------------------------------------- the frame recording


func _record_start(city: Node, skip_s: float) -> void:
	RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)
	_record_clear()
	_procs_last = Engine.get_process_frames()
	_forced_last = int(get_parent().get("forced_draws")) if get_parent().get("forced_draws") != null else 0
	_real_last = Engine.get_frames_drawn()
	var perf := get_parent().get_node_or_null("DebugPerf")
	_fprobe = perf.get("_probe_start") if perf != null else null
	_gone_last = int(city.core.totals.gone)
	_step_n = 0
	_chunks_max = 0
	_chunk_frames = 0
	_mesh_frames = 0
	_mixed = 0
	_burst = 0
	_held_max = 0
	_held_bytes_max = 0
	_live_max = 0
	_rec_skip = skip_s
	_rec_sim0 = get_node("/root/SimClock").t
	_totals0 = (city.core.totals as Dictionary).duplicate()
	_last_usec = 0
	_vmem_last = float(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED)) / MB
	_pipes_last = _pipe_total()
	_pipes0 = _pipes_last
	_rec = true


## P2-228: the engine's pipeline compile monitors are running totals since boot (canvas, mesh, surface, draw and
## specialization), so a frame's compiles are the change of their sum.
static func _pipe_total() -> int:
	return int(Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_CANVAS) + Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_MESH)
		+ Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_SURFACE) + Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_DRAW)
		+ Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_SPECIALIZATION))


func _record_clear() -> void:
	for list: Array in [_frame, _sim, _core, _attach, _calls, _proc, _render, _phys, _tail, _between, _logic, _draw, _steps, _gone, _procs, _forced, _real, _gpu, _pipes]:
		list.clear()
	_vmem_long.clear()


func _after_draw() -> void:
	if not _rec:
		return
	var city := get_tree().get_first_node_in_group("world_stream")
	if city == null:
		return
	var now := Time.get_ticks_usec()
	if _last_usec > 0:
		var q: Dictionary = city.core.queue.frame
		_frame.append(float(now - _last_usec) / 1000.0)
		var vm := float(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED)) / MB
		if _frame[-1] > 20.0 and _vmem_long.size() < 200:
			_vmem_long[_frame.size() - 1] = {"videoMB": snappedf(vm, 0.1), "videoDeltaMB": snappedf(vm - _vmem_last, 0.01)}
		_vmem_last = vm
		_sim.append(get_node("/root/SimClock").t - _rec_sim0)
		_core.append(float(city.core.frame_ms))
		_proc.append(Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0)
		_phys.append(Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0)
		_render.append(RenderingServer.viewport_get_measured_render_time_cpu(get_viewport().get_viewport_rid()) + RenderingServer.get_frame_setup_time_cpu())
		_attach.append(float(q.ms))
		var fs := int(_fprobe.frame_start_us) if _fprobe != null else 0
		var fe := int(_fprobe.logic_end_us) if _fprobe != null else 0
		var fd_now := int(get_parent().get("forced_draws")) if get_parent().get("forced_draws") != null else 0
		var t1 := int(get_parent().get("force_start_us")) if fd_now != _forced_last else 0
		if t1 > 0 and fs > 0 and fe <= fs and fe >= _last_usec and t1 >= fs:
			_tail.append(float(fe - _last_usec) / 1000.0)
			_between.append(float(fs - fe) / 1000.0)
			_logic.append(float(t1 - fs) / 1000.0)
			_draw.append(float(now - t1) / 1000.0)
		elif t1 == 0 and fs > _last_usec and fe >= fs and fe <= now:
			_tail.append(0.0)
			_between.append(float(fs - _last_usec) / 1000.0)
			_logic.append(float(fe - fs) / 1000.0)
			_draw.append(float(now - fe) / 1000.0)
		else:
			for list: Array[float] in [_tail, _between, _logic, _draw]:
				list.append(-1.0)
		_steps.append(_step_n)
		var gone := int(city.core.totals.gone)
		_gone.append(gone - _gone_last)
		_gone_last = gone
		var pf := Engine.get_process_frames()
		var fd := int(get_parent().get("forced_draws")) if get_parent().get("forced_draws") != null else 0
		var rd := Engine.get_frames_drawn()
		_procs.append(pf - _procs_last)
		_gpu.append(RenderingServer.viewport_get_measured_render_time_gpu(get_viewport().get_viewport_rid()))
		var pipes := _pipe_total()
		_pipes.append(pipes - _pipes_last)
		_pipes_last = pipes
		_forced.append(fd - _forced_last)
		_real.append(rd - _real_last)
		_procs_last = pf
		_forced_last = fd
		_real_last = rd
		_calls.append(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME))
		var chunks := int((q.attach as Dictionary).get("collider", 0))
		var meshes := int((q.attach as Dictionary).get("mesh", 0))
		if bool(q.burst):
			_burst += 1
		else:
			_chunks_max = maxi(_chunks_max, chunks)
		_chunk_frames += 1 if chunks > 0 else 0
		_mesh_frames += 1 if meshes > 0 else 0
		_mixed += 1 if bool(q.mixed) or (chunks > 0 and meshes > 0) else 0
		_held_max = maxi(_held_max, (city.core.tiles as Dictionary).size())
		var hb := 0
		for key: Vector2i in city.core.tiles:
			hb += int(city.core.tiles[key].bytes)
		_held_bytes_max = maxi(_held_bytes_max, hb)
		_live_max = maxi(_live_max, (city.core.live_ids() as Array).size())
	_step_n = 0
	_last_usec = now


static func _count_over(values: Array[float], ms: float) -> int:
	var n := 0
	for v in values:
		n += 1 if v > ms else 0
	return n


static func _pct(values: Array[float]) -> Dictionary:
	if values.is_empty():
		return {"p50": 0.0, "p95": 0.0, "p99": 0.0, "max": 0.0}
	var s := values.duplicate()
	s.sort()
	var q := func(f: float) -> float: return s[mini(s.size() - 1, int(floor(f * s.size())))]
	return {"p50": q.call(0.5), "p95": q.call(0.95), "p99": q.call(0.99), "max": s[-1]}


## One recorded frame, split (tailMs, betweenMs, logicMs and drawMs: frame_probe.gd, true per frame). A long frame with
## little process and render time was spent outside the game's work (present, the OS); processMs is the monitor's once a
## second mean, kept for comparison only.
func _frame_entry(i: int) -> Dictionary:
	var e := {"t": _sim[i], "ms": _frame[i], "coreMs": _core[i], "tailMs": _tail[i], "betweenMs": _between[i], "logicMs": _logic[i], "drawMs": _draw[i],
		"renderCpuMs": _render[i], "physicsSteps": _steps[i], "tilesGone": _gone[i], "processFrames": _procs[i], "forcedDraws": _forced[i],
		"realDraws": _real[i], "gpuMs": _gpu[i], "pipelineCompiles": _pipes[i], "processMs": _proc[i], "drawCalls": _calls[i]}
	e.merge(_vmem_long.get(i, {}))
	return e


func _record_stats(city: Node) -> Dictionary:
	var over: Array[Dictionary] = []
	var late: Array[float] = []
	var late_i: Array[int] = []
	for i in _frame.size():
		if _sim[i] < _rec_skip:
			continue
		late.append(_frame[i])
		late_i.append(i)
		if _frame[i] > 33.0 and over.size() < 20:
			over.append(_frame_entry(i))
	# P2-228: the five longest frames after skipS with the same split, so a frame just under 33 ms can be named too
	late_i.sort_custom(func(a: int, b: int) -> bool: return _frame[a] > _frame[b])
	var worst: Array[Dictionary] = []
	for k in mini(5, late_i.size()):
		worst.append(_frame_entry(late_i[k]))
	var count := 0
	for ms in late:
		count += 1 if ms > 33.0 else 0
	var totals: Dictionary = city.core.totals
	var forced := 0
	var real := 0
	var gaps := 0
	for i in _procs.size():
		forced += _forced[i]
		real += _real[i]
		gaps += 1 if _procs[i] > 1 else 0
	return {
		"draws": {"forced": forced, "real": real, "framesOverOneProcess": gaps},
		"split": {"tailMs": _pct(_tail), "betweenMs": _pct(_between), "logicMs": _pct(_logic), "drawMs": _pct(_draw),
			"over12": {"tail": _count_over(_tail, 12.0), "between": _count_over(_between, 12.0), "logic": _count_over(_logic, 12.0), "draw": _count_over(_draw, 12.0)}},
		"recording": _rec, "frames": _frame.size(), "simS": _sim[-1] if not _sim.is_empty() else 0.0, "skipS": _rec_skip,
		"frameMs": _pct(late), "frameMsAll": _pct(_frame), "over33": count, "over33List": over, "worstList": worst, "pipelineCompiles": _pipe_total() - _pipes0, "pipelineCompilesAtStart": _pipes0,
		"coreMs": _pct(_core), "attachMs": _pct(_attach), "processMs": _pct(_proc), "physicsMs": _pct(_phys), "renderCpuMs": _pct(_render),
		"chunksMax": _chunks_max, "chunkFrames": _chunk_frames, "meshFrames": _mesh_frames, "mixedFrames": _mixed, "burstFrames": _burst,
		"drawCalls": {"max": Stats.stats(_calls).max, "avg": Stats.mean(_calls)}, "heldMax": _held_max, "heldMBMax": snappedf(_held_bytes_max / MB, 0.1), "liveMax": _live_max,
		"capTiles": city.core.plan.cap_tiles,
		"tilesRead": int(totals.read) - int(_totals0.get("read", 0)), "tilesGone": int(totals.gone) - int(_totals0.get("gone", 0)),
		"readMsMax": totals.readMsMax, "readMsAvg": float(totals.readMsSum) / maxf(1.0, float(totals.read)),
		"worstStepMs": city.core.queue.worst_ms, "overBudget": city.core.queue.over, "path": _path_state(),
	}


# ---------------------------------------------------------------- ground and memory


## The collider under (x, z) against the drawn surface: {hit, colliderY, drawn, drawnY, material, gapM, tile}. Both
## look down from the same height (`from_y`, or from above everything), so on a flyover both find the deck.
func _probe(city: Node, x: float, z: float, from_y: float) -> Dictionary:
	var ray: Dictionary = city.ground_at(x, z, from_y)
	var key := WorldFrame.tile_of(x, z)
	var top := from_y if not is_nan(from_y) else INF
	var best_y := -INF
	var best_material := ""
	for dz in range(-1, 2):
		for dx in range(-1, 2):
			var near := key + Vector2i(dx, dz)
			if not city.index.has(near):
				continue
			var tile: Dictionary = TileReader.read(city.index.path(near))
			if not tile.ok:
				continue
			var local := Vector3(x, 0.0, z) - (tile.origin as Vector3)
			var limit: float = top - (tile.origin as Vector3).y
			for m: Dictionary in tile.header.meshes:
				if str(m.material) in NOT_GROUND:
					continue
				var y := _top_under(TileReader.vec3(tile, int(m.pos), int(m.vertices)), TileReader.ints(tile, int(m.idx), int(m.indices)), local.x, local.z, limit)
				if y > -INF and y + (tile.origin as Vector3).y > best_y:
					best_y = y + (tile.origin as Vector3).y
					best_material = str(m.material)
	var drawn := best_y > -INF
	return {
		"hit": ray.hit, "colliderY": ray.y, "drawn": drawn, "drawnY": best_y if drawn else 0.0, "material": best_material,
		"gapM": absf(float(ray.y) - best_y) if ray.hit and drawn else -1.0, "tile": ray.tile,
	}


## The highest point at or under `limit` where the vertical line through (x, z) meets a triangle that faces up
## (front faces wind clockwise, so (b - a) x (c - a) points down for one). -INF when there is none.
static func _top_under(pos: PackedVector3Array, idx: PackedInt32Array, x: float, z: float, limit: float) -> float:
	var best := -INF
	for i in range(0, idx.size(), 3):
		var a := pos[idx[i]]
		var b := pos[idx[i + 1]]
		var c := pos[idx[i + 2]]
		if (a.x < x and b.x < x and c.x < x) or (a.x > x and b.x > x and c.x > x) or (a.z < z and b.z < z and c.z < z) or (a.z > z and b.z > z and c.z > z):
			continue
		var det := (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z)
		if det <= 1e-9:
			continue
		var u := ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det
		var v := ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det
		if u < 0.0 or v < 0.0 or u + v > 1.0:
			continue
		var y := u * a.y + v * b.y + (1.0 - u - v) * c.y
		if y <= limit and y > best:
			best = y
	return best


func _mem(city: Node) -> Dictionary:
	var out := {
		"objects": int(Performance.get_monitor(Performance.OBJECT_COUNT)), "nodes": int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT)),
		"resources": int(Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)),
		"staticMB": float(OS.get_static_memory_usage()) / MB,
		"videoMB": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED) / MB,
		"held": (city.core.tiles as Dictionary).size(), "live": (city.core.live_ids() as Array).size(), "capTiles": city.core.plan.cap_tiles,
		"colliderChunks": int(city.colliders.chunks), "lanePieces": (city.lanes.pieces as Dictionary).size(),
	}
	# the process's resident memory, where `ps` exists (macOS, Linux)
	var lines := []
	if OS.get_name() != "Windows" and OS.execute("ps", ["-o", "rss=", "-p", str(OS.get_process_id())], lines) == 0 and lines.size() > 0:
		var kb := str(lines[0]).strip_edges()
		if kb.is_valid_int():
			out["rssMB"] = float(int(kb)) / 1024.0
	return out
