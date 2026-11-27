## P2-508: the CPU of each drawn frame split by system, for the worst-case frame scenario (bench('split', opts) of
## docs/GAME_HOOKS.md; harness/verify/scripts/worst_case_frame.js). A child of the perf hook, made on its first call.
##   {on: true}   starts: every callable on SimClock.sim_tick is moved behind one timed wrapper (the same order, so the
##                game steps the same), every AnimationMixer is switched to manual and advanced here with a timer
##   {}           answers the numbers so far;  {on: false} answers them and puts the connections and mixers back
## Buckets a frame (ms; cpu = logic less the forced draw, plus animation and render), from the frame probe pair (frame_probe.gd) and the clock's signals:
##   sim       the scripts on the sim tick (people, traffic, vehicles, the player...), and `bySystem` their split by file
##   physics   from the clock's `ticked` (the end of the sim tick) to the next physics frame or the first _process: the
##             physics server step and its sync (Jolt), the cameras' _physics_process, the navigation server
##   streaming the streaming core's work of the frame (stream_core.gd frame_ms: reads in, attach steps)
##   animation the AnimationMixers' advance (the player body; the crowd is skinned on the GPU from bone textures)
##   forcedDraw a parked or covered window's frame drawn by hand inside the logic (debug_server.gd _keep_drawing, a
##             GPU wait): cut out of process and cpu; `forcedFrames` counts the frames that had one
##   process   the rest of the game logic (every other _process, signals, deferred work inside the logic window)
##   render    the render server's CPU (draw lists, culling, frame setup: viewport render CPU plus frame setup)
## It changes no game code; the wrapper only times the same calls in the same order.
extends Node

const Stats := preload("res://debug/perf_stats.gd")
## After the frame probe END (frame_probe.gd LAST): the frame's logic time is final and a forced draw is done.
const PROC_AFTER_END := 1000001

var probe: Node = null
var on := false
var _clock: Node = null
var _calls: Array[Callable] = []
var _owners: Array[String] = []
var _mixers: Array[Dictionary] = []
var _sim_us := 0
var _anim_us := 0
var _phys_us := 0
var _tick_end_us := 0
var _by := {}
## P2-531: this frame's sim split by file, and the longest frames by logic with their split (`worst` in the result)
var _by_frame := {}
var _worst: Array[Dictionary] = []
var _rows: Array[Dictionary] = []
var _last_row_us := 0
var _post_us := 0
var _forced_seen := 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	process_priority = PROC_AFTER_END
	set_process(false)


func cmd(o: Dictionary) -> Dictionary:
	if o.has("on") and bool(o.on) and not on:
		return {"ok": true, "result": _start()}
	if o.has("on") and not bool(o.on):
		var r := result()
		_stop()
		return {"ok": true, "result": r}
	return {"ok": true, "result": result()}


func _start() -> Dictionary:
	_clock = get_node_or_null("/root/SimClock")
	if _clock == null:
		return {"error": "no SimClock"}
	_calls.clear()
	_owners.clear()
	_adopt()
	_clock.sim_tick.connect(_wrapped)
	get_tree().physics_frame.connect(_physics_start)
	get_tree().process_frame.connect(_process_start)
	_clock.ticked.connect(_tick_end)
	RenderingServer.frame_post_draw.connect(_post_draw)
	_mixers.clear()
	for n: Node in get_tree().root.find_children("*", "AnimationMixer", true, false):
		var m := n as AnimationMixer
		_mixers.append({"node": m, "mode": m.callback_mode_process})
		m.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)
	_rows.clear()
	_by.clear()
	_by_frame.clear()
	_worst.clear()
	_last_row_us = 0
	_forced_seen = _server_forced()
	on = true
	set_process(true)
	return {"on": true, "simCallables": _calls.size(), "mixers": _mixers.size()}


