## The panel cutter (P2-332, harness/design/VEHICLE_PLATFORM.md section 8 steps 4 and 5): a lofted body (loft.gd) cut
## into the parts of a body pack (body_pack.gd). The body file's `panels` block gives the cut lines in the skin's own
## coordinates: rects in (z, w) on the right half (panel_grid.gd: z along the body, w round the half section, 0 the
## underside lip to 6 the top centre), first match wins; a rect reaching w 6 is one part across both halves, a side
## part names its mirror (`left`). Every rect edge inside the body is a cut, two grid lines `d` either side of it (half
## the gap plus the roll radius, so each part's border is pulled in 2 mm and rolls 3 mm; 6 mm gaps where a bumper meets
## a panel, 9 mm a side at a glass opening in the roof). Then, per level of detail (LEVELS, built again, never cut down):
## - the skin cells per part (panel_grid.gd cells), mirrored (x negated, never a negative scale);
## - the end faces on the bumpers with the recesses cut out as pockets (panel_mesh.gd cap);
## - the arches: circles in the side view round the wheels at full bump, the skin flared out near them;
## - borders on every boundary (panel_mesh.gd borders: panel, rubber, lip, pocket); player level only;
## - glass parts over the openings, set in 4 mm (flush at the far levels), a dark 4 mm edge round each (player), and
##   arch liners: the lip's flange extruded in to a wall across the opening, so no light passes the arch (panel_parts.gd);
## - CUSTOM0 per vertex: part id, dent weight (0 on glass and within 3 cm of a hinge), edge nearness (1 on a border, 0
##   past 4 cm), lamp role (0); the vehicle_b classes and occlusion in UV2; hinge mounts (panel_pack.gd).
## `build(body, ctx, offset)` answers {ok, errors, parts: {id: {idx, glass, levels: [arrays], mount, damage, hull,
## chains (player level border chains), kind}}, order, arches, cuts, recesses, ms}; ctx as assembler.gd gives a pack
## builder (frontAxleZ, tyreR, archUpF, archUpR); offset moves the loft frame (origin mid wheelbase) into pack space.
## No class_name: loaded by path.
extends RefCounted

const Loft := preload("res://vehicles/platform/body/loft.gd")
const Profile := preload("res://vehicles/platform/body/loft_profile.gd")
const Grid := preload("res://vehicles/platform/body/panel_grid.gd")
const PMesh := preload("res://vehicles/platform/body/panel_mesh.gd")
const Parts := preload("res://vehicles/platform/body/panel_parts.gd")
const Pack := preload("res://vehicles/platform/body/panel_pack.gd")
const LoftParts := preload("res://vehicles/platform/body/panel_loft.gd")

## The levels: the loft's stations and spans, plus the arches' column step, the least gap between a station and a cut
## column, whether cuts are pairs (gaps) and borders are made, the glass set in, the end face fill spacing, pockets.
const LEVELS := [
	{"name": "player", "stations": 30, "end_stations": 100, "end_zone": 0.15, "spans": [2, 3, 3, 2, 3, 3], "turn_deg": 9.0, "rows": 2, "gap": 0.235, "min_seg": 0.007,
		"arch_dz": 0.07, "min_sep": 0.02, "pairs": true, "borders": true, "setin": 0.004, "lattice": 0.1, "pockets": true, "min_row": 0.0042},
	{"name": "traffic", "stations": 30, "end_stations": 52, "end_zone": 0.15, "spans": [2, 3, 2, 2, 3, 3], "turn_deg": 17.0, "rows": 1, "gap": 0.4, "min_seg": 0.012,
		"arch_dz": 0.1, "min_sep": 0.04, "pairs": false, "borders": false, "setin": 0.0, "lattice": 0.14, "pockets": false},
	{"name": "l1", "stations": 18, "spans": [1, 2, 1, 1, 2, 2], "turn_deg": 32.0, "rows": 1, "gap": 0.8, "min_seg": 0.035,
		"arch_dz": 0.2, "min_sep": 0.07, "pairs": false, "borders": false, "setin": 0.0, "lattice": 0.25, "pockets": false, "merge_z": 0.08, "merge_w": 0.15},
	{"name": "l2", "stations": 16, "spans": [1, 1, 1, 1, 1, 2], "turn_deg": 60.0, "rows": 1, "gap": 1.6, "min_seg": 0.06,
		"arch_dz": 0.4, "min_sep": 0.14, "pairs": false, "borders": false, "setin": 0.0, "lattice": 0.45, "pockets": false, "merge_z": 0.12, "merge_w": 0.45},
]
const ROLL := 0.003
## The flare reach round an arch (side view metres) and its fade under the arch centre.
const FLARE_BAND := 0.05
const FLARE_FADE := 0.12
const EDGE_REACH := 0.04
const LINER_CLEAR := 0.1
## A ledge's width from its flange's bottom: across the slot and a little under the far flange (gap 4 or 6 mm, each
## flange 2 or 3 mm off the cut).
const LEDGE := 0.009
const LEDGE_BUMPER := 0.012

