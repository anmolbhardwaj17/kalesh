## The footpath strips people walk on (P2-162; the base of game/ai/people_walk.gd, split from it for size). A path is
## a centre line (world metres), a half width and a grid over it (GRID_S metres along, GRID_L across) that says where a
## body fits (people_scan.gd asks the world once when the zone wakes), where a standing person is (mark) and how high
## the ground is. Paths join at their ends, or an end onto another path's line (link); an end that joins nothing is a
## portal. Pure: no nodes; unit tested with the walkers in game/tests/test_people.gd.
extends RefCounted

const GRID_S := 0.5
const GRID_L := 0.3
## (P2-659) Two cells next to each other whose ground differs by more than this (m) may have a step between them: the
## wake looks for its edge (people_layout.gd grid_steps). A walker stands on the ground of its side of an edge, and on
## the line between the two cells' heights where there is none (a slope), never on the nearer cell's height alone
## (the 0.5 m cell split by the Sis Ganj gate step held a walker 0.19 m over the paving).
const STEP_TOL := 0.02
## (P2-671) An edge mark: the ground between two cells is neither a slope nor one step (two risers of a stair finer than
## the cells, a lip between cells of one height). The grid alone cannot follow it, so a walker there asks ground_ray.
const ROUGH := -2.0
## (P2-671) A ground ray's answer is taken within this of the grid's height (m): farther is something else under the
## walker (a bench top, a cart's floor), not the ground the grid was made on.
const RAY_TOL := 0.4

## Each path: {id, pts: PackedVector3Array, cum: PackedFloat32Array, len, half, ns, nl, free: PackedByteArray,
## occ: PackedByteArray, ys: PackedFloat32Array, ends: [[{path, end}], [{path, end}]] (joins at s 0 and at len),
## open: [bool, bool] (a portal), weight}.
var paths: Array[Dictionary] = []
# the fields of each path a walker's tick reads, by path index, with no dictionary in the way (kept in step with
# `paths` by add_path, set_cell and mark)
var _nl := PackedInt32Array()
var _ns := PackedInt32Array()
var _len := PackedFloat32Array()
var _pts: Array[PackedVector3Array] = []
var _cum: Array[PackedFloat32Array] = []
var _free: Array[PackedByteArray] = []
var _occ: Array[PackedByteArray] = []
var _ys: Array[PackedFloat32Array] = []
# step edges, as a fraction of the way from a cell to the next one (-1: none, the ground runs straight between them):
# along (cell k to k + nl) and across (k to k + 1)
var _es: Array[PackedFloat32Array] = []
var _el: Array[PackedFloat32Array] = []
# 1 where a cell's height is the ground the world gave (a blocked cell has one too: a bollard or a parked cart stands
# on ground), 0 where the world gave none and the height is a guess (no ground, a top too high to be ground)
var _gk: Array[PackedByteArray] = []
## (P2-671) The ground under a world point near height y: (x, z, y) -> float (NAN for none). Set by the owner
## (game/ai/people.gd: a ray, street props not ground); a walker on a quad of cells with a step edge or rough ground
## stands where it says, since cells 0.5 m apart cannot hold a stair's 0.40 m treads. Unset: the grid alone.
var ground_ray := Callable()

