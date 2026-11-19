## The mesh finish step over several surfaces at once (P2-076 round 4, harness/design/WORLD_LOGIC.md "Coplanar
## layers"): mesh_finish.gd keeps the faces of one surface out of each other's plane; a kit that draws its layers as
## surfaces of their own (lane lines and petals on a tunnel road, a mural and the strip lights on a tunnel wall, glow
## cards) needs the same across its surfaces. The surfaces are joined (a channel some of them lack is filled with
## zeros for the finish and left out again after), finished with each face tagged by its surface (tags carried only,
## mesh_finish.gd `lod` false: the face in front wins, within 1 mm the smaller), and split back, each surface keeping
## only the vertices its faces use. Pure arrays: safe on a worker thread.
extends RefCounted

const FINISH := preload("res://world/kits/mesh_finish.gd")
## the channels joined, with their packed type
const CHANNELS := [Mesh.ARRAY_VERTEX, Mesh.ARRAY_NORMAL, Mesh.ARRAY_TANGENT, Mesh.ARRAY_COLOR, Mesh.ARRAY_TEX_UV,
	Mesh.ARRAY_TEX_UV2, Mesh.ARRAY_CUSTOM0, Mesh.ARRAY_CUSTOM1, Mesh.ARRAY_CUSTOM2, Mesh.ARRAY_CUSTOM3]


## The finished arrays of every surface in `list` (surface arrays, ARRAY_MAX long), in the same order. `opts` as
## mesh_finish.gd finish (weld, near); `lod` is always off here.
static func finish_many(list: Array, opts := {}) -> Array:
	var o := opts.duplicate()
	o["lod"] = false
	if list.size() <= 1:
		return list.map(func(a: Array) -> Array: return FINISH.finish(a, PackedInt32Array(), o).arrays)
	var joined := []
	joined.resize(Mesh.ARRAY_MAX)
	var per := {}
	for a: Array in list:
		var nv: int = (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
		for c: int in CHANNELS:
			if a[c] != null and nv > 0:
				per[c] = _size(a[c]) / nv
	for c: int in per:
		joined[c] = _empty(list, c)
	var idx := PackedInt32Array()
	var tags := PackedInt32Array()
	var base := 0
	for si in list.size():
		var a: Array = list[si]
		var nv: int = (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
		for c: int in per:
			if a[c] != null and _size(a[c]) == nv * int(per[c]):
				joined[c].append_array(a[c])
			else:
				joined[c].resize(_size(joined[c]) + nv * int(per[c]))
		var ix := FINISH._indices(a)
		for i in ix.size() - ix.size() % 3:
			idx.append(ix[i] + base)
		for t in ix.size() / 3:
			tags.append(si)
		base += nv
	joined[Mesh.ARRAY_INDEX] = idx
	var res := FINISH.finish(joined, tags, o)
	# the faces of each surface, in one walk
	var faces := []
	faces.resize(list.size())
	for si in list.size():
		faces[si] = PackedInt32Array()
	var rt: PackedInt32Array = res.tags
	for t in rt.size():
		var l: PackedInt32Array = faces[rt[t]]
		l.append(t)
		faces[rt[t]] = l
	var ix := FINISH._indices(res.arrays)
	var out := []
	for si in list.size():
		out.append(_split(res.arrays, ix, faces[si], list[si]))
	return out


## The faces `tris` of finished arrays `a` (indices `ix`) as a surface of their own, with the channels `like` has.
static func _split(a: Array, ix: PackedInt32Array, tris: PackedInt32Array, like: Array) -> Array:
	var map := {}
	var keep := PackedInt32Array()
	var order := PackedInt32Array()
	for t in tris:
		for k in 3:
			var v: int = ix[t * 3 + k]
			if not map.has(v):
				map[v] = order.size()
				order.append(v)
			keep.append(map[v])
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	var nv: int = (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	for c: int in CHANNELS:
		if like[c] == null or a[c] == null:
			continue
		var w: int = _size(a[c]) / maxi(nv, 1)
		var src: Variant = a[c]
		var dst: Variant = _empty([like], c)
		dst.resize(order.size() * w)
		for i in order.size():
			for j in w:
				dst[i * w + j] = src[order[i] * w + j]
		out[c] = dst
	out[Mesh.ARRAY_INDEX] = keep
	return out


static func _size(v: Variant) -> int:
	return v.size() if v != null else 0


## An empty packed array of the type channel `c` has in any of `list`.
static func _empty(list: Array, c: int) -> Variant:
	for a: Array in list:
		if a[c] != null:
			var e: Variant = a[c].duplicate()
			e.resize(0)
			return e
	return PackedFloat32Array()
