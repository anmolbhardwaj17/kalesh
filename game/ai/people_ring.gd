## The people ring (P2-960, W10 of the 2026-12-03 world plan; data game/data/people/ring.json): walkers on the
## footpaths round the player on every loaded tile, pilot and frame, outside the hand drawn people zones (pd01 and pd02
## keep their own). It is a people zone made where the player is: build() turns the lane pieces round the player into
## footpath strips, each with its walkers by the area class of its middle (game/data/people/area_class.json, the
## district zone map's archetype), and game/ai/people.gd wakes it like a zone of zones.json (the walk grid asks the
## world where a body fits, so a strip that runs into a building, a parked car or a lane is cut there). The ring wakes
## again round the player when the player has gone recentre_m from its centre and no ring person is in sight (sleep_m in
## any case); a ring woken again puts its walkers down only out of sight.
## Started by people.gd itself with the game arg --people-ring=on (and --people=on in a harness run) when no zone of
## zones.json is near. Static; the pure parts are unit tested in game/tests/test_people_ring.gd.
extends RefCounted

const DATA := "res://data/people/ring.json"
const GRID := "res://data/people/area_class.json"
## The index whose world frame offset places the class grid (as ground_class.gd).
const TILE_INDEXES := ["res://world/tiles_city/index.json", "res://world/tiles/index.json", "res://world/tiles_frame/index.json"]
const NONE := 255
## Who drives on a lane that gets a footpath beside it (a lane only cycles and walkers use is not a carriageway).
const MOTOR := ["car", "auto"]
## Road classes with no footpath beside them.
const NO_FOOT := ["motorway", "motorway_link"]

static var _cfg := {}
static var _grid := {}


## ring.json (read once).
static func cfg() -> Dictionary:
	if _cfg.is_empty():
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
		_cfg = j if j is Dictionary else {}
	return _cfg


## What is wrong with a ring config (pure; [] when it is whole): the distances in order, every class with a per_km 0
## or more, a night share 0 to 1, tags and a view range [lo, hi], and a default class.
static func problems(c: Dictionary) -> Array[String]:
	var out: Array[String] = []
	for key: String in ["radius_m", "recentre_m", "sleep_m", "max_path_m", "max_walkers", "half", "sample_m", "min_path_m"]:
		if not (c.get(key) is float or c.get(key) is int) or float(c.get(key)) <= 0.0:
			out.append("%s is not a number over 0" % key)
	if out.is_empty():
		if not (float(c.recentre_m) <= float(c.sleep_m) and float(c.sleep_m) < float(c.radius_m)):
			out.append("recentre_m <= sleep_m < radius_m does not hold")
		if float(c.half) < 0.4:
			out.append("half must be 0.4 m or more (a zone path's least)")
	var classes: Dictionary = c.get("classes", {})
	if not classes.has("default"):
		out.append("classes has no default")
	for k: String in classes:
		var d: Dictionary = classes[k]
		if not (d.get("per_km") is float or d.get("per_km") is int) or float(d.per_km) < 0.0:
			out.append("class %s: per_km is not a number 0 or more" % k)
		if float(d.get("night", -1.0)) < 0.0 or float(d.get("night", -1.0)) > 1.0:
			out.append("class %s: night is not a share 0 to 1" % k)
		if not (d.get("tags") is Array) or (d.tags as Array).is_empty():
			out.append("class %s: no tags" % k)
		var v: Variant = d.get("view")
		if not (v is Array and (v as Array).size() == 2 and float(v[0]) <= float(v[1])):
			out.append("class %s: view is not [lo, hi]" % k)
	return out


## The class row of an area class (pure): its own, else the default.
static func class_def(c: Dictionary, cls: String) -> Dictionary:
	var classes: Dictionary = c.get("classes", {})
	return classes.get(cls, classes.get("default", {}))


