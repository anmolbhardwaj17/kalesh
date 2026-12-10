## The lane reader's join check (P2-1097, TRAFFIC_FOUNDATION.md section 3.10): every `next` and `back` link of the
## loaded lane pieces (lanes.gd), the bridges across the pilot outline among them, is checked once its two ends are
## loaded. A `next` link joins when the next piece starts within JOIN_M of this piece's end, a `back` link when the
## back piece ends within JOIN_M of this piece's start. A link that does not join (the bake's wrong-way junction links:
## about 1 in 11 round CP lead a junction path into a lane that ENDS where the path ends) is retargeted to the piece
## that does join there (same kind as the wrong one, turning less than 90 degrees, a mode in common; the same road
## first, then the straightest, the nearest, the smallest id), else dropped; a junction path left with no `next` takes
## the lane that starts at its end. Counted by source: pilot, frame (f: tiles), rim (the composite's rim tiles),
## bridge (lanes.gd bridge_next). The bake and the tile bytes stay as they are (the map is locked); each piece keeps its
## links as read in `nx0` and `bk0`.
## Cost: a tile's own links are checked on its worker (local(), in lanes.gd prepare); the main thread checks again only
## the pieces whose links reach another tile or that were changed or left short, and the loaded ones a new tile can
## change (a piece naming one of its pieces, a changed or short piece whose end it reaches).
extends RefCounted

## Two link ends closer than this join, metres (traffic_geo.gd JOIN_M).
const JOIN_M := 2.0
## Side of an end point cell, metres.
const CELL := 4.0
## Sources of a link.
const SOURCES := ["pilot", "frame", "rim", "bridge"]

## The lanes system's piece table (lanes.gd pieces, shared: never a reference to the system, which owns this).
var pieces: Dictionary
## Tile key -> its end point index (local(): s, e, box).
var _parts := {}
## Piece id -> {id of a piece whose links as read name it from another tile: true} (kept for unloaded pieces too).
var _refs := {}
## Ids of loaded pieces with a changed link or left short: a new tile near their ends may change them.
var _watch := {}
## "<source>/<next|back>/<retarget|drop|add>" -> links of the loaded pieces now so.
var tally := {}
## Main thread time spent in on_attach, microseconds (the reader's cost, printed by the tests).
var cost_us := 0
## Pieces checked again on the main thread (cost_us's work).
var cleaned := 0


func _init(table: Dictionary) -> void:
	pieces = table


## Worker thread (or a hand-made part): indexes a tile's pieces by their end points, checks their links against the
## tile alone and lists what the main thread must check again. {s, e (cell -> ids starting / ending there), box (Rect2
## of the end points), glob (ids), cross ([from, to] links to pieces of other tiles)}.
static func local(list: Array) -> Dictionary:
	var table := {}
	var jx := {"s": {}, "e": {}, "box": Rect2(), "glob": [], "cross": []}
	var first := true
	for p: Dictionary in list:
		table[p.id] = p
		var pts: PackedVector3Array = p.pts
		if pts.is_empty():
			continue
		for v: Vector3 in [pts[0], pts[pts.size() - 1]]:
			if first:
				jx.box = Rect2(v.x, v.z, 0.0, 0.0)
				first = false
			else:
				jx.box = (jx.box as Rect2).expand(Vector2(v.x, v.z))
		_put(jx.s, pts[0], p.id)
		_put(jx.e, pts[pts.size() - 1], p.id)
	for p: Dictionary in list:
		var fx := _clean(p, table, [jx])
		var away := false
		for links: Array in [p.nx0, p.bk0]:
			for r: Variant in links:
				if not table.has(str(r)):
					away = true
					jx.cross.append([p.id, str(r)])
		if away or not fx.is_empty() or bool(p.short):
			jx.glob.append(p.id)
			p["fxw"] = fx
			p["away"] = away
	return jx


