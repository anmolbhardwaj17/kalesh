## Road stud placement (P2-640, IRC:35-2015 section 5): where the raised road markers stand on a tile's roads, read
## from the lane frame of the baked road faces (the same UV the road shader paints its lines from: UV.x 0..1 across a
## lane, UV.y metres along its road, UV2 the codes of the lane's two borders, tools/bake/mesh/stripfaces.ts borderMarks),
## the lane graph of the tile (class, deck layer, travel direction, gali) and the area style grid (game/data/
## road_style.json through road_look.gd load_grid: R wear, G paint). Pure arrays, safe on a worker thread.
##   - which roads: arterials and up (motorway, trunk, primary, secondary and their links) with painted lines; none on
##     tertiary roads, lanes and galis, none where the area has no paint;
##   - where on the road: lane lines (code 1) in the middle of the gap between two dashes (IRC 5.3.1; the shader's
##     dashes are 3 m on, 4.5 m off from s = 0), the centre line (code 2) on it, the edge lines (code 3) on the painted
##     edge line 0.28 m inside the lane border (IRC 5.3.5); lane and centre line studs only on the fast roads
##     (motorway, trunk and NH, flyover and elevated decks: owner 2026-11-28, P2-652), so an ordinary city arterial
##     carries only its edge rows (red on the left edge, yellow on the median edge), none in the middle of the road;
##   - colour (IRC 5.4): white on lane and centre lines, red on the left (shoulder side) edge, yellow on the right
##     (median side) edge of a carriageway; left and right of the lane's travel direction (traffic keeps left);
##   - spacing: 7.5 m on expressways, highways and decks, 15 m on other arterials (whole dash periods near IRC's 9 m and
##     18 m, so a stud never lands on a dash);
##   - the solar LED kind on the edge and centre lines of expressways, NH, flyovers and the high-grade areas (wear of
##     the style grid at most HIGH_WEAR: Lutyens, the Central Vista, Kartavya Path); lane lines keep the passive kind;
##   - condition by area grade: rich (wear <= 0.3) full rows; middle some missing, a few cracked or sunk; poor (wear
##     over 0.6) long gaps, many cracked or sunk, and none at all where the paint is mostly gone (paint under 0.35).
## One stud: 16 floats in MultiMesh buffer order (12 of the transform, world metres, then the custom data: colour
## 0 white 1 yellow 2 red, state 0 whole 1 cracked 2 sunk 3 dead LED, active 0 or 1, blink phase 0..1).
extends RefCounted

const ARTERIAL := ["motorway", "trunk", "primary", "secondary"]
const FAST := ["motorway", "trunk"]
## IRC 5.5 spacing in whole dash periods (the road shader's dash period is 7.5 m, 3 m painted from s = 0)
const DASH_PERIOD := 7.5
const GAP_MID := 5.25
const STEP_FAST := 7.5
const STEP_ARTERIAL := 15.0
## the painted edge line's middle, metres inside the lane border (road_b.gdshader: abs(d - 0.28))
const EDGE_IN := 0.28
## the area grades by the style grid's wear
const RICH_WEAR := 0.3
const POOR_WEAR := 0.6
const HIGH_WEAR := 0.25
## per grade: [missing share, cracked share, sunk share]
const CONDITION := {"rich": [0.02, 0.02, 0.0], "mid": [0.14, 0.08, 0.05], "poor": [0.38, 0.2, 0.12]}
## a dead solar stud (its LED gone) by grade
const DEAD := {"rich": 0.0, "mid": 0.08, "poor": 0.25}
## the chunk side the draw node culls by (m)
const CHUNK := 50.0
## a blink run along the road (m): studs of one run blink together
const RUN_M := 120.0
const LANE_CELL := 8.0
const LANE_REACH := 6.0
const MARK_CELL := 2.0
const FLOATS := 16


## The studs of one tile: {chunks: {Vector2i: PackedFloat32Array}, count, counts: {grade: {placed, missing, cracked,
## sunk, active, dead}, by_class: {cls: placed}, skipped: {class, paint, gali, marking}}}.
## `roads`: [{pos (world), uv, uv2, idx}] the tile's road surfaces; `lanes`: [{cls, layer, gali, pts (world)}];
## `marks`: world points of the tile's painted marks (stop lines, zebras); `grid`: road_look.gd load_grid() or {}.
static func place(roads: Array, lanes: Array, marks: PackedVector3Array, grid: Dictionary) -> Dictionary:
	var out := {"chunks": {}, "count": 0, "counts": {}, "by_class": {}, "skipped": {"class": 0, "paint": 0, "gali": 0, "marking": 0, "dup": 0, "slow_line": 0}}
	for g: String in CONDITION:
		out.counts[g] = {"placed": 0, "missing": 0, "cracked": 0, "sunk": 0, "active": 0, "dead": 0}
	var lane_grid := _lane_grid(lanes)
	var mark_set := {}
	for p in marks:
		mark_set[Vector2i(floori(p.x / MARK_CELL), floori(p.z / MARK_CELL))] = true
	var seen := {}
	for r: Dictionary in roads:
		var pos: PackedVector3Array = r.pos
		var uv: PackedVector2Array = r.uv
		var uv2: PackedVector2Array = r.uv2
		var idx: PackedInt32Array = r.idx
		if uv.size() != pos.size() or uv2.size() != pos.size():
			continue
		for t in range(0, idx.size() - 2, 3):
			for e in 3:
				var ia := idx[t + e]
				var ib := idx[t + (e + 1) % 3]
				var ic := idx[t + (e + 2) % 3]
				var side := _border(uv[ia].x, uv[ib].x)
				if side < 0:
					continue
				var code := int(roundf(uv2[ia].x if side == 0 else uv2[ia].y))
				if code < 1 or code > 3:
					continue
				_segment(out, seen, pos[ia], pos[ib], uv[ia].y, uv[ib].y, pos[ic], code, lane_grid, mark_set, grid)
	return out


