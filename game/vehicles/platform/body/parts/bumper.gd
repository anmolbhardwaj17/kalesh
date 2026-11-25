## A bumper as its own small loft (P2-334, harness/design/VEHICLE_PLATFORM.md section 8 step 6): one cross-section
## swept along the car's width on the nose's (or tail's) plan curve, built from data so any body can use it. The panel
## cutter (panels.gd) cuts the bumper's place out of the skin (a rect with `loft`) and hands this builder the lines
## of that place, so the bumper meets its neighbours with the cutter's own gap:
## spec: {id, path: PackedVector3Array (the bumper's top edge on the right half, from its rear end round to the centre
##        line: the skin's line on the bumper side of the top cut, then straight across the end face), bottom:
##        PackedFloat32Array (the height the section's lowest point sits at, per path point), section:
##        PackedVector2Array ((out, up) from the top edge, top to bottom: the skin's half section at the rear end, so
##        the bumper is flush with the panel behind it), across: Callable (the part over the top edge at a point of it on the right half),
##        rear_across (the part behind the rear end, right side), left_of (callable: a right side part name to its
##        mirror), holes: [{id, x: [lo, hi], y: [lo, hi], depth_m}] (pockets in the end face portion, mirrored when
##        x > 0), n_path (points a half), n_sec, borders (true: the edge kinds for panel_mesh.gd borders), cls, colour}
## The surface: per path point the section placed on the plan normal there (out along it, up scaled so its lowest
## point reaches `bottom`); the left half is the right one built again with x negated (never a negative scale); the
## path and the section are spread by length and turning, with grid lines on every hole's edges. With `borders` every
## boundary edge gets its kind (panel_mesh.gd edge_kind): the top edge and the rear ends a panel edge across their
## neighbour with the bumper's ledge, the bottom the hidden underside's flange, a hole's rim a pocket. Answers the
## part's panel_mesh (class and colour from the spec, gid -1) or null with errors in `errors`. No class_name.
extends RefCounted

const PMesh := preload("res://vehicles/platform/body/panel_mesh.gd")

const LEDGE := 0.012
## Turning counts as this many metres a radian when the path and the section are spread.
const TURN_M := 0.12
## The least step between two kept points of the skin's own lines (with borders).
const MIN_STEP := 0.018
## Along the top line: a chain across the cut still pairs within 2 cm (18 mm along, 6 mm across).
const MIN_STEP_PATH := 0.018
## A section's inward reach is held under this share of the plan curve's local radius.
const INWARD := 0.55