func _stop() -> void:
	if not on:
		return
	on = false
	set_process(false)
	_clock.sim_tick.disconnect(_wrapped)
	_adopt()
	# a callable whose object was freed while wrapped is dropped (its own _exit_tree could not disconnect it)
	for c in _calls:
		if c.is_valid() and not _clock.sim_tick.is_connected(c):
			_clock.sim_tick.connect(c)
	_calls.clear()
	_owners.clear()
	get_tree().physics_frame.disconnect(_physics_start)
	get_tree().process_frame.disconnect(_process_start)
	_clock.ticked.disconnect(_tick_end)
	RenderingServer.frame_post_draw.disconnect(_post_draw)
	for m in _mixers:
		if is_instance_valid(m.node):
			(m.node as AnimationMixer).callback_mode_process = m.mode
	_mixers.clear()


## Moves every sim_tick connection that is not the wrapper behind it (in their order; a system that connects later,
## a streamed-in body, is adopted on the next tick).
func _adopt() -> void:
	for c: Dictionary in _clock.sim_tick.get_connections():
		var cb: Callable = c.callable
		if cb == Callable(self, "_wrapped"):
			continue
		_clock.sim_tick.disconnect(cb)
		if not on and _calls.has(cb):
			continue
		_calls.append(cb)
		_owners.append(_owner(cb))


static func _owner(cb: Callable) -> String:
	var obj := cb.get_object()
	if obj == null:
		return "?"
	var s: Script = obj.get_script()
	if s != null and s.resource_path != "":
		return s.resource_path.get_file().get_basename()
	return obj.get_class()


func _wrapped(dt: float) -> void:
	if _clock.sim_tick.get_connections().size() > 1:
		_adopt()
	var t0 := Time.get_ticks_usec()
	var i := 0
	while i < _calls.size():
		var cb := _calls[i]
		if not cb.is_valid():
			_calls.remove_at(i)
			_owners.remove_at(i)
			continue
		var s0 := Time.get_ticks_usec()
		cb.call(dt)
		var us := Time.get_ticks_usec() - s0
		_by[_owners[i]] = int(_by.get(_owners[i], 0)) + us
		_by_frame[_owners[i]] = int(_by_frame.get(_owners[i], 0)) + us
		i += 1
	_sim_us += Time.get_ticks_usec() - t0


func _physics_start() -> void:
	if _tick_end_us > 0:
		_phys_us += Time.get_ticks_usec() - _tick_end_us
		_tick_end_us = 0


func _tick_end(_steps: int) -> void:
	_tick_end_us = Time.get_ticks_usec()


## SceneTree.process_frame: the start of the process phase closes the last physics step's gap.
func _process_start() -> void:
	if _tick_end_us > 0:
		_phys_us += Time.get_ticks_usec() - _tick_end_us
		_tick_end_us = 0


func _post_draw() -> void:
	_post_us = Time.get_ticks_usec()


func _server_forced() -> int:
	var srv := get_parent().get_parent() if get_parent() != null else null
	return int(srv.get("forced_draws")) if srv != null and srv.get("forced_draws") != null else 0


## Runs after the frame probe's END: the mixers are advanced here (timed, outside the logic window) and the frame's row
## is written. A parked or covered window is drawn by hand inside the debug server's _process (debug_server.gd
## _keep_drawing: force_draw waits for the GPU), so that draw sits inside the logic window: it is cut out as `forcedDraw`
## and kept out of `process` and `cpu`.
func _process(delta: float) -> void:
	var t0 := Time.get_ticks_usec()
	for m in _mixers:
		if is_instance_valid(m.node) and (m.node as AnimationMixer).is_inside_tree():
			(m.node as AnimationMixer).advance(delta)
	_anim_us += Time.get_ticks_usec() - t0
	var now := Time.get_ticks_usec()
	var forced := 0.0
	var fd := _server_forced()
	if fd != _forced_seen:
		_forced_seen = fd
		var srv := get_parent().get_parent()
		var fs := int(srv.get("force_start_us"))
		if fs > 0 and _post_us >= fs:
			forced = (_post_us - fs) / 1000.0
	var city := get_tree().get_first_node_in_group("world_stream")
	var stream_ms := float(city.core.frame_ms) if city != null and city.get("core") != null else 0.0
	var vp := get_viewport().get_viewport_rid()
	var logic := float(probe.logic_ms) if probe != null else 0.0
	var sim := _sim_us / 1000.0
	var phys := _phys_us / 1000.0
	var anim := _anim_us / 1000.0
	var row := {"frame": (now - _last_row_us) / 1000.0 if _last_row_us > 0 else 0.0, "logic": logic, "sim": sim, "physics": phys,
		"streaming": stream_ms, "animation": anim, "forcedDraw": forced, "process": maxf(0.0, logic - sim - phys - stream_ms - forced),
		"render": RenderingServer.viewport_get_measured_render_time_cpu(vp) + RenderingServer.get_frame_setup_time_cpu(),
		"gpu": RenderingServer.viewport_get_measured_render_time_gpu(vp)}
	row["cpu"] = maxf(0.0, logic - forced) + anim + float(row.render)
	if _last_row_us > 0:
		_rows.append(row)
		_keep_worst(row)
	_by_frame.clear()
	_last_row_us = now
	_sim_us = 0
	_phys_us = 0
	_anim_us = 0


