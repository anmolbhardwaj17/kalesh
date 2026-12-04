## The wear decals of the golden street (P2-754, RP-160): the signs of use the recipe table game/data/wear_decals.json
## asks for, as quads of P2-753's decal atlases (game/assets/decals/wall and ground: each cell's uv and real size), on by
## default inside the corridor (--style-off=wear turns them off for the A/B; they need no surface sets). Wall marks lie on
## the kit module bays (buildings.gd hands over every module of the corridor: part and world transform) a layer step
## (layers.gd) off the wall skin; ground marks lie on the ground the rays find out from each ground floor bay: the
## footpath to the kerb drop, then the kerb foot and the near carriageway; the Chowk (no kerb) is paving out to 6 m.
## Counts follow the recipe along each plot's front (error diffusion, rounded: a plot's count is its recipe within half a mark);
## the cell and the place in the bay are hashed from the plot id and the bay's place, so a reload keeps every mark.
## Drawn as one mesh per 125 m cell and material (wall stains, wall prints, ground, dark ground): at most 4 draw calls a cell; each
## mark fades out by distance in its own pixels (fade_m), the cell's mesh is culled past CULL_M.
## `plan` is pure but for the atlases (the unit test feeds it a synthetic front and a flat ground); `build` makes nodes.
extends RefCounted

const DATA := "res://data/wear_decals.json"
## (P2-1024) the placed plans are kept in the baked store (baked_libs.gd), one entry per tile
const BakedLibs := preload("res://world/baked/baked_libs.gd")
## the plans' key follows this file and the whole streamed world's code (what makes the ground the rays find)
const PLAN_ROOTS := ["res://world/kits/wear_decals.gd", "res://world/world_stream.gd"]
const WALL_DIR := "res://assets/decals/wall/"
const GROUND_DIR := "res://assets/decals/ground/"
const CELL_M := 125.0
## ticks a waiting tile tries for its ground before its marks go down without it
const WEAR_TRIES := 240
const CULL_M := 160.0
## the module frame's wall skin (module_mesh.gd SKIN) and the step between marks on one bay (layers.gd PAINT)
const SKIN := 0.05
const PAINT := 0.004
## ground marks: the lift over the ground and the step between marks of one bay; a mark whose corners differ by more
## than FLAT_M (it would bridge a kerb or a step) is left out
const LIFT := 0.012
const LIFT_STEP := 0.003
const FLAT_M := 0.05
## the kerb: a drop of KERB_DROP or more on the way out; the rays start RAY_UP over the bay's foot (under awnings)
const KERB_DROP := 0.08
const RAY_UP := 0.6
const MARCH_M := 8.0
const MARCH_STEP := 0.25
## the open ground's sample grid (m) and how near a carriageway lane's middle a sample is road (m past half its width)
const OPEN_STEP := 2.5
const LANE_PAD := 0.6
const OPEN_FP_M := 6.0
## the stains' multiply (soot and damp grime on paint; tracer_decals.gd STAIN)
const STAIN := Color(0.34, 0.29, 0.26)

## on unless --style-off=wear (setup); the tile index offset (km to world)
static var on := false
## (P2-1024) false with --style-off=wear_cache: every tile's plans made by rays (the A/B)
static var cache_on := true
## (P2-1024) the plans' code key, worked out on a thread of its own from the city's setup (reading and hashing the
## world code's closure is about 0.35 s: on the main thread it held the Chowk boot's ready)
static var _key_thread: Thread = null
static var off := Vector2.ZERO
static var _recipe := {}
static var _cells := {}
static var _mats := {}
## the stats of the live placement (buildings.gd info: city('buildings').wear)
static var stats := {"placed": 0, "byRule": {}, "expected": {}, "byPlot": {}, "cells": 0, "maxCallsPerCell": 0, "tiles": 0, "skipped": 0, "planHits": 0, "planMs": 0}


## Main thread, once per streamed city: the switch and the index offset.
static func setup(world: Node, style_off: PackedStringArray) -> void:
	on = not "wear" in style_off and world != null and world.get("index") != null
	cache_on = not "wear_cache" in style_off
	if on and cache_on and BakedLibs.enabled() and _key_thread == null:
		_key_thread = Thread.new()
		_key_thread.start(func() -> String: return BakedLibs.code_key(PLAN_ROOTS), Thread.PRIORITY_LOW)
		if not world.tree_exiting.is_connected(join_key):
			world.tree_exiting.connect(join_key)
	if on:
		var o: Array = ((world.get("index") as RefCounted).get("raw") as Dictionary).get("offset", [0.0, 0.0])
		off = Vector2(float(o[0]), float(o[1]))
		recipe()
		cells()