static func build(spec: Dictionary, errors: Array) -> PMesh:
	var path: PackedVector3Array = spec.path
	var sec: PackedVector2Array = spec.section
	if path.size() < 2 or sec.size() < 2:
		errors.append("bumper_lines:%s" % spec.get("id", ""))
		return null
	var holes: Array = spec.get("holes", [])
	var borders := bool(spec.get("borders", false))
	# the path's samples (parameters along the source polyline) and the hole edges on the end face portion
	# with borders the path's own points are kept (the skin's columns: every border chain of a neighbour has its
	# partner across the cut) plus the end face's points `front_xs` (the cap's closing edge's) and the holes' edges
	var keep := bool(spec.get("keep", false))
	var pts := []
	if keep:
		# the skin's own points, those closer than MIN_STEP to the last kept left out (the end zone's columns are a
		# few mm apart; a neighbour's chain still finds its partner within the pairing reach)
		var last := path[0]
		for i in path.size():
			if i == 0 or i == path.size() - 1 or path[i].distance_to(last) >= MIN_STEP_PATH:
				pts.append(float(i))
				last = path[i]
	else:
		pts = _spread_path(path, int(spec.get("n_path", 12)))
	var hx := []
	if borders:
		for h: Dictionary in holes:
			hx.append_array([absf(float(h.x[0])), absf(float(h.x[1]))])
		hx.append_array(spec.get("front_xs", []))
	pts = _with_x(path, pts, hx, keep)
	var P := PackedVector3Array()
	var T := PackedVector3Array()
	var bot := PackedFloat32Array()
	var bsrc: PackedFloat32Array = spec.bottom
	for q: float in pts:
		P.append(_at(path, q))
		T.append(_tangent(path, q))
		bot.append(_atf(bsrc, q))
	# the plan normal: out of the body (the section's out runs on it)
	var flip := 1.0
	var n0 := T[0].cross(Vector3.UP)
	if n0.x < 0.0:
		flip = -1.0
	var top0 := P[0]
	var low0 := sec[sec.size() - 1].y
	var drop0 := -low0
	var lift := top0.y + low0 - _atf(bsrc, 0.0)
	# the section's samples, with rows on the hole edges (their y on the end face, the path's last point)
	var ss := []
	if keep:
		var lastp := sec[0]
		for i in sec.size():
			if i == 0 or i == sec.size() - 1 or sec[i].distance_to(lastp) >= MIN_STEP:
				ss.append(float(i))
				lastp = sec[i]
	else:
		ss = _spread_sec(sec, int(spec.get("n_sec", 8)))
	if borders and not holes.is_empty():
		var yl := P[P.size() - 1].y
		var sc := (yl - (bot[bot.size() - 1] + lift)) / maxf(drop0, 1e-4)
		var ys := []
		for h: Dictionary in holes:
			ys.append_array([float(h.y[0]), float(h.y[1])])
		ss = _with_up(sec, ss, ys, yl, sc, keep)
	var S := PackedVector2Array()
	for q: float in ss:
		S.append(_at2(sec, q))
	var m := PMesh.new()
	m.id = str(spec.get("id", "bumper"))
	var cls := int(spec.get("cls", PMesh.PAINT))
	var col: Color = spec.get("colour", PMesh.COL_PAINT)
	var np := P.size()
	var ns := S.size()
	# vertices: right half columns 0..np-1 (the last on the centre line), then the left half np-2..0
	# the plan curve's radius at each point: a section point offset inward by more than INWARD of it would fold the
	# swept surface round a plan corner (the underside's tuck at the nose's corners), so it is held to that
	var rho := PackedFloat32Array()
	for j in np:
		var a := T[maxi(j - 1, 0)]
		var b := T[mini(j + 1, np - 1)]
		var ds := P[mini(j + 1, np - 1)].distance_to(P[maxi(j - 1, 0)])
		var th := a.angle_to(b)
		rho.append(ds / th if th > 1e-4 else INF)
	var rmin := rho.duplicate()
	for j in np:
		for q in range(maxi(j - 2, 0), mini(j + 3, np)):
			rmin[j] = minf(rmin[j], rho[q])
	# the section's inward reach scaled down as a whole where it would pass INWARD of the radius (its rows keep their
	# spacing)
	var reach := 0.0
	for q in S:
		reach = maxf(reach, -q.x)
	var fold := PackedFloat32Array()
	for j in np:
		fold.append(1.0 if j == 0 or reach <= 0.0 else minf(1.0, INWARD * float(rmin[j]) / reach))
	# and on a coarse path (the far levels) per segment: the innermost line keeps a third of the top line's step in
	# its direction, so it never folds back
	var nrms: Array[Vector3] = []
	for j in np:
		var nn := T[j].cross(Vector3.UP) * flip
		nn.y = 0.0
		nrms.append(Vector3.RIGHT if j == 0 else nn.normalized())
	for it in 30:
		var ok := true
		for j in np - 1:
			var outer := P[j + 1] - P[j]
			var inner := (P[j + 1] - nrms[j + 1] * reach * fold[j + 1]) - (P[j] - nrms[j] * reach * fold[j])
			outer.y = 0.0
			inner.y = 0.0
			if inner.dot(outer) < outer.length_squared() / 3.0:
				ok = false
				if j > 0:
					fold[j] *= 0.9
				fold[j + 1] *= 0.9
		if ok:
			break
	# smoothed along the path (a step in the reach between two columns is a crease across the tuck)
	for it in 6:
		var f2 := fold.duplicate()
		for j in range(1, np):
			var a := fold[j - 1]
			var b := fold[mini(j + 1, np - 1)]
			f2[j] = minf(fold[j], (a + fold[j] * 2.0 + b) * 0.25)
		fold = f2
	var cols := []
	for side in 2:
		var js := range(np) if side == 0 else range(np - 2, -1, -1)
		for j: int in js:
			var nrm := T[j].cross(Vector3.UP) * flip
			nrm.y = 0.0
			nrm = nrm.normalized()
			# the rear end: the section was measured across x there, so it is placed across x (flush with the panel)
			if j == 0:
				nrm = Vector3.RIGHT
			var sc := (P[j].y - (bot[j] + lift)) / maxf(drop0, 1e-4)
			var col_ids := []
			for k in ns:
				var ox := S[k].x * fold[j] if S[k].x < 0.0 else S[k].x
				var p := P[j] + nrm * ox + Vector3.UP * S[k].y * sc
				if side == 1:
					p.x = -p.x
				col_ids.append(p)
			cols.append(col_ids)
	var nc := cols.size()
	# vertex normals from the grid (across the section by along the path), one sense for the whole grid: out of the
	# body at the top of the rear end
	var sense := 1.0
	var dk0: Vector3 = (cols[0][1] as Vector3) - (cols[0][0] as Vector3)
	var dc0: Vector3 = (cols[1][0] as Vector3) - (cols[0][0] as Vector3)
	if dk0.cross(dc0).dot(T[0].cross(Vector3.UP) * flip) < 0.0:
		sense = -1.0
	var ids := []
	for c in nc:
		var row := []
		for k in ns:
			var p: Vector3 = cols[c][k]
			var dk: Vector3 = (cols[c][mini(k + 1, ns - 1)] as Vector3) - (cols[c][maxi(k - 1, 0)] as Vector3)
			var dc: Vector3 = (cols[mini(c + 1, nc - 1)][k] as Vector3) - (cols[maxi(c - 1, 0)][k] as Vector3)
			var n := dk.cross(dc).normalized() * sense
			var o := clampf(0.62 + p.y * 0.4, 0.62, 1.0) if n.y > -0.5 else 0.5
			row.append(m.vert(p, n, Vector2(float(c) / maxf(nc - 1, 1), float(k) / maxf(ns - 1, 1)), cls, col, o, -1, 1 if c >= np else 0))
		ids.append(row)
	# cells, less the holes
	var hole_of := func(p: Vector3) -> int:
		if not borders:
			return -1
		for hi in holes.size():
			var h: Dictionary = holes[hi]
			var x0 := float(h.x[0])
			var x1 := float(h.x[1])
			var y0 := float(h.y[0])
			var y1 := float(h.y[1])
			var spans := [[x0, x1]]
			if x0 > 0.0:
				spans.append([-x1, -x0])
			for sp: Array in spans:
				if p.x > float(sp[0]) and p.x < float(sp[1]) and p.y > y0 and p.y < y1:
					return hi
		return -1
	var in_hole := {}
	for c in nc - 1:
		for k in ns - 1:
			var a: int = ids[c][k]
			var b: int = ids[c][k + 1]
			var cc: int = ids[c + 1][k + 1]
			var d: int = ids[c + 1][k]
			var mid := (m.pos[a] + m.pos[b] + m.pos[cc] + m.pos[d]) * 0.25
			var h: int = hole_of.call(mid)
			if h >= 0:
				in_hole[Vector2i(c, k)] = h
				continue
			var want := m.nrm[a] + m.nrm[b] + m.nrm[cc] + m.nrm[d]
			m.tri(a, b, cc, want)
			m.tri(a, cc, d, want)
	if borders:
		var across_of: Callable = spec.get("across", func(_p: Vector3) -> String: return "")
		var left_of: Callable = spec.get("left_of", func(s: String) -> String: return s)
		for c in nc - 1:
			var mid := (m.pos[ids[c][0]] + m.pos[ids[c + 1][0]]) * 0.5
			var nb: String = across_of.call(Vector3(absf(mid.x), mid.y, mid.z))
			if mid.x < 0.0:
				nb = left_of.call(nb)
			m.edge_kind[PMesh._key(ids[c][0], ids[c + 1][0])] = {"kind": "panel", "across": nb, "ledge": LEDGE}
			m.edge_kind[PMesh._key(ids[c][ns - 1], ids[c + 1][ns - 1])] = {"kind": "under", "across": "under"}
		var ra := str(spec.get("rear_across", ""))
		for k in ns - 1:
			m.edge_kind[PMesh._key(ids[0][k], ids[0][k + 1])] = {"kind": "panel", "across": ra, "ledge": LEDGE}
			m.edge_kind[PMesh._key(ids[nc - 1][k], ids[nc - 1][k + 1])] = {"kind": "panel", "across": left_of.call(ra), "ledge": LEDGE}
		for key: Vector2i in in_hole:
			var h: Dictionary = holes[in_hole[key]]
			var c := key.x
			var k := key.y
			# the cell's edges that border a drawn cell are the pocket's rim
			var nbr := [Vector2i(c - 1, k), Vector2i(c + 1, k), Vector2i(c, k - 1), Vector2i(c, k + 1)]
			var edges := [[ids[c][k], ids[c][k + 1]], [ids[c + 1][k], ids[c + 1][k + 1]], [ids[c][k], ids[c + 1][k]], [ids[c][k + 1], ids[c + 1][k + 1]]]
			for e in 4:
				if not in_hole.has(nbr[e]):
					m.edge_kind[PMesh._key(edges[e][0], edges[e][1])] = {"kind": "pocket", "depth": float(h.get("depth_m", 0.04)), "recess": h.get("id", "")}
	return m