## 0 when both ends lie on a lane's u = 0 border, 1 on its u = 1 border, -1 otherwise.
static func _border(ua: float, ub: float) -> int:
	if ua < 0.01 and ub < 0.01:
		return 0
	if ua > 0.99 and ub > 0.99:
		return 1
	return -1


static func _segment(out: Dictionary, seen: Dictionary, a: Vector3, b: Vector3, sa: float, sb: float, inner: Vector3, code: int,
		lane_grid: Dictionary, mark_set: Dictionary, grid: Dictionary) -> void:
	var len_s := absf(sb - sa)
	if len_s < 1e-3:
		return
	var mid := (a + b) * 0.5
	var lane := _nearest_lane(lane_grid, mid)
	if lane.is_empty():
		return
	var cls := str(lane.cls).trim_suffix("_link")
	if not cls in ARTERIAL:
		out.skipped["class"] += 1
		return
	if bool(lane.get("gali", false)):
		out.skipped.gali += 1
		return
	var st := style_at(grid, mid.x, mid.z)
	var wear: float = st.x
	var paint: float = st.y
	var grade := "rich" if wear <= RICH_WEAR else ("mid" if wear <= POOR_WEAR else "poor")
	# no paint, no studs; an edge line is painted only on a main road (road_b.gdshader `main_road`)
	if paint <= 0.12 or (grade == "poor" and paint < 0.35) or (code == 3 and paint <= 0.55):
		out.skipped.paint += 1
		return
	var fast := cls in FAST or int(lane.layer) > 0
	# white lane and centre line studs only on the fast roads; a city arterial keeps its edge rows (P2-652)
	if code != 3 and not fast:
		out.skipped.slow_line += 1
		return
	var step := STEP_FAST if fast else STEP_ARTERIAL
	var high := fast or wear <= HIGH_WEAR
	# the lane frame here: along the border, across (into the lane), up
	var along := Vector3(b.x - a.x, 0.0, b.z - a.z)
	if along.length_squared() < 1e-8:
		return
	along = along.normalized()
	var to_in := inner - a
	var across := Vector3(-along.z, 0.0, along.x)
	if across.dot(to_in) < 0.0:
		across = -across
	var travel: Vector3 = lane.dir
	# the outward side of the border against the travel direction: right of travel is the median side
	var right := Vector3(-travel.z, 0.0, travel.x)
	var colour := 0
	if code == 3:
		colour = 1 if (-across).dot(right) > 0.0 else 2
	var lo := minf(sa, sb)
	var hi := maxf(sa, sb)
	var phase := GAP_MID if code == 1 else GAP_MID
	var k0 := ceili((lo - phase) / step)
	var s := phase + k0 * step
	while s < hi:
		var f := (s - sa) / (sb - sa)
		var p := a.lerp(b, f)
		if code == 3:
			p += across * EDGE_IN
		_one(out, seen, p, along, s, colour, code, grade, high, mark_set)
		s += step