static var _cache := {}


static func build(body: Dictionary, ctx: Dictionary, offset := Vector3.ZERO) -> Dictionary:
	var key := "%s|%s|%s" % [body.get("id", ""), JSON.stringify(ctx), offset]
	if _cache.has(key):
		return _cache[key]
	var t0 := Time.get_ticks_usec()
	var errs: Array = []
	var rd := Profile.read(body.get("profile"))
	if not (rd.errors as Array).is_empty():
		return {"ok": false, "errors": rd.errors}
	var prof: Dictionary = rd.prof
	var lay: Dictionary = body.get("panels", {})
	var needs: Dictionary = body.get("needs", {})
	var wb := float(needs.get("wheelbase_m", 2.68))
	var ar := float(needs.get("arch_radius_m", 0.36))
	var tr := float(ctx.get("tyreR", needs.get("tyre_radius_m", 0.33)))
	var arches := [{"z": -wb * 0.5, "y": tr + float(ctx.get("archUpF", 0.10)), "r": ar},
		{"z": wb * 0.5, "y": tr + float(ctx.get("archUpR", 0.11)), "r": ar}]
	var imp := Loft._importance(prof)
	var region := _region_fn(lay.rects)
	var cuts := _cuts(lay, prof, arches, region)
	var x_in := float(needs.get("track_front_m", 1.45)) * 0.5 - LINER_CLEAR - 0.1
	var parts := {}
	var grids := []
	for li in LEVELS.size():
		var L: Dictionary = LEVELS[li]
		var r := _level(prof, imp, L, lay, cuts, arches, region, x_in, li)
		errs.append_array(r.errors)
		grids.append({"columns": (r.grid as Grid).zs.size(), "rows": (r.grid as Grid).K})
		for pid: String in r.meshes:
			if not parts.has(pid):
				parts[pid] = {"meshes": []}
			(parts[pid].meshes as Array).resize(li)
			(parts[pid].meshes as Array).append(r.meshes[pid])
	var order := Pack._order(parts.keys())
	var out := {}
	for i in order.size():
		var pid: String = order[i]
		out[pid] = Pack._finish(pid, i + 1, parts[pid].meshes, lay, offset)
	var res := {"ok": errs.is_empty(), "errors": errs, "parts": out, "order": order, "arches": arches, "cuts": cuts,
		"ms": (Time.get_ticks_usec() - t0) / 1000.0, "prof": prof, "x_in": x_in, "grids": grids}
	_cache[key] = res
	return res


static func clear() -> void:
	_cache.clear()


## region(z, w) on the right half: the right side name of the part (or glass) whose rect holds it, "" none.
static func _region_fn(rects: Array) -> Callable:
	return func(z: float, w: float) -> String:
		for r: Dictionary in rects:
			if z >= float(r.z[0]) and z <= float(r.z[1]) and w >= float(r.w[0]) and w <= float(r.w[1]):
				return str(r.part)
		return ""


static func _rect_of(rects: Array, part: String) -> Dictionary:
	return Pack._rect_of(rects, part)