## (P2-1024) Joins the code key's thread once it is done (`force`: waits for it; a city that goes).
static func join_key(force := true) -> void:
	if _key_thread != null and (force or not _key_thread.is_alive()):
		_key_thread.wait_to_finish()
		_key_thread = null


## A corridor bay for plan: `xf` in the tile frame, `origin` the tile's.
static func bay(part: String, xf: Transform3D, origin: Vector3) -> Dictionary:
	xf.origin += origin
	return {"part": part, "xf": xf, "plot": plot_of(xf.origin.x, xf.origin.z, off)}


static func recipe() -> Dictionary:
	if _recipe.is_empty():
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
		_recipe = j if j is Dictionary else {"rules": []}
	return _recipe


## Every atlas cell of both atlases by id ({uv, size_m, anchor, atlas}).
static func cells() -> Dictionary:
	if _cells.is_empty():
		for a: String in ["wall", "ground"]:
			var dir := WALL_DIR if a == "wall" else GROUND_DIR
			var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir + "atlas.json"))
			if not j is Dictionary:
				push_warning("wear decals: no %satlas.json (P2-753)" % dir)
				continue
			for e: Dictionary in (j as Dictionary).get("entries", []):
				var c := e.duplicate()
				c["atlas"] = a
				_cells[str(e.id)] = c
	return _cells


## Game km of a world point (the tile index offset `off`, traffic_zone.gd km_world).
static func km_of(wx: float, wz: float, off: Vector2) -> Vector2:
	return Vector2((wx - off.x) / 1000.0, (off.y - wz) / 1000.0)


static func _in(box: Array, k: Vector2) -> bool:
	return k.x >= float(box[0]) and k.x <= float(box[1]) and k.y >= float(box[2]) and k.y <= float(box[3])


static func _in_any(boxes: Array, k: Vector2) -> bool:
	for b: Array in boxes:
		if _in(b, k):
			return true
	return false


static func in_corridor(wx: float, wz: float, off: Vector2) -> bool:
	var k := km_of(wx, wz, off)
	for b: Array in recipe().get("corridor_km", []):
		if _in(b, k):
			return true
	return false


## The golden plot a world point stands in ("" none; the first box wins).
static func plot_of(wx: float, wz: float, off: Vector2) -> String:
	var k := km_of(wx, wz, off)
	var plots: Dictionary = recipe().get("plots", {})
	for id: String in plots:
		if _in(plots[id], k):
			return id
	return ""


## A stable number in [0, 1) from a plot, a place and a salt.
static func h01(plot: String, p: Vector3, salt: int) -> float:
	var h := hash([plot, roundi(p.x * 4.0), roundi(p.y * 4.0), roundi(p.z * 4.0), salt])
	return float(h & 0xffff) / 65536.0


static func _matches(part: String, on: Array) -> bool:
	return on.has(part)


