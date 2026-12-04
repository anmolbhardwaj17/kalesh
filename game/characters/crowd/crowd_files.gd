## The built crowd bodies' files (split from crowd_bodies.gd, P2-704): which rows the street may draw, the prefetch on
## the engine's loader threads, a row's clip file and the load of a built body. Static only: crowd_bodies.gd draws.
extends RefCounted

const BootPreload := preload("res://core/boot_preload.gd")
const DATA := "res://data/people/bodies.json"

static var _tags := {}


## (P2-517) Starts loading every built body on the engine's loader threads (at the world's start), so the first zone
## that wakes takes them ready: loading them on the wake's tick took about 60 ms in one frame as a car came into PD-01.
## (P2-698) Not headless: the loader's threads would make the bodies' meshes off the main thread (BootPreload
## threads_make_resources); there `_built` loads a body when its zone wakes.
static func prefetch() -> void:
	if not BootPreload.threads_make_resources():
		return
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
	if not (data is Dictionary):
		return
	for b: Dictionary in data.get("bodies", []):
		if not on_street(b):
			continue
		for path in files_of(data, b):
			if ResourceLoader.exists(path) and ResourceLoader.load_threaded_get_status(path) == ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
				ResourceLoader.load_threaded_request(path)


## (P2-701) A row of bodies.json the street may draw: its `weight` (default 1) is over 0. A body with weight 0 (a
## MakeHuman body still being brought in) is built and shown only by the sheet and the lineup.
static func on_street(row: Dictionary) -> bool:
	return float(row.get("weight", 1.0)) > 0.0


## Takes the prefetched bodies nobody used (no zone woke): a threaded load left open at exit leaks its resource.
static func drop_prefetch() -> void:
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
	if not (data is Dictionary):
		return
	for b: Dictionary in data.get("bodies", []):
		for path in files_of(data, b):
			if ResourceLoader.load_threaded_get_status(path) != ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
				ResourceLoader.load_threaded_get(path)


## (P2-702) A built row whose clips live in its body's clip file (rig/crowd/<body>_clips.res, shared by that body's
## outfit rows): the row's data with the clip file's bone image, clip table and binds. A row built with its clips
## inline (the stand-in mannequins) comes back as it is.
static func with_clips(built: Dictionary) -> Dictionary:
	var file := str(built.get("clips_file", ""))
	if file == "" or built.has("bones"):
		return built
	if not ResourceLoader.exists(file):
		return built
	var c: Dictionary = built(file).get_meta("crowd_clips", {})
	if c.is_empty():
		return built
	var out := built.duplicate()
	out["bones"] = c.bones
	out["clips"] = retag(c.clips)
	out["binds"] = c.binds
	out["bone_texels"] = int(c.get("bone_texels", 3))
	return out


## The files a row loads: its own and (P2-702) its body's clip file when built.
static func files_of(data: Dictionary, b: Dictionary) -> Array[String]:
	var files: Array[String] = [row_path(data, b)]
	var clips := clips_path(data, str(b.get("body", b.id)))
	if ResourceLoader.exists(clips):
		files.append(clips)
	return files


## (P2-943) The folder of a row's built file: the street folder (bodies.json `out`, rig/crowd) for a row the street may
## draw, the bench folder (`benchOut`, rig/crowd_bench) for a weight 0 row only the sheet, the lineup and the tests
## load, so rig/crowd holds only what the street loads (its size budget, test_crowd_blend.gd BUDGET).
static func dir_of(data: Dictionary, b: Dictionary) -> String:
	if on_street(b):
		return str(data.get("out", "res://characters/rig/crowd/"))
	return str(data.get("benchOut", data.get("out", "res://characters/rig/crowd/")))


## (P2-943) A row's built file: <dir_of>/<id>.res.
static func row_path(data: Dictionary, b: Dictionary) -> String:
	return dir_of(data, b) + str(b.id) + ".res"


## (P2-943) A body's clip file: in the street folder when a row the street may draw uses that body, else in the bench
## folder (the stand-in mannequins and the blends no street row wears).
static func clips_path(data: Dictionary, body: String) -> String:
	for b: Dictionary in data.get("bodies", []):
		if str(b.get("body", b.id)) == body and on_street(b):
			return str(data.get("out", "res://characters/rig/crowd/")) + body + "_clips.res"
	return str(data.get("benchOut", data.get("out", "res://characters/rig/crowd/"))) + body + "_clips.res"


## (P2-943) The built file of the row `id` of bodies.json, in its folder ("" for an id with no row).
static func path_of(id: String) -> String:
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
	if not (data is Dictionary):
		return ""
	for b: Dictionary in (data as Dictionary).get("bodies", []):
		if str(b.id) == id:
			return row_path(data, b)
	return ""


## A built body: from the prefetch when it was asked for (waits for it if it is still loading), else loaded now.
static func built(path: String) -> Resource:
	if ResourceLoader.load_threaded_get_status(path) != ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
		var r := ResourceLoader.load_threaded_get(path)
		if r != null:
			return r
	return load(path)


## (P2-308) The clips of a built file with the tags of today's shared tables (bodies.json `clips` and `mhClips`): a tag
## taken off a clip there (talk_b, the Mixamo shrug, judge review 2 of PD-01: looped as talk it read as a block torso
## with the shoulders up and the arms pinned) takes it out of the street's draws without a rebuild of every clip file.
static func retag(clips: Dictionary) -> Dictionary:
	if _tags.is_empty():
		var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
		if data is Dictionary:
			for table: Variant in [(data as Dictionary).get("clips", {}), (data as Dictionary).get("mhClips", {})]:
				for id: String in (table as Dictionary):
					_tags[id] = ((table as Dictionary)[id] as Dictionary).get("tags", [])
		_tags["_read"] = true
	var out := {}
	for id: String in clips:
		var k: Dictionary = clips[id]
		if _tags.has(id) and str(k.get("tags", [])) != str(_tags[id]):
			k = k.duplicate()
			k["tags"] = (_tags[id] as Array).duplicate()
		out[id] = k
	return out

