## (P2-434 round 2) How far the facade modules of a tile stand past its square, for the twin rule across tile seams
## (facade_logic.gd _side_ok). Tiles are planned apart, so near an edge a board text belongs to the tile on one side of
## it only; the band where that holds is TWIN_M plus how far the modules of either tile stand across that edge. A
## building's modules go to the tile of its shell (tile/cutter.ts shellTile), so they may stand far past the square: 57
## m at 3_-20, 148 m at 1_-20 in the bake of 2026-11-25, nothing past most edges. Round 1 took a fixed 50 m band on
## every edge, which hid half the board texts over most of a tile (a wall of four boards found no free text on nine
## walls of ten) and still missed the far reaches. The reach of a neighbour is read from its file (the header and the
## module origins only) once a session. Thread safe (tiles are planned on workers). Also the twin grid of the picks.
extends RefCounted

const TileReader := preload("res://world/streaming/tile_reader.gd")

## tile path -> PackedFloat32Array [past west (-x), past east (+x), past north (-z), past south (+z)] (m, 0 for none)
static var _reach := {}
static var _mutex := Mutex.new()


## The reach of a tile already read (its own modules).
static func reach_of(tile: Dictionary) -> PackedFloat32Array:
	var path := str(tile.get("path", ""))
	if path != "":
		_mutex.lock()
		var got: Variant = _reach.get(path)
		_mutex.unlock()
		if got != null:
			return got
	var size := float(tile.get("size", 250.0))
	var out := PackedFloat32Array([0.0, 0.0, 0.0, 0.0])
	for p: Dictionary in tile.header.get("placements", []):
		var cnt := int(p.count)
		if cnt > 0:
			_extend(out, TileReader.floats(tile, int(p.xforms), cnt * 12), cnt, size)
	if path != "":
		_store(path, out)
	return out


## The reach of the tile at `path` (no file: none), reading only its header and module origins.
static func reach_at(path: String, size: float) -> PackedFloat32Array:
	_mutex.lock()
	var got: Variant = _reach.get(path)
	_mutex.unlock()
	if got != null:
		return got
	var out := PackedFloat32Array([0.0, 0.0, 0.0, 0.0])
	var f := FileAccess.open(path, FileAccess.READ) if FileAccess.file_exists(path) else null
	if f != null:
		var head := f.get_buffer(12)
		if head.size() == 12 and head.slice(0, 4).get_string_from_ascii() == TileReader.MAGIC:
			var n := head.decode_u32(8)
			var parsed: Variant = JSON.parse_string(f.get_buffer(n).get_string_from_ascii())
			if parsed is Dictionary:
				for p: Dictionary in (parsed as Dictionary).get("placements", []):
					var cnt := int(p.count)
					if cnt <= 0:
						continue
					f.seek(12 + n + int(p.xforms))
					_extend(out, f.get_buffer(cnt * 48).to_float32_array(), cnt, size)
		f.close()
	_store(path, out)
	return out


## The band of each edge of a tile (m from the edge, its own side or past it): [west, east, north, south], TWIN_M plus
## the farthest any module of this tile or of a tile across that edge stands across it.
static func bands(tile: Dictionary, twin_m: float) -> PackedFloat32Array:
	var own := reach_of(tile)
	var size := float(tile.get("size", 250.0))
	var path := str(tile.get("path", ""))
	var k: Vector2i = tile.get("key", Vector2i.ZERO)
	var out := PackedFloat32Array([own[0], own[1], own[2], own[3]])
	if path != "":
		var dir := path.get_base_dir()
		for d in range(-1, 2):
			# west: the tiles west of it reaching east past their square, and so on
			out[0] = maxf(out[0], _at(dir, k + Vector2i(-1, d), size)[1])
			out[1] = maxf(out[1], _at(dir, k + Vector2i(1, d), size)[0])
			out[2] = maxf(out[2], _at(dir, k + Vector2i(d, -1), size)[3])
			out[3] = maxf(out[3], _at(dir, k + Vector2i(d, 1), size)[2])
	for i in 4:
		out[i] += twin_m
	return out


