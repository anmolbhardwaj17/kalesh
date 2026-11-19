## The mesh finish step (P2-076 round 3, harness/design/WORLD_LOGIC.md "Coplanar layers"): every kit module
## (module_mesh.gd), landmark and infra part (landmarks/kit_mesh.gd) and plot piece (systems/plot_dress.gd) goes
## through `finish` before it becomes a surface, so no two of its faces z-fight by construction:
##   1. faces with no area are dropped;
##   2. two faces that face the same way, lie within NEAR_M of one plane and overlap are resolved: the one in front
##      wins (within AUDIT_M, one plane: the smaller face, the layer laid on the other; a tie, the later one), and the
##      part of the other under it is cut away (it can never be seen); when the winner draws in fewer LOD levels than
##      the face under it (a FINE detail on a FACE wall), cutting would leave a hole at the far level, so the winner is
##      lifted off the face instead by one step of the shared layer table (layers.gd STEP);
##   3. vertices equal in every channel are welded (one vertex, one index), so repeats and cut pieces share edges.
## `overlaps` is the coplanar overlap audit of the same faces (1 mm, 1 degree, 1 cm2, as tools/shimmer/coplanar.mjs),
## used by game/tests/test_mesh_finish.gd over every kit module, landmark recipe and plot piece: a new overlap fails
## at build time, not in the flicker scan. Pure arrays, no nodes or resources: safe on a worker thread.
## A mesh an instance scales unevenly (a facade bay: x as little as 0.43) is judged at its smallest scale (`scale_min`).
extends RefCounted

const LAYER := preload("res://world/kits/layers.gd")
const WELD := preload("res://world/kits/mesh_weld.gd")
const GEOM := preload("res://world/kits/mesh_geom.gd")

## The audit's numbers (tools/shimmer/coplanar.mjs): one plane within 1 mm and 1 degree, an overlap of 1 cm2 or more
## that is wider than 0.5 mm (a narrower strip is two faces meeting at an edge).
const AUDIT_M := 0.001
const COS_1 := 0.99984770
const MIN_AREA := 1e-4
const MIN_WIDTH := 5e-4
## The finish resolves faces nearer than this along their normal: the flicker scan flags two surfaces within 2 mm
## (each pushed 1 mm along the view ray), so the finish clears 3 mm, under one layer step (4 mm).
const NEAR_M := 0.003
## Normal key cells per unit component (about 11 degrees) and plane offset cells (m); a face near a cell edge is also
## put in the next cell, so two faces within the tolerance always share a key.
const NK := 5.0
const D_CELL := 0.1
const EDGE_N := 0.09
## The per-vertex channels interpolated on a cut (others are left as they are).
const CHANNELS := [Mesh.ARRAY_VERTEX, Mesh.ARRAY_NORMAL, Mesh.ARRAY_TANGENT, Mesh.ARRAY_COLOR, Mesh.ARRAY_TEX_UV,
	Mesh.ARRAY_TEX_UV2, Mesh.ARRAY_CUSTOM0, Mesh.ARRAY_CUSTOM1, Mesh.ARRAY_CUSTOM2, Mesh.ARRAY_CUSTOM3]