## After a tile's pieces joined the table: its index, then a second check of every piece its arrival can change.
func on_attach(key: Variant, part: Dictionary) -> void:
	var t0 := Time.get_ticks_usec()
	if not part.has("jx"):
		part["jx"] = local(part.pieces)
	var jx: Dictionary = part.jx
	_parts[key] = jx
	for c: Array in jx.cross:
		if not _refs.has(c[1]):
			_refs[c[1]] = {}
		_refs[c[1]][c[0]] = true
	var dirty := {}
	var box := (jx.box as Rect2).grow(JOIN_M)
	var others: Array = []
	for k: Variant in _parts:
		if k != key and box.intersects((_parts[k].box as Rect2).grow(JOIN_M)):
			others.append(_parts[k])
	for id: String in jx.glob:
		var p: Dictionary = pieces.get(id, {})
		if p.is_empty():
			continue
		if (bool(p.get("away", false)) and _reaches_loaded(p)) or _touches(p, others):
			dirty[id] = true
			continue
		# changed or short with no other tile near its ends: the worker's check stands until one comes
		_count(p.get("fxn", []), -1)
		p["fxn"] = p.fxw
		_count(p.fxw, 1)
		_watch[id] = true
	for p: Dictionary in part.pieces:
		for r: String in _refs.get(p.id, {}):
			dirty[r] = true
	var mine := [jx]
	for id: String in _watch:
		var q: Dictionary = pieces.get(id, {})
		if q.is_empty():
			continue
		var pts: PackedVector3Array = q.pts
		var a := pts[0]
		var z := pts[pts.size() - 1]
		if (box.has_point(Vector2(a.x, a.z)) or box.has_point(Vector2(z.x, z.z))) and q.tile != key and _touches(q, mine):
			dirty[id] = true
	for id: String in dirty:
		var p: Dictionary = pieces.get(id, {})
		if not p.is_empty():
			clean(p)
			cleaned += 1
	cost_us += Time.get_ticks_usec() - t0


## Before pieces leave the table: out of the counts. Links that name them stay (an unloaded id is a way on into a tile
## not loaded); they are checked again when the piece comes back.
func on_dispose(gone: Array) -> void:
	for p: Dictionary in gone:
		_count(p.get("fxn", []), -1)
		p.erase("fxn")
		_watch.erase(p.id)


## True when one of the end point indexes `parts` holds a piece starting near p's end or ending near p's start (a
## piece there can change p's links).
static func _touches(p: Dictionary, parts: Array) -> bool:
	var pts: PackedVector3Array = p.pts
	if pts.is_empty():
		return false
	var a := pts[0]
	var z := pts[pts.size() - 1]
	for jx: Dictionary in parts:
		var box := (jx.box as Rect2).grow(JOIN_M)
		if box.has_point(Vector2(z.x, z.z)) and not _near(jx.s, z).is_empty():
			return true
		if box.has_point(Vector2(a.x, a.z)) and not _near(jx.e, a).is_empty():
			return true
	return false


## True when a link of p as read names a loaded piece of another tile.
func _reaches_loaded(p: Dictionary) -> bool:
	for links: Array in [p.nx0, p.bk0]:
		for r: Variant in links:
			var q: Dictionary = pieces.get(str(r), {})
			if not q.is_empty() and q.tile != p.tile:
				return true
	return false


## A tile left: its end point index goes.
func drop_part(key: Variant) -> void:
	_parts.erase(key)


## Main thread: p's clean `next` and `back` against every loaded piece, counted.
func clean(p: Dictionary) -> void:
	_count(p.get("fxn", []), -1)
	var fx := _clean(p, pieces, _parts.values())
	p["fxn"] = fx
	_count(fx, 1)
	if fx.is_empty() and not bool(p.short):
		_watch.erase(p.id)
	else:
		_watch[p.id] = true


## Works out p's clean `next` and `back` from its links as read (nx0, bk0) against `table` (id -> piece) and the end
## point indexes `parts`; sets p.next, p.back, p.short. The changes made, as "<source>/<side>/<what>".
static func _clean(p: Dictionary, table: Dictionary, parts: Array) -> Array:
	var fx: Array = []
	var pts: PackedVector3Array = p.pts
	if pts.is_empty():
		p["next"] = (p.nx0 as Array).duplicate()
		p["back"] = (p.bk0 as Array).duplicate()
		p["short"] = false
		return fx
	var nx := _side(p, p.nx0, true, fx, table, parts)
	var bk := _side(p, p.bk0, false, fx, table, parts)
	if str(p.kind) == "path" and nx.is_empty():
		var alt := joiner(p, {}, true, table, parts)
		if alt != "":
			nx.append(alt)
			fx.append("%s/next/add" % p.src)
	p["next"] = nx
	p["back"] = bk
	var short := str(p.kind) == "path" and nx.is_empty()
	for f: String in fx:
		short = short or f.ends_with("drop")
	p["short"] = short
	return fx


## One side's clean list: links to pieces not in `table` kept, joining ones kept, the rest retargeted or dropped.
static func _side(p: Dictionary, raw: Array, fwd: bool, fx: Array, table: Dictionary, parts: Array) -> Array:
	var out: Array = []
	for r: Variant in raw:
		var id := str(r)
		var q: Dictionary = table.get(id, {})
		if q.is_empty() or (q.pts as PackedVector3Array).is_empty() or joined(p, q, fwd):
			if not id in out:
				out.append(id)
			continue
		var src := "bridge" if id in (p.br as Array) else str(p.src)
		var side := "next" if fwd else "back"
		var alt := joiner(p, q, fwd, table, parts)
		if alt != "" and not alt in out:
			out.append(alt)
			fx.append("%s/%s/retarget" % [src, side])
		else:
			# no piece joins there, or the one that does is a link of p already: the wrong link goes
			fx.append("%s/%s/drop" % [src, side])
	return out