## The area class grid: {w, h, bytes, cell_m, x0, z0 (world metres), classes} or {} without the files.
static func grid() -> Dictionary:
	if not _grid.is_empty() or not FileAccess.file_exists(GRID):
		return _grid
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(GRID))
	if not (j is Dictionary):
		return _grid
	var g: Dictionary = j
	var bytes := FileAccess.get_file_as_bytes(GRID.get_base_dir().path_join(str(g.get("file", ""))))
	if bytes.size() != int(g.get("w", 0)) * int(g.get("h", 0)) or bytes.is_empty():
		push_warning("people_ring: %s does not match its size" % GRID)
		return _grid
	var off := Vector2.ZERO
	for f: String in TILE_INDEXES:
		if not FileAccess.file_exists(f):
			continue
		var idx: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
		if idx is Dictionary and (idx as Dictionary).get("offset") is Array and (idx.offset as Array).size() == 2:
			off = Vector2(float(idx.offset[0]), float(idx.offset[1]))
			break
	_grid = {"w": int(g.w), "h": int(g.h), "bytes": bytes, "cell_m": float(g.cell_m), "x0": float(g.x0) + off.x, "z0": float(g.z0) + off.y, "classes": g.classes}
	return _grid


## The area class at a world point of a grid (pure): "" outside it or where no zone is.
static func class_in(g: Dictionary, x: float, z: float) -> String:
	if g.is_empty():
		return ""
	var i := int(floor((x - float(g.x0)) / float(g.cell_m)))
	var k := int(floor((z - float(g.z0)) / float(g.cell_m)))
	if i < 0 or k < 0 or i >= int(g.w) or k >= int(g.h):
		return ""
	var b := int((g.bytes as PackedByteArray)[k * int(g.w) + i])
	return "" if b == NONE or b >= (g.classes as Array).size() else str(g.classes[b])


static func class_at(x: float, z: float) -> String:
	return class_in(grid(), x, z)


## The busiest area class (most walkers per km) of the cell at (x, z) and the eight round it (pure): a footpath takes
## the class of the street it serves, not of the park or compound behind it (the CP inner circle's paving fell in
## the Central Park's cell, ridge_and_parks, and drew no one). "" when none of them has a class.
static func busiest(c: Dictionary, g: Dictionary, x: float, z: float) -> String:
	var best := ""
	var most := -1.0
	var step := float(g.get("cell_m", 50.0))
	for i in [-1, 0, 1]:
		for k in [-1, 0, 1]:
			var cls := class_in(g, x + i * step, z + k * step)
			if cls == "":
				continue
			var per := float(class_def(c, cls).get("per_km", 0.0))
			if per > most:
				most = per
				best = cls
	return best


## A polyline moved sideways by d metres, to its left (d > 0) or right, in the ground plane (pure). The direction at a
## point is the mean of its two segments'; heights are kept.
static func offset_line(pts: PackedVector3Array, d: float) -> PackedVector3Array:
	var out := PackedVector3Array()
	var n := pts.size()
	for i in n:
		var a := pts[maxi(i - 1, 0)]
		var b := pts[mini(i + 1, n - 1)]
		var f := Vector2(b.x - a.x, b.z - a.z)
		if f.length_squared() < 1e-8:
			out.append(pts[i])
			continue
		f = f.normalized()
		# the left of a heading f (x east, z south): (f.z, -f.x), as traffic_live.gd
		out.append(pts[i] + Vector3(f.y, 0.0, -f.x) * d)
	return out


## Points every `step` metres along a polyline, its ends included (pure).
static func resample(pts: PackedVector3Array, step: float) -> PackedVector3Array:
	var out := PackedVector3Array()
	if pts.size() < 2:
		return pts
	out.append(pts[0])
	var left := step
	for i in pts.size() - 1:
		var a := pts[i]
		var b := pts[i + 1]
		var seg := a.distance_to(b)
		var t := 0.0
		while seg - t >= left:
			t += left
			out.append(a.lerp(b, t / seg))
			left = step
		left -= seg - t
	if out[out.size() - 1].distance_to(pts[pts.size() - 1]) > 0.05:
		out.append(pts[pts.size() - 1])
	return out


## The runs of a polyline whose points are ok, each min_len metres or longer (pure). ok[i] is point i's.
static func keep_runs(pts: PackedVector3Array, ok: PackedByteArray, min_len: float) -> Array[PackedVector3Array]:
	var out: Array[PackedVector3Array] = []
	var run := PackedVector3Array()
	var length := 0.0
	for i in pts.size() + 1:
		if i < pts.size() and ok[i] != 0:
			if not run.is_empty():
				length += run[run.size() - 1].distance_to(pts[i])
			run.append(pts[i])
			continue
		if run.size() >= 2 and length >= min_len:
			out.append(run)
		run = PackedVector3Array()
		length = 0.0
	return out