## The plan of every mark: `bays` [{part, xf (world Transform3D of the module), plot}], `height` (x, z, from_y) -> y or
## NAN. Answers {quads: [{rule, cell, mat, corners [bl, br, tr, tl], normal, tangent}], counts {rule: n}, expected
## {rule: amount}, byPlot {plot: {rule: n}}, skipped}.
static func plan(bays: Array, height: Callable) -> Dictionary:
	var rules: Array = recipe().get("rules", [])
	var cs := cells()
	var out := {"quads": [], "counts": {}, "expected": {}, "byPlot": {}, "skipped": 0}
	for r: Dictionary in rules:
		out.counts[r.id] = 0
		out.expected[r.id] = 0.0
	# along each plot's front in order (x then z of the bay), so the carried counts spread evenly
	var order := bays.duplicate()
	order.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		if str(a.plot) != str(b.plot):
			return str(a.plot) < str(b.plot)
		var pa: Vector3 = (a.xf as Transform3D).origin
		var pb: Vector3 = (b.xf as Transform3D).origin
		return pa.x + pa.z * 0.37 + pa.y * 0.011 < pb.x + pb.z * 0.37 + pb.y * 0.011)
	var acc := {}
	for bay: Dictionary in order:
		var part := str(bay.part)
		var xf: Transform3D = bay.xf
		var plot := str(bay.plot)
		var bw := xf.basis.x.length() * 3.0
		var bh := xf.basis.y.length() * 3.2
		var ground := {}
		if part.begins_with("gf_"):
			ground = _measure(xf, height)
		var rank := 0
		for ri in rules.size():
			var r: Dictionary = rules[ri]
			var amount := 0.0
			var is_wall := str(r.surface) == "wall"
			var zone := str(r.get("zone", ""))
			if is_wall:
				if not _matches(part, r.on):
					continue
				amount = _amount(r, bw, bh * bw)
			else:
				if ground.is_empty():
					continue
				var z := _zone(ground, zone)
				if z.is_empty():
					continue
				amount = _amount(r, bw, bw * (float(z[1]) - float(z[0])))
			out.expected[r.id] = float(out.expected[r.id]) + amount
			var key := "%s:%s" % [plot, r.id]
			var before := float(acc.get(key, 0.0))
			acc[key] = before + amount
			var n := floori(before + amount + 0.5) - floori(before + 0.5)
			for j in n:
				rank += 1
				var q := _wall_quad(r, xf, plot, j, rank, cs) if is_wall else _ground_quad(r, xf, plot, j, rank, cs, ground, height)
				if q.is_empty() and not is_wall:  # a smaller mark where the big one would bridge a step
					q = _ground_quad(r, xf, plot, j, rank, cs, ground, height, 0.55)
				if q.is_empty():
					out.skipped += 1
					continue
				out.quads.append(q)
				out.counts[r.id] = int(out.counts[r.id]) + 1
				var bp: Dictionary = out.byPlot.get(plot, {})
				bp[r.id] = int(bp.get(r.id, 0)) + 1
				out.byPlot[plot] = bp
	return out


static func _amount(r: Dictionary, width: float, area: float) -> float:
	match str(r.per):
		"bay":
			return float(r.rate)
		"m10":
			return float(r.rate) * width / 10.0
		"m2":
			return float(r.rate) * area
	return 0.0


## The ground out from a ground floor bay: {fp: footpath depth (m), road: a kerb drop was found, foot: the footpath y}.
static func _measure(xf: Transform3D, height: Callable) -> Dictionary:
	var n := xf.basis.z.normalized()
	var o := xf.origin
	var from_y := o.y + RAY_UP
	var p0 := o + n * 0.3
	var y0: float = height.call(p0.x, p0.z, from_y)
	if is_nan(y0):
		return {}
	var s := 0.3 + MARCH_STEP
	var fp := OPEN_FP_M
	var road := false
	while s <= MARCH_M:
		var p := o + n * s
		var y: float = height.call(p.x, p.z, from_y)
		if is_nan(y) or y > y0 + 0.3:
			fp = s - MARCH_STEP
			break
		if y < y0 - KERB_DROP:
			fp = s - MARCH_STEP * 0.5
			road = true
			break
		s += MARCH_STEP
	if not road:
		fp = minf(fp, OPEN_FP_M)
	return {"fp": fp, "road": road, "foot": y0}


## A ground zone's [from, to] out from the wall, or [] when the bay has none.
static func _zone(g: Dictionary, zone: String) -> Array:
	var fp := float(g.fp)
	match zone:
		"wall_foot":
			return [0.1, 0.6]
		"footpath":
			return [0.4, fp - 0.3] if fp - 0.7 > 0.4 else []
		"kerb_foot":
			return [fp + 0.1, fp + 0.4] if g.road else []
		"road":
			return [fp + 1.0, fp + 3.5] if g.road else []
	return []


static func _cell(r: Dictionary, plot: String, p: Vector3, j: int, cs: Dictionary) -> Dictionary:
	var ids: Array = r.cells
	var cid := str(ids[int(h01(plot, p, 17 + j * 31 + str(r.id).hash()) * ids.size()) % ids.size()])
	return cs.get(cid, {})


