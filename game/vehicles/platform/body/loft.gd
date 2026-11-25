## The body loft (P2-331, harness/design/VEHICLE_PLATFORM.md section 8 steps 1 to 3 and 7): a smooth skin from the side,
## top and front profiles of a body (loft_profile.gd), rebuilt per level of detail.
## 1. Stations along the length: z planes between the end faces, placed by the lines' arc length and turning (dense
##    where any line curves, sparse where all run straight), no gap over the level's `gap` (a feature strip stays
##    thicker than 1 to 30).
## 2. Sections: at each station the profile gives one half section (right side, x >= 0), from the underside lip round
##    the sill corner, up the side (the swage line, the bulge, the shoulder line), the belt, the glass or deck leaning
##    in, the roof edge and the crowned roof to the top centre, with G2 corners (loft_curve.gd). It is resampled to a
##    fixed point count in three spans split at the two feature lines: at the player level each feature line is two
##    rows 8 mm apart (a crisp crease, not a broken normal); lower levels keep one row.
## 3. Skin: the sections joined into one quad grid, normals from the surface (the section's own tangent across the
##    grid line's own tangent, from a second section NORM_DZ along at the levels marked exact; a feature strip on
##    vertices of its own), its own (u, v): u along the length 0 (nose) to 1 (tail), v round the section 0 (right
##    underside lip) to 1 (top centre) to 2 (left lip). The left half is the right half built again with x negated and
##    the winding turned (never a negative scale), sharing the centre line. The ends are flat faces (loft_cap.gd).
## 7. Levels by building again with fewer stations and points (LEVELS), never by cutting triangles away.
## Arrays of a level: {verts, norms, uvs, cols, uv2s, custom, idx, strip (one byte a triangle: 1 on a feature strip),
## tris, stations, points, ms}: the platform vertex format (vehicle_p.gdshader: COLOR sRGB, UV2 class and occlusion,
## CUSTOM0 four bytes) plus the skin's (u, v) in UV.
## `build(profile)` answers {ok, errors, levels: [arrays] in LEVELS order, ms}; `load_id(id)` reads the body file's
## `profile` and caches the build per body id. Units: metres. No class_name: loaded by path.
extends RefCounted

const Curve2 := preload("res://vehicles/platform/body/loft_curve.gd")
const Profile := preload("res://vehicles/platform/body/loft_profile.gd")
const Cap := preload("res://vehicles/platform/body/loft_cap.gd")

const BODY_DIR := "res://data/vehicles/platform/bodies/"
## The levels: name, stations, intervals per sub span (resample), rows per feature
## line, the largest station gap, the end face lattice spacing, the section spacing a corner may not crowd under (the
## turning's pull on the points is capped there, so a tight corner never makes slivers against long station gaps). Triangle aims (section 8 table, P2-331): player 14,000
## to 18,000, traffic 4,000 to 5,000, level 1 1,400 to 2,000, level 2 400 to 600.
const LEVELS := [
	{"name": "player", "stations": 96, "spans": [6, 7, 5, 4, 10, 8], "rows": 2, "gap": 0.08, "lattice": 0.05, "min_seg": 0.007, "exact": true},
	{"name": "traffic", "stations": 52, "spans": [4, 5, 2, 3, 4, 4], "rows": 1, "gap": 0.4, "lattice": 0.1, "min_seg": 0.012, "exact": true},
	{"name": "l1", "stations": 30, "spans": [2, 3, 2, 2, 3, 3], "rows": 1, "gap": 0.6, "lattice": 0.18, "min_seg": 0.035},
	{"name": "l2", "stations": 14, "spans": [1, 2, 1, 1, 2, 2], "rows": 1, "gap": 1.2, "lattice": 0.32, "min_seg": 0.06},
]
## Half the gap between a feature line's two rows (8 mm apart).
const ROW_H := 0.004
## Station placement: arc length and turning weights (metres and radians of any line per station unit).
const ST_L := 0.06
const ST_TURN := 0.07
## The sections' change along the body: radians of corner turn gained or lost per station unit, sampled every SHAPE_DZ.
const ST_SHAPE := 0.06
const SHAPE_DZ := 0.02
## The step along the body of the second section a station builds for its normals (metres).
const NORM_DZ := 0.001
## The least gap between two stations.
const MIN_DZ := 0.0005
## A quad takes its other diagonal only when that folds it this much less (cosine, about two degrees).
const FOLD_SWITCH := 0.0007
## The least gap between an end station and the next (the first strip lies nearly in the end face).
const END_DZ := 0.0005
## Section resampling: the same for the points of a span.
const SEC_L := 0.08
const SEC_TURN := 0.07
## The share of plain arc length steps mixed into the section spread.
const SEC_EVEN := 0.25
## The roof edge stays this far over the belt (the deck of a bonnet or boot), blended in over DECK_SOFT.
const DECK_MIN := 0.03
const DECK_SOFT := 0.02
## The blend of the section's clamps (the roof edge inside the belt, the deck under the top): metres.
const CLAMP_SOFT := 0.02
## The skin's paint: neutral grey (the shader repaints relative to PAINT_REF), class 0.
const PAINT := Color(0.7, 0.7, 0.7)
const PAINT_REF := 0.4479