## Walkers by day of each path (pure): length x per_km / 1000, the fractions carried from path to path so the total
## is the sum rounded, then scaled down to `cap` in all. `paths`: [{len, per_km}].
static func shares(paths: Array, cap: int) -> PackedInt32Array:
	var want := 0.0
	for p: Dictionary in paths:
		want += float(p.len) / 1000.0 * float(p.per_km)
	var k := minf(1.0, float(cap) / want) if want > 0.0 else 0.0
	var out := PackedInt32Array()
	var carry := 0.0
	for p: Dictionary in paths:
		var x := float(p.len) / 1000.0 * float(p.per_km) * k + carry
		var n := int(floor(x + 1e-6))
		carry = x - float(n)
		out.append(n)
	return out


## The footpath strips round `focus` as people zone paths (world metres; people.gd turns them to km): every ground lane
## piece a car or an auto may use within radius_m, offset each way past its edge, kept where no live lane is under the
## strip or just beyond it, outside the hand zones' rects. `zone_rects`: [Rect2] of zones.json bounds (world x, z).
## Nearest first up to max_path_m. [{pts: PackedVector3Array, len, mid: Vector3}]. `in_lane(x, y, z, margin) -> bool`
## answers whether a live lane is there (people_scan.gd lane_near on bins loaded round the ring: a lanes.gd closest()
## a sample cost the first ring 335 ms). `why` counts the samples left out by reason.
static func strips(lanes: RefCounted, focus: Vector3, zone_rects: Array, c: Dictionary, in_lane: Callable, why: Dictionary) -> Array:
	var half := float(c.half)
	var step := float(c.sample_m)
	var margin := float(c.get("zone_margin_m", 30.0))
	var out := []
	for id: String in lanes.near(focus.x, focus.z, float(c.radius_m)):
		var p: Dictionary = lanes.piece(id)
		if str(p.get("kind", "")) != "lane" or int(p.get("layer", 0)) != 0 or str(p.get("cls", "")) in NO_FOOT or bool(p.get("private", false)):
			continue
		var motor := false
		for m: String in MOTOR:
			motor = motor or (p.get("modes", MOTOR) as Array).has(m)
		if not motor or (p.pts as PackedVector3Array).size() < 2:
			continue
		var edge := float(p.get("width", 3.3)) * 0.5 + float(c.get("offset_m", 0.35)) + half
		for side: float in [1.0, -1.0]:
			var line := resample(offset_line(p.pts, edge * side), step)
			var beyond := offset_line(line, (half + 1.6) * side)
			var ok := PackedByteArray()
			ok.resize(line.size())
			for i in line.size():
				var q := line[i]
				var r := beyond[i]
				var bad := ""
				if Vector2(q.x - focus.x, q.z - focus.z).length() > float(c.radius_m) + 20.0:
					bad = "far"
				for rect: Rect2 in zone_rects:
					if bad == "" and rect.grow(margin).has_point(Vector2(q.x, q.z)):
						bad = "zone"
				if bad == "" and in_lane.call(q.x, q.y, q.z, half + 0.2):
					bad = "lane"
				if bad == "" and in_lane.call(r.x, r.y, r.z, 0.3):
					bad = "beyond"
				why[bad if bad != "" else "kept"] = int(why.get(bad if bad != "" else "kept", 0)) + 1
				ok[i] = 1 if bad == "" else 0
			for run: PackedVector3Array in keep_runs(line, ok, float(c.min_path_m)):
				var length := 0.0
				for i in run.size() - 1:
					length += run[i].distance_to(run[i + 1])
				out.append({"pts": run, "len": length, "mid": run[run.size() / 2]})
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return Vector2(a.mid.x - focus.x, a.mid.z - focus.z).length() < Vector2(b.mid.x - focus.x, b.mid.z - focus.z).length())
	var kept := []
	var total := 0.0
	for s: Dictionary in out:
		if total + float(s.len) > float(c.max_path_m):
			break
		total += float(s.len)
		kept.append(s)
	return kept


