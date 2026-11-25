## The panel cutter's grid (P2-332, harness/design/VEHICLE_PLATFORM.md section 8 step 4): the right half of a lofted
## skin (loft.gd) sampled again on one structured grid whose grid lines run on the cut lines, so every panel is a set of
## whole cells. Coordinates of the skin: z along the body (columns) and the section position w (rows), 0 at the
## underside lip, 1 the sill corner's apex, 2 the swage line, 3 the shoulder line, 4 the belt corner's apex, 5 the roof
## edge's apex, 6 the top centre (between two anchors w runs on the section's arc length); the skin's own (u, v) are
## u = (z - zf) / length and v = arc / the section's whole arc (loft.gd).
## - Columns: the level's stations (loft.gd stations) plus each cut across the body (a constant z) as a pair of columns
##   `d` either side of it along the surface (d = half the gap plus the roll radius), plus the arches' columns.
## - Rows: per column, the section's anchors, the two rows of each feature line (8 mm apart at the player level), each
##   cut along the body (a constant w) as a pair of rows `d` either side along the arc, and between them rows spread
##   by arc length and turning (loft.gd _spread), the same count in every column.
## - Arches: a circle in the side view (centre z, y and radius). In each column it crosses, the row nearest the circle
##   is moved onto it ("on"), the rows under it are in the opening ("out"); the two columns at the circle's widest
##   points go straight down to the lip (the opening is a half circle over a rectangle).
## - cells(region): every cell's two triangles (one diagonal everywhere, as the loft; the one through two "on"
##   vertices at a staircase of the arch), each given to the part `region(z, w)` names at its centre; a cell between
##   the two columns or rows of a cut is a gap when the parts either side of the cut differ.
## Vertex id = column * K + row. Units: metres. No class_name: loaded by path.
extends RefCounted

const Loft := preload("res://vehicles/platform/body/loft.gd")
const Curve2 := preload("res://vehicles/platform/body/loft_curve.gd")
const Sec := preload("res://vehicles/platform/body/panel_section.gd")

## The step along the body of the second section a column builds for its normals (as loft.gd NORM_DZ).
const NORM_DZ := 0.001
## The step for a cut's stretch along the body.
const STRETCH_DZ := 0.004
## How far either side of a cut the parts are looked up (z metres, w units).
const EPS_Z := 0.025
const EPS_W := 0.05
## A vertex in the opening, on its edge, or skin.
const SKIN := 0
const ON := 1
const OUT := 2

var prof: Dictionary
var lv: Dictionary
var zf := 0.0
var zr := 0.0
## Columns: z, and the cut pair each belongs to ({z (the cut), side -1 / +1}, or {} for a station).
var zs := PackedFloat32Array()
var col_pair: Array = []
## Fixed rows: [{s (span), f (fraction of the span), off (m along the arc), pair (cut w or -1), side, feat}], and the
## row index of each in a column; K rows a column.
var fixed: Array = []
var fixed_k := PackedInt32Array()
var K := 0
## Per column: the dense section (loft.gd section_curve), its anchors b[0..6] (arc), the row arcs.
var secs: Array = []
var secs_n: Array = []
var anchors: Array = []
var arcs: Array = []
## Per vertex.
var pos := PackedVector3Array()
var nrm := PackedVector3Array()
var uv := PackedVector2Array()
var wv := PackedFloat32Array()
var flag := PackedByteArray()
## Per vertex: the arch it lies on (index into `arches`, -1 none).
var on_arch := PackedInt32Array()
## The arches: [{z, y, r}] (side view, loft frame).
var arches: Array = []
## Rows of the feature strips (the lower row index of each two row feature line).
var strip_rows: Array[int] = []


## Builds the grid of a level. cuts_z: [{z, d}], cuts_w: [{w, d}] (d metres; 0 is one line), arches: [{z, y, r}].
func build(p: Dictionary, imp: Dictionary, level: Dictionary, cuts_z: Array, cuts_w: Array, arch_list: Array) -> void:
	prof = p
	lv = level
	zf = prof.zf
	zr = prof.zr
	arches = arch_list
	_columns(imp, cuts_z)
	_sections()
	_fixed_rows(cuts_w)
	_vertices()
	_snap_arches()