static func _wall_quad(r: Dictionary, xf: Transform3D, plot: String, j: int, rank: int, cs: Dictionary) -> Dictionary:
	var c := _cell(r, plot, xf.origin, j, cs)
	if c.is_empty():
		return {}
	var at: Array = r.at
	var xs: Array = at[0]
	var pick := int(h01(plot, xf.origin, 101 + j * 13 + str(r.id).hash()) * xs.size()) % xs.size()
	# a second mark of one rule on one bay takes the next place (never one quad on another)
	var x := float(xs[(pick + j) % xs.size()]) + (h01(plot, xf.origin, 211 + j) - 0.5) * 0.12
	var y := float(at[1])
	var sz: Array = r.get("size", [1.0, 1.0])
	# the bay's own scale stays out of the mark's size: a mark keeps its real size on a narrow or a tall bay
	var sx := xf.basis.x.length()
	var sy := xf.basis.y.length()
	var w := float(c.size_m[0]) * float(sz[0]) / maxf(sx, 0.01)
	var h := float(c.size_m[1]) * float(sz[1]) / maxf(sy, 0.01)
	var anchor := str(c.get("anchor", "centre"))
	var y0 := y - h if anchor == "top" else (y if anchor == "bottom" else y - h * 0.5)
	y0 = maxf(y0, 0.0)
	var z := SKIN + PAINT * float(rank)
	var corners := [xf * Vector3(x - w * 0.5, y0, z), xf * Vector3(x + w * 0.5, y0, z), xf * Vector3(x + w * 0.5, y0 + h, z),
		xf * Vector3(x - w * 0.5, y0 + h, z)]
	return {"rule": r.id, "cell": c.id, "uv": c.uv, "mat": str(r.get("mat", "print")), "corners": corners,
		"normal": xf.basis.z.normalized(), "tangent": xf.basis.x.normalized()}


static func _ground_quad(r: Dictionary, xf: Transform3D, plot: String, j: int, rank: int, cs: Dictionary, g: Dictionary, height: Callable, k := 1.0) -> Dictionary:
	var c := _cell(r, plot, xf.origin, j, cs)
	if c.is_empty():
		return {}
	var z := _zone(g, str(r.zone))
	var t := xf.basis.x.normalized()
	var n := xf.basis.z.normalized()
	var bw := xf.basis.x.length() * 3.0
	var u := (h01(plot, xf.origin, 307 + j * 7 + str(r.id).hash()) - 0.5) * maxf(bw - 0.6, 0.2)
	var v := lerpf(float(z[0]), float(z[1]), h01(plot, xf.origin, 401 + j * 11 + str(r.id).hash()))
	var sz: Array = r.get("size", [1.0, 1.0])
	var w := float(c.size_m[0]) * float(sz[0]) * k
	var h := float(c.size_m[1]) * float(sz[1]) * k
	# the cell's axes on the ground: a strip runs along the front (gutter, tyre); a blot is turned by the hash
	var a := t
	var b := n
	if not r.get("along", false):
		var ang := h01(plot, xf.origin, 503 + j) * TAU
		a = (t * cos(ang) + n * sin(ang)).normalized()
		b = (n * cos(ang) - t * sin(ang)).normalized()
	else:
		a = n
		b = t
	# the mark kept inside its zone across the front (a gutter strip never reaches back over the kerb)
	var ext := absf(a.dot(n)) * w * 0.5 + absf(b.dot(n)) * h * 0.5
	var z0 := float(z[0]) + ext
	var z1 := float(z[1]) - ext
	v = clampf(v, z0, maxf(z0, z1))
	var o := xf.origin + t * u + n * v
	var from_y := float(g.foot) + RAY_UP
	var pts := [o - a * (w * 0.5) - b * (h * 0.5), o + a * (w * 0.5) - b * (h * 0.5), o + a * (w * 0.5) + b * (h * 0.5),
		o - a * (w * 0.5) + b * (h * 0.5)]
	var lo := INF
	var hi := -INF
	for i in 4:
		var p: Vector3 = pts[i]
		var y: float = height.call(p.x, p.z, from_y)
		if is_nan(y):
			return {}
		lo = minf(lo, y)
		hi = maxf(hi, y)
		pts[i] = Vector3(p.x, y + LIFT + LIFT_STEP * float(rank % 8), p.z)
	if hi - lo > FLAT_M:
		return {}
	return {"rule": r.id, "cell": c.id, "uv": c.uv, "mat": str(r.get("mat", "ground")), "corners": pts, "normal": Vector3.UP, "tangent": a}


