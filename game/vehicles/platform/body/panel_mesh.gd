## One part of the panel cutter (P2-332, harness/design/VEHICLE_PLATFORM.md section 8 steps 4 and 5): its skin cells
## from the grid (panel_grid.gd), then its borders. Every border vertex grows one chain of four points (five vertices:
## the third twice, once in paint and once dark) and the chains of a boundary loop are joined in quads, so a border is
## watertight whatever kind each edge is:
##   panel   the skin edge (pulled in d from the cut by the grid) rolls over a 3 mm radius (2 rows) towards the gap,
##           then a dark flange goes down to DEPTH under the skin: its bottom is the only open edge, dark at both ends
##           (body_pack_check's flange rule). Also the underside lip and an end face's bottom. One side of each cut
##           (`ledge` in the edge's kind) also runs a dark ledge from its flange's bottom across the slot, under the
##           other side's flange, so no light shows through a gap.
##   rubber  a glass opening in the frame round it: the roll, then a dark rubber edge 15 mm wide down to the glass
##           part's rim, set in SETIN (the chain ends on the glass rim's own points).
##   lip     a wheel arch: the skin flares out by FLARE near the arch, rolls into the opening, and a dark flange goes
##           back through the skin by DEPTH, where the arch liner starts.
##   pocket  a recess in an end face: the roll, a dark wall `depth` deep; the pocket's back is filled.
## The end faces (cap): the face inside the end column's ring, with holes for the recesses (a Delaunay fill of the
## ring, the hole rims and a lattice, as loft_cap.gd). The level format comes out of arrays(). Winding: front faces
## are clockwise seen from outside (Godot), so cross(b - a, c - a) points into the part. No class_name: loaded by path.
extends RefCounted

const R_ROLL := 0.003
## How deep a panel's edge reaches under its skin (the gap's depth; an open part's edge thickness).
const DEPTH := 0.0075
const SETIN := 0.004
const LEDGE_DROP := 0.005
const FLARE := 0.018
const PAINT := 0
const DARK := 2
const COL_PAINT := Color(0.7, 0.7, 0.7)
const COL_DARK := Color(0.04, 0.04, 0.045)
const COL_RUBBER := Color(0.035, 0.035, 0.038)
const KIND_PRIORITY := {"lip": 4, "pocket": 3, "rubber": 2, "panel": 1, "under": 0}
## A cap's fill: lattice points kept this share of the spacing from any boundary (as loft_cap.gd).
const EDGE_KEEP := 0.6

var id := ""
var pos := PackedVector3Array()
var nrm := PackedVector3Array()
var uv := PackedVector2Array()
var cls := PackedInt32Array()
var col := PackedColorArray()
var occ := PackedFloat32Array()
## 1 on a border vertex (chains and the skin edge), else the skin's nearness to a border (filled later).
var edge := PackedFloat32Array()
## The grid vertex behind a skin vertex and whether it is the mirrored one (-1: not from the grid).
var gid := PackedInt32Array()
var mir := PackedByteArray()
var tris := PackedInt32Array()
## Per triangle: 1 off the smooth skin (feature strips, borders, flares): the face angle check leaves it out.
var strip := PackedByteArray()
## Skin vertex lookup: grid id * 2 + mirrored -> local id.
var by_gid := {}
## Edge kinds fixed by the builder (caps): key "a,b" (sorted local ids) -> {kind, depth}.
var edge_kind := {}
## The chains made by borders(): [{v (skin vertex), kind, pts: [local ids, 6], across, arch, side}].
var chains: Array = []
## The boundary loops the chains grew on (skin vertex ids in order).
var border_loops: Array = []


func vert(p: Vector3, n: Vector3, u: Vector2, c: int, colour: Color, o := 1.0, g := -1, m := 0) -> int:
	pos.append(p)
	nrm.append(n)
	uv.append(u)
	cls.append(c)
	col.append(colour)
	occ.append(o)
	edge.append(0.0)
	gid.append(g)
	mir.append(m)
	return pos.size() - 1


## A triangle wound front facing for the normal it should show.
func tri(a: int, b: int, c: int, want: Vector3, s := 0) -> void:
	if (pos[b] - pos[a]).cross(pos[c] - pos[a]).dot(want) > 0.0:
		tris.append_array([a, c, b])
	else:
		tris.append_array([a, b, c])
	strip.append(s)