## The fixed rows of a column in order, and the interval count after each.
func _fixed_rows(cuts_w: Array) -> void:
	var rows := []
	var h := Loft.ROW_H if int(lv.rows) == 2 else 0.0
	var taken := {}
	var mw := float(lv.get("merge_w", 0.0))
	var placed := []
	for c: Dictionary in cuts_w:
		var w := float(c.w)
		# far levels: a cut near an anchor or another cut lies on that row
		if mw > 0.0:
			var near := absf(w - roundf(w)) < mw
			for o: float in placed:
				near = near or absf(w - o) < mw
			if near:
				continue
			placed.append(w)
		var s := mini(floori(w + 1e-6), 5)
		var f := w - s
		if absf(f) < 1e-6:
			taken[s] = true
			f = 0.0
		if (s == 2 or s == 3) and f == 0.0:
			push_error("panels: a cut along the body on a feature line (w %.2f)" % w)
		var d := float(c.d)
		if d <= 0.0:
			rows.append({"s": s, "f": f, "off": 0.0, "pair": w, "side": 0, "feat": false})
		else:
			rows.append({"s": s, "f": f, "off": -d, "pair": w, "side": -1, "feat": false})
			rows.append({"s": s, "f": f, "off": d, "pair": w, "side": 1, "feat": false})
	for s in 6:
		if taken.has(s):
			continue
		if (s == 2 or s == 3) and h > 0.0:
			rows.append({"s": s, "f": 0.0, "off": -h, "pair": -1.0, "side": -1, "feat": true})
			rows.append({"s": s, "f": 0.0, "off": h, "pair": -1.0, "side": 1, "feat": true})
		else:
			rows.append({"s": s, "f": 0.0, "off": 0.0, "pair": -1.0, "side": 0, "feat": false})
	rows.append({"s": 5, "f": 1.0, "off": 0.0, "pair": -1.0, "side": 0, "feat": false})
	rows.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		var wa := float(a.s) + float(a.f)
		var wb := float(b.s) + float(b.f)
		return wa < wb - 1e-9 or (absf(wa - wb) <= 1e-9 and float(a.off) < float(b.off)))
	# intervals: one across a cut pair or a feature strip, else the level's span count shared by w length, and never
	# fewer than the section's turning there needs (at most TURN_DEG a row at any of a dozen reference columns)
	var sp: Array = lv.spans
	fixed = rows
	fixed_k.resize(rows.size())
	var refs := []
	var step := maxi(1, (zs.size() - 2) / 12)
	for i in range(1, zs.size() - 1, step):
		refs.append(i)
	var turn_max := deg_to_rad(float(lv.get("turn_deg", 10.0)))
	var k := 0
	for i in rows.size():
		fixed_k[i] = k
		if i == rows.size() - 1:
			break
		var a: Dictionary = rows[i]
		var b: Dictionary = rows[i + 1]
		var n := 1
		var same := (float(a.pair) >= 0.0 and float(a.pair) == float(b.pair)) or (bool(a.feat) and bool(b.feat) and int(a.s) == int(b.s))
		if not same:
			var wa := float(a.s) + float(a.f)
			var wb := float(b.s) + float(b.f)
			var span := mini(int(a.s), 5)
			n = maxi(1, roundi(float(sp[span]) * (wb - wa)))
			var most := 0.0
			for ri: int in refs:
				var c: Dictionary = secs[ri]
				var bb: PackedFloat32Array = anchors[ri]
				most = maxf(most, absf(Sec._turn_at(c, Sec._fixed_arc(b, bb)) - Sec._turn_at(c, Sec._fixed_arc(a, bb))))
			n = maxi(n, ceili(most / turn_max - 0.05))
		if bool(a.feat) and bool(b.feat) and int(a.s) == int(b.s):
			strip_rows.append(k)
		a["n"] = n
		k += n
	K = k + 1