static func _one(out: Dictionary, seen: Dictionary, p: Vector3, along: Vector3, s: float, colour: int, code: int, grade: String,
		high: bool, mark_set: Dictionary) -> void:
	# one stud per spot: the line between two lanes is a border of both
	var key := Vector2i(roundi(p.x * 2.0), roundi(p.z * 2.0))
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			if seen.has(key + Vector2i(dx, dz)):
				out.skipped.dup += 1
				return
	seen[key] = true
	var mc := Vector2i(floori(p.x / MARK_CELL), floori(p.z / MARK_CELL))
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			if mark_set.has(mc + Vector2i(dx, dz)):
				out.skipped.marking += 1
				return
	var c: Dictionary = out.counts[grade]
	var cond: Array = CONDITION[grade]
	var ix := roundi(p.x * 10.0)
	var iz := roundi(p.z * 10.0)
	# missing in stretches: a stretch of 60 m has its own share, so the gaps come in runs, not evenly
	var stretch := hash01(floori(s / 60.0), code, roundi(p.x / 200.0) * 7 + roundi(p.z / 200.0))
	if hash01(ix, iz, 1) < float(cond[0]) * (0.3 + 1.4 * stretch):
		c.missing += 1
		return
	var state := 0
	var hs := hash01(ix, iz, 2)
	if hs < float(cond[1]):
		state = 1
	elif hs < float(cond[1]) + float(cond[2]):
		state = 2
	var active := high and code != 1
	if active and state == 0 and hash01(ix, iz, 3) < float(DEAD[grade]):
		state = 3
	var up := Vector3.UP
	var y_off := 0.0
	var yaw := (hash01(ix, iz, 4) - 0.5) * 0.05
	if state == 2:
		# sunk: pressed into the asphalt and tipped
		y_off = -0.011
		up = Vector3(hash01(ix, iz, 5) - 0.5, 4.0, hash01(ix, iz, 6) - 0.5).normalized()
	var x_ax := along.rotated(Vector3.UP, yaw)
	var z_ax := x_ax.cross(up).normalized()
	x_ax = up.cross(z_ax).normalized()
	var o := p + Vector3(0.0, y_off, 0.0)
	var buf := PackedFloat32Array([x_ax.x, up.x, z_ax.x, o.x, x_ax.y, up.y, z_ax.y, o.y, x_ax.z, up.z, z_ax.z, o.z,
		float(colour), float(state), 1.0 if active else 0.0, hash01(floori(s / RUN_M), roundi(p.x / 400.0), roundi(p.z / 400.0))])
	var ck := Vector2i(floori(p.x / CHUNK), floori(p.z / CHUNK))
	if not out.chunks.has(ck):
		out.chunks[ck] = PackedFloat32Array()
	var arr: PackedFloat32Array = out.chunks[ck]
	arr.append_array(buf)
	out.chunks[ck] = arr
	out.count += 1
	c.placed += 1
	if state == 1:
		c.cracked += 1
	elif state == 2:
		c.sunk += 1
	elif state == 3:
		c.dead += 1
	if active:
		c.active += 1


## The style grid at a world point: Vector2(wear, paint) 0..1 (the defaults 0.5, 0.6 off the grid or without it).
static func style_at(grid: Dictionary, x: float, z: float) -> Vector2:
	if grid.is_empty():
		return Vector2(0.5, 0.6)
	var r: Vector4 = grid.rect
	var cx := floori((x - r.x) / r.z)
	var cz := floori((z - r.y) / r.z)
	if cx < 0 or cz < 0 or cx >= int(grid.w) or cz >= int(grid.h):
		return Vector2(0.5, 0.6)
	var o := (cz * int(grid.w) + cx) * 4
	var rgba: PackedByteArray = grid.rgba
	return Vector2(rgba[o] / 255.0, rgba[o + 1] / 255.0)


## A small integer hash to 0..1 (the same on every machine and run).
static func hash01(a: int, b: int, c: int) -> float:
	var n := (a * 73856093) ^ (b * 19349663) ^ (c * 83492791)
	n = (n ^ (n >> 13)) * 1274126177
	n = n ^ (n >> 16)
	return float(n & 0xFFFF) / 65535.0


## Lane segments by cell: {Vector2i: [[a, b, lane dict]]}.
static func _lane_grid(lanes: Array) -> Dictionary:
	var g := {}
	for l: Dictionary in lanes:
		var pts: PackedVector3Array = l.pts
		for i in range(1, pts.size()):
			var a := pts[i - 1]
			var b := pts[i]
			var c0 := Vector2i(floori(minf(a.x, b.x) / LANE_CELL), floori(minf(a.z, b.z) / LANE_CELL))
			var c1 := Vector2i(floori(maxf(a.x, b.x) / LANE_CELL), floori(maxf(a.z, b.z) / LANE_CELL))
			for cx in range(c0.x, c1.x + 1):
				for cz in range(c0.y, c1.y + 1):
					var k := Vector2i(cx, cz)
					if not g.has(k):
						g[k] = []
					(g[k] as Array).append([a, b, l])
	return g


## The lane piece nearest a point within LANE_REACH: {cls, layer, gali, dir (travel, flat unit)} or {}.
static func _nearest_lane(g: Dictionary, p: Vector3) -> Dictionary:
	var best := LANE_REACH * LANE_REACH
	var out := {}
	var c := Vector2i(floori(p.x / LANE_CELL), floori(p.z / LANE_CELL))
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			for seg: Array in g.get(c + Vector2i(dx, dz), []):
				var a: Vector3 = seg[0]
				var b: Vector3 = seg[1]
				var ab := Vector2(b.x - a.x, b.z - a.z)
				var ap := Vector2(p.x - a.x, p.z - a.z)
				var l2 := ab.length_squared()
				var t := clampf(ap.dot(ab) / l2, 0.0, 1.0) if l2 > 1e-8 else 0.0
				var d2 := (ap - ab * t).length_squared()
				if d2 < best and l2 > 1e-8:
					best = d2
					var l: Dictionary = seg[2]
					var dn := ab.normalized()
					out = {"cls": l.cls, "layer": l.layer, "gali": l.get("gali", false), "dir": Vector3(dn.x, 0.0, dn.y)}
	return out