## The boundary loops: [[local ids in order]] (directed edges with no reverse, joined end to start).
func loops() -> Array:
	var dir := {}
	for t in tris.size() / 3:
		for e in 3:
			dir[Vector2i(tris[t * 3 + e], tris[t * 3 + (e + 1) % 3])] = t
	var nxt := {}
	for k: Vector2i in dir:
		if not dir.has(Vector2i(k.y, k.x)):
			if not nxt.has(k.x):
				nxt[k.x] = []
			(nxt[k.x] as Array).append(k.y)
	var used := {}
	var out := []
	for a: int in nxt:
		for b0: int in nxt[a]:
			if used.has(Vector2i(a, b0)):
				continue
			var loop := [a]
			var cur := a
			var b := b0
			while true:
				used[Vector2i(cur, b)] = true
				if b == a:
					break
				loop.append(b)
				var cand: Array = nxt.get(b, [])
				var nb := -1
				for q: int in cand:
					if not used.has(Vector2i(b, q)):
						nb = q
						break
				if nb < 0:
					break
				cur = b
				b = nb
			if loop.size() >= 3:
				out.append(loop)
	return out


## The third vertex of the triangle that has the directed edge a -> b.
func _third(a: int, b: int) -> int:
	for t in tris.size() / 3:
		for e in 3:
			if tris[t * 3 + e] == a and tris[t * 3 + (e + 1) % 3] == b:
				return tris[t * 3 + (e + 2) % 3]
	return -1


## The borders of every boundary loop. kind_of(mesh, a, b, third) -> {kind, depth?, across?, arch?, target?}.
## target(v) on a rubber edge answers the glass rim point the rubber ends on (or null).
func borders(kind_of: Callable, target: Callable) -> void:
	var third := {}
	for t in tris.size() / 3:
		for e in 3:
			third[Vector2i(tris[t * 3 + e], tris[t * 3 + (e + 1) % 3])] = tris[t * 3 + (e + 2) % 3]
	for loop: Array in loops():
		var n := loop.size()
		var kinds := []
		var outs := []
		for i in n:
			var a: int = loop[i]
			var b: int = loop[(i + 1) % n]
			var c: int = third.get(Vector2i(a, b), -1)
			var info: Dictionary = edge_kind.get(_key(a, b), {})
			if info.is_empty():
				info = kind_of.call(self, a, b, c)
			kinds.append(info)
			var e := (pos[b] - pos[a]).normalized()
			var m := (pos[a] + pos[b]) * 0.5 - pos[c]
			outs.append((m - e * m.dot(e)).normalized())
		var made := []
		for i in n:
			var v: int = loop[i]
			var ka: Dictionary = kinds[(i - 1 + n) % n]
			var kb: Dictionary = kinds[i]
			var info := ka if int(KIND_PRIORITY[ka.kind]) > int(KIND_PRIORITY[kb.kind]) else kb
			var t1: Vector3 = outs[(i - 1 + n) % n]
			var t2: Vector3 = outs[i]
			var N := nrm[v]
			var mt := (t1 + t2) / maxf(1.0 + t1.dot(t2), 0.5)
			mt = mt - N * mt.dot(N)
			if mt.length() > 2.0:
				mt = mt.normalized() * 2.0
			made.append(_chain(v, N, mt, info, target))
		for i in n:
			var A: Array = (made[i] as Dictionary).pts
			var B: Array = (made[(i + 1) % n] as Dictionary).pts
			# quads: the roll in two rows, then from the dark copy the flange, the rubber or the wall; on the hidden
			# underside lip only the flange, straight down from the skin edge
			var under := str((kinds[i] as Dictionary).kind) == "under"
			var rows := [[0, 4]] if under else [[0, 1], [1, 2], [3, 4]]
			for r: Array in rows:
				var a0: int = A[r[0]]
				var a1: int = A[r[1]]
				var b0: int = B[r[0]]
				var b1: int = B[r[1]]
				var want := (nrm[a0] + nrm[a1] + nrm[b0] + nrm[b1]) if not under else (made[i] as Dictionary).T as Vector3
				tri(a0, b0, b1, want, 2)
				tri(a0, b1, a1, want, 2)
			# where a rolled border meets the underside's flange, the roll's end closed (two triangles in the chain's plane)
			var nxt := str((kinds[(i + 1) % n] as Dictionary).kind) == "under"
			if under != nxt:
				var C: Array = B
				var side := (pos[C[0]] - pos[A[0]]) if under else (pos[A[0]] - pos[C[0]])
				tri(C[0], C[1], C[2], side, 2)
				tri(C[0], C[3], C[4], side, 2)
		for ch: Dictionary in made:
			ch["loop"] = border_loops.size()
		# the ledges: under one side of each cut a dark strip across the slot, so no light shows through a gap
		for i in n:
			var A2: Dictionary = made[i]
			var B2: Dictionary = made[(i + 1) % n]
			if A2.has("ledge_pt") and B2.has("ledge_pt"):
				var ea: int = (A2.pts as Array)[4]
				var eb: int = (B2.pts as Array)[4]
				tri(ea, eb, int(B2.ledge_pt), A2.N, 2)
				tri(ea, int(B2.ledge_pt), int(A2.ledge_pt), A2.N, 2)
		chains.append_array(made)
		border_loops.append(loop)
		# a pocket's back
		if (made[0] as Dictionary).kind == "pocket":
			_pocket_back(made)