## The columns: the level's stations, the cuts' pairs and the arches' columns; stations too near a cut column go.
func _columns(imp: Dictionary, cuts_z: Array) -> void:
	var st := Loft.stations(prof, imp, int(lv.stations), float(lv.gap))
	# the ends, where the corners turn onto the end faces, as densely as the loft's own player level
	var ez := float(lv.get("end_zone", 0.0))
	if ez > 0.0:
		var dense := Loft.stations(prof, imp, int(lv.end_stations), 0.08)
		var kept := PackedFloat32Array()
		for z in st:
			if z >= zf + ez and z <= zr - ez:
				kept.append(z)
		for z in dense:
			if z < zf + ez or z > zr - ez:
				kept.append(z)
		kept.sort()
		st = kept
	var fixed_cols := []
	for c: Dictionary in cuts_z:
		var z := float(c.z)
		var d := float(c.d)
		if d <= 0.0:
			fixed_cols.append({"z": z, "pair": {"z": z, "side": 0, "d": 0.0}})
			continue
		var dz := d / _stretch(z, float(c.get("w", 3.0)))
		fixed_cols.append({"z": z - dz, "pair": {"z": z, "side": -1, "d": d}})
		fixed_cols.append({"z": z + dz, "pair": {"z": z, "side": 1, "d": d}})
	var adz := float(lv.arch_dz)
	for a: Dictionary in arches:
		var z0 := float(a.z) - float(a.r)
		var z1 := float(a.z) + float(a.r)
		var n := maxi(4, ceili((z1 - z0) / adz))
		var cut_cols := fixed_cols.duplicate()
		for q in n + 1:
			# spaced by angle round the circle, so the steep ends of the arc get as many columns as its crown; never
			# crowding a cut's column (its two ends stay: they are the opening's sides)
			var t := float(q) / n
			var az := float(a.z) - float(a.r) * cos(PI * t)
			var clash := false
			for fc: Dictionary in cut_cols:
				if q > 0 and q < n and absf(az - float(fc.z)) < float(lv.min_sep) * 0.5:
					clash = true
			if not clash:
				fixed_cols.append({"z": az, "pair": {}, "arch": 2 if q == 0 or q == n else 1})
	var sep := float(lv.min_sep)
	var all := []
	for z in st:
		var near := false
		for fc: Dictionary in fixed_cols:
			if absf(z - float(fc.z)) < sep:
				near = true
				break
		# inside an arch's span its own columns are the stations
		for a: Dictionary in arches:
			if absf(z - float(a.z)) < float(a.r) + sep * 0.5:
				near = true
		if not near or z == zf or z == zr:
			all.append({"z": z, "pair": {}})
	all.append_array(fixed_cols)
	all.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.z) < float(b.z))
	# far levels: columns nearer than merge_z become one (an arch's widest columns first, then cuts, then the rest)
	var mz := float(lv.get("merge_z", 0.0))
	if mz > 0.0:
		var keep := []
		for c: Dictionary in all:
			if keep.is_empty() or float(c.z) - float((keep[keep.size() - 1] as Dictionary).z) >= mz or float(c.z) >= zr - 1e-6:
				keep.append(c)
			elif _col_rank(c) > _col_rank(keep[keep.size() - 1]) and float((keep[keep.size() - 1] as Dictionary).z) > zf + 1e-6:
				keep[keep.size() - 1] = c
		all = keep
	zs.clear()
	col_pair.clear()
	for c: Dictionary in all:
		if not zs.is_empty() and float(c.z) - zs[zs.size() - 1] < 1e-5:
			continue
		zs.append(float(c.z))
		col_pair.append(c.pair)


static func _col_rank(c: Dictionary) -> int:
	if int(c.get("arch", 0)) == 2:
		return 3
	if not (c.pair as Dictionary).is_empty():
		return 2
	return 1 if int(c.get("arch", 0)) == 1 else 0


## How far the surface moves per metre of z at a section position (a cut's pair columns sit d along the surface).
func _stretch(z: float, w: float) -> float:
	var zz := PackedFloat32Array([z - STRETCH_DZ, z + STRETCH_DZ])
	var ss := _sections_at(zz)
	var a := _point(ss[0], Sec._anchors(ss[0]), w)
	var b := _point(ss[1], Sec._anchors(ss[1]), w)
	return maxf(Vector3(b.x - a.x, b.y - a.y, 2.0 * STRETCH_DZ).length() / (2.0 * STRETCH_DZ), 1.0)


## Dense sections at sorted z.
func _sections_at(z: PackedFloat32Array) -> Array:
	var L: Dictionary = prof.lines
	var vals := {}
	for k: String in L:
		vals[k] = Curve2.values_at(L[k], z)
	var out := []
	for j in z.size():
		out.append(Loft.section_curve(prof, vals, j, z[j]))
	return out


func _point(c: Dictionary, b: PackedFloat32Array, w: float) -> Vector2:
	return Curve2.at_arc(c, Sec.arc_of(b, w), 0)[0]