## The marks of the open ground in one world rect (x0, z0, x1, z1) inside the corridor: samples every OPEN_STEP m,
## each its own place hashed; `walk` (x, z) -> Vector2(the ground's y, 1 on a carriageway lane else 0), y NAN where it is
## neither (a roof, a wall, no lane near); `height` as plan's. Rules of zone open go on the walking ground, open_road on
## the carriageways. Answers the same fields as plan.
static func plan_open(rect: Vector4, walk: Callable, height: Callable) -> Dictionary:
	var cs := cells()
	var out := {"quads": [], "counts": {}, "expected": {}, "byPlot": {}, "skipped": 0}
	var rules := []
	for r: Dictionary in recipe().get("rules", []):
		if str(r.get("zone", "")).begins_with("open"):
			rules.append(r)
			out.counts[r.id] = 0
			out.expected[r.id] = 0.0
	var acc := {}
	var a2 := OPEN_STEP * OPEN_STEP
	var x := ceilf(rect.x / OPEN_STEP) * OPEN_STEP
	while x < rect.z:
		var z := ceilf(rect.y / OPEN_STEP) * OPEN_STEP
		while z < rect.w:
			if not in_corridor(x, z, off) and not _in_any(recipe().get("open_km", []), km_of(x, z, off)):
				z += OPEN_STEP
				continue
			var wk: Vector2 = walk.call(x, z)
			var y := wk.x
			var zone := "open_road" if wk.y > 0.5 else "open"
			if is_nan(y):
				z += OPEN_STEP
				continue
			var plot := plot_of(x, z, off)
			var here := Vector3(x, y, z)
			var rank := 0
			for r: Dictionary in rules:
				if str(r.zone) != zone:
					continue
				var amount := float(r.rate) * a2
				out.expected[r.id] = float(out.expected[r.id]) + amount
				var key := "%s:%s" % [plot, r.id]
				var before := float(acc.get(key, 0.0))
				acc[key] = before + amount
				var n := floori(before + amount + 0.5) - floori(before + 0.5)
				for j in n:
					rank += 1
					var q := _open_quad(r, here, plot, j, rank, cs, height)
					if q.is_empty():
						q = _open_quad(r, here, plot, j, rank, cs, height, 0.55)
					if q.is_empty():
						out.skipped += 1
						continue
					out.quads.append(q)
					out.counts[r.id] = int(out.counts[r.id]) + 1
					var bp: Dictionary = out.byPlot.get(plot, {})
					bp[r.id] = int(bp.get(r.id, 0)) + 1
					out.byPlot[plot] = bp
			z += OPEN_STEP
		x += OPEN_STEP
	return out


static func _open_quad(r: Dictionary, here: Vector3, plot: String, j: int, rank: int, cs: Dictionary, height: Callable, k := 1.0) -> Dictionary:
	var c := _cell(r, plot, here, j, cs)
	if c.is_empty():
		return {}
	var o := here + Vector3((h01(plot, here, 601 + j) - 0.5) * OPEN_STEP, 0.0, (h01(plot, here, 607 + j) - 0.5) * OPEN_STEP)
	var ang := h01(plot, here, 613 + j) * TAU
	var a := Vector3(cos(ang), 0.0, sin(ang))
	var b := Vector3(-sin(ang), 0.0, cos(ang))
	var sz: Array = r.get("size", [1.0, 1.0])
	var w := float(c.size_m[0]) * float(sz[0]) * k
	var h := float(c.size_m[1]) * float(sz[1]) * k
	var pts := [o - a * (w * 0.5) - b * (h * 0.5), o + a * (w * 0.5) - b * (h * 0.5), o + a * (w * 0.5) + b * (h * 0.5),
		o - a * (w * 0.5) + b * (h * 0.5)]
	var lo := INF
	var hi := -INF
	for i in 4:
		var p: Vector3 = pts[i]
		var y: float = height.call(p.x, p.z, here.y + RAY_UP)
		if is_nan(y):
			return {}
		lo = minf(lo, y)
		hi = maxf(hi, y)
		pts[i] = Vector3(p.x, y + LIFT + LIFT_STEP * float(rank % 8), p.z)
	if hi - lo > FLAT_M or absf(lo - here.y) > 0.3:
		return {}
	return {"rule": r.id, "cell": c.id, "uv": c.uv, "mat": str(r.get("mat", "ground")), "corners": pts, "normal": Vector3.UP, "tangent": a}