static func _key(a: int, b: int) -> String:
	return "%d,%d" % [mini(a, b), maxi(a, b)]


## One border chain at skin vertex v: [v, roll 45, roll 90, roll 90 dark, end] (the end: the flange's bottom, the
## glass rim, the pocket's bottom).
func _chain(v: int, N: Vector3, T: Vector3, info: Dictionary, target: Callable) -> Dictionary:
	var P := pos[v]
	var kind: String = info.kind
	var u := uv[v]
	edge[v] = 1.0
	var c := P - N * R_ROLL
	var s45 := sqrt(0.5)
	var p1 := c + N * R_ROLL * s45 + T * R_ROLL * s45
	var p2 := P + T * R_ROLL - N * R_ROLL
	var Tn := T.normalized()
	var paint := col[v]
	var i1 := vert(p1, (N + Tn).normalized(), u, cls[v], paint, occ[v])
	var i2 := vert(p2, Tn, u, cls[v], paint, occ[v] * 0.8)
	var dark := COL_RUBBER if kind == "rubber" else COL_DARK
	var i2d := vert(p2, Tn, u, DARK, dark, 0.5)
	var pe: Vector3
	var ne := Tn
	match kind:
		"rubber":
			var tg: Variant = target.call(self, v)
			pe = tg if tg is Vector3 else P + T * float(info.get("width", 0.018)) - N * SETIN
			ne = N
		"lip":
			pe = P + T * R_ROLL - N * (float((get_meta("disp", {}) as Dictionary).get(v, 0.0)) + DEPTH)
		"pocket":
			pe = P + T * R_ROLL - N * float(info.get("depth", 0.04))
		"under":
			pe = P - N * DEPTH
		_:
			pe = P + T * R_ROLL - N * DEPTH
	var ie := vert(pe, ne, u, DARK, dark, 0.4)
	for k in [i1, i2, i2d, ie]:
		edge[k] = 1.0
	var ledge := float(info.get("ledge", 0.0))
	var il := -1
	if kind == "panel" and ledge > 0.0:
		# sloped down 5 mm across its width: where two cuts cross, their ledges are never one plane
		il = vert(pe + Tn * ledge - N * LEDGE_DROP, N, u, DARK, dark, 0.35)
		edge[il] = 1.0
	var out := info.duplicate()
	out["v"] = v
	out["pts"] = [v, i1, i2, i2d, ie]
	out["N"] = N
	out["T"] = T
	if kind == "lip":
		out["flare"] = float((get_meta("disp", {}) as Dictionary).get(v, 0.0))
	if il >= 0:
		out["ledge_pt"] = il
	return out


## The back of a pocket: the ring of its chains' last points, filled flat facing out of the pocket.
func _pocket_back(made: Array) -> void:
	var ring := PackedVector2Array()
	var ids := []
	var N: Vector3 = (made[0] as Dictionary).N
	var ax := Vector3.RIGHT
	var ay := N.cross(ax).normalized()
	for ch: Dictionary in made:
		var k: int = (ch.pts as Array)[4]
		ids.append(k)
		ring.append(Vector2(pos[k].dot(ax), pos[k].dot(ay)))
	var tt := Geometry2D.triangulate_polygon(ring)
	for t in tt.size() / 3:
		tri(ids[tt[t * 3]], ids[tt[t * 3 + 1]], ids[tt[t * 3 + 2]], N, 2)