static var _cache := {}


## The levels of a body by id (game/data/vehicles/platform/bodies/<id>.json `profile`), built once and cached.
static func load_id(id: String) -> Dictionary:
	if _cache.has(id):
		return _cache[id]
	var path := BODY_DIR + id + ".json"
	if id == "" or not id.is_valid_filename() or not FileAccess.file_exists(path):
		return {"ok": false, "errors": ["loft_body_not_found:%s" % id], "levels": [], "ms": 0.0}
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	var r := build(j.get("profile") if j is Dictionary else null)
	r["id"] = id
	r["cached"] = false
	_cache[id] = r
	return r


static func clear() -> void:
	_cache.clear()


static func build(profile: Variant) -> Dictionary:
	var t0 := Time.get_ticks_usec()
	var rd := Profile.read(profile)
	if not (rd.errors as Array).is_empty():
		return {"ok": false, "errors": rd.errors, "levels": [], "ms": 0.0}
	var prof: Dictionary = rd.prof
	var imp := _importance(prof)
	var levels := []
	for lv: Dictionary in LEVELS:
		var t1 := Time.get_ticks_usec()
		var a := skin(prof, imp, lv)
		a["ms"] = (Time.get_ticks_usec() - t1) / 1000.0
		levels.append(a)
	return {"ok": true, "errors": [], "levels": levels, "ms": (Time.get_ticks_usec() - t0) / 1000.0, "prof": prof}


## The station importance along z: every line's arc length and turning, summed on one z grid ({z, i}).
static func _importance(prof: Dictionary) -> Dictionary:
	var zs := PackedFloat32Array()
	var lines: Array = (prof.lines as Dictionary).values()
	for c: Dictionary in lines:
		for q: Vector2 in c.p:
			zs.append(q.x)
	zs.sort()
	var grid := PackedFloat32Array()
	for z in zs:
		if grid.is_empty() or z > grid[grid.size() - 1] + 1e-6:
			grid.append(z)
	var acc := PackedFloat32Array()
	acc.resize(grid.size())
	for c: Dictionary in lines:
		var p: PackedVector2Array = c.p
		var s: PackedFloat32Array = c.s
		var tu: PackedFloat32Array = c.turn
		var k := 0
		var n := p.size()
		for i in grid.size():
			var z := grid[i]
			while k < n - 2 and p[k + 1].x < z:
				k += 1
			var f := clampf((z - p[k].x) / maxf(p[k + 1].x - p[k].x, 1e-9), 0.0, 1.0)
			acc[i] += lerpf(s[k], s[k + 1], f) / ST_L + lerpf(tu[k], tu[k + 1], f) / ST_TURN
	# the sections' own change: how fast the corners of the key points turn more or less along the body (the belt
	# corner rolls from the glass onto the bonnet over a short length)
	var zs2 := PackedFloat32Array()
	var zf: float = prof.zf
	var zr: float = prof.zr
	var n2 := ceili((zr - zf) / SHAPE_DZ)
	for i in n2 + 1:
		zs2.append(lerpf(zf, zr, float(i) / n2))
	var vals := {}
	for k2: String in prof.lines:
		vals[k2] = Curve2.values_at(prof.lines[k2], zs2)
	var shape := PackedFloat32Array()
	shape.resize(zs2.size())
	var last := PackedFloat32Array()
	for j in zs2.size():
		var K := keys(prof, vals, j, zs2[j])
		var turns := PackedFloat32Array()
		for v in [1, 5, 6]:
			turns.append((K[v] - K[v - 1]).angle_to(K[v + 1] - K[v]) if v < 6 else (K[6] - K[5]).angle_to(Vector2(-K[6].x, 0.0)))
		if j > 0:
			var d := 0.0
			for q in turns.size():
				d += absf(turns[q] - last[q])
			shape[j] = shape[j - 1] + d / ST_SHAPE
		last = turns
	var k3 := 0
	for i in grid.size():
		var z := grid[i]
		while k3 < zs2.size() - 2 and zs2[k3 + 1] < z:
			k3 += 1
		acc[i] += lerpf(shape[k3], shape[k3 + 1], clampf((z - zs2[k3]) / (zs2[k3 + 1] - zs2[k3]), 0.0, 1.0))
	return {"z": grid, "i": acc}