## The material of one group: "stain" and "print" on the wall atlas, "ground" on the ground atlas; "ground_soft" and
## "ground_dark" soak in (a multiply, wear_ground.gdshader: ground_material).
static func material(kind: String) -> Material:
	if _mats.has(kind):
		return _mats[kind]
	if kind in SOAK:
		_mats[kind] = ground_material(kind)
		return _mats[kind]
	var dir := GROUND_DIR if kind.begins_with("ground") else WALL_DIR
	var m := StandardMaterial3D.new()
	m.albedo_texture = load(dir + "albedo.webp")
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.normal_enabled = true
	m.normal_texture = load(dir + "normal.webp")
	m.normal_scale = 0.6
	m.roughness_texture = load(dir + "orm.webp")
	m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	m.ao_enabled = true
	m.ao_texture = m.roughness_texture
	m.ao_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if kind == "stain":
		m.albedo_color = STAIN
	elif kind == "ground":
		# (the atlas's oil and cracks were keyed for asphalt: on pale paving at full strength they read as ink)
		m.albedo_color = Color(1.0, 1.0, 1.0, 0.82)
	# each mark fades out by its own distance (min over max: the fade runs the other way, out as it goes further)
	var fade: Array = recipe().get("fade_m", [45.0, 55.0])
	m.distance_fade_mode = BaseMaterial3D.DISTANCE_FADE_PIXEL_ALPHA
	m.distance_fade_min_distance = float(fade[1])
	m.distance_fade_max_distance = float(fade[0])
	_mats[kind] = m
	return m


## (P2-308 batch 2, judge review 2 v05 v11 v16 v37 v40) The ground marks that soak in, by kind: {strength (the
## darkness a mark keeps at its heart), tint}. ground_soft: oil, spills, asphalt patches, the wet gutter (batch 1 drew
## them half seen through at 0.5, which still read as hard-edged black cards, and at night as unlit cards on a lit road);
## ground_dark: a dirty brown break (at 0.3 and 0.9 alpha the Chowk crack read as a black scribble).
const SOAK := {"ground_soft": {"strength": 0.6, "tint": Color(1.0, 0.96, 0.92)}, "ground_dark": {"strength": 0.55, "tint": Color(1.0, 0.86, 0.74)}}
const GROUND_SHADER := preload("res://world/kits/wear_ground.gdshader")


## A soaking ground mark's material: a multiply over the ground under it (wear_ground.gdshader), a wide soft edge, faded
## out by the recipe's fade_m like the others.
static func ground_material(kind: String) -> ShaderMaterial:
	var k: Dictionary = SOAK[kind]
	var m := ShaderMaterial.new()
	m.shader = GROUND_SHADER
	m.set_shader_parameter("albedo_tex", load(GROUND_DIR + "albedo.webp"))
	m.set_shader_parameter("strength", float(k.strength))
	var c: Color = k.tint
	m.set_shader_parameter("tint", Vector3(c.r, c.g, c.b))
	var fade: Array = recipe().get("fade_m", [45.0, 55.0])
	m.set_shader_parameter("fade_near", float(fade[0]))
	m.set_shader_parameter("fade_far", float(fade[1]))
	return m


## The draw groups of a plan: {"cx_cz_mat": [quads]} (cells of CELL_M world metres).
static func groups(quads: Array) -> Dictionary:
	var g := {}
	for q: Dictionary in quads:
		var c: Vector3 = q.corners[0]
		var key := "%d_%d_%s" % [floori(c.x / CELL_M), floori(c.z / CELL_M), q.mat]
		if not g.has(key):
			g[key] = []
		(g[key] as Array).append(q)
	return g