## An end face: the ring (local ids, in order round the face from the right lip over the top to the left lip), closed
## along the bottom back to the right lip; holes [{x: [lo, hi], y: [lo, hi], depth}] become pockets. z the face's
## plane, nz its normal's z (-1 the nose), h the fill spacing. bottom_kind: the closing edge's kind (the underside's
## flange; a panel edge across the part below when the cap starts above the lip, P2-334).
func cap(ring_ids: Array, z: float, nz: float, holes: Array, h: float, uvx: float, bottom_kind := {"kind": "under", "across": "under"}, bottom_xs: Array = []) -> Array:
	var errs := []
	var n0 := ring_ids.size()
	var pts := PackedVector2Array()
	var ids := []
	for k: int in ring_ids:
		pts.append(Vector2(pos[k].x, pos[k].y))
		ids.append(k)
	var N := Vector3(0.0, 0.0, nz)
	var a := pts[n0 - 1]
	var b := pts[0]
	var nb := maxi(1, ceili(a.distance_to(b) / h))
	var along := []
	if bottom_xs.is_empty():
		for q in range(1, nb):
			along.append(float(q) / nb)
	else:
		# the closing edge's points at given x (shared with the part below, so their chains pair)
		for x: float in bottom_xs:
			var f := (x - a.x) / (b.x - a.x) if absf(b.x - a.x) > 1e-6 else 0.5
			if f > 1e-4 and f < 1.0 - 1e-4:
				along.append(f)
		along.sort()
	var bottom := [ring_ids[n0 - 1]]
	for f: float in along:
		var p := a.lerp(b, f)
		pts.append(p)
		var k := vert(Vector3(p.x, p.y, z), N, Vector2(uvx, 0.0), PAINT, COL_PAINT, 0.6)
		ids.append(k)
		bottom.append(k)
	bottom.append(ring_ids[0])
	for q in bottom.size() - 1:
		edge_kind[_key(bottom[q], bottom[q + 1])] = bottom_kind
	var outer := pts.duplicate()
	var nbound := pts.size()
	# the inner ring just inside the outer one (loft_cap.gd): no sliver along a gentle curve
	for i in outer.size():
		var e := outer[(i + 1) % outer.size()] - outer[i]
		var sgn := 1.0 if _area(outer) > 0.0 else -1.0
		var q := (outer[i] + outer[(i + 1) % outer.size()]) * 0.5 + Vector2(-e.y, e.x).normalized() * sgn * clampf(e.length() * 0.35, 0.005, h * 0.3)
		if Geometry2D.is_point_in_polygon(q, outer) and _dist(q, outer) > 0.004:
			pts.append(q)
			ids.append(-1)
	# a second ring inside the face's edge, 0.35 of the spacing in: the dense edge (rows a few mm apart at the corners)
	# meets the fill through it, not in long thin triangles
	var arc := 0.0
	var next_at := 0.0
	var sgn2 := 1.0 if _area(outer) > 0.0 else -1.0
	for i in outer.size():
		var a0 := outer[i]
		var a1 := outer[(i + 1) % outer.size()]
		var e2 := a1 - a0
		var ln := e2.length()
		while next_at <= arc + ln and ln > 1e-9:
			var p := a0 + e2 * ((next_at - arc) / ln)
			var q := p + Vector2(-e2.y, e2.x).normalized() * sgn2 * h * 0.35
			if Geometry2D.is_point_in_polygon(q, outer) and _dist(q, outer) > h * 0.25 and _clear(q, pts, nbound, h * 0.3):
				pts.append(q)
				ids.append(-1)
			next_at += h * 0.4
		arc += ln
	var rims := []
	for hd: Dictionary in holes:
		var lo := Vector2(float(hd.x[0]) - R_ROLL, float(hd.y[0]) - R_ROLL)
		var hi := Vector2(float(hd.x[1]) + R_ROLL, float(hd.y[1]) + R_ROLL)
		var rim := PackedVector2Array()
		var corners := [lo, Vector2(hi.x, lo.y), hi, Vector2(lo.x, hi.y)]
		for c in 4:
			var p0: Vector2 = corners[c]
			var p1: Vector2 = corners[(c + 1) % 4]
			var m := maxi(2, ceili(p0.distance_to(p1) / (h * 0.45)))
			for q in m:
				rim.append(p0.lerp(p1, float(q) / m))
		for p in rim:
			if not Geometry2D.is_point_in_polygon(p, outer) or _dist(p, outer) < 0.015:
				errs.append("panels_recess_outside_face:%s" % hd.get("id", ""))
				break
		var rid := []
		for p in rim:
			pts.append(p)
			var k := vert(Vector3(p.x, p.y, z), N, Vector2(uvx, p.y), PAINT, COL_PAINT, 0.9)
			ids.append(k)
			rid.append(k)
		rims.append({"poly": rim, "ids": rid, "hole": hd})
	# a ring of points round each hole, half the fill spacing out: the band between a hole and the face's edge gets
	# whole triangles, not slivers from the rim to the edge
	for rm: Dictionary in rims:
		var poly: PackedVector2Array = rm.poly
		var c0 := Vector2.ZERO
		for p in poly:
			c0 += p
		c0 /= poly.size()
		var lo3 := Vector2(INF, INF)
		var hi3 := Vector2(-INF, -INF)
		for p in poly:
			lo3 = lo3.min(p)
			hi3 = hi3.max(p)
		var off := h * 0.45
		var ring2 := PackedVector2Array([lo3 - Vector2(off, off), Vector2(hi3.x + off, lo3.y - off), hi3 + Vector2(off, off), Vector2(lo3.x - off, hi3.y + off)])
		for c in 4:
			var p0: Vector2 = ring2[c]
			var p1: Vector2 = ring2[(c + 1) % 4]
			var m := maxi(2, ceili(p0.distance_to(p1) / (h * 0.5)))
			for q in m:
				var p := p0.lerp(p1, float(q) / m)
				var ok := Geometry2D.is_point_in_polygon(p, outer) and _dist(p, outer) > h * 0.3
				for r2: Dictionary in rims:
					if ok and (Geometry2D.is_point_in_polygon(p, r2.poly) or _dist(p, r2.poly) < h * 0.3):
						ok = false
				if ok and _clear(p, pts, nbound, h * 0.3):
					pts.append(p)
					ids.append(-1)
	# the lattice
	var lo2 := Vector2(INF, INF)
	var hi2 := Vector2(-INF, -INF)
	for q: Vector2 in outer:
		lo2 = lo2.min(q)
		hi2 = hi2.max(q)
	var row := 0
	var y := lo2.y + h * 0.5
	while y < hi2.y:
		var x := lo2.x + (h * 0.5 if row % 2 == 1 else 0.0) + h * 0.5
		while x < hi2.x:
			var q := Vector2(x, y)
			var ok := Geometry2D.is_point_in_polygon(q, outer) and _dist(q, outer) >= h * EDGE_KEEP
			for rm: Dictionary in rims:
				if ok and (Geometry2D.is_point_in_polygon(q, rm.poly) or _dist(q, rm.poly) < h * 0.8):
					ok = false
			if ok and _clear(q, pts, nbound, h * 0.35):
				pts.append(q)
				ids.append(-1)
			x += h
		y += h * 0.866
		row += 1
	for i in ids.size():
		if int(ids[i]) < 0:
			ids[i] = vert(Vector3(pts[i].x, pts[i].y, z), N, Vector2(uvx, pts[i].y), PAINT, COL_PAINT, 0.9)
	var tt := Geometry2D.triangulate_delaunay(pts)
	var made := {}
	for t in tt.size() / 3:
		var pa := pts[tt[t * 3]]
		var pb := pts[tt[t * 3 + 1]]
		var pc := pts[tt[t * 3 + 2]]
		var ar := absf((pb - pa).cross(pc - pa)) * 0.5
		if ar < h * h * 1e-4:
			continue
		var cen := (pa + pb + pc) / 3.0
		if not Geometry2D.is_point_in_polygon(cen, outer):
			continue
		var inside := false
		for rm: Dictionary in rims:
			if Geometry2D.is_point_in_polygon(cen, rm.poly):
				inside = true
		if inside:
			continue
		var lmax := maxf(pa.distance_squared_to(pb), maxf(pb.distance_squared_to(pc), pc.distance_squared_to(pa)))
		if tt[t * 3] < nbound and tt[t * 3 + 1] < nbound and tt[t * 3 + 2] < nbound and ar * 2.0 < lmax / 30.0:
			continue
		var A: int = ids[tt[t * 3]]
		var B: int = ids[tt[t * 3 + 1]]
		var C: int = ids[tt[t * 3 + 2]]
		tri(A, B, C, N)
		for e in [[A, B], [B, C], [C, A]]:
			made[_key(e[0], e[1])] = true
	for rm: Dictionary in rims:
		var rid: Array = rm.ids
		for q in rid.size():
			var k := _key(rid[q], rid[(q + 1) % rid.size()])
			if not made.has(k):
				errs.append("panels_cap_rim_edge_missing:%s" % (rm.hole as Dictionary).get("id", ""))
				break
			edge_kind[k] = {"kind": "pocket", "depth": float((rm.hole as Dictionary).get("depth_m", 0.04)), "recess": (rm.hole as Dictionary).get("id", "")}
	return errs