## A path from its centre line. The grid starts all free and flat at the line's own heights; the owner fills it with
## set_cell(). `half` is the walkable half width.
func add_path(id: String, pts: PackedVector3Array, half: float, weight := 1.0) -> int:
	var line := smooth(pts)
	var cum := PackedFloat32Array([0.0])
	for i in range(1, line.size()):
		cum.append(cum[i - 1] + Vector2(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z).length())
	var length := cum[cum.size() - 1]
	var ns := maxi(2, ceili(length / GRID_S) + 1)
	var nl := 2 * maxi(0, floori((half - 0.05) / GRID_L)) + 1
	var free := PackedByteArray()
	free.resize(ns * nl)
	free.fill(1)
	var occ := PackedByteArray()
	occ.resize(ns * nl)
	var ys := PackedFloat32Array()
	ys.resize(ns * nl)
	var p := {"id": id, "pts": line, "cum": cum, "len": length, "half": half, "ns": ns, "nl": nl, "free": free, "occ": occ, "ys": ys,
		"ends": [[], []], "open": [true, true], "weight": weight}
	paths.append(p)
	for i in ns:
		var cy := line_y(line, cum, minf(i * GRID_S, length))
		for j in nl:
			ys[i * nl + j] = cy
	p.ys = ys
	_nl.append(nl)
	_ns.append(ns)
	_len.append(length)
	_pts.append(line)
	_cum.append(cum)
	_free.append(free)
	_occ.append(occ)
	_ys.append(ys)
	var none := PackedFloat32Array()
	none.resize(ns * nl)
	none.fill(-1.0)
	_es.append(none)
	_el.append(none.duplicate())
	var known := PackedByteArray()
	known.resize(ns * nl)
	known.fill(1)
	_gk.append(known)
	return paths.size() - 1


## The height of a centre line at s (its own points' heights, before the grid is filled).
static func line_y(pts: PackedVector3Array, cum: PackedFloat32Array, s: float) -> float:
	var i := _seg(cum, s)
	var seg := cum[i + 1] - cum[i]
	return lerpf(pts[i].y, pts[i + 1].y, clampf((s - cum[i]) / seg, 0.0, 1.0) if seg > 1e-6 else 0.0)


## Corners cut twice (Chaikin), ends kept, so a walker's side offset does not jump at a bend.
static func smooth(pts: PackedVector3Array) -> PackedVector3Array:
	var cur := pts
	for pass_n in 2:
		if cur.size() < 3:
			break
		var out := PackedVector3Array([cur[0]])
		for i in cur.size() - 1:
			var a := cur[i]
			var b := cur[i + 1]
			if i > 0:
				out.append(a.lerp(b, 0.25))
			if i < cur.size() - 2:
				out.append(a.lerp(b, 0.75))
		out.append(cur[cur.size() - 1])
		cur = out
	return cur


## Joins every path end to the other path ends within `tol` metres of it, and an end that meets no end to the line
## of a path it lies on (a side walk that meets a main one: {path, end -1, s}). A joined end is no portal.
func link(tol := 1.5) -> void:
	for a in paths.size():
		for ea in 2:
			var pa := end_point(a, ea)
			for b in paths.size():
				for eb in 2:
					if a == b:
						continue
					var pb := end_point(b, eb)
					if Vector2(pa.x - pb.x, pa.z - pb.z).length() <= tol:
						(paths[a].ends[ea] as Array).append({"path": b, "end": eb, "s": 0.0})
						paths[a].open[ea] = false
			if not (paths[a].ends[ea] as Array).is_empty():
				continue
			for b in paths.size():
				if a == b:
					continue
				var at := project(b, pa.x, pa.z)
				if float(at.d_end) <= 0.0 and absf(float(at.lat)) <= float(paths[b].half) + tol:
					(paths[a].ends[ea] as Array).append({"path": b, "end": -1, "s": float(at.s)})
					paths[a].open[ea] = false
					break


func end_point(path: int, end: int) -> Vector3:
	var pts: PackedVector3Array = paths[path].pts
	return pts[0] if end == 0 else pts[pts.size() - 1]


## The lateral offsets of a path's grid lines, left positive.
func lat_of(path: int, j: int) -> float:
	return (float(j) - float(int(paths[path].nl) - 1) * 0.5) * GRID_L


func cell(path: int, s: float, lat: float) -> int:
	var nl := _nl[path]
	var i := clampi(roundi(s / GRID_S), 0, _ns[path] - 1)
	var j := clampi(roundi(lat / GRID_L + float(nl - 1) * 0.5), 0, nl - 1)
	return i * nl + j