## Main thread: the plan's meshes under `holder` (world frame). Answers the most draw calls in one cell.
static func build(holder: Node3D, quads: Array) -> int:
	var per_cell := {}
	var gs := groups(quads)
	for key: String in gs:
		var qs: Array = gs[key]
		var c0: Vector3 = qs[0].corners[0]
		var centre := Vector3((floorf(c0.x / CELL_M) + 0.5) * CELL_M, c0.y, (floorf(c0.z / CELL_M) + 0.5) * CELL_M)
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for q: Dictionary in qs:
			var uv: Array = q.uv
			var c: Array = q.corners
			var tuv := [Vector2(uv[0], uv[3]), Vector2(uv[2], uv[3]), Vector2(uv[2], uv[1]), Vector2(uv[0], uv[1])]
			for i: int in [0, 2, 1, 0, 3, 2]:
				st.set_normal(q.normal)
				st.set_tangent(Plane(q.tangent, 1.0))
				st.set_uv(tuv[i])
				st.add_vertex((c[i] as Vector3) - centre)
		var mi := MeshInstance3D.new()
		mi.name = "Wear_%s" % key
		mi.mesh = st.commit()
		mi.position = centre
		mi.material_override = material(str(qs[0].mat))
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = CULL_M
		holder.add_child(mi)
		var ck := key.get_slice("_", 0) + "_" + key.get_slice("_", 1)
		per_cell[ck] = int(per_cell.get(ck, 0)) + 1
	var most := 0
	for k: String in per_cell:
		most = maxi(most, int(per_cell[k]))
	return most


## Adds one placed plan to the live stats.
static func count(p: Dictionary, calls: int, n_cells: int) -> void:
	stats.placed = int(stats.placed) + (p.quads as Array).size()
	stats.skipped = int(stats.skipped) + int(p.skipped)
	stats.tiles = int(stats.tiles) + (0 if p.has("open") else 1)
	stats.cells = int(stats.cells) + n_cells
	stats.maxCallsPerCell = maxi(int(stats.maxCallsPerCell), calls)
	for k: String in p.counts:
		stats.byRule[k] = int(stats.byRule.get(k, 0)) + int(p.counts[k])
		stats.expected[k] = snappedf(float(stats.expected.get(k, 0.0)) + float(p.expected[k]), 0.01)
	for pl: String in p.byPlot:
		var d: Dictionary = stats.byPlot.get(pl, {})
		for k: String in p.byPlot[pl]:
			d[k] = int(d.get(k, 0)) + int(p.byPlot[pl][k])
		stats.byPlot[pl] = d


## (P2-754) Places the wear marks of one waiting tile a tick, once a ray finds its ground (after WEAR_TRIES ticks the
## marks whose ground is missing are left out and counted as skipped).
static func tick(root: Node3D, wait: Array) -> void:
	join_key(false)
	if wait.is_empty() or not root.has_method("ground_at"):
		return
	var w: Dictionary = wait[0]
	var part: Dictionary = w.part
	if not part.get("on", false):
		if (part.get("groups", []) as Array).is_empty() and int(part.get("at", 0)) > 0:
			wait.pop_front()  # disposed before its marks went down
		return
	var tile: Dictionary = w.tile
	var bays: Array = part.get("wear", [])
	var o: Vector3 = tile.origin
	var p0 := o + Vector3(125.0, 0.0, 125.0)
	if not bays.is_empty():
		p0 = ((bays[0] as Dictionary).xf as Transform3D).origin
	var probe: Dictionary = root.call("ground_at", p0.x, p0.z, NAN, true, true)
	w.tries = int(w.tries) + 1
	# (the open marks ask the lanes of the tiles round it: wait for the stream's queue to settle)
	var core: Variant = root.get("core")
	var busy := false
	if core != null and core.has_method("info"):
		var qd: Dictionary = (core.info() as Dictionary).get("queue", {})
		busy = int(qd.get("attach", 0)) + int(qd.get("reading", 0)) + int(qd.get("waiting", 0)) > 0
	if (not probe.hit or busy) and int(w.tries) < WEAR_TRIES:
		return
	wait.pop_front()
	var height := func(x: float, z: float, from_y: float) -> float:
		var r: Dictionary = root.call("ground_at", x, z, from_y, false, true)
		return float(r.y) if r.hit else NAN
	var holder := Node3D.new()
	holder.name = "wear_%s" % str(tile.id)
	root.add_child(holder)
	(part.nodes as Array).append(holder)
	var all := []
	# (P2-1024) the tile's plans from the baked store when its key matches: the rays (about 0.8 s a Chowk tile on the
	# main thread) ran once and the marks are the same to the bit
	var t0 := Time.get_ticks_msec()
	var idx: Variant = root.get("index")
	var key := plan_key({"bake": str(idx.get("bake_hash")), "composite": str(idx.get("composite_hash")), "frame": str(idx.get("frame_bake_hash"))},
		str(tile.id), bays) if cache_on and idx != null else ""
	var lib := BakedLibs.lib_for("wear", str(idx.get("folder"))) if key != "" else ""
	var got: Variant = BakedLibs.read(lib, str(tile.id), key) if key != "" else null
	if got is Dictionary:
		for k: String in ["pl", "po"]:
			if (got as Dictionary).has(k):
				all.append_array(got[k].quads)
				count(got[k], 0, 0)
		stats.planHits = int(stats.planHits) + 1
	else:
		var made := _plans(root, o, bays, height)
		for k: String in made:
			all.append_array(made[k].quads)
			count(made[k], 0, 0)
		# (only plans made on found ground: a tile whose rays ran out of tries keeps no stored plan)
		if key != "" and probe.hit and not busy:
			BakedLibs.write(lib, str(tile.id), key, made)
	stats.planMs = int(stats.planMs) + Time.get_ticks_msec() - t0
	var calls := build(holder, all)
	stats.cells = int(stats.cells) + groups(all).size()
	stats.maxCallsPerCell = maxi(int(stats.maxCallsPerCell), calls)