## The finished arrays of one surface. `a`: surface arrays (ARRAY_MAX long, indexed or not); `tags`: one int per
## triangle carried through (module_mesh.gd: the LOD level, 0 drawn at every level; a face only cuts a face of an
## equal or higher tag; `lod` false: the tags are only carried, any face cuts any). Options: scale_min (Vector3,
## default ONE), weld (default true), near (default NEAR_M), lod (default true).
## Answers {arrays, tags, cut (faces cut), dropped (faces gone whole or with no area), lifted, welded (vertices saved)}.
static func finish(a: Array, tags := PackedInt32Array(), opts := {}) -> Dictionary:
	var out := {"arrays": a, "tags": tags, "cut": 0, "dropped": 0, "lifted": 0, "welded": 0}
	if a.is_empty() or not (a[Mesh.ARRAY_VERTEX] is PackedVector3Array):
		return out
	var smin: Vector3 = opts.get("scale_min", Vector3.ONE)
	var pos: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = _indices(a)
	var nt := idx.size() / 3
	if tags.size() != nt:
		tags = PackedInt32Array()
		tags.resize(nt)
	var f := _faces(pos, idx, smin)
	var pairs := _pairs(f, float(opts.get("near", NEAR_M)), false)
	# winners per loser (cut) and lifts per face
	var cuts := {}
	var lift := PackedFloat32Array()
	lift.resize(nt)
	var area: PackedFloat64Array = f.area
	var lod := bool(opts.get("lod", true))
	for p: PackedFloat64Array in pairs:
		var ta := int(p[0])
		var tb := int(p[1])
		var g := p[2]
		var win := tb
		var lose := ta
		if absf(g) > AUDIT_M:
			if g < 0.0:
				win = ta
				lose = tb
		elif area[ta] < area[tb] * 0.99 or (area[ta] <= area[tb] * 1.01 and ta > tb):
			win = ta
			lose = tb
		if not lod or tags[win] <= tags[lose]:
			if not cuts.has(lose):
				cuts[lose] = []
			(cuts[lose] as Array).append(win)
		else:
			var sep := absf(g) if (win == tb) == (g > 0.0) else -absf(g)
			lift[win] = maxf(lift[win], _step_along(f.on[win], smin) - maxf(sep, 0.0))
	if float(opts.get("repeat_x", 0.0)) > 0.0:
		_repeat_cuts(f, pos, idx, tags, smin, float(opts.repeat_x), cuts)
	var weld := bool(opts.get("weld", true))
	if not weld and cuts.is_empty() and lift.count(0.0) == nt and area.count(0.0) == 0:
		# nothing to resolve: the arrays as they came
		out.tags = tags
		return out
	var res := _rebuild(a, idx, tags, f, cuts, lift, smin, weld)
	out.cut = res.cut
	out.dropped = res.dropped
	out.lifted = res.lifted
	if weld:
		var w := WELD.weld(res.arrays, CHANNELS)
		out.welded = int(w.saved)
		res.arrays = w.arrays
	out.arrays = res.arrays
	out.tags = res.tags
	return out


## The coplanar overlap audit of one surface's faces: [[face a, face b, offset of b from a's plane]] for every two
## faces that face the same way, lie within AUDIT_M of one plane (at the smallest scale `scale_min`) and overlap by
## more than MIN_AREA, wider than MIN_WIDTH.
static func overlaps(a: Array, scale_min := Vector3.ONE) -> Array:
	if a.is_empty() or not (a[Mesh.ARRAY_VERTEX] is PackedVector3Array):
		return []
	var f := _faces(a[Mesh.ARRAY_VERTEX], _indices(a), scale_min)
	return _pairs(f, AUDIT_M, true)


## The overlaps of every surface of a mesh, each surface on its own: {surface index: pairs}, only surfaces with any.
static func mesh_overlaps(mesh: Mesh, scale_min := Vector3.ONE) -> Dictionary:
	var out := {}
	if mesh == null:
		return out
	for s in mesh.get_surface_count():
		var p := overlaps(mesh.surface_get_arrays(s), scale_min)
		if not p.is_empty():
			out[s] = p
	return out