## `known`: 1 the height is the world's ground there, 0 a guess, -1 as it was (P2-659).
func set_cell(path: int, i: int, j: int, free: bool, y: float, known := -1) -> void:
	var p: Dictionary = paths[path]
	var k := i * _nl[path] + j
	if known >= 0:
		var g := _gk[path]
		g[k] = known
		_gk[path] = g
	var f := _free[path]
	f[k] = 1 if free else 0
	_free[path] = f
	p.free = f
	var ys := _ys[path]
	ys[k] = y
	_ys[path] = ys
	p.ys = ys


## (P2-659) The step edge between cell k and the next one along (`along` true: k + nl) or across (k + 1), at fraction
## `f` of the way (-1: none).
func set_edge(path: int, k: int, along: bool, f: float) -> void:
	var e := _es[path] if along else _el[path]
	e[k] = f
	if along:
		_es[path] = e
	else:
		_el[path] = e


## (P2-659) The ground under (s, lat) of a path: between the four cells round the point, a step edge kept sharp (the
## side of it the point is on), a slope followed in a straight line; a cell whose height is a guess (no ground found there)
## gives none when its neighbour has one. A blocked cell still gives its ground: a bollard on a walk step blocks the
## cell past the step, and taking the free cell's height there held a walker 0.15 m over the paving (P2-659).
func ground_y(path: int, s: float, lat: float) -> float:
	var nl := _nl[path]
	var length := _len[path]
	var ys := _ys[path]
	var fr := _gk[path]
	var es := _es[path]
	var i0 := clampi(floori(s / GRID_S), 0, _ns[path] - 2)
	var s0 := minf(float(i0) * GRID_S, length)
	var s1 := minf(float(i0 + 1) * GRID_S, length)
	var fs := clampf((s - s0) / (s1 - s0), 0.0, 1.0) if s1 - s0 > 1e-4 else 0.0
	var k := i0 * nl
	if nl == 1:
		return _pair(ys, fr, k, k + nl, fs, es[k])
	var fj := lat / GRID_L + float(nl - 1) * 0.5
	var j0 := clampi(floori(fj), 0, nl - 2)
	var fl := clampf(fj - float(j0), 0.0, 1.0)
	k += j0
	var ea := es[k]
	var eb := es[k + 1]
	if ea >= 0.0 and eb >= 0.0:
		# one edge across both lines: where it crosses the point's own line, then the side the point is on
		var kk := k if fs < lerpf(ea, eb, fl) else k + nl
		return _pair(ys, fr, kk, kk + 1, fl, -1.0)
	var ra := _pair(ys, fr, k, k + nl, fs, ea)
	var rb := _pair(ys, fr, k + 1, k + 1 + nl, fs, eb)
	var va := fr[k] == 1 or fr[k + nl] == 1
	var vb := fr[k + 1] == 1 or fr[k + 1 + nl] == 1
	if va != vb:
		return ra if va else rb
	var el := _el[path][k + (nl if fs >= 0.5 else 0)]
	if el >= 0.0:
		return ra if fl < el else rb
	return lerpf(ra, rb, fl)


static func _pair(ys: PackedFloat32Array, fr: PackedByteArray, a: int, b: int, f: float, e: float) -> float:
	if fr[a] != fr[b]:
		return ys[a] if fr[a] == 1 else ys[b]
	if e >= 0.0:
		return ys[a] if f < e else ys[b]
	return lerpf(ys[a], ys[b], f)


## (P2-671) The height a walker stands at on (s, lat) of a path, at world (x, z): the grid's (ground_y), or where
## the four cells round the point have a step edge or rough ground between them, the ground ray's at (x, z). The Sis
## Ganj gate stairs (0.40 m treads, 0.163 m risers) put two risers between some 0.5 m cells and a row of cells on a
## riser; the grid alone held walkers 0.16 to 0.19 m off the steps there.
func height_at(path: int, s: float, lat: float, x: float, z: float) -> float:
	var y := ground_y(path, s, lat)
	if not ground_ray.is_valid() or not stepped(path, s, lat):
		return y
	var g: float = ground_ray.call(x, z, y)
	return g if not is_nan(g) and absf(g - y) <= RAY_TOL else y