## The ring as a zone of zones.json round `focus` (people.gd _wake): its paths with their counts by area class,
## no stands, spots or animals. `to_km(Vector3) -> Array` turns a world point into game km. {} when no strip is found.
## `again`: a ring woken again round the player (its walkers only out of sight, its grids at the far pace).
static func build(lanes: RefCounted, focus: Vector3, zone_rects: Array, to_km: Callable, again: bool, in_lane: Callable) -> Dictionary:
	var c := cfg()
	var t0 := Time.get_ticks_usec()
	var why := {}
	var list := strips(lanes, focus, zone_rects, c, in_lane, why)
	if list.is_empty():
		return {}
	var rows := []
	var by_class := {}
	var g := grid()
	for s: Dictionary in list:
		var cls := busiest(c, g, s.mid.x, s.mid.z)
		var d := class_def(c, cls)
		rows.append({"len": s.len, "per_km": float(d.get("per_km", 0.0)), "cls": cls if cls != "" else "default", "d": d})
	var n := shares(rows, int(c.max_walkers))
	var paths := []
	for i in list.size():
		var s: Dictionary = list[i]
		var row: Dictionary = rows[i]
		var pts_km := []
		for q: Vector3 in (s.pts as PackedVector3Array):
			pts_km.append(to_km.call(q))
		paths.append({"id": "ring_%d" % i, "pts_km": pts_km, "half": float(c.half), "n": n[i], "night": roundi(float(n[i]) * float(row.d.get("night", 0.06))),
			"tags": row.d.get("tags", ["shopper"]), "cls": row.cls})
		var b: Dictionary = by_class.get(row.cls, {"paths": 0, "m": 0.0, "walkers": 0})
		b.paths = int(b.paths) + 1
		b.m = snappedf(float(b.m) + float(s.len), 0.1)
		b.walkers = int(b.walkers) + n[i]
		by_class[row.cls] = b
	var r := float(c.radius_m) + 30.0
	var lo: Array = to_km.call(focus + Vector3(-r, 0.0, r))
	var hi: Array = to_km.call(focus + Vector3(r, 0.0, -r))
	var main := ""
	var most := -1.0
	for k: String in by_class:
		if float(by_class[k].m) > most:
			most = float(by_class[k].m)
			main = k
	return {"name": "the people ring round the player (P2-960)", "centre_km": to_km.call(focus), "activate_m": 0.0, "sleep_m": float(c.sleep_m),
		"recentre_m": float(c.recentre_m), "near_m": 0.0 if again else 170.0, "unseen_fill": again, "seed": int(c.get("seed", 960)), "join_m": 1.5,
		"night_share": float(class_def(c, main).get("night", 0.06)), "female_share": float(c.get("female_share", 0.36)), "bounds_km": [lo, hi],
		"paths": paths, "stands": [], "spots": [], "animals": [], "ring": {"byClass": by_class, "main": main, "view": class_def(c, main).get("view", []), "samples": why, "buildMs": snappedf(float(Time.get_ticks_usec() - t0) / 1000.0, 0.01), "again": again}}


# ------------------------------------------------------------------ the ring on people.gd (`pp`)


## The rects of the zones of zones.json (world x, z): the ring keeps out of them.
static func zone_rects(pp: Node) -> Array:
	var out := []
	for zid: String in pp.data.get("zones", {}):
		var z: Dictionary = pp.data.zones[zid]
		var lo: Vector2 = pp.km(z.bounds_km[0])
		var hi: Vector2 = pp.km(z.bounds_km[1])
		out.append(Rect2(lo.min(hi), (hi - lo).abs()))
	return out


## With --people-ring=on (people.gd setup): the ring is on, its config sound. False (people.gd's error set) when not.
static func setup(pp: Node) -> bool:
	pp.ring.on = "--people-ring=on" in OS.get_cmdline_user_args()
	var bad := problems(cfg()) if bool(pp.ring.on) else ([] as Array[String])
	if not bad.is_empty():
		pp.error = "people ring: " + "; ".join(bad)
		print("people: %s" % pp.error)
	return bad.is_empty()


