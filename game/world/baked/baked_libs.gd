## Baked libraries (P2-509, docs/ARCHITECTURE.md "Baked libraries"): what the libraries build in script (the area kits'
## module meshes, the landmark recipes, the infrastructure kits of a tile) is written once to a binary resource
## (`res://world/baked/lib/<lib>/<id>.<key>.res`, a Resource whose metadata holds `key` and `data`; the key's first 16
## hex digits in the name, so a check needs no load) and read from there on
## later boots and tile prepares. The data is the plain arrays the builder made (surface arrays, LOD index buffers,
## collider records): the game makes the same meshes from them, so what it draws is the same to the bit.
##
## The key of an entry follows its sources: the md5 of every GDScript and JSON file its builder names in a string literal
## (`preload("res://...")`, a path constant), followed file to file from the builder's roots, plus the entry's own
## inputs (a landmark's record, a tile's infra records, a kit's row and module list). A source change gives a new key, the
## stored entry no longer matches and is built again in script (then written back, so the next boot reads it), or
## ahead of time by the offline step (`node tools/libs/bake.mjs`, run by `npm run build`). A change to one landmark's
## recipe file changes that landmark's key only; a change to one kit's row in kits.json, that kit's only.
##
## `--style-off=baked` turns the store off (every library built in script, nothing written): the A/B of boot cost and
## pixels. An exported build trusts its baked files (its scripts are compiled, so their text cannot be hashed).
## Thread safe: the landmark and infra builds read and write it from worker threads (a read off the main thread loads
## on a Thread of its own, `_load`).
extends RefCounted

const DIR := "res://world/baked/lib/"
## A GDScript or JSON file named in a string literal: the sources a key follows.
const REF := "\"(res://[^\"]+\\.(?:gd|json))\""

static var _mutex := Mutex.new()
## path -> md5 of its bytes ("" when missing)
static var _md5 := {}
## roots joined -> code key
static var _code := {}
static var _on := -1
static var _re: RegEx = null
## lib -> {hit, miss, stale, wrote, readMs, buildMs}
static var _stats := {}


## False with `--style-off=baked` (the A/B: every library built in script, nothing read or written).
static func enabled() -> bool:
	if _on < 0:
		_on = 1
		for a: String in OS.get_cmdline_user_args():
			if a.begins_with("--style-off=") and "baked" in a.get_slice("=", 1).split(","):
				_on = 0
	return _on == 1


## Test hook: forces the store on or off (-1: back to the command line).
static func set_enabled(on: int) -> void:
	_on = on


## The res:// GDScript and JSON paths named in string literals of `text`, in order, without repeats. Pure.
static func refs_of(text: String) -> PackedStringArray:
	if _re == null:
		_re = RegEx.create_from_string(REF)
	var out := PackedStringArray()
	for m: RegExMatch in _re.search_all(text):
		var p := m.get_string(1)
		if not p in out:
			out.append(p)
	return out


## Every file `roots` depend on: the roots and each GDScript or JSON file named in a string literal, followed file to
## file (scripts only; a JSON file is a leaf). Sorted. `read` returns a file's text ("" when missing).
static func closure(roots: Array, read: Callable) -> PackedStringArray:
	var seen := {}
	var todo: Array = roots.duplicate()
	while not todo.is_empty():
		var p: String = todo.pop_back()
		if seen.has(p):
			continue
		seen[p] = true
		if p.ends_with(".gd"):
			for r: String in refs_of(str(read.call(p))):
				if not seen.has(r):
					todo.append(r)
	var out := PackedStringArray(seen.keys())
	out.sort()
	return out


## The code key of a builder: the md5 over every file of `roots`' closure, plus the files of `own` alone (a system
## file whose loop shapes the data but whose other references, materials and shaders, do not). Cached per process.
static func code_key(roots: Array, own := []) -> String:
	var name := "|".join(PackedStringArray(roots + ["+"] + own))
	_mutex.lock()
	var got: String = _code.get(name, "")
	_mutex.unlock()
	if got != "":
		return got
	var files := closure(roots, _text)
	for p: String in own:
		if not p in files:
			files.append(p)
	var parts := PackedStringArray()
	for p: String in files:
		parts.append("%s=%s" % [p, _file_md5(p)])
	got = "\n".join(parts).md5_text()
	_mutex.lock()
	_code[name] = got
	_mutex.unlock()
	return got


## The key of one entry: its builder's code key and its own inputs (any JSON-able value, keys sorted). Pure.
static func key_of(code: String, input: Variant) -> String:
	return (code + "\n" + JSON.stringify(input, "", true, true)).md5_text()


## The library of a tile folder's entries: "<base>_<folder name>" ("landmarks_tiles" for the pilot), `base` alone for
## none (a test's own). Two folders never share an entry: their records differ, and each write removes the entry's
## files under other keys.
static func lib_for(base: String, folder: String) -> String:
	var name := folder.trim_suffix("/").get_file()
	return base + "_" + name if name != "" else base


## The file of an entry under a key (the key's first 16 hex digits in the name).
static func path_of(lib: String, id: String, key: String) -> String:
	return "%s%s/%s.%s.res" % [DIR, lib, id.validate_filename(), key.substr(0, 16)]


## True when an entry is stored under `key` (no load).
static func has(lib: String, id: String, key: String) -> bool:
	return FileAccess.file_exists(path_of(lib, id, key))


## The stored files of an entry under any key (file names, in its library's folder).
static func files_of(lib: String, id: String) -> PackedStringArray:
	var out := PackedStringArray()
	var stem := id.validate_filename() + "."
	if not DirAccess.dir_exists_absolute(DIR + lib):
		return out
	for f: String in DirAccess.get_files_at(DIR + lib):
		if f.begins_with(stem) and f.ends_with(".res") and f.length() == stem.length() + 20 and f.substr(stem.length(), 16).is_valid_hex_number():
			out.append(f)
	return out