## Spread n points (as parameters 0..size-1 of the polyline) by length plus turning.
static func _spread_path(path: PackedVector3Array, n: int) -> Array:
	var w := [0.0]
	for i in range(1, path.size()):
		var turn := 0.0
		if i > 1:
			turn = (path[i - 1] - path[i - 2]).normalized().angle_to((path[i] - path[i - 1]).normalized())
		w.append(float(w[i - 1]) + path[i].distance_to(path[i - 1]) + turn * TURN_M)
	return _even(w, n)


static func _spread_sec(sec: PackedVector2Array, n: int) -> Array:
	var w := [0.0]
	for i in range(1, sec.size()):
		var turn := 0.0
		if i > 1:
			turn = absf((sec[i - 1] - sec[i - 2]).angle_to(sec[i] - sec[i - 1]))
		w.append(float(w[i - 1]) + sec[i].distance_to(sec[i - 1]) + turn * TURN_M)
	return _even(w, n)


## n parameters (index space of the weights' polyline) evenly spaced in weight.
static func _even(w: Array, n: int) -> Array:
	var total: float = w[w.size() - 1]
	var out := []
	var i := 0
	for s in n:
		var t := total * float(s) / float(maxi(n - 1, 1))
		while i < w.size() - 2 and float(w[i + 1]) < t:
			i += 1
		var span := float(w[i + 1]) - float(w[i])
		out.append(float(i) + (clampf((t - float(w[i])) / span, 0.0, 1.0) if span > 0.0 else 0.0))
	return out


