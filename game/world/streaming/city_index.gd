## The composite tile index of the city (P2-468, from P2-552's game/world/tiles_city/index.json, written by
## tools/bake/sources/rimtiles.ts): one tile per 250 m square of the one world grid, each from its set:
## - `pilot`    game/world/tiles/, the pilot bake byte for byte (every pilot square the outline does not cross);
## - `rim`      game/world/tiles_city/, a pilot tile the outline runs through: the pilot tile as it is plus the frame
##              tile clipped to outside the pilot ground;
## - `framerim` game/world/tiles_city/, a frame tile next to the pilot, clipped the same way;
## - `frame`    game/world/tiles_frame/, the whole map bake everywhere else.
## It fills a plain tile_index.gd instance, so the streaming core and every system read it as they read one folder:
## file paths are relative to res://world/ (`folder`), and `layers` is the pilot folder, where the dressing layers
## (plots, vegetation, dress, building layers, far meshes, access, landmarks) of the pilot and rim tiles are; a frame
## tile has none of them (each system finds no entry for its id). Per tile `sets` names the set; the lanes of a
## `frame` tile are read with the prefix FRAME_PREFIX (lanes.gd prefix); `bridges` joins lane ends across the outline.
## Infra records: the pilot's infra.json for pilot tiles, tiles_city/infra.json for rim and framerim tiles (the pilot
## records plus the frame records off the pilot ground), the frame's for frame tiles; `infra_store` keeps each set's
## built kits in its own baked store. When a set is missing or of another bake than the composite was made from, the
## pilot set opens alone (the city as before) and `fallback` says why.
extends RefCounted

const TileIndex := preload("res://world/streaming/tile_index.gd")
const BASE := "res://world/"
const PILOT_DIR := "res://world/tiles/"
const FRAME_DIR := "res://world/tiles_frame/"
const CITY_DIR := "res://world/tiles_city/"
const FRAME_PREFIX := "f:"
## Bytes of the frame index's head read for its bake hash (the whole file is 1 MB of tile rows the composite repeats).
const HEAD_BYTES := 2048


## Opens the composite from its parsed index.json. Returns a tile_index.gd instance (the pilot alone on a fallback).
static func open(dir: String, parsed: Dictionary) -> RefCounted:
	var pilot: RefCounted = TileIndex.open(PILOT_DIR)
	if pilot.error != "":
		var out: RefCounted = TileIndex.new()
		out.folder = dir
		out.error = "the city index needs the pilot set: %s" % pilot.error
		return out
	var why := _stale(parsed, pilot)
	if why != "":
		push_warning("tiles: the city index is not used, %s; streaming the pilot set alone (npm run rimtiles)" % why)
		pilot.fallback = why
		return pilot
	var out: RefCounted = pilot
	var pilot_raw: Dictionary = pilot.raw
	out.take(parsed)
	out.folder = BASE
	out.layers = PILOT_DIR
	out.bake_hash = str((parsed.get("pilot", {}) as Dictionary).get("bakeHash", ""))
	out.composite_hash = str(parsed.get("compositeHash", ""))
	out.frame_bake_hash = str((parsed.get("frame", {}) as Dictionary).get("bakeHash", ""))
	# the world frame reads the pilot's block offsets (the composite has the one offset of the grid)
	out.raw["block"] = pilot_raw.get("block", "centre")
	out.raw["blocks"] = pilot_raw.get("blocks", [])
	out.raw["bakeHash"] = out.bake_hash
	out.sets.clear()
	for rec: Dictionary in parsed.tiles:
		out.sets[Vector2i(int(rec.x), int(rec.z))] = str(rec.get("set", "pilot"))
	out.bridges = parsed.get("bridges", [])
	_infra(out)
	return out


## "" when the pilot and frame sets on disk are the bakes the composite was made from, else why not.
static func _stale(parsed: Dictionary, pilot: RefCounted) -> String:
	var want_p := str((parsed.get("pilot", {}) as Dictionary).get("bakeHash", ""))
	if pilot.bake_hash != want_p:
		return "it was made from pilot bake %s, the pilot set is %s" % [want_p, pilot.bake_hash]
	var want_f := str((parsed.get("frame", {}) as Dictionary).get("bakeHash", ""))
	var got_f := frame_hash()
	if got_f != want_f:
		return "it was made from frame bake %s, the frame set is %s" % [want_f, got_f if got_f != "" else "missing"]
	return ""


## The frame set's bake hash from the head of its index.json ("" when there is none).
static func frame_hash() -> String:
	var f := FileAccess.open(FRAME_DIR + "index.json", FileAccess.READ)
	if f == null:
		return ""
	var head := f.get_buffer(mini(HEAD_BYTES, f.get_length())).get_string_from_utf8()
	f.close()
	var re := RegEx.create_from_string("\"bakeHash\"\\s*:\\s*\"([0-9a-f]+)\"")
	var m := re.search(head)
	return m.get_string(1) if m != null else ""


## The infra records per tile from the set of the tile, and the baked store of each.
static func _infra(out: RefCounted) -> void:
	var pilot_infra: Dictionary = out.infra
	var city_infra := _infra_tiles(CITY_DIR + "infra.json")
	var merged := {}
	var store := {}
	for key: Vector2i in out.sets:
		var tid := "%d_%d" % [key.x, key.y]
		match str(out.sets[key]):
			"pilot":
				if pilot_infra.has(tid):
					merged[tid] = pilot_infra[tid]
			"frame":
				# the frame's records (4.7 MB) are read off the boot path, on the first frame tile's prepare (infra.gd lazy)
				store[tid] = FRAME_DIR
			_:
				# rim and framerim: the composite's own records; without its infra.json the pilot's (rim)
				var recs: Variant = city_infra.get(tid, pilot_infra.get(tid) if str(out.sets[key]) == "rim" else null)
				if recs != null:
					merged[tid] = recs
					store[tid] = CITY_DIR
	out.infra = merged
	out.infra_store = store
	out.infra_pilot = pilot_infra
	out.infra_lazy = {"file": FRAME_DIR + "infra.json", "folder": FRAME_DIR}


static func _infra_tiles(file: String) -> Dictionary:
	if not FileAccess.file_exists(file):
		return {}
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(file))
	if typeof(parsed) != TYPE_DICTIONARY or typeof((parsed as Dictionary).get("tiles")) != TYPE_DICTIONARY:
		return {}
	return parsed.tiles


## The prefix of the lane ids of the tile at `key` (FRAME_PREFIX for a frame tile, "" for the others: a rim tile is
## written with its frame pieces prefixed already).
static func lane_prefix(index: RefCounted, key: Vector2i) -> String:
	return FRAME_PREFIX if str(index.sets.get(key, "")) == "frame" else ""
