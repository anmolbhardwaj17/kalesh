## The panel cutter's lofted parts and split end faces (P2-334, harness/design/VEHICLE_PLATFORM.md section 8 steps 4
## to 6). A rect with `loft` (a bumper) is cut out of the skin like any part, but its cells are not skinned: the
## bumper builder (parts/bumper.gd) sweeps its own section along the place's top line instead, from the lines the grid
## gives here, so it meets its neighbours with the cutter's own gap. The end faces are split by part at the end
## column: each run of rows of one part (not a loft) is one cap with the recesses that fall in it; a cap that starts
## above the lip closes along a straight edge across the face, a panel edge across the part below.
## rect `loft`: {sec_w (the section's lowest w, 0.6: the bumper wraps that far under), n_path, n_sec (per level),
## holes: [{id, x, y, depth_m}] (pockets in the bumper's end face portion, player level only)}.
## No class_name: loaded by path.
extends RefCounted

const Grid := preload("res://vehicles/platform/body/panel_grid.gd")
const PMesh := preload("res://vehicles/platform/body/panel_mesh.gd")
const Bumper := preload("res://vehicles/platform/body/parts/bumper.gd")

## The window (z metres) the bottom line under a path point is the lowest skin point of.
const BOTTOM_WIN := 0.15


## Whether a part is lofted (its rect has `loft`).
static func is_loft(rects: Array, part: String) -> bool:
	for r: Dictionary in rects:
		if str(r.part) == part:
			return r.has("loft")
	return false


## The bumper of a loft rect at a level: its panel_mesh (null on an error, appended to errs).
static func bumper(g: Grid, r: Dictionary, li: int, L: Dictionary, region: Callable, rects: Array, errs: Array) -> PMesh:
	var part := str(r.part)
	var lo: Dictionary = r.loft
	var nose := float(r.z[0]) <= g.zf + 1e-4
	var w_mid := (float(r.w[0]) + float(r.w[1])) * 0.5
	var cols := []
	for i in g.zs.size():
		if region.call(clampf(g.zs[i], g.zf + 1e-4, g.zr - 1e-4), w_mid) == part:
			cols.append(i)
	if cols.size() < 2:
		errs.append("panels_loft_columns:%s" % part)
		return null
	# from the rear end (next to the cut) to the end column (always the grid's own end column, the face's plane)
	if nose:
		cols.reverse()
	var iend := 0 if nose else g.zs.size() - 1
	if int(cols[cols.size() - 1]) != iend:
		cols.append(iend)
	var K := g.K
	# a column's z for the region lookups, a hair inside the body (the end columns sit on the rects' edges)
	var zc := func(i: int) -> float: return clampf(g.zs[i], g.zf + 1e-4, g.zr - 1e-4)
	var top_k := func(i: int) -> int:
		var best := -1
		for k in K:
			if region.call(zc.call(i), g.wv[i * K + k]) == part:
				best = k
		return best
	# the top line: the skin's row on the bumper side of the top cut; where the cut's two rows lie further apart than
	# a cut's own width (the nose's corner, where the end section squeezes the rows), the neighbour's row moved
	# CUT_W down toward it, so the gap is the cut's own there too
	var cut_w := 2.0 * float(L.get("bumper_d", 0.006)) + 0.0006
	var path := PackedVector3Array()
	for i: int in cols:
		var k: int = top_k.call(i)
		if k < 0:
			errs.append("panels_loft_top:%s" % part)
			return null
		var pb: Vector3 = g.pos[i * K + k]
		var kp2 := k + 1
		while kp2 < K - 1 and (region.call(zc.call(i), g.wv[i * K + kp2]) == part or region.call(zc.call(i), g.wv[i * K + kp2]) == ""):
			kp2 += 1
		var pp: Vector3 = g.pos[i * K + kp2]
		if bool(L.borders) and pp.distance_to(pb) > cut_w * 1.3:
			pb = pp + (pb - pp).normalized() * cut_w
		path.append(pb)
	var end_pt := path[path.size() - 1]
	path.append(Vector3(0.0, end_pt.y, end_pt.z))
	# the bottom line: the lowest skin point near each path point's station
	var col_min := PackedFloat32Array()
	for i in g.zs.size():
		var m := INF
		for k in K:
			m = minf(m, g.pos[i * K + k].y)
		col_min.append(m)
	var bottom := PackedFloat32Array()
	for p: Vector3 in path:
		var m := INF
		for i in g.zs.size():
			if absf(g.zs[i] - p.z) <= BOTTOM_WIN:
				m = minf(m, col_min[i])
		bottom.append(m)
	# the section at the rear end: top row down to the row at sec_w
	var ib: int = cols[0]
	var kt: int = top_k.call(ib)
	var sec_w := float(lo.get("sec_w", 0.6))
	var top: Vector3 = g.pos[ib * K + kt]
	var sec := PackedVector2Array()
	for k in range(kt, -1, -1):
		var p: Vector3 = g.pos[ib * K + k]
		sec.append(Vector2(p.x - top.x, p.y - top.y))
		if g.wv[ib * K + k] <= sec_w:
			break
	var rr := rects
	var left_of := func(s: String) -> String:
		for q: Dictionary in rr:
			if str(q.part) == s and q.has("left"):
				return str(q.left)
		return s
	var w_top := float(r.w[1])
	var zf := g.zs[cols[cols.size() - 1]]
	var above_end: String = region.call(zf, w_top + 0.3)
	var across := func(p: Vector3) -> String:
		if absf(p.z - zf) < 1e-3:
			return above_end
		return region.call(p.z, w_top + 0.15)
	var zcut := float(r.z[1]) if nose else float(r.z[0])
	var rear_across: String = region.call(zcut + (0.05 if nose else -0.05), w_mid)
	var npath: Array = lo.get("n_path", [16, 8, 4, 3])
	var nsec: Array = lo.get("n_sec", [9, 5, 3, 2])
	# the end face's closing edge of the cap above (cap_bottom_n): its points across the face, so every chain pairs
	var front_xs := []
	var ie: int = cols[cols.size() - 1]
	var kp: int = top_k.call(ie) + 1
	while kp < K - 1 and (region.call(zc.call(ie), g.wv[ie * K + kp]) == part or region.call(zc.call(ie), g.wv[ie * K + kp]) == ""):
		kp += 1
	if kp < K - 1:
		for x: float in cap_bottom_xs(absf(g.pos[ie * K + kp].x), float(L.lattice), lo.get("holes", [])):
			if x > 1e-4:
				front_xs.append(x)
	var spec := {"id": part, "path": path, "bottom": bottom, "section": sec, "across": across, "rear_across": rear_across,
		"left_of": left_of, "holes": lo.get("holes", []), "n_path": int(npath[mini(li, npath.size() - 1)]),
		"n_sec": int(nsec[mini(li, nsec.size() - 1)]), "borders": bool(L.borders), "keep": bool(L.borders), "front_xs": front_xs}
	return Bumper.build(spec, errs)