func _sections() -> void:
	secs = _sections_at(zs)
	var ze := PackedFloat32Array()
	for i in zs.size():
		ze.append(zs[i] + (NORM_DZ if i < zs.size() - 1 else -NORM_DZ))
	secs_n = _sections_at(ze)
	anchors.clear()
	for c: Dictionary in secs:
		anchors.append(Sec._anchors(c))


## The row arcs of a section (fixed rows from the anchors, the rows between spread by arc and turning).
func row_arcs(c: Dictionary, b: PackedFloat32Array) -> PackedFloat32Array:
	var out := PackedFloat32Array()
	var wts := Loft._weights(c, float(lv.min_seg))
	var send := b[6]
	for i in fixed.size():
		var r: Dictionary = fixed[i]
		var a := clampf(b[int(r.s)] + float(r.f) * (b[int(r.s) + 1] - b[int(r.s)]) + float(r.off), 0.0, send)
		if i == fixed.size() - 1:
			out.append(send)
			break
		var r2: Dictionary = fixed[i + 1]
		var a2 := clampf(b[int(r2.s)] + float(r2.f) * (b[int(r2.s) + 1] - b[int(r2.s)]) + float(r2.off), 0.0, send)
		var n := int(r.n)
		if n == 1:
			out.append(a)
			continue
		var sp := Loft._spread(c, wts, a, a2, n + 1)
		for q in n:
			out.append(sp[q])
	return out


func _vertices() -> void:
	var nc := zs.size()
	pos.resize(nc * K)
	nrm.resize(nc * K)
	uv.resize(nc * K)
	wv.resize(nc * K)
	flag.resize(nc * K)
	flag.fill(SKIN)
	on_arch.resize(nc * K)
	on_arch.fill(-1)
	arcs.clear()
	for i in nc:
		var ra := row_arcs(secs[i], anchors[i])
		# a cut along the body: its pair rows d from the cut across the cut line (the arc runs at an angle to it)
		for fi in fixed.size():
			var r: Dictionary = fixed[fi]
			if float(r.pair) < 0.0 or int(r.side) == 0 or bool(r.feat):
				continue
			var raw := Sec._fixed_arc({"s": r.s, "f": r.f, "off": 0.0}, anchors[i])
			ra[fixed_k[fi]] = raw + float(r.off) / _sin_across(i, raw)
		Sec._spread_apart(ra, float(lv.get("min_row", 0.0)))
		arcs.append(ra)
		for k in K:
			_set_vertex(i, k, ra[k])
		# a cut across the body: its pair columns d from the cut along the surface, row by row
		var cp: Dictionary = col_pair[i]
		if not cp.is_empty() and int(cp.side) != 0 and i > 0 and i < nc - 1:
			var dz0 := absf(zs[i] - float(cp.z))
			for k in K:
				var id := i * K + k
				var A := _dsdz(i, ra[k])
				var B: Vector2 = Curve2.at_arc(secs[i], ra[k], 0)[1]
				var B3 := Vector3(B.x, B.y, 0.0)
				var Ap := A - B3 * A.dot(B3)
				var want := float(cp.d) / maxf(Ap.length(), 0.3)
				pos[id] += A * (want - dz0) * float(cp.side)
	# the end faces: each row where the next column has it (nearest point on the end section). Read by w, the rows
	# slide sideways where the corners turn onto the face within a millimetre: slivers in the first strip and the cap
	for e in 2:
		var i := 0 if e == 0 else nc - 1
		var j := 1 if e == 0 else nc - 2
		var c: Dictionary = secs[i]
		var ra: PackedFloat32Array = arcs[i]
		var last := -1.0
		for k in K:
			var q := pos[j * K + k]
			var a := Sec._nearest_arc(c, Vector2(q.x, q.y))
			if k == K - 1:
				a = float((c.s as PackedFloat32Array)[(c.s as PackedFloat32Array).size() - 1])
			a = maxf(a, last + 1e-4)
			ra[k] = a
			last = a
		Sec._spread_apart(ra, float(lv.get("min_row", 0.0)))
		for k in K:
			_set_vertex(i, k, ra[k])
		arcs[i] = ra