## The cut lines: every rect edge inside the body (not on an arch's widest column), with its d: 9 mm where only
## glass meets the roof, 6 mm where a bumper meets anything, 5 mm else.
static func _cuts(lay: Dictionary, prof: Dictionary, arches: Array, region: Callable) -> Dictionary:
	var gap := float(lay.get("gap_m", 0.004))
	var bgap := float(lay.get("bumper_gap_m", 0.006))
	var gd := float(lay.get("glass_d_m", 0.009))
	var zset := {}
	var wset := {}
	for r: Dictionary in lay.rects:
		for z: float in [float(r.z[0]), float(r.z[1])]:
			if z > float(prof.zf) + 1e-3 and z < float(prof.zr) - 1e-3:
				zset[snappedf(z, 1e-4)] = true
		for w: float in [float(r.w[0]), float(r.w[1])]:
			if w > 1e-3 and w < 6.0 - 1e-3:
				wset[snappedf(w, 1e-4)] = true
	var cz := []
	for z: float in zset:
		var on_arch := false
		for a: Dictionary in arches:
			if absf(absf(z - float(a.z)) - float(a.r)) < 0.002:
				on_arch = true
		if on_arch:
			continue
		var kinds := {}
		var wlo := 6.0
		var whi := 0.0
		for q in 61:
			var w := q * 0.1
			var a: String = region.call(z - 0.02, w)
			var b: String = region.call(z + 0.02, w)
			if a != b:
				kinds[_pair_kind(a, b)] = true
				wlo = minf(wlo, w)
				whi = maxf(whi, w)
		var d := _d_of(kinds, gap, bgap, gd)
		cz.append({"z": z, "d": d, "w": (wlo + whi) * 0.5, "kinds": kinds.keys()})
	var cw := []
	for w: float in wset:
		var kinds := {}
		var n := 200
		for q in n + 1:
			var z := lerpf(float(prof.zf), float(prof.zr), float(q) / n)
			var a: String = region.call(z, w - 0.03)
			var b: String = region.call(z, w + 0.03)
			if a != b:
				kinds[_pair_kind(a, b)] = true
		cw.append({"w": w, "d": _d_of(kinds, gap, bgap, gd), "kinds": kinds.keys()})
	cz.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.z) < float(b.z))
	cw.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.w) < float(b.w))
	return {"z": cz, "w": cw, "glass_d": gd}


static func _pair_kind(a: String, b: String) -> String:
	var ga := a.begins_with("glass_")
	var gb := b.begins_with("glass_")
	if (ga and b == "roof") or (gb and a == "roof"):
		return "glass"
	if a.begins_with("bumper") or b.begins_with("bumper"):
		return "bumper"
	return "panel"


static func _d_of(kinds: Dictionary, gap: float, bgap: float, gd: float) -> float:
	if kinds.has("glass") and kinds.size() == 1:
		return gd
	if kinds.has("bumper"):
		return bgap * 0.5 + ROLL
	return gap * 0.5 + ROLL