## No fill point nearer than d to another (the boundary points before `from` count too).
static func _clear(q: Vector2, pts: PackedVector2Array, _from: int, d: float) -> bool:
	var d2 := d * d
	for p in pts:
		if p.distance_squared_to(q) < d2:
			return false
	return true


static func _area(p: PackedVector2Array) -> float:
	var s := 0.0
	for i in p.size():
		s += p[i].cross(p[(i + 1) % p.size()])
	return s


static func _dist(q: Vector2, poly: PackedVector2Array) -> float:
	var best := INF
	for i in poly.size():
		best = minf(best, q.distance_to(Geometry2D.get_closest_point_to_segment(q, poly[i], poly[(i + 1) % poly.size()])))
	return best


## A glass sheet's edge: every boundary vertex down `depth` along its normal, a dark strip whose far edge is the open,
## dark one.
func glass_edge(depth: float) -> void:
	for loop: Array in loops():
		var n := loop.size()
		var down := []
		for v: int in loop:
			down.append(vert(pos[v] - nrm[v] * depth, nrm[v], uv[v], DARK, COL_DARK, 0.5))
			edge[v] = 1.0
		for i in n:
			var a: int = loop[i]
			var b: int = loop[(i + 1) % n]
			var e := (pos[b] - pos[a]).normalized()
			var out := e.cross(nrm[a])
			tri(a, b, down[(i + 1) % n], out, 2)
			tri(a, down[(i + 1) % n], down[i], out, 2)


