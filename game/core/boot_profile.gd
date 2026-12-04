## The boot profile (P2-509): where the time to ready goes. The city boot marks its phases with `lap` (setup, the first
## ring, the landmarks near the start, the room images), and `finish` adds the stream core's worker prepare and main
## thread attach time per system over the boot and the baked libraries' hits and builds (baked_libs.gd). Reported
## under `state().world.boot` (stream_core.gd info) and printed once at ready. Static, main thread only.
extends RefCounted

const Baked := preload("res://world/baked/baked_libs.gd")

## [[name, ms]] in the order the laps ran
static var _laps: Array = []
static var _last := 0
static var _start := 0
static var _done := {}
## (P2-518) the stream core's bursts before ready (the spawn ring, the car's ring): their lastBurst records
static var _bursts: Array = []
## Engine ms of the first frame the game drew (GameArgs connects it at start), -1 before.
static var _first_frame := -1
## (P2-1017) [[name, ms]] of the steps inside a lap (the city setup's systems), each from the last step or lap
static var _parts: Array = []
static var _plast := 0


## Records the first drawn frame (RenderingServer.frame_post_draw, once).
static func first_frame() -> void:
	if _first_frame < 0:
		_first_frame = Time.get_ticks_msec()


## Starts the profile; returns the engine time in ms (the boot's start).
static func start() -> int:
	_laps = []
	_done = {}
	_bursts = []
	_parts = []
	_start = Time.get_ticks_msec()
	_last = _start
	_plast = _start
	return _start


## True from the city's setup to its ready (the boot's own bursts).
static func booting() -> bool:
	return _start > 0 and _done.is_empty()


## Records one finished burst of the stream core while the boot runs (none after ready).
static func burst(b: Dictionary) -> void:
	if _done.is_empty() and _start > 0:
		_bursts.append(b.duplicate())


## Ends a lap: the ms since the last lap (or the start) under `name`. Returns the engine time in ms.
static func lap(name: String) -> int:
	var now := Time.get_ticks_msec()
	_laps.append([name, now - _last])
	_last = now
	_plast = now
	return now


## (P2-1017) Ends one step inside the running lap: the ms since the last step or lap under `name` (state().world.boot
## parts). Main thread only.
static func part(name: String) -> void:
	var now := Time.get_ticks_msec()
	_parts.append([name, now - _plast])
	_plast = now


## Closes the profile at ready with the last lap (`rooms`) and the stream core's sums; returns the log suffix.
static func finish(core: Object) -> String:
	lap("rooms")
	var prep := {}
	for k: String in core.get("prepare_us"):
		prep[k] = snappedf(float(core.prepare_us[k]) / 1000.0, 0.1)
	var attach := {}
	var sums: Dictionary = core.get("queue").sum_ms
	for k: String in sums:
		attach[k] = snappedf(float(sums[k]), 0.1)
	var laps := {}
	for l: Array in _laps:
		laps[l[0]] = l[1]
	var parts := {}
	for p: Array in _parts:
		parts[p[0]] = int(parts.get(p[0], 0)) + int(p[1])
	_done = {"laps": laps, "parts": parts, "startedAtMs": _start, "prepareMs": prep, "attachMs": attach, "baked": Baked.info(), "preload": load("res://core/boot_preload.gd").info(),
		"firstFrameMs": _first_frame, "readyAtMs": Time.get_ticks_msec(), "framesDrawn": Engine.get_frames_drawn(), "pipelines": _pipelines(), "bursts": _bursts}
	return " (boot: %s; setup %s; prepare %s)" % [_join(laps, 0.0), _join(parts, 100.0), _join(prep, 50.0)]


## What `state().world.boot` reports: {laps: {setup, first_ring, landmarks, rooms} ms, startedAtMs (engine ms at the
## city's setup), prepareMs: {system: worker ms summed over the boot's tiles}, attachMs: {"system:op": ms}, baked:
## baked_libs.gd info(), preload: boot_preload.gd info() {files, ms}, firstFrameMs and readyAtMs (engine ms of the first
## drawn frame and of ready), framesDrawn by ready and pipelines (render pipelines compiled by ready, by source)}; {}
## before ready; bursts: the stream core's bursts before ready (stream_core.gd last_burst each).
static func info() -> Dictionary:
	return _done


## (P2-518) Render pipelines compiled so far by source {canvas, mesh, surface, draw, specialization}: what the first
## frames of the city wait on.
static func _pipelines() -> Dictionary:
	return {"canvas": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_CANVAS),
		"mesh": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_MESH),
		"surface": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SURFACE),
		"draw": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_DRAW),
		"specialization": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SPECIALIZATION)}


## "a 12, b 30" for the entries at or over `floor`, longest first. Pure.
static func _join(d: Dictionary, floor: float) -> String:
	var keys := d.keys().filter(func(k: Variant) -> bool: return float(d[k]) >= floor)
	keys.sort_custom(func(a: Variant, b: Variant) -> bool: return float(d[a]) > float(d[b]))
	return ", ".join(PackedStringArray(keys.map(func(k: Variant) -> String: return "%s %d" % [k, roundi(float(d[k]))])))