## One level: {meshes: {part id: panel_mesh}, errors}.
static func _level(prof: Dictionary, imp: Dictionary, L: Dictionary, lay: Dictionary, cuts: Dictionary, arches: Array,
		region: Callable, x_in: float, li := 0) -> Dictionary:
	var errs := []
	var pairs := bool(L.pairs)
	var cz := []
	for c: Dictionary in cuts.z:
		cz.append({"z": c.z, "d": float(c.d) if pairs else 0.0, "w": c.w})
	var cw := []
	for c: Dictionary in cuts.w:
		cw.append({"w": c.w, "d": float(c.d) if pairs else 0.0})
	var g: Grid = Grid.new()
	g.set_meta("rects", lay.rects)
	var hinged := {}
	for hk: String in lay.get("hinges", {}):
		hinged[hk] = true
		if hk.ends_with("r"):
			hinged[hk.substr(0, hk.length() - 1) + "l"] = true
	g.set_meta("hinged", hinged)
	g.build(prof, imp, L, cz, cw, arches)
	var cells: Dictionary = g.cells(region)
	var meshes := {}
	var rects: Array = lay.rects
	# skin parts
	for name: String in cells.tris:
		if name.begins_with("glass_") or LoftParts.is_loft(rects, name):
			continue
		var r := _rect_of(rects, name)
		var centre := not r.has("left")
		var right := Parts.mesh_of(meshes, name)
		var left: PMesh = right if centre else Parts.mesh_of(meshes, str(r.left))
		var tl: Array = cells.tris[name]
		var sl: Array = cells.strips[name]
		for ti in tl.size():
			var t: Array = tl[ti]
			var s := 1 if bool(sl[ti]) else 0
			var a := _skin(right, g, t[0], 0)
			var b := _skin(right, g, t[1], 0)
			var c := _skin(right, g, t[2], 0)
			right.tris.append_array([a, b, c])
			right.strip.append(s)
			var ma := _skin(left, g, t[0], 1)
			var mb := _skin(left, g, t[1], 1)
			var mc := _skin(left, g, t[2], 1)
			left.tris.append_array([ma, mc, mb])
			left.strip.append(s)
	# glass
	var glass := {}
	for r: Dictionary in rects:
		if not bool(r.get("glass", false)):
			continue
		var gr := Parts._glass(g, r, L, meshes)
		errs.append_array(gr.errors)
		for k: int in gr.rims:
			glass[k] = gr.rims[k]
	# lofted parts (P2-334: the bumpers, parts/bumper.gd) on the places the cuts left for them
	for r: Dictionary in rects:
		if r.has("loft") and not meshes.has(str(r.part)):
			var bm := LoftParts.bumper(g, r, li, L, region, rects, errs)
			if bm != null:
				meshes[str(r.part)] = bm
	# end faces: one cap per run of a part's rows in the end column (lofted parts left out)
	for end in ["nose", "tail"]:
		var i := 0 if end == "nose" else g.zs.size() - 1
		for run: Dictionary in LoftParts.cap_runs(g, end, region, rects):
			var part := str(run.part)
			var m := Parts.mesh_of(meshes, part)
			var k0 := int(run.k0)
			var ring := []
			for k in range(k0, g.K):
				ring.append(_skin(m, g, i * g.K + k, 0))
			for k in range(g.K - 2, k0 - 1, -1):
				ring.append(_skin(m, g, i * g.K + k, 1))
			var y_lo := (g.pos[i * g.K + k0] as Vector3).y
			var holes := []
			if bool(L.pockets):
				for rc: Dictionary in lay.get("recesses", []):
					if str(rc.end) != end or float(rc.y[0]) < y_lo:
						continue
					var x0 := float(rc.x[0])
					var x1 := float(rc.x[1])
					holes.append({"id": "%s_r" % rc.id if x0 > 0.0 else str(rc.id), "x": [x0, x1], "y": rc.y, "depth_m": rc.depth_m})
					if x0 > 0.0:
						holes.append({"id": "%s_l" % rc.id, "x": [-x1, -x0], "y": rc.y, "depth_m": rc.depth_m})
			var below := str(run.below)
			var bk := {"kind": "under", "across": "under"} if below == "" else {"kind": "panel", "across": below}
			var bx := []
			if below != "":
				var br := _rect_of(rects, below)
				# (at the far levels, with no borders to pair, twice as many: no thin fill triangle at the face's corners)
				bx = LoftParts.cap_bottom_xs((g.pos[i * g.K + k0] as Vector3).x, float(L.lattice) * (1.0 if bool(L.borders) else 0.5), (br.get("loft", {}) as Dictionary).get("holes", []))
			errs.append_array(m.cap(ring, g.zs[i], -1.0 if end == "nose" else 1.0, holes, float(L.lattice), 0.0 if end == "nose" else 1.0, bk, bx))
	# flare and borders
	if bool(L.borders):
		for name: String in meshes:
			if not name.begins_with("glass_"):
				_flare(meshes[name], g)
		var kind_of := func(m: PMesh, a: int, b: int, c: int) -> Dictionary: return _edge_kind(m, a, b, c, g, region, cuts)
		var target := func(m: PMesh, v: int) -> Variant: return Parts._rubber_target(m, v, g, glass)
		for name: String in meshes:
			if not name.begins_with("glass_"):
				(meshes[name] as PMesh).borders(kind_of, target)
			else:
				(meshes[name] as PMesh).glass_edge(PMesh.SETIN)
	# liners
	for ai in arches.size():
		var lr := Parts._liner(meshes, g, ai, arches[ai], x_in, bool(L.borders))
		for k: String in lr:
			meshes[k] = lr[k]
	for name: String in meshes:
		var m: PMesh = meshes[name]
		if bool(L.borders):
			m.nearness(EDGE_REACH)
		_dup_strips(m, g)
	return {"meshes": meshes, "errors": errs, "grid": g}