## Removes every stored file of an entry (the dev path: the next read builds it again).
static func drop(lib: String, id: String) -> int:
	var n := 0
	for f: String in files_of(lib, id):
		if DirAccess.remove_absolute(ProjectSettings.globalize_path(DIR + lib + "/" + f)) == OK:
			n += 1
	return n


## The stored data of an entry whose key is `key`, or null (none stored, stale, or the store is off).
static func read(lib: String, id: String, key: String) -> Variant:
	if not enabled():
		return null
	var t0 := Time.get_ticks_usec()
	var p := path_of(lib, id, key)
	if not FileAccess.file_exists(p):
		# an exported build takes the one file it has (its scripts are compiled: their text gives no key)
		var any := files_of(lib, id) if OS.has_feature("template") else PackedStringArray()
		if any.is_empty():
			_count(lib, "miss", 0)
			return null
		p = DIR + lib + "/" + any[0]
	var r := _load(p)
	if r == null or not r.has_meta("data") or (str(r.get_meta("key", "")) != key and not OS.has_feature("template")):
		_count(lib, "stale", 0)
		return null
	_count(lib, "hit", Time.get_ticks_usec() - t0, "readMs")
	return r.get_meta("data")


## (P2-523) A stored file loaded off the main thread on a Thread of its own. ResourceLoader.load on a WorkerThreadPool
## thread (Godot 4.7.2) leaks a load token at every call, and with CACHE_MODE_IGNORE a second load of the same path from
## the pool returns null and leaks the loaded resource (so a tile read twice built its entry again in script and wrote it
## back, and the tests failed at exit on 'Pages in use'). The same load on a plain Thread or the main thread is clean.
static func _load(p: String) -> Resource:
	if OS.get_thread_caller_id() == OS.get_main_thread_id():
		return ResourceLoader.load(p, "", ResourceLoader.CACHE_MODE_IGNORE)
	var th := Thread.new()
	th.start(func() -> Resource: return ResourceLoader.load(p, "", ResourceLoader.CACHE_MODE_IGNORE), Thread.PRIORITY_NORMAL)
	return th.wait_to_finish()


## Writes an entry (never in an exported build, never with the store off) and removes its files under other keys.
## Atomic: a temporary file renamed into place, so a reader on another thread or game never sees half a file. True
## when written.
static func write(lib: String, id: String, key: String, data: Variant) -> bool:
	if not enabled() or OS.has_feature("template"):
		return false
	var p := path_of(lib, id, key)
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(p.get_base_dir()))
	var r := Resource.new()
	r.set_meta("key", key)
	r.set_meta("data", data)
	var tmp := "%stmp_%s_%d_%d.res" % [DIR, lib, OS.get_process_id(), Time.get_ticks_usec()]
	if ResourceSaver.save(r, tmp, ResourceSaver.FLAG_COMPRESS) != OK:
		push_warning("baked libs: could not write %s" % tmp)
		return false
	if DirAccess.rename_absolute(ProjectSettings.globalize_path(tmp), ProjectSettings.globalize_path(p)) != OK:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(tmp))
		return false
	for f: String in files_of(lib, id):
		if f != p.get_file():
			DirAccess.remove_absolute(ProjectSettings.globalize_path(DIR + lib + "/" + f))
	_count(lib, "wrote", 0)
	return true


## The entry's data: read when stored under `key`, else `build` called (on this thread), written back and returned.
static func cached(lib: String, id: String, key: String, build: Callable) -> Variant:
	var got: Variant = read(lib, id, key)
	if got != null:
		return got
	var t0 := Time.get_ticks_usec()
	got = build.call()
	_count(lib, "built", Time.get_ticks_usec() - t0, "buildMs")
	write(lib, id, key, got)
	return got


## What `state().world.boot.baked` reports: per library {hit, miss, stale, built, wrote, readMs, buildMs}, and `on`.
static func info() -> Dictionary:
	_mutex.lock()
	var out := {"on": enabled()}
	for lib: String in _stats:
		var s: Dictionary = (_stats[lib] as Dictionary).duplicate()
		for k: String in ["readMs", "buildMs"]:
			s[k] = snappedf(float(s.get(k, 0)) / 1000.0, 0.1)
		out[lib] = s
	_mutex.unlock()
	return out


static func reset_stats() -> void:
	_mutex.lock()
	_stats = {}
	_mutex.unlock()


## Forgets the file hashes and code keys (a test that edits a source, the offline step between kits).
static func forget() -> void:
	_mutex.lock()
	_md5 = {}
	_code = {}
	_mutex.unlock()


static func _count(lib: String, what: String, usec: int, ms_key := "") -> void:
	_mutex.lock()
	var s: Dictionary = _stats.get(lib, {})
	s[what] = int(s.get(what, 0)) + 1
	if ms_key != "":
		s[ms_key] = int(s.get(ms_key, 0)) + usec
	_stats[lib] = s
	_mutex.unlock()


static func _text(p: String) -> String:
	return FileAccess.get_file_as_string(p) if FileAccess.file_exists(p) else ""


static func _file_md5(p: String) -> String:
	_mutex.lock()
	var got: Variant = _md5.get(p)
	_mutex.unlock()
	if got != null:
		return got
	var m := FileAccess.get_md5(p) if FileAccess.file_exists(p) else ""
	_mutex.lock()
	_md5[p] = m
	_mutex.unlock()
	return m
