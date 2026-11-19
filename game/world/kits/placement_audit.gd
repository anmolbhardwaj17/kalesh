## The coplanar overlap audit between placements (P2-076 round 4, harness/design/WORLD_LOGIC.md "Coplanar layers"):
## the mesh finish step (mesh_finish.gd) keeps the faces of one mesh out of each other's plane; this finds two
## placed meshes (MultiMesh instances of the facade modules and kit pieces, or any mesh at a transform) whose faces
## lie in one plane where the two overlap. Only the faces inside the overlap of the two placements' boxes are looked
## at (a local grid per mesh), so a dense tile is judged in seconds. Pure arrays and meshes: safe on a worker thread.
## Used by placement_layers.gd (the resolver) and game/tests/test_placement_layers.gd (the bake test).
extends RefCounted

const FINISH := preload("res://world/kits/mesh_finish.gd")
## the grid cell of a mesh's own faces (m, mesh space)
const CELL := 0.5
## the spatial hash cell of the placements (m)
const HASH := 4.0

## mesh -> {pos (3 a face, every surface), lo, hi (face boxes), grid {Vector3i: faces}, box}
var _cache := {}
var boxes: Array[AABB] = []
var _cells := {}


## Indexes placements ({mesh, xf (Transform3D)}) by their boxes grown by `grow` (m).
func index(insts: Array, grow: float) -> void:
	boxes.clear()
	boxes.resize(insts.size())
	_cells.clear()
	for i in insts.size():
		var c := _mesh(insts[i].mesh)
		boxes[i] = ((insts[i].xf as Transform3D) * (c.box as AABB)).grow(grow)
		var lo := Vector3i((boxes[i].position / HASH).floor())
		var hi := Vector3i((boxes[i].end / HASH).floor())
		for x in range(lo.x, hi.x + 1):
			for y in range(lo.y, hi.y + 1):
				for z in range(lo.z, hi.z + 1):
					var k := Vector3i(x, y, z)
					if not _cells.has(k):
						_cells[k] = []
					(_cells[k] as Array).append(i)


## Every two indexed placements whose boxes meet: [Vector2i(a, b)], a < b, each once.
func box_pairs() -> Array[Vector2i]:
	var seen := {}
	var out: Array[Vector2i] = []
	for k: Vector3i in _cells:
		var l: Array = _cells[k]
		for ia in l.size():
			for ib in range(ia + 1, l.size()):
				var a: int = mini(l[ia], l[ib])
				var b: int = maxi(l[ia], l[ib])
				var pk := a * 1048576 + b
				if seen.has(pk):
					continue
				seen[pk] = true
				if boxes[a].intersects(boxes[b]):
					out.append(Vector2i(a, b))
	return out


## The coplanar overlap audit of placements: [{a, b, pairs, area, at, n, gap}] for every two that have faces facing
## the same way within 1 degree, within `dist` of one plane, overlapping (mesh_finish.gd AUDIT_M, MIN_AREA,
## MIN_WIDTH). `skip(pa, pb)`: a Callable answering true for two placements not to judge.
func audit(insts: Array, dist := FINISH.AUDIT_M, skip := Callable()) -> Array:
	index(insts, dist + 0.001)
	var out := []
	for p: Vector2i in box_pairs():
		if skip.is_valid() and skip.call(insts[p.x], insts[p.y]):
			continue
		var fp := face_pairs(insts[p.x], insts[p.y], boxes[p.x].intersection(boxes[p.y]), dist)
		if fp.is_empty():
			continue
		var ar := 0.0
		for r: Array in fp:
			ar += float(r[4])
		var r0: Array = fp[0]
		out.append({"a": p.x, "b": p.y, "pairs": fp.size(), "area": ar, "at": r0[5], "n": r0[3], "gap": r0[2]})
	return out