## True when q goes on from p's end (fwd) or leads into p's start (not fwd) within JOIN_M.
static func joined(p: Dictionary, q: Dictionary, fwd: bool) -> bool:
	var a: PackedVector3Array = p.pts
	var b: PackedVector3Array = q.pts
	if a.is_empty() or b.is_empty():
		return false
	var at := a[a.size() - 1] if fwd else a[0]
	var to := b[0] if fwd else b[b.size() - 1]
	return at.distance_squared_to(to) <= JOIN_M * JOIN_M


## The piece that joins p at its end (fwd: it starts there) or its start (it ends there), in place of `wrong` (same
## kind as it; a lane when `wrong` is empty), turning less than 90 degrees, with a mode p has; the same road as `wrong`
## first, then the straightest, the nearest, the smallest id. Looked up in the end point indexes `parts` whose box
## reaches the point, read from `table`. "" when none.
static func joiner(p: Dictionary, wrong: Dictionary, fwd: bool, table: Dictionary, parts: Array) -> String:
	var a: PackedVector3Array = p.pts
	var at := a[a.size() - 1] if fwd else a[0]
	var d := _dir(a, fwd)
	var modes: Array = p.get("modes", [])
	var kind := str(wrong.kind) if not wrong.is_empty() else "lane"
	var best := ""
	var best_key: Array = []
	for jx: Dictionary in parts:
		if not (jx.box as Rect2).grow(JOIN_M).has_point(Vector2(at.x, at.z)):
			continue
		for id: String in _near(jx.s if fwd else jx.e, at):
			if id == p.id:
				continue
			var q: Dictionary = table.get(id, {})
			if q.is_empty() or str(q.kind) != kind or not joined(p, q, fwd):
				continue
			var turn := d.dot(_dir(q.pts, not fwd))
			if turn <= 0.0 or not _shares(q.get("modes", []), modes):
				continue
			var b: PackedVector3Array = q.pts
			var gap := at.distance_to(b[0] if fwd else b[b.size() - 1])
			var same := 0 if not wrong.is_empty() and str(q.get("of", "")) == str(wrong.get("of", "")) else 1
			var key := [same, -snappedf(turn, 0.001), snappedf(gap, 0.01), id]
			if best == "" or _less(key, best_key):
				best = id
				best_key = key
	return best


## joiner() against every loaded piece (tests, probes).
func joiner_loaded(p: Dictionary, fwd := true) -> String:
	return joiner(p, {}, fwd, pieces, _parts.values())


## The links of the loaded pieces now retargeted, dropped or added, by source and side: {"pilot": {"next": {retarget,
## drop, add}, "back": {...}}, ...}.
func report() -> Dictionary:
	var out := {}
	for s: String in SOURCES:
		out[s] = {"next": {"retarget": 0, "drop": 0, "add": 0}, "back": {"retarget": 0, "drop": 0, "add": 0}}
	for k: String in tally:
		var f := k.split("/")
		if f.size() == 3 and out.has(f[0]):
			out[f[0]][f[1]][f[2]] = int(tally[k])
	return out


func _count(fx: Array, sign: int) -> void:
	for f: String in fx:
		tally[f] = int(tally.get(f, 0)) + sign
		if int(tally[f]) == 0:
			tally.erase(f)


## The flat unit direction of a piece away from its end (at_end) or into its start: p's way at the joint.
static func _dir(pts: PackedVector3Array, at_end: bool) -> Vector2:
	var a := pts[maxi(0, pts.size() - 2)] if at_end else pts[0]
	var b := pts[pts.size() - 1] if at_end else pts[mini(1, pts.size() - 1)]
	return Vector2(b.x - a.x, b.z - a.z).normalized()


static func _shares(a: Array, b: Array) -> bool:
	for m: Variant in a:
		if m in b:
			return true
	return false


static func _less(a: Array, b: Array) -> bool:
	for i in a.size():
		if a[i] != b[i]:
			return a[i] < b[i]
	return false


static func _put(grid: Dictionary, v: Vector3, id: String) -> void:
	var c := Vector2i(floori(v.x / CELL), floori(v.z / CELL))
	if not grid.has(c):
		grid[c] = [id]
	else:
		(grid[c] as Array).append(id)


## The ids in the cells within JOIN_M of v (a superset of those within JOIN_M).
static func _near(grid: Dictionary, v: Vector3) -> Array:
	var out: Array = []
	for cx in range(floori((v.x - JOIN_M) / CELL), floori((v.x + JOIN_M) / CELL) + 1):
		for cz in range(floori((v.z - JOIN_M) / CELL), floori((v.z + JOIN_M) / CELL) + 1):
			out.append_array(grid.get(Vector2i(cx, cz), []))
	return out
