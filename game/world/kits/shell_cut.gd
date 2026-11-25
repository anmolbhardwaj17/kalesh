## (P2-350) Cuts the openings of the folded shop rooms (folded_rooms.gd) out of a tile's building shell, so the shop is a
## real recess: the shell is one closed mesh per tile and its wall would hide the room box behind it. A hole is a
## rectangle on the wall plane: {o (a point on the plane, tile metres), ex (unit, along the wall to the right seen from
## outside), ey (unit, up), n (unit, out of the wall), x0, x1, y0, y1 (metres along ex and ey from o)}. A shell
## triangle in that plane (every corner within PLANE_M of it, facing out with the hole) that overlaps the rectangle is
## clipped round it (Sutherland-Hodgman against the rectangle's four sides, each piece fanned back into triangles, every
## attribute interpolated); the shell's other triangles stay as they were. Pure array work for a worker thread.
extends RefCounted

## a shell corner this close to the hole's plane is on it (the module frame puts the shell wall at z 0; P2-355: two
## Chowk bays of the city stand 7 and 9 cm off their wall)
const PLANE_M := 0.1
## the shell face must look out with the hole (cosine)
const FACING := 0.9
## the grid that finds the holes near a triangle (metres)
const CELL_M := 8.0
const EPS := 1e-4


## The shell arrays (one surface, indexed) with the holes cut: {arrays, cut (triangles replaced), added (triangles made),
## areas (the area cut out of each hole, m2, in `holes` order; a hole whose wall the shell does not reach stays near 0)}.
static func cut(arrays: Array, holes: Array) -> Dictionary:
	var areas := []
	areas.resize(holes.size())
	areas.fill(0.0)
	var out := {"arrays": arrays, "cut": 0, "added": 0, "areas": areas}
	var pos: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = arrays[Mesh.ARRAY_INDEX] if arrays[Mesh.ARRAY_INDEX] != null else PackedInt32Array()
	if holes.is_empty() or idx.is_empty():
		return out
	var grid := _grid(holes)
	# the triangles each hole may cut: triangle -> [hole indices]
	var hits := {}
	for ti in idx.size() / 3:
		var a := pos[idx[ti * 3]]
		var b := pos[idx[ti * 3 + 1]]
		var c := pos[idx[ti * 3 + 2]]
		var cx0 := floori(minf(a.x, minf(b.x, c.x)) / CELL_M)
		var cx1 := floori(maxf(a.x, maxf(b.x, c.x)) / CELL_M)
		var cz0 := floori(minf(a.z, minf(b.z, c.z)) / CELL_M)
		var cz1 := floori(maxf(a.z, maxf(b.z, c.z)) / CELL_M)
		if (cx1 - cx0 + 1) * (cz1 - cz0 + 1) > 4096:
			continue
		var seen := {}
		for gx in range(cx0, cx1 + 1):
			for gz in range(cz0, cz1 + 1):
				for hi: int in grid.get(Vector2i(gx, gz), []):
					if seen.has(hi):
						continue
					seen[hi] = true
					if _meets(a, b, c, holes[hi]):
						if not hits.has(ti):
							hits[ti] = []
						(hits[ti] as Array).append(hi)
	if hits.is_empty():
		return out
	var nrm: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var has_uv: bool = arrays[Mesh.ARRAY_TEX_UV] != null
	var has_uv2: bool = arrays[Mesh.ARRAY_TEX_UV2] != null
	var uv: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV] if has_uv else PackedVector2Array()
	var uv2: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV2] if has_uv2 else PackedVector2Array()
	var keep := PackedInt32Array()
	keep.resize(idx.size())
	var k := 0
	for ti in idx.size() / 3:
		if hits.has(ti):
			continue
		keep[k] = idx[ti * 3]
		keep[k + 1] = idx[ti * 3 + 1]
		keep[k + 2] = idx[ti * 3 + 2]
		k += 3
	keep.resize(k)
	for ti: int in hits:
		var poly := []
		for j in 3:
			var vi := idx[ti * 3 + j]
			poly.append([pos[vi], nrm[vi], uv[vi] if has_uv else Vector2.ZERO, uv2[vi] if has_uv2 else Vector2.ZERO])
		var pieces := [poly]
		for hi: int in hits[ti]:
			var h: Dictionary = holes[hi]
			var next := []
			var kept := 0.0
			var had := 0.0
			for p: Array in pieces:
				had += _area(p)
				for q: Array in _outside(p, h):
					next.append(q)
					kept += _area(q)
			areas[hi] = float(areas[hi]) + maxf(had - kept, 0.0)
			pieces = next
		out.cut = int(out.cut) + 1
		for p: Array in pieces:
			if _area(p) < 1e-6:
				continue
			var base := pos.size()
			for vtx: Array in p:
				pos.append(vtx[0])
				nrm.append(vtx[1])
				if has_uv:
					uv.append(vtx[2])
				if has_uv2:
					uv2.append(vtx[3])
			# the fan keeps the triangle's own winding (clipping keeps the corner order)
			for j in range(1, p.size() - 1):
				keep.append_array([base, base + j, base + j + 1])
				out.added = int(out.added) + 1
	var res := arrays.duplicate()
	res[Mesh.ARRAY_VERTEX] = pos
	res[Mesh.ARRAY_NORMAL] = nrm
	if has_uv:
		res[Mesh.ARRAY_TEX_UV] = uv
	if has_uv2:
		res[Mesh.ARRAY_TEX_UV2] = uv2
	res[Mesh.ARRAY_INDEX] = keep
	out.arrays = res
	return out