## The local vertex of grid vertex g (mirrored or not) in mesh m, made on first use.
static func _skin(m: PMesh, g: Grid, id: int, mirrored: int) -> int:
	var key := id * 2 + mirrored
	if m.by_gid.has(key):
		return m.by_gid[key]
	var p: Vector3 = g.pos[id]
	var n: Vector3 = g.nrm[id]
	var u: Vector2 = g.uv[id]
	if mirrored == 1:
		if absf(p.x) < 1e-7:
			# the centre line: shared by both halves of a centre part
			var k0 := id * 2
			if m.by_gid.has(k0):
				m.by_gid[key] = m.by_gid[k0]
				return m.by_gid[k0]
		p = Vector3(-p.x, p.y, p.z)
		n = Vector3(-n.x, n.y, n.z)
		u = Vector2(u.x, 2.0 - u.y)
	var o := clampf(0.62 + p.y * 0.4, 0.62, 1.0) if n.y > -0.5 else 0.5
	var v: int = m.vert(p, n, u, PMesh.PAINT, PMesh.COL_PAINT, o, id, mirrored)
	m.by_gid[key] = v
	if absf(p.x) < 1e-7:
		m.by_gid[id * 2] = v
		m.by_gid[id * 2 + 1] = v
	return v


## The flare round the arches: skin vertices on the side within FLARE_BAND of the arch outline pushed out along their
## normal (FLARE at the outline), fading under the arch centre; their normals again from the faces.
static func _flare(m: PMesh, g: Grid) -> void:
	var disp := {}
	var tilt := {}
	for v in m.pos.size():
		var gi: int = m.gid[v]
		if gi < 0 or absf((m.nrm[v] as Vector3).x) < 0.35:
			continue
		var p: Vector3 = m.pos[v]
		for A: Dictionary in g.arches:
			var dz := p.z - float(A.z)
			var dy := p.y - float(A.y)
			var dd := sqrt(dz * dz + dy * dy) - float(A.r) if dy >= 0.0 else absf(dz) - float(A.r)
			var fade := 1.0 if dy >= 0.0 else smoothstep(-FLARE_FADE, 0.0, dy)
			if dd <= -0.002 or dd >= FLARE_BAND or fade <= 0.0:
				continue
			# disp = FLARE (1 - smoothstep(dd))^2 fade; its slope along the surface away from the arch tilts the normal
			var t := clampf(maxf(dd, 0.0) / FLARE_BAND, 0.0, 1.0)
			var ss := t * t * (3.0 - 2.0 * t)
			var q := 1.0 - ss
			var d := PMesh.FLARE * q * q * fade
			if d <= float(disp.get(v, 0.0)):
				continue
			disp[v] = d
			var slope := -PMesh.FLARE * 2.0 * q * (6.0 * t * (1.0 - t) / FLARE_BAND) * fade
			var away := Vector3(0.0, dy, dz).normalized() if dy >= 0.0 else Vector3(0.0, 0.0, signf(dz))
			tilt[v] = away * slope
	for v: int in disp:
		var n: Vector3 = m.nrm[v]
		m.pos[v] = (m.pos[v] as Vector3) + n * float(disp[v])
		var g3: Vector3 = tilt[v]
		m.nrm[v] = (n - (g3 - n * n.dot(g3))).normalized()
	m.set_meta("disp", disp)
	# a flared triangle is off the smooth skin (the flare is a feature, like a crease)
	for t in m.tris.size() / 3:
		if disp.has(m.tris[t * 3]) or disp.has(m.tris[t * 3 + 1]) or disp.has(m.tris[t * 3 + 2]):
			m.strip[t] = 1