## The six longest frames by logic, each with its buckets, the sim clock time and its sim split by file (over 0.1 ms).
func _keep_worst(row: Dictionary) -> void:
	if _worst.size() >= 6 and float(row.logic) <= float(_worst[-1].logic):
		return
	var w := row.duplicate()
	w["t"] = snappedf(SimClock.t, 0.01)
	var by := {}
	for k: String in _by_frame:
		if int(_by_frame[k]) >= 100:
			by[k] = snappedf(int(_by_frame[k]) / 1000.0, 0.01)
	w["bySystem"] = by
	for k: String in ["frame", "logic", "sim", "physics", "streaming", "animation", "forcedDraw", "process", "render", "gpu", "cpu"]:
		w[k] = snappedf(float(w[k]), 0.01)
	_worst.append(w)
	_worst.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.logic) > float(b.logic))
	if _worst.size() > 6:
		_worst.resize(6)


## {frames, buckets: {name: {p50, p95, max, mean}}, bySystem: {file: mean ms a frame}, worst (P2-531), mixers, simCallables}
func result() -> Dictionary:
	var forced_frames := 0
	for r in _rows:
		forced_frames += 1 if float(r.forcedDraw) > 0.0 else 0
	var out := {"on": on, "frames": _rows.size(), "forcedFrames": forced_frames, "buckets": {}, "bySystem": {}, "mixers": _mixers.size(), "simCallables": _calls.size()}
	if _rows.is_empty():
		return out
	for k in ["frame", "cpu", "logic", "sim", "physics", "streaming", "animation", "forcedDraw", "process", "render", "gpu"]:
		var vals: Array[float] = []
		for r in _rows:
			vals.append(float(r[k]))
		var s := Stats.stats(vals)
		out.buckets[k] = {"p50": snappedf(s.p50, 0.001), "p95": snappedf(s.p95, 0.001), "max": snappedf(s.max, 0.001), "mean": snappedf(Stats.mean(vals), 0.001)}
	for k: String in _by:
		out.bySystem[k] = snappedf(float(_by[k]) / 1000.0 / _rows.size(), 0.0001)
	out["processNodes"] = process_nodes()
	out["worst"] = _worst.duplicate()
	return out


## Where the `process` bucket can come from: the nodes with _process on, counted by script file (top 15). Counts only
## (Godot cannot time one node's _process without the engine profiler); an A/B of one file is the next step.
func process_nodes() -> Dictionary:
	var by := {}
	for n: Node in get_tree().root.find_children("*", "", true, false):
		if not n.is_processing() and not n.is_processing_internal():
			continue
		var s: Script = n.get_script()
		var k := s.resource_path.get_file() if s != null and s.resource_path != "" else n.get_class()
		by[k] = int(by.get(k, 0)) + 1
	var keys := by.keys()
	keys.sort_custom(func(a: String, b: String) -> bool: return int(by[a]) > int(by[b]))
	var out := {}
	for k: String in keys.slice(0, 15):
		out[k] = by[k]
	return out


func _exit_tree() -> void:
	_stop()