## Station z positions: n at equal importance steps, then any gap over `gap` split.
static func stations(prof: Dictionary, imp: Dictionary, n: int, gap: float) -> PackedFloat32Array:
	var gz: PackedFloat32Array = imp.z
	var gi: PackedFloat32Array = imp.i
	var total := gi[gi.size() - 1]
	var out := PackedFloat32Array()
	var k := 0
	for j in n:
		var want := total * j / (n - 1)
		while k < gi.size() - 2 and gi[k + 1] < want:
			k += 1
		var f := clampf((want - gi[k]) / maxf(gi[k + 1] - gi[k], 1e-9), 0.0, 1.0)
		out.append(lerpf(gz[k], gz[k + 1], f))
	out[0] = prof.zf
	out[n - 1] = prof.zr
	var split := PackedFloat32Array()
	for j in n:
		if j > 0:
			var g := out[j] - out[j - 1]
			var m := ceili(g / gap - 1e-6)
			for q in range(1, m):
				split.append(lerpf(out[j - 1], out[j], float(q) / m))
		split.append(out[j])
	# no two stations closer than MIN_DZ (near an end face the corners pack stations into a millimetre, where the
	# sections still slide sideways: thin triangles); the end stations stay
	var kept := PackedFloat32Array([split[0]])
	for j in range(1, split.size() - 1):
		var lo := END_DZ if kept.size() == 1 else MIN_DZ
		if split[j] - kept[kept.size() - 1] >= lo and split[split.size() - 1] - split[j] >= END_DZ:
			kept.append(split[j])
	kept.append(split[split.size() - 1])
	return kept