## Asleep with no zone near (people.gd _try_wake): the ring wakes round the player once the world there is in.
static func try_wake(pp: Node, focus: Vector3) -> void:
	if not bool(pp.ring.on):
		return
	var q: Dictionary = pp.city.core.info().get("queue", {})
	if int(q.get("attach", 0)) + int(q.get("reading", 0)) + int(q.get("waiting", 0)) > 0 or pp.city.lanes == null:
		return
	var ga := pp.get_node_or_null("/root/GameArgs")
	if ga != null and not bool(ga.get("world_ready")):
		return
	var again := int(pp.ring.wakes) > 0
	var r := float(cfg().radius_m) + 30.0
	var scan: RefCounted = pp.scan
	scan.load_lanes(pp.city.lanes, Rect2(focus.x - r, focus.z - r, 2.0 * r, 2.0 * r))
	var z := build(pp.city.lanes, focus, zone_rects(pp), func(p: Vector3) -> Array: return to_km(pp, p), again,
		func(px: float, py: float, pz: float, m: float) -> bool: return scan.lane_near(px, py, pz, m) != "")
	if z.is_empty():
		pp.ring.empty = int(pp.ring.empty) + 1
		return
	pp.ring.wakes = int(pp.ring.wakes) + 1
	pp.ring.last = z.ring
	pp._wake("ring", z)


## World metres to game km [x, y] (people.gd km() the other way).
static func to_km(pp: Node, p: Vector3) -> Array:
	var off: Vector2 = pp._offset
	return [snappedf((p.x - off.x) / 1000.0, 0.00001), snappedf(-(p.z - off.y) / 1000.0, 0.00001)]


## Awake as the ring (people.gd _tick): true when it should sleep now (to wake again round the player, or for a zone of
## zones.json that the player came near): past recentre_m with no ring person in sight, past sleep_m in any case.
static func should_sleep(pp: Node, focus: Vector3) -> bool:
	var c: Vector2 = pp.km(pp.zone.centre_km)
	var d := Vector2(focus.x - c.x, focus.z - c.y).length()
	for zid: String in pp.data.get("zones", {}):
		var z: Dictionary = pp.data.zones[zid]
		var zc: Vector2 = pp.km(z.centre_km)
		if Vector2(focus.x - zc.x, focus.z - zc.y).length() < float(z.get("activate_m", 300.0)):
			pp.ring.why = "zone %s" % zid
			return true
	if d > float(pp.zone.get("sleep_m", 120.0)):
		pp.ring.why = "sleep_m"
		return true
	if d < float(pp.zone.get("recentre_m", 70.0)):
		return false
	for id: int in pp.people:
		if pp._visible(pp.people[id].pos, focus):
			return false
	pp.ring.why = "recentre"
	return true


## The ring's numbers for people('info'): {on, wakes, empty (looks that found no strip), why (the last sleep), last:
## {byClass: {class: {paths, m, walkers (by day)}}, main, view (the main class's day range in view), buildMs, again}, centre (world x, z), fromCentre (m)}.
static func numbers(pp: Node) -> Dictionary:
	var out: Dictionary = (pp.ring as Dictionary).duplicate()
	if str(pp.zone_id) == "ring":
		var c: Vector2 = pp.km(pp.zone.centre_km)
		var f: Vector3 = pp._focus()
		out["centre"] = [snappedf(c.x, 0.1), snappedf(c.y, 0.1)]
		out["fromCentre"] = snappedf(Vector2(f.x - c.x, f.z - c.y).length(), 0.1)
		# the paths nearest the player: [id, class, length, metres from the player, walkers by day, share of free cells]
		var rows := []
		for pi in (pp.path_defs as Array).size():
			var wp: Dictionary = pp.walk.paths[pi]
			var free: PackedByteArray = wp.free
			var n := 0
			for b in free:
				n += 1 if b != 0 else 0
			var mid: Vector3 = (wp.pts as PackedVector3Array)[(wp.pts as PackedVector3Array).size() / 2]
			var d: Dictionary = pp.path_defs[pi].def
			rows.append([str(d.id), str(d.get("cls", "")), snappedf(float(wp.len), 0.1), snappedf(Vector2(mid.x - f.x, mid.z - f.z).length(), 0.1), int(d.n),
				snappedf(float(n) / maxf(1.0, float(free.size())), 0.01)])
		rows.sort_custom(func(a: Array, b: Array) -> bool: return float(a[3]) < float(b[3]))
		out["near"] = rows.slice(0, 10)
	return out