## (P2-671) Whether the four cells round (s, lat) have a step edge or rough ground between any two of them.
func stepped(path: int, s: float, lat: float) -> bool:
	var nl := _nl[path]
	var es := _es[path]
	var i0 := clampi(floori(s / GRID_S), 0, _ns[path] - 2)
	var k := i0 * nl
	if nl == 1:
		return es[k] != -1.0
	var j0 := clampi(floori(lat / GRID_L + float(nl - 1) * 0.5), 0, nl - 2)
	k += j0
	var el := _el[path]
	return es[k] != -1.0 or es[k + 1] != -1.0 or el[k] != -1.0 or el[k + nl] != -1.0


## (P2-671; the step finder of P2-659, pure) What lies between two cells next to each other whose ground is ya and yb,
## `span` metres apart, asked of `ground` (fraction 0..1 of the way -> the height there, NAN for none): the fraction
## where one step is, -1 for none (level ground, or a slope the grid follows in a straight line), or ROUGH. One step is
## kept only when the ground is each cell's own on its side, 8 cm from the edge and at every fifth of the way.
static func find_edge(ya: float, yb: float, span: float, ground: Callable) -> float:
	if absf(yb - ya) <= STEP_TOL:
		# one height at both cells: a lip or a dip between them shows at the middle
		var ym: float = ground.call(0.5)
		return ROUGH if not is_nan(ym) and absf(ym - (ya + yb) * 0.5) > STEP_TOL else -1.0
	var straight := true
	for t: float in [0.25, 0.5, 0.75]:
		var y: float = ground.call(t)
		if is_nan(y):
			return -1.0
		if absf(y - lerpf(ya, yb, t)) > STEP_TOL:
			straight = false
	if straight:
		return -1.0
	var lo := 0.0
	var hi := 1.0
	for n in 6:
		var t := (lo + hi) * 0.5
		var y: float = ground.call(t)
		if is_nan(y):
			return ROUGH
		if absf(y - ya) <= absf(y - yb):
			lo = t
		else:
			hi = t
	var edge := (lo + hi) * 0.5
	var m := 0.08 / maxf(span, 0.01)
	var checks: Array = [[lo - m, ya], [hi + m, yb]]
	for t: float in [0.1, 0.3, 0.5, 0.7, 0.9]:
		if absf(t - edge) > m:
			checks.append([t, ya if t < edge else yb])
	for q: Array in checks:
		var y: float = ground.call(clampf(float(q[0]), 0.0, 1.0))
		if is_nan(y) or absf(y - float(q[1])) > STEP_TOL:
			return ROUGH
	return edge


## (P2-659) The four cells round (s, lat) for a check's report: index, height, ground known, free, step edges.
func ground_cells(path: int, s: float, lat: float) -> Array:
	var nl := _nl[path]
	var i0 := clampi(floori(s / GRID_S), 0, _ns[path] - 2)
	var j0 := clampi(floori(lat / GRID_L + float(nl - 1) * 0.5), 0, maxi(0, nl - 2))
	var out := []
	for k: int in [i0 * nl + j0, i0 * nl + j0 + 1, (i0 + 1) * nl + j0, (i0 + 1) * nl + j0 + 1]:
		if k < _ys[path].size():
			out.append([k, snappedf(_ys[path][k], 0.001), _gk[path][k], _free[path][k], snappedf(_es[path][k], 0.01), snappedf(_el[path][k], 0.01)])
	return out


## Whether cell k's height is the world's ground (P2-659).
func ground_known(path: int, k: int) -> bool:
	return _gk[path][k] == 1


## The unit direction (x, z) of a path's line at s, toward its end.
func tangent(path: int, s: float) -> Vector2:
	var pts := _pts[path]
	var i := _seg(_cum[path], s)
	var d := Vector2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z)
	return d.normalized() if d.length_squared() > 1e-9 else Vector2(0, -1)