static func _indices(a: Array) -> PackedInt32Array:
	if a[Mesh.ARRAY_INDEX] is PackedInt32Array and not (a[Mesh.ARRAY_INDEX] as PackedInt32Array).is_empty():
		return a[Mesh.ARRAY_INDEX]
	var idx := PackedInt32Array()
	var n := (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	idx.resize(n - n % 3)
	for i in idx.size():
		idx[i] = i
	return idx


## Plane data per face in the judged space (q = p * scale_min): front normal (Godot's front: clockwise as written),
## plane offset, area, box; `on` the front normal in the mesh's own space.
static func _faces(pos: PackedVector3Array, idx: PackedInt32Array, smin: Vector3) -> Dictionary:
	var nt := idx.size() / 3
	var q := PackedVector3Array()
	q.resize(pos.size())
	for i in pos.size():
		q[i] = pos[i] * smin
	var nrm := PackedVector3Array()
	var on := PackedVector3Array()
	var d := PackedFloat64Array()
	var area := PackedFloat64Array()
	var lo := PackedVector3Array()
	var hi := PackedVector3Array()
	nrm.resize(nt)
	on.resize(nt)
	d.resize(nt)
	area.resize(nt)
	lo.resize(nt)
	hi.resize(nt)
	for t in nt:
		var a := q[idx[t * 3]]
		var b := q[idx[t * 3 + 1]]
		var c := q[idx[t * 3 + 2]]
		var g := (c - a).cross(b - a)
		var l := g.length()
		if l < 2e-6:
			area[t] = 0.0
			continue
		var n := g / l
		nrm[t] = n
		d[t] = n.dot(a)
		area[t] = l * 0.5
		lo[t] = a.min(b).min(c)
		hi[t] = a.max(b).max(c)
		var o := (pos[idx[t * 3 + 2]] - pos[idx[t * 3]]).cross(pos[idx[t * 3 + 1]] - pos[idx[t * 3]])
		on[t] = o.normalized() if o.length_squared() > 0.0 else n
	return {"q": q, "idx": idx, "n": nrm, "on": on, "d": d, "area": area, "lo": lo, "hi": hi}


## Pairs of faces that face the same way within 1 degree, lie within `dist` of each other's plane and overlap (more
## than MIN_AREA, wider than MIN_WIDTH): [PackedFloat64Array([a, b, offset of b from a's plane along a's normal])].
static func _pairs(f: Dictionary, dist: float, audit: bool) -> Array:
	var nrm: PackedVector3Array = f.n
	var d: PackedFloat64Array = f.d
	var area: PackedFloat64Array = f.area
	var lo: PackedVector3Array = f.lo
	var hi: PackedVector3Array = f.hi
	var idx: PackedInt32Array = f.idx
	# one 64 bit code per face and key cell (normal cell, plane offset cell, face index), sorted natively: a run of one
	# key is a bucket of faces that may lie in one plane
	var codes := PackedInt64Array()
	var lim := 0.5 - EDGE_N
	for t in area.size():
		if area[t] <= 0.0:
			continue
		var n := nrm[t]
		var key := Vector4i(roundi(n.x * NK), roundi(n.y * NK), roundi(n.z * NK), floori(d[t] / D_CELL))
		var dn := d[t] / D_CELL - key.w
		if absf(n.x * NK - key.x) < lim and absf(n.y * NK - key.y) < lim and absf(n.z * NK - key.z) < lim and dn * D_CELL >= dist and (1.0 - dn) * D_CELL >= dist:
			codes.append((((((key.x + 16) * 32 + (key.y + 16)) * 32 + (key.z + 16)) * 4194304 + (key.w + 2097152)) * 4194304) + t)
			continue
		# near a cell edge: in every cell it could share with a face within the tolerance
		var ks: Array[Vector4i] = [key]
		for k in 3:
			var fr: float = n[k] * NK - key[k]
			var more: Array[Vector4i] = []
			for kk: Vector4i in ks:
				more.append(kk)
				if fr > lim:
					kk[k] = key[k] + 1
					more.append(kk)
				elif fr < -lim:
					kk[k] = key[k] - 1
					more.append(kk)
			ks = more
		for kk: Vector4i in ks:
			for c: int in ([key.w - 1, key.w] if dn * D_CELL < dist else ([key.w, key.w + 1] if (1.0 - dn) * D_CELL < dist else [key.w])):
				kk.w = c
				codes.append(_code(kk, t))
	codes.sort()
	var out := []
	var seen := {}
	var start := 0
	while start < codes.size():
		var end := start + 1
		var head := codes[start] >> 22
		while end < codes.size() and (codes[end] >> 22) == head:
			end += 1
		if end - start < 2:
			start = end
			continue
		var l := PackedInt32Array()
		for k in range(start, end):
			l.append(int(codes[k] & 4194303))
		start = end
		if l.size() == 2:
			var pa := l[0]
			var pb := l[1]
			if pa != pb and absf(d[pb] - d[pa]) <= dist * 2.0 + 0.002 and nrm[pa].dot(nrm[pb]) >= COS_1 and not GEOM.shares_edge(idx, pa, pb):
				var pk2 := mini(pa, pb) * 4194304 + maxi(pa, pb)
				if not seen.has(pk2):
					seen[pk2] = true
					var g2 := _test(f, pa, pb, dist, audit)
					if not is_nan(g2):
						out.append(PackedFloat64Array([pa, pb, g2]))
			continue
		# sweep along the in-plane axis the bucket's normal leans on least
		var n0 := nrm[l[0]].abs()
		var ax := 0 if n0.x <= n0.y and n0.x <= n0.z else (1 if n0.y <= n0.z else 2)
		if l.size() > 16:
			# of the plane's two axes, the one where faces overlap least: their summed extent over the bucket's range
			var ax2 := (ax + 1) % 3 if n0[(ax + 1) % 3] <= n0[(ax + 2) % 3] else (ax + 2) % 3
			var r1 := Vector3(INF, -INF, 0.0)
			var r2 := Vector3(INF, -INF, 0.0)
			for ti in l:
				r1 = Vector3(minf(r1.x, lo[ti][ax]), maxf(r1.y, hi[ti][ax]), r1.z + hi[ti][ax] - lo[ti][ax])
				r2 = Vector3(minf(r2.x, lo[ti][ax2]), maxf(r2.y, hi[ti][ax2]), r2.z + hi[ti][ax2] - lo[ti][ax2])
			if r2.z / maxf(r2.y - r2.x, 1e-6) < r1.z / maxf(r1.y - r1.x, 1e-6):
				ax = ax2
		var keyed: Array[Vector2] = []
		for ti in l:
			keyed.append(Vector2(lo[ti][ax], ti))
		keyed.sort()
		for i in keyed.size():
			var ta := int(keyed[i].y)
			var end_a: float = hi[ta][ax] + dist
			var la := lo[ta]
			var ha := hi[ta]
			for j in range(i + 1, keyed.size()):
				if keyed[j].x > end_a:
					break
				var tb := int(keyed[j].y)
				if absf(d[tb] - d[ta]) > dist * 2.0 + 0.002:
					continue
				var lb := lo[tb]
				var hb := hi[tb]
				if lb.x > ha.x + dist or la.x > hb.x + dist or lb.y > ha.y + dist or la.y > hb.y + dist or lb.z > ha.z + dist or la.z > hb.z + dist:
					continue
				if nrm[ta].dot(nrm[tb]) < COS_1 or GEOM.shares_edge(idx, ta, tb):
					continue
				var pk := mini(ta, tb) * 4194304 + maxi(ta, tb)
				if seen.has(pk):
					continue
				seen[pk] = true
				var g := _test(f, ta, tb, dist, audit)
				if not is_nan(g):
					out.append(PackedFloat64Array([ta, tb, g]))
	return out


static func _code(k: Vector4i, t: int) -> int:
	return (((((k.x + 16) * 32 + (k.y + 16)) * 32 + (k.z + 16)) * 4194304 + (k.w + 2097152)) * 4194304) + t


## The offset of face b from face a's plane when the two lie within `dist` of each other's plane and overlap; NAN
## when they do not.
static func _test(f: Dictionary, ta: int, tb: int, dist: float, audit := true) -> float:
	var q: PackedVector3Array = f.q
	var idx: PackedInt32Array = f.idx
	var na: Vector3 = f.n[ta]
	var nb: Vector3 = f.n[tb]
	var a := [q[idx[ta * 3]], q[idx[ta * 3 + 1]], q[idx[ta * 3 + 2]]]
	var b := [q[idx[tb * 3]], q[idx[tb * 3 + 1]], q[idx[tb * 3 + 2]]]
	var g := 0.0
	for p: Vector3 in b:
		var h := na.dot(p - a[0])
		if absf(h) > dist:
			return NAN
		g += h
	for p: Vector3 in a:
		if absf(nb.dot(p - b[0])) > dist:
			return NAN
	var basis := GEOM.basis(na)
	var pa := GEOM.flat(a, a[0], basis)
	var pb := GEOM.flat(b, a[0], basis)
	# (the finish resolves down to half the audit's least overlap, so nothing the audit could flag is left by float
	# noise at its edge)
	var tol := 1.0 if audit else 0.5
	if GEOM.apart(pa, pb, tol) or GEOM.apart(pb, pa, tol):
		return NAN
	# the overlap of two triangles is convex: one clipped by each edge of the other (counter-clockwise), both ways, the
	# larger kept (a long sliver clipped by a near-parallel edge loses its area to float error one way round)
	var ar := 0.0
	var per := 0.0
	for k in 2:
		var c := GEOM.ccw(pb if k == 0 else pa)
		var w := GEOM.ccw(pa if k == 0 else pb)
		for i in 3:
			c = GEOM.half(c, w[i], w[(i + 1) % 3])
			if c.size() < 3:
				break
		if c.size() < 3:
			continue
		var cand := GEOM.area(c)
		if cand > ar:
			ar = cand
			per = 0.0
			for j in c.size():
				per += c[j].distance_to(c[(j + 1) % c.size()])
	if ar < MIN_AREA * tol or per <= 0.0 or 2.0 * ar / per < MIN_WIDTH * tol:
		return NAN
	return g / 3.0


## True when an edge of triangle `p` has all of `r` on its outside (or within MIN_WIDTH of it): the two only touch.
## A mesh placed in a row of bays `w` wide (a facade module, centre on x 0): where one of its faces reaches past its
## bay and lies in one plane with a face of its copy in the next bay, the part past the bay is cut away (the copy draws
## it there; each point of the row is drawn by the bay it lies in). Adds 3D polygons (judged space) to `cuts`.
static func _repeat_cuts(f: Dictionary, pos: PackedVector3Array, idx: PackedInt32Array, tags: PackedInt32Array, smin: Vector3, w: float, cuts: Dictionary) -> void:
	var nt := idx.size() / 3
	var nv := pos.size()
	# (most modules stay inside their bay: nothing to do)
	var reach := 0.0
	for p in pos:
		reach = maxf(reach, absf(p.x) - w * 0.5)
	if reach <= 1e-4:
		return
	var p2 := pos.duplicate()
	var i2 := idx.duplicate()
	for k in 2:
		var shift := Vector3(w if k == 0 else -w, 0.0, 0.0)
		for p in pos:
			p2.append(p + shift)
		for i in idx:
			i2.append(i + (k + 1) * nv)
	var f2 := _faces(p2, i2, smin)
	var q2: PackedVector3Array = f2.q
	var edge := w * 0.5 * smin.x
	for pr: PackedFloat64Array in _pairs(f2, NEAR_M, false):
		var a := int(pr[0])
		var b := int(pr[1])
		if (a < nt) == (b < nt):
			continue
		var mine := a if a < nt else b
		var other := b if a < nt else a
		if (f.area as PackedFloat64Array)[mine] <= 0.0 or tags[other % nt] > tags[mine]:
			continue
		# the copy's face, only its part inside its own bay
		var sg := 1.0 if other < 2 * nt else -1.0
		var poly := PackedVector3Array([q2[i2[other * 3]], q2[i2[other * 3 + 1]], q2[i2[other * 3 + 2]]])
		var kept := PackedVector3Array()
		for k in poly.size():
			var c := poly[k]
			var n := poly[(k + 1) % poly.size()]
			var sc := sg * c.x - edge
			var sn := sg * n.x - edge
			if sc >= 0.0:
				kept.append(c)
			if (sc >= 0.0) != (sn >= 0.0):
				kept.append(c.lerp(n, sc / (sc - sn)))
		if kept.size() < 3:
			continue
		if not cuts.has(mine):
			cuts[mine] = []
		(cuts[mine] as Array).append(kept)


## How far a face of normal `n` (mesh space) moves to stand one layer step off in the world at every scale down to
## scale_min.
static func _step_along(n: Vector3, smin: Vector3) -> float:
	return LAYER.STEP * Vector3(n.x / smin.x, n.y / smin.y, n.z / smin.z).length()


## The new arrays: faces kept as they are, cut faces as convex pieces of what is left of them (each corner's channels
## interpolated across the face), lifted faces moved along their normal (with the faces sharing their corners in
## their plane, so a quad stays flat).
static func _rebuild(a: Array, idx: PackedInt32Array, tags: PackedInt32Array, f: Dictionary, cuts: Dictionary, lift: PackedFloat32Array, smin: Vector3, compact := true) -> Dictionary:
	var nt := idx.size() / 3
	var area: PackedFloat64Array = f.area
	var on: PackedVector3Array = f.on
	var nv := (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	var res := {"cut": 0, "dropped": 0, "lifted": 0}
	# per-vertex lift, spread over the faces sharing a corner in one plane
	var vl := PackedFloat32Array()
	vl.resize(nv)
	var vn := PackedVector3Array()
	vn.resize(nv)
	var any_lift := false
	for t in nt:
		if lift[t] > 0.0:
			any_lift = true
			res.lifted += 1
			for k in 3:
				var vi := idx[t * 3 + k]
				if lift[t] > vl[vi]:
					vl[vi] = lift[t]
					vn[vi] = on[t]
	if any_lift:
		for _pass in 3:
			for t in nt:
				var top := idx[t * 3]
				for k in 3:
					if vl[idx[t * 3 + k]] > vl[top]:
						top = idx[t * 3 + k]
				var m := vl[top]
				if m <= 0.0 or on[t].dot(vn[top]) < COS_1:
					continue
				for k in 3:
					var vi := idx[t * 3 + k]
					if vl[vi] < m:
						vl[vi] = m
						vn[vi] = vn[top]
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	for ch: int in CHANNELS:
		out[ch] = a[ch].duplicate() if a[ch] != null else null
	for ch in Mesh.ARRAY_MAX:
		if not ch in CHANNELS and ch != Mesh.ARRAY_INDEX:
			out[ch] = a[ch]
	if any_lift:
		var v: PackedVector3Array = out[Mesh.ARRAY_VERTEX]
		for vi in nv:
			if vl[vi] > 0.0:
				v[vi] += vn[vi] * vl[vi]
		out[Mesh.ARRAY_VERTEX] = v
	# kept faces stay where they are; a face cut or with no area becomes one index three times (drawn as nothing,
	# left out when `compact`), its pieces go on the end
	var nidx := idx.duplicate()
	var ntags := tags.duplicate()
	var q: PackedVector3Array = f.q
	var lifted: PackedVector3Array = out[Mesh.ARRAY_VERTEX]
	# the new corners of cut faces, per channel (plain arrays: appended in place, packed once at the end)
	var extra := {}
	for ch: int in CHANNELS:
		if a[ch] != null:
			extra[ch] = []
	var next_v := nv
	for t in nt:
		if area[t] <= 0.0:
			res.dropped += 1
			nidx[t * 3 + 1] = nidx[t * 3]
			nidx[t * 3 + 2] = nidx[t * 3]
			continue
		if not cuts.has(t):
			continue
		nidx[t * 3 + 1] = nidx[t * 3]
		nidx[t * 3 + 2] = nidx[t * 3]
		# what is left of the face: its triangle minus each winner, as convex pieces in the face's plane
		var n: Vector3 = f.n[t]
		var basis := GEOM.basis(n)
		var o := q[idx[t * 3]]
		var flat0 := GEOM.flat([q[idx[t * 3]], q[idx[t * 3 + 1]], q[idx[t * 3 + 2]]], o, basis)
		var pieces: Array[PackedVector2Array] = [GEOM.ccw(flat0.duplicate())]
		for w: Variant in cuts[t]:
			var wpts: Array = Array(w as PackedVector3Array) if w is PackedVector3Array else [q[idx[int(w) * 3]], q[idx[int(w) * 3 + 1]], q[idx[int(w) * 3 + 2]]]
			var wp := GEOM.ccw(GEOM.flat(wpts, o, basis))
			var next: Array[PackedVector2Array] = []
			for p in pieces:
				next.append_array(GEOM.minus(p, wp))
			pieces = next
		res.cut += 1
		var kept := 0
		for p in pieces:
			for k in range(1, p.size() - 1):
				var pa := _corner(extra, a, lifted, idx, t, flat0, p[0])
				var pb := _corner(extra, a, lifted, idx, t, flat0, p[k])
				var pc := _corner(extra, a, lifted, idx, t, flat0, p[k + 1])
				var g := (pc - pa).cross(pb - pa)
				var ia := next_v
				next_v += 3
				if g.length_squared() < 1e-14:
					nidx.append_array([ia, ia, ia])
				elif g.dot(on[t]) < 0.0:
					nidx.append_array([ia, ia + 2, ia + 1])
				else:
					nidx.append_array([ia, ia + 1, ia + 2])
				ntags.append(tags[t])
				kept += 1
		if kept == 0:
			res.dropped += 1
	for ch: int in extra:
		var e: Array = extra[ch]
		if e.is_empty():
			continue
		var dst: Variant = out[ch]
		if dst is PackedVector3Array:
			var d3: PackedVector3Array = dst
			d3.append_array(PackedVector3Array(e))
			out[ch] = d3
		elif dst is PackedVector2Array:
			var d2: PackedVector2Array = dst
			d2.append_array(PackedVector2Array(e))
			out[ch] = d2
		elif dst is PackedColorArray:
			var dc: PackedColorArray = dst
			dc.append_array(PackedColorArray(e))
			out[ch] = dc
		elif dst is PackedFloat32Array:
			var df: PackedFloat32Array = dst
			df.append_array(PackedFloat32Array(e))
			out[ch] = df
	if not compact:
		out[Mesh.ARRAY_INDEX] = nidx
		res["arrays"] = out
		res["tags"] = ntags
		return res
	# drop the faces drawn as nothing (written as one index three times)
	var clean := PackedInt32Array()
	var ctags := PackedInt32Array()
	for k in ntags.size():
		var i0 := nidx[k * 3]
		if i0 == nidx[k * 3 + 1] and i0 == nidx[k * 3 + 2]:
			continue
		clean.append_array([i0, nidx[k * 3 + 1], nidx[k * 3 + 2]])
		ctags.append(ntags[k])
	out[Mesh.ARRAY_INDEX] = clean
	res["arrays"] = out
	res["tags"] = ctags
	return res


## A new corner at the point `x` of face t (in its plane's 2D frame, `flat` its corners there): every channel
## interpolated from the face's three corners onto the end of `extra`; answers its position (lifted, if it was).
static func _corner(extra: Dictionary, a: Array, lifted: PackedVector3Array, idx: PackedInt32Array, t: int, flat: PackedVector2Array, x: Vector2) -> Vector3:
	var p0 := flat[0]
	var e1 := flat[1] - p0
	var e2 := flat[2] - p0
	var den := e1.cross(e2)
	var w1 := (x - p0).cross(e2) / den
	var w2 := e1.cross(x - p0) / den
	var w0 := 1.0 - w1 - w2
	var i0 := idx[t * 3]
	var i1 := idx[t * 3 + 1]
	var i2 := idx[t * 3 + 2]
	var pos := lifted[i0] * w0 + lifted[i1] * w1 + lifted[i2] * w2
	var nv := lifted.size()
	for ch: int in extra:
		var e: Array = extra[ch]
		var src: Variant = a[ch]
		if ch == Mesh.ARRAY_VERTEX:
			e.append(pos)
		elif src is PackedVector3Array:
			var s: PackedVector3Array = src
			var r := s[i0] * w0 + s[i1] * w1 + s[i2] * w2
			e.append(r.normalized() if ch == Mesh.ARRAY_NORMAL and r.length_squared() > 0.0 else r)
		elif src is PackedVector2Array:
			var s: PackedVector2Array = src
			e.append(s[i0] * w0 + s[i1] * w1 + s[i2] * w2)
		elif src is PackedColorArray:
			var s: PackedColorArray = src
			e.append(s[i0] * w0 + s[i1] * w1 + s[i2] * w2)
		elif src is PackedFloat32Array:
			var s: PackedFloat32Array = src
			var st := s.size() / maxi(1, nv)
			for k in st:
				e.append(s[i0 * st + k] * w0 + s[i1 * st + k] * w1 + s[i2 * st + k] * w2)
	return pos