## One level's skin arrays.
static func skin(prof: Dictionary, imp: Dictionary, lv: Dictionary) -> Dictionary:
	var zs := stations(prof, imp, int(lv.stations), float(lv.gap))
	var ns := zs.size()
	var L: Dictionary = prof.lines
	var vals := {}
	for k: String in L:
		vals[k] = Curve2.values_at(L[k], zs)
	var sec_pos := []
	var sec_tan := []
	var sec_v := []
	for j in ns:
		var r := section(prof, vals, j, zs[j], lv)
		sec_pos.append(r.p)
		sec_tan.append(r.t)
		sec_v.append(r.v)
	# the sections again a hair along (NORM_DZ, back at the tail): the true surface tangent along each grid line for
	# the normals (a chord to the neighbouring stations cuts through a corner where the grid line slides round it)
	# (the levels seen from 30 m on keep the cheaper chord to the neighbouring stations)
	var exact := bool(lv.get("exact", false))
	var ze := PackedFloat32Array()
	var sec_e := []
	if exact:
		for j in ns:
			ze.append(zs[j] + (NORM_DZ if j < ns - 1 else -NORM_DZ))
		var vals_e := {}
		for k: String in L:
			vals_e[k] = Curve2.values_at(L[k], ze)
		for j in ns:
			sec_e.append((section(prof, vals_e, j, ze[j], lv) as Dictionary).p)
	var m: int = (sec_pos[0] as PackedVector2Array).size()
	var verts := PackedVector3Array()
	var tans := PackedVector3Array()
	var uvs := PackedVector2Array()
	var len_z: float = float(prof.zr) - float(prof.zf)
	for j in ns:
		var pp: PackedVector2Array = sec_pos[j]
		var tt: PackedVector2Array = sec_tan[j]
		var vv: PackedFloat32Array = sec_v[j]
		var u := (zs[j] - float(prof.zf)) / len_z
		for k in m:
			verts.append(Vector3(pp[k].x, pp[k].y, zs[j]))
			tans.append(Vector3(tt[k].x, tt[k].y, 0.0))
			uvs.append(Vector2(u, vv[k]))
	var norms := PackedVector3Array()
	norms.resize(verts.size())
	for j in ns:
		for k in m:
			var i := j * m + k
			if j == 0 or j == ns - 1:
				norms[i] = Vector3(0.0, 0.0, -1.0 if j == 0 else 1.0)
				continue
			var d := verts[i + m] - verts[i - m]
			if exact:
				var pe: Vector2 = (sec_e[j] as PackedVector2Array)[k]
				d = Vector3(pe.x, pe.y, ze[j]) - verts[i]
			norms[i] = tans[i].cross(d).normalized()
	var idx := PackedInt32Array()
	var strip := PackedByteArray()
	var strip_k := _strip_rows(lv, m)
	# a feature strip has vertices of its own with one normal across (the mean of its two rows): an 8 mm band of one
	# shade, a crisp line; sharing the rows' normals it would sweep through the stripes in a pixel (a dotted line)
	var dup := {}
	for sk: int in strip_k:
		for j in ns:
			var i0 := j * m + sk
			var nm := (norms[i0] + norms[i0 + 1]).normalized()
			for q in 2:
				dup[i0 + q] = verts.size()
				verts.append(verts[i0 + q])
				norms.append(nm)
				uvs.append(uvs[i0 + q])
	for j in ns - 1:
		for k in m - 1:
			var a := j * m + k
			var b := a + 1
			var c := a + m + 1
			var d := a + m
			if k in strip_k:
				a = dup[a]
				b = dup[b]
				c = dup[c]
				d = dup[d]
			# one diagonal everywhere (a varying one saws the stripes), the other only where it folds the quad clearly
			# less or, in a flat quad by an end face, leaves no thin triangle
			var pa := verts[a]
			var pb := verts[b]
			var pc := verts[c]
			var pd := verts[d]
			var f_ac := (pb - pa).cross(pc - pa).normalized().dot((pc - pa).cross(pd - pa).normalized())
			var f_bd := (pb - pa).cross(pd - pa).normalized().dot((pc - pb).cross(pd - pb).normalized())
			var other := f_bd > f_ac + FOLD_SWITCH
			if absf(f_ac - f_bd) < 0.002 and minf(_thin(pa, pb, pc), _thin(pa, pc, pd)) < 1.0 / 25.0:
				other = minf(_thin(pa, pb, pd), _thin(pb, pc, pd)) > minf(_thin(pa, pb, pc), _thin(pa, pc, pd))
			if not other:
				idx.append_array([a, c, b, a, d, c])
			else:
				idx.append_array([a, d, b, b, d, c])
			var s := 1 if k in strip_k else 0
			strip.append(s)
			strip.append(s)
	# the end faces
	for e in 2:
		var j := 0 if e == 0 else ns - 1
		var ring := PackedVector2Array()
		for k in m:
			ring.append(Vector2(verts[j * m + k].x, verts[j * m + k].y))
		var f := Cap.fill(ring, float(lv.lattice))
		var cp: PackedVector2Array = f.pts
		var map := PackedInt32Array()
		map.resize(cp.size())
		var nz := -1.0 if e == 0 else 1.0
		for q in cp.size():
			if q < m:
				map[q] = j * m + q
				continue
			map[q] = verts.size()
			verts.append(Vector3(cp[q].x, cp[q].y, zs[j]))
			norms.append(Vector3(0.0, 0.0, nz))
			uvs.append(Vector2(0.0 if e == 0 else 1.0, clampf(cp[q].y, 0.0, 2.0)))
		var ft: PackedInt32Array = f.tris
		for t in ft.size() / 3:
			# counter clockwise seen from +z faces +z: the nose (facing -z) takes the other winding
			var a := map[ft[t * 3]]
			var b := map[ft[t * 3 + 1]]
			var c := map[ft[t * 3 + 2]]
			if e == 0:
				idx.append_array([a, b, c])
			else:
				idx.append_array([a, c, b])
			strip.append(0)
	return _mirror(verts, norms, uvs, idx, strip, ns, m)