## (P2-1024) The key of a tile's plans: the code key of PLAN_ROOTS and the tile's inputs (its id, the city's bake
## hashes {bake, composite, frame}, the atlas cells and the bays handed over, hashed exactly). "" when the store is off.
static func plan_key(hashes: Dictionary, id: String, bays: Array) -> String:
	if not BakedLibs.enabled():
		return ""
	join_key()
	var h := HashingContext.new()
	h.start(HashingContext.HASH_MD5)
	h.update(var_to_bytes(bays))
	var input := {"id": id, "hashes": hashes, "cells": JSON.stringify(cells(), "", true).md5_text(), "bays": h.finish().hex_encode()}
	return BakedLibs.key_of(BakedLibs.code_key(PLAN_ROOTS), input)


## The plans of one tile made by rays: {pl: the bays' marks, po: the open ground's} (each only when there is one).
static func _plans(root: Node3D, o: Vector3, bays: Array, height: Callable) -> Dictionary:
	var out := {}
	if not bays.is_empty():
		out["pl"] = plan(bays, height)
	var lanes: Variant = root.get("lanes")
	if lanes != null:
		var walk := func(x: float, z: float) -> Vector2:
			var any: Dictionary = lanes.closest(x, 0.0, z, 30.0)
			if any.is_empty():
				return Vector2(NAN, 0.0)
			var car: Dictionary = lanes.closest(x, 0.0, z, 12.0, func(pc: Dictionary) -> bool:
				var m: Array = pc.get("modes", ["car"])
				return m.has("car") or m.has("auto"))
			var road := not car.is_empty() and float(car.d) < float(lanes.piece(str(car.id)).get("width", 3.2)) * 0.5 + LANE_PAD
			var ly := float((any.pos as Vector3).y)
			var r: Dictionary = root.call("ground_at", x, z, ly + 1.2, false, true)
			return Vector2(float(r.y) if r.hit and absf(float(r.y) - ly) < 0.6 else NAN, 1.0 if road else 0.0)
		out["po"] = plan_open(Vector4(o.x, o.z, o.x + 250.0, o.z + 250.0), walk, height)
	return out


## True when a tile (its corner `origin`, 250 m) reaches into the corridor.
static func touches(origin: Vector3) -> bool:
	if not on:
		return false
	for b: Array in (recipe().get("corridor_km", []) as Array) + (recipe().get("open_km", []) as Array):
		var x0 := float(b[0]) * 1000.0 + off.x
		var x1 := float(b[1]) * 1000.0 + off.x
		var z0 := off.y - float(b[3]) * 1000.0
		var z1 := off.y - float(b[2]) * 1000.0
		if x1 >= origin.x and x0 <= origin.x + 250.0 and z1 >= origin.z and z0 <= origin.z + 250.0:
			return true
	return false