## Hole indices by grid cell of their box on the ground plane.
static func _grid(holes: Array) -> Dictionary:
	var grid := {}
	for hi in holes.size():
		var h: Dictionary = holes[hi]
		var lo := Vector2(INF, INF)
		var hi2 := Vector2(-INF, -INF)
		for s: float in [float(h.x0), float(h.x1)]:
			for t: float in [float(h.y0), float(h.y1)]:
				var p: Vector3 = h.o + h.ex * s + h.ey * t
				lo = lo.min(Vector2(p.x, p.z))
				hi2 = hi2.max(Vector2(p.x, p.z))
		for gx in range(floori((lo.x - 0.1) / CELL_M), floori((hi2.x + 0.1) / CELL_M) + 1):
			for gz in range(floori((lo.y - 0.1) / CELL_M), floori((hi2.y + 0.1) / CELL_M) + 1):
				var key := Vector2i(gx, gz)
				if not grid.has(key):
					grid[key] = []
				(grid[key] as Array).append(hi)
	return grid


## True when the triangle lies in the hole's wall plane, faces out with it and overlaps its rectangle.
static func _meets(a: Vector3, b: Vector3, c: Vector3, h: Dictionary) -> bool:
	var n: Vector3 = h.n
	var o: Vector3 = h.o
	if absf((a - o).dot(n)) > PLANE_M or absf((b - o).dot(n)) > PLANE_M or absf((c - o).dot(n)) > PLANE_M:
		return false
	var fn := (b - a).cross(c - a)
	if fn.length_squared() < 1e-12:
		return false
	# (the shell's front faces are clockwise in Godot: the cross of a front face points into the wall)
	if absf(fn.normalized().dot(n)) < FACING:
		return false
	var ex: Vector3 = h.ex
	var ey: Vector3 = h.ey
	var sa := (a - o).dot(ex)
	var sb := (b - o).dot(ex)
	var sc := (c - o).dot(ex)
	var ta := (a - o).dot(ey)
	var tb := (b - o).dot(ey)
	var tc := (c - o).dot(ey)
	return maxf(sa, maxf(sb, sc)) > float(h.x0) + EPS and minf(sa, minf(sb, sc)) < float(h.x1) - EPS \
		and maxf(ta, maxf(tb, tc)) > float(h.y0) + EPS and minf(ta, minf(tb, tc)) < float(h.y1) - EPS


## The parts of convex polygon `p` outside the hole's rectangle: left of it, right of it, and below and above it
## between its sides (at most four convex pieces, none overlapping).
static func _outside(p: Array, h: Dictionary) -> Array:
	var o: Vector3 = h.o
	var ex: Vector3 = h.ex
	var ey: Vector3 = h.ey
	var x0 := float(h.x0)
	var x1 := float(h.x1)
	var y0 := float(h.y0)
	var y1 := float(h.y1)
	# each plane as (axis 0 along ex or 1 along ey, sign, offset): keep points where sign * (coord - offset) >= 0
	var parts := [
		[[0, -1.0, x0]],
		[[0, 1.0, x1]],
		[[0, 1.0, x0], [0, -1.0, x1], [1, -1.0, y0]],
		[[0, 1.0, x0], [0, -1.0, x1], [1, 1.0, y1]],
	]
	var out := []
	for planes: Array in parts:
		var q := p
		for pl: Array in planes:
			q = _clip(q, o, ex if int(pl[0]) == 0 else ey, float(pl[1]), float(pl[2]))
			if q.size() < 3:
				break
		if q.size() >= 3:
			out.append(q)
	return out


## Sutherland-Hodgman: polygon `p` cut to the side where sign * ((x - o) . axis - off) >= 0.
static func _clip(p: Array, o: Vector3, axis: Vector3, sgn: float, off: float) -> Array:
	var out := []
	var n := p.size()
	for i in n:
		var cur: Array = p[i]
		var nxt: Array = p[(i + 1) % n]
		var dc := sgn * ((cur[0] as Vector3 - o).dot(axis) - off)
		var dn := sgn * ((nxt[0] as Vector3 - o).dot(axis) - off)
		if dc >= 0.0:
			out.append(cur)
		if (dc >= 0.0) != (dn >= 0.0):
			var t := dc / (dc - dn)
			out.append([(cur[0] as Vector3).lerp(nxt[0], t), (cur[1] as Vector3).lerp(nxt[1], t).normalized(),
				(cur[2] as Vector2).lerp(nxt[2], t), (cur[3] as Vector2).lerp(nxt[3], t)])
	return out


## The area of a planar polygon of [position, ...] corners (m2).
static func _area(p: Array) -> float:
	var s := Vector3.ZERO
	var a: Vector3 = p[0][0]
	for i in range(1, p.size() - 1):
		s += ((p[i][0] as Vector3) - a).cross((p[i + 1][0] as Vector3) - a)
	return s.length() * 0.5