## The edge nearness of the skin vertices: 1 on a border, falling to 0 at `reach` along the surface (distance to the
## nearest border edge, a hash of the border segments).
func nearness(reach: float) -> void:
	var cell := reach
	var grid := {}
	var segs := []
	for loop: Array in border_loops:
		for i in loop.size():
			var a: int = loop[i]
			var b: int = loop[(i + 1) % loop.size()]
			segs.append([pos[a], pos[b]])
	for si in segs.size():
		var s: Array = segs[si]
		var lo := ((s[0] as Vector3).min(s[1]) / cell).floor()
		var hi := ((s[0] as Vector3).max(s[1]) / cell).floor()
		for x in range(int(lo.x), int(hi.x) + 1):
			for y in range(int(lo.y), int(hi.y) + 1):
				for zz in range(int(lo.z), int(hi.z) + 1):
					var k := Vector3i(x, y, zz)
					if not grid.has(k):
						grid[k] = []
					(grid[k] as Array).append(si)
	for v in pos.size():
		if edge[v] >= 1.0:
			continue
		var c := Vector3i((pos[v] / cell).floor())
		var best := INF
		for dx in range(-1, 2):
			for dy in range(-1, 2):
				for dz in range(-1, 2):
					for si: int in grid.get(c + Vector3i(dx, dy, dz), []):
						var s: Array = segs[si]
						best = minf(best, pos[v].distance_to(Geometry3D.get_closest_point_to_segment(pos[v], s[0], s[1])))
		edge[v] = clampf(1.0 - best / reach, 0.0, 1.0)