## The faces of two placements inside `box` (world) that face the same way within 1 degree, lie within `dist` of
## each other's plane and overlap: [[face of a, face of b, offset of b's face from a's plane along a's normal,
## a's world normal, overlap area (the smaller face's), a world point of a's face]].
func face_pairs(pa: Dictionary, pb: Dictionary, box: AABB, dist := FINISH.AUDIT_M) -> Array:
	var va := _faces_in(pa, box)
	if va.pos.is_empty():
		return []
	var vb := _faces_in(pb, box)
	if vb.pos.is_empty():
		return []
	var na: int = va.pos.size() / 3
	var pos: PackedVector3Array = va.pos
	pos.append_array(vb.pos)
	var idx := PackedInt32Array()
	idx.resize(pos.size())
	for i in idx.size():
		idx[i] = i
	var f := FINISH._faces(pos, idx, Vector3.ONE)
	var out := []
	var nrm: PackedVector3Array = f.n
	var area: PackedFloat64Array = f.area
	for p: PackedFloat64Array in FINISH._pairs(f, dist, true):
		var t0 := int(p[0])
		var t1 := int(p[1])
		if (t0 < na) == (t1 < na):
			continue
		var g := p[2]
		if t0 >= na:
			# p[2] is t1 from t0's plane: flip to b from a's plane
			var s := t0
			t0 = t1
			t1 = s
			g = -g
		out.append([va.faces[t0], vb.faces[t1 - na], g, nrm[t0], minf(area[t0], area[t1]), (pos[t0 * 3] + pos[t0 * 3 + 1] + pos[t0 * 3 + 2]) / 3.0])
	return out


## The faces of a placement whose box meets `box` (world): {pos (world, 3 a face), faces (the mesh's face index)}.
func _faces_in(p: Dictionary, box: AABB) -> Dictionary:
	var c := _mesh(p.mesh)
	var xf: Transform3D = p.xf
	var lb: AABB = xf.affine_inverse() * box
	var lo := Vector3i((lb.position / CELL).floor())
	var hi := Vector3i((lb.end / CELL).floor())
	var grid: Dictionary = c.grid
	var flo: PackedVector3Array = c.lo
	var fhi: PackedVector3Array = c.hi
	var lpos: PackedVector3Array = c.pos
	var got := {}
	var pos := PackedVector3Array()
	var faces := PackedInt32Array()
	var e := lb.end
	var s := lb.position
	for x in range(lo.x, hi.x + 1):
		for y in range(lo.y, hi.y + 1):
			for z in range(lo.z, hi.z + 1):
				var k := Vector3i(x, y, z)
				if not grid.has(k):
					continue
				for t: int in grid[k]:
					if got.has(t):
						continue
					got[t] = true
					var a := flo[t]
					var b := fhi[t]
					if a.x > e.x or a.y > e.y or a.z > e.z or b.x < s.x or b.y < s.y or b.z < s.z:
						continue
					pos.append(xf * lpos[t * 3])
					pos.append(xf * lpos[t * 3 + 1])
					pos.append(xf * lpos[t * 3 + 2])
					faces.append(t)
	return {"pos": pos, "faces": faces}


## The face data of a mesh, built once.
func _mesh(m: Mesh) -> Dictionary:
	if _cache.has(m):
		return _cache[m]
	var pos := PackedVector3Array()
	for s in m.get_surface_count():
		var a := m.surface_get_arrays(s)
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var idx := FINISH._indices(a)
		for i in idx.size() - idx.size() % 3:
			pos.append(v[idx[i]])
	var nt := pos.size() / 3
	var lo := PackedVector3Array()
	var hi := PackedVector3Array()
	lo.resize(nt)
	hi.resize(nt)
	var grid := {}
	var box := AABB()
	for t in nt:
		var a := pos[t * 3]
		var b := pos[t * 3 + 1]
		var c := pos[t * 3 + 2]
		lo[t] = a.min(b).min(c)
		hi[t] = a.max(b).max(c)
		box = AABB(lo[t], hi[t] - lo[t]) if t == 0 else box.merge(AABB(lo[t], hi[t] - lo[t]))
		var g0 := Vector3i((lo[t] / CELL).floor())
		var g1 := Vector3i((hi[t] / CELL).floor())
		for x in range(g0.x, g1.x + 1):
			for y in range(g0.y, g1.y + 1):
				for z in range(g0.z, g1.z + 1):
					var k := Vector3i(x, y, z)
					if not grid.has(k):
						grid[k] = []
					(grid[k] as Array).append(t)
	var d := {"pos": pos, "lo": lo, "hi": hi, "grid": grid, "box": box}
	_cache[m] = d
	return d