## The kind of a boundary edge a -> b (third vertex c) of a skin mesh.
static func _edge_kind(m: PMesh, a: int, b: int, c: int, g: Grid, region: Callable, cuts: Dictionary) -> Dictionary:
	var ga: int = m.gid[a]
	var gb: int = m.gid[b]
	if ga < 0 or gb < 0:
		return {"kind": "panel"}
	if g.flag[ga] == Grid.ON and g.flag[gb] == Grid.ON and g.on_arch[ga] == g.on_arch[gb]:
		return {"kind": "lip", "arch": g.on_arch[ga], "side": m.mir[a], "crown_y": float((g.arches[g.on_arch[ga]] as Dictionary).y)}
	var wa: float = g.wv[ga]
	var wb: float = g.wv[gb]
	if wa < 1e-4 and wb < 1e-4:
		return {"kind": "under", "across": "under"}
	var gc: int = m.gid[c] if c >= 0 else -1
	var S := 0.3
	var pa := Vector2(g.pos[ga].z, wa * S)
	var pb := Vector2(g.pos[gb].z, wb * S)
	var pc := Vector2(g.pos[gc].z, g.wv[gc] * S) if gc >= 0 else (pa + pb) * 0.5
	var e := (pb - pa).normalized()
	var mid := (pa + pb) * 0.5
	var out := mid - pc
	out = (out - e * out.dot(e)).normalized()
	var q := mid + out * 0.03
	var across: String = region.call(q.x, q.y / S)
	if m.mir[a] == 1:
		var rr := _rect_of(g.get_meta("rects"), across)
		if rr.has("left"):
			across = str(rr.left)
	if across.begins_with("glass_") and m.id == "roof":
		return {"kind": "rubber", "across": across, "width": 2.0 * float(cuts.glass_d)}
	var res := {"kind": "panel", "across": across}
	if across != "" and not across.begins_with("glass_") and _owns_ledge(m.id, across, g.get_meta("hinged", {})):
		res["ledge"] = LEDGE_BUMPER if m.id.begins_with("bumper") or across.begins_with("bumper") else LEDGE
	return res


## Which side of a cut carries the ledge: the part that stays (not hinged) when one of the two turns, else the first
## by name.
static func _owns_ledge(a: String, b: String, hinged: Dictionary) -> bool:
	var ha := hinged.has(a)
	var hb := hinged.has(b)
	if ha != hb:
		return hb
	return a < b


## The feature strips' own vertices: each strip triangle's corners copied with one normal across the strip (the mean
## of its two rows), so a crease draws as a crisp band (as loft.gd).
static func _dup_strips(m: PMesh, g: Grid) -> void:
	var dup := {}
	var srows: Array = g.strip_rows
	if srows.is_empty():
		return
	for t in m.strip.size():
		if m.strip[t] == 0:
			continue
		var ids := [m.tris[t * 3], m.tris[t * 3 + 1], m.tris[t * 3 + 2]]
		var all_strip := true
		for v: int in ids:
			var gi: int = m.gid[v]
			if gi < 0:
				all_strip = false
				break
			var k: int = gi % g.K
			if not (k in srows or (k - 1) in srows):
				all_strip = false
		if not all_strip:
			continue
		for e in 3:
			var v: int = ids[e]
			if not dup.has(v):
				var gi: int = m.gid[v]
				var k: int = gi % g.K
				var other := gi + 1 if k in srows else gi - 1
				var ok := int(other * 2 + m.mir[v])
				var n: Vector3 = m.nrm[v]
				if m.by_gid.has(ok):
					n = (n + (m.nrm[m.by_gid[ok]] as Vector3)).normalized()
				dup[v] = m.vert(m.pos[v], n, m.uv[v], m.cls[v], m.col[v], m.occ[v], -2, m.mir[v])
				m.edge[dup[v]] = m.edge[v]
			m.tris[t * 3 + e] = dup[v]