## The points of a cap's closing edge across the face from -x to x (exclusive): an even split at the fill spacing h
## (a point on the centre line) plus the edges of the bumper's holes below, mirrored; a split point within a third of
## the spacing of a hole edge left out. Shared with the bumper below so their chains pair.
static func cap_bottom_xs(x: float, h: float, holes: Array) -> Array:
	x = absf(x)
	var n := 2 * maxi(1, ceili(x / h))
	var edges := []
	for hd: Dictionary in holes:
		for e: float in [absf(float(hd.x[0])), absf(float(hd.x[1]))]:
			if e < x - 0.005:
				edges.append_array([e, -e])
	var out := edges.duplicate()
	for q in range(1, n):
		var v := x * (2.0 * q / n - 1.0)
		var near := false
		for e: float in edges:
			if absf(e - v) < x / n * 0.66:
				near = true
		if not near:
			out.append(v)
	out.sort()
	return out


## The caps of an end face: [{part, k0, k1 (rows of the end column), below (the part under the run, "" at the lip)}],
## lofted parts left out.
static func cap_runs(g: Grid, end: String, region: Callable, rects: Array) -> Array:
	var i := 0 if end == "nose" else g.zs.size() - 1
	var runs := []
	var cur := ""
	var k0 := 0
	for k in g.K:
		var p: String = region.call(clampf(g.zs[i], g.zf + 1e-4, g.zr - 1e-4), g.wv[i * g.K + k])
		if k == 0:
			cur = p
			continue
		if p != cur:
			runs.append({"part": cur, "k0": k0, "k1": k - 1})
			cur = p
			k0 = k
	runs.append({"part": cur, "k0": k0, "k1": g.K - 1})
	var out := []
	for j in runs.size():
		var rn: Dictionary = runs[j]
		if str(rn.part) == "" or is_loft(rects, str(rn.part)):
			continue
		rn["below"] = str((runs[j - 1] as Dictionary).part) if j > 0 else ""
		out.append(rn)
	return out