## A vertex at column i, row k on arc a: position, normal from the surface (the section's tangent across the tangent
## along the body to the second section at the same section position), (u, v), w.
func _set_vertex(i: int, k: int, a: float) -> void:
	var c: Dictionary = secs[i]
	var b: PackedFloat32Array = anchors[i]
	var r := Curve2.at_arc(c, a, 0)
	var p: Vector2 = r[0]
	if k == K - 1:
		p.x = 0.0
	var z := zs[i]
	var id := i * K + k
	pos[id] = Vector3(p.x, p.y, z)
	var w := Sec.w_of(b, a)
	wv[id] = w
	var tg: Vector2 = r[1] if k < K - 1 else Vector2(-1.0, 0.0)
	var n: Vector3
	if i == 0 or i == zs.size() - 1:
		n = Vector3(0.0, 0.0, -1.0 if i == 0 else 1.0)
	else:
		var cn: Dictionary = secs_n[i]
		var pn: Vector2 = Curve2.at_arc(cn, Sec.arc_of(Sec._anchors(cn), w), 0)[0]
		var dz := (NORM_DZ if i < zs.size() - 1 else -NORM_DZ)
		var d := Vector3(pn.x - p.x, pn.y - p.y, dz)
		n = Vector3(tg.x, tg.y, 0.0).cross(d).normalized()
		if dz < 0.0:
			n = -n
	nrm[id] = n
	var send := b[6]
	uv[id] = Vector2((z - zf) / (zr - zf), a / send)


## The surface's change per metre of z at column i, arc a (the same section position on the second section).
func _dsdz(i: int, a: float) -> Vector3:
	var c: Dictionary = secs[i]
	var b: PackedFloat32Array = anchors[i]
	var p: Vector2 = Curve2.at_arc(c, a, 0)[0]
	var cn: Dictionary = secs_n[i]
	var pn: Vector2 = Curve2.at_arc(cn, Sec.arc_of(Sec._anchors(cn), Sec.w_of(b, a)), 0)[0]
	var dz := NORM_DZ if i < zs.size() - 1 else -NORM_DZ
	return Vector3(pn.x - p.x, pn.y - p.y, dz) / dz


## How much of a step along the section crosses a cut along the body at arc a of column i (the sine of the angle
## between the section and the cut line).
func _sin_across(i: int, a: float) -> float:
	var A := _dsdz(i, a).normalized()
	var B: Vector2 = Curve2.at_arc(secs[i], a, 0)[1]
	var B3 := Vector3(B.x, B.y, 0.0)
	return clampf((B3 - A * B3.dot(A)).length(), 0.5, 1.0)


## Each arch: in every column it crosses, the nearest row moved onto the circle, the rows under it out; the columns at
## the widest points straight down to the lip.
func _snap_arches() -> void:
	var snapped := {}
	for ai in arches.size():
		var A: Dictionary = arches[ai]
		var zc := float(A.z)
		var yc := float(A.y)
		var R := float(A.r)
		for i in zs.size():
			var dz := zs[i] - zc
			if absf(dz) > R + 1e-6:
				continue
			var side := absf(absf(dz) - R) < 1e-5
			var y := yc + sqrt(maxf(R * R - dz * dz, 0.0))
			var a := Sec.arc_at_y(secs[i], anchors[i], y)
			if a < 0.0:
				push_error("panels: arch %d misses the side at z %.3f (y %.3f)" % [ai, zs[i], y])
				continue
			var ra: PackedFloat32Array = arcs[i]
			var best := 0
			for k in K:
				if absf(ra[k] - a) < absf(ra[best] - a):
					best = k
			ra[best] = a
			_set_vertex(i, best, a)
			for k in best + 1:
				var id := i * K + k
				flag[id] = ON if (k == best or side) else OUT
				if flag[id] == ON:
					on_arch[id] = ai
			arcs[i] = ra
			snapped[i] = best
		# where the circle climbs more than a row between two columns, each row it crosses there gets a vertex on it:
		# the vertex on the opening's side slid along its row to the crossing (else the edge cuts a corner: a notch)
		for i in zs.size() - 1:
			if not (snapped.has(i) and snapped.has(i + 1)):
				continue
			var k0: int = snapped[i]
			var k1: int = snapped[i + 1]
			if absf(k1 - k0) < 2:
				continue
			var rising := k1 > k0
			var col := i + 1 if rising else i
			var other := i if rising else i + 1
			for k in range(mini(k0, k1) + 1, maxi(k0, k1)):
				var id := col * K + k
				var oid := other * K + k
				var f := Sec._cross_row(pos[oid], pos[id], zc, yc, R)
				if f < 0.0:
					continue
				# a crossing near the other column moves that column's vertex instead (no sliver against it)
				var mv := oid if f < 0.3 else id
				var p0 := pos[oid].lerp(pos[id], f)
				nrm[mv] = nrm[oid].lerp(nrm[id], f).normalized()
				uv[mv] = uv[oid].lerp(uv[id], f)
				wv[mv] = lerpf(wv[oid], wv[id], f)
				pos[mv] = p0
				flag[mv] = ON
				on_arch[mv] = ai
		snapped.clear()


