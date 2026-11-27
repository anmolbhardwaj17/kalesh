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
## Engine ms of the first frame the game drew (GameArgs connects it at start), -1 before.
static var _first_frame := -1


## Records the first drawn frame (RenderingServer.frame_post_draw, once).
static func first_frame() -> void:
	if _first_frame < 0:
		_first_frame = Time.get_ticks_msec()


## Starts the profile; returns the engine time in ms (the boot's start).
static func start() -> int:
	_laps = []
	_done = {}
	_start = Time.get_ticks_msec()
	_last = _start
	return _start


## Ends a lap: the ms since the last lap (or the start) under `name`. Returns the engine time in ms.
static func lap(name: String) -> int:
	var now := Time.get_ticks_msec()
	_laps.append([name, now - _last])
	_last = now
	return now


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
	_done = {"laps": laps, "startedAtMs": _start, "prepareMs": prep, "attachMs": attach, "baked": Baked.info(), "preload": load("res://core/boot_preload.gd").info(),
		"firstFrameMs": _first_frame, "readyAtMs": Time.get_ticks_msec()}
	return " (boot: %s; prepare %s)" % [_join(laps, 0.0), _join(prep, 50.0)]


## What `state().world.boot` reports: {laps: {setup, first_ring, landmarks, rooms} ms, startedAtMs (engine ms at the
## city's setup), prepareMs: {system: worker ms summed over the boot's tiles}, attachMs: {"system:op": ms}, baked:
## baked_libs.gd info(), preload: boot_preload.gd info() {files, ms}, firstFrameMs and readyAtMs (engine ms of the first
## drawn frame and of ready)}; {} before ready.
static func info() -> Dictionary:
	return _done


## "a 12, b 30" for the entries at or over `floor`, longest first. Pure.
static func _join(d: Dictionary, floor: float) -> String:
	var keys := d.keys().filter(func(k: Variant) -> bool: return float(d[k]) >= floor)
	keys.sort_custom(func(a: Variant, b: Variant) -> bool: return float(d[a]) > float(d[b]))
	return ", ".join(PackedStringArray(keys.map(func(k: Variant) -> String: return "%s %d" % [k, roundi(float(d[k]))])))