## Twice a triangle's area over its longest edge squared (1 / 30 or more is no sliver).
static func _thin(a: Vector3, b: Vector3, c: Vector3) -> float:
	var l := maxf(a.distance_squared_to(b), maxf(b.distance_squared_to(c), c.distance_squared_to(a)))
	return (b - a).cross(c - a).length() / maxf(l, 1e-12)


## The section index k whose quad (k, k + 1) is a feature strip (the player level's two rows).
static func _strip_rows(lv: Dictionary, _m: int) -> Array:
	if int(lv.rows) != 2:
		return []
	var sp: Array = lv.spans
	var a := int(sp[0]) + int(sp[1])
	return [a, a + 1 + int(sp[2])]


## The half section at station j: {p (x, y points, fixed count), t (unit tangents), v (0 at the lip, 1 at the top centre)}.
static func section(prof: Dictionary, vals: Dictionary, j: int, z: float, lv: Dictionary) -> Dictionary:
	var c := section_curve(prof, vals, j, z)
	return resample(c, lv)


## The dense half section curve at station j (loft_curve.gd curve, from the lip to the top centre) with the arc
## positions of the two feature lines (sa: swage, sb: shoulder).
## The key points of the half section at station j: lip, sill corner, swage, bulge, shoulder, belt corner, roof edge.
static func keys(prof: Dictionary, vals: Dictionary, j: int, z: float) -> PackedVector2Array:
	var T: Dictionary = prof.tables
	var yb: float = vals.bottom[j]
	var yt: float = vals.top[j]
	var ybelt: float = vals.belt[j]
	var ysh: float = vals.shoulder_y[j]
	var ysw: float = vals.swage_y[j] if vals.has("swage_y") else lerpf(yb, ysh, 0.5)
	var ws: float = vals.w_sill[j]
	var wsh: float = vals.w_shoulder[j]
	var wr: float = vals.w_roof[j]
	var lean := deg_to_rad(Profile.value(T.lean_deg, z))
	var slean := deg_to_rad(Profile.value(T.side_lean_deg, z))
	var crown := Profile.value(T.crown_m, z)
	var bow := Profile.value(T.bow_m, z)
	var lip := Profile.value(T.lip_m, z)
	var wsw := wsh + (ysh - ysw) * tan(slean)
	var wb := wsh - (ybelt - ysh) * tan(lean)
	var g := yt - crown - ybelt
	# a smooth max: the deck never sinks under DECK_MIN over the belt
	var ye := ybelt + Curve2.smin(DECK_MIN + DECK_SOFT * log(1.0 + exp((g - DECK_MIN) / DECK_SOFT)), yt - crown * 0.3 - ybelt, CLAMP_SOFT)
	wr = Curve2.smin(wr, wb - 0.04, CLAMP_SOFT)
	var s0 := Vector2(maxf(ws - lip, 0.02), yb)
	var s1 := Vector2(ws, yb)
	var s2 := Vector2(wsw, ysw)
	var s3 := Vector2(wsh, ysh)
	var up := (s3 - s2).normalized()
	var mb := (s2 + s3) * 0.5 + Vector2(up.y, -up.x) * bow
	var s4 := Vector2(wb, ybelt)
	var s5 := Vector2(wr, ye)
	return PackedVector2Array([s0, s1, s2, mb, s3, s4, s5])