## The cells' triangles given to parts: {part: [[a, b, c] ...]} (grid vertex ids, wound outward on the right half).
## region(z, w) -> part id ("" none). Strip triangles (the feature lines) are listed in `strips` per part.
func cells(region: Callable) -> Dictionary:
	var out := {}
	var strips := {}
	var nc := zs.size()
	for i in nc - 1:
		var cp := _between_cols(i)
		for k in K - 1:
			var a := i * K + k
			var b := a + 1
			var c := a + K + 1
			var d := a + K
			var rp := _between_rows(k)
			var part := _cell_part(i, k, cp, rp, region)
			if part == "":
				continue
			var diag := _diagonal(a, b, c, d)
			var tris := [[a, c, b], [a, d, c]] if diag == 0 else [[a, d, b], [b, d, c]]
			var strip := k in strip_rows
			for t: Array in tris:
				if not _keep(t):
					continue
				if not out.has(part):
					out[part] = []
					strips[part] = []
				(out[part] as Array).append(t)
				(strips[part] as Array).append(strip)
	return {"tris": out, "strips": strips}


## Kept: no vertex in an opening and at least one skin vertex (three on an opening's edge lie inside it).
func _keep(t: Array) -> bool:
	var skin := false
	for v: int in t:
		if flag[v] == OUT:
			return false
		if flag[v] == SKIN:
			skin = true
	return skin


## The cut z when columns i and i + 1 are the two columns of one cut, else NAN.
func _between_cols(i: int) -> float:
	var a: Dictionary = col_pair[i]
	var b: Dictionary = col_pair[i + 1]
	if a.is_empty() or b.is_empty() or int(a.side) != -1 or int(b.side) != 1 or float(a.z) != float(b.z):
		return NAN
	return float(a.z)


func _between_rows(k: int) -> float:
	for i in fixed.size() - 1:
		if fixed_k[i] == k:
			var a: Dictionary = fixed[i]
			var b: Dictionary = fixed[i + 1]
			if float(a.pair) >= 0.0 and float(a.pair) == float(b.pair) and int(a.side) == -1:
				return float(a.pair)
			return NAN
	return NAN


func _cell_part(i: int, k: int, cut_z: float, cut_w: float, region: Callable) -> String:
	var ids := [i * K + k, i * K + k + 1, (i + 1) * K + k + 1, (i + 1) * K + k]
	var z := 0.0
	var w := 0.0
	for v: int in ids:
		z += pos[v].z
		w += wv[v]
	z *= 0.25
	w *= 0.25
	var zz := [z] if is_nan(cut_z) else [cut_z - EPS_Z, cut_z + EPS_Z]
	var ww := [w] if is_nan(cut_w) else [cut_w - EPS_W, cut_w + EPS_W]
	var first := ""
	var n := 0
	for qz: float in zz:
		for qw: float in ww:
			var p: String = region.call(qz, qw)
			if n == 0:
				first = p
			elif p != first:
				return ""
			n += 1
	return first


## The cell's diagonal: 0 (a-c), 1 (b-d). Through two diagonally opposite vertices on an opening's edge; else the
## loft's rule (one diagonal everywhere, the other where it folds the quad clearly less).
func _diagonal(a: int, b: int, c: int, d: int) -> int:
	if flag[a] == ON and flag[c] == ON and not (flag[b] == ON and flag[d] == ON):
		return 0
	if flag[b] == ON and flag[d] == ON and not (flag[a] == ON and flag[c] == ON):
		return 1
	var pa := pos[a]
	var pb := pos[b]
	var pc := pos[c]
	var pd := pos[d]
	var f_ac := (pb - pa).cross(pc - pa).normalized().dot((pc - pa).cross(pd - pa).normalized())
	var f_bd := (pb - pa).cross(pd - pa).normalized().dot((pc - pb).cross(pd - pb).normalized())
	return 1 if f_bd > f_ac + Loft.FOLD_SWITCH else 0
