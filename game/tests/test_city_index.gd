## The composite city index (P2-468, game/world/streaming/city_index.gd) over game/world/tiles_city/ (gitignored, made
## by `npm run rimtiles`; skipped with a note when it is missing): tiles by set, every pilot square read from the
## pilot set byte for byte, frame lanes read with the "f:" prefix, the bridge links in the lane graph, infra records
## by set and the pilot's own landmarks and plots.
extends RefCounted

const TileIndex := preload("res://world/streaming/tile_index.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const Lanes := preload("res://world/systems/lanes.gd")

var t

static var _cache: RefCounted = null


func _city() -> RefCounted:
	if _cache == null and FileAccess.file_exists(CityIndex.CITY_DIR + "index.json"):
		_cache = TileIndex.open(CityIndex.CITY_DIR)
	if _cache == null or _cache.fallback != "" or _cache.error != "":
		print("    note: no usable composite city in %s (npm run rimtiles), its checks are skipped" % CityIndex.CITY_DIR)
		return null
	return _cache


func test_the_composite_holds_every_square_by_set() -> void:
	var c := _city()
	if c == null:
		return
	var by := {}
	for key: Vector2i in c.sets:
		by[c.sets[key]] = int(by.get(c.sets[key], 0)) + 1
	print("    tiles by set: %s" % [by])
	t.ok(c.count() == c.sets.size(), "every tile has a set")
	t.ok(int(by.get("pilot", 0)) + int(by.get("rim", 0)) == TileIndex.open(CityIndex.PILOT_DIR).count(), "every pilot square is pilot or rim")
	t.ok(c.folder == CityIndex.BASE, "files are relative to res://world/")
	t.ok(c.layers == CityIndex.PILOT_DIR, "the dressing layers are the pilot's")
	t.ok(c.bridges.size() > 0, "the bridge links across the outline are read (%d)" % c.bridges.size())
	t.ok(not c.landmarks.is_empty(), "the pilot's landmarks")


func test_a_pilot_square_is_the_pilot_file() -> void:
	var c := _city()
	if c == null:
		return
	var p: RefCounted = TileIndex.open(CityIndex.PILOT_DIR)
	var n := 0
	for key: Vector2i in c.sets:
		if c.sets[key] != "pilot":
			continue
		t.ok(c.path(key) == p.path(key), "pilot square %s reads the pilot file" % [key])
		t.ok((c.tiles[key].origin as Vector3) == (p.tiles[key].origin as Vector3), "and its origin")
		n += 1
		if n >= 20:
			break
	t.ok(c.bake_hash == p.bake_hash, "the composite's layer hash is the pilot bake's")


func test_frame_lanes_carry_the_prefix_and_bridges_join() -> void:
	var c := _city()
	if c == null:
		return
	var lanes: RefCounted = Lanes.new()
	for key: Vector2i in c.sets:
		lanes.prefix[key] = CityIndex.lane_prefix(c, key)
	lanes.add_bridges(c.bridges)
	# the squares of the first bridge: its own tile and the eight round it
	var b: Dictionary = c.bridges[0]
	var at := Vector2i(floori(float(b.x) / c.size), floori(float(b.z) / c.size))
	var sets_seen := {}
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			var key := at + Vector2i(dx, dz)
			if not c.has(key):
				continue
			var tile: Dictionary = TileReader.read(c.path(key))
			t.ok(tile.ok, "tile %s reads (%s)" % [key, tile.get("error", "")])
			if tile.ok:
				lanes.attach(tile, lanes.prepare(tile))
				sets_seen[c.sets[key]] = true
	var frame_ids := 0
	for id: String in lanes.pieces:
		var p: Dictionary = lanes.pieces[id]
		if c.sets.get(p.tile) == "frame":
			t.ok(id.begins_with("f:"), "a frame tile's piece %s has the prefix" % id)
			frame_ids += 1
	t.ok(lanes.pieces.has(str(b.from)) and lanes.pieces.has(str(b.to)), "both ends of bridge %s > %s are loaded" % [b.from, b.to])
	if lanes.pieces.has(str(b.from)):
		t.ok(str(b.to) in (lanes.pieces[str(b.from)].next as Array), "the bridge goes on from %s to %s" % [b.from, b.to])
	if lanes.pieces.has(str(b.to)):
		t.ok(str(b.from) in (lanes.pieces[str(b.to)].back as Array), "and back")
	print("    bridge %s at %s: sets %s, %d frame pieces" % [b.way, at, sets_seen.keys(), frame_ids])


func test_infra_records_come_from_the_set_of_the_tile() -> void:
	var c := _city()
	if c == null:
		return
	var p: RefCounted = TileIndex.open(CityIndex.PILOT_DIR)
	var frame_tiles := 0
	for tid: String in c.infra:
		var k := tid.split("_")
		var key := Vector2i(int(k[0]), int(k[1]))
		match str(c.sets[key]):
			"pilot":
				t.ok(not c.infra_store.has(tid), "pilot tile %s keeps the pilot store" % tid)
				t.ok(c.infra[tid] == p.infra[tid], "and the pilot's records")
			"frame":
				t.ok(false, "frame tile %s has no records before its lazy read" % tid)
			_:
				t.ok(str(c.infra_store.get(tid, "")) == CityIndex.CITY_DIR, "rim tile %s uses the city store" % tid)
	# the frame's records are read on the first frame tile (infra.gd lazy_records), off the boot path
	var frame_recs: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(str(c.infra_lazy.file))).tiles
	for tid: String in frame_recs:
		var k := tid.split("_")
		if str(c.sets.get(Vector2i(int(k[0]), int(k[1])), "")) == "frame":
			frame_tiles += 1
			t.ok(str(c.infra_store.get(tid, "")) == str(c.infra_lazy.folder), "frame tile %s takes the lazy frame records" % tid)
	t.ok(frame_tiles > 100, "frame tiles have their flyovers, rail and metro (%d tiles)" % frame_tiles)
	t.ok(c.infra_pilot == p.infra, "the tunnel mouths read the pilot's records")