static func _at(dir: String, k: Vector2i, size: float) -> PackedFloat32Array:
	return reach_at(dir.path_join("%d_%d.ktl" % [k.x, k.y]), size)


static func _extend(out: PackedFloat32Array, xf: PackedFloat32Array, cnt: int, size: float) -> void:
	for i in mini(cnt, xf.size() / 12):
		var x := xf[i * 12 + 3]
		var z := xf[i * 12 + 11]
		out[0] = maxf(out[0], -x)
		out[1] = maxf(out[1], x - size)
		out[2] = maxf(out[2], -z)
		out[3] = maxf(out[3], z - size)


static func _store(path: String, r: PackedFloat32Array) -> void:
	_mutex.lock()
	_reach[path] = r
	_mutex.unlock()


## The twin rule of the board picks (facade_logic.gd TWIN_M, TWIN_FACING).
## The tile's square: [[axis (0 x, 2 z), its edge in tile metres, the same in world metres, the band (m) where a text
## near it belongs to one side only (`bands`; with no tile header the fixed `over_m`), text -> its side (a cache)]].
static func lines(tile: Dictionary, twin_m: float, over_m: float) -> Array:
	var size := float(tile.get("size", 250.0))
	var org: Vector3 = tile.get("origin", Vector3.ZERO)
	var bd := bands(tile, twin_m) if tile.has("header") else PackedFloat32Array([twin_m + over_m, twin_m + over_m, twin_m + over_m, twin_m + over_m])
	# (the fifth: text -> its side of the edge, the hash cached)
	return [[0, 0.0, org.x, bd[0], {}], [0, size, org.x + size, bd[1], {}], [2, 0.0, org.z, bd[2], {}], [2, size, org.z + size, bd[3], {}]]


## (tiles are planned apart) True when this tile may hang a text at `o` (tile metres): near a tile edge (within its band,
## `lines`, as a building's modules may stand past its tile's square) a text belongs to the tile on one side
## of that edge only, by a hash of the text and the edge's place, so the two tiles never both hang it there.
static func side_ok(text: String, o: Vector3, edges: Array) -> bool:
	for l: Array in edges:
		var ax: int = l[0]
		var at: float = l[1]
		var v := o.x if ax == 0 else o.z
		if absf(v - at) < float(l[3]):
			# this tile lies east (south) of its west (north) edge, west (north) of the other
			var side := 1 if at == 0.0 else 0
			var memo: Dictionary = l[4] if l.size() > 4 else {}
			var h: Variant = memo.get(text)
			if h == null:
				h = hash([text, ax, roundi(float(l[2]))]) & 1
				memo[text] = h
			if int(h) != side:
				return false
	return true


## True when a board of this text stands within `twin_m` of `o` on a front facing within `facing` (cos) of `n` (but on the
## bay `key` itself: a shop's blade and front board may name it twice).
static func twin_near(text: String, o: Vector3, n: Vector2, grid: Dictionary, twin_m: float, facing: float, key := -1) -> bool:
	if text == "":
		return false
	var c := Vector2i(floori(o.x / twin_m), floori(o.z / twin_m))
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			for e: Dictionary in grid.get(_twin_key(c + Vector2i(dx, dz), text), []):
				if int(e.get("key", -2)) != key and (e.n as Vector2).dot(n) > facing and Vector2(float(e.o.x) - o.x, float(e.o.z) - o.z).length() < twin_m:
					return true
	return false


## A board of this text at `o` facing `n` for twin_near (the grid is keyed by cell and text: round 2 found the picks
## spent most of the facade plan scanning every board of nine cells).
static func twin_add(grid: Dictionary, text: String, o: Vector3, n: Vector2, key: int, twin_m: float) -> void:
	var k := _twin_key(Vector2i(floori(o.x / twin_m), floori(o.z / twin_m)), text)
	if not grid.has(k):
		grid[k] = []
	(grid[k] as Array).append({"o": o, "n": n, "key": key})


static func _twin_key(c: Vector2i, text: String) -> String:
	return "%d,%d|%s" % [c.x, c.y, text]