static func section_curve(prof: Dictionary, vals: Dictionary, j: int, z: float) -> Dictionary:
	var T: Dictionary = prof.tables
	var K := keys(prof, vals, j, z)
	var s2 := K[2]
	var s3 := K[3 + 1]
	var s5 := K[6]
	var yt: float = vals.top[j]
	var feat: Dictionary = prof.features
	var radii := PackedFloat32Array([0.0, Profile.value(T.sill_m, z), 0.0 if feat.swage else Profile.value(T.swage_m, z),
		Curve2.AUTO, 0.0 if feat.shoulder else Profile.value(T.shoulder_m, z), Profile.value(T.belt_m, z),
		Profile.value(T.roof_edge_m, z), Curve2.AUTO, 0.0])
	# the top centre: raised so the crown corner's middle lands on the top line
	var yc := yt
	var pts := PackedVector2Array()
	for it in 4:
		pts = PackedVector2Array([K[0], K[1], K[2], K[3], K[4], K[5], s5, Vector2(0.0, yc), Vector2(-s5.x, s5.y)])
		var d := Curve2.reaches(pts, radii)
		var a := (s5 - Vector2(0.0, yc)).normalized()
		yc = yt - 0.375 * d[7].x * a.y
	pts[7] = Vector2(0.0, yc)
	var c := Curve2.curve(pts, radii)
	var mid: int = (c.mid as PackedInt32Array)[7]
	var mids: PackedInt32Array = c.mid
	var sfull: PackedFloat32Array = c.s
	c = Curve2.trim(c, 0, (c.p as PackedVector2Array).size() - 1 - mid)
	# the apexes of the sill corner, the belt corner and the roof edge (the resampling's anchors)
	c["k1"] = sfull[mids[1]]
	c["k4"] = sfull[mids[5]]
	c["k5"] = sfull[mids[6]]
	# the feature lines' arc positions (the swage and shoulder vertices)
	c["sa"] = _arc_of(c, s2)
	c["sb"] = _arc_of(c, s3)
	return c


## A dense section resampled to the level's fixed point count: {p, t, v}. Six sub spans with fixed interval counts
## (the level's `spans`): lip to the sill corner's apex, on to the swage line, swage to shoulder, shoulder to the belt
## corner's apex, on to the roof edge's apex, on to the top centre. Anchored on the corners' apexes, the grid lines
## run smoothly along the body however a corner's turn changes from station to station (the belt corner grows from
## a few degrees at the cabin to sixty at the bonnet); points spread by arc length and turning inside each.
static func resample(c: Dictionary, lv: Dictionary) -> Dictionary:
	var s: PackedFloat32Array = c.s
	var send := s[s.size() - 1]
	var sa: float = c.sa
	var sb: float = c.sb
	var k1 := clampf(float(c.k1), 0.002, sa - 0.01)
	var k4 := clampf(float(c.k4), sb + 0.01, send - 0.02)
	var k5 := clampf(float(c.k5), k4 + 0.01, send - 0.01)
	var sp: Array = lv.spans
	var h := ROW_H if int(lv.rows) == 2 else 0.0
	var bounds := [[0.0, k1], [k1, sa - h], [sa + h, sb - h], [sb + h, k4], [k4, k5], [k5, send]]
	var out_p := PackedVector2Array()
	var out_t := PackedVector2Array()
	var out_v := PackedFloat32Array()
	var hint := 0
	var wts := _weights(c, float(lv.min_seg))
	for si in 6:
		var arcs := _spread(c, wts, float(bounds[si][0]), float(bounds[si][1]), int(sp[si]) + 1)
		# a sub span joins the one before at their shared point; across a two row feature line both rows stay
		var gap := h > 0.0 and (si == 2 or si == 3)
		for q in arcs.size():
			if si > 0 and q == 0 and not gap:
				continue
			var r := Curve2.at_arc(c, arcs[q], hint)
			hint = r[2]
			var tg: Vector2 = r[1]
			# a one row crease takes the mean of its two tangents
			if h == 0.0 and (si == 1 or si == 2) and q == arcs.size() - 1:
				tg = (tg + (Curve2.at_arc(c, arcs[q] + 0.002, hint)[1] as Vector2)).normalized()
			out_p.append(r[0])
			out_t.append(tg)
			out_v.append(arcs[q] / send)
	# the top centre exactly on the centre line, its tangent across
	var last := out_p.size() - 1
	out_p[last] = Vector2(0.0, out_p[last].y)
	out_t[last] = Vector2(-1.0, 0.0)
	return {"p": out_p, "t": out_t, "v": out_v}


## The arc length of the dense point at a polyline vertex (a sharp vertex is one dense point).
static func _arc_of(c: Dictionary, v: Vector2) -> float:
	var p: PackedVector2Array = c.p
	var best := INF
	var at := 0.0
	for k in p.size():
		var d := p[k].distance_squared_to(v)
		if d < best:
			best = d
			at = (c.s as PackedFloat32Array)[k]
	return at