## Marks (add true) or clears a standing body of radius `r` at world (x, z) in every path it touches.
func mark(x: float, z: float, r: float, add: bool) -> void:
	for pi in paths.size():
		var p: Dictionary = paths[pi]
		var at := project(pi, x, z)
		if absf(float(at.lat)) > float(p.half) + r or float(at.d_end) > r:
			continue
		var occ: PackedByteArray = p.occ
		var nl := int(p.nl)
		var i0 := maxi(0, floori((float(at.s) - r) / GRID_S))
		var i1 := mini(int(p.ns) - 1, ceili((float(at.s) + r) / GRID_S))
		for i in range(i0, i1 + 1):
			for j in nl:
				if Vector2(float(i) * GRID_S - float(at.s), lat_of(pi, j) - float(at.lat)).length() <= r:
					var k := i * nl + j
					occ[k] = clampi(int(occ[k]) + (1 if add else -1), 0, 255)
		p.occ = occ
		_occ[pi] = occ


func is_free(path: int, s: float, lat: float) -> bool:
	var k := cell(path, s, lat)
	return _free[path][k] == 1 and _occ[path][k] == 0


## The world point of (s, lat) on a path; y is the grid's ground there.
func point(path: int, s: float, lat: float) -> Vector3:
	var pts := _pts[path]
	var cum := _cum[path]
	var i := _seg(cum, s)
	var a := pts[i]
	var b := pts[i + 1]
	var seg := cum[i + 1] - cum[i]
	var f := clampf((s - cum[i]) / seg, 0.0, 1.0) if seg > 1e-6 else 0.0
	var d := Vector2(b.x - a.x, b.z - a.z)
	d = d / seg if seg > 1e-6 else Vector2(0, -1)
	# left of the direction of travel (east +X, north -Z: left of north is west)
	var c := a.lerp(b, f)
	return Vector3(c.x + d.y * lat, _ys[path][cell(path, s, lat)], c.z - d.x * lat)


static func _seg(cum: PackedFloat32Array, s: float) -> int:
	var lo := 0
	var hi := cum.size() - 2
	while lo < hi:
		var mid := (lo + hi + 1) / 2
		if cum[mid] <= s:
			lo = mid
		else:
			hi = mid - 1
	return lo


## The compass heading of a path at s, walking toward its end (dir 1) or its start (-1).
func heading(path: int, s: float, dir: float) -> float:
	var p: Dictionary = paths[path]
	var pts: PackedVector3Array = p.pts
	var i := _seg(p.cum, s)
	var d := Vector2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z) * dir
	return atan2(d.x, -d.y)


## (x, z) in a path's frame: {s, lat, d_end (how far past an end, 0 inside)}.
func project(path: int, x: float, z: float) -> Dictionary:
	var p: Dictionary = paths[path]
	var pts: PackedVector3Array = p.pts
	var cum: PackedFloat32Array = p.cum
	var at := Vector2(x, z)
	var best := INF
	var out := {"s": 0.0, "lat": 0.0, "d_end": 0.0}
	for i in pts.size() - 1:
		var a := Vector2(pts[i].x, pts[i].z)
		var ab := Vector2(pts[i + 1].x, pts[i + 1].z) - a
		var l2 := ab.length_squared()
		if l2 < 1e-9:
			continue
		var t := (at - a).dot(ab) / l2
		var f := clampf(t, 0.0, 1.0)
		var q := a + ab * f
		var d := at.distance_to(q)
		if d < best:
			best = d
			var n := ab.normalized()
			var side := (at - q).dot(Vector2(n.y, -n.x))
			var past := 0.0
			if i == 0 and t < 0.0:
				past = -t * sqrt(l2)
			elif i == pts.size() - 2 and t > 1.0:
				past = (t - 1.0) * sqrt(l2)
			out = {"s": cum[i] + sqrt(l2) * f, "lat": side, "d_end": past}
	return out