## The path's parameters with one at each given |x| on the path's end face portion (where it runs across the body),
## and none left closer than a third of the spacing to one of those.
static func _with_x(path: PackedVector3Array, pts: Array, xs: Array, keep := false) -> Array:
	if xs.is_empty():
		return pts
	var add := []
	for x: float in xs:
		for i in path.size() - 1:
			var a := path[i]
			var b := path[i + 1]
			if absf(b.z - a.z) > absf(b.x - a.x) * 0.2:
				continue
			if (a.x - x) * (b.x - x) <= 0.0 and absf(b.x - a.x) > 1e-6:
				add.append(float(i) + (x - a.x) / (b.x - a.x))
	return _merge(pts, add, path, keep)


static func _merge(pts: Array, add: Array, path: Variant, keep := false) -> Array:
	var gap := 1.0 / maxf(pts.size() - 1, 1) * float((path as Variant).size() - 1) * 0.33
	if keep:
		# the source's own points stay; an added one too close to one of them is left out (no sliver)
		var out2 := pts.duplicate()
		for a: float in add:
			var near := false
			for q: float in out2:
				if absf(a - q) < 0.08:
					near = true
			if not near:
				out2.append(a)
		out2.sort()
		return out2
	var out := []
	for q: float in pts:
		var stay: bool = q == float(pts[0]) or q == float(pts[pts.size() - 1])
		if not stay:
			stay = true
			for a: float in add:
				if absf(a - q) < gap:
					stay = false
		if stay:
			out.append(q)
	out.append_array(add)
	out.sort()
	return out


## The section's parameters with one at each given height on the end face (y = yl + up * sc).
static func _with_up(sec: PackedVector2Array, ss: Array, ys: Array, yl: float, sc: float, keep := false) -> Array:
	var add := []
	for y: float in ys:
		var up := (y - yl) / maxf(sc, 1e-4)
		for i in sec.size() - 1:
			var a := sec[i].y
			var b := sec[i + 1].y
			if (a - up) * (b - up) <= 0.0 and absf(b - a) > 1e-6:
				add.append(float(i) + (up - a) / (b - a))
				break
	return _merge(ss, add, sec, keep)


static func _at(path: PackedVector3Array, q: float) -> Vector3:
	var i := clampi(int(floor(q)), 0, path.size() - 2)
	return path[i].lerp(path[i + 1], q - i)


static func _tangent(path: PackedVector3Array, q: float) -> Vector3:
	var i := clampi(int(floor(q)), 0, path.size() - 2)
	var t := path[i + 1] - path[i]
	# smooth across a joint: the mean of the two segments near it
	var f := q - i
	if f < 0.5 and i > 0:
		t = t.normalized().lerp((path[i] - path[i - 1]).normalized(), 0.5 - f)
	elif f > 0.5 and i < path.size() - 2:
		t = t.normalized().lerp((path[i + 2] - path[i + 1]).normalized(), f - 0.5)
	t.y = 0.0
	return t.normalized()


static func _atf(a: PackedFloat32Array, q: float) -> float:
	var i := clampi(int(floor(q)), 0, a.size() - 2)
	return lerpf(a[i], a[i + 1], q - i)


static func _at2(a: PackedVector2Array, q: float) -> Vector2:
	var i := clampi(int(floor(q)), 0, a.size() - 2)
	return a[i].lerp(a[i + 1], q - i)