## The spread weight along a dense section: arc length and turning so far (the turning's weight capped at one unit
## per min_seg of arc), once per section.
static func _weights(c: Dictionary, min_seg: float) -> PackedFloat32Array:
	var s: PackedFloat32Array = c.s
	var tu: PackedFloat32Array = c.turn
	var w := PackedFloat32Array()
	w.resize(s.size())
	for k in range(1, s.size()):
		var ds := s[k] - s[k - 1]
		w[k] = w[k - 1] + ds / SEC_L + minf((tu[k] - tu[k - 1]) / SEC_TURN, ds / min_seg)
	return w


## n arc positions from a to b at equal steps of the spread weight w.
static func _spread(c: Dictionary, w: PackedFloat32Array, a: float, b: float, n: int) -> PackedFloat32Array:
	var s: PackedFloat32Array = c.s
	var wa := _interp(s, w, a)
	var wb := _interp(s, w, b)
	var out := PackedFloat32Array()
	var k := 0
	for i in n:
		var want := lerpf(wa, wb, float(i) / maxf(n - 1, 1))
		while k < s.size() - 2 and w[k + 1] < want:
			k += 1
		var f := clampf((want - w[k]) / maxf(w[k + 1] - w[k], 1e-9), 0.0, 1.0)
		# a share of plain arc length steps, so no two points ever crowd (a corner whose turn grows fast)
		out.append(lerpf(clampf(lerpf(s[k], s[k + 1], f), a, b), lerpf(a, b, float(i) / maxf(n - 1, 1)), SEC_EVEN))
	out[0] = a
	out[n - 1] = b
	return out


static func _interp(xs: PackedFloat32Array, ys: PackedFloat32Array, x: float) -> float:
	for k in range(1, xs.size()):
		if xs[k] >= x:
			return lerpf(ys[k - 1], ys[k], clampf((x - xs[k - 1]) / maxf(xs[k] - xs[k - 1], 1e-9), 0.0, 1.0))
	return ys[ys.size() - 1]


## The whole skin: the right half and its mirror (x negated, winding turned, the centre line shared), plus the
## vertex format.
static func _mirror(verts: PackedVector3Array, norms: PackedVector3Array, uvs: PackedVector2Array, idx: PackedInt32Array,
		strip: PackedByteArray, ns: int, m: int) -> Dictionary:
	var n := verts.size()
	var map := PackedInt32Array()
	map.resize(n)
	for i in n:
		var p := verts[i]
		if absf(p.x) < 1e-6:
			map[i] = i
			continue
		map[i] = verts.size()
		verts.append(Vector3(-p.x, p.y, p.z))
		var q := norms[i]
		norms.append(Vector3(-q.x, q.y, q.z))
		uvs.append(Vector2(uvs[i].x, 2.0 - uvs[i].y))
	var nt := idx.size() / 3
	for t in nt:
		idx.append_array([map[idx[t * 3]], map[idx[t * 3 + 2]], map[idx[t * 3 + 1]]])
		strip.append(strip[t])
	var cols := PackedColorArray()
	var uv2s := PackedVector2Array()
	var custom := PackedByteArray()
	cols.resize(verts.size())
	cols.fill(PAINT)
	for i in verts.size():
		# a little occlusion low down and on the underside lip
		uv2s.append(Vector2(0.0, clampf(0.62 + verts[i].y * 0.4, 0.62, 1.0) if norms[i].y > -0.5 else 0.5))
		custom.append_array([0, 255, 0, 0])
	return {"verts": verts, "norms": norms, "uvs": uvs, "cols": cols, "uv2s": uv2s, "custom": custom, "idx": idx,
		"strip": strip, "tris": idx.size() / 3, "stations": ns, "points": m}


## An ArrayMesh of a level (one surface, the platform vertex format, the skin's (u, v) in UV), material set.
static func mesh(a: Dictionary, mat: Material) -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = a.verts
	arrays[Mesh.ARRAY_NORMAL] = a.norms
	arrays[Mesh.ARRAY_COLOR] = a.cols
	arrays[Mesh.ARRAY_TEX_UV] = a.uvs
	arrays[Mesh.ARRAY_TEX_UV2] = a.uv2s
	arrays[Mesh.ARRAY_CUSTOM0] = a.custom
	arrays[Mesh.ARRAY_INDEX] = a.idx
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	out.surface_set_material(0, mat)
	return out
